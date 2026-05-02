import {
  useMemo,
  useState,
  useCallback,
  useEffect,
  useRef,
  type Dispatch,
  type SetStateAction,
} from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  FlatList,
  Modal,
  Pressable,
  Platform,
} from 'react-native';
import { BlurView } from 'expo-blur';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuthStore } from '../../stores/authStore';
import {
  fetchCommentsByDiscussionIds,
  fetchDiscussions,
  submitCommentDraft,
  voteDuel,
  NabizPointsGateError,
  COMMENT_MIN_POINTS,
  type DiscussionComment,
  type DiscussionItem,
} from '../../api/discussions';
import { fetchAgendaDuels, type DuelTopic } from '../../api/agendaDuels';
import ArenaCubeDeck, {
  stripArenaDisplayTitle,
  type ArenaCubeDeckHandle,
  type ArenaSlide,
} from '../../components/arena/ArenaCubeDeck';
import { submitContentReport } from '../../api/reports';
import { Fonts, Letter, TextShadows } from '../../constants/design';
import { requireMemberOrWelcome } from '../../lib/gateAuth';
import NabizLoader from '../../components/NabizLoader';
import LuxeModal from '../../components/LuxeModal';

const FG = '#FFFFFF';
const BG = '#000000';

const ARENA_CUBE_DEMO_TOPIC: DuelTopic = {
  title: 'Yapay Zeka Sanatı Öldürür mü?',
  thesis_left: 'Yaratıcılığı genişletir',
  thesis_right: 'Özgünlüğü zayıflatır',
  teaser: 'Arena küp testi.',
};

const STATIC_ELITE: DuelTopic[] = [
  {
    title: 'Genetik düzenleme özgür bir hak mıdır?',
    thesis_left: 'Birey ve bilim özgürlüğü',
    thesis_right: 'Toplumsal risk ve etik sınır',
    teaser: 'CRISPR sonrası dünya: kim karar verir?',
  },
  {
    title: 'Dijital şehirde anonimlik korunmalı mı?',
    thesis_left: 'Mahremiyet temel hak',
    thesis_right: 'Güvenlik şeffaflığı ister',
    teaser: 'Kameralar ve veri: ikilem.',
  },
  {
    title: 'Yapay zeka sanatı “gerçek” sanat sayılır mı?',
    thesis_left: 'Üretim ve fikir geçerli',
    thesis_right: 'İnsan dokunuşu olmazsa olmaz',
    teaser: 'Galeri ve müzayede tartışması.',
  },
  {
    title: 'Temel gelir (UBI) zorunlu mu olmalı?',
    thesis_left: 'Refah ve adalet',
    thesis_right: 'Çalışma teşviki ve vergi',
    teaser: 'Otomasyon çağında ekonomi politikası.',
  },
  {
    title: 'Kurumsal şeffaflık her şeyi açıklamalı mı?',
    thesis_left: 'Halkın bilgi hakkı',
    thesis_right: 'Strateji ve istihbarat sınırı',
    teaser: 'Şirket ve devlet sırları.',
  },
];

function pct(left: number, right: number, side: 'left' | 'right') {
  const total = left + right;
  if (total === 0) return 50;
  return Math.round(((side === 'left' ? left : right) / total) * 100);
}

type ReportCtx = {
  targetType: 'discussion' | 'comment';
  targetId: string;
  discussionId: string;
  snapshot: string;
};

type Slide =
  | { kind: 'loading'; key: string }
  | { kind: 'discussion'; key: string; discussion: DiscussionItem }
  | { kind: 'elite'; key: string; topic: DuelTopic };

type BurstState = {
  leftPct: number;
  rightPct: number;
  leftLabel: string;
  rightLabel: string;
  votedSide: 'left' | 'right';
};

type CommentMutator = {
  isPending: boolean;
  mutate: (
    args: { discussionId: string; value: string },
    opts?: { onSuccess?: () => void },
  ) => void;
};

