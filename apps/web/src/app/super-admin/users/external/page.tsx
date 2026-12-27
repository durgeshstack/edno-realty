import { redirect } from 'next/navigation';

export default function RedirectExternalUsers() {
  redirect('/super-admin/users?tab=external');
}
