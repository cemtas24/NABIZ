import type { User } from '../types';

/**
 * DEVELOPMENT ONLY — set to false before going to production.
 * When true: AuthGuard is bypassed, all features accessible without login.
 * A hardcoded test user is injected so API calls that need user_id work.
 */
export const IS_TESTING = false;

export const TEST_USER_ID = '10000000-0000-0000-0000-000000000001';

export const TEST_USER: User = {
  id: TEST_USER_ID,
  phone: '+905000000000',
  username: 'test_kullanici',
  avatar_url: null,
  city: 'İstanbul',
  age_group: '25-34',
  streak: 7,
  total_points: 2480,
  last_active: new Date().toISOString(),
  created_at: new Date().toISOString(),
};