function CommentsSheetBody({
  sheetDiscussion,
  commentsByDiscussion,
  commentDraft,
  setCommentDraft,
  createComment,
  openReport,
}: {
  sheetDiscussion: DiscussionItem | null;
  commentsByDiscussion: Record<string, DiscussionComment[]>;
  commentDraft: Record<string, string>;
  setCommentDraft: Dispatch<SetStateAction<Record<string, string>>>;
  createComment: CommentMutator;
  openReport: (ctx: ReportCtx) => void;
}) {
  return (
    <>
      <View style={styles.sheetGrab} />
      <Text style={styles.sheetTitle}>Yorumlar</Text>
      <Text style={styles.sheetMetaMono}>
        {stripArenaDisplayTitle(sheetDiscussion?.title ?? '').slice(0, 72)}
      </Text>
      <FlatList
        data={sheetDiscussion ? commentsByDiscussion[sheetDiscussion.id] ?? [] : []}
        keyExtractor={(c) => c.id}
        style={styles.sheetList}
        contentContainerStyle={styles.sheetListContent}
        renderItem={({ item: c }) => {
          const snap = `[Yorum — ${c.user?.username ?? 'Üye'}]\n${c.body}`.slice(0, 8000);
          return (
            <View style={styles.opinionCard}>
              <Text style={styles.commentUserMono}>{(c.user?.username ?? 'ÜYE').toUpperCase()}</Text>
              <Text style={styles.commentBody}>{c.body}</Text>
              <TouchableOpacity
                onPress={() =>
                  sheetDiscussion &&
                  openReport({
                    targetType: 'comment',
                    targetId: c.id,
                    discussionId: sheetDiscussion.id,
                    snapshot: snap,
                  })
                }
              >
                <Text style={styles.linkMono}>İhbar</Text>
              </TouchableOpacity>
            </View>
          );
        }}
        ListEmptyComponent={<Text style={styles.emptyMono}>Henüz yorum yok.</Text>}
      />
      {sheetDiscussion ? (
        <>
          <TextInput
            value={commentDraft[sheetDiscussion.id] ?? ''}
            onChangeText={(v) => setCommentDraft((p) => ({ ...p, [sheetDiscussion.id]: v }))}
            placeholder="Yorumunu yaz"
            placeholderTextColor="rgba(255,255,255,0.45)"
            style={styles.sheetInput}
          />
          <TouchableOpacity
            style={styles.sheetSend}
            disabled={createComment.isPending || !(commentDraft[sheetDiscussion.id] ?? '').trim()}
            onPress={() => {
              if (!requireMemberOrWelcome()) return;
              const v = commentDraft[sheetDiscussion.id] ?? '';
              createComment.mutate(
                { discussionId: sheetDiscussion.id, value: v },
                {
                  onSuccess: () => {
                    setCommentDraft((p) => ({ ...p, [sheetDiscussion.id]: '' }));
                  },
                },
              );
            }}
          >
            <Text style={styles.sheetSendText}>TASLAĞA GÖNDER</Text>
          </TouchableOpacity>
          <Text style={styles.hintMonoSmall}>
            En az {COMMENT_MIN_POINTS} Nabız puanı gerekir.
          </Text>
        </>
      ) : null}
    </>
  );
}

