import type { ApiSuccessResponse } from '@real-estate/shared';
import { apiClient } from '@/lib/api-client';

export type FestiveThemeKey =
  | 'none'
  | 'diwali'
  | 'holi'
  | 'republic_day'
  | 'independence_day'
  | 'eid'
  | 'christmas'
  | 'new_year'
  | 'custom';

export type FestiveLogoVariant =
  | 'default'
  | 'diwali_deepak'
  | 'holi_colors'
  | 'tricolor'
  | 'christmas'
  | 'new_year'
  | 'custom_image';

export type FestiveBannerPlacement = 'top_ribbon' | 'hero_badge' | 'promo_card';
export type FestiveCampaignStatus = 'live' | 'scheduled' | 'expired' | 'draft';

export interface FestiveCampaign {
  id: number;
  name: string;
  slug: string;
  theme_key: FestiveThemeKey;
  logo_variant: FestiveLogoVariant;
  custom_logo_url: string | null;
  banner_enabled: boolean;
  banner_placement: FestiveBannerPlacement;
  banner_headline: string | null;
  banner_subtext: string | null;
  banner_image_url: string | null;
  mobile_image_url: string | null;
  cta_label: string | null;
  cta_url: string | null;
  accent_color: string | null;
  is_dismissible: boolean;
  starts_at: string;
  ends_at: string;
  priority: number;
  is_active: boolean;
  status: FestiveCampaignStatus;
  created_at: string;
  updated_at: string;
}

export type ActiveFestiveResponse = FestiveCampaign | { theme_key: 'none' };

export interface UpsertFestiveCampaignPayload {
  name: string;
  slug?: string;
  theme_key: FestiveThemeKey;
  logo_variant: FestiveLogoVariant;
  custom_logo_url?: string | null;
  banner_enabled: boolean;
  banner_placement: FestiveBannerPlacement;
  banner_headline?: string | null;
  banner_subtext?: string | null;
  banner_image_url?: string | null;
  mobile_image_url?: string | null;
  cta_label?: string | null;
  cta_url?: string | null;
  accent_color?: string | null;
  is_dismissible: boolean;
  starts_at: string;
  ends_at: string;
  priority: number;
  is_active: boolean;
}

export const THEME_DEFAULT_PROMPTS: Record<FestiveThemeKey, string> = {
  none: 'Minimal clean architectural real estate banner',
  diwali:
    'Warm golden Diwali diyas illuminating a luxury modern residential balcony at twilight, subtle bokeh lights',
  holi:
    'Tasteful vibrant Holi gulal powder splashes in magenta, saffron, and teal framing modern white architecture',
  republic_day:
    'Minimalist saffron, white, and green architectural light ribbon illuminating modern Indian skyline at dawn',
  independence_day:
    'Elegant tricolor sunrise glow over contemporary Indian residential towers, subtle celebratory ribbon motif',
  eid:
    'Serene crescent moon and warm golden geometric lantern glow over a luxury modern courtyard residence',
  christmas:
    'Subtle warm fairy lights and elegant pine accents framing a luxury modern home entrance at evening',
  new_year:
    'Luxury modern skyline at night with subtle champagne-gold bokeh fireworks celebrating the New Year',
  custom: 'Premium modern real-estate seasonal promotional banner with tasteful architectural lighting',
};

export async function fetchActiveFestiveCampaign(): Promise<FestiveCampaign | null> {
  try {
    const res = await apiClient.get<ApiSuccessResponse<ActiveFestiveResponse>>(
      '/public/festive-active',
      { skipAuth: true },
    );
    const data = res.data;
    if (!data || data.theme_key === 'none' || !('id' in data)) return null;
    return data;
  } catch {
    return null;
  }
}

export async function fetchFestiveCampaigns(): Promise<FestiveCampaign[]> {
  const res = await apiClient.get<ApiSuccessResponse<FestiveCampaign[]>>(
    '/super-admin/festive-campaigns',
  );
  return res.data ?? [];
}

export async function createFestiveCampaignApi(
  payload: UpsertFestiveCampaignPayload,
): Promise<FestiveCampaign> {
  const res = await apiClient.post<ApiSuccessResponse<FestiveCampaign>>(
    '/super-admin/festive-campaigns',
    payload,
  );
  return res.data;
}

export async function updateFestiveCampaignApi(
  id: number,
  payload: Partial<UpsertFestiveCampaignPayload>,
): Promise<FestiveCampaign> {
  const res = await apiClient.put<ApiSuccessResponse<FestiveCampaign>>(
    `/super-admin/festive-campaigns/${id}`,
    payload,
  );
  return res.data;
}

export async function deleteFestiveCampaignApi(id: number): Promise<void> {
  await apiClient.delete(`/super-admin/festive-campaigns/${id}`);
}

export async function generateFestiveAiAssetApi(payload: {
  prompt: string;
  kind: 'banner' | 'logo';
  theme_key?: FestiveThemeKey;
  campaignId?: number;
}): Promise<{ file_id: string; url: string }> {
  const endpoint = payload.campaignId
    ? `/super-admin/festive-campaigns/${payload.campaignId}/generate-ai-banner`
    : '/super-admin/festive-campaigns/generate-ai-asset';
  const res = await apiClient.post<ApiSuccessResponse<{ file_id: string; url: string }>>(endpoint, {
    prompt: payload.prompt,
    kind: payload.kind,
    theme_key: payload.theme_key,
  });
  return res.data;
}
