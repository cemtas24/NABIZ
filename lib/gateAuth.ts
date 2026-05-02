import { router } from 'expo-router';
import { useAuthStore } from '../stores/authStore';
import { IS_TESTING } from '../constants/testMode';

/** Üye oturumu var mı (misafir değil). */
export function isMember(): boolean {
  if (IS_TESTING) return true;
  const { session, isGuest, user } = useAuthStore.getState();
  return !!(session && !isGuest && user?.id);
}

/** Misafirse Welcome’a yönlendirir; üyeyse true döner. */
export function requireMemberOrWelcome(): boolean {
  if (isMember()) return true;
  router.push('/(auth)/welcome');
  return false;
}
