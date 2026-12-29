import { env } from '../../config/env.js';
import { BadRequestError, ConflictError, NotFoundError } from '../../core/errors/index.js';
import { storageService } from '../../core/storage/index.js';
import { logAudit } from '../audit/audit.service.js';
import {
  deleteFestiveCampaignRow,
  findActiveFestiveCampaign,
  findFestiveCampaignById,
  findFestiveCampaignBySlug,
  insertFestiveCampaign,
  listFestiveCampaigns,
  updateFestiveCampaignRow,
} from './festive-campaigns.repository.js';
import type {
  CreateFestiveCampaignInput,
  GenerateAiAssetInput,
  UpdateFestiveCampaignInput,
} from './festive-campaigns.schema.js';
import type {
  FestiveCampaignDto,
  FestiveCampaignRow,
  FestiveCampaignStatus,
} from './festive-campaigns.types.js';

function slugify(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 140);
}

function toIso(value: string | Date): string {
  const d = value instanceof Date ? value : new Date(value);
  return Number.isFinite(d.getTime()) ? d.toISOString() : new Date().toISOString();
}

function computeStatus(row: FestiveCampaignRow): FestiveCampaignStatus {
  if (!row.is_active) return 'draft';
  const now = Date.now();
  const start = new Date(row.starts_at).getTime();
  const end = new Date(row.ends_at).getTime();
  if (Number.isFinite(start) && now < start) return 'scheduled';
  if (Number.isFinite(end) && now > end) return 'expired';
  return 'live';
}

function toDto(row: FestiveCampaignRow): FestiveCampaignDto {
  return {
    id: Number(row.id),
    name: String(row.name),
    slug: String(row.slug),
    theme_key: row.theme_key,
    logo_variant: row.logo_variant,
    custom_logo_url: row.custom_logo_url ? String(row.custom_logo_url) : null,
    banner_enabled: Boolean(row.banner_enabled),
    banner_placement: row.banner_placement,
    banner_headline: row.banner_headline ? String(row.banner_headline) : null,
    banner_subtext: row.banner_subtext ? String(row.banner_subtext) : null,
    banner_image_url: row.banner_image_url ? String(row.banner_image_url) : null,
    mobile_image_url: row.mobile_image_url ? String(row.mobile_image_url) : null,
    cta_label: row.cta_label ? String(row.cta_label) : null,
    cta_url: row.cta_url ? String(row.cta_url) : null,
    accent_color: row.accent_color ? String(row.accent_color) : null,
    is_dismissible: Boolean(row.is_dismissible),
    starts_at: toIso(row.starts_at),
    ends_at: toIso(row.ends_at),
    priority: Number(row.priority ?? 0),
    is_active: Boolean(row.is_active),
    status: computeStatus(row),
    created_at: toIso(row.created_at),
    updated_at: toIso(row.updated_at),
  };
}

function validateSchedule(startsAt: string, endsAt: string): { start: Date; end: Date } {
  const start = new Date(startsAt);
  const end = new Date(endsAt);
  if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime())) {
    throw new BadRequestError('Invalid start or end date/time.');
  }
  if (end.getTime() <= start.getTime()) {
    throw new BadRequestError('End date/time must be after start date/time.');
  }
  return { start, end };
}

export async function getPublicActiveFestiveCampaign(): Promise<
  FestiveCampaignDto | { theme_key: 'none' }
> {
  const row = await findActiveFestiveCampaign();
  if (!row) return { theme_key: 'none' };
  return toDto(row);
}

export async function getAllFestiveCampaigns(): Promise<FestiveCampaignDto[]> {
  const rows = await listFestiveCampaigns();
  return rows.map(toDto);
}

