import * as React from 'react';
import { BookingsListPage } from '@/features/bookings/components/bookings-list-page';

export default function CityAdminBookingsVerificationPage(): React.JSX.Element {
  return <BookingsListPage roleScope="city_admin" scopedCityId={1} />;
}
