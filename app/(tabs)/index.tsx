import { useEffect, useCallback, useState, useMemo } from 'react';
import { useFocusEffect } from 'expo-router';
import { View, Text, FlatList, StyleSheet, SafeAreaView, RefreshControl, LayoutAnimation, Platform, UIManager } from 'react-native';
import { ScrollView as GHScrollView, TouchableOpacity as GHTouchableOpacity } from 'react-native-gesture-handler';
import { useNewsStore } from '../../stores/newsStore';
import { useAuthStore } from '../../stores/authStore';
import { supabase, Sponsor } from '../../lib/supabase';
import { q } from '../../lib/supabase';
import { recordDailyLogin } from '../../lib/supabase';
import MarketHeaderStrip from '../../components/MarketHeaderStrip';
import WeatherCard from '../../components/WeatherCard';
import BreakingBanner from '../../components/BreakingBanner';
import NewsCard from '../../components/NewsCard';
import SponsorCard from '../../components/SponsorCard';
import NabizLoader from '../../components/NabizLoader';
import CategoryInsightModule from '../../components/CategoryInsightModule';
import { clearInsightApiCaches, fetchMarketSnapshot, type FinancePayload } from '../../services/api';
import { loadTickerWatchlist, orderTickerItems } from '../../services/tickerWatchlist';
import { Colors, Fonts, CategoryLabels, Spacing, Typography } from '../../constants/design';
import type { News } from '../../types';

type FeedItem = { type: 'news'; data: News } | { type: 'sponsor'; data: Sponsor };

const CATEGORIES = ['all', 'ekonomi', 'spor', 'gundem', 'magazin', 'dunya', 'teknoloji', 'siyaset'] as const;

function FeedSkeleton() {
  return (
    <View style={feedSkel.root}>
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <View key={i} style={feedSkel.row}>
          <View style={feedSkel.thumb} />
          <View style={feedSkel.textCol}>
            <View style={feedSkel.lineLg} />
            <View style={feedSkel.lineSm} />
            <View style={feedSkel.lineMd} />
          </View>
        </View>
      ))}
    </View>
  );
}

const feedSkel = StyleSheet.create({
  root: { paddingTop: 24, paddingHorizontal: 20, gap: 20 },
  row: { flexDirection: 'row', gap: 14 },
  thumb: {
    width: 72,
    height: 72,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(198,204,214,0.25)',
  },
  textCol: { flex: 1, gap: 8, paddingTop: 4 },
  lineLg: { height: 14, width: '88%', borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.1)' },
  lineMd: { height: 12, width: '62%', borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.07)' },
  lineSm: { height: 10, width: '36%', borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.05)' },
});

