import { memo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  Image,
  Dimensions,
} from 'react-native';
import Svg, { Ellipse, Circle } from 'react-native-svg';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import Animated, {
  FadeInDown,
  useSharedValue,
  withSpring,
  useAnimatedStyle,
} from 'react-native-reanimated';
import { News, castVote } from '../lib/supabase';
import { useAuthStore } from '../stores/authStore';
import { useNewsStore } from '../stores/newsStore';
import {
  Colors,
  Fonts,
  Spacing,
  CategoryLabels,
  Letter,
  Shape,
} from '../constants/design';
import { IS_TESTING, TEST_USER_ID } from '../constants/testMode';
import CardInnerGlow from './CardInnerGlow';

interface Props {
  item: News;
  voteOptionA?: string;
  voteOptionB?: string;
}

const SCREEN_W = Dimensions.get('window').width;
const CARD_PAD = Spacing.xl * 2;
const IMAGE_AR = 16 / 10;

/** Özet metninden en fazla 3 madde (• veya satır / cümle) */
function threeBulletsFromSummary(summary: string | null | undefined): string[] {
  if (!summary?.trim()) return [];
  const raw = summary.trim();
  const byLine = raw
    .split(/\n+/)
    .map((l) => l.replace(/^\s*[•\-\*·]\s*/, '').trim())
    .filter(Boolean);
  if (byLine.length >= 3) return byLine.slice(0, 3);
  if (byLine.length > 0 && byLine.length < 3) {
    const extra = raw.split(/(?<=[.!?])\s+/).map((s) => s.trim()).filter((s) => s.length > 8);
    const merged = [...byLine];
    for (const e of extra) {
      if (!merged.includes(e) && merged.length < 3) merged.push(e);
    }
    return merged.slice(0, 3);
  }
  const sentences = raw.split(/(?<=[.!?])\s+/).map((s) => s.trim()).filter((s) => s.length > 12);
  if (sentences.length >= 3) return sentences.slice(0, 3);
  if (sentences.length > 0) return sentences.slice(0, 3);
  return [raw.slice(0, 120) + (raw.length > 120 ? '…' : '')];
}

