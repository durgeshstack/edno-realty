import { redirect } from 'next/navigation';

export default function Page() {
  redirect('/crm/sales-executive/account?tab=notifications');
}
