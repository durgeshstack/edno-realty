import type { Metadata } from 'next';
import { formatAvailabilityLabel, formatPriceRangeInr } from '@/features/discovery/utils/format';
import { resolveMediaUrl } from '@/lib/api-client';
import { buildAbsoluteUrl, getSiteUrl } from '@/lib/seo';
import { formatProjectName } from '@/lib/utils';
import type { PropertyDetailData } from '../types/property-detail.types';
import { buildProjectDetailHref } from './slug';

export function buildProjectMetadata(project: PropertyDetailData | null): Metadata {
  if (!project) {
    return {
      title: 'Project Details | EDNO Realty',
      description: 'Explore RERA-aligned residential and commercial projects on EDNO Realty.',
    };
  }

  const priceText = formatPriceRangeInr(project.price_range.min, project.price_range.max);
  const locationText = project.location
    ? `${project.location}, ${project.city.name}`
    : project.city.name;
  const displayName = formatProjectName(project.name);
  const title = `${displayName}, ${locationText} | ${priceText} | EDNO Realty`;
  const description = [
    `${displayName} by ${project.builder.name} in ${locationText}.`,
    `${formatAvailabilityLabel(project.available_units_count)} (${priceText}).`,
    project.unit_types_available.length > 0 ? project.unit_types_available.join(', ') + '.' : '',
    project.rera_number ? `RERA: ${project.rera_number}.` : '',
    'Enquire now.',
  ]
    .filter(Boolean)
    .join(' ');

  const ogImage = project.media_summary.primary_image_url
    ? resolveMediaUrl(project.media_summary.primary_image_url)
    : undefined;

  return {
    title,
    description,
    alternates: {
      canonical: project.share_url,
    },
    openGraph: {
      title: `${formatProjectName(project.name)} — ${project.city.name}`,
      description: `${formatAvailabilityLabel(project.available_units_count)} (${priceText}). Book a site visit.`,
      url: project.share_url,
      type: 'website',
      images: ogImage ? [{ url: ogImage }] : undefined,
    },
    twitter: {
      card: 'summary_large_image',
      title: `${formatProjectName(project.name)} — ${project.city.name}`,
      description,
      images: ogImage ? [ogImage] : undefined,
    },
  };
}

export function buildProjectJsonLd(project: PropertyDetailData): Record<string, unknown> {
  const ogImage = project.media_summary.primary_image_url
    ? resolveMediaUrl(project.media_summary.primary_image_url)
    : null;
  const displayName = formatProjectName(project.name);
  const canonicalUrl =
    project.share_url || buildAbsoluteUrl(buildProjectDetailHref(project.id, project.name));
  const siteUrl = getSiteUrl();

  const hasPrice = project.price_range.min !== null || project.price_range.max !== null;
  const lowPrice = project.price_range.min ?? project.price_range.max;
  const highPrice = project.price_range.max ?? project.price_range.min;

  const projectNode: Record<string, unknown> = {
    '@type': project.project_type.toLowerCase() === 'commercial' ? 'Place' : 'Residence',
    name: displayName,
    url: canonicalUrl,
    description: project.description ?? undefined,
    address: {
      '@type': 'PostalAddress',
      streetAddress: project.location ?? undefined,
      addressLocality: project.city.name,
      addressRegion: project.city.state_name || project.city.state_code,
      addressCountry: 'IN',
    },
    ...(project.latitude !== null && project.longitude !== null
      ? {
          geo: {
            '@type': 'GeoCoordinates',
            latitude: project.latitude,
            longitude: project.longitude,
          },
        }
      : {}),
    ...(ogImage ? { image: [ogImage] } : {}),
    brand: {
      '@type': 'Organization',
      name: project.builder.name,
    },
    ...(hasPrice
      ? {
          offers: {
            '@type': 'AggregateOffer',
            priceCurrency: 'INR',
            lowPrice,
            highPrice,
            offerCount: project.available_units_count,
            availability:
              project.available_units_count > 0
                ? 'https://schema.org/InStock'
                : 'https://schema.org/OutOfStock',
            url: canonicalUrl,
          },
        }
      : {}),
  };

  const breadcrumbNode: Record<string, unknown> = {
    '@type': 'BreadcrumbList',
    itemListElement: [
      {
        '@type': 'ListItem',
        position: 1,
        name: 'Home',
        item: siteUrl,
      },
      {
        '@type': 'ListItem',
        position: 2,
        name: project.city.name,
        item: `${siteUrl}/?city_id=${project.city.id}`,
      },
      {
        '@type': 'ListItem',
        position: 3,
        name: displayName,
        item: canonicalUrl,
      },
    ],
  };

  return {
    '@context': 'https://schema.org',
    '@graph': [projectNode, breadcrumbNode],
  };
}