function NewsCardBase({
  item,
  voteOptionA = 'Destekliyorum',
  voteOptionB = 'Desteklemiyorum',
}: Props) {
  const { user } = useAuthStore();
  const { updateVote } = useNewsStore();
  const [localVote, setLocalVote] = useState<'a' | 'b' | null>(item.user_vote ?? null);

  const barWidthA = useSharedValue(
    localVote
      ? ((item.vote_a_count ?? 0) / Math.max((item.vote_a_count ?? 0) + (item.vote_b_count ?? 0), 1)) * 100
      : 0,
  );
  const barWidthB = useSharedValue(
    localVote
      ? ((item.vote_b_count ?? 0) / Math.max((item.vote_a_count ?? 0) + (item.vote_b_count ?? 0), 1)) * 100
      : 0,
  );
  const barStyleA = useAnimatedStyle(() => ({ width: `${barWidthA.value}%` as `${number}%` }));
  const barStyleB = useAnimatedStyle(() => ({ width: `${barWidthB.value}%` as `${number}%` }));

  const effectiveUserId = user?.id ?? (IS_TESTING ? TEST_USER_ID : null);
  const totalVotes = (item.vote_a_count ?? 0) + (item.vote_b_count ?? 0);
  const pctA = totalVotes > 0 ? Math.round(((item.vote_a_count ?? 0) / totalVotes) * 100) : 50;
  const pctB = 100 - pctA;

  const handleVote = async (option: 'a' | 'b') => {
    if (localVote || !effectiveUserId) return;
    setLocalVote(option);
    updateVote(item.id, option, effectiveUserId);
    barWidthA.value = withSpring(pctA, { damping: 14, stiffness: 120 });
    barWidthB.value = withSpring(pctB, { damping: 14, stiffness: 120 });
    try {
      await castVote(item.id, effectiveUserId, option);
    } catch {
      /* noop */
    }
  };

  const imgH = (SCREEN_W - CARD_PAD) / IMAGE_AR;
  const bullets = threeBulletsFromSummary(item.app_summary ?? item.summary);

  return (
    <Animated.View entering={FadeInDown.duration(320)}>
      <Pressable
        style={({ pressed }) => [styles.card, pressed && { opacity: 0.96 }]}
        onPress={() => router.push(`/news/${item.id}` as never)}
      >
        <CardInnerGlow />
        <View style={[styles.hero, { height: item.image_url ? imgH : undefined }]}>
          {item.image_url ? (
            <>
              <Image
                source={{ uri: item.image_url }}
                style={StyleSheet.absoluteFill}
                resizeMode="cover"
              />
              <View style={styles.heroVignette} pointerEvents="none">
                <LinearGradient
                  style={StyleSheet.absoluteFill}
                  colors={['transparent', 'rgba(0,0,0,0.18)', 'rgba(0,0,0,0.88)']}
                  locations={[0.45, 0.78, 1]}
                />
              </View>
              <View style={styles.heroBottomLeft}>
                <View style={styles.meta}>
                  <Text style={styles.categoryMicro}>
                    {(CategoryLabels[item.category] ?? item.category).toUpperCase()}
                  </Text>
                </View>
              </View>
            </>
          ) : (
            <>
              <LinearGradient
                colors={['#0A0A0A', '#000000']}
                style={StyleSheet.absoluteFill}
              />
              <View style={styles.heroNoImage}>
                <View style={styles.meta}>
                  <Text style={styles.categoryMicro}>
                    {(CategoryLabels[item.category] ?? item.category).toUpperCase()}
                  </Text>
                </View>
              </View>
            </>
          )}
        </View>

        <View style={styles.lower}>
          <Text style={styles.titleBelowImage} numberOfLines={4}>
            {item.title}
          </Text>
          <View style={styles.readerRowBelow}>
            <EyeIcon />
            <Text style={styles.readersBelow}>{item.reader_count.toLocaleString('tr-TR')} okuyucu</Text>
          </View>
          {bullets.length > 0 ? (
            <View style={styles.bundleSummary}>
              <Text style={styles.bundleKicker}>3 MADDEDE ÖZET</Text>
              {bullets.map((line, idx) => (
                <Text key={idx} style={styles.bundleLine}>
                  {line}
                </Text>
              ))}
            </View>
          ) : null}

          <View style={styles.divider} />

          {item.show_polling !== false ? (
            <View style={styles.voteSection}>
              <Text style={styles.voteLabel}>TARAF SEÇ</Text>

            {localVote ? (
              <View style={styles.resultRows}>
                <View style={styles.resultBlock}>
                  <View style={styles.resultMeta}>
                    <Text style={[styles.resultLabel, localVote === 'a' && styles.resultLabelActive]}>
                      {voteOptionA}
                    </Text>
                    <Text style={[styles.resultPct, localVote === 'a' && { color: Colors.text }]}>
                      {pctA}%
                    </Text>
                  </View>
                  <View style={styles.barTrack}>
                    <Animated.View
                      style={[
                        styles.barFill,
                        barStyleA,
                        {
                          backgroundColor: localVote === 'a' ? Colors.white : Colors.border,
                        },
                      ]}
                    />
                  </View>
                </View>
                <View style={styles.resultBlock}>
                  <View style={styles.resultMeta}>
                    <Text style={[styles.resultLabel, localVote === 'b' && styles.resultLabelActive]}>
                      {voteOptionB}
                    </Text>
                    <Text style={[styles.resultPct, localVote === 'b' && { color: Colors.text }]}>
                      {pctB}%
                    </Text>
                  </View>
                  <View style={styles.barTrack}>
                    <Animated.View
                      style={[
                        styles.barFill,
                        barStyleB,
                        {
                          backgroundColor: localVote === 'b' ? Colors.white : Colors.border,
                        },
                      ]}
                    />
                  </View>
                </View>
              </View>
            ) : (
              <View style={styles.segmented}>
                <Pressable
                  style={({ pressed }) => [styles.segment, pressed && styles.segmentActive]}
                  onPress={(e) => {
                    e.stopPropagation?.();
                    handleVote('a');
                  }}
                >
                  <Text style={styles.segmentText}>{voteOptionA}</Text>
                </Pressable>
                <View style={styles.segmentDivider} />
                <Pressable
                  style={({ pressed }) => [styles.segment, pressed && styles.segmentActive]}
                  onPress={(e) => {
                    e.stopPropagation?.();
                    handleVote('b');
                  }}
                >
                  <Text style={styles.segmentText}>{voteOptionB}</Text>
                </Pressable>
              </View>
            )}
            </View>
          ) : null}
        </View>
      </Pressable>
    </Animated.View>
  );
}

