import { useEffect, useMemo, useState } from 'react';
import {
  View, Text, StyleSheet, SafeAreaView, ScrollView,
  Image, TouchableOpacity, TextInput,
} from 'react-native';
import Svg, { Ellipse, Circle } from 'react-native-svg';
import { useLocalSearchParams, router } from 'expo-router';
import { supabase, q, News, getVotesForNews } from '../../lib/supabase';
import { useAuthStore } from '../../stores/authStore';
import { useNewsStore } from '../../stores/newsStore';
import SidePicker from '../../components/SidePicker';
import {
  Colors,
  Fonts,
  CategoryColors,
  CategoryLabels,
  Radius,
  Spacing,
  Letter,
  Shape,
} from '../../constants/design';
import NabizLoader from '../../components/NabizLoader';

type NewsComment = {
  id: string;
  comment_text: string;
  created_at: string;
  user_id: string | null;
  users?: { avatar_url?: string | null } | null;
};

function timeAgo(dateStr: string): string {
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 60) return `${mins} dk önce`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs} sa önce`;
  return `${Math.floor(hrs / 24)} gün önce`;
}

export default function NewsDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useAuthStore();
  const { updateReaderCount, updateVote } = useNewsStore();
  const [news, setNews] = useState<News | null>(null);
  const [loading, setLoading] = useState(true);
  const [voteA, setVoteA] = useState(0);
  const [voteB, setVoteB] = useState(0);
  const [userVote, setUserVote] = useState<'a' | 'b' | null>(null);
  const [comments, setComments] = useState<NewsComment[]>([]);
  const [commentText, setCommentText] = useState('');
  const [commentBusy, setCommentBusy] = useState(false);
  const sourceLabel = useMemo(() => {
    const content = news?.content ?? '';
    const m = content.match(/Kaynak:\s*([^\n]+)/i);
    return (m?.[1] ?? '').trim();
  }, [news?.content]);

  useEffect(() => {
    loadNews();
    return () => {
      if (id) {
        (supabase as any).rpc('decrement_reader_count', { news_id: id });
        updateReaderCount(id, -1);
      }
    };
  }, [id]);

  const loadNews = async () => {
    if (!id) return;

    const { data } = await q.from('news').select('*').eq('id', id).single();
    if (data) {
      setNews(data as News);
      (supabase as any).rpc('increment_reader_count', { news_id: id });
      updateReaderCount(id, 1);
    }

    const votes = await getVotesForNews(id);
    setVoteA(votes.a);
    setVoteB(votes.b);
    await loadComments(id);

    if (user) {
      const { data: myVote } = await q
        .from('votes')
        .select('option')
        .eq('news_id', id)
        .eq('user_id', user.id)
        .single();
      if (myVote) setUserVote((myVote as { option: 'a' | 'b' }).option);
    }

    setLoading(false);
  };

  const loadComments = async (newsId: string) => {
    const { data, error } = await q
      .from('news_comments')
      .select('id, user_id, comment_text, created_at, users:users!news_comments_user_id_fkey(avatar_url)')
      .eq('news_id', newsId)
      .order('created_at', { ascending: false })
      .limit(100);
    if (!error) setComments((data as NewsComment[]) ?? []);
  };

  const handleVote = async (option: 'a' | 'b') => {
    if (!user || !id || userVote) return;
    setUserVote(option);
    if (option === 'a') setVoteA((p) => p + 1);
    else setVoteB((p) => p + 1);
    updateVote(id, option, user.id);

    try {
      await q.from('votes').insert({ news_id: id, user_id: user.id, option });
    } catch {
      // rollback
    }
  };

  const submitComment = async () => {
    if (!id) return;
    const text = commentText.trim();
    if (!user?.id || text.length < 2) return;
    setCommentBusy(true);
    const { error } = await q.from('news_comments').insert({
      news_id: id,
      user_id: user.id,
      comment_text: text,
      body: text,
    });
    setCommentBusy(false);
    if (!error) {
      setCommentText('');
      await loadComments(id);
    }
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.center}><NabizLoader size={48} /></View>
      </SafeAreaView>
    );
  }

  if (!news) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.center}><Text style={styles.errorText}>Haber bulunamadı</Text></View>
      </SafeAreaView>
    );
  }

  const catColor = CategoryColors[news.category] ?? Colors.blue;

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.topBar}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <Text style={styles.backText}>←</Text>
        </TouchableOpacity>
        <View style={[styles.catBadge, { backgroundColor: `${catColor}20`, borderColor: catColor }]}>
          <Text style={[styles.catText, { color: catColor }]}>
            {CategoryLabels[news.category] ?? news.category}
          </Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {news.image_url && (
          <Image source={{ uri: news.image_url }} style={styles.heroImage} resizeMode="cover" />
        )}

        <View style={styles.articleBody}>
          <Text style={styles.title}>{news.title}</Text>

          <View style={styles.meta}>
            <Text style={styles.time}>{timeAgo(news.published_at)}</Text>
            <View style={styles.readerWrap}>
              <EyeIcon />
              <Text style={styles.readers}>{news.reader_count.toLocaleString('tr-TR')} okuyucu</Text>
            </View>
          </View>

          {(news.app_summary ?? news.summary) && (
            <View style={styles.summaryBox}>
              <Text style={styles.summaryKicker}>3 Madde Özet</Text>
              <Text style={styles.summaryLabel}>Yapay Zeka Özeti</Text>
              <Text style={styles.summary} numberOfLines={3}>
                {news.app_summary ?? news.summary}
              </Text>
            </View>
          )}
          {sourceLabel ? <Text style={styles.source}>Kaynak: {sourceLabel}</Text> : null}

          <Text style={styles.body}>{news.content}</Text>

          {news.show_polling !== false ? (
            <View style={styles.voteSection}>
              <Text style={styles.voteTitle}>TARAF SEÇ</Text>
              <SidePicker
                optionA="Doğru karar"
                optionB="Yanlış karar"
                selectedOption={userVote}
                aCount={voteA}
                bCount={voteB}
                onSelect={handleVote}
              />
            </View>
          ) : null}

          <View style={styles.commentsWrap}>
            <Text style={styles.commentsTitle}>Yorumlar</Text>
            <TextInput
              value={commentText}
              onChangeText={setCommentText}
              placeholder="Yorumunuzu yazın"
              placeholderTextColor={Colors.muted}
              multiline
              style={[styles.input, styles.textarea]}
            />
            <TouchableOpacity onPress={submitComment} disabled={commentBusy} style={styles.commentButton}>
              <Text style={styles.commentButtonText}>{commentBusy ? 'Gönderiliyor...' : 'Yorum Gönder'}</Text>
            </TouchableOpacity>
            {comments.map((c) => (
              <View key={c.id} style={styles.commentCard}>
                <View style={styles.commentRow}>
                  {c.users?.avatar_url ? (
                    <Image source={{ uri: c.users.avatar_url }} style={styles.avatar} />
                  ) : (
                    <View style={styles.avatarFallback} />
                  )}
                  <Text style={styles.commentBody}>{c.comment_text}</Text>
                </View>
              </View>
            ))}
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.bg },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  errorText: { fontFamily: Fonts.ebGaramond, fontSize: 17, color: Colors.muted, lineHeight: 26 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  backBtn: { padding: Spacing.xs },
  backText: { fontFamily: Fonts.ebGaramondBold, fontSize: 24, color: Colors.text },
  catBadge: {
    paddingHorizontal: Spacing.md,
    paddingVertical: 4,
    ...Shape.pill,
    borderWidth: StyleSheet.hairlineWidth,
  },
  catText: { fontFamily: Fonts.ebGaramondSemibold, fontSize: 12, letterSpacing: 0.4 },
  heroImage: { width: '100%', height: 250 },
  content: { paddingBottom: 100 },
  articleBody: { padding: Spacing.xl, gap: Spacing.lg },
  title: {
    fontFamily: Fonts.ebGaramondBold,
    fontSize: 34,
    color: Colors.text,
    lineHeight: 46,
    letterSpacing: Letter.serif,
  },
  meta: { flexDirection: 'row', gap: Spacing.lg },
  time: { fontFamily: Fonts.body, fontSize: 13, color: Colors.muted, lineHeight: 20 },
  readers: { fontFamily: Fonts.body, fontSize: 13, color: Colors.muted, lineHeight: 20 },
  summaryBox: {
    backgroundColor: `${Colors.blue}10`,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: `${Colors.blue}30`,
    padding: Spacing.lg,
    gap: Spacing.xs,
  },
  summaryLabel: { fontFamily: Fonts.bodyBold, fontSize: 12, color: Colors.blue },
  summaryKicker: { fontFamily: Fonts.label, fontSize: 10, color: Colors.muted, letterSpacing: Letter.labelCaps, textTransform: 'uppercase' },
  summary: {
    fontFamily: Fonts.body,
    fontSize: 15,
    color: Colors.text,
    lineHeight: 23,
  },
  source: { fontFamily: Fonts.bodyMedium, fontSize: 12, color: Colors.muted, marginTop: -6 },
  body: {
    fontFamily: Fonts.body,
    fontSize: 16,
    color: Colors.text,
    lineHeight: 27,
  },
  voteSection: {
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    paddingTop: Spacing.xl,
    gap: Spacing.md,
  },
  voteTitle: { fontFamily: Fonts.bodyBold, fontSize: 16, color: Colors.text, lineHeight: 24 },
  commentsWrap: { gap: Spacing.sm, borderTopWidth: 1, borderTopColor: Colors.border, paddingTop: Spacing.xl },
  commentsTitle: { fontFamily: Fonts.bodyBold, fontSize: 16, color: Colors.text },
  input: {
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface2,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    fontFamily: Fonts.body,
    color: Colors.text,
  },
  textarea: { minHeight: 84, textAlignVertical: 'top' },
  commentButton: {
    borderWidth: 1,
    borderColor: Colors.borderLight,
    borderRadius: Radius.md,
    paddingVertical: Spacing.sm,
    alignItems: 'center',
  },
  commentButtonText: { fontFamily: Fonts.bodyBold, fontSize: 13, color: Colors.text },
  commentCard: {
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    padding: Spacing.md,
    backgroundColor: Colors.surface2,
    gap: 4,
  },
  commentBody: { fontFamily: Fonts.body, fontSize: 14, color: Colors.text, lineHeight: 20 },
  commentRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  avatar: { width: 28, height: 28, borderRadius: 14, backgroundColor: Colors.surface3 },
  avatarFallback: { width: 28, height: 28, borderRadius: 14, backgroundColor: Colors.surface3, borderWidth: 1, borderColor: Colors.border },
  readerWrap: { flexDirection: 'row', alignItems: 'center', gap: 6 },
});

function EyeIcon() {
  return (
    <Svg width={13} height={9} viewBox="0 0 24 16">
      <Ellipse cx={12} cy={8} rx={10} ry={6} stroke="rgba(255,255,255,0.45)" strokeWidth={1.5} fill="none" />
      <Circle cx={12} cy={8} r={2.4} fill="rgba(255,255,255,0.45)" />
    </Svg>
  );
}
