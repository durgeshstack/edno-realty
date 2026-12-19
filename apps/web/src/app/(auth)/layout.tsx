import { AuthLayout } from '@/components/layouts/dashboard-layout';

export default function AuthGroupLayout({ children }: { children: React.ReactNode }) {
  return <AuthLayout>{children}</AuthLayout>;
}
