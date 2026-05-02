import { useState, type ReactNode } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  SafeAreaView,
  ScrollView,
  Alert,
  Platform,
} from 'react-native';
import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import Ionicons from '@expo/vector-icons/Ionicons';
import { supabase } from '../../lib/supabase';
import { useAuthStore } from '../../stores/authStore';
import { Colors, Fonts, Spacing, Letter, Shape } from '../../constants/design';
import NabizLoader from '../../components/NabizLoader';

WebBrowser.maybeCompleteAuthSession();

/** X (Twitter) oturum ekranı düzeni: tam genişlik, sık yığın, keskin köşe; lüks siyah + Bebas dev logo */
const BTN_GAP = 6;

export default function WelcomeScreen() {
  const [loadingGoogle, setLoadingGoogle] = useState(false);
  const [loadingApple, setLoadingApple] = useState(false);
  const { setGuest } = useAuthStore();

  const handleGoogleSignIn = async () => {
    setLoadingGoogle(true);
    try {
      const redirectUri = 'nabiz://auth/callback';
      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: redirectUri, skipBrowserRedirect: true },
      });
      if (error || !data.url) {
        Alert.alert('Hata', 'Google ile giriş başlatılamadı.');
        return;
      }
      const result = await WebBrowser.openAuthSessionAsync(data.url, redirectUri);
      if (result.type === 'success' && result.url) {
        const url = new URL(result.url);
        const params = new URLSearchParams(url.hash.substring(1));
        const accessToken = params.get('access_token');
        const refreshToken = params.get('refresh_token');
        if (accessToken) {
          await supabase.auth.setSession({
            access_token: accessToken,
            refresh_token: refreshToken ?? '',
          });
        }
      }
    } catch {
      Alert.alert('Hata', 'Google girişi sırasında bir sorun oluştu.');
    } finally {
      setLoadingGoogle(false);
    }
  };

  const handleAppleSignIn = async () => {
    if (Platform.OS !== 'ios') {
      Alert.alert('Bilgi', 'Apple ile giriş yalnızca iOS cihazlarda kullanılabilir.');
      return;
    }
    setLoadingApple(true);
    try {
      const AppleAuthentication = await import('expo-apple-authentication');
      const credential = await AppleAuthentication.signInAsync({
        requestedScopes: [
          AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
          AppleAuthentication.AppleAuthenticationScope.EMAIL,
        ],
      });
      if (credential.identityToken) {
        const { error } = await supabase.auth.signInWithIdToken({
          provider: 'apple',
          token: credential.identityToken,
        });
        if (error) Alert.alert('Hata', error.message);
      }
    } catch (e: unknown) {
      const code = (e as { code?: string })?.code;
      if (code !== 'ERR_REQUEST_CANCELED') {
        Alert.alert('Hata', 'Apple girişi sırasında bir sorun oluştu.');
      }
    } finally {
      setLoadingApple(false);
    }
  };

  const AuthRow = ({
    onPress,
    disabled,
    loading,
    icon,
    label,
  }: {
    onPress: () => void;
    disabled?: boolean;
    loading?: boolean;
    icon: ReactNode;
    label: string;
  }) =>
    loading ? (
      <View style={[styles.authRow, styles.authRowBusy]}>
        <NabizLoader size={26} />
      </View>
    ) : (
      <TouchableOpacity
        style={styles.authRow}
        onPress={onPress}
        disabled={disabled}
        activeOpacity={0.78}
      >
        <View style={styles.authIcon}>{icon}</View>
        <Text style={styles.authLabel}>{label}</Text>
        <View style={styles.authIconSpacer} />
      </TouchableOpacity>
    );

  return (
    <View style={styles.root}>
      <SafeAreaView style={styles.safe}>
        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.hero}>
            <Text style={styles.wordmark}>NABIZ</Text>
            <View style={styles.heroRule} />
            <Text style={styles.heroSub}>Türkiye&apos;nin nabzı</Text>
            <Text style={styles.heroMono}>OTURUM AÇ</Text>
          </View>

          <View style={styles.stack}>
            <AuthRow
              onPress={handleGoogleSignIn}
              loading={loadingGoogle}
              icon={<Ionicons name="logo-google" size={22} color={Colors.white} />}
              label="Google ile giriş yap"
            />
            <AuthRow
              onPress={handleAppleSignIn}
              loading={loadingApple}
              icon={<Ionicons name="logo-apple" size={24} color={Colors.white} />}
              label="Apple ile giriş yap"
            />
            <AuthRow
              onPress={() => router.push('/(auth)/phone')}
              icon={<Ionicons name="call-outline" size={22} color={Colors.white} />}
              label="Telefon ile giriş yap"
            />

            <TouchableOpacity
              style={styles.guestWrap}
              onPress={() => {
                setGuest(true);
                router.replace('/(tabs)');
              }}
            >
              <Text style={styles.guest}>Misafir olarak devam et</Text>
            </TouchableOpacity>
          </View>

          <Text style={styles.legal}>
            Devam ederek <Text style={styles.legalBold}>Koşulları</Text>,{' '}
            <Text style={styles.legalBold}>Gizlilik Politikasını</Text> ve{' '}
            <Text style={styles.legalBold}>Çerez kullanımını</Text> kabul etmiş olursun.
          </Text>
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000000' },
  safe: { flex: 1 },
  scroll: {
    flexGrow: 1,
    paddingHorizontal: Spacing.xl,
    paddingBottom: Spacing.xl,
    justifyContent: 'space-between',
  },
  hero: {
    paddingTop: Spacing.xxxl,
    paddingBottom: Spacing.xl,
    alignItems: 'center',
  },
  wordmark: {
    fontFamily: Fonts.logo,
    fontSize: 88,
    lineHeight: 86,
    letterSpacing: Letter.logo,
    color: Colors.white,
    textAlign: 'center',
  },
  heroRule: {
    marginTop: Spacing.md,
    height: 1,
    width: '100%',
    maxWidth: 280,
    backgroundColor: Colors.white,
  },
  heroSub: {
    marginTop: Spacing.lg,
    fontFamily: Fonts.heading,
    fontSize: 22,
    letterSpacing: Letter.serif,
    color: Colors.white,
    textAlign: 'center',
  },
  heroMono: {
    marginTop: Spacing.sm,
    fontFamily: Fonts.label,
    fontSize: 10,
    letterSpacing: Letter.labelCaps,
    textTransform: 'uppercase',
    color: Colors.muted,
  },
  stack: {
    gap: BTN_GAP,
    width: '100%',
    alignSelf: 'center',
    maxWidth: 420,
  },
  authRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 54,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: Colors.white,
    ...Shape.control,
    backgroundColor: 'transparent',
    paddingVertical: 4,
    paddingHorizontal: 14,
  },
  authRowBusy: {
    justifyContent: 'center',
  },
  authIcon: {
    width: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  authIconSpacer: { width: 36 },
  authLabel: {
    flex: 1,
    textAlign: 'center',
    fontFamily: Fonts.bodyMedium,
    fontSize: 15,
    letterSpacing: Letter.sans,
    color: Colors.white,
  },
  guestWrap: { alignItems: 'center', paddingVertical: Spacing.lg },
  guest: {
    fontFamily: Fonts.body,
    fontSize: 11,
    color: Colors.muted,
    textDecorationLine: 'underline',
    letterSpacing: Letter.sans,
  },
  legal: {
    marginTop: Spacing.xl,
    fontFamily: Fonts.body,
    fontSize: 9,
    lineHeight: 15,
    color: Colors.muted,
    textAlign: 'center',
    letterSpacing: Letter.sans,
  },
  legalBold: {
    color: Colors.white,
    fontFamily: Fonts.bodyMedium,
    fontWeight: '600',
  },
});
