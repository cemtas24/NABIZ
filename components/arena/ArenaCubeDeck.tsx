import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import {
  View,
  StyleSheet,
  Pressable,
  Text,
  TouchableOpacity,
  Platform,
  useWindowDimensions,
  type ViewToken,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  useAnimatedScrollHandler,
  interpolate,
  Extrapolation,
} from 'react-native-reanimated';
import type { SharedValue } from 'react-native-reanimated';
import type { DiscussionItem } from '../../api/discussions';
import type { DuelTopic } from '../../api/agendaDuels';
import { Fonts, Letter } from '../../constants/design';

const FG = '#FFFFFF';
const SPLIT_LEFT = '#0A0A0A';
const SPLIT_RIGHT = '#000000';

export type ArenaSlide =
  | { kind: 'discussion'; key: string; discussion: DiscussionItem }
  | { kind: 'elite'; key: string; topic: DuelTopic };

export type ArenaCubeDeckHandle = {
  scrollToIndex: (index: number, animated?: boolean) => void;
};

export function stripArenaDisplayTitle(raw: string): string {
  return raw
    .replace(/^Fikir\s*Düellosu\s*:?\s*/i, '')
    .replace(/^Fikir\s*Duellosu\s*:?\s*/i, '')
    .replace(/^FİKİR\s*DÜELLOSU\s*:?\s*/i, '')
    .replace(/^Fikir\s+Düellosu\s*:?\s*/i, '')
    .replace(/^İdea\s*Duel\s*:?\s*/i, '')
    .trim();
}

function formatCompactCount(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (n >= 1000) return `${(n / 1000).toFixed(1).replace(/\.0$/, '')}K`;
  return n.toLocaleString('tr-TR');
}

function arenaSelectionHaptic() {
  if (Platform.OS === 'web') return;
  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
}

function SplitBackdrop() {
  return (
    <View style={styles.splitBackdropRoot} pointerEvents="none">
      <View style={styles.splitRow}>
        <View style={[styles.splitHalf, { backgroundColor: SPLIT_LEFT }]} />
        <View style={[styles.splitHalf, { backgroundColor: SPLIT_RIGHT }]} />
      </View>
      <View style={styles.splitSpine} />
    </View>
  );
}

function ArenaVerticalFiligree() {
  const { width: screenW } = useWindowDimensions();
  const maxRail = Math.min(146, Math.floor(screenW * 0.2));
  const fontSize = Math.min(132, Math.floor(maxRail * 1.2));

  return (
    <View pointerEvents="none" style={[styles.verticalRail, { width: maxRail }]}>
      {Platform.OS === 'web' ? (
        <Text
          style={[styles.verticalBrandBase, webVerticalBrand, { fontSize }]}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.65}
        >
          ARENA
        </Text>
      ) : (
        <Text style={[styles.verticalBrandStacked, { fontSize, lineHeight: fontSize * 0.88 }]}>
          {'ARENA'.split('').join('\n')}
        </Text>
      )}
    </View>
  );
}

const webVerticalBrand = {
  writingMode: 'vertical-rl',
  transform: [{ rotate: '180deg' }],
} as TextStyle;