export async function createFestiveCampaign(
  input: CreateFestiveCampaignInput,
  actor: { id: number | null; ip?: string | null; userAgent?: string | null },
): Promise<FestiveCampaignDto> {
  const { start, end } = validateSchedule(input.starts_at, input.ends_at);
  const slug = input.slug || `${slugify(input.name)}-${Date.now().toString(36).slice(-4)}`;
  const existingSlug = await findFestiveCampaignBySlug(slug);
  if (existingSlug) {
    throw new ConflictError(`A campaign with slug "${slug}" already exists.`);
  }

  const row = await insertFestiveCampaign({
    name: input.name,
    slug,
    theme_key: input.theme_key,
    logo_variant: input.logo_variant,
    custom_logo_url: input.custom_logo_url ?? null,
    banner_enabled: input.banner_enabled,
    banner_placement: input.banner_placement,
    banner_headline: input.banner_headline ?? null,
    banner_subtext: input.banner_subtext ?? null,
    banner_image_url: input.banner_image_url ?? null,
    mobile_image_url: input.mobile_image_url ?? null,
    cta_label: input.cta_label ?? null,
    cta_url: input.cta_url ?? null,
    accent_color: input.accent_color ?? null,
    is_dismissible: input.is_dismissible,
    starts_at: start,
    ends_at: end,
    priority: input.priority,
    is_active: input.is_active,
    created_by: actor.id,
  });

  await logAudit({
    user_type: 'user',
    user_id: actor.id,
    entity_type: 'festive_campaign',
    entity_id: Number(row.id),
    entity_label: row.name,
    action: 'create',
    new_value: { theme_key: row.theme_key, logo_variant: row.logo_variant, is_active: row.is_active },
    ip_address: actor.ip ?? null,
    user_agent: actor.userAgent ?? null,
  });

  return toDto(row);
}

export async function updateFestiveCampaign(
  id: number,
  input: UpdateFestiveCampaignInput,
  actor: { id: number | null; ip?: string | null; userAgent?: string | null },
): Promise<FestiveCampaignDto> {
  const existing = await findFestiveCampaignById(id);
  if (!existing) throw new NotFoundError('Festive campaign not found');

  const nextStartsAt = input.starts_at ?? toIso(existing.starts_at);
  const nextEndsAt = input.ends_at ?? toIso(existing.ends_at);
  const { start, end } = validateSchedule(nextStartsAt, nextEndsAt);

  if (input.slug && input.slug !== existing.slug) {
    const dup = await findFestiveCampaignBySlug(input.slug, id);
    if (dup) throw new ConflictError(`A campaign with slug "${input.slug}" already exists.`);
  }

  const patch: Record<string, unknown> = { starts_at: start, ends_at: end };
  if (input.name !== undefined) patch.name = input.name;
  if (input.slug !== undefined) patch.slug = input.slug;
  if (input.theme_key !== undefined) patch.theme_key = input.theme_key;
  if (input.logo_variant !== undefined) patch.logo_variant = input.logo_variant;
  if (input.custom_logo_url !== undefined) patch.custom_logo_url = input.custom_logo_url;
  if (input.banner_enabled !== undefined) patch.banner_enabled = input.banner_enabled;
  if (input.banner_placement !== undefined) patch.banner_placement = input.banner_placement;
  if (input.banner_headline !== undefined) patch.banner_headline = input.banner_headline;
  if (input.banner_subtext !== undefined) patch.banner_subtext = input.banner_subtext;
  if (input.banner_image_url !== undefined) patch.banner_image_url = input.banner_image_url;
  if (input.mobile_image_url !== undefined) patch.mobile_image_url = input.mobile_image_url;
  if (input.cta_label !== undefined) patch.cta_label = input.cta_label;
  if (input.cta_url !== undefined) patch.cta_url = input.cta_url;
  if (input.accent_color !== undefined) patch.accent_color = input.accent_color;
  if (input.is_dismissible !== undefined) patch.is_dismissible = input.is_dismissible;
  if (input.priority !== undefined) patch.priority = input.priority;
  if (input.is_active !== undefined) patch.is_active = input.is_active;

  const row = await updateFestiveCampaignRow(id, patch);

  await logAudit({
    user_type: 'user',
    user_id: actor.id,
    entity_type: 'festive_campaign',
    entity_id: id,
    entity_label: row.name,
    action: 'update',
    old_value: { is_active: existing.is_active, theme_key: existing.theme_key },
    new_value: { is_active: row.is_active, theme_key: row.theme_key },
    ip_address: actor.ip ?? null,
    user_agent: actor.userAgent ?? null,
  });

  return toDto(row);
}

