import * as React from 'react';
import { CommissionRuleEditorPage } from '@/features/commission-rules/components/commission-rule-editor-page';
import { decodeRouteId } from '@/lib/url-id';

interface PageProps {
  params: Promise<{ id: string }>;
}

export default async function SuperAdminCommissionRuleEditRoute({ params }: PageProps): Promise<React.JSX.Element> {
  const { id } = await params;
  const decodedId = decodeRouteId(id);
  return <CommissionRuleEditorPage ruleId={decodedId} />;
}
