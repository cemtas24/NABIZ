import type { ReactNode } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Colors, Fonts, Spacing } from '../../constants/design';

type Props = {
  title: string;
  subtitle?: string;
  children: ReactNode;
};

export default function GameScreenShell({ title, subtitle, children }: Props) {
  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <View style={styles.top}>
        <TouchableOpacity onPress={() => router.back()} style={styles.back} hitSlop={12} activeOpacity={0.75}>
          <Ionicons name="chevron-back" size={26} color={Colors.white} />
          <Text style={styles.backLabel}>Oyunlar</Text>
        </TouchableOpacity>
        <Text style={styles.title}>{title}</Text>
        {subtitle ? <Text style={styles.sub}>{subtitle}</Text> : null}
      </View>
      <LinearGradient colors={['#12121a', '#0a0a0c', '#000000']} locations={[0, 0.55, 1]} style={styles.body}>
        {children}
      </LinearGradient>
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
    backgroundColor: Colors.bg,
  },
  back: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start' },
  backLabel: { fontFamily: Fonts.bodyMedium, fontSize: 16, color: Colors.white },
  title: { fontFamily: Fonts.heading, fontSize: 22, color: Colors.white, marginTop: Spacing.sm },
  sub: { fontFamily: Fonts.body, fontSize: 12, color: Colors.muted, marginTop: 2, lineHeight: 17 },
  body: { flex: 1 },
});
