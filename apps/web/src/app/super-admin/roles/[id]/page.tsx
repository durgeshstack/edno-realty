import type { Metadata } from 'next';
import { RoleDetailPage } from '@/features/roles/components/role-detail-page';
import { decodeRouteId } from '@/lib/url-id';

export const metadata: Metadata = {
  title: 'Role Permissions | Super Admin | Edno Realty',
  description: 'Configure module-by-action permission matrix, view assigned users, and audit logs.',
};

export default async function SuperAdminRoleDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const roleId = decodeRouteId(id);
  return <RoleDetailPage roleId={roleId ?? -1} />;
}
