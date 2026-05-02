import { memo, useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated,
  Dimensions,
  Easing,
  Image,
  LayoutAnimation,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  UIManager,
  View,
} from 'react-native';
import { Pressable as GHPressable } from 'react-native-gesture-handler';
import { BlurView } from 'expo-blur';
import Svg, { G, Line, Path, Rect } from 'react-native-svg';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  fetchSportsDashboard,
  type FinancePayload,
  type FootballLeagueKey,
  type MarketAsset,
  type OhlcBar,
  type SportsDashboardPayload,
} from '../services/api';
import { Colors, Fonts, Radius, Shape } from '../constants/design';

type Props = {
  selectedCategory: string | null;
  refreshNonce?: number;
  marketSnapshot?: FinancePayload | null;
  marketLoading?: boolean;
};

type DetailType = 'sports' | 'finance' | null;
const SILVER = 'rgba(214,220,230,0.66)';
const SILVER_LINE = 'rgba(230,235,245,0.88)';
const MUTED = 'rgba(148,156,168,0.85)';
const CHART_PAD = 12;

const ELITE_LEAGUES: Array<{ key: FootballLeagueKey; id: number; name: string; logo: string }> = [
  { key: 'Süper Lig', id: 203, name: 'SüperLig', logo: 'https://media.api-sports.io/football/leagues/203.png' },
  { key: 'Premier Lig', id: 39, name: 'Premier League', logo: 'https://media.api-sports.io/football/leagues/39.png' },
  { key: 'La Liga', id: 140, name: 'LaLiga', logo: 'https://media.api-sports.io/football/leagues/140.png' },
  { key: 'Serie A', id: 135, name: 'Serie A', logo: 'https://media.api-sports.io/football/leagues/135.png' },
  {
    key: 'FIFA Dünya Kupası',
    id: 1,
    name: 'World Cup',
    logo: 'file:///C:/Users/CemTas/.cursor/projects/c-Users-CemTas-Desktop-Nab-z/assets/c__Users_CemTas_AppData_Roaming_Cursor_User_workspaceStorage_076a64e3aedfd6b6e9e5167d95e3035e_images_image-cca1d4d0-ad19-4c36-8db4-d3534752b910.png',
  },
  { key: 'Bundesliga', id: 78, name: 'Bundesliga', logo: 'https://media.api-sports.io/football/leagues/78.png' },
  { key: 'Ligue 1', id: 61, name: 'Ligue 1', logo: 'https://media.api-sports.io/football/leagues/61.png' },
  { key: 'UEFA Şampiyonlar Ligi', id: 2, name: 'UCL', logo: 'https://media.api-sports.io/football/leagues/2.png' },
  { key: 'UEFA Avrupa Ligi', id: 3, name: 'UEL', logo: 'https://media.api-sports.io/football/leagues/3.png' },
];

function logoToneByLeague(_leagueId: number, active: boolean) {
  if (active) return styles.activeLogo;
  return styles.inactiveLogo;
}

if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

function compactTeamName(input: string): string {
  return input.length > 16 ? `${input.slice(0, 16)}...` : input;
}

function formatFixtureMiddle(match: SportsDashboardPayload['fixtures'][number]) {
  const isScheduled = match.status === 'scheduled';
  return {
    top: isScheduled ? 'VS' : match.score,
    sub: isScheduled ? `${match.dateLabel} ${match.timeLabel}` : match.minute,
  };
}

function parseTrPriceString(t: string): number | null {
  const s = t.trim();
  if (!s || s === '—' || s === '–') return null;
  let x = s.replace(/\s/g, '');
  if (x.includes(',') && x.includes('.')) {
    x = x.lastIndexOf(',') > x.lastIndexOf('.') ? x.replace(/\./g, '').replace(',', '.') : x.replace(/,/g, '');
  } else if (x.includes(',')) x = x.replace(',', '.');
  const n = Number.parseFloat(x);
  return Number.isFinite(n) ? n : null;
}

function isPriceMissing(price: string): boolean {
  const n = parseTrPriceString(price);
  if (n == null) return true;
  return Math.abs(n) < 1e-12;
}

function snapshotHasRenderablePrices(p: FinancePayload | null): boolean {
  if (!p?.assets?.length) return false;
  return p.assets.some((a) => !isPriceMissing(a.price));
}

function pathFromTrend(values: number[], width: number, height: number): string {
  if (!values.length) return '';
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const span = hi - lo || 1;
  return values
    .map((v, i) => {
      const x = values.length === 1 ? 0 : (i / (values.length - 1)) * width;
      const y = height - ((v - lo) / span) * height;
      return `${i === 0 ? 'M' : 'L'}${x} ${y}`;
    })
    .join(' ');
}

