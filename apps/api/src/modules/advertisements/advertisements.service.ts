import { BadRequestError, ForbiddenError, NotFoundError } from '../../core/errors/index.js';
import { withTransaction } from '../../core/database/index.js';
import { storageService } from '../../core/storage/index.js';
import { logAudit } from '../audit/audit.service.js';
import {
  deleteAdvertisementRow,
  findAdvertisementById,
  findAdvertisementsByBuilder,
  findAdvertisementsForAdmin,
  findPublicActiveAdvertisements,
  findSlidesByAdIds,
  insertAdvertisement,
  replaceAdvertisementSlides,
  updateAdvertisementRow,
} from './advertisements.repository.js';
import type {
  CreateAdminAdInput,
  CreateBuilderAdInput,
  ListAdminAdsQuery,
  UpdateAdminAdInput,
  UpdateBuilderAdInput,
} from './advertisements.schema.js';
import type {
  AdvertisementDto,
  AdvertisementRow,
  AdvertisementSlideRow,
} from './advertisements.types.js';

const ALLOWED_IMAGE_MIME = ['image/jpeg', 'image/png', 'image/webp'];
const ALLOWED_VIDEO_MIME = ['video/mp4', 'video/webm', 'video/quicktime'];
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const MAX_VIDEO_BYTES = 50 * 1024 * 1024;

function toIsoOrNull(val: string | Date | null | undefined): string | null {
  if (!val) return null;
  const d = val instanceof Date ? val : new Date(val);
  return Number.isFinite(d.getTime()) ? d.toISOString() : null;
}

function parseOptionalDate(val: string | null | undefined, label: string): Date | null {
  if (!val || !val.trim()) return null;
  const d = new Date(val);
  if (!Number.isFinite(d.getTime())) {
    throw new BadRequestError(`Invalid ${label} date/time.`);
  }
  return d;
}

function assertDateRange(start: Date | null, end: Date | null): void {
  if (start && end && end.getTime() <= start.getTime()) {
    throw new BadRequestError('End date/time must be after start date/time.');
  }
}

function assertMediaPresent(
  adType: 'carousel' | 'video',
  slidesCount: number,
  videoUrl: string | null | undefined,
): void {
  if (adType === 'carousel' && slidesCount === 0) {
    throw new BadRequestError('Carousel ads require at least one slide image.');
  }
  if (adType === 'video' && (!videoUrl || !videoUrl.trim())) {
    throw new BadRequestError('Video ads require a video URL or uploaded video.');
  }
}

function computeIsLiveNow(row: AdvertisementRow): boolean {
  if (row.status !== 'approved' || !row.is_active) return false;
  const now = Date.now();
  if (row.starts_at && new Date(row.starts_at).getTime() > now) return false;
  if (row.ends_at && new Date(row.ends_at).getTime() < now) return false;
  return true;
}

function toDto(row: AdvertisementRow, slides: AdvertisementSlideRow[]): AdvertisementDto {
  return {
    id: Number(row.id),
    title: String(row.title),
    subtitle: row.subtitle ? String(row.subtitle) : null,
    ad_type: row.ad_type,
    builder_id: row.builder_id !== null ? Number(row.builder_id) : null,
    builder_name: row.builder_name ? String(row.builder_name) : null,
    project_id: row.project_id !== null ? Number(row.project_id) : null,
    project_name: row.project_name ? String(row.project_name) : null,
    city_id: row.city_id !== null ? Number(row.city_id) : null,
    city_name: row.city_name ? String(row.city_name) : null,
    cta_label: row.cta_label ? String(row.cta_label) : null,
    cta_url: row.cta_url ? String(row.cta_url) : null,
    video_url: row.video_url ? String(row.video_url) : null,
    video_poster_url: row.video_poster_url ? String(row.video_poster_url) : null,
    status: row.status,
    rejection_reason: row.rejection_reason ? String(row.rejection_reason) : null,
    is_active: Boolean(row.is_active),
    priority: Number(row.priority ?? 0),
    starts_at: toIsoOrNull(row.starts_at),
    ends_at: toIsoOrNull(row.ends_at),
    is_live_now: computeIsLiveNow(row),
    slides: slides.map((s) => ({
      id: Number(s.id),
      image_url: String(s.image_url),
      caption: s.caption ? String(s.caption) : null,
      cta_label: s.cta_label ? String(s.cta_label) : null,
      cta_url: s.cta_url ? String(s.cta_url) : null,
      sort_order: Number(s.sort_order ?? 0),
    })),
    approved_at: toIsoOrNull(row.approved_at),
    created_at: toIsoOrNull(row.created_at) ?? new Date().toISOString(),
    updated_at: toIsoOrNull(row.updated_at) ?? new Date().toISOString(),
  };
}

