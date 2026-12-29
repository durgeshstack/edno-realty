import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { HTTP_STATUS } from '@real-estate/shared';
import { env } from '../../config/env.js';
import { AppError } from '../../core/errors/index.js';
import { sendSuccess } from '../../utils/response.js';
import { parseOrThrow } from '../../utils/validate.js';

const newsQuerySchema = z.object({
  language: z.string().trim().min(2).max(5).optional().default('en'),
  city: z.string().trim().max(60).optional(),
  q: z.string().trim().max(80).optional(),
});

export interface NewsArticleItem {
  id: string;
  title: string;
  description: string;
  url: string;
  author: string | null;
  image: string | null;
  language: string;
  category: string[];
  published: string;
  is_local: boolean;
}

interface CurrentsApiResponse {
  status?: string;
  news?: Array<{
    id?: string;
    title?: string;
    description?: string;
    url?: string;
    author?: string;
    image?: string;
    language?: string;
    category?: string[];
    published?: string;
  }>;
}

const CACHE_TTL_MS = 15 * 60 * 1000;
const cache = new Map<string, { expiresAt: number; articles: NewsArticleItem[] }>();

function normalizeImageUrl(raw: string | undefined): string | null {
  if (!raw || raw === 'None' || raw === 'null') return null;
  if (raw.startsWith('https://') || raw.startsWith('http://')) return raw;
  return null;
}

async function fetchCurrentsSearch(
  apiKey: string,
  keywords: string,
  language: string,
  isLocal: boolean,
): Promise<NewsArticleItem[]> {
  const url = new URL('https://api.currentsapi.services/v1/search');
  url.searchParams.set('language', language);
  url.searchParams.set('country', 'IN');
  url.searchParams.set('keywords', keywords);

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10_000);
  try {
    const res = await fetch(url.toString(), {
      method: 'GET',
      headers: { Authorization: `Bearer ${apiKey}` },
      signal: controller.signal,
    });
    if (!res.ok) return [];
    const payload = (await res.json()) as CurrentsApiResponse;
    return (payload.news ?? [])
      .filter((item) => Boolean(item.title && item.url))
      .map((item, idx) => ({
        id: item.id || `${idx}-${item.url ?? ''}`,
        title: String(item.title ?? '').trim(),
        description: String(item.description ?? '').trim(),
        url: String(item.url ?? '').trim(),
        author: item.author && item.author !== 'None' ? String(item.author).trim() : null,
        image: normalizeImageUrl(item.image),
        language: String(item.language ?? language),
        category: Array.isArray(item.category)
          ? item.category.map((c) => String(c).trim()).filter(Boolean)
          : [],
        published: item.published ? String(item.published) : new Date().toISOString(),
        is_local: isLocal,
      }));
  } finally {
    clearTimeout(timeout);
  }
}

export async function publicNewsRoutes(app: FastifyInstance): Promise<void> {
  app.get('/news', async (req: FastifyRequest, reply: FastifyReply) => {
    const query = parseOrThrow(newsQuerySchema, req.query ?? {});
    const apiKey = env.NEWS_API_KEY.trim();

    if (!apiKey) {
      throw new AppError('News service is not configured yet.', {
        statusCode: HTTP_STATUS.SERVICE_UNAVAILABLE,
        code: 'NEWS_NOT_CONFIGURED',
      });
    }

    const cityClean = query.city?.trim() || '';
    const isAllIndia = !cityClean || cityClean.toLowerCase() === 'all';
    const cacheKey = `${query.language.toLowerCase()}::${isAllIndia ? 'india' : cityClean.toLowerCase()}`;
    const now = Date.now();
    let articles: NewsArticleItem[] = [];
    let fallbackUsed = false;

    const cached = cache.get(cacheKey);
    if (cached && cached.expiresAt > now) {
      articles = cached.articles;
    } else {
      try {
        if (!isAllIndia) {
          const localArticles = await fetchCurrentsSearch(
            apiKey,
            `${cityClean} real estate`,
            query.language,
            true,
          );
          if (localArticles.length >= 3) {
            articles = localArticles;
          } else {
            // Merge local articles first, then broaden to India real estate news
            const indiaArticles = await fetchCurrentsSearch(
              apiKey,
              'real estate India property housing RERA',
              query.language,
              false,
            );
            const seen = new Set(localArticles.map((a) => a.url));
            articles = [
              ...localArticles,
              ...indiaArticles.filter((a) => !seen.has(a.url)),
            ];
            fallbackUsed = true;
          }
        } else {
          articles = await fetchCurrentsSearch(
            apiKey,
            'real estate India property housing RERA',
            query.language,
            false,
          );
        }

        if (articles.length > 0) {
          cache.set(cacheKey, { expiresAt: now + CACHE_TTL_MS, articles });
        } else if (cached) {
          articles = cached.articles;
        }
      } catch (err) {
        req.log.warn({ err }, 'Currents API real estate news request failed');
        if (cached) {
          articles = cached.articles;
        } else {
          throw new AppError(
            'Unable to reach the news service right now. Please try again shortly.',
            {
              statusCode: HTTP_STATUS.SERVICE_UNAVAILABLE,
              code: 'NEWS_UPSTREAM_ERROR',
            },
          );
        }
      }
    }

    const search = query.q?.toLowerCase();
    const filtered = search
      ? articles.filter(
          (a) =>
            a.title.toLowerCase().includes(search) ||
            a.description.toLowerCase().includes(search),
        )
      : articles;

    return sendSuccess(reply, {
      city: isAllIndia ? null : cityClean,
      fallback_used: fallbackUsed,
      articles: filtered,
      total: filtered.length,
    });
  });
}

