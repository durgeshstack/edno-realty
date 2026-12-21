import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { ERROR_CODES } from '@real-estate/shared';
import { env } from '../../config/env.js';
import { db } from '../database/index.js';
import { BadRequestError, NotFoundError } from '../errors/index.js';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../../..');

function resolveStorageRoot(configuredPath: string): string {
  if (path.isAbsolute(configuredPath)) {
    return configuredPath;
  }
  const normalized = configuredPath.replace(/\\/g, '/');
  if (normalized.startsWith('./storage/') || normalized === './storage') {
    return path.resolve(REPO_ROOT, normalized);
  }
  return path.resolve(configuredPath);
}

export type StorageCategory = 'users' | 'properties' | 'documents' | 'projects' | 'temporary';

export interface StoredFileResult {
  id: string;
  category: StorageCategory;
  originalName: string;
  storedName: string;
  mimeType: string;
  sizeBytes: number;
  storageDriver: string;
  storagePath: string;
  checksumSha256: string;
  uploadedBy: string | null;
}

export interface UploadFileInput {
  buffer: Buffer;
  originalName: string;
  mimeType: string;
  category: StorageCategory;
  uploadedBy?: string | null;
  allowedMimeTypes?: readonly string[];
  maxSizeBytes?: number;
  metadata?: Record<string, unknown>;
}

export interface StorageAdapter {
  readonly driverName: string;
  save(relativePath: string, buffer: Buffer, contentType?: string): Promise<void>;
  read(relativePath: string): Promise<Buffer>;
  delete(relativePath: string): Promise<void>;
  exists(relativePath: string): Promise<boolean>;
  getSignedDownloadUrl?(relativePath: string, expiresInSeconds?: number): Promise<string>;
}

export const DEFAULT_ALLOWED_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
  'text/csv',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
] as const;

export class LocalStorageAdapter implements StorageAdapter {
  readonly driverName = 'local';
  private readonly basePath: string;

  constructor(basePath: string) {
    this.basePath = path.resolve(basePath);
  }

  private resolveSafePath(relativePath: string): string {
    const resolved = path.resolve(this.basePath, relativePath);
    if (!resolved.startsWith(this.basePath + path.sep) && resolved !== this.basePath) {
      throw new BadRequestError('Invalid storage path');
    }
    return resolved;
  }

  async save(relativePath: string, buffer: Buffer): Promise<void> {
    const target = this.resolveSafePath(relativePath);
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.writeFile(target, buffer);
  }

  async read(relativePath: string): Promise<Buffer> {
    const target = this.resolveSafePath(relativePath);
    return fs.readFile(target);
  }

  async delete(relativePath: string): Promise<void> {
    const target = this.resolveSafePath(relativePath);
    await fs.rm(target, { force: true });
  }

  async exists(relativePath: string): Promise<boolean> {
    try {
      const target = this.resolveSafePath(relativePath);
      await fs.access(target);
      return true;
    } catch {
      return false;
    }
  }
}

export class S3StorageAdapter implements StorageAdapter {
  readonly driverName = 's3';
  private readonly client: S3Client;
  private readonly bucket: string;

  constructor(options: {
    bucket: string;
    endpoint?: string;
    region: string;
    accessKeyId: string;
    secretAccessKey: string;
  }) {
    if (!options.accessKeyId || !options.secretAccessKey) {
      throw new Error('AWS_ACCESS_KEY_ID and AWS_SECRET_ACCESS_KEY are required for S3/Object Storage');
    }
    this.bucket = options.bucket;
    this.client = new S3Client({
      region: options.region,
      endpoint: options.endpoint || undefined,
      forcePathStyle: true,
      credentials: {
        accessKeyId: options.accessKeyId,
        secretAccessKey: options.secretAccessKey,
      },
    });
  }

  private normalizeKey(relativePath: string): string {
    const clean = relativePath.replace(/\\/g, '/').replace(/^\/+/, '');
    if (!clean || clean.includes('..')) {
      throw new BadRequestError('Invalid storage path');
    }
    return clean;
  }

  async save(relativePath: string, buffer: Buffer, contentType?: string): Promise<void> {
    const Key = this.normalizeKey(relativePath);
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key,
        Body: buffer,
        ContentType: contentType,
      }),
    );
  }

  async read(relativePath: string): Promise<Buffer> {
    const Key = this.normalizeKey(relativePath);
    const res = await this.client.send(
      new GetObjectCommand({
        Bucket: this.bucket,
        Key,
      }),
    );
    if (!res.Body) {
      throw new NotFoundError('File not found in object storage', ERROR_CODES.FILE_NOT_FOUND);
    }
    const bytes = await res.Body.transformToByteArray();
    return Buffer.from(bytes);
  }

  async delete(relativePath: string): Promise<void> {
    const Key = this.normalizeKey(relativePath);
    await this.client.send(
      new DeleteObjectCommand({
        Bucket: this.bucket,
        Key,
      }),
    );
  }

  async exists(relativePath: string): Promise<boolean> {
    const Key = this.normalizeKey(relativePath);
    try {
      await this.client.send(
        new HeadObjectCommand({
          Bucket: this.bucket,
          Key,
        }),
      );
      return true;
    } catch {
      return false;
    }
  }

  async getSignedDownloadUrl(relativePath: string, expiresInSeconds = 3600): Promise<string> {
    const Key = this.normalizeKey(relativePath);
    return getSignedUrl(
      this.client,
      new GetObjectCommand({
        Bucket: this.bucket,
        Key,
      }),
      { expiresIn: expiresInSeconds },
    );
  }
}

