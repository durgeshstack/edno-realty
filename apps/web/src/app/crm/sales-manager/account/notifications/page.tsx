import { redirect } from 'next/navigation';

export default function Page() {
  redirect('/crm/sales-manager/account?tab=notifications');
}