export default function GundemScreen() {
  const { user } = useAuthStore();
  const queryClient = useQueryClient();
  const [deckH, setDeckH] = useState(0);
  const visibleIdxRef = useRef(0);
  const arenaDeckRef = useRef<ArenaCubeDeckHandle>(null);
  const [burst, setBurst] = useState<BurstState | null>(null);

  const [sheetDiscussion, setSheetDiscussion] = useState<DiscussionItem | null>(null);
  const [commentDraft, setCommentDraft] = useState<Record<string, string>>({});

  const [reportCtx, setReportCtx] = useState<ReportCtx | null>(null);
  const [reportNote, setReportNote] = useState('');
  const [reportBusy, setReportBusy] = useState(false);
  const [pointsGateOpen, setPointsGateOpen] = useState(false);
  const [gatePoints, setGatePoints] = useState(0);
  const [reportDoneOpen, setReportDoneOpen] = useState(false);
  const [reportDoneMsg, setReportDoneMsg] = useState('');
  const [guestReportOpen, setGuestReportOpen] = useState(false);

  const discussionsQuery = useQuery<DiscussionItem[]>({
    queryKey: ['arena', 'discussions'],
    queryFn: async () => {
      try {
        return await fetchDiscussions(40);
      } catch {
        return [];
      }
    },
    retry: false,
  });

  const eliteQuery = useQuery<DuelTopic[]>({
    queryKey: ['arena', 'elite-duels'],
    queryFn: async () => {
      try {
        const rows = await fetchAgendaDuels(
          'Elit Arena: çarpıcı, ikili tezli, kısa teaserlı 5 konu. Türkçe.',
        );
        if (rows.length >= 5) return rows.slice(0, 5);
        if (rows.length > 0) return rows;
      } catch {
        /* yedek */
      }
      return STATIC_ELITE;
    },
    enabled: !discussionsQuery.isLoading && (discussionsQuery.data?.length ?? 0) === 0,
    staleTime: 5 * 60 * 1000,
    retry: false,
  });

  const commentsQuery = useQuery<DiscussionComment[]>({
    queryKey: ['arena', 'comments', discussionsQuery.data?.map((d) => d.id).join('|') ?? 'none'],
    queryFn: async () => {
      try {
        return await fetchCommentsByDiscussionIds((discussionsQuery.data ?? []).map((d) => d.id));
      } catch {
        return [];
      }
    },
    enabled: (discussionsQuery.data?.length ?? 0) > 0,
    retry: false,
  });

  const commentsByDiscussion = useMemo(() => {
    const grouped: Record<string, DiscussionComment[]> = {};
    (commentsQuery.data ?? []).forEach((c) => {
      grouped[c.discussion_id] = grouped[c.discussion_id] ?? [];
      grouped[c.discussion_id].push(c);
    });
    return grouped;
  }, [commentsQuery.data]);

  const slides: Slide[] = useMemo(() => {
    if (discussionsQuery.isLoading) {
      return [{ kind: 'loading', key: '__loading__' }];
    }
    const d = discussionsQuery.data ?? [];
    if (d.length > 0) {
      return d.map((discussion) => ({
        kind: 'discussion' as const,
        key: discussion.id,
        discussion,
      }));
    }
    const elite = eliteQuery.data ?? STATIC_ELITE;
    return elite.slice(0, 5).map((topic, i) => ({
      kind: 'elite' as const,
      key: `elite-${i}-${topic.title.slice(0, 12)}`,
      topic,
    }));
  }, [discussionsQuery.isLoading, discussionsQuery.data, eliteQuery.data]);

  const arenaSlides: ArenaSlide[] = useMemo(() => {
    const base = slides.filter((s): s is ArenaSlide => s.kind !== 'loading');
    if (base.length === 0) return base;
    const demo: ArenaSlide = {
      kind: 'elite',
      key: '__arena_cube_demo__',
      topic: ARENA_CUBE_DEMO_TOPIC,
    };
    const next = [...base];
    next.splice(1, 0, demo);
    return next;
  }, [slides]);
  const arenaSlidesRef = useRef(arenaSlides);
  arenaSlidesRef.current = arenaSlides;

  const createComment = useMutation({
    mutationFn: async ({ discussionId, value }: { discussionId: string; value: string }) => {
      if (!user?.id) throw new Error('Yorum için giriş yapmalısın.');
      await submitCommentDraft({
        userId: user.id,
        discussionId,
        body: value.trim(),
      });
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['arena'] }),
    onError: (err: unknown) => {
      if (err instanceof NabizPointsGateError) {
        setGatePoints(err.currentPoints);
        setPointsGateOpen(true);
        return;
      }
      const e = err as { code?: string; currentPoints?: number };
      if (e?.code === 'POINTS_TOO_LOW') {
        setGatePoints(typeof e.currentPoints === 'number' ? e.currentPoints : 0);
        setPointsGateOpen(true);
      }
    },
  });

  const duelVoteMutation = useMutation({
    mutationFn: ({ discussionId, side }: { discussionId: string; side: 'left' | 'right' }) => {
      if (!user?.id) throw new Error('Oylama için giriş yapmalısın.');
      return voteDuel({ discussionId, userId: user.id, side });
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['arena'] }),
  });

  const openReport = (ctx: ReportCtx) => {
    if (!user?.id) {
      setGuestReportOpen(true);
      return;
    }
    setReportNote('');
    setReportCtx(ctx);
  };

  const sendReport = async () => {
    if (!user?.id || !reportCtx) return;
    setReportBusy(true);
    try {
      const res = await submitContentReport({
        reporterId: user.id,
        targetType: reportCtx.targetType,
        targetId: reportCtx.targetId,
        discussionId: reportCtx.discussionId,
        contentSnapshot: reportCtx.snapshot,
        userNote: reportNote,
      });
      setReportCtx(null);
      setReportDoneMsg(res.gemini_analysis || 'İhbarın kaydedildi.');
      setReportDoneOpen(true);
    } catch {
      setReportCtx(null);
      setReportDoneMsg('İhbar gönderilemedi. Bağlantını kontrol et.');
      setReportDoneOpen(true);
    } finally {
      setReportBusy(false);
    }
  };

  const onSwiped = useCallback(
    (voteSide: 'left' | 'right', slide: ArenaSlide) => {
      if (!requireMemberOrWelcome()) return;
      let burstData: BurstState;
      if (slide.kind === 'discussion') {
        const d = slide.discussion;
        if (user?.id) {
          duelVoteMutation.mutate({ discussionId: d.id, side: voteSide });
        }
        const L = d.duel_left_votes ?? 0;
        const R = d.duel_right_votes ?? 0;
        const addL = voteSide === 'left' ? 1 : 0;
        const addR = voteSide === 'right' ? 1 : 0;
        burstData = {
          leftPct: pct(L + addL, R + addR, 'left'),
          rightPct: pct(L + addL, R + addR, 'right'),
          leftLabel: d.duel_left_label.toUpperCase(),
          rightLabel: d.duel_right_label.toUpperCase(),
          votedSide: voteSide,
        };
      } else {
        burstData = {
          leftPct: voteSide === 'left' ? 58 : 42,
          rightPct: voteSide === 'left' ? 42 : 58,
          leftLabel: 'KATIL',
          rightLabel: 'KATILMA',
          votedSide: voteSide,
        };
      }
      setBurst(burstData);
      setTimeout(() => {
        setBurst(null);
        const len = arenaSlidesRef.current.length;
        if (len === 0) return;
        const next = (visibleIdxRef.current + 1) % len;
        arenaDeckRef.current?.scrollToIndex(next, true);
      }, 700);
    },
    [user?.id, duelVoteMutation],
  );

  const onLayoutDeck = useCallback((e: { nativeEvent: { layout: { height: number } } }) => {
    const h = e.nativeEvent.layout.height;
    if (h > 0) setDeckH(h);
  }, []);

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.root}>
        <View style={styles.deckWrap} onLayout={onLayoutDeck}>
          {slides[0]?.kind === 'loading' ? (
            <View style={[styles.deckFill, { minHeight: deckH || 240 }]}>
              <NabizLoader size={48} />
            </View>
          ) : arenaSlides.length === 0 ? (
            <View style={[styles.deckFill, { minHeight: deckH || 200 }]}>
              <Text style={styles.endMono}>Kart yok</Text>
            </View>
          ) : deckH <= 0 ? (
            <View style={[styles.deckFill, { minHeight: 240 }]}>
              <NabizLoader size={48} />
            </View>
          ) : burst ? (
            <View style={styles.burstStage}>
              <View style={styles.arenaSplitBackdrop} pointerEvents="none">
                <View style={[styles.arenaSplitHalf, { backgroundColor: '#0A0A0A' }]} />
                <View style={[styles.arenaSplitHalf, { backgroundColor: '#000000' }]} />
                <View style={styles.arenaSplitSpine} />
              </View>
              <BurstPanel key={`${burst.leftPct}-${burst.rightPct}`} burst={burst} />
            </View>
          ) : (
            <ArenaCubeDeck
              ref={arenaDeckRef}
              slides={arenaSlides}
              pageHeight={deckH}
              onSwiped={onSwiped}
              getCommentCount={(s) =>
                s.kind === 'discussion'
                  ? (commentsByDiscussion[s.discussion.id]?.length ?? 0)
                  : 0
              }
              onOpenComments={(s) => {
                if (s.kind === 'discussion') setSheetDiscussion(s.discussion);
              }}
              onVisibleIndexChange={(i) => {
                visibleIdxRef.current = i;
              }}
            />
          )}
        </View>
      </View>

      <Modal
        visible={!!sheetDiscussion}
        transparent
        animationType="slide"
        onRequestClose={() => setSheetDiscussion(null)}
      >
        <Pressable style={styles.sheetBackdrop} onPress={() => setSheetDiscussion(null)}>
          <Pressable style={styles.sheetFloating} onPress={(e) => e.stopPropagation?.()}>
            {Platform.OS === 'web' ? (
              <View style={styles.sheetGlassWeb}>
                <CommentsSheetBody
                  sheetDiscussion={sheetDiscussion}
                  commentsByDiscussion={commentsByDiscussion}
                  commentDraft={commentDraft}
                  setCommentDraft={setCommentDraft}
                  createComment={createComment}
                  openReport={openReport}
                />
              </View>
            ) : (
              <BlurView intensity={52} tint="dark" style={styles.sheetGlass}>
                <CommentsSheetBody
                  sheetDiscussion={sheetDiscussion}
                  commentsByDiscussion={commentsByDiscussion}
                  commentDraft={commentDraft}
                  setCommentDraft={setCommentDraft}
                  createComment={createComment}
                  openReport={openReport}
                />
              </BlurView>
            )}
          </Pressable>
        </Pressable>
      </Modal>

      <Modal visible={!!reportCtx} transparent animationType="fade">
        <Pressable style={styles.reportBackdrop} onPress={() => !reportBusy && setReportCtx(null)}>
          <Pressable style={styles.reportCard} onPress={(e) => e.stopPropagation?.()}>
            <Text style={styles.reportTitle}>İhbar</Text>
            <Text style={styles.reportSub}>
              İsteğe bağlı not. Gönderince içerik triage edilir.
            </Text>
            <TextInput
              value={reportNote}
              onChangeText={setReportNote}
              placeholder="Kısa not"
              placeholderTextColor="rgba(255,255,255,0.45)"
              style={styles.reportInput}
              multiline
              editable={!reportBusy}
            />
            <View style={styles.reportActions}>
              <TouchableOpacity
                style={styles.reportCancel}
                disabled={reportBusy}
                onPress={() => setReportCtx(null)}
              >
                <Text style={styles.reportCancelText}>Vazgeç</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.reportSend}
                disabled={reportBusy}
                onPress={() => void sendReport()}
              >
                {reportBusy ? <NabizLoader size={28} /> : <Text style={styles.reportSendText}>Gönder</Text>}
              </TouchableOpacity>
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      <LuxeModal
        visible={pointsGateOpen}
        title="Nabız puanı yetersiz"
        message={`Şu an ${gatePoints.toLocaleString('tr-TR')} Nabız Puanın var. Yorum yazmak için en az ${COMMENT_MIN_POINTS} puan gerekir.`}
        onPrimary={() => setPointsGateOpen(false)}
      />

      <LuxeModal
        visible={reportDoneOpen}
        title="İhbar"
        message={reportDoneMsg}
        onPrimary={() => setReportDoneOpen(false)}
      />

      <LuxeModal
        visible={guestReportOpen}
        title="Giriş gerekli"
        message="İhbar etmek için hesabına giriş yapmalısın."
        onPrimary={() => setGuestReportOpen(false)}
      />
    </SafeAreaView>
  );
}

