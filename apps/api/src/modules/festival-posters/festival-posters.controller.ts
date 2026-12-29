import type { FastifyReply, FastifyRequest } from 'fastify';
import { HTTP_STATUS } from '@real-estate/shared';
import { BadRequestError } from '../../core/errors/index.js';
import { storageService } from '../../core/storage/index.js';
import { sendCreated, sendSuccess } from '../../utils/response.js';
import { parseOrThrow } from '../../utils/validate.js';
import {
  createFestivalPosterSchema,
  festivalPosterFileIdParamSchema,
  festivalPosterIdParamSchema,
  generateFestivalPosterImageSchema,
  listFestivalPostersQuerySchema,
  toggleFestivalPosterSchema,
  updateFestivalPosterSchema,
} from './festival-posters.schema.js';
import {
  createFestivalPoster,
  generateFestivalPosterImageWithAI,
  getActiveFestivalPoster,
  getAllFestivalPosters,
  removeFestivalPoster,
  toggleFestivalPoster,
  updateFestivalPoster,
  uploadFestivalPosterImage,
} from './festival-posters.service.js';

function getActor(req: FastifyRequest) {
  return {
    id: req.authUser?.sub ? Number(req.authUser.sub) : null,
    ip: req.ip ?? null,
    userAgent: typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : null,
  };
}

export async function getActivePosterHandler(
  _req: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  const poster = await getActiveFestivalPoster();
  return sendSuccess(reply, poster, poster ? 'Active festival poster retrieved' : 'No active festival poster');
}

export async function getPosterFileHandler(
  req: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  const { fileId } = parseOrThrow(festivalPosterFileIdParamSchema, req.params);
  const file = await storageService.downloadFile(fileId);
  return reply
    .header('Content-Type', file.mimeType)
    .header('Content-Disposition', `inline; filename="${file.originalName}"`)
    .header('Cross-Origin-Resource-Policy', 'cross-origin')
    .header('Cache-Control', 'public, max-age=86400')
    .send(file.buffer);
}

export async function listPostersHandler(
  req: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  const query = parseOrThrow(listFestivalPostersQuerySchema, req.query ?? {});
  const items = await getAllFestivalPosters(query);
  return sendSuccess(reply, items, 'Festival posters retrieved');
}

export async function createPosterHandler(
  req: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  const input = parseOrThrow(createFestivalPosterSchema, req.body ?? {});
  const created = await createFestivalPoster(input, getActor(req));
  return sendCreated(reply, created, 'Festival poster created');
}

export async function updatePosterHandler(
  req: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  const { id } = parseOrThrow(festivalPosterIdParamSchema, req.params);
  const input = parseOrThrow(updateFestivalPosterSchema, req.body ?? {});
  const updated = await updateFestivalPoster(id, input, getActor(req));
  return sendSuccess(reply, updated, 'Festival poster updated');
}

export async function togglePosterHandler(
  req: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  const { id } = parseOrThrow(festivalPosterIdParamSchema, req.params);
  const { is_active } = parseOrThrow(toggleFestivalPosterSchema, req.body ?? {});
  const updated = await toggleFestivalPoster(id, is_active, getActor(req));
  return sendSuccess(
    reply,
    updated,
    is_active ? 'Festival poster activated' : 'Festival poster deactivated',
  );
}

export async function uploadPosterImageHandler(
  req: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  const { id } = parseOrThrow(festivalPosterIdParamSchema, req.params);
  if (!req.isMultipart()) {
    throw new BadRequestError('Expected multipart/form-data upload.');
  }

  let filePart: { filename: string; mimetype: string; buffer: Buffer } | null = null;
  for await (const part of req.parts({ limits: { fileSize: 5 * 1024 * 1024, files: 1 } })) {
    if (part.type === 'file') {
      filePart = {
        filename: part.filename || 'festival-poster.png',
        mimetype: part.mimetype || 'application/octet-stream',
        buffer: await part.toBuffer(),
      };
    }
  }
  if (!filePart) throw new BadRequestError('No image file uploaded.');

  const updated = await uploadFestivalPosterImage(id, filePart, getActor(req));
  return sendSuccess(reply, updated, 'Festival poster image uploaded', HTTP_STATUS.CREATED);
}

export async function deletePosterHandler(
  req: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  const { id } = parseOrThrow(festivalPosterIdParamSchema, req.params);
  await removeFestivalPoster(id, getActor(req).id);
  return sendSuccess(reply, { deleted: true, id }, 'Festival poster deleted');
}

export async function generatePosterImageHandler(
  req: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  const input = parseOrThrow(generateFestivalPosterImageSchema, req.body ?? {});
  const result = await generateFestivalPosterImageWithAI(input.prompt, input.title, getActor(req));
  return sendSuccess(reply, result, 'Festival poster image generated', HTTP_STATUS.CREATED);
}