const ThinSparkline = memo(function ThinSparkline({ asset, compact }: { asset: MarketAsset; compact?: boolean }) {
  const points = asset.trend.map((p) => p.v);
  const width = compact ? 58 : 88;
  const height = compact ? 14 : 22;
  if (!points.length) return <View style={{ width, height }} />;
  return (
    <Svg width={width} height={height}>
      <Path d={pathFromTrend(points, width, height)} stroke="rgba(214,220,230,0.55)" strokeWidth={0.45} fill="none" />
    </Svg>
  );
});

const CandlestickChart = memo(function CandlestickChart({ bars }: { bars: OhlcBar[] }) {
  const fullW = Dimensions.get('window').width - 32;
  const width = Math.max(280, fullW);
  const height = 176;
  const data = bars.length >= 6 ? bars.slice(-32) : syntheticBars();
  const innerW = width - CHART_PAD * 2;
  const innerH = height - CHART_PAD * 2 - 18;
  let min = Infinity;
  let max = -Infinity;
  for (const b of data) {
    min = Math.min(min, b.l);
    max = Math.max(max, b.h);
  }
  if (!Number.isFinite(min) || !Number.isFinite(max) || min === max) {
    min -= 1;
    max += 1;
  }
  const span = max - min;
  const n = data.length;
  const slot = innerW / Math.max(n, 1);
  const bodyW = Math.max(2, Math.min(6, slot * 0.55));

  const yPrice = (p: number) => CHART_PAD + innerH - ((p - min) / span) * innerH;

  return (
    <View style={styles.candleWrap}>
      <Text style={styles.chartCaption}>MUM GRAFİĞİ · SPY / BIST</Text>
      <Svg width={width} height={height}>
        {[0, 0.25, 0.5, 0.75, 1].map((t) => {
          const y = CHART_PAD + t * innerH;
          return <Line key={t} x1={CHART_PAD} y1={y} x2={width - CHART_PAD} y2={y} stroke="rgba(255,255,255,0.06)" strokeWidth={0.5} />;
        })}
        {data.map((b, idx) => {
          const cx = CHART_PAD + idx * slot + slot / 2;
          const xBody = cx - bodyW / 2;
          const up = b.c >= b.o;
          const yHigh = yPrice(b.h);
          const yLow = yPrice(b.l);
          const top = yPrice(Math.max(b.o, b.c));
          const bottom = yPrice(Math.min(b.o, b.c));
          const bodyH = Math.max(1.5, Math.abs(bottom - top));
          const yTop = Math.min(top, bottom);
          const fill = up ? 'rgba(236,240,247,0.92)' : 'rgba(188,196,208,0.55)';
          return (
            <G key={`k-${idx}`}>
              <Line x1={cx} y1={yHigh} x2={cx} y2={yLow} stroke={fill} strokeWidth={0.9} />
              <Rect x={xBody} y={yTop} width={bodyW} height={bodyH} fill={fill} rx={0.5} />
            </G>
          );
        })}
      </Svg>
      <View style={styles.chartAxisRow}>
        <Text style={styles.chartAxis}>{fmtAxis(max)}</Text>
        <Text style={styles.chartAxis}>{fmtAxis(min)}</Text>
      </View>
    </View>
  );
});

function fmtAxis(n: number): string {
  return new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 2 }).format(n);
}

function syntheticBars(): OhlcBar[] {
  const seed = [100, 101.2, 99.4, 102.8, 101.5, 103.9, 102.2, 104.6, 103.1, 105.4, 104, 106.2, 105.1, 107, 106.3, 108.1, 107.4, 109, 108.2, 110.5];
  const out: OhlcBar[] = [];
  for (let i = 0; i < seed.length - 1; i++) {
    const o = seed[i];
    const c = seed[i + 1];
    out.push({ o, c, h: Math.max(o, c) + 0.9, l: Math.min(o, c) - 0.9 });
  }
  return out;
}

