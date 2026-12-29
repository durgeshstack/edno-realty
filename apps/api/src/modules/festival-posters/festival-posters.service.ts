import { env } from '../../config/env.js';
import { withTransaction } from '../../core/database/index.js';
import { BadRequestError, NotFoundError } from '../../core/errors/index.js';
import { storageService } from '../../core/storage/index.js';
import { logAudit } from '../audit/audit.service.js';
import {
  deactivateAllFestivalPosters,
  findActiveFestivalPoster,
  findFestivalPosterById,
  insertFestivalPoster,
  listFestivalPosters,
  softDeleteFestivalPoster,
  updateFestivalPosterRow,
} from './festival-posters.repository.js';
import type {
  CreateFestivalPosterInput,
  ListFestivalPostersQuery,
  UpdateFestivalPosterInput,
} from './festival-posters.schema.js';
import type {
  FestivalPosterDto,
  FestivalPosterRow,
  FestivalPosterStatus,
} from './festival-posters.types.js';

function computeStatus(row: FestivalPosterRow): FestivalPosterStatus {
  if (!row.is_active) return 'inactive';
  const now = Date.now();
  if (row.starts_at) {
    const startMs = new Date(row.starts_at).getTime();
    if (Number.isFinite(startMs) && startMs > now) return 'scheduled';
  }
  if (row.ends_at) {
    const endMs = new Date(row.ends_at).getTime();
    if (Number.isFinite(endMs) && endMs < now) return 'expired';
  }
  return 'active';
}

function toIso(value: string | Date | null | undefined): string | null {
  if (!value) return null;
  const d = value instanceof Date ? value : new Date(value);
  return Number.isFinite(d.getTime()) ? d.toISOString() : null;
}

function toDto(row: FestivalPosterRow): FestivalPosterDto {
  return {
    id: Number(row.id),
    title: String(row.title),
    subtitle: row.subtitle ? String(row.subtitle) : null,
    image_file_id: row.image_file_id ? String(row.image_file_id) : null,
    image_url: row.image_url ? String(row.image_url) : null,
    cta_label: row.cta_label ? String(row.cta_label) : null,
    cta_url: row.cta_url ? String(row.cta_url) : null,
    display_type: row.display_type,
    is_active: Boolean(row.is_active),
    computed_status: computeStatus(row),
    starts_at: toIso(row.starts_at),
    ends_at: toIso(row.ends_at),
    created_at: toIso(row.created_at) ?? new Date().toISOString(),
    updated_at: toIso(row.updated_at) ?? new Date().toISOString(),
  };
}

function validateDateWindow(startsAt?: string | null, endsAt?: string | null): void {
  if (startsAt && endsAt) {
    const s = new Date(startsAt).getTime();
    const e = new Date(endsAt).getTime();
    if (Number.isFinite(s) && Number.isFinite(e) && e < s) {
      throw new BadRequestError('End date must be on or after the start date.');
    }
  }
}

export async function getActiveFestivalPoster(): Promise<FestivalPosterDto | null> {
  const row = await findActiveFestivalPoster();
  return row ? toDto(row) : null;
}

export async function getAllFestivalPosters(
  query: ListFestivalPostersQuery,
): Promise<FestivalPosterDto[]> {
  const rows = await listFestivalPosters({
    search: query.search,
    status: query.status,
  });
  return rows.map(toDto);
}

export async function createFestivalPoster(
  input: CreateFestivalPosterInput,
  actor: { id: number | null; ip?: string | null; userAgent?: string | null },
): Promise<FestivalPosterDto> {
  validateDateWindow(input.starts_at, input.ends_at);

  const created = await withTransaction(async (trx) => {
    if (input.is_active) {
      await deactivateAllFestivalPosters(trx);
    }

    const row = await insertFestivalPoster(
      {
        title: input.title,
        subtitle: input.subtitle ?? null,
        image_url: input.image_url ?? null,
        cta_label: input.cta_label ?? null,
        cta_url: input.cta_url ?? null,
        display_type: input.display_type,
        is_active: input.is_active,
        starts_at: input.starts_at ? new Date(input.starts_at) : null,
        ends_at: input.ends_at ? new Date(input.ends_at) : null,
        created_by: actor.id,
        updated_by: actor.id,
      },
      trx,
    );

    await logAudit(
      {
        user_type: 'user',
        user_id: actor.id,
        entity_type: 'festival_poster',
        entity_id: Number(row.id),
        entity_label: row.title,
        action: 'create',
        new_value: {
          title: row.title,
          display_type: row.display_type,
          is_active: row.is_active,
        },
        ip_address: actor.ip ?? null,
        user_agent: actor.userAgent ?? null,
      },
      trx,
    );

    return row;
  });

  return toDto(created);
}

