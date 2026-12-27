import { AccountantReportViewPage } from '@/features/finance/components/accountant-reports-pages';
export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return <AccountantReportViewPage slug={slug} />;
}
