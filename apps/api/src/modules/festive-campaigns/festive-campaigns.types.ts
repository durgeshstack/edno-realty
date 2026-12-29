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

export interface FestiveCampaignRow {
  id: string | number;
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
  starts_at: string | Date;
  ends_at: string | Date;
  priority: number;
  is_active: boolean;
  created_by: string | number | null;
  created_at: string | Date;
  updated_at: string | Date;
}

export interface FestiveCampaignDto {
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
