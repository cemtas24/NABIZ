import { useEffect } from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import Animated, {
  useSharedValue, withSpring, useAnimatedStyle,
} from 'react-native-reanimated';
import { Colors, Fonts, Radius, Spacing } from '../constants/design';

interface Props {
  optionA: string;
  optionB: string;
  selectedOption: 'a' | 'b' | null;
  aCount: number;
  bCount: number;
  onSelect: (option: 'a' | 'b') => void;
}

export default function SidePicker({ optionA, optionB, selectedOption, aCount, bCount, onSelect }: Props) {
  const total = aCount + bCount;
  const aPercent = total > 0 ? Math.round((aCount / total) * 100) : 50;
  const bPercent = total > 0 ? 100 - aPercent : 50;

  const barA = useSharedValue(0);
  const barB = useSharedValue(0);
  const barStyleA = useAnimatedStyle(() => ({ width: `${barA.value}%` as any }));
  const barStyleB = useAnimatedStyle(() => ({ width: `${barB.value}%` as any }));

  useEffect(() => {
    if (selectedOption) {
      barA.value = withSpring(aPercent, { damping: 14, stiffness: 120 });
      barB.value = withSpring(bPercent, { damping: 14, stiffness: 120 });
    }
  }, [selectedOption, aPercent, bPercent]);

  if (selectedOption) {
    return (
      <View style={styles.results}>
        <View style={styles.resultBlock}>
          <View style={styles.resultMeta}>
            <Text style={[styles.resultLabel, selectedOption === 'a' && styles.resultLabelActive]}>
              {optionA}
            </Text>
            <Text style={[styles.resultPct, selectedOption === 'a' && { color: Colors.text }]}>
              {aPercent}%
            </Text>
          </View>
          <View style={styles.barTrack}>
            <Animated.View style={[styles.barFill, barStyleA, {
              backgroundColor: selectedOption === 'a' ? Colors.text : Colors.borderLight,
            }]} />
          </View>
        </View>
        <View style={styles.resultBlock}>
          <View style={styles.resultMeta}>
            <Text style={[styles.resultLabel, selectedOption === 'b' && styles.resultLabelActive]}>
              {optionB}
            </Text>
            <Text style={[styles.resultPct, selectedOption === 'b' && { color: Colors.gold }]}>
              {bPercent}%
            </Text>
          </View>
          <View style={styles.barTrack}>
            <Animated.View style={[styles.barFill, barStyleB, {
              backgroundColor: selectedOption === 'b' ? Colors.gold : Colors.borderLight,
            }]} />
          </View>
        </View>
        <Text style={styles.totalVotes}>{total.toLocaleString('tr-TR')} oy</Text>
      </View>
    );
  }

  return (
    <View style={styles.segmented}>
      <Pressable
        style={({ pressed }) => [styles.segment, pressed && styles.segmentActive]}
        onPress={() => onSelect('a')}
      >
        <Text style={styles.segmentText}>{optionA}</Text>
      </Pressable>
      <View style={styles.segmentDivider} />
      <Pressable
        style={({ pressed }) => [styles.segment, pressed && styles.segmentActive]}
        onPress={() => onSelect('b')}
      >
        <Text style={[styles.segmentText, { color: Colors.gold }]}>{optionB}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  segmented: {
    flexDirection: 'row',
    borderWidth: 0.5,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    overflow: 'hidden',
  },
  segment: {
    flex: 1,
    paddingVertical: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentActive: {
    backgroundColor: Colors.glass2,
  },
  segmentDivider: {
    width: 0.5,
    backgroundColor: Colors.border,
  },
  segmentText: {
    fontFamily: Fonts.bodyMedium,
    fontSize: 13,
    color: Colors.textSecondary,
  },
  results: {
    gap: Spacing.sm,
  },
  resultBlock: {
    gap: 5,
  },
  resultMeta: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  resultLabel: {
    fontFamily: Fonts.body,
    fontSize: 12,
    color: Colors.muted,
  },
  resultLabelActive: {
    fontFamily: Fonts.bodyMedium,
    color: Colors.textSecondary,
  },
  resultPct: {
    fontFamily: Fonts.bodyBold,
    fontSize: 12,
    color: Colors.muted,
  },
  barTrack: {
    height: 2,
    backgroundColor: Colors.border,
    borderRadius: 1,
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    borderRadius: 1,
  },
  totalVotes: {
    fontFamily: Fonts.body,
    fontSize: 11,
    color: Colors.muted,
    textAlign: 'right',
  },
});