export default function FeedScreen() {
  const { feed, breaking, selectedCategory, loading, fetchFeed, fetchBreaking, setCategory, prependNewsFromRealtime } =
    useNewsStore();
  const { user } = useAuthStore();
  const [sponsors, setSponsors] = useState<Sponsor[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [insightRefresh, setInsightRefresh] = useState(0);
  const [marketSnapshot, setMarketSnapshot] = useState<FinancePayload | null>(null);
  const [marketLoading, setMarketLoading] = useState(true);
  const [tickerWatchIds, setTickerWatchIds] = useState<string[]>([]);

  useFocusEffect(
    useCallback(() => {
      loadTickerWatchlist().then(setTickerWatchIds);
    }, []),
  );

  useEffect(() => {
    loadTickerWatchlist().then(setTickerWatchIds);
  }, [insightRefresh]);

  const orderedTicker = useMemo(
    () => orderTickerItems(marketSnapshot?.ticker ?? [], tickerWatchIds),
    [marketSnapshot?.ticker, tickerWatchIds],
  );

  useEffect(() => {
    let active = true;
    setMarketLoading(true);
    fetchMarketSnapshot()
      .then((data) => {
        if (active) setMarketSnapshot(data);
      })
      .finally(() => {
        if (active) setMarketLoading(false);
      });
    return () => {
      active = false;
    };
  }, [insightRefresh]);

  useEffect(() => {
    if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
      UIManager.setLayoutAnimationEnabledExperimental(true);
    }
  }, []);

  useEffect(() => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
  }, [selectedCategory]);

  useEffect(() => {
    fetchFeed(selectedCategory ?? undefined);
    fetchBreaking();
    loadSponsors();

    if (user) recordDailyLogin(user.id).catch(() => {});

    const ch1 = supabase.channel(`breaking-news-${Date.now()}`);
    ch1.on('postgres_changes', { event: '*', schema: 'public', table: 'news', filter: 'is_breaking=eq.true' }, () => {
      fetchBreaking();
    });
    ch1.subscribe();

    const ch2 = supabase.channel(`vote-counts-${Date.now()}`);
    ch2.on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'news' }, (payload) => {
      if (payload.new?.id) {
        const current = useNewsStore.getState().feed.find((n) => n.id === payload.new.id);
        if (current) {
          const diff = (payload.new.reader_count as number) - current.reader_count;
          useNewsStore.getState().updateReaderCount(payload.new.id, diff);
        }
      }
    });
    ch2.subscribe();

    const ch3 = supabase.channel(`news-feed-rt-${Date.now()}`);
    ch3.on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'news' },
      (payload) => {
        prependNewsFromRealtime(payload.new as News);
        void useNewsStore.getState().fetchBreaking();
      },
    );
    ch3.on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'news' }, () => {
      const cat = useNewsStore.getState().selectedCategory;
      void useNewsStore.getState().fetchFeed(cat ?? undefined);
      void useNewsStore.getState().fetchBreaking();
    });
    ch3.on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'news' }, () => {
      const cat = useNewsStore.getState().selectedCategory;
      void useNewsStore.getState().fetchFeed(cat ?? undefined);
      void useNewsStore.getState().fetchBreaking();
    });
    ch3.subscribe();

    const intervalId = setInterval(() => {
      fetchFeed(selectedCategory ?? undefined);
    }, 45000);

    return () => {
      supabase.removeChannel(ch1);
      supabase.removeChannel(ch2);
      supabase.removeChannel(ch3);
      clearInterval(intervalId);
    };
  }, [fetchFeed, fetchBreaking, selectedCategory, prependNewsFromRealtime]);

  const loadSponsors = async () => {
    const { data } = await q.from('sponsors').select('*').eq('active', true).eq('placement', 'news_feed');
    setSponsors((data as Sponsor[]) ?? []);
  };

  const feedItems = useMemo<FeedItem[]>(() => {
    const items: FeedItem[] = [];
    let si = 0;
    feed.forEach((news, i) => {
      items.push({ type: 'news', data: news });
      if ((i + 1) % 5 === 0 && si < sponsors.length) {
        items.push({ type: 'sponsor', data: sponsors[si++] });
      }
    });
    return items;
  }, [feed, sponsors]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await clearInsightApiCaches();
    setInsightRefresh((n) => n + 1);
    await Promise.all([fetchFeed(selectedCategory ?? undefined), fetchBreaking()]);
    setRefreshing(false);
  }, [selectedCategory]);

  const listHeader = useMemo(
    () => (
      <View collapsable={false}>
        {breaking.length > 0 ? <BreakingBanner news={breaking} /> : null}
        <GHScrollView
          horizontal
          nestedScrollEnabled
          scrollEnabled
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.categories}
          style={styles.categoriesRail}
          keyboardShouldPersistTaps="always"
          directionalLockEnabled
          alwaysBounceHorizontal
          bounces
        >
          {CATEGORIES.map((cat) => {
            const active = cat === 'all' ? selectedCategory == null : selectedCategory === cat;
            return (
              <GHTouchableOpacity
                key={cat}
                style={styles.catChip}
                onPress={() => !active && setCategory(cat === 'all' ? null : cat)}
                activeOpacity={0.8}
              >
                <Text style={[styles.catText, active && styles.catTextActive]}>
                  {cat === 'all' ? 'TÜM HABERLER' : CategoryLabels[cat]}
                </Text>
                {active ? <View style={styles.catUnderline} /> : null}
              </GHTouchableOpacity>
            );
          })}
        </GHScrollView>
        <CategoryInsightModule
          selectedCategory={selectedCategory}
          refreshNonce={insightRefresh}
          marketSnapshot={marketSnapshot}
          marketLoading={marketLoading}
        />
      </View>
    ),
    [marketSnapshot, marketLoading, breaking, selectedCategory, insightRefresh, setCategory],
  );

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <View>
          <Text style={styles.logoText}>NBZ</Text>
        </View>
        <View style={styles.headerRight}>
          {user && (
            <Text style={styles.pointsText}>{user.total_points.toLocaleString('tr-TR')} PT</Text>
          )}
        </View>
      </View>

      <View style={styles.stickyTop}>
        <MarketHeaderStrip
          payload={marketSnapshot}
          loading={marketLoading}
          orderedItems={orderedTicker}
        />
        <WeatherCard />
      </View>

      <FlatList
        style={styles.feedList}
        data={feedItems}
        keyExtractor={(item, i) => `${item.type}-${i}`}
        renderItem={({ item }) =>
          item.type === 'sponsor'
            ? <SponsorCard sponsor={item.data} />
            : <NewsCard item={item.data} />
        }
        ListHeaderComponent={listHeader}
        nestedScrollEnabled
        removeClippedSubviews={false}
        keyboardShouldPersistTaps="always"
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.text} />
        }
        ListEmptyComponent={
          <View style={styles.center}>
            {loading ? <NabizLoader size={48} /> : <FeedSkeleton />}
          </View>
        }
        contentContainerStyle={styles.list}
        showsVerticalScrollIndicator={false}
        ItemSeparatorComponent={() => <View style={styles.separator} />}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.bg },
  feedList: { flex: 1 },
  stickyTop: { zIndex: 15, elevation: 15, backgroundColor: Colors.bg },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: Spacing.md,
    borderBottomWidth: 0.5,
    borderBottomColor: '#1C1C1E',
  },
  logoText: {
    fontFamily: Fonts.logo,
    fontSize: 26,
    lineHeight: 28,
    color: Colors.white,
    letterSpacing: -0.35,
  },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  pointsText: { fontFamily: Fonts.mono, fontSize: 11, color: Colors.white, letterSpacing: 1.2 },
  categories: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 2,
    paddingBottom: 6,
    paddingRight: 120,
    gap: 16,
  },
  categoriesRail: { flexGrow: 0, width: '100%', minHeight: 38 },
  catChip: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 2,
    marginRight: 4,
  },
  catText: { ...Typography.feedNavCategory },
  catTextActive: { ...Typography.feedNavCategoryActive },
  catUnderline: {
    marginTop: 5,
    height: 1,
    width: '100%',
    backgroundColor: Colors.white,
    shadowColor: Colors.white,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.8,
    shadowRadius: 6,
  },
  list: { paddingHorizontal: 20, paddingTop: 4, paddingBottom: 120 },
  separator: { height: 52 },
  center: { paddingTop: 40, alignItems: 'stretch' },
});