async function hydrateRows(rows: AdvertisementRow[]): Promise<AdvertisementDto[]> {
  const slideMap = await findSlidesByAdIds(rows.map((r) => Number(r.id)));
  return rows.map((row) => toDto(row, slideMap.get(Number(row.id)) ?? []));
}

export interface AdActor {
  userId: number;
  ip?: string | null;
  userAgent?: string | null;
}

export async function getPublicActiveAds(cityId?: number): Promise<AdvertisementDto[]> {
  const rows = await findPublicActiveAdvertisements(cityId);
  return hydrateRows(rows);
}

export async function listAdminAds(query: ListAdminAdsQuery): Promise<AdvertisementDto[]> {
  const rows = await findAdvertisementsForAdmin(query);
  return hydrateRows(rows);
}

export async function listBuilderAds(builderId: number): Promise<AdvertisementDto[]> {
  const rows = await findAdvertisementsByBuilder(builderId);
  return hydrateRows(rows);
}

export async function createBuilderAd(
  builderId: number,
  input: CreateBuilderAdInput,
  actor: AdActor,
): Promise<AdvertisementDto> {
  const start = parseOptionalDate(input.starts_at, 'start');
  const end = parseOptionalDate(input.ends_at, 'end');
  assertDateRange(start, end);
  if (input.submit_now) {
    assertMediaPresent(input.ad_type, input.slides.length, input.video_url);
  }

  const adId = await withTransaction(async (trx) => {
    const id = await insertAdvertisement(
      {
        title: input.title,
        subtitle: input.subtitle ?? null,
        ad_type: input.ad_type,
        builder_id: builderId,
        project_id: input.project_id ?? null,
        city_id: input.city_id ?? null,
        cta_label: input.cta_label ?? null,
        cta_url: input.cta_url ?? null,
        video_url: input.video_url ?? null,
        video_poster_url: input.video_poster_url ?? null,
        status: input.submit_now ? 'pending_approval' : 'draft',
        is_active: true,
        priority: 0,
        starts_at: start,
        ends_at: end,
        created_by: actor.userId,
        approved_by: null,
        approved_at: null,
      },
      trx,
    );
    await replaceAdvertisementSlides(id, input.ad_type === 'carousel' ? input.slides : [], trx);
    return id;
  });

  await logAudit({
    user_type: 'builder',
    user_id: actor.userId,
    action: input.submit_now ? 'advertisement.submitted' : 'advertisement.created_draft',
    entity_type: 'advertisement',
    entity_id: adId,
    new_value: { builder_id: builderId, ad_type: input.ad_type, title: input.title },
    ip_address: actor.ip ?? null,
    user_agent: actor.userAgent ?? null,
  });

  const row = await findAdvertisementById(adId);
  const hydrated = await hydrateRows([row!]);
  return hydrated[0]!;
}

