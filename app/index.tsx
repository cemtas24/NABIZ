import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Image, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { db as supabase } from '../api/client';
import { useAuthStore } from '../stores/authStore';

type Target = '/(tabs)' | '/(auth)/welcome' | '/(auth)/onboarding';

export default function Index() {
  const scale = useRef(new Animated.Value(1)).current;
  const opacity = useRef(new Animated.Value(1)).current;
  const [target, setTarget] = useState<Target | null>(null);
  const routed = useRef(false);
  const { setSession, fetchUser, isGuest } = useAuthStore();

  useEffect(() => {
    let active = true;

    const resolveAuthTarget = async () => {
      if (isGuest) return '/(tabs)' as Target;
      const { data: { session } } = await supabase.auth.getSession();
      if (!active) return '/(auth)/welcome' as Target;
      setSession(session ?? null);
      if (!session) return '/(auth)/welcome' as Target;
      await fetchUser(session.user.id);
      const latestUser = useAuthStore.getState().user;
      const hasUsername = Boolean((latestUser?.username ?? '').trim());
      return hasUsername ? ('/(tabs)' as Target) : ('/(auth)/onboarding' as Target);
    };

    const authPromise = resolveAuthTarget().catch(() => '/(auth)/welcome' as Target);

    Animated.parallel([
      Animated.timing(scale, {
        toValue: 6.5,
        duration: 800,
        easing: Easing.inOut(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(opacity, {
        toValue: 0,
        duration: 800,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
    ]).start(async () => {
      const next = await authPromise;
      if (!active || routed.current) return;
      routed.current = true;
      setTarget(next);
    });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!target || routed.current === false) return;
    router.replace(target);
  }, [target]);

  return (
    <View style={styles.root}>
      <Animated.View style={{ transform: [{ scale }], opacity }}>
        <Image source={require('../assets/branding/image_f27d1e.png')} style={styles.logo} resizeMode="contain" />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#000000',
    alignItems: 'center',
    justifyContent: 'center',
  },
  logo: {
    width: 250,
    height: 140,
  },
});
