import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { OPEN_TIME_UNKNOWN_NOTICE } from '../../../../shared/bookingReminders';

type Props = { value: number | null; onChange: (minutes: number | null) => void; timeUnknown?: boolean; disabled?: boolean };
export function OpeningDayTimePicker({ value, onChange, timeUnknown = false, disabled = false }: Props) {
  const clock = value ?? 9 * 60;
  const hour = Math.floor(clock / 60);
  const minute = clock % 60;
  const column = (label: string, options: { value: number; label: string }[], selected: number, change: (value: number) => void) => (
    <View style={styles.column}>
      <Text style={styles.label}>{label}</Text>
      <ScrollView nestedScrollEnabled style={styles.wheel} contentOffset={{ x: 0, y: Math.max(0, options.findIndex((option) => option.value === selected) * 38 - 38) }}>
        {options.map((option) => <Pressable key={option.value} disabled={disabled} accessibilityRole="button" accessibilityState={{ selected: selected === option.value, disabled }} accessibilityLabel={`${label} ${option.label}`} onPress={() => change(option.value)} style={[styles.choice, selected === option.value && styles.selected]}>
          <Text style={styles.text}>{option.label}</Text>
        </Pressable>)}
      </ScrollView>
    </View>
  );
  return <View style={styles.container}>
    {timeUnknown ? <Text style={styles.notice}>{OPEN_TIME_UNKNOWN_NOTICE}</Text> : null}
    <Pressable disabled={disabled} accessibilityRole="checkbox" accessibilityState={{ checked: value !== null, disabled }} onPress={() => onChange(value === null ? clock : null)} style={styles.toggle}>
      <Text style={styles.text}>{value === null ? '□' : '☑'} 예약 오픈일 당일 시각 선택</Text>
    </Pressable>
    {value !== null ? <>
      <View style={styles.row}>
        {column('오전/오후', [{value: 0, label: '오전'}, {value: 1, label: '오후'}], hour < 12 ? 0 : 1, (period) => onChange((hour % 12 + period * 12) * 60 + minute))}
        {column('시', Array.from({length: 12}, (_, index) => ({value: index, label: `${index || 12}시`})), hour % 12, (next) => onChange((next + (hour >= 12 ? 12 : 0)) * 60 + minute))}
        {column('분', Array.from({length: 60}, (_, index) => ({value: index, label: `${String(index).padStart(2, '0')}분`})), minute, (next) => onChange(hour * 60 + next))}
      </View>
      <Text accessibilityLiveRegion="polite" style={styles.notice}>매 예약 오픈일 {hour < 12 ? '오전' : '오후'} {hour % 12 || 12}:{String(minute).padStart(2, '0')}에 알림을 드려요. (한국 시간)</Text>
    </> : null}
  </View>;
}
const styles = StyleSheet.create({
  container: { marginVertical: 12 }, notice: { color: '#666666', fontSize: 13, lineHeight: 20, marginBottom: 8 },
  toggle: { paddingVertical: 12 }, text: { color: '#222222', fontSize: 15 }, row: { flexDirection: 'row', gap: 8 },
  column: { flex: 1 }, label: { color: '#555555', textAlign: 'center', marginBottom: 6 },
  wheel: { maxHeight: 116, borderWidth: 1, borderColor: '#DDDDDD', borderRadius: 8 },
  choice: { minHeight: 38, padding: 8, alignItems: 'center' }, selected: { backgroundColor: '#DDF5E8' },
});