function BurstPanel({ burst }: { burst: BurstState }) {
  const leftH = useSharedValue(0);
  const rightH = useSharedValue(0);
  const flashL = useSharedValue(0);
  const flashR = useSharedValue(0);
  const leftStyle = useAnimatedStyle(() => ({ height: `${leftH.value}%` as `${number}%` }));
  const rightStyle = useAnimatedStyle(() => ({ height: `${rightH.value}%` as `${number}%` }));
  const flashLStyle = useAnimatedStyle(() => ({ opacity: flashL.value }));
  const flashRStyle = useAnimatedStyle(() => ({ opacity: flashR.value }));
  useEffect(() => {
    leftH.value = 0;
    rightH.value = 0;
    leftH.value = withSpring(burst.leftPct, { damping: 20, stiffness: 120 });
    rightH.value = withSpring(burst.rightPct, { damping: 20, stiffness: 120 });
    flashL.value = burst.votedSide === 'left' ? 0.9 : 0;
    flashR.value = burst.votedSide === 'right' ? 0.9 : 0;
    flashL.value = withTiming(0, { duration: 420 });
    flashR.value = withTiming(0, { duration: 420 });
  }, [burst, leftH, rightH, flashL, flashR]);
  return (
    <View style={styles.burstWrap}>
      <View style={styles.burstColumns}>
        <View style={styles.burstColumn}>
          <Animated.View style={[styles.burstFlash, flashLStyle]} />
          <Animated.View style={[styles.burstFill, leftStyle]}>
            <Text style={styles.burstPctMono}>%{burst.leftPct}</Text>
          </Animated.View>
          <Text style={styles.burstLabel}>{burst.leftLabel}</Text>
        </View>
        <View style={styles.burstCenterHairline} />
        <View style={styles.burstColumn}>
          <Animated.View style={[styles.burstFlash, flashRStyle]} />
          <Animated.View style={[styles.burstFill, rightStyle]}>
            <Text style={styles.burstPctMono}>%{burst.rightPct}</Text>
          </Animated.View>
          <Text style={styles.burstLabel}>{burst.rightLabel}</Text>
        </View>
      </View>
    </View>
  );
}

