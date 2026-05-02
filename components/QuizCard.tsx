import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { QuizQuestion } from '../lib/supabase';
import { Colors, Fonts, Radius, Spacing } from '../constants/design';

interface Props {
  question: QuizQuestion;
  selectedAnswer: string | null;
  onAnswer: (answer: string) => void;
  questionNumber: number;
  totalQuestions: number;
}

const OPTION_KEYS = ['a', 'b', 'c', 'd'] as const;

export default function QuizCard({ question, selectedAnswer, onAnswer, questionNumber, totalQuestions }: Props) {
  const getOptionStyle = (key: string) => {
    if (!selectedAnswer) return styles.option;
    if (key === question.correct) return [styles.option, styles.optionCorrect];
    if (key === selectedAnswer && key !== question.correct) return [styles.option, styles.optionWrong];
    return [styles.option, styles.optionDisabled];
  };

  const getOptionTextStyle = (key: string) => {
    if (!selectedAnswer) return styles.optionText;
    if (key === question.correct) return [styles.optionText, { color: Colors.green }];
    if (key === selectedAnswer && key !== question.correct) return [styles.optionText, { color: Colors.red }];
    return [styles.optionText, { color: Colors.muted }];
  };

  const options = [
    { key: 'a', label: question.option_a },
    { key: 'b', label: question.option_b },
    { key: 'c', label: question.option_c },
    { key: 'd', label: question.option_d },
  ];

  return (
    <View style={styles.card}>
      <View style={styles.progressRow}>
        {Array.from({ length: totalQuestions }).map((_, i) => (
          <View
            key={i}
            style={[
              styles.progressDot,
              i < questionNumber ? styles.progressDotDone : null,
              i === questionNumber - 1 ? styles.progressDotActive : null,
            ]}
          />
        ))}
      </View>

      <Text style={styles.questionNum}>{questionNumber}/{totalQuestions}</Text>
      <Text style={styles.question}>{question.question}</Text>

      <View style={styles.options}>
        {options.map(({ key, label }) => (
          <TouchableOpacity
            key={key}
            style={getOptionStyle(key)}
            onPress={() => onAnswer(key)}
            disabled={!!selectedAnswer}
          >
            <View style={styles.optionKeyBadge}>
              <Text style={styles.optionKey}>{key.toUpperCase()}</Text>
            </View>
            <Text style={getOptionTextStyle(key)}>{label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {selectedAnswer && (
        <Text style={[
          styles.feedback,
          { color: selectedAnswer === question.correct ? Colors.green : Colors.red },
        ]}>
          {selectedAnswer === question.correct ? '✓ Doğru!' : `✗ Doğru cevap: ${question.correct.toUpperCase()}`}
        </Text>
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
  },
  progressRow: { flexDirection: 'row', gap: Spacing.xs, marginBottom: Spacing.lg },
  progressDot: {
    flex: 1,
    height: 4,
    borderRadius: Radius.full,
    backgroundColor: Colors.border,
  },
  progressDotDone: { backgroundColor: Colors.green },
  progressDotActive: { backgroundColor: Colors.blue },
  questionNum: { fontFamily: Fonts.body, fontSize: 12, color: Colors.muted, marginBottom: Spacing.sm },
  question: {
    fontFamily: Fonts.heading,
    fontSize: 18,
    color: Colors.text,
    lineHeight: 28,
    marginBottom: Spacing.xl,
  },
  options: { gap: Spacing.sm },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    padding: Spacing.md,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface2,
  },
  optionCorrect: { borderColor: Colors.green, backgroundColor: `${Colors.green}15` },
  optionWrong: { borderColor: Colors.red, backgroundColor: `${Colors.red}15` },
  optionDisabled: { opacity: 0.4 },
  optionKeyBadge: {
    width: 26,
    height: 26,
    borderRadius: Radius.sm,
    backgroundColor: Colors.border,
    justifyContent: 'center',
    alignItems: 'center',
  },
  optionKey: { fontFamily: Fonts.bodyBold, fontSize: 12, color: Colors.text },
  optionText: { fontFamily: Fonts.bodyMedium, fontSize: 14, color: Colors.text, flex: 1 },
  feedback: { fontFamily: Fonts.bodyBold, fontSize: 14, marginTop: Spacing.lg, textAlign: 'center' },
});