function MechanicalSplitBar({
  leftPct,
  rightPct,
  highlightSide,
}: {
  leftPct: number;
  rightPct: number;
  highlightSide: 'left' | 'right' | null;
}) {
  const spine = 2;
  const trackW = 54;
  const inner = trackW - spine;
  let wL = Math.round((inner * leftPct) / 100);
  wL = Math.max(2, Math.min(inner - 2, wL));
  const wR = inner - wL;

  const channelH = 118;
  const leftH = Math.max(2, Math.round((channelH * leftPct) / 100));
  const rightH = Math.max(2, channelH - leftH);

  const leftOp = 0.26 + (0.52 * leftPct) / 100;
  const rightOp = 0.26 + (0.52 * rightPct) / 100;
  const glowL = Math.min(0.99, 0.36 + leftPct / 150 + (highlightSide === 'left' ? 0.12 : 0));
  const glowR = Math.min(0.98, 0.32 + rightPct / 150 + (highlightSide === 'right' ? 0.12 : 0));

  const spineGlow: ViewStyle =
    highlightSide === 'left' || highlightSide === 'right'
      ? {
          backgroundColor: 'rgba(255,255,255,0.98)',
          shadowOpacity: 0.75,
          shadowRadius: 14,
        }
      : {
          backgroundColor: 'rgba(255,255,255,0.88)',
          shadowOpacity: 0.45,
          shadowRadius: 8,
        };

  return (
    <View style={styles.mechanicalWrap}>
      <View style={[styles.mechanicalRow, { width: trackW, height: channelH }]}>
        <View style={styles.mechanicalSide}>
          <View
            style={[
              styles.mechanicalBar,
              {
                width: wL,
                height: leftH,
                backgroundColor: `rgba(255,255,255,${leftOp})`,
                borderColor: 'rgba(255,255,255,0.72)',
                borderWidth: StyleSheet.hairlineWidth,
                shadowOpacity: glowL,
                shadowRadius: 14 + leftPct / 9,
              },
            ]}
          />
        </View>
        <View style={[styles.mechanicalSpine, spineGlow]} />
        <View style={[styles.mechanicalSide, styles.mechanicalSideRight]}>
          <View
            style={[
              styles.mechanicalBar,
              {
                width: wR,
                height: rightH,
                backgroundColor: `rgba(255,255,255,${rightOp})`,
                borderColor: 'rgba(255,255,255,0.72)',
                borderWidth: StyleSheet.hairlineWidth,
                shadowOpacity: glowR,
                shadowRadius: 14 + rightPct / 9,
              },
            ]}
          />
        </View>
      </View>
    </View>
  );
}

function ArenaSlideCubeShell({
  index,
  scrollY,
  pageH,
  children,
}: {
  index: number;
  scrollY: SharedValue<number>;
  pageH: SharedValue<number>;
  children: React.ReactNode;
}) {
  const style = useAnimatedStyle(() => {
    const H = pageH.value;
    if (H <= 0) return {};
    const center = index * H;
    const d = scrollY.value - center;
    const rotateX = interpolate(
      d,
      [-H, -H * 0.45, 0, H * 0.45, H],
      [64, 16, 0, -16, -64],
      Extrapolation.CLAMP,
    );
    const scale = interpolate(Math.abs(d), [0, H * 0.52, H], [1, 0.98, 0.95], Extrapolation.CLAMP);
    const opacity = interpolate(Math.abs(d), [0, H * 0.46, H], [1, 0.94, 0.86], Extrapolation.CLAMP);
    return {
      opacity,
      transform: [{ perspective: 960 }, { rotateX: `${rotateX}deg` }, { scale }],
    };
  });
  return <Animated.View style={style}>{children}</Animated.View>;
}

const thesisBloom: TextStyle = {
  color: '#FFFFFF',
  textShadowColor: 'rgba(255,255,255,0.95)',
  textShadowOffset: { width: 0, height: 0 },
  textShadowRadius: 18,
};

const pctBloom: TextStyle = {
  color: '#FFFFFF',
  textShadowColor: 'rgba(255,255,255,0.92)',
  textShadowOffset: { width: 0, height: 0 },
  textShadowRadius: 14,
};