export async function updateBuilderAd(
  builderId: number,
  adId: number,
  input: UpdateBuilderAdInput,
  actor: AdActor,
): Promise<AdvertisementDto> {
  const existing = await findAdvertisementById(adId);
  if (!existing) throw new NotFoundError('Advertisement not found.');
  if (Number(existing.builder_id) !== builderId) {
    throw new ForbiddenError('You can only edit your own advertisements.');
  }

  const nextType = input.ad_type ?? existing.ad_type;
  const nextStart =
    input.starts_at !== undefined
      ? parseOptionalDate(input.starts_at, 'start')
      : existing.starts_at
        ? new Date(existing.starts_at)
        : null;
  const nextEnd =
    input.ends_at !== undefined
      ? parseOptionalDate(input.ends_at, 'end')
      : existing.ends_at
        ? new Date(existing.ends_at)
        : null;
  assertDateRange(nextStart, nextEnd);

  const nextVideoUrl = input.video_url !== undefined ? input.video_url : existing.video_url;
  const nextSlidesCount =
    input.slides !== undefined
      ? input.slides.length
      : ((await findSlidesByAdIds([adId])).get(adId)?.length ?? 0);

  if (input.submit_now) {
    assertMediaPresent(nextType, nextSlidesCount, nextVideoUrl);
  }

  // Content edit on an already-approved ad resets status to pending_approval
  const hasContentEdit =
    input.title !== undefined ||
    input.subtitle !== undefined ||
    input.ad_type !== undefined ||
    input.video_url !== undefined ||
    input.video_poster_url !== undefined ||
    input.cta_label !== undefined ||
    input.cta_url !== undefined ||
    input.slides !== undefined ||
    input.city_id !== undefined ||
    input.project_id !== undefined ||
    input.starts_at !== undefined ||
    input.ends_at !== undefined;

  let nextStatus = existing.status;
  let clearRejection = false;
  if (input.submit_now) {
    nextStatus = 'pending_approval';
    clearRejection = true;
  } else if (existing.status === 'approved' && hasContentEdit) {
    nextStatus = 'pending_approval';
    clearRejection = true;
  }

  await withTransaction(async (trx) => {
    await updateAdvertisementRow(
      adId,
      {
        title: input.title ?? existing.title,
        subtitle: input.subtitle !== undefined ? input.subtitle : existing.subtitle,
        ad_type: nextType,
        project_id: input.project_id !== undefined ? input.project_id : existing.project_id !== null ? Number(existing.project_id) : null,
        city_id: input.city_id !== undefined ? input.city_id : existing.city_id !== null ? Number(existing.city_id) : null,
        cta_label: input.cta_label !== undefined ? input.cta_label : existing.cta_label,
        cta_url: input.cta_url !== undefined ? input.cta_url : existing.cta_url,
        video_url: nextVideoUrl ?? null,
        video_poster_url: input.video_poster_url !== undefined ? input.video_poster_url : existing.video_poster_url,
        starts_at: nextStart,
        ends_at: nextEnd,
        is_active: input.is_active !== undefined ? input.is_active : Boolean(existing.is_active),
        status: nextStatus,
        ...(clearRejection ? { rejection_reason: null } : {}),
      },
      trx,
    );
    if (input.slides !== undefined) {
      await replaceAdvertisementSlides(adId, nextType === 'carousel' ? input.slides : [], trx);
    } else if (nextType === 'video') {
      await replaceAdvertisementSlides(adId, [], trx);
    }
  });

  await logAudit({
    user_type: 'builder',
    user_id: actor.userId,
    action: nextStatus === 'pending_approval' ? 'advertisement.submitted' : 'advertisement.updated',
    entity_type: 'advertisement',
    entity_id: adId,
    new_value: { builder_id: builderId, status: nextStatus },
    ip_address: actor.ip ?? null,
    user_agent: actor.userAgent ?? null,
  });

  const updated = await findAdvertisementById(adId);
  return (await hydrateRows([updated!]))[0]!;
}

