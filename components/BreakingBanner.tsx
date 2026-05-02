import { useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import Animated, {
  useSharedValue, withRepeat, withSequence, withTiming, useAnimatedStyle,
} from 'react-native-reanimated';
import { router } from 'expo-router';
import { News } from '../lib/supabase';
import { Colors, Fonts, Spacing, Letter } from '../constants/design';

interface Props { news: News[] }

export default function BreakingBanner({ news }: Props) {
  const pulseAnim = useSharedValue(1);
  const dotStyle = useAnimatedStyle(() => ({ opacity: pulseAnim.value }));

  useEffect(() => {
    if (news.length === 0) return;
    pulseAnim.value = withRepeat(
      withSequence(
        withTiming(0.15, { duration: 700 }),
        withTiming(1, { duration: 700 }),
      ),
      -1,
      false,
    );
  }, [news.length]);

  if (news.length === 0) return null;

  return (
    <View style={styles.container}>
      {news.slice(0, 3).map((item) => (
        <TouchableOpacity
          key={item.id}
          style={styles.row}
          onPress={() => router.push(`/news/${item.id}` as any)}
          activeOpacity={0.7}
        >
          <View style={styles.leftLine} />
          <View style={styles.content}>
            <View style={styles.labelRow}>
              <Animated.View style={[styles.dot, dotStyle]} />
              <Text style={styles.label}>SON DAKİKA</Text>
            </View>
            <Text style={styles.title} numberOfLines={2}>{item.title}</Text>
          </View>
        </TouchableOpacity>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderBottomWidth: 0.5,
    borderBottomColor: Colors.border,
    paddingVertical: Spacing.xs,
    marginBottom: Spacing.sm,
  },
  row: {
    flexDirection: 'row',
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.xl,
    gap: Spacing.md,
    alignItems: 'stretch',
  },
  leftLine: {
    width: 2,
    borderRadius: 1,
    backgroundColor: Colors.red,
    minHeight: 36,
  },
  content: {
    flex: 1,
    gap: 4,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  dot: {
    width: 5,
    height: 5,
    borderRadius: 3,
    backgroundColor: Colors.red,
  },
  label: {
    fontFamily: Fonts.label,
    fontSize: 9,
    color: Colors.red,
    letterSpacing: Letter.labelCaps,
    textTransform: 'uppercase',
  },
  title: {
    fontFamily: Fonts.heading,
    fontSize: 17,
    color: Colors.text,
    lineHeight: 24,
    letterSpacing: Letter.serif,
  },
});