function ArenaSlidePage(props: {
  slide: ArenaSlide;
  pageHeight: number;
  onSwiped: (side: 'left' | 'right', s: ArenaSlide) => void;
  commentCount: number;
  onOpenComments?: () => void;
}) {
  const { slide, pageHeight, onSwiped, commentCount, onOpenComments } = props;
  const [pulse, setPulse] = useState<'left' | 'right' | null>(null);

  const rawTitle = slide.kind === 'elite' ? slide.topic.title : slide.discussion.title;
  const title = stripArenaDisplayTitle(rawTitle);
  const leftArg = slide.kind === 'elite' ? slide.topic.thesis_left : slide.discussion.duel_left_label;
  const rightArg = slide.kind === 'elite' ? slide.topic.thesis_right : slide.discussion.duel_right_label;

  const leftVotes =
    slide.kind === 'discussion' ? Math.max(0, slide.discussion.duel_left_votes ?? 0) : 0;
  const rightVotes =
    slide.kind === 'discussion' ? Math.max(0, slide.discussion.duel_right_votes ?? 0) : 0;
  const voteTotal = leftVotes + rightVotes;
  const leftPct = voteTotal > 0 ? Math.round((leftVotes / voteTotal) * 100) : 50;
  const rightPct = voteTotal > 0 ? Math.round((rightVotes / voteTotal) * 100) : 50;

  const countLabel = formatCompactCount(commentCount);

  const trigger = (side: 'left' | 'right') => {
    arenaSelectionHaptic();
    setPulse(side);
    onSwiped(side, slide);
    setTimeout(() => setPulse(null), 420);
  };

  const leftThesisStyle = [
    styles.thesis,
    styles.thesisLeft,
    pulse === 'left' && thesisBloom,
    pulse === 'right' && styles.textDim,
  ];
  const rightThesisStyle = [
    styles.thesis,
    styles.thesisRight,
    pulse === 'right' && thesisBloom,
    pulse === 'left' && styles.textDim,
  ];
  const leftPctStyle = [
    styles.pct,
    styles.pctLeft,
    pulse === 'left' && pctBloom,
    pulse === 'right' && styles.textDim,
  ];
  const rightPctStyle = [
    styles.pct,
    styles.pctRight,
    pulse === 'right' && pctBloom,
    pulse === 'left' && styles.textDim,
  ];

  return (
    <View style={[styles.pageRoot, { height: pageHeight }]}>
      <ArenaVerticalFiligree />
      <View style={styles.pageInner}>
        <View style={styles.headlineShell}>
          <View style={styles.tapLayer}>
            <Pressable style={styles.tapHalf} onPress={() => trigger('left')} />
            <Pressable style={styles.tapHalf} onPress={() => trigger('right')} />
          </View>
          <View style={styles.headlineBlock} pointerEvents="none">
            <Text style={styles.headline} numberOfLines={7}>
              {title}
            </Text>
          </View>
        </View>

        <View style={styles.voteCenterWrap}>
          <View style={styles.voteStack}>
            <View style={styles.voteBlock}>
              <Pressable style={[styles.voteCol, styles.voteColLeft]} onPress={() => trigger('left')}>
                <View style={styles.thesisBox}>
                  <Text style={leftThesisStyle} numberOfLines={4}>
                    {leftArg}
                  </Text>
                </View>
                <View style={[styles.pctRow, styles.pctRowLeft]}>
                  <Text style={leftPctStyle}>%{leftPct}</Text>
                </View>
              </Pressable>

              <View pointerEvents="none" style={styles.splitBarSlot}>
                <MechanicalSplitBar
                  leftPct={leftPct}
                  rightPct={rightPct}
                  highlightSide={pulse}
                />
              </View>

              <Pressable style={[styles.voteCol, styles.voteColRight]} onPress={() => trigger('right')}>
                <View style={styles.thesisBox}>
                  <Text style={rightThesisStyle} numberOfLines={4}>
                    {rightArg}
                  </Text>
                </View>
                <View style={[styles.pctRow, styles.pctRowRight]}>
                  <Text style={rightPctStyle}>%{rightPct}</Text>
                </View>
              </Pressable>
            </View>

            {onOpenComments ? (
              <TouchableOpacity
                style={styles.commentsStrip}
                onPress={onOpenComments}
                activeOpacity={0.88}
              >
                <Text style={styles.commentsStripText}>Yorumları Gör ({countLabel})</Text>
              </TouchableOpacity>
            ) : (
              <View style={styles.commentsStripMuted}>
                <Text style={styles.commentsStripTextMuted}>Yorumlar bu soru için kapalı</Text>
              </View>
            )}
          </View>
        </View>
      </View>
    </View>
  );
}

type Props = {
  slides: ArenaSlide[];
  pageHeight: number;
  onSwiped: (side: 'left' | 'right', s: ArenaSlide) => void;
  getCommentCount: (slide: ArenaSlide) => number;
  onOpenComments: (slide: ArenaSlide) => void;
  onVisibleIndexChange?: (index: number) => void;
};

const AnimatedFlatList = Animated.FlatList<ArenaSlide>;

