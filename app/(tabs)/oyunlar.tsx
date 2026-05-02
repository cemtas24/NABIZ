import { useCallback, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  ScrollView,
  TouchableOpacity,
  Modal,
  Pressable,
  FlatList,
  Alert,
} from 'react-native';
import { router, type Href } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { BlurView } from 'expo-blur';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuthStore } from '../../stores/authStore';
import { syncContacts } from '../../lib/contacts';
import { fetchUserFriends } from '../../api/user';
import { sendGameInvite } from '../../api/gameInvites';
import { Colors, Fonts, Radius, Spacing, Letter } from '../../constants/design';

type GameDef = {
  id: string;
  route: '/games/sea-battle' | '/games/sos' | '/games/eight-ball' | '/games/tanks' | '/games/paintball' | '/games/wordle-tr';
  title: string;
  tagline: string;
  challenge: string;
  icon: keyof typeof Ionicons.glyphMap;
};

const GAMES: GameDef[] = [
  {
    id: 'sea-battle',
    route: '/games/sea-battle',
    title: 'Sea Battle',
    tagline: 'Amiral Battı',
    challenge: 'Filoyu diz, gizli donanmayı vur; tek isabetle denizleri kap.',
    icon: 'boat-outline',
  },
  {
    id: 'sos',
    route: '/games/sos',
    title: 'SOS',
    tagline: 'Klasik kutu',
    challenge: 'Üç taş, beş çizgi; hızlı hamleyle tahtayı sen kap.',
    icon: 'apps-outline',
  },
  {
    id: 'eight-ball',
    route: '/games/eight-ball',
    title: '8 Ball',
    tagline: 'Bilardo',
    challenge: 'Masayı oku, açıyı kilitle; son top senin imzan olsun.',
    icon: 'disc-outline',
  },
  {
    id: 'tanks',
    route: '/games/tanks',
    title: 'Tanks',
    tagline: 'Topçu düellosu',
    challenge: 'Eğim ve barut; tek atışta zırhı del, sahanın hakimi ol.',
    icon: 'shield-half-outline',
  },
  {
    id: 'paintball',
    route: '/games/paintball',
    title: 'Paintball',
    tagline: 'Saha ritmi',
    challenge: 'Renge bürün, siperden çık; turuncu leke rakibine kalsın.',
    icon: 'color-filter-outline',
  },
  {
    id: 'wordle-tr',
    route: '/games/wordle-tr',
    title: 'Wordle TR',
    tagline: 'Kelime kılıcı',
    challenge: 'Beş harf, altı hak; diline güven, tahtayı sen fethet.',
    icon: 'grid-outline',
  },
];

type FriendRow = {
  id: string;
  userId: string;
  name: string;
  detail: string;
};