const RN = 24;

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: BG },
  root: { flex: 1, backgroundColor: BG },
  deckWrap: { flex: 1, position: 'relative' },
  burstStage: { flex: 1, position: 'relative' },
  arenaSplitBackdrop: {
    ...StyleSheet.absoluteFillObject,
    flexDirection: 'row',
  },
  arenaSplitHalf: { width: '50%', flexGrow: 0, flexShrink: 0 },
  arenaSplitSpine: {
    position: 'absolute',
    left: '50%',
    marginLeft: -1,
    top: 0,
    bottom: 0,
    width: 2,
    backgroundColor: 'rgba(255,255,255,0.07)',
    zIndex: 2,
  },
  deckFill: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    minHeight: 200,
  },
  endMono: { fontFamily: Fonts.mono, fontSize: 11, color: FG, opacity: 0.45 },
  hintMonoSmall: {
    fontFamily: Fonts.mono,
    fontSize: 8,
    color: FG,
    opacity: 0.4,
    marginTop: 6,
    letterSpacing: 1,
  },
  sheetBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'flex-end',
  },
  sheetFloating: {
    width: '100%',
    maxHeight: '58%',
    borderTopLeftRadius: RN,
    borderTopRightRadius: RN,
    overflow: 'hidden',
    borderWidth: 1,
    borderBottomWidth: 0,
    borderColor: FG,
  },
  sheetGlass: {
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 24,
  },
  sheetGlassWeb: {
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 24,
    backgroundColor: 'rgba(8,8,8,0.94)',
  },
  sheetGrab: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: FG,
    opacity: 0.35,
    marginBottom: 12,
  },
  sheetTitle: {
    fontFamily: Fonts.editorial,
    fontSize: 22,
    color: FG,
    letterSpacing: Letter.display,
    ...TextShadows.headlineDepth,
    marginBottom: 6,
  },
  sheetMetaMono: {
    fontFamily: Fonts.mono,
    fontSize: 10,
    color: FG,
    opacity: 0.5,
    marginBottom: 12,
  },
  sheetList: { flexGrow: 1, flexShrink: 1, minHeight: 160, marginBottom: 12 },
  sheetListContent: { paddingBottom: 8, flexGrow: 1 },
  opinionCard: {
    backgroundColor: '#0A0A0A',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    paddingVertical: 14,
    paddingHorizontal: 16,
    marginBottom: 12,
    gap: 8,
  },
  commentUserMono: {
    fontFamily: Fonts.mono,
    fontSize: 9,
    color: FG,
    opacity: 0.55,
    letterSpacing: 1.5,
  },
  commentBody: { fontFamily: Fonts.body, fontSize: 13, color: FG, lineHeight: 20 },
  emptyMono: { fontFamily: Fonts.mono, fontSize: 10, color: FG, opacity: 0.45, paddingVertical: 16 },
  sheetInput: {
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: FG,
    borderRadius: RN,
    padding: 12,
    color: FG,
    fontFamily: Fonts.body,
    fontSize: 14,
    marginBottom: 10,
  },
  sheetSend: {
    backgroundColor: FG,
    borderRadius: RN,
    paddingVertical: 14,
    alignItems: 'center',
  },
  sheetSendText: {
    fontFamily: Fonts.mono,
    fontSize: 10,
    color: BG,
    letterSpacing: 2,
  },
  linkMono: {
    fontFamily: Fonts.mono,
    fontSize: 9,
    color: FG,
    opacity: 0.5,
    textDecorationLine: 'underline',
    letterSpacing: 1,
  },
  reportBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.75)',
    justifyContent: 'center',
    padding: 24,
  },
  reportCard: {
    backgroundColor: BG,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: FG,
    borderRadius: RN,
    padding: 20,
    gap: 12,
  },
  reportTitle: {
    fontFamily: Fonts.editorial,
    fontSize: 20,
    color: FG,
    letterSpacing: Letter.display,
    ...TextShadows.headlineDepth,
  },
  reportSub: { fontFamily: Fonts.body, fontSize: 13, color: FG, opacity: 0.55, lineHeight: 20 },
  reportInput: {
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: FG,
    borderRadius: RN,
    color: FG,
    fontFamily: Fonts.body,
    fontSize: 14,
    padding: 12,
    minHeight: 72,
    textAlignVertical: 'top',
  },
  reportActions: { flexDirection: 'row', gap: 10, marginTop: 8 },
  reportCancel: {
    flex: 1,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: FG,
    borderRadius: RN,
    paddingVertical: 12,
    alignItems: 'center',
  },
  reportCancelText: { fontFamily: Fonts.mono, fontSize: 10, color: FG, opacity: 0.55 },
  reportSend: {
    flex: 1,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: FG,
    backgroundColor: FG,
    borderRadius: RN,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reportSendText: { fontFamily: Fonts.bodyBold, fontSize: 14, color: BG },
  burstWrap: {
    flex: 1,
    paddingHorizontal: 0,
    paddingBottom: 90,
    justifyContent: 'flex-end',
  },
  burstColumns: { flexDirection: 'row', flex: 1, alignItems: 'stretch' },
  burstCenterHairline: {
    width: 2,
    alignSelf: 'stretch',
    marginBottom: 0,
    backgroundColor: 'rgba(255,255,255,0.1)',
    flexGrow: 0,
    flexShrink: 0,
  },
  burstColumn: { flex: 1, minWidth: 0, justifyContent: 'flex-end', overflow: 'hidden' },
  burstFlash: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: FG,
  },
  burstFill: {
    width: '100%',
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(255,255,255,0.42)',
    alignItems: 'center',
    justifyContent: 'flex-start',
    paddingTop: 20,
  },
  burstLabel: {
    position: 'absolute',
    bottom: 28,
    left: 10,
    right: 10,
    fontFamily: Fonts.mono,
    fontSize: 10,
    color: FG,
    letterSpacing: 1.2,
    textAlign: 'center',
    opacity: 0.85,
  },
  burstPctMono: {
    fontFamily: Fonts.mono,
    fontSize: 34,
    color: FG,
    letterSpacing: 1.4,
    ...TextShadows.headlineDepth,
  },
});
