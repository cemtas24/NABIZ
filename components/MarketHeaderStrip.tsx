import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  NativeScrollEvent,
  NativeSyntheticEvent,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Pressable as GHPressable } from 'react-native-gesture-handler';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { router } from 'expo-router';
import type { FinancePayload, TickerItem } from '../services/api';
import { Colors, Fonts } from '../constants/design';

const LABEL_SILVER = 'rgba(168,176,190,0.92)';
const PCT_MUTED = 'rgba(132,138,148,0.9)';
const PCT_UP = 'rgba(210,218,230,0.95)';
const DIVIDER = 'rgba(255,255,255,0.07)';

const TICKER_ICON: Record<string, string> = {
  'BTC/USD': 'currency-btc',
  'ETH/USD': 'ethereum',
  'USD/TRY': 'currency-usd',
  'EUR/TRY': 'currency-eur',
  'XAU/TRY': 'gold',
  'XAU/USD': 'gold',
  'XAG/USD': 'circle-multiple-outline',
  XU100: 'chart-timeline-variant',
  SPY: 'finance',
  QQQ: 'chart-areaspline',
  UKOIL: 'gas-station',
  THYAO: 'airplane',
  EREGL: 'factory',
  GARAN: 'bank',
  ASELS: 'shield-star',
  AKBNK: 'bank-outline',
  SISE: 'bottle-tonic',
  KCHOL: 'domain',
  SAHOL: 'office-building',
  'GBP/TRY': 'currency-gbp',
  'CHF/TRY': 'currency-exchange',
  'JPY/TRY': 'currency-jpy',
  BIMAS: 'cart-outline',
  TCELL: 'cellphone',
  TUPRS: 'barrel',
  PETKM: 'molecule',
  ISCTR: 'bank-transfer',
  AAPL: 'apple',
  NVDA: 'chip',
  MSFT: 'microsoft-windows',
  GOOGL: 'google',
  'SOL/USD': 'circle-multiple',
};

type Props = {
  payload: FinancePayload | null;
  loading: boolean;
  /** Boşsa tüm ticker öğeleri kullanılır. */
  orderedItems: TickerItem[];
  /** Verilirse “+” bu callback ile açılır (expo-router çakışmalarında daha güvenilir). */
  onAddPress?: () => void;
};

function TickerGlyph({ id }: { id: string }) {
  const name = (TICKER_ICON[id] ?? 'chart-line') as keyof typeof MaterialCommunityIcons.glyphMap;
  return <MaterialCommunityIcons name={name} size={17} color={LABEL_SILVER} style={styles.glyph} />;
}

function TickerSegment({ t, showDivider }: { t: TickerItem; showDivider: boolean }) {
  const down = t.change.trim().startsWith('-');
  const ch = t.change === '—' ? '—' : t.change;
  return (
    <View style={[styles.segment, showDivider && styles.segmentWithDivider]}>
      <View style={styles.segmentRow}>
        <TickerGlyph id={t.id} />
        <Text style={styles.label} numberOfLines={1}>
          {String(t.label).toUpperCase()}
        </Text>
        <Text style={styles.price} numberOfLines={1}>
          {t.price}
        </Text>
        <Text style={[styles.pct, down ? styles.pctDown : styles.pctUp]} numberOfLines={1}>
          {ch}
        </Text>
      </View>
    </View>
  );
}

function TickerLine({ items, copyIndex }: { items: TickerItem[]; copyIndex: 0 | 1 }) {
  return (
    <View style={styles.tickerInner}>
      {items.map((t, i) => {
        const isLastCell = copyIndex === 1 && i === items.length - 1;
        const showDivider = !isLastCell && (i < items.length - 1 || copyIndex === 0);
        return <TickerSegment key={`${t.id}-c${copyIndex}-${i}`} t={t} showDivider={showDivider} />;
      })}
    </View>
  );
}

