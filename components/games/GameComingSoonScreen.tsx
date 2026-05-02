import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import NabizLoader from '../NabizLoader';
import { Colors, Fonts, Spacing } from '../../constants/design';

export default function GameComingSoonScreen({ title }: { title: string }) {
  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <View style={styles.top}>
        <TouchableOpacity onPress={() => router.back()} style={styles.back} hitSlop={12} activeOpacity={0.75}>
          <Ionicons name="chevron-back" size={26} color={Colors.white} />
          <Text style={styles.backLabel}>Meydan</Text>
        </TouchableOpacity>
        <Text style={styles.title}>{title}</Text>
      </View>
      <View style={styles.center}>
        <NabizLoader size={56} />
        <Text style={styles.copy}>Bu oyun yakında seninle! Arkadaşınla kapışmaya hazırlan.</Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.bg },
  top: {
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.border,
    gap: 4,
  },
  back: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start' },
  backLabel: { fontFamily: Fonts.bodyMedium, fontSize: 16, color: Colors.white },
  title: { fontFamily: Fonts.heading, fontSize: 22, color: Colors.white, marginTop: Spacing.sm },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: Spacing.xl,
    gap: Spacing.xl,
  },
  copy: {
    fontFamily: Fonts.body,
    fontSize: 16,
    color: Colors.muted,
    textAlign: 'center',
    lineHeight: 24,
    maxWidth: 320,
  },
});