export default function OyunlarScreen() {
  const insets = useSafeAreaInsets();
  const { user } = useAuthStore();
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [sheetGame, setSheetGame] = useState<GameDef | null>(null);
  const [pickedFriend, setPickedFriend] = useState<FriendRow | null>(null);
  const [inviteCandidates, setInviteCandidates] = useState<FriendRow[]>([]);
  const [loadingCandidates, setLoadingCandidates] = useState(false);
  const [sendingInvite, setSendingInvite] = useState(false);
  const [duelBanner, setDuelBanner] = useState<{ title: string; friend: string } | null>(null);

  const toggleExpand = useCallback((id: string) => {
    setExpandedId((prev) => (prev === id ? null : id));
  }, []);

  const loadInviteCandidates = useCallback(async () => {
    if (!user?.id) return [];
    setLoadingCandidates(true);
    try {
      await syncContacts(user.id);
      const raw = (await fetchUserFriends(user.id)) as Array<{
        friend_id: string;
        users?: { username?: string | null; city?: string | null } | null;
      }>;
      const rows: FriendRow[] = (raw ?? []).map((row) => ({
        id: row.friend_id,
        userId: row.friend_id,
        name: row.users?.username?.trim() || 'Nabız kullanıcısı',
        detail: `Rehber · ${row.users?.city?.trim() || 'Şehir bilgisi yok'}`,
      }));
      setInviteCandidates(rows);
      return rows;
    } catch {
      setInviteCandidates([]);
      return [];
    } finally {
      setLoadingCandidates(false);
    }
  }, [user?.id]);

  const openInviteSheet = async (game: GameDef) => {
    if (!user?.id) {
      Alert.alert(
        'Giriş gerekli',
        'Arkadaşına davet göndermek için giriş yapmalısın.',
        [
          { text: 'Vazgeç', style: 'cancel' },
          { text: 'Giriş yap', onPress: () => router.push('/(auth)/welcome') },
        ],
      );
      return;
    }
    const rows = await loadInviteCandidates();
    if (rows.length === 0) {
      Alert.alert(
        'Arkadaş bulunamadı',
        'Rehberindeki Nabız kullanıcılarını bulamadık. Arkadaşının uygulamaya kayıtlı olduğundan emin ol.',
      );
      return;
    }
    setSheetGame(game);
    setPickedFriend(null);
    setSheetOpen(true);
  };

  const closeSheet = () => {
    setSheetOpen(false);
    setSheetGame(null);
    setPickedFriend(null);
  };

  const sendInvite = async () => {
    if (!sheetGame || !pickedFriend || !user?.id || sendingInvite) return;
    setSendingInvite(true);
    try {
      await sendGameInvite({
        gameId: sheetGame.id,
        fromUserId: user.id,
        toUserId: pickedFriend.userId,
      });
      setDuelBanner({ title: sheetGame.title, friend: pickedFriend.name });
      closeSheet();
      setExpandedId(null);
    } catch {
      Alert.alert('Davet gönderilemedi', 'Lütfen tekrar deneyin.');
    } finally {
      setSendingInvite(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <View>
          <Text style={styles.kicker}>MEYDAN</Text>
          <Text style={styles.logo}>OKUMA</Text>
        </View>
        {user && (
          <View style={styles.pointsBadge}>
            <Text style={styles.pointsText}>{user.total_points.toLocaleString('tr-TR')}</Text>
            <Text style={styles.pointsLabel}> pt</Text>
          </View>
        )}
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {duelBanner && (
          <View style={styles.imessageWrap}>
            <View style={styles.imessageBubble}>
              <Text style={styles.imessageTitle}>Düello Başlatıldı</Text>
              <Text style={styles.imessageBody}>
                {duelBanner.title} · {duelBanner.friend} ile davetin gönderildi. Hazırlan.
              </Text>
              <Text style={styles.imessageTime}>Şimdi</Text>
            </View>
          </View>
        )}

        <Text style={styles.sectionHint}>Kartına dokun, düelloyu başlat.</Text>

        {GAMES.map((game) => {
          const expanded = expandedId === game.id;
          return (
            <View key={game.id} style={styles.bundleCard}>
              <TouchableOpacity activeOpacity={0.92} onPress={() => toggleExpand(game.id)}>
                <View style={styles.cardRow}>
                  <View style={styles.iconOrb}>
                    <Ionicons name={game.icon} size={32} color={Colors.white} />
                  </View>
                  <View style={styles.cardText}>
                    <Text style={styles.cardTitle}>{game.title}</Text>
                    <Text style={styles.cardTag}>{game.tagline}</Text>
                    <Text style={styles.cardDesc}>{game.challenge}</Text>
                  </View>
                  <Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={20} color={Colors.muted} />
                </View>
              </TouchableOpacity>

              {expanded && (
                <View style={styles.expandBlock}>
                  <TouchableOpacity style={styles.duellBtn} activeOpacity={0.88} onPress={() => openInviteSheet(game)}>
                    <Text style={styles.duellBtnText}>Düello Başlat</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => router.push(game.route as Href)}
                    activeOpacity={0.8}
                    style={styles.previewLink}
                  >
                    <Text style={styles.previewLinkText}>Oyun alanını önizle</Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>
          );
        })}
      </ScrollView>

      <Modal visible={sheetOpen} transparent animationType="slide" onRequestClose={closeSheet}>
        <View style={styles.sheetRoot}>
          <Pressable style={StyleSheet.absoluteFill} onPress={closeSheet} />
          <BlurView intensity={36} tint="dark" style={[styles.sheetCard, { paddingBottom: insets.bottom + 16 }]}>
            <View style={styles.sheetGrab} />
            <Text style={styles.sheetTitle}>Rehberden davet</Text>
            <Text style={styles.sheetMeta}>
              {sheetGame ? `${sheetGame.title} için bir arkadaş seç.` : ''}
            </Text>
            <FlatList
              data={inviteCandidates}
              keyExtractor={(item) => item.id}
              style={styles.friendList}
              ListEmptyComponent={
                <View style={styles.emptySheet}>
                  <Text style={styles.emptySheetText}>
                    {loadingCandidates ? 'Rehber eşleştiriliyor…' : 'Davet edilecek arkadaş bulunamadı.'}
                  </Text>
                </View>
              }
              renderItem={({ item }) => {
                const on = pickedFriend?.id === item.id;
                return (
                  <TouchableOpacity
                    style={[styles.friendRow, on && styles.friendRowOn]}
                    onPress={() => setPickedFriend(item)}
                    activeOpacity={0.85}
                  >
                    <View style={styles.friendAvatar}>
                      <Text style={styles.friendInitial}>{item.name.charAt(0)}</Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.friendName}>{item.name}</Text>
                      <Text style={styles.friendDetail}>{item.detail}</Text>
                    </View>
                    {on ? <Ionicons name="checkmark-circle" size={22} color={Colors.white} /> : null}
                  </TouchableOpacity>
                );
              }}
            />
            <TouchableOpacity
              style={[styles.inviteBtn, (!pickedFriend || sendingInvite) && styles.inviteBtnOff]}
              disabled={!pickedFriend || sendingInvite}
              onPress={sendInvite}
              activeOpacity={0.9}
            >
              <Text style={styles.inviteBtnText}>{sendingInvite ? 'Gönderiliyor…' : 'Davet Gönder'}</Text>
            </TouchableOpacity>
          </BlurView>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const CARD_BG = '#0A0A0A';

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.bg },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.lg,
    paddingBottom: Spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.border,
  },
  kicker: {
    fontFamily: Fonts.mono,
    fontSize: 10,
    letterSpacing: 2,
    color: Colors.muted,
  },
  logo: { fontFamily: Fonts.logo, fontSize: 32, color: Colors.text, letterSpacing: Letter.logo },
  pointsBadge: {
    flexDirection: 'row',
    alignItems: 'baseline',
    backgroundColor: Colors.glass2,
    borderWidth: 0.5,
    borderColor: `${Colors.gold}40`,
    paddingHorizontal: Spacing.md,
    paddingVertical: 5,
    borderRadius: Radius.full,
  },
  pointsText: { fontFamily: Fonts.bodyBold, fontSize: 13, color: Colors.gold },
  pointsLabel: { fontFamily: Fonts.body, fontSize: 11, color: Colors.dim },
  scrollContent: {
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.md,
    paddingBottom: 120,
    gap: Spacing.md,
  },
  sectionHint: {
    fontFamily: Fonts.body,
    fontSize: 12,
    color: Colors.muted,
    marginBottom: 4,
    letterSpacing: 0.2,
  },
  imessageWrap: { marginBottom: Spacing.sm },
  imessageBubble: {
    alignSelf: 'flex-start',
    maxWidth: '92%',
    backgroundColor: '#2C2C2E',
    borderRadius: 20,
    borderBottomLeftRadius: 6,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.06)',
  },
  imessageTitle: {
    fontFamily: Fonts.bodyBold,
    fontSize: 15,
    color: Colors.white,
    marginBottom: 4,
  },
  imessageBody: {
    fontFamily: Fonts.body,
    fontSize: 14,
    color: 'rgba(255,255,255,0.82)',
    lineHeight: 20,
  },
  imessageTime: {
    fontFamily: Fonts.mono,
    fontSize: 10,
    color: Colors.muted,
    marginTop: 8,
    letterSpacing: 0.4,
  },
  bundleCard: {
    backgroundColor: CARD_BG,
    borderRadius: 24,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.08)',
    padding: 18,
  },
  cardRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  iconOrb: {
    width: 56,
    height: 56,
    borderRadius: 18,
    backgroundColor: '#141414',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  cardText: { flex: 1, gap: 4 },
  cardTitle: { fontFamily: Fonts.headingMedium, fontSize: 20, color: Colors.white, letterSpacing: -0.3 },
  cardTag: { fontFamily: Fonts.mono, fontSize: 11, color: Colors.muted, letterSpacing: 0.6 },
  cardDesc: {
    fontFamily: Fonts.body,
    fontSize: 13,
    color: 'rgba(255,255,255,0.72)',
    lineHeight: 19,
    marginTop: 2,
  },
  expandBlock: { marginTop: 16, gap: 10 },
  duellBtn: {
    backgroundColor: Colors.white,
    borderRadius: 16,
    paddingVertical: 14,
    alignItems: 'center',
    borderCurve: 'continuous',
  },
  duellBtnText: { fontFamily: Fonts.bodyBold, fontSize: 15, color: Colors.black, letterSpacing: 0.2 },
  previewLink: { alignSelf: 'center', paddingVertical: 6 },
  previewLinkText: {
    fontFamily: Fonts.bodyMedium,
    fontSize: 12,
    color: Colors.muted,
    textDecorationLine: 'underline',
  },
  sheetRoot: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0,0,0,0.55)',
  },
  sheetCard: {
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.14)',
    paddingHorizontal: 18,
    paddingTop: 10,
    maxHeight: '78%',
    overflow: 'hidden',
  },
  sheetGrab: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.25)',
    marginBottom: 12,
  },
  sheetTitle: { fontFamily: Fonts.heading, fontSize: 20, color: Colors.white },
  sheetMeta: { fontFamily: Fonts.body, fontSize: 13, color: Colors.muted, marginTop: 6, marginBottom: 10 },
  friendList: { maxHeight: 320 },
  emptySheet: { paddingVertical: 24, alignItems: 'center' },
  emptySheetText: { fontFamily: Fonts.body, fontSize: 13, color: Colors.muted, textAlign: 'center' },
  friendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(255,255,255,0.08)',
  },
  friendRowOn: { backgroundColor: 'rgba(255,255,255,0.05)' },
  friendAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#1C1C1E',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  friendInitial: { fontFamily: Fonts.bodyBold, fontSize: 18, color: Colors.white },
  friendName: { fontFamily: Fonts.bodyMedium, fontSize: 15, color: Colors.white },
  friendDetail: { fontFamily: Fonts.mono, fontSize: 10, color: Colors.muted, marginTop: 2, letterSpacing: 0.3 },
  inviteBtn: {
    marginTop: 14,
    backgroundColor: Colors.white,
    borderRadius: 16,
    paddingVertical: 14,
    alignItems: 'center',
  },
  inviteBtnOff: { opacity: 0.35 },
  inviteBtnText: { fontFamily: Fonts.bodyBold, fontSize: 15, color: Colors.black },
});
