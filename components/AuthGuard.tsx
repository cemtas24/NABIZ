import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { router } from 'expo-router';
import { useAuthStore } from '../stores/authStore';
import { Colors, Fonts, Spacing, Letter, Shape } from '../constants/design';
import { IS_TESTING } from '../constants/testMode';

interface Props {
  children: React.ReactNode;
  feature?: string;
}

export function useAuthGuard() {
  const { session, isGuest } = useAuthStore();
  return { isAuthenticated: IS_TESTING || (!!session && !isGuest), isGuest };
}

export default function AuthGuard({ children, feature = 'bu özellik' }: Props) {
  const { session, isGuest } = useAuthStore();
  const isAuthenticated = IS_TESTING || (!!session && !isGuest);

  if (isAuthenticated) return <>{children}</>;

  return (
    <View style={styles.container}>
      <View style={styles.card}>
        <View style={styles.accentTop} />
        <Text style={styles.kicker}>NABIZ</Text>
        <Text style={styles.title}>Giriş Gerekli</Text>
        <Text style={styles.desc}>
          {feature} için hesabına giriş yapman gerekiyor.
        </Text>
        <TouchableOpacity
          style={styles.loginBtn}
          onPress={() => router.push('/(auth)/welcome')}
          activeOpacity={0.88}
        >
          <Text style={styles.loginBtnText}>Giriş Yap</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => router.push('/(auth)/login')} hitSlop={8}>
          <Text style={styles.registerLink}>Hesabın yok mu? Kaydol →</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.bg,
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.xl,
  },
  card: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: 'rgba(0,0,0,0.88)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: Colors.white,
    paddingVertical: 28,
    paddingHorizontal: 24,
    gap: Spacing.md,
    ...Shape.card,
  },
  accentTop: {
    height: 2,
    width: 40,
    backgroundColor: Colors.white,
    marginBottom: Spacing.xs,
  },
  kicker: {
    fontFamily: Fonts.label,
    fontSize: 10,
    color: Colors.muted,
    letterSpacing: Letter.labelCaps,
    textTransform: 'uppercase',
  },
  title: {
    fontFamily: Fonts.heading,
    fontSize: 24,
    color: Colors.white,
    letterSpacing: Letter.serif,
  },
  desc: {
    fontFamily: Fonts.body,
    fontSize: 14,
    color: Colors.muted,
    lineHeight: 22,
  },
  loginBtn: {
    marginTop: Spacing.sm,
    backgroundColor: Colors.black,
    borderWidth: 1,
    borderColor: Colors.white,
    paddingVertical: 14,
    alignItems: 'center',
  },
  loginBtnText: {
    fontFamily: Fonts.bodyBold,
    fontSize: 15,
    color: Colors.white,
    letterSpacing: Letter.sans,
  },
  registerLink: {
    fontFamily: Fonts.micro,
    fontSize: 11,
    color: Colors.muted,
    textDecorationLine: 'underline',
    letterSpacing: Letter.sans,
    marginTop: Spacing.xs,
  },
});
