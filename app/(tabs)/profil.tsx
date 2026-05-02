import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Image,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { router } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { useAuthStore } from '../../stores/authStore';
import { q } from '../../api/client';
import { Colors, Fonts, Letter, Shape, Spacing } from '../../constants/design';
import { IS_TESTING, TEST_USER_ID } from '../../constants/testMode';

type ArenaCommentRow = {
  id: string;
  body: string;
  created_at: string;
  discussions?: { id: string; title: string | null } | null;
};

type NewsCommentRow = {
  id: string;
  body: string;
  created_at: string;
  news_id: string;
  news?: { id: string; title: string | null; image_url: string | null } | null;
};

type SavedNewsRow = {
  id: string;
  created_at: string;
  news_id: string;
  news?: {
    id: string;
    title: string;
    image_url: string | null;
    category: string;
    published_at: string;
  } | null;
};

function firstRelation<T>(value: T | T[] | null | undefined): T | null {
  if (!value) return null;
  return Array.isArray(value) ? (value[0] ?? null) : value;
}

function timeAgo(dateStr: string): string {
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'Az once';
  if (mins < 60) return `${mins} dk`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs} sa`;
  return `${Math.floor(hrs / 24)} gun`;
}

function firstLetter(name: string | null | undefined): string {
  const s = (name ?? '').trim();
  return s ? s[0].toUpperCase() : 'U';
}

export default function ProfilScreen() {
  const { user, signOut, updateUser } = useAuthStore();
  const [savedExpanded, setSavedExpanded] = useState(false);
  const [loading, setLoading] = useState(false);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [arenaComments, setArenaComments] = useState<ArenaCommentRow[]>([]);
  const [newsComments, setNewsComments] = useState<NewsCommentRow[]>([]);
  const [savedNews, setSavedNews] = useState<SavedNewsRow[]>([]);

  const effectiveUserId = user?.id ?? (IS_TESTING ? TEST_USER_ID : null);

  const displayUser = useMemo(
    () =>
      user ?? {
        username: 'test_kullanici',
        city: 'Istanbul',
        avatar_url: null,
      },
    [user],
  );

  const loadProfileData = useCallback(async () => {
    if (!effectiveUserId) return;
    setLoading(true);

    const arenaPromise = q
      .from('comments')
      .select('id, body, created_at, discussion_id, discussions:discussions!comments_discussion_id_fkey(id, title)')
      .eq('user_id', effectiveUserId)
      .order('created_at', { ascending: false })
      .limit(40);

    const newsCommentPromise = q
      .from('news_comments')
      .select('id, body, created_at, news_id, news:news!news_comments_news_id_fkey(id, title, image_url)')
      .eq('user_id', effectiveUserId)
      .order('created_at', { ascending: false })
      .limit(40);

    const savedPromise = q
      .from('saved_news')
      .select('id, created_at, news_id, news:news!saved_news_news_id_fkey(id, title, image_url, category, published_at)')
      .eq('user_id', effectiveUserId)
      .order('created_at', { ascending: false })
      .limit(60);

    const [arenaRes, newsCommentRes, savedRes] = await Promise.allSettled([
      arenaPromise,
      newsCommentPromise,
      savedPromise,
    ]);

    if (arenaRes.status === 'fulfilled') {
      setArenaComments(((arenaRes.value.data as ArenaCommentRow[] | null) ?? []).filter((r) => !!r.body?.trim()));
    } else {
      setArenaComments([]);
    }

    if (newsCommentRes.status === 'fulfilled' && !newsCommentRes.value.error) {
      const rows = (((newsCommentRes.value.data as unknown) as NewsCommentRow[] | null) ?? []).map((row) => ({
        ...row,
        news: firstRelation(row.news),
      }));
      setNewsComments(rows.filter((r) => !!r.body?.trim()));
    } else {
      setNewsComments([]);
    }

    if (savedRes.status === 'fulfilled' && !savedRes.value.error) {
      const rows = (((savedRes.value.data as unknown) as SavedNewsRow[] | null) ?? []).map((row) => ({
        ...row,
        news: firstRelation(row.news),
      }));
      setSavedNews(rows.filter((r) => !!r.news?.id));
    } else {
      setSavedNews([]);
    }

    setLoading(false);
  }, [effectiveUserId]);

  useEffect(() => {
    loadProfileData();
  }, [loadProfileData]);

  const handleSignOut = () => {
    Alert.alert('Çıkış Yap', 'Hesabınızdan çıkmak istediğinize emin misiniz?', [
      { text: 'İptal', style: 'cancel' },
      { text: 'Çıkış Yap', style: 'destructive', onPress: () => signOut() },
    ]);
  };

  const handlePickAvatar = useCallback(async () => {
    if (avatarBusy) return;
    try {
      setAvatarBusy(true);
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        Alert.alert('İzin Gerekli', 'Profil fotoğrafı seçmek için galeri izni vermelisiniz.');
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.8,
      });
      if (result.canceled || !result.assets?.[0]?.uri) return;
      await updateUser({ avatar_url: result.assets[0].uri });
    } catch {
      Alert.alert('Hata', 'Profil fotoğrafı güncellenemedi. Lütfen tekrar deneyin.');
    } finally {
      setAvatarBusy(false);
    }
  }, [avatarBusy, updateUser]);

  const mergedComments = useMemo(
    () =>
      [
        ...arenaComments.map((row) => ({
          id: `arena-${row.id}`,
          source: 'Arena',
          body: row.body,
          createdAt: row.created_at,
          context: row.discussions?.title ?? 'Arena',
        })),
        ...newsComments.map((row) => ({
          id: `news-${row.id}`,
          source: 'Haber',
          body: row.body,
          createdAt: row.created_at,
          context: row.news?.title ?? 'Haber',
        })),
      ].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
    [arenaComments, newsComments],
  );

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.headerRow}>
          <Text style={styles.headerTitle}>Profil</Text>
          <Pressable onPress={handleSignOut} style={styles.signOutBtn}>
            <Text style={styles.signOutText}>Cikis</Text>
          </Pressable>
        </View>

        <View style={[styles.profileHero, Shape.card]}>
          <Pressable style={styles.avatarWrap} onPress={handlePickAvatar}>
            {displayUser.avatar_url ? (
              <Image source={{ uri: displayUser.avatar_url }} style={styles.avatar} />
            ) : (
              <View style={styles.avatar}><Text style={styles.avatarLetter}>{firstLetter(displayUser.username)}</Text></View>
            )}
            <View style={styles.avatarEditBadge}>
              <Text style={styles.avatarEditBadgeText}>{avatarBusy ? '...' : 'Düzenle'}</Text>
            </View>
          </Pressable>
          <View style={styles.heroTextCol}>
            <Text style={styles.username}>{displayUser.username ?? 'Kullanıcı'}</Text>
            <Text style={styles.subline}>Yorumlarınız ve kaydettikleriniz</Text>
          </View>
        </View>

        {loading ? (
          <View style={styles.emptyWrap}>
            <Text style={styles.emptyText}>Yukleniyor...</Text>
          </View>
        ) : (
          <View style={styles.listWrap}>
            <Pressable
              onPress={() => setSavedExpanded((p) => !p)}
              style={[styles.savedHeaderBtn, Shape.control]}
            >
              <Text style={styles.savedHeaderText}>Kaydedilen haberler</Text>
              <Text style={styles.savedHeaderCount}>{savedNews.length}</Text>
            </Pressable>

            {savedExpanded ? (
              savedNews.length ? (
                savedNews.map((row) => (
                  <Pressable key={row.id} style={[styles.savedRow, Shape.control]} onPress={() => row.news?.id && router.push(`/news/${row.news.id}`)}>
                    {row.news?.image_url ? <Image source={{ uri: row.news.image_url }} style={styles.savedThumb} /> : <View style={styles.savedThumbPh} />}
                    <View style={styles.savedTextCol}>
                      <Text style={styles.rowTitle} numberOfLines={2}>{row.news?.title ?? 'Haber'}</Text>
                      <Text style={styles.rowMeta}>{timeAgo(row.created_at)}</Text>
                    </View>
                  </Pressable>
                ))
              ) : (
                <Text style={styles.emptyText}>Kaydedilen haber bulunamadı.</Text>
              )
            ) : null}
            {mergedComments.length ? (
              mergedComments.map((entry) => (
                <View key={entry.id} style={[styles.entryCard, Shape.control]}>
                  <View style={styles.entryHead}>
                    {displayUser.avatar_url ? (
                      <Image source={{ uri: displayUser.avatar_url }} style={styles.entryAvatar} />
                    ) : (
                      <View style={styles.entryAvatarFallback}>
                        <Text style={styles.entryAvatarText}>{firstLetter(displayUser.username)}</Text>
                      </View>
                    )}
                    <View style={styles.entryHeadText}>
                      <Text style={styles.entryUser}>{displayUser.username ?? 'Kullanıcı'}</Text>
                      <Text style={styles.entryMeta}>{timeAgo(entry.createdAt)} · {entry.source}</Text>
                    </View>
                  </View>
                  <Text style={styles.entryBody}>{entry.body}</Text>
                  <Text style={styles.entryContext} numberOfLines={1}>{entry.context}</Text>
                </View>
              ))
            ) : (
              <Text style={styles.emptyText}>Henüz yorum bulunamadı.</Text>
            )}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.bg },
  content: { paddingHorizontal: Spacing.lg, paddingTop: Spacing.lg, paddingBottom: 120 },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: Spacing.md },
  headerTitle: { fontFamily: Fonts.serifMedium, fontSize: 28, color: Colors.white, letterSpacing: Letter.serif },
  signOutBtn: {
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: Colors.border,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: Colors.glass,
  },
  signOutText: { fontFamily: Fonts.bodyMedium, fontSize: 12, color: Colors.dim },
  profileHero: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: Colors.border,
    backgroundColor: Colors.surface1,
    marginBottom: Spacing.lg,
  },
  avatarWrap: { position: 'relative' },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.glass2,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: Colors.border,
  },
  avatarEditBadge: {
    position: 'absolute',
    right: -6,
    bottom: -6,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: Colors.border,
    backgroundColor: Colors.surface2,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  avatarEditBadgeText: { fontFamily: Fonts.bodyMedium, fontSize: 9, color: Colors.white },
  avatarLetter: { fontFamily: Fonts.bodyBold, fontSize: 20, color: Colors.white },
  heroTextCol: { flex: 1 },
  username: { fontFamily: Fonts.serifMedium, fontSize: 20, color: Colors.white, letterSpacing: Letter.serif },
  subline: { fontFamily: Fonts.body, fontSize: 12, color: Colors.muted },
  listWrap: { gap: 12 },
  savedHeaderBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: Colors.border,
    paddingHorizontal: 12,
    paddingVertical: 12,
    borderRadius: 14,
    backgroundColor: Colors.surface1,
  },
  savedHeaderText: { fontFamily: Fonts.bodyMedium, fontSize: 14, color: Colors.white },
  savedHeaderCount: { fontFamily: Fonts.mono, fontSize: 11, color: Colors.dim },
  entryCard: {
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: Colors.border,
    backgroundColor: Colors.surface1,
    padding: 12,
    gap: 8,
  },
  entryHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  entryAvatar: { width: 34, height: 34, borderRadius: 17, backgroundColor: Colors.glass2 },
  entryAvatarFallback: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.glass2,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: Colors.border,
  },
  entryAvatarText: { fontFamily: Fonts.bodyBold, fontSize: 14, color: Colors.white },
  entryHeadText: { flex: 1, gap: 1 },
  entryUser: { fontFamily: Fonts.bodyMedium, fontSize: 13, color: Colors.white },
  entryMeta: { fontFamily: Fonts.body, fontSize: 11, color: Colors.muted },
  entryBody: { fontFamily: Fonts.body, fontSize: 14, color: Colors.dim, lineHeight: 21 },
  entryContext: { fontFamily: Fonts.serifMedium, fontSize: 13, color: Colors.white, letterSpacing: Letter.serif },
  rowTitle: { fontFamily: Fonts.serifMedium, fontSize: 15, color: Colors.white, letterSpacing: Letter.serif },
  rowMeta: { fontFamily: Fonts.mono, fontSize: 10, color: Colors.muted },
  savedRow: {
    flexDirection: 'row',
    gap: 10,
    alignItems: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: Colors.border,
    backgroundColor: Colors.surface1,
    padding: 10,
  },
  savedThumb: { width: 72, height: 72, borderRadius: 12, backgroundColor: Colors.glass },
  savedThumbPh: { width: 72, height: 72, borderRadius: 12, backgroundColor: Colors.glass },
  savedTextCol: { flex: 1, gap: 8 },
  emptyWrap: { paddingVertical: 24, alignItems: 'center' },
  emptyText: { fontFamily: Fonts.body, fontSize: 13, color: Colors.muted, textAlign: 'center' },
});
