import { useLocalSearchParams } from 'expo-router';

import { WebTabScreen } from '@/components/WebTabScreen';

export default function MapScreen() {
  const params = useLocalSearchParams<{ courtId?: string; nearbyCourtId?: string; sportType?: string }>();
  const query = new URLSearchParams();
  if (['tennis', 'badminton', 'basketball', 'futsal'].includes(params.sportType ?? '')) query.set('sportType', params.sportType!);
  if (params.courtId) query.set('courtId', params.courtId);
  if (params.nearbyCourtId) query.set('nearbyCourtId', params.nearbyCourtId);
  const queryString = query.toString();

  return (
    <WebTabScreen
      active="map"
      initialPath={`/map${queryString ? `?${queryString}` : ''}`}
      showBottomNav
      hideCalendarActions
      lightChrome
      webOrigin="https://courtskorea.com"
    />
  );
}