function ShimmerBlock({ style }: { style: object }) {
  const o = useRef(new Animated.Value(0.35)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(o, { toValue: 0.72, duration: 900, useNativeDriver: true, easing: Easing.inOut(Easing.quad) }),
        Animated.timing(o, { toValue: 0.32, duration: 900, useNativeDriver: true, easing: Easing.inOut(Easing.quad) }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [o]);
  return <Animated.View style={[style, { opacity: o }]} />;
}

function FinanceTerminalSkeleton() {
  return (
    <View style={styles.financeOuter}>
      <View style={styles.cardShell}>
        <ShimmerBlock style={styles.skelHero} />
        <View style={styles.mainSplit}>
          <View style={styles.colLeft}>
            <ShimmerBlock style={styles.skelTitle} />
            {[0, 1, 2, 3].map((i) => (
              <ShimmerBlock key={i} style={styles.skelRow} />
            ))}
          </View>
          <View style={styles.vDivider} />
          <View style={styles.colRight}>
            <ShimmerBlock style={styles.skelTitle} />
            {[0, 1, 2, 3, 4].map((i) => (
              <ShimmerBlock key={i} style={styles.skelRow} />
            ))}
          </View>
        </View>
        <ShimmerBlock style={styles.skelDigitalTitle} />
        <View style={styles.digitalRowSkel}>
          <ShimmerBlock style={styles.skelDigi} />
          <ShimmerBlock style={styles.skelDigi} />
        </View>
      </View>
    </View>
  );
}

function LeagueNavigation({
  selectedLeague,
  onSelect,
  logoFailed,
  setLogoFailed,
}: {
  selectedLeague: FootballLeagueKey;
  onSelect: (league: FootballLeagueKey) => void;
  logoFailed: Record<string, boolean>;
  setLogoFailed: React.Dispatch<React.SetStateAction<Record<string, boolean>>>;
}) {
  return (
    <View style={styles.leagueSelectorContainer}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.logoRail}>
        {ELITE_LEAGUES.map((league) => {
          const active = league.key === selectedLeague;
          return (
            <TouchableOpacity
              key={league.id}
              onPress={() => onSelect(league.key)}
              style={styles.leagueItem}
              activeOpacity={0.7}
            >
              {logoFailed[league.key] ? (
                <Text style={styles.logoFallback}>{league.name.slice(0, 2).toUpperCase()}</Text>
              ) : (
                <Image
                  source={{ uri: league.logo }}
                  style={[styles.logo, logoToneByLeague(league.id, active)]}
                  resizeMode="contain"
                  onError={() => setLogoFailed((prev) => ({ ...prev, [league.key]: true }))}
                />
              )}
              <Text style={[styles.leagueText, active ? styles.activeText : styles.inactiveText]} numberOfLines={1}>
                {league.name}
              </Text>
              {active ? <View style={styles.activeBar} /> : null}
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </View>
  );
}

const SportsSplit = memo(function SportsSplit({ sports, compact }: { sports: SportsDashboardPayload; compact: boolean }) {
  const standings = compact ? sports.standings.slice(0, 5) : sports.standings.slice(0, 20);
  const fixtures = compact ? sports.fixtures.slice(0, 3) : sports.fixtures;
  const teamLogos = new Map<string, string | null>(sports.standings.map((row) => [row.team, row.logo]));
  return (
    <View style={styles.mainSplit}>
      <View style={styles.colLeft}>
        <Text style={styles.blockTitle}>PUAN DURUMU</Text>
        {standings.map((row) => (
          <View key={`${row.id}-${row.rank}`} style={[styles.tableRow, compact && styles.tableRowCompact]}>
            <Text style={[styles.rank, compact && styles.rankCompact]}>{row.rank}.</Text>
            <View style={styles.teamCell}>
              {row.logo ? <Image source={{ uri: row.logo }} style={styles.teamLogo} resizeMode="contain" /> : <View style={styles.teamLogoPh} />}
              <Text style={[styles.teamText, compact && styles.teamTextCompact]} numberOfLines={1}>
                {compactTeamName(row.team)}
              </Text>
            </View>
            <Text style={[styles.points, compact && styles.pointsCompact]}>- {row.pts}P</Text>
          </View>
        ))}
      </View>
      <View style={styles.vDivider} />
      <View style={styles.colRight}>
        <Text style={styles.blockTitle}>FİKSTÜR</Text>
        {fixtures.length === 0 && compact ? (
          <>
            <ShimmerBlock style={styles.skelRow} />
            <ShimmerBlock style={styles.skelRow} />
            <ShimmerBlock style={styles.skelRow} />
          </>
        ) : (
          fixtures.map((match) => {
            const middle = formatFixtureMiddle(match);
            const homeLogo = teamLogos.get(match.home);
            const awayLogo = teamLogos.get(match.away);
            return (
              <View key={match.id} style={[styles.fixtureRow, compact && styles.fixtureRowCompact]}>
                {compact ? (
                  <>
                    <View style={styles.compactFixtureTeam}>
                      <Text style={[styles.sideText, styles.sideTextCompact]} numberOfLines={1}>
                        {compactTeamName(match.home)}
                      </Text>
                      {homeLogo ? <Image source={{ uri: homeLogo }} style={styles.fixtureLogo} resizeMode="contain" /> : <View style={styles.fixtureLogoPh} />}
                    </View>
                    <Text style={styles.compactVs}>{middle.top}</Text>
                    <View style={styles.compactFixtureTeam}>
                      {awayLogo ? <Image source={{ uri: awayLogo }} style={styles.fixtureLogo} resizeMode="contain" /> : <View style={styles.fixtureLogoPh} />}
                      <Text style={[styles.sideText, styles.sideTextCompact]} numberOfLines={1}>
                        {compactTeamName(match.away)}
                      </Text>
                    </View>
                  </>
                ) : (
                  <>
                    <View style={styles.sideTeam}>
                      {homeLogo ? <Image source={{ uri: homeLogo }} style={styles.fixtureLogo} resizeMode="contain" /> : <View style={styles.fixtureLogoPh} />}
                      <Text style={styles.sideText} numberOfLines={1}>
                        {compactTeamName(match.home)}
                      </Text>
                    </View>
                    <View style={styles.fixtureMiddle}>
                      <Text style={styles.middleTop}>{middle.top}</Text>
                      <Text style={styles.middleSub}>{middle.sub}</Text>
                    </View>
                    <View style={styles.sideTeam}>
                      {awayLogo ? <Image source={{ uri: awayLogo }} style={styles.fixtureLogo} resizeMode="contain" /> : <View style={styles.fixtureLogoPh} />}
                      <Text style={styles.sideText} numberOfLines={1}>
                        {compactTeamName(match.away)}
                      </Text>
                    </View>
                  </>
                )}
              </View>
            );
          })
        )}
        {compact ? (
          <View style={styles.viewAllWrap}>
            <View style={styles.viewAllBtn}>
              <Text style={styles.viewAllText}>TÜMÜNÜ GÖR</Text>
            </View>
          </View>
        ) : null}
      </View>
    </View>
  );
});

function byGroup(assets: MarketAsset[], g: MarketAsset['group']) {
  return assets.filter((a) => a.group === g);
}

const MarketRow = memo(function MarketRow({ asset, compact }: { asset: MarketAsset; compact?: boolean }) {
  const missing = isPriceMissing(asset.price);
  const down = String(asset.change).trim().startsWith('-');
  const chMissing = !asset.change || asset.change === '—' || asset.change === '–';
  return (
    <View style={[styles.marketItem, compact && styles.marketItemCompact]}>
      <View style={styles.marketHead}>
        <Text style={[styles.marketLabel, compact && styles.marketLabelCompact]}>{asset.label}</Text>
        {chMissing ? (
          <ShimmerBlock style={[styles.skelChg, compact && styles.skelChgCompact]} />
        ) : (
          <Text style={[styles.marketChange, compact && styles.marketChangeCompact, { color: down ? MUTED : SILVER_LINE }]}>
            {asset.change}
          </Text>
        )}
      </View>
      {missing ? (
        <View style={styles.marketBody}>
          <ShimmerBlock style={[styles.skelPrice, compact && styles.skelPriceCompact]} />
          <ShimmerBlock style={[styles.skelSpark, compact && styles.skelSparkCompact]} />
        </View>
      ) : (
        <View style={styles.marketBody}>
          <Text style={[styles.marketPrice, compact && styles.marketPriceCompact]}>{asset.price}</Text>
          <ThinSparkline asset={asset} compact={compact} />
        </View>
      )}
    </View>
  );
});

export default function CategoryInsightModule({
  selectedCategory,
  refreshNonce = 0,
  marketSnapshot = null,
  marketLoading = false,
}: Props) {
  const insets = useSafeAreaInsets();
  const [sports, setSports] = useState<SportsDashboardPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [detailType, setDetailType] = useState<DetailType>(null);
  const [league, setLeague] = useState<FootballLeagueKey>('Süper Lig');
  const [logoFailed, setLogoFailed] = useState<Record<string, boolean>>({});
  const showSports = selectedCategory === 'spor';
  const showFinance = selectedCategory === 'ekonomi';

  useEffect(() => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
  }, [selectedCategory]);

  useEffect(() => {
    if (!showSports) return;
    let active = true;
    setLoading(true);
    fetchSportsDashboard(league)
      .then((data) => {
        if (active) setSports(data);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [showSports, league, refreshNonce]);

  useEffect(() => {
    if (!showSports) return undefined;
    const timer = setInterval(() => {
      fetchSportsDashboard(league).then((next) => setSports(next));
    }, 70_000);
    return () => clearInterval(timer);
  }, [showSports, league]);

  const selectLeague = useCallback((next: FootballLeagueKey) => {
    if (next !== league) {
      setLoading(true);
      setSports((prev) => (prev ? { ...prev, fixtures: prev.fixtures, standings: prev.standings } : prev));
    }
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setLeague(next);
  }, [league]);

  if (!showSports && !showFinance) return null;
  const hasSportsData = Boolean(
    (sports?.standings?.length ?? 0) > 0 || (sports?.fixtures?.length ?? 0) > 0,
  );
  const finance = marketSnapshot;
  const financeSkeleton =
    showFinance && (!finance || (marketLoading && !snapshotHasRenderablePrices(finance)));

  return (
    <>
      {showFinance ? (
        <View style={styles.financeOuter}>
          {financeSkeleton ? (
            <FinanceTerminalSkeleton />
          ) : finance ? (
            <GHPressable style={[styles.cardShell, styles.financeCardCompact]} onPress={() => setDetailType('finance')}>
              <View style={[styles.cardBody, styles.financeBodyCompact]}>
                <View style={styles.financeHeader}>
                  <Text style={[styles.heroTitle, styles.heroTitleCompact]}>Piyasaya genel bakış</Text>
                  {finance.stale ? <Text style={styles.refreshBadge}>↻</Text> : null}
                </View>
                <View style={[styles.mainSplit, styles.mainSplitCompact]}>
                  <View style={styles.colLeft}>
                    <Text style={[styles.sectionTitle, styles.sectionTitleCompact]}>Yerel</Text>
                    {byGroup(finance.assets, 'yerel')
                      .slice(0, 4)
                      .map((a) => (
                        <MarketRow key={a.id} asset={a} compact />
                      ))}
                  </View>
                  <View style={styles.vDivider} />
                  <View style={styles.colRight}>
                    <Text style={[styles.sectionTitle, styles.sectionTitleCompact]}>Global</Text>
                    {byGroup(finance.assets, 'global')
                      .slice(0, 4)
                      .map((a) => (
                        <MarketRow key={a.id} asset={a} compact />
                      ))}
                  </View>
                </View>
                <View style={[styles.digitalBlock, styles.digitalBlockCompact]}>
                  <Text style={[styles.sectionTitle, styles.sectionTitleCompact]}>Dijital Varlıklar</Text>
                  <View style={styles.digitalRow}>
                    {byGroup(finance.assets, 'dijital').map((a) => (
                      <View key={a.id} style={styles.digitalCell}>
                        <MarketRow asset={a} compact />
                      </View>
                    ))}
                  </View>
                </View>
              </View>
            </GHPressable>
          ) : null}
        </View>
      ) : null}

      {showSports ? (
        <View style={styles.sportsWrap}>
          <View style={[styles.cardShell, styles.sportsShell]}>
            <LeagueNavigation
              selectedLeague={league}
              onSelect={selectLeague}
              logoFailed={logoFailed}
              setLogoFailed={setLogoFailed}
            />
            <GHPressable style={styles.sportsTapArea} onPress={() => setDetailType('sports')}>
              {loading ? (
                <View style={styles.cardShellInnerSkel}>
                  <View style={styles.skeletonBody}>
                    <View style={styles.colLeft}>
                      <ShimmerBlock style={styles.skelTitle} />
                      {[0, 1, 2, 3].map((i) => (
                        <ShimmerBlock key={i} style={styles.skelRow} />
                      ))}
                    </View>
                    <View style={styles.vDivider} />
                    <View style={styles.colRight}>
                      <ShimmerBlock style={styles.skelTitle} />
                      {[0, 1, 2].map((i) => (
                        <ShimmerBlock key={i} style={styles.skelRow} />
                      ))}
                    </View>
                  </View>
                </View>
              ) : sports && !hasSportsData ? (
                <View style={styles.cardShellInnerSkel}>
                  <View style={styles.skeletonBody}>
                    <View style={styles.colLeft}>
                      <ShimmerBlock style={styles.skelTitle} />
                      {[0, 1, 2, 3].map((i) => (
                        <ShimmerBlock key={i} style={styles.skelRow} />
                      ))}
                    </View>
                    <View style={styles.vDivider} />
                    <View style={styles.colRight}>
                      <ShimmerBlock style={styles.skelTitle} />
                      {[0, 1, 2].map((i) => (
                        <ShimmerBlock key={i} style={styles.skelRow} />
                      ))}
                    </View>
                  </View>
                </View>
              ) : sports ? (
                <View style={styles.cardBody}>
                  <Text style={styles.heroTitle}>{sports.round ?? sports.league}</Text>
                  <SportsSplit sports={sports} compact />
                </View>
              ) : null}
            </GHPressable>
          </View>
        </View>
      ) : null}

      <Modal visible={detailType !== null} transparent={false} animationType="slide" presentationStyle="fullScreen" onRequestClose={() => setDetailType(null)}>
        <View style={styles.modalRoot}>
          <View style={styles.modalBackdrop} />
          <SafeAreaView
            pointerEvents="box-none"
            style={[styles.modalSafe, { paddingTop: Math.max(insets.top, 8), zIndex: 1 }]}
            edges={['top', 'left', 'right', 'bottom']}
          >
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {detailType === 'sports' ? 'Spor ve fikstür' : 'Finansal Terminal'}
              </Text>
              <GHPressable hitSlop={16} onPress={() => setDetailType(null)} style={styles.closeBtn}>
                <Text style={styles.closeTxt}>Kapat</Text>
              </GHPressable>
            </View>
            {detailType === 'sports' && sports ? (
              <>
                <View style={styles.modalLeagueWrap}>
                  <LeagueNavigation selectedLeague={league} onSelect={selectLeague} logoFailed={logoFailed} setLogoFailed={setLogoFailed} />
                </View>
                <Text style={[styles.heroTitle, styles.modalRoundTitle]}>{sports.round ?? sports.league}</Text>
                <ScrollView
                  style={styles.modalBodyScroll}
                  contentContainerStyle={styles.modalScroll}
                  showsVerticalScrollIndicator={false}
                  keyboardShouldPersistTaps="handled"
                >
                  <SportsSplit sports={sports} compact={false} />
                </ScrollView>
              </>
            ) : detailType === 'finance' && marketSnapshot ? (
              <ScrollView
                style={styles.modalBodyScroll}
                contentContainerStyle={styles.modalScroll}
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
              >
                <CandlestickChart bars={marketSnapshot.chartBars} />
                <Text style={styles.modalTableTitle}>Pozisyonlar</Text>
                {['yerel', 'global', 'dijital'].map((g) => (
                  <View key={g} style={styles.modalGroup}>
                    <Text style={styles.modalGroupHead}>
                      {g === 'yerel' ? 'Türkiye' : g === 'global' ? 'Dünya' : 'Dijital Varlıklar'}
                    </Text>
                    {byGroup(marketSnapshot.assets, g as MarketAsset['group']).map((a) => (
                      <View key={a.id} style={styles.modalTableRow}>
                        <Text style={styles.modalCellSym}>{a.label}</Text>
                        <Text style={styles.modalCellPrice}>{a.price}</Text>
                        <Text style={[styles.modalCellChg, String(a.change).startsWith('-') ? styles.cellDown : styles.cellUp]}>{a.change}</Text>
                        <View style={styles.modalSpark}>
                          <ThinSparkline asset={a} />
                        </View>
                      </View>
                    ))}
                  </View>
                ))}
              </ScrollView>
            ) : detailType === 'finance' ? (
              <View style={styles.modalEmpty}>
                <Text style={styles.modalEmptyTxt}>Piyasa verisi yükleniyor…</Text>
              </View>
            ) : null}
          </SafeAreaView>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  financeOuter: { marginHorizontal: 20, marginTop: 4, marginBottom: 6, gap: 6 },
  financeCardCompact: { paddingVertical: 8, paddingHorizontal: 8 },
  financeBodyCompact: { gap: 6 },
  heroTitleCompact: { fontSize: 15, letterSpacing: -0.32 },
  mainSplitCompact: { minHeight: 0 },
  sectionTitleCompact: { fontSize: 10, marginBottom: 2, letterSpacing: -0.4 },
  digitalBlockCompact: { marginTop: 2, paddingTop: 6 },
  marketItemCompact: { paddingVertical: 3, borderBottomColor: 'rgba(255,255,255,0.07)' },
  marketLabelCompact: { fontSize: 10, letterSpacing: -0.5 },
  marketChangeCompact: { fontSize: 9 },
  marketPriceCompact: { fontSize: 12, letterSpacing: -0.35 },
  skelChgCompact: { width: 36, height: 9 },
  skelPriceCompact: { maxWidth: 72, height: 13 },
  skelSparkCompact: { width: 58, height: 14 },
  sportsWrap: { marginHorizontal: 20, marginTop: 8, marginBottom: 8 },
  sportsTapArea: { marginTop: 2 },
  leagueSelectorContainer: {
    backgroundColor: '#000000',
    paddingTop: 10,
    paddingBottom: 8,
  },
  cardShell: {
    padding: 10,
    borderRadius: Radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.14)',
    backgroundColor: '#0A0B0E',
    ...Shape.card,
  },
  sportsShell: {
    borderRadius: 0,
    borderWidth: 0,
    backgroundColor: '#000000',
    paddingHorizontal: 0,
    paddingTop: 0,
    paddingBottom: 10,
  },
  cardShellInnerSkel: { minHeight: 120 },
  cardBody: { gap: 8 },
  financeHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  refreshBadge: { fontFamily: Fonts.bodyMedium, fontSize: 12, letterSpacing: 0, color: 'rgba(214,220,230,0.82)' },
  heroTitle: { fontFamily: Fonts.bodyBold, fontSize: 17, letterSpacing: -0.2, color: Colors.white },
  sectionTitle: { fontFamily: Fonts.serifMedium, fontSize: 12, letterSpacing: -0.25, color: '#C9D0DC', marginBottom: 4 },
  logoRail: {
    paddingHorizontal: 14,
    alignItems: 'center',
  },
  leagueItem: {
    alignItems: 'center',
    marginHorizontal: 10,
    minWidth: 60,
    backgroundColor: 'transparent',
  },
  logo: {
    width: 33,
    height: 33,
    marginBottom: 6,
    backgroundColor: 'transparent',
  },
  activeLogo: {
    opacity: 0.96,
    tintColor: '#C8CDD6',
    transform: [{ scale: 1.03 }],
  },
  inactiveLogo: { opacity: 0.92, tintColor: '#7D828B' },
  logoFallback: {
    width: 33,
    height: 33,
    marginBottom: 6,
    textAlign: 'center',
    textAlignVertical: 'center',
    fontFamily: Fonts.editorial,
    fontSize: 10,
    letterSpacing: -0.25,
    color: '#7D828B',
  },
  leagueText: {
    fontSize: 9.5,
    fontFamily: Fonts.editorial,
    letterSpacing: -0.42,
    textAlign: 'center',
    lineHeight: 11,
  },
  activeText: { color: '#D6DCE6' },
  inactiveText: { color: '#666D78' },
  activeBar: {
    marginTop: 5,
    width: 18,
    height: 1.2,
    backgroundColor: '#AEB4BF',
    borderRadius: 2,
  },
  glow: {
    position: 'absolute',
    top: -6,
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: 'rgba(255,255,255,0.05)',
  },
  mainSplit: { flexDirection: 'row', minHeight: 120 },
  colLeft: { flex: 1, paddingRight: 8 },
  colRight: { flex: 1, paddingLeft: 8 },
  vDivider: { width: 1, alignSelf: 'stretch', backgroundColor: SILVER, marginHorizontal: 2 },
  blockTitle: { fontFamily: Fonts.bodyBold, fontSize: 14, letterSpacing: 0.2, color: '#D7DEE9', marginBottom: 10 },
  tableRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 7, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: 'rgba(255,255,255,0.16)' },
  tableRowCompact: { paddingVertical: 7, borderBottomColor: 'rgba(255,255,255,0.18)' },
  rank: { width: 20, textAlign: 'center', fontFamily: Fonts.bodyMedium, fontSize: 11, letterSpacing: -0.15, color: '#F4F6FA', fontVariant: ['tabular-nums'] },
  rankCompact: { width: 24, fontFamily: Fonts.bodyBold, fontSize: 13, letterSpacing: -0.1, textAlign: 'left' },
  teamCell: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 4 },
  teamLogo: { width: 17, height: 17 },
  teamLogoPh: { width: 17, height: 17, borderRadius: 9, backgroundColor: 'rgba(255,255,255,0.12)' },
  teamText: { flex: 1, fontFamily: Fonts.bodyMedium, fontSize: 12, letterSpacing: -0.08, color: '#F4F6FA' },
  teamTextCompact: { fontFamily: Fonts.bodyMedium, fontSize: 14, letterSpacing: -0.1 },
  points: { width: 32, textAlign: 'right', fontFamily: Fonts.bodyMedium, fontSize: 12, letterSpacing: -0.08, color: '#F4F6FA', fontVariant: ['tabular-nums'] },
  pointsCompact: { width: 74, fontFamily: Fonts.bodyBold, fontSize: 15, letterSpacing: -0.1, color: '#F4F6FA' },
  fixtureRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: 'rgba(255,255,255,0.16)' },
  fixtureRowCompact: { paddingVertical: 10, borderBottomColor: 'rgba(255,255,255,0.18)' },
  sideTeam: { flex: 1, alignItems: 'center', gap: 2 },
  compactFixtureTeam: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minWidth: 0 },
  fixtureLogo: { width: 16, height: 16 },
  fixtureLogoPh: { width: 16, height: 16, borderRadius: 8, backgroundColor: 'rgba(255,255,255,0.12)' },
  sideText: { fontFamily: Fonts.bodyMedium, fontSize: 12, letterSpacing: -0.08, color: Colors.white, lineHeight: 16 },
  sideTextCompact: { fontFamily: Fonts.bodyMedium, fontSize: 13, letterSpacing: -0.1 },
  compactVs: { width: 56, textAlign: 'center', fontFamily: Fonts.bodyBold, fontSize: 14, letterSpacing: -0.1, color: '#E8ECF2' },
  fixtureMiddle: { width: 72, alignItems: 'center', justifyContent: 'center' },
  middleTop: { fontFamily: Fonts.serifMedium, fontSize: 13, letterSpacing: -0.2, color: '#DFE5EE' },
  middleSub: { fontFamily: Fonts.body, fontSize: 10, letterSpacing: 0, color: '#AAB3C0', textAlign: 'center', marginTop: 2 },
  viewAllWrap: { alignItems: 'flex-end', marginTop: 10 },
  viewAllBtn: {
    backgroundColor: 'rgba(235,238,242,0.95)',
    borderRadius: 8,
    paddingHorizontal: 16,
    paddingVertical: 7,
  },
  viewAllText: { fontFamily: Fonts.serifMedium, fontSize: 12, letterSpacing: -0.15, color: '#101113' },
  marketItem: { paddingVertical: 5, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: 'rgba(255,255,255,0.1)' },
  marketHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 2 },
  marketLabel: { fontFamily: Fonts.bodyMedium, fontSize: 11, letterSpacing: -0.2, color: '#EEF2F8' },
  marketChange: { fontFamily: Fonts.serifMedium, fontSize: 10, letterSpacing: -0.4, fontVariant: ['tabular-nums'], color: 'rgba(230,235,245,0.92)' },
  marketBody: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
  marketPrice: { fontFamily: Fonts.serifMedium, fontSize: 14, letterSpacing: -0.5, color: '#FFFFFF', fontVariant: ['tabular-nums'] },
  digitalBlock: { marginTop: 4, paddingTop: 8, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: 'rgba(255,255,255,0.1)' },
  digitalRow: { flexDirection: 'row', gap: 8 },
  digitalCell: { flex: 1, minWidth: 0 },
  digitalRowSkel: { flexDirection: 'row', gap: 8, marginTop: 6 },
  skelDigitalTitle: { height: 10, width: '42%', borderRadius: 4, backgroundColor: 'rgba(214,220,230,0.16)', marginTop: 8 },
  skelDigi: { flex: 1, height: 52, borderRadius: 4, backgroundColor: 'rgba(214,220,230,0.1)' },
  skelChg: { width: 44, height: 10, borderRadius: 4, backgroundColor: 'rgba(214,220,230,0.14)' },
  skelPrice: { flex: 1, maxWidth: 96, height: 16, borderRadius: 4, backgroundColor: 'rgba(214,220,230,0.14)' },
  skelSpark: { width: 88, height: 22, borderRadius: 4, backgroundColor: 'rgba(214,220,230,0.1)' },
  skelHero: { height: 16, width: '62%', borderRadius: 4, backgroundColor: 'rgba(214,220,230,0.16)', marginBottom: 8 },
  skelTitle: { height: 10, width: '48%', borderRadius: 4, backgroundColor: 'rgba(214,220,230,0.18)', marginBottom: 8 },
  skelRow: { height: 36, borderRadius: 4, backgroundColor: 'rgba(214,220,230,0.1)', marginBottom: 6 },
  skeletonBody: { flexDirection: 'row' },
  modalRoot: { flex: 1, backgroundColor: '#000000' },
  modalBackdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: '#000000' },
  modalSafe: { flex: 1, paddingHorizontal: 16, backgroundColor: '#000000' },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, zIndex: 2 },
  modalBodyScroll: { flex: 1 },
  modalTitle: { fontFamily: Fonts.serifMedium, fontSize: 23, letterSpacing: -0.35, color: Colors.white },
  closeBtn: { paddingHorizontal: 10, paddingVertical: 6 },
  closeTxt: { fontFamily: Fonts.bodyMedium, fontSize: 13, letterSpacing: 0.2, color: '#F1F4FA' },
  modalLeagueWrap: { marginBottom: 10, marginTop: 6 },
  modalRoundTitle: { marginBottom: 14, marginTop: 6, fontSize: 20, letterSpacing: -0.25 },
  modalScroll: { paddingBottom: 42, gap: 14 },
  modalEmpty: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 },
  modalEmptyTxt: { fontFamily: Fonts.body, fontSize: 14, color: 'rgba(200,208,218,0.85)', textAlign: 'center' },
  candleWrap: {
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.16)',
    backgroundColor: '#0C0E12',
    borderRadius: Radius.md,
    paddingVertical: 8,
    paddingHorizontal: 4,
    marginBottom: 4,
    ...Shape.card,
  },
  chartCaption: { fontFamily: Fonts.body, fontSize: 10, letterSpacing: -0.1, color: 'rgba(200,208,218,0.75)', marginBottom: 4, paddingHorizontal: 8 },
  chartAxisRow: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 10, marginTop: 2 },
  chartAxis: { fontFamily: Fonts.mono, fontSize: 9, letterSpacing: -0.6, color: 'rgba(180,188,198,0.75)' },
  modalTableTitle: { fontFamily: Fonts.serifMedium, fontSize: 16, letterSpacing: -0.35, color: Colors.white, marginTop: 4 },
  modalGroup: { marginTop: 8, gap: 4 },
  modalGroupHead: { fontFamily: Fonts.serifMedium, fontSize: 12, letterSpacing: -0.25, color: '#D2D9E3', marginBottom: 4 },
  modalTableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(255,255,255,0.1)',
    paddingVertical: 10,
    gap: 6,
  },
  modalCellSym: { flex: 1.1, fontFamily: Fonts.bodyMedium, fontSize: 12, letterSpacing: -0.2, color: '#EEF2F8' },
  modalCellPrice: { fontFamily: Fonts.serifMedium, fontSize: 12, letterSpacing: -0.5, color: '#FFFFFF', minWidth: 72, textAlign: 'right', fontVariant: ['tabular-nums'] },
  modalCellChg: { fontFamily: Fonts.serifMedium, fontSize: 11, letterSpacing: -0.4, minWidth: 56, textAlign: 'right', fontVariant: ['tabular-nums'] },
  cellUp: { color: 'rgba(236,240,247,0.92)' },
  cellDown: { color: 'rgba(132,138,148,0.9)' },
  modalSpark: { width: 92, alignItems: 'flex-end' },
});
