import type { FastifyReply, FastifyRequest } from 'fastify';
import { BadRequestError } from '../../core/errors/index.js';
import { storageService } from '../../core/storage/index.js';
import { sendCreated, sendSuccess } from '../../utils/response.js';
import { parseOrThrow } from '../../utils/validate.js';
import { resolveBuilderScope } from '../builder-projects/builder-projects.service.js';
import {
  adFileIdParamSchema,
  adIdParamSchema,
  createAdminAdSchema,
  createBuilderAdSchema,
  listAdminAdsQuerySchema,
  publicActiveAdsQuerySchema,
  rejectAdSchema,
  toggleAdActiveSchema,
  updateAdminAdSchema,
  updateBuilderAdSchema,
} from './advertisements.schema.js';
import {
  approveAdminAd,
  createAdminAd,
  createBuilderAd,
  deleteAdminAd,
  deleteBuilderAd,
  getPublicActiveAds,
  listAdminAds,
  listBuilderAds,
  rejectAdminAd,
  submitBuilderAd,
  toggleAdminAdActive,
  toggleBuilderAdActive,
  updateAdminAd,
  updateBuilderAd,
  uploadAdMediaFile,
} from './advertisements.service.js';

function getActor(req: FastifyRequest) {
  return {
    userId: Number(req.authUser!.sub),
    ip: req.ip ?? null,
    userAgent: typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : null,
  };
}

// ─── Public ─────────────────────────────────────────────────────────────────

export async function getPublicActiveAdsHandler(
  req: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  const { city_id } = parseOrThrow(publicActiveAdsQuerySchema, req.query ?? {});
  const data = await getPublicActiveAds(city_id);
  return reply
    .header('Cache-Control', 'public, max-age=30')
    .send({ success: true, data, message: 'Active advertisements retrieved' });
}

export async function getAdFileHandler(
  req: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  const { fileId } = parseOrThrow(adFileIdParamSchema, req.params);
  const file = await storageService.downloadFile(fileId);
  return reply
    .header('Content-Type', file.mimeType)
    .header('Content-Disposition', `inline; filename="${file.originalName}"`)
    .header('Cross-Origin-Resource-Policy', 'cross-origin')
    .header('Cache-Control', 'public, max-age=86400')
    .send(file.buffer);
}

// ─── Shared Upload ──────────────────────────────────────────────────────────

export async function uploadAdMediaHandler(
  req: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  if (!req.isMultipart()) {
    throw new BadRequestError('Expected multipart/form-data file upload.');
  }
  const part = await req.file();
  if (!part) {
    throw new BadRequestError('Please attach an image or video file.');
  }
  const buffer = await part.toBuffer();
  const data = await uploadAdMediaFile({
    buffer,
    filename: part.filename || 'ad-media',
    mimeType: part.mimetype,
  });
  return sendCreated(reply, data, 'Advertisement media uploaded');
}

// ─── Builder ────────────────────────────────────────────────────────────────

export async function listBuilderAdsHandler(
  req: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  const scope = await resolveBuilderScope(req.authUser!);
  const data = await listBuilderAds(scope.id);
  return sendSuccess(reply, data, 'Builder advertisements retrieved');
}

export async function createBuilderAdHandler(
  req: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  const scope = await resolveBuilderScope(req.authUser!);
  const input = parseOrThrow(createBuilderAdSchema, req.body ?? {});
  const data = await createBuilderAd(scope.id, input, getActor(req));
  return sendCreated(reply, data, 'Advertisement saved');
}

export async function updateBuilderAdHandler(
  req: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  const scope = await resolveBuilderScope(req.authUser!);
  const { id } = parseOrThrow(adIdParamSchema, req.params);
  const input = parseOrThrow(updateBuilderAdSchema, req.body ?? {});
  const data = await updateBuilderAd(scope.id, id, input, getActor(req));
  return sendSuccess(reply, data, 'Advertisement updated');
}

export async function submitBuilderAdHandler(
  req: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  const scope = await resolveBuilderScope(req.authUser!);
  const { id } = parseOrThrow(adIdParamSchema, req.params);
  const data = await submitBuilderAd(scope.id, id, getActor(req));
  return sendSuccess(reply, data, 'Advertisement submitted for Super Admin approval');
}

export async function toggleBuilderAdActiveHandler(
  req: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  const scope = await resolveBuilderScope(req.authUser!);
  const { id } = parseOrThrow(adIdParamSchema, req.params);
  const { is_active } = parseOrThrow(toggleAdActiveSchema, req.body ?? {});
  const data = await toggleBuilderAdActive(scope.id, id, is_active, getActor(req));
  return sendSuccess(reply, data, is_active ? 'Advertisement activated' : 'Advertisement paused');
}

export async function deleteBuilderAdHandler(
  req: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  const scope = await resolveBuilderScope(req.authUser!);
  const { id } = parseOrThrow(adIdParamSchema, req.params);
  await deleteBuilderAd(scope.id, id, getActor(req));
  return sendSuccess(reply, { deleted: true, id }, 'Advertisement deleted');
}

// ─── Super Admin ────────────────────────────────────────────────────────────

export async function listAdminAdsHandler(
  req: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  const query = parseOrThrow(listAdminAdsQuerySchema, req.query ?? {});
  const data = await listAdminAds(query);
  return sendSuccess(reply, data, 'Advertisements retrieved');
}

export async function createAdminAdHandler(
  req: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  const input = parseOrThrow(createAdminAdSchema, req.body ?? {});
  const data = await createAdminAd(input, getActor(req));
  return sendCreated(reply, data, 'Advertisement published');
}

export async function updateAdminAdHandler(
  req: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  const { id } = parseOrThrow(adIdParamSchema, req.params);
  const input = parseOrThrow(updateAdminAdSchema, req.body ?? {});
  const data = await updateAdminAd(id, input, getActor(req));
  return sendSuccess(reply, data, 'Advertisement updated');
}

export async function approveAdminAdHandler(
  req: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  const { id } = parseOrThrow(adIdParamSchema, req.params);
  const data = await approveAdminAd(id, getActor(req));
  return sendSuccess(reply, data, 'Advertisement approved');
}

export async function rejectAdminAdHandler(
  req: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  const { id } = parseOrThrow(adIdParamSchema, req.params);
  const { reason } = parseOrThrow(rejectAdSchema, req.body ?? {});
  const data = await rejectAdminAd(id, reason, getActor(req));
  return sendSuccess(reply, data, 'Advertisement rejected');
}

export async function toggleAdminAdActiveHandler(
  req: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  const { id } = parseOrThrow(adIdParamSchema, req.params);
  const { is_active } = parseOrThrow(toggleAdActiveSchema, req.body ?? {});
  const data = await toggleAdminAdActive(id, is_active, getActor(req));
  return sendSuccess(reply, data, is_active ? 'Advertisement activated' : 'Advertisement paused');
}

export async function deleteAdminAdHandler(
  req: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  const { id } = parseOrThrow(adIdParamSchema, req.params);
  await deleteAdminAd(id, getActor(req));
  return sendSuccess(reply, { deleted: true, id }, 'Advertisement deleted');
}