export async function submitBuilderAd(
  builderId: number,
  adId: number,
  actor: AdActor,
): Promise<AdvertisementDto> {
  const existing = await findAdvertisementById(adId);
  if (!existing) throw new NotFoundError('Advertisement not found.');
  if (Number(existing.builder_id) !== builderId) {
    throw new ForbiddenError('You can only submit your own advertisements.');
  }
  const slidesCount = (await findSlidesByAdIds([adId])).get(adId)?.length ?? 0;
  assertMediaPresent(existing.ad_type, slidesCount, existing.video_url);

  await updateAdvertisementRow(adId, {
    status: 'pending_approval',
    rejection_reason: null,
  });

  await logAudit({
    user_type: 'builder',
    user_id: actor.userId,
    action: 'advertisement.submitted',
    entity_type: 'advertisement',
    entity_id: adId,
    new_value: { builder_id: builderId },
    ip_address: actor.ip ?? null,
    user_agent: actor.userAgent ?? null,
  });

  const updated = await findAdvertisementById(adId);
  return (await hydrateRows([updated!]))[0]!;
}

export async function toggleBuilderAdActive(
  builderId: number,
  adId: number,
  isActive: boolean,
  actor: AdActor,
): Promise<AdvertisementDto> {
  const existing = await findAdvertisementById(adId);
  if (!existing) throw new NotFoundError('Advertisement not found.');
  if (Number(existing.builder_id) !== builderId) {
    throw new ForbiddenError('You can only update your own advertisements.');
  }
  await updateAdvertisementRow(adId, { is_active: isActive });
  await logAudit({
    user_type: 'builder',
    user_id: actor.userId,
    action: isActive ? 'advertisement.activated' : 'advertisement.paused',
    entity_type: 'advertisement',
    entity_id: adId,
    new_value: { builder_id: builderId, is_active: isActive },
    ip_address: actor.ip ?? null,
    user_agent: actor.userAgent ?? null,
  });
  const updated = await findAdvertisementById(adId);
  return (await hydrateRows([updated!]))[0]!;
}

export async function deleteBuilderAd(
  builderId: number,
  adId: number,
  actor: AdActor,
): Promise<void> {
  const existing = await findAdvertisementById(adId);
  if (!existing) throw new NotFoundError('Advertisement not found.');
  if (Number(existing.builder_id) !== builderId) {
    throw new ForbiddenError('You can only delete your own advertisements.');
  }
  await deleteAdvertisementRow(adId);
  await logAudit({
    user_type: 'builder',
    user_id: actor.userId,
    action: 'advertisement.deleted',
    entity_type: 'advertisement',
    entity_id: adId,
    new_value: { builder_id: builderId },
    ip_address: actor.ip ?? null,
    user_agent: actor.userAgent ?? null,
  });
}

// ─── Super Admin Services ───────────────────────────────────────────────────

export async function createAdminAd(
  input: CreateAdminAdInput,
  actor: AdActor,
): Promise<AdvertisementDto> {
  const start = parseOptionalDate(input.starts_at, 'start');
  const end = parseOptionalDate(input.ends_at, 'end');
  assertDateRange(start, end);
  assertMediaPresent(input.ad_type, input.slides.length, input.video_url);

  const now = new Date();
  const adId = await withTransaction(async (trx) => {
    const id = await insertAdvertisement(
      {
        title: input.title,
        subtitle: input.subtitle ?? null,
        ad_type: input.ad_type,
        builder_id: input.builder_id ?? null,
        project_id: input.project_id ?? null,
        city_id: input.city_id ?? null,
        cta_label: input.cta_label ?? null,
        cta_url: input.cta_url ?? null,
        video_url: input.video_url ?? null,
        video_poster_url: input.video_poster_url ?? null,
        // Super Admin ads are immediately approved without builder permission
        status: 'approved',
        is_active: input.is_active,
        priority: input.priority,
        starts_at: start,
        ends_at: end,
        created_by: actor.userId,
        approved_by: actor.userId,
        approved_at: now,
      },
      trx,
    );
    await replaceAdvertisementSlides(id, input.ad_type === 'carousel' ? input.slides : [], trx);
    return id;
  });

  await logAudit({
    user_type: 'user',
    user_id: actor.userId,
    action: 'advertisement.admin_created',
    entity_type: 'advertisement',
    entity_id: adId,
    new_value: { builder_id: input.builder_id ?? null, ad_type: input.ad_type, title: input.title },
    ip_address: actor.ip ?? null,
    user_agent: actor.userAgent ?? null,
  });

  const row = await findAdvertisementById(adId);
  return (await hydrateRows([row!]))[0]!;
}

