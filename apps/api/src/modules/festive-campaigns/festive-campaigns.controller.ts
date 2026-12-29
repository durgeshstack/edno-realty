import type { FastifyReply, FastifyRequest } from 'fastify';
import { HTTP_STATUS } from '@real-estate/shared';
import { storageService } from '../../core/storage/index.js';
import { sendCreated, sendSuccess } from '../../utils/response.js';
import { parseOrThrow } from '../../utils/validate.js';
import {
  campaignFileIdParamSchema,
  campaignIdParamSchema,
  createFestiveCampaignSchema,
  generateAiAssetSchema,
  updateFestiveCampaignSchema,
} from './festive-campaigns.schema.js';
import {
  createFestiveCampaign,
  deleteFestiveCampaign,
  generateFestiveAiAsset,
  getAllFestiveCampaigns,
  getPublicActiveFestiveCampaign,
  updateFestiveCampaign,
} from './festive-campaigns.service.js';

function getActor(req: FastifyRequest) {
  return {
    id: req.authUser?.sub ? Number(req.authUser.sub) : null,
    ip: req.ip ?? null,
    userAgent: typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : null,
  };
}

export async function getActiveFestiveHandler(
  _req: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  const data = await getPublicActiveFestiveCampaign();
  return reply
    .header('Cache-Control', 'public, max-age=60')
    .send({ success: true, data, message: 'Active festive theme retrieved' });
}

export async function getFestiveFileHandler(
  req: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  const { fileId } = parseOrThrow(campaignFileIdParamSchema, req.params);
  const file = await storageService.downloadFile(fileId);
  return reply
    .header('Content-Type', file.mimeType)
    .header('Content-Disposition', `inline; filename="${file.originalName}"`)
    .header('Cross-Origin-Resource-Policy', 'cross-origin')
    .header('Cache-Control', 'public, max-age=86400')
    .send(file.buffer);
}

export async function listFestiveCampaignsHandler(
  _req: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  const items = await getAllFestiveCampaigns();
  return sendSuccess(reply, items, 'Festive campaigns retrieved');
}

export async function createFestiveCampaignHandler(
  req: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  const input = parseOrThrow(createFestiveCampaignSchema, req.body ?? {});
  const created = await createFestiveCampaign(input, getActor(req));
  return sendCreated(reply, created, 'Festive campaign created');
}

export async function updateFestiveCampaignHandler(
  req: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  const { id } = parseOrThrow(campaignIdParamSchema, req.params);
  const input = parseOrThrow(updateFestiveCampaignSchema, req.body ?? {});
  const updated = await updateFestiveCampaign(id, input, getActor(req));
  return sendSuccess(reply, updated, 'Festive campaign updated');
}

export async function deleteFestiveCampaignHandler(
  req: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  const { id } = parseOrThrow(campaignIdParamSchema, req.params);
  await deleteFestiveCampaign(id, getActor(req).id);
  return sendSuccess(reply, { deleted: true, id }, 'Festive campaign deleted');
}

export async function generateCampaignAiBannerHandler(
  req: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  const { id } = parseOrThrow(campaignIdParamSchema, req.params);
  const input = parseOrThrow(generateAiAssetSchema, req.body ?? {});
  const result = await generateFestiveAiAsset(input, id, getActor(req));
  return sendSuccess(reply, result, 'AI asset generated', HTTP_STATUS.CREATED);
}

export async function generateStandaloneAiAssetHandler(
  req: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  const input = parseOrThrow(generateAiAssetSchema, req.body ?? {});
  const result = await generateFestiveAiAsset(input, null, getActor(req));
  return sendSuccess(reply, result, 'AI asset generated', HTTP_STATUS.CREATED);
}