export async function updateFestivalPoster(
  id: number,
  input: UpdateFestivalPosterInput,
  actor: { id: number | null; ip?: string | null; userAgent?: string | null },
): Promise<FestivalPosterDto> {
  const updated = await withTransaction(async (trx) => {
    const existing = await findFestivalPosterById(id, trx);
    if (!existing) throw new NotFoundError('Festival poster not found');

    const nextStartsAt =
      input.starts_at !== undefined ? input.starts_at : toIso(existing.starts_at);
    const nextEndsAt = input.ends_at !== undefined ? input.ends_at : toIso(existing.ends_at);
    validateDateWindow(nextStartsAt, nextEndsAt);

    if (input.is_active === true) {
      await deactivateAllFestivalPosters(trx, id);
    }

    const patch: Record<string, unknown> = { updated_by: actor.id };
    if (input.title !== undefined) patch.title = input.title;
    if (input.subtitle !== undefined) patch.subtitle = input.subtitle;
    if (input.image_url !== undefined) patch.image_url = input.image_url;
    if (input.cta_label !== undefined) patch.cta_label = input.cta_label;
    if (input.cta_url !== undefined) patch.cta_url = input.cta_url;
    if (input.display_type !== undefined) patch.display_type = input.display_type;
    if (input.is_active !== undefined) patch.is_active = input.is_active;
    if (input.starts_at !== undefined) {
      patch.starts_at = input.starts_at ? new Date(input.starts_at) : null;
    }
    if (input.ends_at !== undefined) {
      patch.ends_at = input.ends_at ? new Date(input.ends_at) : null;
    }

    const row = await updateFestivalPosterRow(id, patch, trx);

    await logAudit(
      {
        user_type: 'user',
        user_id: actor.id,
        entity_type: 'festival_poster',
        entity_id: id,
        entity_label: row.title,
        action: 'update',
        old_value: { is_active: existing.is_active, display_type: existing.display_type },
        new_value: { is_active: row.is_active, display_type: row.display_type },
        ip_address: actor.ip ?? null,
        user_agent: actor.userAgent ?? null,
      },
      trx,
    );

    return row;
  });

  return toDto(updated);
}

export async function toggleFestivalPoster(
  id: number,
  isActive: boolean,
  actor: { id: number | null; ip?: string | null; userAgent?: string | null },
): Promise<FestivalPosterDto> {
  const updated = await withTransaction(async (trx) => {
    const existing = await findFestivalPosterById(id, trx);
    if (!existing) throw new NotFoundError('Festival poster not found');

    if (isActive) {
      await deactivateAllFestivalPosters(trx, id);
    }

    const row = await updateFestivalPosterRow(
      id,
      { is_active: isActive, updated_by: actor.id },
      trx,
    );

    await logAudit(
      {
        user_type: 'user',
        user_id: actor.id,
        entity_type: 'festival_poster',
        entity_id: id,
        entity_label: row.title,
        action: isActive ? 'activate' : 'deactivate',
        old_value: { is_active: existing.is_active },
        new_value: { is_active: row.is_active },
        ip_address: actor.ip ?? null,
        user_agent: actor.userAgent ?? null,
      },
      trx,
    );

    return row;
  });

  return toDto(updated);
}

