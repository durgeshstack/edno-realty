import { redirect } from 'next/navigation';

export default function RedirectCityAdmins() {
  redirect('/super-admin/users?tab=city-admins');
}