const ArenaCubeDeck = forwardRef<ArenaCubeDeckHandle, Props>(function ArenaCubeDeck(
  { slides, pageHeight, onSwiped, getCommentCount, onOpenComments, onVisibleIndexChange },
  ref,
) {
  const scrollY = useSharedValue(0);
  const pageH = useSharedValue(pageHeight);
  const listRef = useRef<Animated.FlatList<ArenaSlide>>(null);

  useEffect(() => {
    pageH.value = pageHeight;
  }, [pageHeight, pageH]);

  const onScroll = useAnimatedScrollHandler({
    onScroll: (e) => {
      scrollY.value = e.contentOffset.y;
    },
  });

  const onViewableItemsChanged = useCallback(
    ({ viewableItems }: { viewableItems: ViewToken[] }) => {
      const i = viewableItems[0]?.index;
      if (typeof i === 'number') onVisibleIndexChange?.(i);
    },
    [onVisibleIndexChange],
  );

  useImperativeHandle(
    ref,
    () => ({
      scrollToIndex: (index: number, animated = true) => {
        const H = pageHeight;
        if (H <= 0 || index < 0 || index >= slides.length) return;
        listRef.current?.scrollToOffset({ offset: index * H, animated });
      },
    }),
    [pageHeight, slides.length],
  );

  if (pageHeight <= 0 || slides.length === 0) return null;

  return (
    <View style={styles.deckRoot}>
      <SplitBackdrop />
      <AnimatedFlatList
        ref={listRef}
        data={slides}
        keyExtractor={(item) => item.key}
        pagingEnabled
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
        onScroll={onScroll}
        getItemLayout={(_, index) => ({
          length: pageHeight,
          offset: pageHeight * index,
          index,
        })}
        onViewableItemsChanged={onViewableItemsChanged}
        viewabilityConfig={{ itemVisiblePercentThreshold: 55 }}
        decelerationRate="fast"
        snapToInterval={pageHeight}
        snapToAlignment="start"
        renderItem={({ item, index }) => (
          <ArenaSlideCubeShell index={index} scrollY={scrollY} pageH={pageH}>
            <ArenaSlidePage
              slide={item}
              pageHeight={pageHeight}
              onSwiped={onSwiped}
              commentCount={getCommentCount(item)}
              onOpenComments={
                item.kind === 'discussion' ? () => onOpenComments(item) : undefined
              }
            />
          </ArenaSlideCubeShell>
        )}
      />
    </View>
  );
});

export default ArenaCubeDeck;