function EyeIcon() {
  return (
    <Svg width={12} height={8} viewBox="0 0 24 16">
      <Ellipse cx={12} cy={8} rx={10} ry={6} stroke="rgba(255,255,255,0.45)" strokeWidth={1.4} fill="none" />
      <Circle cx={12} cy={8} r={2.4} fill="rgba(255,255,255,0.45)" />
    </Svg>
  );
}

export default memo(NewsCardBase);

const styles = StyleSheet.create({
  card: {
    ...Shape.card,
    backgroundColor: Colors.surface1,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: Colors.border,
    overflow: 'hidden',
    position: 'relative',
  },
  hero: {
    width: '100%',
    position: 'relative',
    backgroundColor: Colors.black,
    overflow: 'hidden',
  },
  heroVignette: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: '48%',
  },
  heroBottomLeft: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    maxWidth: '94%',
    paddingLeft: Spacing.lg,
    paddingRight: Spacing.md,
    paddingBottom: Spacing.lg,
    paddingTop: Spacing.xxl,
    alignItems: 'flex-start',
    gap: Spacing.sm,
  },
  heroNoImage: {
    flex: 1,
    padding: Spacing.lg,
    justifyContent: 'flex-end',
    gap: Spacing.sm,
    minHeight: 168,
    zIndex: 2,
  },
  meta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  categoryMicro: {
    fontFamily: Fonts.label,
    fontSize: 10,
    letterSpacing: Letter.labelCaps,
    color: Colors.white,
    opacity: 0.88,
    textTransform: 'uppercase',
  },
  titleBelowImage: {
    fontFamily: Fonts.heading,
    fontSize: 24,
    fontWeight: '400',
    color: Colors.text,
    lineHeight: 30,
    letterSpacing: Letter.serif,
    textAlign: 'left',
  },
  readerRowBelow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: -4 },
  readersBelow: { fontFamily: Fonts.body, fontSize: 12, color: Colors.muted },
  lower: {
    padding: Spacing.lg,
    gap: Spacing.md,
  },
  bundleSummary: {
    gap: 6,
    paddingTop: 2,
  },
  bundleKicker: {
    fontFamily: Fonts.label,
    fontSize: 9,
    color: Colors.muted,
    letterSpacing: Letter.labelCaps,
    marginBottom: 2,
    textTransform: 'uppercase',
  },
  bundleLine: {
    fontFamily: Fonts.ebGaramond,
    fontSize: 13,
    lineHeight: 20,
    color: Colors.textSecondary,
    letterSpacing: Letter.serif,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: Colors.border,
    marginVertical: 4,
  },
  voteSection: {
    gap: Spacing.sm,
  },
  voteLabel: {
    fontFamily: Fonts.label,
    fontSize: 10,
    color: Colors.muted,
    letterSpacing: Letter.labelCaps,
    textTransform: 'uppercase',
  },
  segmented: {
    flexDirection: 'row',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: Colors.border,
    overflow: 'hidden',
    ...Shape.control,
  },
  segment: {
    flex: 1,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentActive: {
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
  segmentDivider: {
    width: StyleSheet.hairlineWidth,
    backgroundColor: Colors.border,
  },
  segmentText: {
    fontFamily: Fonts.bodyMedium,
    fontSize: 13,
    color: Colors.text,
    letterSpacing: Letter.sans,
  },
  resultRows: {
    gap: Spacing.sm,
  },
  resultBlock: {
    gap: 6,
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
    letterSpacing: Letter.sans,
  },
  resultLabelActive: {
    color: Colors.textSecondary,
    fontFamily: Fonts.bodyMedium,
  },
  resultPct: {
    fontFamily: Fonts.bodyBold,
    fontSize: 12,
    color: Colors.muted,
    letterSpacing: Letter.sans,
  },
  barTrack: {
    height: 3,
    backgroundColor: Colors.border,
    borderRadius: 12,
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    borderRadius: 12,
  },
});
