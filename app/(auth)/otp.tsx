import { useState, useRef } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet,
  KeyboardAvoidingView, Platform, Alert,
} from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { supabase, q } from '../../lib/supabase';
import { useAuthStore } from '../../stores/authStore';
import { Colors, Fonts, Radius, Spacing } from '../../constants/design';
import NabizLoader from '../../components/NabizLoader';

export default function OTPScreen() {
  const { phone } = useLocalSearchParams<{ phone: string }>();
  const [otp, setOtp] = useState(['', '', '', '', '', '']);
  const [loading, setLoading] = useState(false);
  const inputs = useRef<TextInput[]>([]);
  const { fetchUser } = useAuthStore();

  const handleChange = (text: string, index: number) => {
    const newOtp = [...otp];
    newOtp[index] = text.slice(-1);
    setOtp(newOtp);
    if (text && index < 5) {
      inputs.current[index + 1]?.focus();
    }
  };

  const handleKeyPress = (e: { nativeEvent: { key: string } }, index: number) => {
    if (e.nativeEvent.key === 'Backspace' && !otp[index] && index > 0) {
      inputs.current[index - 1]?.focus();
    }
  };

  const handleVerify = async () => {
    const token = otp.join('');
    if (token.length !== 6) {
      Alert.alert('Hata', '6 haneli doğrulama kodunu girin');
      return;
    }

    setLoading(true);
    const { data, error } = await supabase.auth.verifyOtp({
      phone: phone ?? '',
      token,
      type: 'sms',
    });
    setLoading(false);

    if (error) {
      Alert.alert('Hata', 'Kod hatalı veya süresi dolmuş. Tekrar deneyin.');
      setOtp(['', '', '', '', '', '']);
      inputs.current[0]?.focus();
      return;
    }

    if (data.user) {
      // Check if user exists in users table
      const { data: userData } = await q
        .from('users')
        .select('*')
        .eq('id', data.user.id)
        .single();

      if (!userData) {
        await q.from('users').insert({
          id: data.user.id,
          phone: phone ?? '',
        });
        router.replace('/(auth)/onboarding');
      } else {
        await fetchUser(data.user.id);
        if (!userData.username) {
          router.replace('/(auth)/onboarding');
        } else {
          router.replace('/(tabs)');
        }
      }
    }
  };

  const handleResend = async () => {
    await supabase.auth.signInWithOtp({ phone: phone ?? '' });
    Alert.alert('Gönderildi', 'Yeni doğrulama kodu gönderildi.');
  };

  return (
    <LinearGradient colors={['#080808', '#101010']} style={styles.container}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.inner}
      >
        <TouchableOpacity onPress={() => router.back()} style={styles.back}>
          <Text style={styles.backText}>← Geri</Text>
        </TouchableOpacity>

        <Text style={styles.title}>Kodu Girin</Text>
        <Text style={styles.subtitle}>
          <Text style={styles.phone}>{phone}</Text>
          {'\n'}numarasına gönderilen 6 haneli kodu girin
        </Text>

        <View style={styles.otpRow}>
          {otp.map((digit, index) => (
            <TextInput
              key={index}
              ref={(ref) => { if (ref) inputs.current[index] = ref; }}
              style={[styles.otpInput, digit ? styles.otpInputFilled : null]}
              value={digit}
              onChangeText={(text) => handleChange(text, index)}
              onKeyPress={(e) => handleKeyPress(e, index)}
              keyboardType="number-pad"
              maxLength={1}
              textAlign="center"
              selectionColor={Colors.red}
            />
          ))}
        </View>

        <TouchableOpacity
          style={[styles.button, loading && styles.buttonDisabled]}
          onPress={handleVerify}
          disabled={loading}
        >
          {loading ? (
            <NabizLoader size={30} />
          ) : (
            <Text style={styles.buttonText}>Doğrula</Text>
          )}
        </TouchableOpacity>

        <TouchableOpacity onPress={handleResend} style={styles.resend}>
          <Text style={styles.resendText}>Kodu tekrar gönder</Text>
        </TouchableOpacity>
      </KeyboardAvoidingView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  inner: { flex: 1, paddingHorizontal: Spacing.xl, paddingTop: 60 },
  back: { marginBottom: Spacing.xl },
  backText: { fontFamily: Fonts.body, fontSize: 16, color: Colors.muted },
  title: { fontFamily: Fonts.logo, fontSize: 48, color: Colors.text, marginBottom: Spacing.sm },
  subtitle: {
    fontFamily: Fonts.body,
    fontSize: 15,
    color: Colors.muted,
    lineHeight: 24,
    marginBottom: 40,
  },
  phone: { color: Colors.text, fontFamily: Fonts.bodyMedium },
  otpRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: Spacing.xxxl,
  },
  otpInput: {
    width: 48,
    height: 60,
    backgroundColor: Colors.surface1,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    fontFamily: Fonts.bodyBold,
    fontSize: 24,
    color: Colors.text,
  },
  otpInputFilled: { borderColor: Colors.red },
  button: {
    backgroundColor: Colors.red,
    paddingVertical: Spacing.lg,
    borderRadius: Radius.xl,
    alignItems: 'center',
  },
  buttonDisabled: { opacity: 0.6 },
  buttonText: { fontFamily: Fonts.bodyBold, fontSize: 16, color: Colors.white },
  resend: { alignItems: 'center', marginTop: Spacing.xl },
  resendText: { fontFamily: Fonts.body, fontSize: 14, color: Colors.blue },
});
