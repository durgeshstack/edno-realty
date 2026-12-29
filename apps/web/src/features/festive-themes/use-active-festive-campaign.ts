'use client';

import { useQuery } from '@tanstack/react-query';
import { fetchActiveFestiveCampaign, type FestiveCampaign } from './festive-themes.api';

/**
 * Lightweight, non-blocking hook that returns the highest-priority active
 * festive campaign (or null). Falls back cleanly to null on any error.
 */
export function useActiveFestiveCampaign(): FestiveCampaign | null {
  const { data } = useQuery({
    queryKey: ['public', 'festive-active'],
    queryFn: fetchActiveFestiveCampaign,
    staleTime: 60_000,
    retry: 0,
    throwOnError: false,
  });
  return data ?? null;
}
