import { BuilderCommissionsPage } from '@/features/finance/components/builder-commissions-page';

export default function AccountantBuilderCommissionsPage() {
  return (
    <BuilderCommissionsPage
      backHref="/accountant/dashboard"
      backLabel="Back to Dashboard"
      detailBasePath="/accountant/builder-commissions"
    />
  );
}
