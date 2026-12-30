import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { HTTP_STATUS } from '@real-estate/shared';
import { BadRequestError } from '../../core/errors/index.js';
import { authenticate, requireRoles } from '../../middleware/auth.middleware.js';
import { sendSuccess } from '../../utils/response.js';
import { parseOrThrow } from '../../utils/validate.js';
import {
  addBuilderProjectMediaLinkSchema,
  bulkUnitsSchema,
  createBuilderProjectSchema,
  listBuilderProjectsQuerySchema,
  PROJECT_MEDIA_TYPES,
  type ProjectMediaType,
  unitInputSchema,
  updateBuilderProjectSchema,
  updateUnitSchema,
} from './builder-projects.schema.js';
import {
  addBuilderProjectMediaLink,
  addBuilderProjectUnit,
  bulkAddBuilderProjectUnits,
  createBuilderProject,
  deleteBuilderProject,
  deleteBuilderProjectMedia,
  deleteBuilderProjectUnit,
  downloadBuilderProjectMediaFile,
  getBuilderProjectDetail,
  getBuilderProjectFilters,
  getBuilderProjectHistory,
  getBuilderProjectStats,
  listBuilderProjects,
  resolveBuilderScope,
  setBuilderProjectPrimaryMedia,
  submitBuilderProject,
  updateBuilderProject,
  updateBuilderProjectUnit,
  uploadBuilderProjectMedia,
  type UploadedMediaFile,
} from './builder-projects.service.js';

const projectIdParamsSchema = z.object({
  id: z.coerce.number().int().positive(),
});

const mediaParamsSchema = z.object({
  id: z.coerce.number().int().positive(),
  mediaId: z.coerce.number().int().positive(),
});

const unitParamsSchema = z.object({
  id: z.coerce.number().int().positive(),
  unitId: z.coerce.number().int().positive(),
});

