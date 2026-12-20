import * as React from 'react';
import { CommissionRuleDetailPage } from '@/features/commission-rules/components/commission-rule-detail-page';
import { decodeRouteId } from '@/lib/url-id';

interface PageProps {
  params: Promise<{ id: string }>;
}

export default async function SuperAdminCommissionRuleDetailRoute({ params }: PageProps): Promise<React.JSX.Element> {
  const { id } = await params;
  const decodedId = decodeRouteId(id);
  return <CommissionRuleDetailPage ruleId={decodedId} />;
}
