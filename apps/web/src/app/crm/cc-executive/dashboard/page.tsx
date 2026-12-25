import { redirect } from 'next/navigation';

interface PageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function CcExecutiveDashboardRedirect({ searchParams }: PageProps) {
  const params = await searchParams;
  const qs = new URLSearchParams();
  if (typeof params.from === 'string') qs.set('from', params.from);
  if (typeof params.to === 'string') qs.set('to', params.to);
  const query = qs.toString();
  redirect(`/crm/call-center${query ? `?${query}` : ''}`);
}
