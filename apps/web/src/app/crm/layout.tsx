import type { ReactNode } from 'react';
import { CrmPersistentLayout } from '@/features/crm-workspace/components/crm-persistent-layout';

export default function CrmLayout({ children }: { children: ReactNode }) {
  return <CrmPersistentLayout>{children}</CrmPersistentLayout>;
}