const styles = StyleSheet.create({
  deckRoot: { flex: 1, overflow: 'hidden', backgroundColor: SPLIT_RIGHT },
  splitBackdropRoot: { ...StyleSheet.absoluteFillObject },
  splitRow: { flex: 1, flexDirection: 'row', alignItems: 'stretch' },
  /** Tam ekran yarısı — %50 ile orta hizası net */
  splitHalf: { width: '50%', flexGrow: 0, flexShrink: 0 },
  splitSpine: {
    position: 'absolute',
    left: '50%',
    marginLeft: -1,
    top: 0,
    bottom: 0,
    width: 2,
    backgroundColor: 'rgba(255,255,255,0.07)',
    zIndex: 2,
  },
  verticalRail: {
    position: 'absolute',
    right: 0,
    top: '2%',
    bottom: '6%',
    zIndex: 0,
    justifyContent: 'center',
    alignItems: 'center',
    opacity: 0.1,
  },
  verticalBrandBase: {
    fontFamily: Fonts.editorial,
    letterSpacing: Letter.display,
    color: FG,
    textAlign: 'center',
  },
  verticalBrandStacked: {
    fontFamily: Fonts.editorial,
    letterSpacing: Letter.display,
    color: FG,
    textAlign: 'center',
  },
  pageRoot: {
    backgroundColor: 'transparent',
    overflow: 'hidden',
    zIndex: 1,
    position: 'relative',
  },
  pageInner: {
    flex: 1,
    paddingHorizontal: 0,
    paddingTop: 0,
    zIndex: 1,
    justifyContent: 'flex-start',
  },
  headlineShell: {
    position: 'relative',
    alignSelf: 'stretch',
    marginTop: 60,
    marginBottom: 12,
    marginHorizontal: 24,
    flexShrink: 0,
  },
  tapLayer: {
    ...StyleSheet.absoluteFillObject,
    flexDirection: 'row',
    zIndex: 2,
  },
  tapHalf: { flex: 1, borderRadius: 10 },
  headlineBlock: {
    paddingTop: 2,
    paddingRight: 4,
    paddingBottom: 0,
    alignItems: 'flex-start',
  },
  headline: {
    fontFamily: Fonts.editorial,
    fontSize: 42,
    lineHeight: 44,
    letterSpacing: -1,
    color: FG,
    textAlign: 'left',
    maxWidth: '92%',
  },
  voteCenterWrap: {
    flex: 1,
    justifyContent: 'center',
    minHeight: 0,
    width: '100%',
  },
  voteStack: {
    width: '100%',
    alignItems: 'center',
    gap: 0,
  },
  voteBlock: {
    flexDirection: 'row',
    alignItems: 'stretch',
    width: '100%',
    paddingTop: 0,
    minHeight: 96,
    zIndex: 3,
    justifyContent: 'center',
  },
  voteCol: {
    flex: 1,
    minWidth: 0,
    gap: 8,
    paddingVertical: 4,
    justifyContent: 'center',
  },
  voteColLeft: {
    paddingLeft: 20,
    paddingRight: 6,
  },
  voteColRight: {
    paddingLeft: 6,
    paddingRight: 20,
  },
  thesisBox: {
    minHeight: 76,
    justifyContent: 'center',
  },
  pctRow: {
    minHeight: 24,
    justifyContent: 'center',
    width: '100%',
  },
  pctRowLeft: { alignItems: 'flex-end' },
  pctRowRight: { alignItems: 'flex-start' },
  thesis: {
    fontFamily: Fonts.bodyMedium,
    fontSize: 13,
    lineHeight: 18,
    color: 'rgba(255,255,255,0.9)',
  },
  thesisLeft: { textAlign: 'right' },
  thesisRight: { textAlign: 'left' },
  pct: {
    fontFamily: Fonts.mono,
    fontSize: 16,
    letterSpacing: 0.6,
    color: FG,
    fontVariant: ['tabular-nums'],
  },
  pctLeft: { textAlign: 'right' },
  pctRight: { textAlign: 'left' },
  textDim: { opacity: 0.3 },
  splitBarSlot: {
    width: 54,
    flexGrow: 0,
    flexShrink: 0,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'stretch',
  },
  mechanicalWrap: { alignItems: 'center', justifyContent: 'center' },
  mechanicalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  mechanicalSide: {
    flex: 1,
    height: '100%',
    justifyContent: 'center',
    alignItems: 'flex-end',
  },
  mechanicalSideRight: {
    alignItems: 'flex-start',
  },
  mechanicalBar: {
    borderRadius: 3,
    shadowColor: '#FFFFFF',
    shadowOffset: { width: 0, height: 0 },
    elevation: 10,
  },
  mechanicalSpine: {
    width: 2,
    alignSelf: 'stretch',
    marginHorizontal: 0,
    borderRadius: 1,
    shadowColor: '#FFFFFF',
    shadowOffset: { width: 0, height: 0 },
  },
  commentsStrip: {
    alignSelf: 'center',
    marginTop: 28,
    marginBottom: 4,
    marginHorizontal: 24,
    paddingVertical: 11,
    paddingHorizontal: 22,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.92)',
    borderRadius: 999,
    backgroundColor: 'rgba(0,0,0,0.25)',
  },
  commentsStripText: {
    fontFamily: Fonts.mono,
    fontSize: 11,
    letterSpacing: 1.3,
    color: FG,
  },
  commentsStripMuted: {
    alignSelf: 'center',
    marginTop: 28,
    marginHorizontal: 24,
    paddingVertical: 6,
  },
  commentsStripTextMuted: {
    fontFamily: Fonts.mono,
    fontSize: 10,
    color: FG,
    opacity: 0.3,
    letterSpacing: 0.7,
  },
});
