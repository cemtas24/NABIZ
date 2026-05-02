import { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet,
  KeyboardAvoidingView, Platform, Alert, SafeAreaView,
} from 'react-native';
import { router } from 'expo-router';
import { supabase } from '../../lib/supabase';
import { Colors, Fonts, Radius, Spacing, Letter, Shape } from '../../constants/design';
import NabizLoader from '../../components/NabizLoader';

export default function PhoneScreen() {
  const [phone, setPhone] = useState('');
  const [loading, setLoading] = useState(false);

  const formatPhone = (text: string) => {
    const digits = text.replace(/\D/g, '');
    if (digits.startsWith('90')) return `+${digits}`;
    if (digits.startsWith('0')) return `+90${digits.slice(1)}`;
    if (digits.length > 0) return `+90${digits}`;
    return digits;
  };

  const handleSendOTP = async () => {
    const formatted = formatPhone(phone);
    if (formatted.length < 13) {
      Alert.alert('Hata', 'Geçerli bir telefon numarası girin (örn: 5XX XXX XX XX)');
      return;
    }

    setLoading(true);
    const { error } = await supabase.auth.signInWithOtp({ phone: formatted });
    setLoading(false);

    if (error) {
      Alert.alert('Hata', error.message);
      return;
    }

    router.push({ pathname: '/(auth)/otp', params: { phone: formatted } });
  };

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.inner}
      >
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <Text style={styles.backText}>←</Text>
        </TouchableOpacity>
        <View style={styles.logoContainer}>
          <Text style={styles.logo}>NABIZ</Text>
          <Text style={styles.tagline}>Telefon ile giriş yap</Text>
        </View>

        <View style={styles.form}>
          <Text style={styles.label}>Telefon numaranız</Text>
          <View style={styles.inputRow}>
            <View style={styles.prefix}>
              <Text style={styles.prefixText}>🇹🇷 +90</Text>
            </View>
            <TextInput
              style={styles.input}
              value={phone}
              onChangeText={setPhone}
              placeholder="5XX XXX XX XX"
              placeholderTextColor={Colors.muted}
              keyboardType="phone-pad"
              maxLength={14}
            />
          </View>

          <Text style={styles.disclaimer}>
            Doğrulama kodunu SMS ile göndereceğiz.
          </Text>

          <TouchableOpacity
            style={[styles.button, loading && styles.buttonDisabled]}
            onPress={handleSendOTP}
            disabled={loading}
          >
            {loading ? (
              <NabizLoader size={30} />
            ) : (
              <Text style={styles.buttonText}>Devam Et →</Text>
            )}
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.black },
  inner: { flex: 1, paddingHorizontal: Spacing.xl, paddingTop: Spacing.xl },
  backBtn: { marginBottom: Spacing.lg, alignSelf: 'flex-start' },
  backText: { fontFamily: Fonts.bodyMedium, fontSize: 24, color: Colors.white },
  logoContainer: { alignItems: 'center', marginBottom: Spacing.xxl },
  logo: {
    fontFamily: Fonts.logo,
    fontSize: 80,
    color: Colors.white,
    letterSpacing: Letter.logo,
  },
  tagline: {
    fontFamily: Fonts.heading,
    fontSize: 20,
    color: Colors.muted,
    marginTop: 8,
    letterSpacing: Letter.serif,
  },
  form: { gap: Spacing.md },
  label: {
    fontFamily: Fonts.body,
    fontSize: 13,
    color: Colors.text,
    marginBottom: 4,
  },
  inputRow: {
    flexDirection: 'row',
    backgroundColor: '#111111',
    borderRadius: Radius.xl,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: Colors.border,
    overflow: 'hidden',
    ...Shape.control,
  },
  prefix: {
    paddingHorizontal: Spacing.lg,
    justifyContent: 'center',
    borderRightWidth: 1,
    borderRightColor: Colors.border,
  },
  prefixText: {
    fontFamily: Fonts.body,
    fontSize: 15,
    color: Colors.text,
  },
  input: {
    flex: 1,
    paddingHorizontal: Spacing.lg,
    paddingVertical: 16,
    fontFamily: Fonts.bodyMedium,
    fontSize: 18,
    color: Colors.text,
  },
  disclaimer: {
    fontFamily: Fonts.body,
    fontSize: 12,
    color: Colors.muted,
    textAlign: 'center',
  },
  button: {
    backgroundColor: Colors.white,
    paddingVertical: 16,
    borderRadius: Radius.full,
    alignItems: 'center',
    marginTop: Spacing.sm,
  },
  buttonDisabled: { opacity: 0.6 },
  buttonText: {
    fontFamily: Fonts.bodyBold,
    fontSize: 16,
    color: Colors.black,
    letterSpacing: Letter.sans,
  },
});
