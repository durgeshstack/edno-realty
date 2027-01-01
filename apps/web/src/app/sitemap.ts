import type { MetadataRoute } from 'next';
import type { ApiSuccessResponse } from '@real-estate/shared';
import { buildProjectDetailHref } from '@/features/property-detail/utils/slug';
import { getApiBaseUrl } from '@/lib/api-client';
import { getSiteUrl } from '@/lib/seo';

interface SitemapProjectItem {
  id: number;
  name: string;
  updated_at?: string | null;
}

interface SitemapDiscoveryResponse {
  projects?: SitemapProjectItem[];
  items?: SitemapProjectItem[];
  pagination?: {
    total_pages?: number;
  };
}

interface SitemapCollectionItem {
  slug: string;
}

async function fetchPublishedProjectsForSitemap(): Promise<SitemapProjectItem[]> {
  try {
    const base = getApiBaseUrl();
    const collected: SitemapProjectItem[] = [];
    const limit = 100;
    let page = 1;
    let totalPages = 1;
    const maxPages = 20;

    while (page <= totalPages && page <= maxPages) {
      const res = await fetch(`${base}/customer/discovery/projects?page=${page}&limit=${limit}`, {
        next: { revalidate: 3600 },
      });
      if (!res.ok) break;

      const json = (await res.json()) as ApiSuccessResponse<SitemapDiscoveryResponse>;
      if (!json.success || !json.data) break;

      const batch = json.data.projects ?? json.data.items ?? [];
      collected.push(...batch);
      totalPages = json.data.pagination?.total_pages ?? 1;
      if (batch.length === 0) break;
      page += 1;
    }

    return collected;
  } catch {
    return [];
  }
}

async function fetchCuratedCollectionsForSitemap(): Promise<SitemapCollectionItem[]> {
  try {
    const base = getApiBaseUrl();
    const res = await fetch(`${base}/public/curated-collections?limit=50`, {
      next: { revalidate: 3600 },
    });
    if (!res.ok) return [];

    const json = (await res.json()) as ApiSuccessResponse<{
      collections?: SitemapCollectionItem[];
    }>;
    return json.success ? (json.data.collections ?? []) : [];
  } catch {
    return [];
  }
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const siteUrl = getSiteUrl();
  const now = new Date();

  const staticRoutes: MetadataRoute.Sitemap = [
    {
      url: siteUrl,
      lastModified: now,
      changeFrequency: 'daily',
      priority: 1,
    },
    {
      url: `${siteUrl}/builders`,
      lastModified: now,
      changeFrequency: 'weekly',
      priority: 0.7,
    },
    {
      url: `${siteUrl}/partners`,
      lastModified: now,
      changeFrequency: 'weekly',
      priority: 0.7,
    },
    {
      url: `${siteUrl}/news`,
      lastModified: now,
      changeFrequency: 'daily',
      priority: 0.8,
    },
  ];

  const [projects, collections] = await Promise.all([
    fetchPublishedProjectsForSitemap(),
    fetchCuratedCollectionsForSitemap(),
  ]);

  const seenUrls = new Set<string>(staticRoutes.map((entry) => entry.url));
  const dynamicRoutes: MetadataRoute.Sitemap = [];

  for (const collection of collections) {
    if (!collection.slug) continue;
    const url = `${siteUrl}/collections/${encodeURIComponent(collection.slug)}`;
    if (seenUrls.has(url)) continue;
    seenUrls.add(url);
    dynamicRoutes.push({
      url,
      lastModified: now,
      changeFrequency: 'weekly',
      priority: 0.8,
    });
  }

  for (const project of projects) {
    if (!project.id || !project.name) continue;
    const url = `${siteUrl}${buildProjectDetailHref(project.id, project.name)}`;
    if (seenUrls.has(url)) continue;
    seenUrls.add(url);
    const updatedAt = project.updated_at ? new Date(project.updated_at) : now;
    dynamicRoutes.push({
      url,
      lastModified: Number.isNaN(updatedAt.getTime()) ? now : updatedAt,
      changeFrequency: 'weekly',
      priority: 0.9,
    });
  }

  return [...staticRoutes, ...dynamicRoutes];
}
