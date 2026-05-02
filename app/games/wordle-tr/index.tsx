import { useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import WordleGame from '../../../components/WordleGame';
import { useGameStore } from '../../../stores/gameStore';
import { Colors, Fonts, Spacing } from '../../../constants/design';
import NabizLoader from '../../../components/NabizLoader';

export default function WordleTrGameScreen() {
  const fetchWordle = useGameStore((s) => s.fetchWordle);
  const loadingWordle = useGameStore((s) => s.loadingWordle);
  const wordleGame = useGameStore((s) => s.wordleGame);

  useEffect(() => {
    fetchWordle();
  }, [fetchWordle]);

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <View style={styles.top}>
        <TouchableOpacity onPress={() => router.back()} style={styles.back} hitSlop={12} activeOpacity={0.75}>
          <Ionicons name="chevron-back" size={26} color={Colors.white} />
          <Text style={styles.backLabel}>Oyunlar</Text>
        </TouchableOpacity>
        <Text style={styles.title}>Wordle TR</Text>
      </View>

      <LinearGradient colors={['#12121a', '#0a0a0c', '#000000']} locations={[0, 0.55, 1]} style={styles.body}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          {loadingWordle || !wordleGame ? (
            <View style={styles.loader}>
              <NabizLoader size={48} />
              <Text style={styles.loaderTxt}>Kelime yükleniyor…</Text>
            </View>
          ) : (
            <View style={styles.wordlePanel}>
              <WordleGame allowWithoutMember />
            </View>
          )}
        </ScrollView>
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
  body: { flex: 1 },
  scroll: { padding: Spacing.lg, paddingBottom: 48, flexGrow: 1 },
  wordlePanel: {
    alignSelf: 'stretch',
    backgroundColor: '#151518',
    borderRadius: 22,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.11)',
    paddingVertical: 20,
    paddingHorizontal: 14,
  },
  loader: { paddingVertical: 48, alignItems: 'center', gap: 12 },
  loaderTxt: { fontFamily: Fonts.body, fontSize: 14, color: Colors.muted },
});
