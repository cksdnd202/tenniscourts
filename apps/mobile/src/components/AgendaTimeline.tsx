import badmintonBadge from '@/assets/images/home/icon_sport_badminton.svg';
import basketballBadge from '@/assets/images/home/icon_sport_basketball.svg';
import futsalBadge from '@/assets/images/home/icon_sport_futsal.svg';
import tennisMarker from '@/assets/images/tennis-ball-marker.png';
import { Image as ExpoImage } from 'expo-image';
import { Image, StyleSheet, Text, View } from 'react-native';
import { hasConfirmedOpenTime } from '../../../../shared/bookingReminders';

const badges: Record<string, { label: string; source: typeof badmintonBadge }> = {
  badminton: { label: '배드민턴장', source: badmintonBadge },
  basketball: { label: '농구장', source: basketballBadge },
  futsal: { label: '풋살장', source: futsalBadge },
};

export function AgendaTimeline({ sport, rules }: {
  sport?: string;
  rules: Array<{ open_time: string | null }>;
}) {
  // A user's chosen notification clock is never a facility's confirmed opening time.
  const openingTime = rules.filter(hasConfirmedOpenTime).map((rule) => rule.open_time!.trim().slice(0, 5)).sort()[0];
  const badge = sport ? badges[sport] : undefined;
  return <View style={styles.column}>
    {badge ? <ExpoImage source={badge.source} accessibilityLabel={badge.label} contentFit="contain" style={styles.marker} />
      : <Image alt="" source={tennisMarker} accessibilityLabel="테니스장" resizeMode="contain" style={styles.marker} />}
    <Text style={styles.time}>{openingTime ?? '--:--'}</Text>
  </View>;
}

const styles = StyleSheet.create({
  column: { width: 58, marginLeft: -3, marginRight: 3, alignItems: 'center', justifyContent: 'center' },
  marker: { width: 30, height: 30 },
  time: { marginTop: 4, width: '100%', textAlign: 'center', includeFontPadding: false, color: '#929693', fontSize: 14, lineHeight: 19, fontFamily: 'Pretendard-Bold' },
});