class StorageService {
  private adapter: StorageAdapter;

  constructor(adapter: StorageAdapter) {
    this.adapter = adapter;
  }

  private sanitizeFilename(filename: string): string {
    const base = path.basename(filename);
    const ext = path.extname(base).toLowerCase().replace(/[^a-z0-9.]/g, '');
    return `${crypto.randomUUID()}${ext}`;
  }

  async uploadFile(input: UploadFileInput): Promise<StoredFileResult> {
    const maxBytes = input.maxSizeBytes ?? env.STORAGE_MAX_FILE_SIZE_MB * 1024 * 1024;
    if (input.buffer.length > maxBytes) {
      throw new BadRequestError(
        `File exceeds maximum allowed size of ${Math.round(maxBytes / (1024 * 1024))}MB`,
        [],
        ERROR_CODES.FILE_TOO_LARGE,
      );
    }

    const allowedTypes = input.allowedMimeTypes ?? DEFAULT_ALLOWED_MIME_TYPES;
    if (!allowedTypes.includes(input.mimeType)) {
      throw new BadRequestError(
        `Unsupported file type: ${input.mimeType}`,
        [],
        ERROR_CODES.UNSUPPORTED_FILE_TYPE,
      );
    }

    const storedName = this.sanitizeFilename(input.originalName);
    const relativePath = path.posix.join(input.category, storedName);
    const checksumSha256 = crypto.createHash('sha256').update(input.buffer).digest('hex');

    await this.adapter.save(relativePath, input.buffer, input.mimeType);

    const [record] = await db('files')
      .insert({
        category: input.category,
        original_name: path.basename(input.originalName),
        stored_name: storedName,
        mime_type: input.mimeType,
        size_bytes: input.buffer.length,
        storage_driver: this.adapter.driverName,
        storage_path: relativePath,
        checksum_sha256: checksumSha256,
        uploaded_by: input.uploadedBy ?? null,
        metadata: input.metadata ?? {},
      })
      .returning('*');

    return {
      id: record.id,
      category: record.category,
      originalName: record.original_name,
      storedName: record.stored_name,
      mimeType: record.mime_type,
      sizeBytes: Number(record.size_bytes),
      storageDriver: record.storage_driver,
      storagePath: record.storage_path,
      checksumSha256: record.checksum_sha256,
      uploadedBy: record.uploaded_by,
    };
  }

  async downloadFile(fileId: string): Promise<{ buffer: Buffer; mimeType: string; originalName: string }> {
    const record = await db('files').where({ id: fileId }).whereNull('deleted_at').first();
    if (!record) {
      throw new NotFoundError('File not found', ERROR_CODES.FILE_NOT_FOUND);
    }
    const buffer = await this.adapter.read(record.storage_path);
    return {
      buffer,
      mimeType: record.mime_type,
      originalName: record.original_name,
    };
  }

  async deleteFile(fileId: string): Promise<void> {
    const record = await db('files').where({ id: fileId }).whereNull('deleted_at').first();
    if (!record) {
      throw new NotFoundError('File not found', ERROR_CODES.FILE_NOT_FOUND);
    }
    await this.adapter.delete(record.storage_path);
    await db('files').where({ id: fileId }).update({
      deleted_at: new Date(),
      updated_at: new Date(),
    });
  }

  async getFileSignedUrl(fileId: string, expiresInSeconds = 3600): Promise<string | null> {
    if (!this.adapter.getSignedDownloadUrl) {
      return null;
    }
    const record = await db('files').where({ id: fileId }).whereNull('deleted_at').first();
    if (!record) {
      throw new NotFoundError('File not found', ERROR_CODES.FILE_NOT_FOUND);
    }
    return this.adapter.getSignedDownloadUrl(record.storage_path, expiresInSeconds);
  }
}

function createStorageAdapter(): StorageAdapter {
  if (env.STORAGE_DRIVER === 's3' || env.STORAGE_DRIVER === 'other') {
    return new S3StorageAdapter({
      bucket: env.STORAGE_S3_BUCKET,
      endpoint: env.AWS_ENDPOINT_URL_S3,
      region: env.AWS_REGION,
      accessKeyId: env.AWS_ACCESS_KEY_ID,
      secretAccessKey: env.AWS_SECRET_ACCESS_KEY,
    });
  }
  return new LocalStorageAdapter(resolveStorageRoot(env.STORAGE_LOCAL_PATH));
}

export const storageService = new StorageService(createStorageAdapter());
