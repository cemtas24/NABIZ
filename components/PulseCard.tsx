import { useRef, useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Animated } from 'react-native';
import { PulseQuestion, answerPulse, getPulseResults } from '../lib/supabase';
import { useAuthStore } from '../stores/authStore';
import { Colors, Fonts, Radius, Spacing } from '../constants/design';

interface Props {
  question: PulseQuestion;
  onAnswered: (questionId: string, answer: 'a' | 'b' | 'c', results: { total: number; a: number; b: number; c: number }) => void;
  answeredData?: { total: number; a: number; b: number; c: number } | null;
  userAnswer?: 'a' | 'b' | 'c' | null;
}

const OPTIONS = ['a', 'b', 'c'] as const;
const OPTION_COLORS = [Colors.blue, Colors.red, Colors.gold];

function AnimatedBar({ percent, color }: { percent: number; color: string }) {
  const width = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(width, { toValue: percent, duration: 600, useNativeDriver: false }).start();
  }, [percent]);

  return (
    <View style={barStyles.track}>
      <Animated.View
        style={[
          barStyles.fill,
          {
            backgroundColor: color,
            width: width.interpolate({ inputRange: [0, 100], outputRange: ['0%', '100%'] }),
          },
        ]}
      />
    </View>
  );
}

const barStyles = StyleSheet.create({
  track: { height: 6, backgroundColor: Colors.surface2, borderRadius: Radius.full, flex: 1, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: Radius.full },
});

export default function PulseCard({ question, onAnswered, answeredData, userAnswer }: Props) {
  const { user } = useAuthStore();

  const handleAnswer = async (option: 'a' | 'b' | 'c') => {
    if (!user || userAnswer) return;

    try {
      await answerPulse(question.id, user.id, option, user.city ?? null, user.age_group ?? null);
      const results = await getPulseResults(question.id);
      onAnswered(question.id, option, results);
    } catch {
      // handle error
    }
  };

  const options = [
    { key: 'a' as const, label: question.option_a },
    { key: 'b' as const, label: question.option_b },
    { key: 'c' as const, label: question.option_c },
  ];

  const total = answeredData?.total ?? 0;

  return (
    <View style={styles.card}>
      <Text style={styles.question}>{question.question}</Text>

      {answeredData && total > 0 && (
        <Text style={styles.participantCount}>
          {total.toLocaleString('tr-TR')} kişi yanıtladı
        </Text>
      )}

      <View style={styles.options}>
        {options.map((opt, i) => {
          const count = answeredData ? answeredData[opt.key] : 0;
          const pct = total > 0 ? Math.round((count / total) * 100) : 0;
          const isSelected = userAnswer === opt.key;
          const color = OPTION_COLORS[i];

          return (
            <TouchableOpacity
              key={opt.key}
              style={[
                styles.option,
                userAnswer && isSelected && { borderColor: color, backgroundColor: `${color}15` },
                userAnswer && !isSelected && styles.optionDimmed,
              ]}
              onPress={() => handleAnswer(opt.key)}
              disabled={!!userAnswer}
            >
              <View style={styles.optionRow}>
                <View style={[styles.optionDot, { backgroundColor: userAnswer ? color : Colors.border }]} />
                <Text style={[styles.optionText, userAnswer && !isSelected && { color: Colors.muted }]}>
                  {opt.label}
                </Text>
                {userAnswer && (
                  <Text style={[styles.pct, { color }]}>{pct}%</Text>
                )}
              </View>
              {userAnswer && (
                <AnimatedBar percent={pct} color={color} />
              )}
            </TouchableOpacity>
          );
        })}
      </View>

      {answeredData && (
        <View style={styles.breakdown}>
          <Text style={styles.breakdownTitle}>Şehir Dağılımı yakında...</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: Colors.surface1,
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: Spacing.xl,
    marginHorizontal: Spacing.lg,
    marginBottom: Spacing.lg,
  },
  question: {
    fontFamily: Fonts.heading,
    fontSize: 17,
    color: Colors.text,
    lineHeight: 26,
    marginBottom: Spacing.sm,
  },
  participantCount: {
    fontFamily: Fonts.body,
    fontSize: 12,
    color: Colors.muted,
    marginBottom: Spacing.lg,
  },
  options: { gap: Spacing.sm },
  option: {
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.lg,
    padding: Spacing.md,
    gap: Spacing.xs,
  },
  optionDimmed: { opacity: 0.5 },
  optionRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  optionDot: { width: 8, height: 8, borderRadius: 4 },
  optionText: { fontFamily: Fonts.bodyMedium, fontSize: 14, color: Colors.text, flex: 1 },
  pct: { fontFamily: Fonts.bodyBold, fontSize: 14 },
  breakdown: { marginTop: Spacing.md, paddingTop: Spacing.md, borderTopWidth: 1, borderTopColor: Colors.border },
  breakdownTitle: { fontFamily: Fonts.body, fontSize: 12, color: Colors.muted },
});
