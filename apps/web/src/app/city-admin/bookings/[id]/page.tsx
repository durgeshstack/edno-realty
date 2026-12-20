import * as React from 'react';
import { BookingDetailPage } from '@/features/bookings/components/booking-detail-page';
import { decodeRouteId } from '@/lib/url-id';

interface PageProps {
  params: Promise<{ id: string }>;
}

export default async function CityAdminBookingDetailRoute({ params }: PageProps): Promise<React.JSX.Element> {
  const { id } = await params;
  const decodedId = decodeRouteId(id);
  return <BookingDetailPage bookingId={decodedId} roleScope="city_admin" scopedCityId={1} />;
}