export async function builderProjectsRoutes(app: FastifyInstance): Promise<void> {
  app.addHook('preHandler', authenticate);
  app.addHook('preHandler', requireRoles('builder'));

  app.get('/', async (request, reply) => {
    const scope = await resolveBuilderScope(request.authUser!);
    const query = parseOrThrow(listBuilderProjectsQuerySchema, request.query);
    const data = await listBuilderProjects(scope, query);
    return sendSuccess(reply, data);
  });

  app.get('/filters', async (request, reply) => {
    const scope = await resolveBuilderScope(request.authUser!);
    const data = await getBuilderProjectFilters(scope);
    return sendSuccess(reply, data);
  });

  app.get('/stats', async (request, reply) => {
    const scope = await resolveBuilderScope(request.authUser!);
    const data = await getBuilderProjectStats(scope);
    return sendSuccess(reply, data);
  });

  app.post('/', async (request, reply) => {
    const scope = await resolveBuilderScope(request.authUser!);
    const body = parseOrThrow(createBuilderProjectSchema, request.body);
    const data = await createBuilderProject(scope, body, {
      ipAddress: request.ip,
      userAgent: request.headers['user-agent'],
      requestId: request.id,
    });
    return sendSuccess(reply, data, undefined, HTTP_STATUS.CREATED);
  });

  app.get('/:id', async (request, reply) => {
    const scope = await resolveBuilderScope(request.authUser!);
    const { id } = parseOrThrow(projectIdParamsSchema, request.params);
    const data = await getBuilderProjectDetail(scope, id);
    return sendSuccess(reply, data);
  });

  app.patch('/:id', async (request, reply) => {
    const scope = await resolveBuilderScope(request.authUser!);
    const { id } = parseOrThrow(projectIdParamsSchema, request.params);
    const body = parseOrThrow(updateBuilderProjectSchema, request.body);
    const data = await updateBuilderProject(scope, id, body, {
      ipAddress: request.ip,
      userAgent: request.headers['user-agent'],
      requestId: request.id,
    });
    return sendSuccess(reply, data);
  });

  app.post('/:id/submit', async (request, reply) => {
    const scope = await resolveBuilderScope(request.authUser!);
    const { id } = parseOrThrow(projectIdParamsSchema, request.params);
    const data = await submitBuilderProject(scope, id, {
      ipAddress: request.ip,
      userAgent: request.headers['user-agent'],
      requestId: request.id,
    });
    return sendSuccess(reply, data);
  });

  app.delete('/:id', async (request, reply) => {
    const scope = await resolveBuilderScope(request.authUser!);
    const { id } = parseOrThrow(projectIdParamsSchema, request.params);
    const data = await deleteBuilderProject(scope, id, {
      ipAddress: request.ip,
      userAgent: request.headers['user-agent'],
      requestId: request.id,
    });
    return sendSuccess(reply, data);
  });

  app.post('/:id/media', async (request, reply) => {
    const scope = await resolveBuilderScope(request.authUser!);
    const { id } = parseOrThrow(projectIdParamsSchema, request.params);

    if (!request.isMultipart()) {
      throw new BadRequestError('Expected multipart/form-data upload.');
    }

    let mediaTypeRaw = 'image';
    const files: UploadedMediaFile[] = [];

    for await (const part of request.parts({ limits: { fileSize: 50 * 1024 * 1024, files: 20 } })) {
      if (part.type === 'field' && part.fieldname === 'media_type') {
        mediaTypeRaw = String(part.value ?? 'image').trim();
      } else if (part.type === 'file') {
        const buffer = await part.toBuffer();
        files.push({
          filename: part.filename || 'upload',
          mimetype: part.mimetype || 'application/octet-stream',
          buffer,
        });
      }
    }

    if (!PROJECT_MEDIA_TYPES.includes(mediaTypeRaw as ProjectMediaType)) {
      throw new BadRequestError(
        `Invalid media_type "${mediaTypeRaw}". Must be one of: ${PROJECT_MEDIA_TYPES.join(', ')}`,
      );
    }

    const data = await uploadBuilderProjectMedia(
      scope,
      id,
      mediaTypeRaw as ProjectMediaType,
      files,
      {
        ipAddress: request.ip,
        userAgent: request.headers['user-agent'],
        requestId: request.id,
      },
    );
    return sendSuccess(reply, data, undefined, HTTP_STATUS.CREATED);
  });

  app.post('/:id/media-link', async (request, reply) => {
    const scope = await resolveBuilderScope(request.authUser!);
    const { id } = parseOrThrow(projectIdParamsSchema, request.params);
    const body = parseOrThrow(addBuilderProjectMediaLinkSchema, request.body ?? {});
    const data = await addBuilderProjectMediaLink(scope, id, body, {
      ipAddress: request.ip,
      userAgent: request.headers['user-agent'],
      requestId: request.id,
    });
    return sendSuccess(reply, data, 'Video link added', HTTP_STATUS.CREATED);
  });

  app.get('/:id/media/:mediaId/file', async (request, reply) => {
    const scope = await resolveBuilderScope(request.authUser!);
    const { id, mediaId } = parseOrThrow(mediaParamsSchema, request.params);
    const file = await downloadBuilderProjectMediaFile(scope, id, mediaId);
    const safeName = file.originalName.replace(/"/g, '');
    return reply
      .removeHeader('X-Frame-Options')
      .header('Content-Type', file.mimeType)
      .header('Content-Disposition', `inline; filename="${safeName}"`)
      .header('Cross-Origin-Resource-Policy', 'cross-origin')
      .header('Content-Security-Policy', "frame-ancestors 'self' http://localhost:3000 https://ednorealty.com https://*.ednorealty.com")
      .send(file.buffer);
  });

  app.patch('/:id/media/:mediaId/primary', async (request, reply) => {
    const scope = await resolveBuilderScope(request.authUser!);
    const { id, mediaId } = parseOrThrow(mediaParamsSchema, request.params);
    const data = await setBuilderProjectPrimaryMedia(scope, id, mediaId, {
      ipAddress: request.ip,
      userAgent: request.headers['user-agent'],
      requestId: request.id,
    });
    return sendSuccess(reply, data);
  });

  app.delete('/:id/media/:mediaId', async (request, reply) => {
    const scope = await resolveBuilderScope(request.authUser!);
    const { id, mediaId } = parseOrThrow(mediaParamsSchema, request.params);
    const data = await deleteBuilderProjectMedia(scope, id, mediaId, {
      ipAddress: request.ip,
      userAgent: request.headers['user-agent'],
      requestId: request.id,
    });
    return sendSuccess(reply, data);
  });

  app.post('/:id/units', async (request, reply) => {
    const scope = await resolveBuilderScope(request.authUser!);
    const { id } = parseOrThrow(projectIdParamsSchema, request.params);
    const body = parseOrThrow(unitInputSchema, request.body);
    const data = await addBuilderProjectUnit(scope, id, body, {
      ipAddress: request.ip,
      userAgent: request.headers['user-agent'],
      requestId: request.id,
    });
    return sendSuccess(reply, data, undefined, HTTP_STATUS.CREATED);
  });

  app.post('/:id/units/bulk', async (request, reply) => {
    const scope = await resolveBuilderScope(request.authUser!);
    const { id } = parseOrThrow(projectIdParamsSchema, request.params);
    const body = parseOrThrow(bulkUnitsSchema, request.body);
    const data = await bulkAddBuilderProjectUnits(scope, id, body.units, {
      ipAddress: request.ip,
      userAgent: request.headers['user-agent'],
      requestId: request.id,
    });
    return sendSuccess(reply, data, undefined, HTTP_STATUS.CREATED);
  });

  app.patch('/:id/units/:unitId', async (request, reply) => {
    const scope = await resolveBuilderScope(request.authUser!);
    const { id, unitId } = parseOrThrow(unitParamsSchema, request.params);
    const body = parseOrThrow(updateUnitSchema, request.body);
    const data = await updateBuilderProjectUnit(scope, id, unitId, body, {
      ipAddress: request.ip,
      userAgent: request.headers['user-agent'],
      requestId: request.id,
    });
    return sendSuccess(reply, data);
  });

  app.delete('/:id/units/:unitId', async (request, reply) => {
    const scope = await resolveBuilderScope(request.authUser!);
    const { id, unitId } = parseOrThrow(unitParamsSchema, request.params);
    const data = await deleteBuilderProjectUnit(scope, id, unitId, {
      ipAddress: request.ip,
      userAgent: request.headers['user-agent'],
      requestId: request.id,
    });
    return sendSuccess(reply, data);
  });

  app.get('/:id/history', async (request, reply) => {
    const scope = await resolveBuilderScope(request.authUser!);
    const { id } = parseOrThrow(projectIdParamsSchema, request.params);
    const data = await getBuilderProjectHistory(scope, id);
    return sendSuccess(reply, data);
  });
}
