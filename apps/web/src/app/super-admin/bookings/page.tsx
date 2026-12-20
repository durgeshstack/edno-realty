import * as React from 'react';
import { BookingsListPage } from '@/features/bookings/components/bookings-list-page';

export default function SuperAdminBookingsPage(): React.JSX.Element {
  return <BookingsListPage roleScope="super_admin" />;
}