export async function updateAdminAd(
  adId: number,
  input: UpdateAdminAdInput,
  actor: AdActor,
): Promise<AdvertisementDto> {
  const existing = await findAdvertisementById(adId);
  if (!existing) throw new NotFoundError('Advertisement not found.');

  const nextType = input.ad_type ?? existing.ad_type;
  const nextStart =
    input.starts_at !== undefined
      ? parseOptionalDate(input.starts_at, 'start')
      : existing.starts_at
        ? new Date(existing.starts_at)
        : null;
  const nextEnd =
    input.ends_at !== undefined
      ? parseOptionalDate(input.ends_at, 'end')
      : existing.ends_at
        ? new Date(existing.ends_at)
        : null;
  assertDateRange(nextStart, nextEnd);

  const nextVideoUrl = input.video_url !== undefined ? input.video_url : existing.video_url;
  const nextSlidesCount =
    input.slides !== undefined
      ? input.slides.length
      : ((await findSlidesByAdIds([adId])).get(adId)?.length ?? 0);
  if ((input.status ?? existing.status) === 'approved') {
    assertMediaPresent(nextType, nextSlidesCount, nextVideoUrl);
  }

  await withTransaction(async (trx) => {
    await updateAdvertisementRow(
      adId,
      {
        title: input.title ?? existing.title,
        subtitle: input.subtitle !== undefined ? input.subtitle : existing.subtitle,
        ad_type: nextType,
        builder_id: input.builder_id !== undefined ? input.builder_id : existing.builder_id !== null ? Number(existing.builder_id) : null,
        project_id: input.project_id !== undefined ? input.project_id : existing.project_id !== null ? Number(existing.project_id) : null,
        city_id: input.city_id !== undefined ? input.city_id : existing.city_id !== null ? Number(existing.city_id) : null,
        cta_label: input.cta_label !== undefined ? input.cta_label : existing.cta_label,
        cta_url: input.cta_url !== undefined ? input.cta_url : existing.cta_url,
        video_url: nextVideoUrl ?? null,
        video_poster_url: input.video_poster_url !== undefined ? input.video_poster_url : existing.video_poster_url,
        priority: input.priority ?? existing.priority,
        is_active: input.is_active !== undefined ? input.is_active : Boolean(existing.is_active),
        starts_at: nextStart,
        ends_at: nextEnd,
        status: input.status ?? existing.status,
      },
      trx,
    );
    if (input.slides !== undefined) {
      await replaceAdvertisementSlides(adId, nextType === 'carousel' ? input.slides : [], trx);
    } else if (nextType === 'video') {
      await replaceAdvertisementSlides(adId, [], trx);
    }
  });

  await logAudit({
    user_type: 'user',
    user_id: actor.userId,
    action: 'advertisement.admin_updated',
    entity_type: 'advertisement',
    entity_id: adId,
    ip_address: actor.ip ?? null,
    user_agent: actor.userAgent ?? null,
  });

  const updated = await findAdvertisementById(adId);
  return (await hydrateRows([updated!]))[0]!;
}

