import { Platform } from 'react-native';
import { supabase } from '@/lib/supabase';

const attempted = new Set<string>();

export async function recordAppSignupAttribution(userId: string) {
  if (__DEV__ || Platform.OS === 'web' || process.env.EXPO_PUBLIC_ANALYTICS_ENV === 'preview') return;
  if (attempted.has(userId)) return;
  attempted.add(userId);
  try {
    const { error } = await supabase.rpc('record_signup_attribution', {
      p_source: 'app',
      p_platform: Platform.OS,
    });
    if (error) attempted.delete(userId);
  } catch {
    attempted.delete(userId);
  }
}
