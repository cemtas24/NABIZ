import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Modal,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Pressable,
  ScrollView,
  SectionList,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { BlurView } from 'expo-blur';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { FinanceData } from '../lib/finance';
import { fetchFinanceDataSafe, formatChangePercentSafe, formatFinanceValueSafe } from '../api/finance';
import { Colors, Fonts, TextShadows, Typography } from '../constants/design';

const WATCHLIST_KEY = 'finance_watchlist_symbols_v1';
const DEFAULT_SYMBOLS = ['ALTIN', 'USD', 'EUR', 'GUMUS', 'BIST100', 'BIST50', 'BTC', 'ETH'] as const;

type Instrument = { symbol: string; label: string };

const WATCH_SECTIONS: { title: string; data: Instrument[] }[] = [
  {
    title: 'Döviz',
    data: [
      { symbol: 'USD', label: 'ABD doları' },
      { symbol: 'EUR', label: 'Euro' },
      { symbol: 'GBP', label: 'İngiliz sterlini' },
      { symbol: 'CHF', label: 'İsviçre frangı' },
      { symbol: 'JPY', label: 'Japon yeni' },
      { symbol: 'CAD', label: 'Kanada doları' },
      { symbol: 'AUD', label: 'Avustralya doları' },
      { symbol: 'RUB', label: 'Rus rublesi' },
      { symbol: 'SAR', label: 'Suudi riyali' },
    ],
  },
  {
    title: 'Değerli Maden',
    data: [
      { symbol: 'ALTIN', label: 'Altın' },
      { symbol: 'GUMUS', label: 'Gümüş' },
      { symbol: 'XPT', label: 'Platin' },
      { symbol: 'XPD', label: 'Paladyum' },
      { symbol: 'BRENT', label: 'Brent Petrol' },
    ],
  },
  {
    title: 'Borsa İstanbul',
    data: [
      { symbol: 'THYAO', label: 'Türk Hava Yolları' },
      { symbol: 'GARAN', label: 'Garanti BBVA' },
      { symbol: 'ASELS', label: 'ASELSAN' },
      { symbol: 'AKBNK', label: 'Akbank' },
      { symbol: 'SISE', label: 'Şişecam' },
      { symbol: 'KCHOL', label: 'Koç Holding' },
      { symbol: 'SAHOL', label: 'Sabancı Holding' },
      { symbol: 'EREGL', label: 'Ereğli Demir Çelik' },
      { symbol: 'BIST100', label: 'BIST 100' },
      { symbol: 'BIST50', label: 'BIST 50' },
      { symbol: 'XU030', label: 'BIST 30' },
      { symbol: 'SPX', label: 'S&P 500' },
      { symbol: 'NDX', label: 'NASDAQ 100' },
      { symbol: 'DJI', label: 'Dow Jones' },
      { symbol: 'MSFT', label: 'Microsoft' },
      { symbol: 'AAPL', label: 'Apple' },
      { symbol: 'GOOGL', label: 'Alphabet' },
    ],
  },
  {
    title: 'Kripto',
    data: [
      { symbol: 'BTC', label: 'Bitcoin' },
      { symbol: 'ETH', label: 'Ethereum' },
      { symbol: 'SOL', label: 'Solana' },
      { symbol: 'BNB', label: 'BNB' },
      { symbol: 'XRP', label: 'XRP' },
      { symbol: 'AVAX', label: 'Avalanche' },
      { symbol: 'DOGE', label: 'Dogecoin' },
      { symbol: 'ADA', label: 'Cardano' },
      { symbol: 'TRX', label: 'TRON' },
      { symbol: 'DOT', label: 'Polkadot' },
    ],
  },
];

const ALL_SYMBOLS = new Set(WATCH_SECTIONS.flatMap((s) => s.data.map((d) => d.symbol)));
const INSTRUMENT_LOOKUP = new Map(
  WATCH_SECTIONS.flatMap((s) => s.data.map((d) => [d.symbol, d.label] as const)),
);

function FinanceItem({ item }: { item: FinanceData }) {
  return (
    <View style={styles.item}>
      <Text style={styles.symbol}>{item.label.toUpperCase()}</Text>
      <Text style={styles.value}>{formatFinanceValueSafe(item)}</Text>
      <Text style={styles.change}>{formatChangePercentSafe(item.changePercent)}</Text>
    </View>
  );
}