export async function approveAdminAd(adId: number, actor: AdActor): Promise<AdvertisementDto> {
  const existing = await findAdvertisementById(adId);
  if (!existing) throw new NotFoundError('Advertisement not found.');
  const slidesCount = (await findSlidesByAdIds([adId])).get(adId)?.length ?? 0;
  assertMediaPresent(existing.ad_type, slidesCount, existing.video_url);

  await updateAdvertisementRow(adId, {
    status: 'approved',
    rejection_reason: null,
    approved_by: actor.userId,
    approved_at: new Date(),
  });

  await logAudit({
    user_type: 'user',
    user_id: actor.userId,
    action: 'advertisement.approved',
    entity_type: 'advertisement',
    entity_id: adId,
    ip_address: actor.ip ?? null,
    user_agent: actor.userAgent ?? null,
  });

  const updated = await findAdvertisementById(adId);
  return (await hydrateRows([updated!]))[0]!;
}

export async function rejectAdminAd(
  adId: number,
  reason: string,
  actor: AdActor,
): Promise<AdvertisementDto> {
  const existing = await findAdvertisementById(adId);
  if (!existing) throw new NotFoundError('Advertisement not found.');

  await updateAdvertisementRow(adId, {
    status: 'rejected',
    rejection_reason: reason,
  });

  await logAudit({
    user_type: 'user',
    user_id: actor.userId,
    action: 'advertisement.rejected',
    entity_type: 'advertisement',
    entity_id: adId,
    new_value: { reason },
    ip_address: actor.ip ?? null,
    user_agent: actor.userAgent ?? null,
  });

  const updated = await findAdvertisementById(adId);
  return (await hydrateRows([updated!]))[0]!;
}

export async function toggleAdminAdActive(
  adId: number,
  isActive: boolean,
  actor: AdActor,
): Promise<AdvertisementDto> {
  const existing = await findAdvertisementById(adId);
  if (!existing) throw new NotFoundError('Advertisement not found.');
  await updateAdvertisementRow(adId, { is_active: isActive });
  await logAudit({
    user_type: 'user',
    user_id: actor.userId,
    action: isActive ? 'advertisement.activated' : 'advertisement.paused',
    entity_type: 'advertisement',
    entity_id: adId,
    new_value: { is_active: isActive },
    ip_address: actor.ip ?? null,
    user_agent: actor.userAgent ?? null,
  });
  const updated = await findAdvertisementById(adId);
  return (await hydrateRows([updated!]))[0]!;
}

export async function deleteAdminAd(adId: number, actor: AdActor): Promise<void> {
  const existing = await findAdvertisementById(adId);
  if (!existing) throw new NotFoundError('Advertisement not found.');
  await deleteAdvertisementRow(adId);
  await logAudit({
    user_type: 'user',
    user_id: actor.userId,
    action: 'advertisement.deleted',
    entity_type: 'advertisement',
    entity_id: adId,
    ip_address: actor.ip ?? null,
    user_agent: actor.userAgent ?? null,
  });
}

export async function uploadAdMediaFile(file: {
  buffer: Buffer;
  filename: string;
  mimeType: string;
}): Promise<{ file_id: string; url: string; media_type: 'image' | 'video' }> {
  const isVideo = ALLOWED_VIDEO_MIME.includes(file.mimeType);
  const isImage = ALLOWED_IMAGE_MIME.includes(file.mimeType);
  if (!isVideo && !isImage) {
    throw new BadRequestError(
      'Unsupported file type. Upload JPG/PNG/WebP images or MP4/WebM/MOV videos.',
    );
  }

  const stored = await storageService.uploadFile({
    category: 'projects',
    originalName: file.filename,
    mimeType: file.mimeType,
    buffer: file.buffer,
    uploadedBy: null,
    allowedMimeTypes: isVideo ? ALLOWED_VIDEO_MIME : ALLOWED_IMAGE_MIME,
    maxSizeBytes: isVideo ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES,
    metadata: { source: 'advertisement_management', media_type: isVideo ? 'video' : 'image' },
  });

  return {
    file_id: stored.id,
    url: `/api/v1/public/advertisements/files/${stored.id}`,
    media_type: isVideo ? 'video' : 'image',
  };
}
