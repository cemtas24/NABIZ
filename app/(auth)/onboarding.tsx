import { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet,
  ScrollView, Alert,
} from 'react-native';
import { router } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { supabase, q } from '../../lib/supabase';
import { useAuthStore } from '../../stores/authStore';
import { syncContacts } from '../../lib/contacts';
import { scheduleDailyNotifications } from '../../lib/notifications';
import { Colors, Fonts, Radius, Spacing, Letter } from '../../constants/design';
import NabizLoader from '../../components/NabizLoader';

const CITIES = [
  'İstanbul', 'Ankara', 'İzmir', 'Bursa', 'Antalya',
  'Adana', 'Konya', 'Gaziantep', 'Mersin', 'Kayseri',
  'Eskişehir', 'Diyarbakır', 'Samsun', 'Denizli', 'Trabzon',
  'Diğer',
];

const AGE_GROUPS = [
  { value: '18-24', label: '18–24' },
  { value: '25-34', label: '25–34' },
  { value: '35-44', label: '35–44' },
  { value: '45+', label: '45+' },
];

export default function OnboardingScreen() {
  const { session, fetchUser } = useAuthStore();
  const [username, setUsername] = useState('');
  const [city, setCity] = useState('');
  const [ageGroup, setAgeGroup] = useState('');
  const [loading, setLoading] = useState(false);
  const [step, setStep] = useState(1);

  const handleComplete = async () => {
    if (!username.trim()) {
      Alert.alert('Hata', 'Kullanıcı adı gerekli');
      return;
    }
    if (!city) {
      Alert.alert('Hata', 'Şehir seçin');
      return;
    }
    if (!ageGroup) {
      Alert.alert('Hata', 'Yaş grubunu seçin');
      return;
    }

    setLoading(true);
    const userId = session?.user?.id;
    if (!userId) {
      setLoading(false);
      return;
    }

    const { error } = await q.from('users').update({
      username: username.trim(),
      city,
      age_group: ageGroup,
    }).eq('id', userId);

    if (error) {
      Alert.alert('Hata', error.message);
      setLoading(false);
      return;
    }

    await fetchUser(userId);

    // Try to sync contacts
    try {
      await syncContacts(userId);
    } catch {
      // non-blocking
    }

    // Schedule daily notifications after onboarding
    scheduleDailyNotifications().catch(() => {});

    setLoading(false);
    router.replace('/(tabs)');
  };

  return (
    <LinearGradient colors={['#080808', '#101010']} style={styles.container}>
      <ScrollView contentContainerStyle={styles.inner} showsVerticalScrollIndicator={false}>
        <Text style={styles.logo}>NABIZ</Text>
        <Text style={styles.title}>Profilini Oluştur</Text>
        <Text style={styles.subtitle}>Sana özel deneyim için birkaç bilgiye ihtiyacımız var</Text>

        {/* Username */}
        <View style={styles.section}>
          <Text style={styles.label}>Kullanıcı Adı</Text>
          <TextInput
            style={styles.input}
            value={username}
            onChangeText={setUsername}
            placeholder="kullanici_adi"
            placeholderTextColor={Colors.muted}
            autoCapitalize="none"
            maxLength={20}
          />
        </View>

        {/* Age Group */}
        <View style={styles.section}>
          <Text style={styles.label}>Yaş Grubu</Text>
          <View style={styles.grid}>
            {AGE_GROUPS.map((ag) => (
              <TouchableOpacity
                key={ag.value}
                style={[styles.chip, ageGroup === ag.value && styles.chipActive]}
                onPress={() => setAgeGroup(ag.value)}
              >
                <Text style={[styles.chipText, ageGroup === ag.value && styles.chipTextActive]}>
                  {ag.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* City */}
        <View style={styles.section}>
          <Text style={styles.label}>Şehir</Text>
          <View style={styles.cityGrid}>
            {CITIES.map((c) => (
              <TouchableOpacity
                key={c}
                style={[styles.cityChip, city === c && styles.chipActive]}
                onPress={() => setCity(c)}
              >
                <Text style={[styles.chipText, city === c && styles.chipTextActive]}>{c}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        <TouchableOpacity
          style={[styles.button, loading && styles.buttonDisabled]}
          onPress={handleComplete}
          disabled={loading}
        >
          {loading ? (
            <NabizLoader size={32} />
          ) : (
            <Text style={styles.buttonText}>NABIZ'a Başla 🚀</Text>
          )}
        </TouchableOpacity>
      </ScrollView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  inner: { paddingHorizontal: Spacing.xl, paddingTop: 60, paddingBottom: 40 },
  logo: { fontFamily: Fonts.logo, fontSize: 48, color: Colors.red, marginBottom: 4 },
  title: { fontFamily: Fonts.heading, fontSize: 28, color: Colors.text, marginBottom: Spacing.sm },
  subtitle: { fontFamily: Fonts.body, fontSize: 14, color: Colors.muted, marginBottom: 32, lineHeight: 22 },
  section: { marginBottom: Spacing.xxl },
  label: { fontFamily: Fonts.bodyMedium, fontSize: 13, color: Colors.muted, marginBottom: Spacing.sm, letterSpacing: Letter.sans },
  input: {
    backgroundColor: Colors.surface1,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    fontFamily: Fonts.bodyMedium,
    fontSize: 16,
    color: Colors.text,
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
  cityGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
  chip: {
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
    borderRadius: Radius.full,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface1,
  },
  cityChip: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    borderRadius: Radius.full,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface1,
  },
  chipActive: { backgroundColor: Colors.red, borderColor: Colors.red },
  chipText: { fontFamily: Fonts.bodyMedium, fontSize: 14, color: Colors.muted },
  chipTextActive: { color: Colors.white },
  button: {
    backgroundColor: Colors.red,
    paddingVertical: Spacing.lg,
    borderRadius: Radius.xl,
    alignItems: 'center',
    marginTop: Spacing.xl,
  },
  buttonDisabled: { opacity: 0.6 },
  buttonText: { fontFamily: Fonts.bodyBold, fontSize: 16, color: Colors.white },
});