export async function deleteFestiveCampaign(id: number, actorId: number | null): Promise<void> {
  const existing = await findFestiveCampaignById(id);
  if (!existing) throw new NotFoundError('Festive campaign not found');
  await deleteFestiveCampaignRow(id);
  await logAudit({
    user_type: 'user',
    user_id: actorId,
    entity_type: 'festive_campaign',
    entity_id: id,
    entity_label: existing.name,
    action: 'delete',
  });
}

const CLOUDFLARE_MODEL = '@cf/black-forest-labs/flux-1-schnell';

export async function generateFestiveAiAsset(
  input: GenerateAiAssetInput,
  campaignId: number | null,
  actor: { id: number | null; ip?: string | null; userAgent?: string | null },
): Promise<{ file_id: string; url: string; campaign?: FestiveCampaignDto }> {
  const apiKey = env.CLOUDFARE_API_KEY || env.CLOUDFLARE_API_KEY;
  const accountId = env.CLOUDFLARE_ACCOUNT_ID;

  if (!apiKey || !accountId) {
    throw new BadRequestError(
      'Cloudflare Workers AI is not configured. Set CLOUDFARE_API_KEY and CLOUDFLARE_ACCOUNT_ID in .env.',
    );
  }

  const styleHint =
    input.kind === 'logo'
      ? 'Minimal clean flat vector brand emblem badge on clean dark transparent-style background, centered, crisp edges, no text.'
      : 'Clean modern architectural real-estate festive campaign banner artwork, tasteful lighting, no small unreadable text, no watermarks.';

  const fullPrompt = `${styleHint} Theme: ${input.theme_key ?? 'festive'}. ${input.prompt}`;

  const endpoint = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/ai/run/${CLOUDFLARE_MODEL}`;
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ prompt: fullPrompt, steps: 4 }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new BadRequestError(
      `Cloudflare AI generation failed (${res.status}). ${errText.slice(0, 200)}`.trim(),
    );
  }

  const ct = res.headers.get('content-type') ?? '';
  let buffer: Buffer;
  let mimeType = 'image/jpeg';

  if (ct.includes('application/json')) {
    const json = (await res.json()) as {
      result?: { image?: string };
      errors?: Array<{ message?: string }>;
    };
    const b64 = json.result?.image;
    if (!b64) {
      throw new BadRequestError(
        json.errors?.[0]?.message ?? 'AI provider returned no image data.',
      );
    }
    buffer = Buffer.from(b64, 'base64');
    if (buffer.length > 4 && buffer[0] === 0x89 && buffer[1] === 0x50) mimeType = 'image/png';
  } else {
    buffer = Buffer.from(await res.arrayBuffer());
    mimeType = ct.includes('png') ? 'image/png' : 'image/jpeg';
  }

  const ext = mimeType === 'image/png' ? 'png' : 'jpg';
  const stored = await storageService.uploadFile({
    category: 'projects',
    originalName: `festive-${input.kind}-${Date.now()}.${ext}`,
    mimeType,
    buffer,
    uploadedBy: null,
    allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp'],
    maxSizeBytes: 5 * 1024 * 1024,
    metadata: { source: 'cloudflare_workers_ai', kind: input.kind, campaign_id: campaignId },
  });

  const url = `/api/v1/public/festive-active/files/${stored.id}`;
  let campaignDto: FestiveCampaignDto | undefined;

  if (campaignId !== null) {
    const existing = await findFestiveCampaignById(campaignId);
    if (!existing) throw new NotFoundError('Festive campaign not found');
    const updated = await updateFestiveCampaignRow(
      campaignId,
      input.kind === 'logo' ? { custom_logo_url: url } : { banner_image_url: url },
    );
    campaignDto = toDto(updated);
  }

  await logAudit({
    user_type: 'user',
    user_id: actor.id,
    entity_type: 'festive_campaign',
    entity_id: campaignId ?? 0,
    entity_label: `AI ${input.kind}`,
    action: 'ai_generate_asset',
    new_value: { file_id: stored.id, kind: input.kind, prompt: input.prompt.slice(0, 200) },
    ip_address: actor.ip ?? null,
    user_agent: actor.userAgent ?? null,
  });

  return { file_id: String(stored.id), url, campaign: campaignDto };
}
