import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  FlatList,
  StyleSheet,
  SafeAreaView,
  RefreshControl,
  Image,
  Animated,
  Platform,
} from 'react-native';
import { Pressable } from 'react-native-gesture-handler';
import { LinearGradient } from 'expo-linear-gradient';
import { BlurView } from 'expo-blur';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';
import Reanimated, {
  useSharedValue,
  withTiming,
  useAnimatedStyle,
} from 'react-native-reanimated';
import { supabase } from '../../lib/supabase';
import { useAuthStore } from '../../stores/authStore';
import { fetchPulseQuestions, answerPulse, fetchPulseResults } from '../../api/pulse';
import { Colors, Fonts, Letter, Spacing, Radius, Shape, Typography } from '../../constants/design';
import NabizLoader from '../../components/NabizLoader';
import { IS_TESTING, TEST_USER_ID } from '../../constants/testMode';
import type { PulseQuestion, PulseResults } from '../../types';

interface PulseState {
  [questionId: string]: { userAnswer: 'a' | 'b' | 'c'; results: PulseResults };
}

const GUEST_PULSE_VOTES_KEY = 'nabiz_guest_pulse_votes_v1';

function safeCount(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

function calcPercentage(optionVotes: number, totalVotes: number): number {
  return Math.round((optionVotes / Math.max(1, totalVotes)) * 100);
}

function formatParticipantCount(value: number): string {
  return new Intl.NumberFormat('tr-TR').format(safeCount(value));
}

function formatCountTr(value: number): string {
  return new Intl.NumberFormat('tr-TR').format(safeCount(value));
}

function aggregateResults(question: PulseQuestion, answeredData: PulseResults | null): PulseResults {
  if (answeredData) {
    return {
      total: safeCount(answeredData.total),
      a: safeCount(answeredData.a),
      b: safeCount(answeredData.b),
      c: safeCount(answeredData.c),
    };
  }
  const a = safeCount(question.count_a);
  const b = safeCount(question.count_b);
  const c = safeCount(question.count_c);
  return { total: a + b + c, a, b, c };
}

const ResultMeta = memo(function ResultMeta({
  pct,
  isChosen,
}: {
  pct: number;
  isChosen: boolean;
}) {
  return <Text style={[styles.statPct, isChosen && styles.statPctChosen]}>%{pct}</Text>;
});

function LivePulse() {
  const scale = useRef(new Animated.Value(1)).current;
  const opacity = useRef(new Animated.Value(0.85)).current;

  useEffect(() => {
    const anim = Animated.loop(
      Animated.parallel([
        Animated.sequence([
          Animated.timing(scale, { toValue: 1.22, duration: 560, useNativeDriver: true }),
          Animated.timing(scale, { toValue: 1, duration: 560, useNativeDriver: true }),
        ]),
        Animated.sequence([
          Animated.timing(opacity, { toValue: 0.35, duration: 560, useNativeDriver: true }),
          Animated.timing(opacity, { toValue: 0.9, duration: 560, useNativeDriver: true }),
        ]),
      ]),
    );
    anim.start();
    return () => anim.stop();
  }, [opacity, scale]);

  return (
    <Animated.View
      style={[
        styles.livePulseDot,
        { transform: [{ scale }], opacity },
      ]}
    />
  );
}

function PulseCard({
  question,
  onAnswered,
  userAnswer,
  answeredData,
}: {
  question: PulseQuestion;
  onAnswered: (qId: string, ans: 'a' | 'b' | 'c', results: PulseResults) => void;
  userAnswer: 'a' | 'b' | 'c' | null;
  answeredData: PulseResults | null;
}) {
  const { user } = useAuthStore();
  const progressA = useSharedValue(0);
  const progressB = useSharedValue(0);
  const progressC = useSharedValue(0);

  const effectiveUserId = user?.id ?? (IS_TESTING ? TEST_USER_ID : null);

  const ambientUri = question.ambient_image_url?.trim() || null;

  useEffect(() => {
    const src = aggregateResults(question, answeredData);
    const total = Math.max(1, safeCount(src.total));
    progressA.value = withTiming(safeCount(src.a) / total, { duration: 680 });
    progressB.value = withTiming(safeCount(src.b) / total, { duration: 680 });
    progressC.value = withTiming(safeCount(src.c) / total, { duration: 680 });
  }, [
    question.id,
    question.count_a,
    question.count_b,
    question.count_c,
    answeredData?.total,
    answeredData?.a,
    answeredData?.b,
    answeredData?.c,
  ]);

  const styleA = useAnimatedStyle(() => ({ width: `${progressA.value * 100}%` as `${number}%` }));
  const styleB = useAnimatedStyle(() => ({ width: `${progressB.value * 100}%` as `${number}%` }));
  const styleC = useAnimatedStyle(() => ({ width: `${progressC.value * 100}%` as `${number}%` }));

  const handleAnswer = async (ans: 'a' | 'b' | 'c') => {
    if (userAnswer) return;
    if (Platform.OS !== 'web') {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
    const base = answeredData ?? {
      total: safeCount(question.count_a) + safeCount(question.count_b) + safeCount(question.count_c),
      a: safeCount(question.count_a),
      b: safeCount(question.count_b),
      c: safeCount(question.count_c),
    };
    const optimistic: PulseResults = {
      total: base.total + 1,
      a: base.a + (ans === 'a' ? 1 : 0),
      b: base.b + (ans === 'b' ? 1 : 0),
      c: base.c + (ans === 'c' ? 1 : 0),
    };

    if (!effectiveUserId) {
      onAnswered(question.id, ans, optimistic);
      return;
    }

    onAnswered(question.id, ans, optimistic);
    try {
      await answerPulse(question.id, effectiveUserId, ans, user?.city ?? null, user?.age_group ?? null);
      const results = await fetchPulseResults(question.id);
      onAnswered(question.id, ans, results);
    } catch {
      try {
        const results = await fetchPulseResults(question.id);
        onAnswered(question.id, ans, results);
      } catch {}
    }
  };

  const options = [
    { key: 'a' as const, label: question.option_a },
    { key: 'b' as const, label: question.option_b },
    ...(question.option_c ? [{ key: 'c' as const, label: question.option_c }] : []),
  ];

  const animStyles = { a: styleA, b: styleB, c: styleC };
  const src = aggregateResults(question, answeredData);
  const counts = { a: safeCount(src.a), b: safeCount(src.b), c: safeCount(src.c) };

  return (
    <View style={styles.card}>
      {ambientUri ? (
        <View pointerEvents="none" style={StyleSheet.absoluteFillObject}>
          <Image
            source={{ uri: ambientUri }}
            style={styles.ambientImage}
            blurRadius={Platform.OS === 'ios' ? 55 : 3}
            resizeMode="cover"
          />
          <View style={styles.ambientOverlay} />
        </View>
      ) : (
        <LinearGradient
          colors={['#101010', '#060606', '#0a0a0a']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={StyleSheet.absoluteFillObject}
          pointerEvents="none"
        />
      )}

      <BlurView
        intensity={24}
        tint="dark"
        pointerEvents="none"
        style={StyleSheet.absoluteFillObject}
      />

      <View style={styles.cardInner}>
        <View style={styles.cardHeader}>
          <View style={styles.liveBadge}>
            <LivePulse />
            <Text style={styles.liveText}>CANLI</Text>
          </View>
          {answeredData ? (
            <Text style={styles.totalVotes}>{formatCountTr(safeCount(answeredData.total))} kişi</Text>
          ) : null}
        </View>

        <Text style={styles.question}>{question.question}</Text>

        <View style={styles.optionList}>
          {options.map(({ key, label }) => {
            const isChosen = userAnswer === key;
            const pct = calcPercentage(counts[key], safeCount(src.total));

            if (!userAnswer) {
              return (
                <Pressable
                  key={key}
                  style={({ pressed }) => [styles.optionBtn, pressed && styles.optionBtnPressed]}
                  onPress={() => void handleAnswer(key)}
                  android_disableSound
                >
                  <Reanimated.View
                    pointerEvents="none"
                    style={[styles.optionSilverFill, animStyles[key]]}
                  />
                  <View style={styles.optionLiveFront} pointerEvents="none">
                    <Text style={styles.optionLabelLive} numberOfLines={4}>
                      {label}
                    </Text>
                  </View>
                </Pressable>
              );
            }

            return (
              <View key={key} style={[styles.optionResult, isChosen && styles.optionResultChosen]}>
                <Reanimated.View
                  pointerEvents="none"
                  style={[styles.optionSilverFill, animStyles[key]]}
                />
                <View style={styles.optionResultTop}>
                  <Text style={[styles.optionLabelResult, { flex: 1 }, isChosen && { color: Colors.text }]}>
                    {label}
                  </Text>
                  <ResultMeta pct={pct} isChosen={isChosen} />
                </View>
                <Text style={styles.statCount}>{formatCountTr(counts[key])} oy</Text>
              </View>
            );
          })}
        </View>
        <Text style={styles.bottomInfo}>
          Şu ana kadar {formatParticipantCount(safeCount(src.total))} kişi katıldı
        </Text>
      </View>
    </View>
  );
}

const MemoPulseCard = memo(PulseCard);

function buildGuestResultSnapshot(
  item: PulseQuestion,
  ans: 'a' | 'b' | 'c',
): PulseResults {
  return {
    total: safeCount(item.count_a) + safeCount(item.count_b) + safeCount(item.count_c) + 1,
    a: safeCount(item.count_a) + (ans === 'a' ? 1 : 0),
    b: safeCount(item.count_b) + (ans === 'b' ? 1 : 0),
    c: safeCount(item.count_c) + (ans === 'c' ? 1 : 0),
  };
}

function NabizContent() {
  const { user } = useAuthStore();
  const [questions, setQuestions] = useState<PulseQuestion[]>([]);
  const [pulseState, setPulseState] = useState<PulseState>({});
  const [guestVotes, setGuestVotes] = useState<Record<string, 'a' | 'b' | 'c'>>({});
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [visibleCount, setVisibleCount] = useState(5);
  const [loadingMore, setLoadingMore] = useState(false);

  const loadQuestions = async () => {
    try {
      const data = await fetchPulseQuestions();
      setQuestions(data);
      setVisibleCount((prev) => Math.min(Math.max(prev, 5), data.length || 5));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadQuestions();
    const channel = supabase.channel(`pulse-realtime-${Date.now()}`);
    channel.on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'pulse_answers' }, () => {
      loadQuestions();
    });
    channel.subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(GUEST_PULSE_VOTES_KEY)
      .then((raw) => {
        if (!active || !raw) return;
        const parsed = JSON.parse(raw) as Record<string, 'a' | 'b' | 'c'>;
        if (parsed && typeof parsed === 'object') setGuestVotes(parsed);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const handleAnswered = useCallback((qId: string, ans: 'a' | 'b' | 'c', results: PulseResults) => {
    setPulseState((prev) => ({ ...prev, [qId]: { userAnswer: ans, results } }));
    if (!user?.id) {
      setGuestVotes((prev) => {
        const next = { ...prev, [qId]: ans };
        AsyncStorage.setItem(GUEST_PULSE_VOTES_KEY, JSON.stringify(next)).catch(() => {});
        return next;
      });
    }
  }, [user?.id]);

  const totalParticipants = Object.values(pulseState).reduce((s, v) => s + v.results.total, 0);
  const visibleQuestions = useMemo(() => questions.slice(0, visibleCount), [questions, visibleCount]);

  const guestResultByQuestionId = useMemo(() => {
    if (user?.id) return {} as Record<string, PulseResults>;
    const map: Record<string, PulseResults> = {};
    for (const q of questions) {
      const ans = guestVotes[q.id];
      if (ans) map[q.id] = buildGuestResultSnapshot(q, ans);
    }
    return map;
  }, [user?.id, questions, guestVotes]);

  const handleEndReached = () => {
    if (loadingMore || visibleCount >= questions.length) return;
    setLoadingMore(true);
    setTimeout(() => {
      setVisibleCount((prev) => Math.min(prev + 4, questions.length));
      setLoadingMore(false);
    }, 320);
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <View>
          <Text style={styles.title}>TÜRKİYE NABZI</Text>
          <Text style={styles.subtitle}>TOPLUMUN SESİ</Text>
        </View>
        {totalParticipants > 0 && (
          <View style={styles.participantBadge}>
            <LivePulse />
            <Text style={styles.participantText}>{formatCountTr(totalParticipants)} oy</Text>
          </View>
        )}
      </View>

      {loading ? (
        <View style={styles.center}>
          <NabizLoader size={48} />
        </View>
      ) : (
        <FlatList
          data={visibleQuestions}
          keyExtractor={(q) => q.id}
          keyboardShouldPersistTaps="always"
          removeClippedSubviews={false}
          renderItem={({ item }) => (
            <MemoPulseCard
              question={item}
              onAnswered={handleAnswered}
              userAnswer={pulseState[item.id]?.userAnswer ?? (!user?.id ? guestVotes[item.id] ?? null : null)}
              answeredData={pulseState[item.id]?.results ?? guestResultByQuestionId[item.id] ?? null}
            />
          )}
          contentContainerStyle={styles.list}
          showsVerticalScrollIndicator={false}
          ItemSeparatorComponent={() => <View style={styles.separator} />}
          onEndReachedThreshold={0.5}
          onEndReached={handleEndReached}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={async () => {
                setRefreshing(true);
                await loadQuestions();
                setRefreshing(false);
              }}
              tintColor={Colors.text}
            />
          }
          ListFooterComponent={loadingMore ? <NabizLoader size={30} /> : null}
          ListEmptyComponent={
            <View style={styles.center}>
              <Text style={styles.emptyIcon}>◉</Text>
              <Text style={styles.emptyText}>Bugün için nabız sorusu yok</Text>
            </View>
          }
        />
      )}
    </SafeAreaView>
  );
}

export default function NabizScreen() {
  return <NabizContent />;
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.bg },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.lg,
    paddingBottom: Spacing.md,
    borderBottomWidth: 0.5,
    borderBottomColor: Colors.border,
  },
  title: {
    fontFamily: Fonts.headingMedium,
    fontSize: 20,
    letterSpacing: -0.35,
    color: Colors.white,
  },
  subtitle: {
    fontFamily: Fonts.mono,
    fontSize: 10,
    letterSpacing: 2,
    color: Colors.muted,
    marginTop: 4,
    textTransform: 'uppercase',
  },
  participantBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Colors.glass,
    borderWidth: 0.5,
    borderColor: Colors.border,
    paddingHorizontal: Spacing.md,
    paddingVertical: 5,
    borderRadius: Radius.full,
  },
  participantText: { fontFamily: Fonts.bodyMedium, fontSize: 11, color: Colors.dim, letterSpacing: Letter.sans },
  list: { paddingHorizontal: Spacing.lg, paddingTop: Spacing.sm, paddingBottom: 100 },
  separator: { height: Spacing.sm },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingTop: 80, gap: Spacing.md },
  emptyIcon: { fontSize: 40, color: Colors.muted },
  emptyText: { fontFamily: Fonts.body, fontSize: 14, color: Colors.muted },

  card: {
    position: 'relative',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: Colors.border,
    ...Shape.card,
    overflow: 'hidden',
    backgroundColor: Colors.surface1,
  },
  ambientImage: {
    ...StyleSheet.absoluteFillObject,
    opacity: 0.05,
  },
  ambientOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.94)',
  },
  cardInner: {
    position: 'relative',
    zIndex: 2,
    elevation: 2,
    padding: Spacing.md,
    gap: Spacing.sm,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  liveBadge: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  livePulseDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: Colors.red,
    shadowColor: Colors.red,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.9,
    shadowRadius: 6,
  },
  liveText: {
    fontFamily: Fonts.label,
    fontSize: 9,
    color: Colors.red,
    letterSpacing: Letter.labelCaps,
    textTransform: 'uppercase',
  },
  totalVotes: { fontFamily: Fonts.body, fontSize: 11, color: Colors.muted },
  question: {
    fontFamily: Fonts.editorial,
    fontSize: 24,
    lineHeight: 28,
    letterSpacing: Letter.display,
    color: Colors.white,
  },
  optionList: { gap: Spacing.xs, zIndex: 2 },
  optionBtn: {
    position: 'relative',
    minHeight: 48,
    justifyContent: 'center',
    overflow: 'hidden',
    backgroundColor: Colors.glass2,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: Colors.borderLight,
    ...Shape.control,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
  },
  optionSilverFill: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    backgroundColor: 'rgba(228,232,240,0.15)',
  },
  optionLiveFront: {
    position: 'relative',
    zIndex: 1,
  },
  optionBtnPressed: {
    backgroundColor: Colors.glass3,
    borderColor: Colors.borderHover,
  },
  optionLabelLive: {
    ...Typography.arenaThesisLabel,
    color: Colors.white,
  },
  optionResult: {
    position: 'relative',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.sm,
    gap: 4,
    backgroundColor: Colors.glass,
    overflow: 'hidden',
  },
  optionResultChosen: {
    borderColor: 'rgba(255,255,255,0.42)',
    shadowColor: '#FFFFFF',
    shadowOpacity: 0.22,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 0 },
  },
  optionResultTop: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, zIndex: 1 },
  optionLabelResult: {
    ...Typography.arenaThesisLabel,
    color: Colors.dim,
  },
  statPct: {
    ...Typography.arenaPctMono,
    fontSize: 16,
    textAlign: 'right',
  },
  statPctChosen: {
    color: Colors.text,
  },
  statCount: {
    fontFamily: Fonts.mono,
    fontSize: 11,
    color: Colors.muted,
    zIndex: 1,
    textAlign: 'right',
  },
  bottomInfo: {
    fontFamily: Fonts.mono,
    fontSize: 10,
    color: Colors.muted,
    letterSpacing: 0.2,
    marginTop: Spacing.xs,
    textAlign: 'center',
  },
});
