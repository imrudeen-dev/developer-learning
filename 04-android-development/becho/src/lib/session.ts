import { Alert } from 'react-native';
import { supabase } from './supabase';
import { unregisterPushToken } from './push-notifications';

/** Signs the user out of this device. Shared by the Profile screen and the sidebar. */
export async function signOutSafely(userId?: string): Promise<void> {
  if (userId) {
    try {
      await unregisterPushToken(userId);
    } catch (tokenError) {
      console.error('[Becho] Could not remove this device push token:', tokenError);
      Alert.alert(
        'Could not safely sign out',
        'This device could still receive alerts for your account. Check your connection and try again.'
      );
      return;
    }
  }

  try {
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
  } catch (signOutError) {
    console.error('[Becho] Sign out failed:', signOutError);
    Alert.alert('Could not sign out', 'Please try again.');
  }
}
