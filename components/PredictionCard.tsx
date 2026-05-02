import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Prediction, submitPrediction } from '../lib/supabase';
import { useAuthStore } from '../stores/authStore';
import { useGameStore } from '../stores/gameStore';
import { Colors, Fonts, Radius, Spacing, Letter } from '../constants/design';
import { requireMemberOrWelcome } from '../lib/gateAuth';

interface Props {
  prediction: Prediction;
}

function timeLeft(expiresAt: string): string {
  const diff = new Date(expiresAt).getTime() - Date.now();
  if (diff <= 0) return 'Sona erdi';
  const days = Math.floor(diff / 86400000);
  const hrs = Math.floor((diff % 86400000) / 3600000);
  if (days > 0) return `${days} gün ${hrs} sa kaldı`;
  const mins = Math.floor((diff % 3600000) / 60000);
  return `${hrs} sa ${mins} dk kaldı`;
}

export default function PredictionCard({ prediction }: Props) {
  const { user } = useAuthStore();
  const { userPredictions, submitPredictionAnswer } = useGameStore();
  const userAnswer = userPredictions[prediction.id];

  const options = [
    { key: 'a', label: prediction.option_a },
    { key: 'b', label: prediction.option_b },
    { key: 'c', label: prediction.option_c },
  ];

  const handleSubmit = async (option: string) => {
    if (userAnswer) return;
    if (!requireMemberOrWelcome()) return;
    if (!user) return;
    submitPredictionAnswer(prediction.id, option);
    try {
      await submitPrediction(prediction.id, user.id, option);
    } catch {
      // handle error
    }
  };

  const isExpired = new Date(prediction.expires_at).getTime() <= Date.now();
  const isCorrect = prediction.correct_answer && userAnswer === prediction.correct_answer;
  const isWrong = prediction.correct_answer && userAnswer && userAnswer !== prediction.correct_answer;

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <View style={styles.badge}>
          <Text style={styles.badgeText}>TAHMİN</Text>
        </View>
        <Text style={styles.timer}>{timeLeft(prediction.expires_at)}</Text>
      </View>

      <Text style={styles.question}>{prediction.question}</Text>

      {prediction.correct_answer && (
        <View style={[styles.resultBanner, { backgroundColor: isCorrect ? `${Colors.green}20` : `${Colors.red}20` }]}>
          <Text style={[styles.resultText, { color: isCorrect ? Colors.green : Colors.red }]}>
            {isCorrect ? '🎉 Doğru tahmin! +50 puan' : `Doğru cevap: ${prediction.correct_answer.toUpperCase()}`}
          </Text>
        </View>
      )}

      <View style={styles.options}>
        {options.map(({ key, label }) => {
          const isSelected = userAnswer === key;
          const isCorrectOption = prediction.correct_answer === key;

          let borderColor: string = Colors.border;
          let bgColor: string = Colors.surface2;
          if (isSelected && !prediction.correct_answer) { borderColor = Colors.blue; bgColor = `${Colors.blue}15`; }
          if (isCorrectOption && prediction.correct_answer) { borderColor = Colors.green; bgColor = `${Colors.green}15`; }
          if (isSelected && isWrong) { borderColor = Colors.red; bgColor = `${Colors.red}15`; }

          return (
            <TouchableOpacity
              key={key}
              style={[styles.option, { borderColor: borderColor as any, backgroundColor: bgColor as any }]}
              onPress={() => handleSubmit(key)}
              disabled={!!userAnswer || isExpired}
            >
              <Text style={[styles.optionKey, { color: isSelected ? Colors.blue : Colors.muted }]}>
                {key.toUpperCase()}
              </Text>
              <Text style={[styles.optionLabel, { color: !userAnswer ? Colors.text : Colors.muted }]}>
                {label}
              </Text>
              {isSelected && <Text style={styles.checkmark}>✓</Text>}
            </TouchableOpacity>
          );
        })}
      </View>

      {(prediction.participant_count ?? 0) > 0 && (
        <Text style={styles.participants}>
          {prediction.participant_count?.toLocaleString('tr-TR')} kişi katıldı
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
    gap: Spacing.md,
  },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  badge: {
    backgroundColor: `${Colors.gold}20`,
    borderRadius: Radius.full,
    paddingHorizontal: Spacing.md,
    paddingVertical: 3,
    borderWidth: 1,
    borderColor: `${Colors.gold}40`,
  },
  badgeText: {
    fontFamily: Fonts.label,
    fontSize: 10,
    color: Colors.gold,
    letterSpacing: Letter.labelCaps,
    textTransform: 'uppercase',
  },
  timer: { fontFamily: Fonts.body, fontSize: 12, color: Colors.muted },
  question: {
    fontFamily: Fonts.heading,
    fontSize: 17,
    color: Colors.text,
    lineHeight: 24,
    letterSpacing: Letter.serif,
  },
  resultBanner: { padding: Spacing.md, borderRadius: Radius.lg },
  resultText: { fontFamily: Fonts.bodyBold, fontSize: 14, textAlign: 'center' },
  options: { gap: Spacing.sm },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    padding: Spacing.md,
    borderRadius: Radius.lg,
    borderWidth: 1,
  },
  optionKey: {
    fontFamily: Fonts.bodyBold,
    fontSize: 14,
    width: 20,
  },
  optionLabel: { fontFamily: Fonts.bodyMedium, fontSize: 14, flex: 1 },
  checkmark: { color: Colors.blue, fontFamily: Fonts.bodyBold, fontSize: 16 },
  participants: { fontFamily: Fonts.body, fontSize: 12, color: Colors.muted, textAlign: 'center' },
});