function MarketHeaderStripInner({ payload, loading, orderedItems, onAddPress }: Props) {
  const scrollRef = useRef<ScrollView>(null);
  const scrollXRef = useRef(0);
  const loopWRef = useRef(0);
  const [loopReady, setLoopReady] = useState(0);
  const rafRef = useRef<number | null>(null);
  const lastTsRef = useRef<number>(0);

  const items = orderedItems.length ? orderedItems : (payload?.ticker ?? []);
  const doubled = useMemo(() => (items.length ? [...items, ...items] : []), [items]);

  const onScroll = useCallback((e: NativeSyntheticEvent<NativeScrollEvent>) => {
    scrollXRef.current = e.nativeEvent.contentOffset.x;
  }, []);

  const onContentSizeChange = useCallback((w: number) => {
    if (w > 0) {
      loopWRef.current = w / 2;
      setLoopReady((n) => n + 1);
    }
  }, []);

  useEffect(() => {
    if (rafRef.current != null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (!doubled.length || loopWRef.current <= 0) return;
    const pxPerMs = 0.026;
    const tick = (ts: number) => {
      if (!lastTsRef.current) lastTsRef.current = ts;
      const dt = Math.min(40, ts - lastTsRef.current);
      lastTsRef.current = ts;
      const loop = loopWRef.current;
      if (loop <= 0) {
        rafRef.current = requestAnimationFrame(tick);
        return;
      }
      let x = scrollXRef.current + dt * pxPerMs;
      if (x >= loop) x -= loop;
      scrollRef.current?.scrollTo({ x, y: 0, animated: false });
      scrollXRef.current = x;
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current != null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      lastTsRef.current = 0;
    };
  }, [doubled.length, loopReady]);

  const openPicker = useCallback(() => {
    if (onAddPress) onAddPress();
    else router.push('/ticker-pick');
  }, [onAddPress]);

  if (loading && !payload) {
    return (
      <View style={styles.wrap}>
        <View style={styles.blackBar}>
          <View style={styles.skelScroll}>
            <View style={styles.skelSeg} />
            <View style={styles.skelSeg} />
            <View style={styles.skelSeg} />
          </View>
          <View style={styles.addHitZone} pointerEvents="box-none">
            <GHPressable
              style={styles.addBtn}
              onPress={openPicker}
              hitSlop={12}
              accessibilityRole="button"
              accessibilityLabel="Şeride enstrüman ekle"
            >
              <Text style={styles.addPlus}>+</Text>
            </GHPressable>
          </View>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.wrap}>
      <View style={styles.blackBar}>
        <ScrollView
          ref={scrollRef}
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.tickerScroll}
          contentContainerStyle={styles.tickerContent}
          onScroll={onScroll}
          scrollEventThrottle={32}
          onContentSizeChange={(w) => onContentSizeChange(w)}
        >
          {doubled.length ? (
            <>
              <TickerLine items={items} copyIndex={0} />
              <TickerLine items={items} copyIndex={1} />
            </>
          ) : (
            <View style={styles.tickerInner}>
              <Text style={styles.label}> </Text>
            </View>
          )}
        </ScrollView>
        <View style={styles.addHitZone} pointerEvents="box-none">
          <GHPressable
            style={({ pressed }) => [styles.addBtn, pressed && styles.addBtnPressed]}
            hitSlop={12}
            accessibilityRole="button"
            accessibilityLabel="Şeride enstrüman ekle"
            onPress={openPicker}
          >
            <Text style={styles.addPlus}>+</Text>
          </GHPressable>
        </View>
      </View>
    </View>
  );
}

const MarketHeaderStrip = memo(MarketHeaderStripInner);
export default MarketHeaderStrip;

const BAR_H = 46;

const styles = StyleSheet.create({
  wrap: {
    paddingHorizontal: 0,
    paddingBottom: 4,
    backgroundColor: Colors.bg,
    zIndex: 4,
    elevation: 4,
  },
  blackBar: {
    position: 'relative',
    flexDirection: 'row',
    alignItems: 'stretch',
    minHeight: BAR_H,
    backgroundColor: '#000000',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(255,255,255,0.06)',
  },
  tickerScroll: { flex: 1, maxHeight: BAR_H, paddingRight: 52 },
  tickerContent: {
    flexDirection: 'row',
    alignItems: 'stretch',
    paddingRight: 8,
    minHeight: BAR_H,
  },
  tickerInner: { flexDirection: 'row', alignItems: 'stretch' },
  glyph: { marginRight: 2 },
  segment: {
    justifyContent: 'center',
    paddingHorizontal: 12,
    minHeight: BAR_H,
  },
  segmentWithDivider: {
    borderRightWidth: StyleSheet.hairlineWidth,
    borderRightColor: DIVIDER,
  },
  segmentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'nowrap',
    gap: 6,
  },
  label: {
    fontFamily: Fonts.bodyMedium,
    fontSize: 10,
    letterSpacing: 0.15,
    color: LABEL_SILVER,
    textTransform: 'uppercase',
    flexShrink: 1,
    maxWidth: 72,
  },
  price: {
    fontFamily: Fonts.bodyBold,
    fontSize: 15,
    letterSpacing: -0.35,
    color: '#FFFFFF',
    fontVariant: ['tabular-nums'],
    flexShrink: 0,
  },
  pct: {
    fontFamily: Fonts.bodyMedium,
    fontSize: 10,
    letterSpacing: 0.1,
    fontVariant: ['tabular-nums'],
  },
  pctUp: { color: PCT_UP },
  pctDown: { color: PCT_MUTED },
  addHitZone: {
    position: 'absolute',
    right: 0,
    top: 0,
    bottom: 0,
    width: 52,
    zIndex: 20,
    elevation: 20,
    justifyContent: 'flex-end',
    alignItems: 'center',
    backgroundColor: '#000000',
    paddingBottom: 1,
  },
  addBtn: {
    width: 50,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: BAR_H,
  },
  addBtnPressed: { backgroundColor: 'rgba(255,255,255,0.06)' },
  addPlus: {
    fontFamily: Fonts.bodyBold,
    fontSize: 22,
    color: Colors.white,
    lineHeight: 24,
    marginTop: -2,
    fontWeight: '700',
  },
  skelScroll: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    gap: 12,
  },
  skelSeg: {
    flex: 1,
    maxWidth: 120,
    height: 18,
    borderRadius: 3,
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
});
