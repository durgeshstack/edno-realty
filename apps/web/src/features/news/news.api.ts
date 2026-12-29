import type { ApiSuccessResponse } from '@real-estate/shared';
import { apiClient } from '@/lib/api-client';

export interface NewsArticle {
  id: string;
  title: string;
  description: string;
  url: string;
  author: string | null;
  image: string | null;
  language: string;
  category: string[];
  published: string;
  is_local?: boolean;
}

export interface NewsListResponse {
  city: string | null;
  fallback_used?: boolean;
  articles: NewsArticle[];
  total: number;
}

export async function fetchLatestNews(params?: {
  language?: string;
  city?: string | null;
  q?: string;
}): Promise<NewsListResponse> {
  const res = await apiClient.get<ApiSuccessResponse<NewsListResponse>>('/public/news', {
    skipAuth: true,
    params: {
      language: params?.language ?? 'en',
      city: params?.city && params.city !== 'all' ? params.city : undefined,
      q: params?.q?.trim() || undefined,
    },
  });
  return res.data;
}