export default function FinanceStrip() {
  const [baseData, setBaseData] = useState<FinanceData[]>([]);
  const [watchlist, setWatchlist] = useState<string[]>([...DEFAULT_SYMBOLS]);
  const [pickerOpen, setPickerOpen] = useState(false);
  const scrollRef = useRef<ScrollView>(null);
  const scrollXRef = useRef(0);
  const loopWRef = useRef(0);
  const userPauseRef = useRef(false);
  const tickRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const [loopReady, setLoopReady] = useState(0);

  useEffect(() => {
    AsyncStorage.getItem(WATCHLIST_KEY)
      .then((saved) => {
        if (!saved) return;
        const parsed = JSON.parse(saved) as string[];
        if (Array.isArray(parsed) && parsed.length) {
          const cleaned = parsed.filter((s) => ALL_SYMBOLS.has(s));
          setWatchlist(cleaned.length ? cleaned : [...DEFAULT_SYMBOLS]);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    let active = true;
    const load = async () => {
      const rows = await fetchFinanceDataSafe();
      if (!active) return;
      setBaseData(rows);
    };
    load();
    const t = setInterval(load, 60_000);
    return () => {
      active = false;
      clearInterval(t);
    };
  }, []);

  const data = useMemo<FinanceData[]>(() => {
    const map = new Map(baseData.map((row) => [row.symbol, row]));
    return watchlist.map((symbol) => {
      const row = map.get(symbol);
      if (row) return row;
      return {
        symbol,
        label: INSTRUMENT_LOOKUP.get(symbol) ?? symbol,
        value: 0,
        change: 0,
        changePercent: 0,
        currency: '',
      } satisfies FinanceData;
    });
  }, [baseData, watchlist]);

  const tickerData = useMemo(() => [...data, ...data], [data]);

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    scrollXRef.current = e.nativeEvent.contentOffset.x;
  };

  const onContentSizeChange = (w: number) => {
    if (w > 0) {
      loopWRef.current = w / 2;
      setLoopReady((n) => n + 1);
    }
  };

  useEffect(() => {
    if (tickRef.current) clearInterval(tickRef.current);
    if (!tickerData.length || loopWRef.current <= 0) return;
    tickRef.current = setInterval(() => {
      if (userPauseRef.current) return;
      const loop = loopWRef.current;
      if (loop <= 0) return;
      let x = scrollXRef.current + 0.5;
      if (x >= loop) x -= loop;
      scrollRef.current?.scrollTo({ x, y: 0, animated: false });
      scrollXRef.current = x;
    }, 16);
    return () => {
      if (tickRef.current) clearInterval(tickRef.current);
    };
  }, [tickerData.length, baseData.length, loopReady]);

  const resumeLater = () => {
    setTimeout(() => {
      userPauseRef.current = false;
    }, 900);
  };

  const toggleInstrument = (symbol: string) => {
    setWatchlist((prev) => {
      const next = prev.includes(symbol) ? prev.filter((s) => s !== symbol) : [...prev, symbol];
      const ensured = next.length ? next : [...DEFAULT_SYMBOLS];
      AsyncStorage.setItem(WATCHLIST_KEY, JSON.stringify(ensured)).catch(() => {});
      return ensured;
    });
  };
  const openPicker = () => {
    setPickerOpen(true);
  };
  const closePicker = () => setPickerOpen(false);

  return (
    <>
      <View style={styles.wrap}>
        <ScrollView
          ref={scrollRef}
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          onScroll={onScroll}
          scrollEventThrottle={16}
          onScrollBeginDrag={() => {
            userPauseRef.current = true;
          }}
          onScrollEndDrag={resumeLater}
          onMomentumScrollEnd={resumeLater}
          onContentSizeChange={(w) => onContentSizeChange(w)}
        >
          {baseData.length > 0 ? (
            tickerData.map((item, idx) => <FinanceItem key={`${item.symbol}-${idx}`} item={item} />)
          ) : (
            <>
              <View style={styles.skeletonBlock} />
              <View style={styles.skeletonBlock} />
              <View style={styles.skeletonBlock} />
            </>
          )}
        </ScrollView>
        <TouchableOpacity
          style={styles.plusBtn}
          onPress={openPicker}
          onPressIn={openPicker}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          activeOpacity={0.8}
        >
          <Text style={styles.plusText}>+</Text>
        </TouchableOpacity>
      </View>

      <Modal
        transparent
        visible={pickerOpen}
        animationType="fade"
        onRequestClose={closePicker}
      >
        <View style={styles.modalRoot}>
          <Pressable style={styles.modalBackdrop} onPress={closePicker} />
          <BlurView intensity={28} tint="dark" style={styles.modalCard}>
            <SafeAreaView edges={['bottom']} style={styles.modalSafe}>
              <Text style={styles.modalTitle}>Bantınızı düzenleyin</Text>
              <Text style={styles.modalSubtitle}>
                Seçtikleriniz ana şeritte görünür. En az bir enstrüman açık kalır.
              </Text>
              <SectionList
                sections={WATCH_SECTIONS}
                keyExtractor={(it) => it.symbol}
                stickySectionHeadersEnabled={false}
                renderSectionHeader={({ section }) => (
                  <View style={styles.sectionHeader}>
                    <Text style={styles.sectionTitle}>{section.title}</Text>
                  </View>
                )}
                renderItem={({ item }) => {
                  const active = watchlist.includes(item.symbol);
                  return (
                    <TouchableOpacity
                      style={styles.optionRow}
                      onPress={() => toggleInstrument(item.symbol)}
                      activeOpacity={0.75}
                    >
                      <View style={styles.optionLeft}>
                        <Text style={styles.optionSymbol}>{item.symbol}</Text>
                        <Text style={styles.optionLabel}>{item.label}</Text>
                      </View>
                      <View style={[styles.checkPill, active && styles.checkPillOn]}>
                        <Text style={[styles.checkText, active && styles.checkTextOn]}>
                          {active ? 'Seçili' : 'Ekle'}
                        </Text>
                      </View>
                    </TouchableOpacity>
                  );
                }}
                SectionSeparatorComponent={() => <View style={styles.sectionSpacer} />}
                style={styles.sectionList}
                contentContainerStyle={styles.sectionListContent}
              />
              <TouchableOpacity style={styles.closeBtn} onPress={closePicker} activeOpacity={0.8}>
                <Text style={styles.closeText}>Kapat</Text>
              </TouchableOpacity>
            </SafeAreaView>
          </BlurView>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 6,
    backgroundColor: 'transparent',
  },
  scroll: { flex: 1 },
  scrollContent: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingRight: 8,
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingRight: 16,
    marginRight: 12,
    borderRightWidth: StyleSheet.hairlineWidth,
    borderRightColor: 'rgba(255,255,255,0.16)',
  },
  symbol: {
    fontFamily: Fonts.mono,
    fontSize: 9,
    color: 'rgba(255,255,255,0.7)',
    letterSpacing: 0.7,
  },
  value: {
    fontFamily: Fonts.editorialSans,
    fontSize: 14,
    color: Colors.white,
    letterSpacing: -0.3,
    ...TextShadows.headlineDepth,
  },
  change: {
    fontFamily: Fonts.mono,
    fontSize: 9,
    color: Colors.white,
    letterSpacing: 0.5,
  },
  plusBtn: {
    minWidth: 28,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 10,
    zIndex: 8,
    elevation: 8,
  },
  plusText: {
    fontFamily: Fonts.editorialSans,
    fontSize: 26,
    color: Colors.white,
    lineHeight: 26,
  },
  skeletonBlock: {
    height: 18,
    width: 92,
    borderRadius: 8,
    backgroundColor: '#1C1C1E',
    marginRight: 10,
    marginVertical: 8,
  },
  modalRoot: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.72)',
    justifyContent: 'flex-end',
    paddingHorizontal: 16,
    paddingBottom: 12,
  },
  modalBackdrop: {
    ...StyleSheet.absoluteFillObject,
  },
  modalCard: {
    borderRadius: 22,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.22)',
    overflow: 'hidden',
    maxHeight: '82%',
  },
  modalSafe: { paddingHorizontal: 18, paddingTop: 18, paddingBottom: 8 },
  modalTitle: {
    fontFamily: Fonts.headingMedium,
    fontSize: 20,
    color: Colors.white,
    letterSpacing: -0.4,
    marginBottom: 6,
  },
  modalSubtitle: {
    fontFamily: Fonts.body,
    fontSize: 12,
    color: Colors.muted,
    marginBottom: 10,
    lineHeight: 17,
  },
  sectionList: { maxHeight: 420 },
  sectionListContent: { paddingBottom: 8 },
  sectionHeader: {
    paddingTop: 12,
    paddingBottom: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(255,255,255,0.08)',
  },
  sectionTitle: { ...Typography.financeModalSection },
  sectionSpacer: { height: 4 },
  optionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 13,
    paddingHorizontal: 4,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(255,255,255,0.08)',
  },
  optionLeft: { flex: 1, gap: 2 },
  optionSymbol: { ...Typography.financeModalRow, fontSize: 13 },
  optionLabel: {
    fontFamily: Fonts.body,
    fontSize: 11,
    color: Colors.muted,
    letterSpacing: 0.2,
  },
  checkPill: {
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.22)',
    paddingHorizontal: 12,
    paddingVertical: 5,
    backgroundColor: 'rgba(255,255,255,0.04)',
  },
  checkPillOn: {
    borderColor: 'rgba(255,255,255,0.45)',
    backgroundColor: 'rgba(255,255,255,0.1)',
  },
  checkText: {
    fontFamily: Fonts.mono,
    fontSize: 10,
    letterSpacing: 0.8,
    color: Colors.muted,
  },
  checkTextOn: { color: Colors.white },
  closeBtn: {
    marginTop: 10,
    alignSelf: 'center',
    paddingHorizontal: 20,
    paddingVertical: 10,
  },
  closeText: {
    fontFamily: Fonts.mono,
    fontSize: 12,
    color: Colors.white,
    letterSpacing: 0.6,
  },
});
