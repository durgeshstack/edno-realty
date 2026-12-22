import { notFound } from 'next/navigation';
import { EmployeeDetailPage } from '@/features/employees/components/employee-detail-page';
import { decodeRouteId } from '@/lib/url-id';

export default async function CityAdminEmployeeDetailRoute({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const decoded = decodeRouteId(id);
  const numericId = decoded ?? (/^\d+$/.test(id) ? Number(id) : null);

  if (!numericId || numericId <= 0) {
    notFound();
  }

  return <EmployeeDetailPage employeeId={numericId} />;
}