export async function uploadFestivalPosterImage(
  id: number,
  filePart: { filename: string; mimetype: string; buffer: Buffer },
  actor: { id: number | null },
): Promise<FestivalPosterDto> {
  const existing = await findFestivalPosterById(id);
  if (!existing) throw new NotFoundError('Festival poster not found');

  const stored = await storageService.uploadFile({
    category: 'projects',
    originalName: filePart.filename,
    mimeType: filePart.mimetype,
    buffer: filePart.buffer,
    uploadedBy: null,
    allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp'],
    maxSizeBytes: 5 * 1024 * 1024,
    metadata: { festival_poster_id: id },
  });

  const imageUrl = `/api/v1/festival-posters/files/${stored.id}`;
  const row = await updateFestivalPosterRow(id, {
    image_file_id: stored.id,
    image_url: imageUrl,
    updated_by: actor.id,
  });

  return toDto(row);
}

export async function removeFestivalPoster(id: number, actorId: number | null): Promise<void> {
  const existing = await findFestivalPosterById(id);
  if (!existing) throw new NotFoundError('Festival poster not found');
  await softDeleteFestivalPoster(id, actorId);
}

export async function generateFestivalPosterImageWithAI(
  prompt: string,
  title: string | undefined,
  actor: { id: number | null; ip?: string | null; userAgent?: string | null },
): Promise<{ file_id: string; image_url: string }> {
  const apiKey = env.CLOUDFARE_API_KEY || env.CLOUDFLARE_API_KEY;
  const accountId = env.CLOUDFLARE_ACCOUNT_ID;

  if (!apiKey || !accountId) {
    throw new BadRequestError(
      'Cloudflare Workers AI is not configured. Set CLOUDFARE_API_KEY and CLOUDFLARE_ACCOUNT_ID in .env.',
    );
  }

  const enrichedPrompt = [
    `Create a clean, premium, modern real-estate promotional festival poster artwork (no small unreadable text, no watermarks, vibrant tasteful lighting, architectural elegance).`,
    title ? `Theme: ${title}.` : '',
    `Details: ${prompt}.`,
  ]
    .filter(Boolean)
    .join(' ');

  const endpoint = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/ai/run/@cf/black-forest-labs/flux-1-schnell`;

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      prompt: enrichedPrompt,
      steps: 4,
    }),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    throw new BadRequestError(
      `Cloudflare AI image generation failed (${response.status}). ${errText.slice(0, 200)}`.trim(),
    );
  }

  const contentType = response.headers.get('content-type') ?? '';
  let imageBuffer: Buffer | null = null;
  let mimeType = 'image/jpeg';

  if (contentType.includes('application/json')) {
    const json = (await response.json()) as {
      success?: boolean;
      result?: { image?: string };
      errors?: Array<{ message?: string }>;
    };
    const b64 = json.result?.image;
    if (!b64) {
      const msg = json.errors?.[0]?.message ?? 'AI provider returned no image data.';
      throw new BadRequestError(`Cloudflare AI generation failed: ${msg}`);
    }
    imageBuffer = Buffer.from(b64, 'base64');
    // Detect PNG vs JPEG from magic bytes
    if (imageBuffer.length > 4 && imageBuffer[0] === 0x89 && imageBuffer[1] === 0x50) {
      mimeType = 'image/png';
    } else {
      mimeType = 'image/jpeg';
    }
  } else {
    const arrayBuf = await response.arrayBuffer();
    imageBuffer = Buffer.from(arrayBuf);
    mimeType = contentType.includes('png') ? 'image/png' : 'image/jpeg';
  }

  const ext = mimeType === 'image/png' ? 'png' : 'jpg';
  const stored = await storageService.uploadFile({
    category: 'projects',
    originalName: `festival-ai-${Date.now()}.${ext}`,
    mimeType,
    buffer: imageBuffer,
    uploadedBy: null,
    allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp'],
    maxSizeBytes: 5 * 1024 * 1024,
    metadata: { source: 'cloudflare_workers_ai', prompt: prompt.slice(0, 120) },
  });

  await logAudit({
    user_type: 'user',
    user_id: actor.id,
    entity_type: 'festival_poster',
    entity_id: 0,
    entity_label: title ?? 'AI Festival Poster',
    action: 'ai_generate_image',
    new_value: { file_id: stored.id, prompt: prompt.slice(0, 200) },
    ip_address: actor.ip ?? null,
    user_agent: actor.userAgent ?? null,
  });

  return {
    file_id: String(stored.id),
    image_url: `/api/v1/festival-posters/files/${stored.id}`,
  };
}
