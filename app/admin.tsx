import { useState, useCallback } from 'react';
import {
  SafeAreaView,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  TextInput,
  Alert,
} from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import {
  fetchContentPoolDrafts,
  publishContentPoolDraft,
  rejectContentPoolDraft,
  type ContentPoolDraft,
} from '../api/discussions';
import { fetchAgendaDuels, type DuelTopic } from '../api/agendaDuels';
import { Colors, Fonts, Radius, Spacing, Letter, Shape } from '../constants/design';
import NabizLoader from '../components/NabizLoader';

function UnderlineField({
  value,
  onChangeText,
  placeholder,
  multiline,
}: {
  value: string;
  onChangeText: (t: string) => void;
  placeholder: string;
  multiline?: boolean;
}) {
  const [focus, setFocus] = useState(false);
  return (
    <View style={[styles.uField, focus && styles.uFieldGlow]}>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={Colors.muted}
        style={[styles.uInput, multiline && styles.uInputMulti]}
        multiline={!!multiline}
        textAlignVertical={multiline ? 'top' : 'center'}
        onFocus={() => setFocus(true)}
        onBlur={() => setFocus(false)}
      />
      <View style={[styles.uLine, focus && styles.uLineActive]} />
    </View>
  );
}

export default function AdminScreen() {
  const queryClient = useQueryClient();
  const [editorNote, setEditorNote] = useState('');
  const [duels, setDuels] = useState<DuelTopic[]>([]);

  const draftsQuery = useQuery<ContentPoolDraft[]>({
    queryKey: ['admin', 'content_pool', 'drafts'],
    queryFn: fetchContentPoolDrafts,
  });

  const agendaMutation = useMutation({
    mutationFn: () => fetchAgendaDuels(editorNote),
    onSuccess: (list) => {
      setDuels(list);
    },
    onError: (e: unknown) => {
      const m = e instanceof Error ? e.message : 'İstek başarısız';
      Alert.alert('Gündem analizi', m);
    },
  });

  const publishMutation = useMutation({
    mutationFn: (draft: ContentPoolDraft) => publishContentPoolDraft(draft),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['admin', 'content_pool', 'drafts'] }),
  });

  const rejectMutation = useMutation({
    mutationFn: (draftId: string) => rejectContentPoolDraft(draftId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['admin', 'content_pool', 'drafts'] }),
  });

  const runAgenda = useCallback(() => {
    agendaMutation.mutate();
  }, [agendaMutation]);

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.topBar}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <Text style={styles.backText}>←</Text>
        </TouchableOpacity>
        <View style={styles.topTitles}>
          <Text style={styles.masthead}>NABIZ</Text>
          <Text style={styles.kicker}>REDAKSİYON · CONTENT POOL</Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <Text style={styles.sectionLabel}>GEMINI · GÜNDEM</Text>
        <Text style={styles.sectionTitle}>Arena düello önerileri</Text>
        <Text style={styles.sectionHint}>
          İsteğe bağlı not; boş bırakılırsa yalnızca genel gündemden üretir.
        </Text>

        <UnderlineField
          value={editorNote}
          onChangeText={setEditorNote}
          placeholder="Editör notu (isteğe bağlı, max birkaç cümle)"
          multiline
        />

        <TouchableOpacity
          style={[styles.cta, agendaMutation.isPending && styles.ctaDisabled]}
          onPress={runAgenda}
          disabled={agendaMutation.isPending}
          activeOpacity={0.85}
        >
          {agendaMutation.isPending ? (
            <NabizLoader size={32} />
          ) : (
            <Text style={styles.ctaText}>Bugünkü Gündemi Analiz Et ve 5 Düello Konusu Yaz</Text>
          )}
        </TouchableOpacity>

        {duels.length > 0 ? (
          <View style={styles.duelBlock}>
            <Text style={styles.duelCount}>{duels.length} öneri</Text>
            {duels.map((d, i) => (
              <View key={`${d.title}-${i}`} style={styles.duelCard}>
                <Text style={styles.duelTitle}>{d.title}</Text>
                <Text style={styles.duelTeaser}>{d.teaser}</Text>
                <View style={styles.duelRow}>
                  <Text style={styles.duelPole}>{d.thesis_left}</Text>
                  <View style={styles.duelSep} />
                  <Text style={styles.duelPole}>{d.thesis_right}</Text>
                </View>
              </View>
            ))}
          </View>
        ) : null}

        <View style={styles.hr} />

        <Text style={styles.sectionLabel}>TASLAKLAR</Text>
        <Text style={styles.sectionTitle}>Content pool</Text>

        {draftsQuery.isLoading ? (
          <View style={styles.center}>
            <NabizLoader size={44} />
          </View>
        ) : (
          (draftsQuery.data ?? []).map((draft) => (
            <View key={draft.id} style={styles.draftCard}>
              <Text style={styles.meta}>
                {draft.content_type.toUpperCase()} · {new Date(draft.created_at).toLocaleString('tr-TR')}
              </Text>
              <Text style={styles.draftTitle}>{draft.payload.title ?? 'Başlıksız'}</Text>
              <Text style={styles.draftBody} numberOfLines={5}>
                {draft.payload.body}
              </Text>
              <Text style={styles.shield}>
                Shield {draft.moderation_status} · {Math.round(draft.legal_score ?? 0)}
              </Text>
              {draft.moderation_reason ? (
                <Text style={styles.reason}>{draft.moderation_reason}</Text>
              ) : null}
              <View style={styles.actions}>
                <TouchableOpacity
                  style={styles.actionGhost}
                  disabled={publishMutation.isPending || rejectMutation.isPending}
                  onPress={() => publishMutation.mutate(draft)}
                >
                  <Text style={styles.actionGhostText}>Yayınla</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.actionGhost}
                  disabled={publishMutation.isPending || rejectMutation.isPending}
                  onPress={() => rejectMutation.mutate(draft.id)}
                >
                  <Text style={styles.actionGhostText}>Reddet</Text>
                </TouchableOpacity>
              </View>
            </View>
          ))
        )}

        {(draftsQuery.data ?? []).length === 0 && !draftsQuery.isLoading ? (
          <Text style={styles.empty}>Taslak yok.</Text>
        ) : null}

        <View style={{ height: 100 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.bg },
  topBar: {
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.md,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: Colors.border,
    ...Shape.control,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backText: { color: Colors.text, fontFamily: Fonts.bodyBold, fontSize: 18, letterSpacing: Letter.sans },
  topTitles: { flex: 1, gap: 4 },
  masthead: {
    fontFamily: Fonts.logo,
    fontSize: 28,
    color: Colors.white,
    letterSpacing: Letter.logo,
  },
  kicker: {
    fontFamily: Fonts.label,
    fontSize: 9,
    color: Colors.muted,
    letterSpacing: Letter.labelCaps,
    textTransform: 'uppercase',
  },
  scroll: { paddingHorizontal: Spacing.lg, paddingTop: Spacing.lg, gap: Spacing.lg },
  sectionLabel: {
    fontFamily: Fonts.label,
    fontSize: 9,
    color: Colors.muted,
    letterSpacing: Letter.labelCaps,
    textTransform: 'uppercase',
  },
  sectionTitle: {
    fontFamily: Fonts.heading,
    fontSize: 22,
    color: Colors.white,
    letterSpacing: Letter.serif,
    marginTop: -4,
  },
  sectionHint: {
    fontFamily: Fonts.body,
    fontSize: 10,
    color: Colors.muted,
    lineHeight: 16,
    letterSpacing: Letter.sans,
    marginTop: -8,
  },
  uField: {
    marginTop: Spacing.sm,
    paddingBottom: 2,
  },
  uFieldGlow: {
    shadowColor: '#FFFFFF',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.22,
    shadowRadius: 10,
    elevation: 4,
  },
  uInput: {
    fontFamily: Fonts.body,
    fontSize: 15,
    color: Colors.text,
    letterSpacing: Letter.sans,
    paddingVertical: Spacing.sm,
    paddingHorizontal: 0,
    minHeight: 44,
  },
  uInputMulti: { minHeight: 100, textAlignVertical: 'top' },
  uLine: { height: 1, backgroundColor: Colors.border },
  uLineActive: { backgroundColor: Colors.white },
  cta: {
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: Colors.white,
    paddingVertical: 16,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: Spacing.md,
    ...Shape.control,
  },
  ctaDisabled: { opacity: 0.55 },
  ctaText: {
    fontFamily: Fonts.label,
    fontSize: 10,
    color: Colors.white,
    letterSpacing: Letter.labelCaps,
    textTransform: 'uppercase',
    textAlign: 'center',
    paddingHorizontal: Spacing.md,
  },
  duelBlock: { gap: Spacing.sm, marginTop: Spacing.md },
  duelCount: {
    fontFamily: Fonts.label,
    fontSize: 9,
    color: Colors.muted,
    letterSpacing: Letter.labelCaps,
    textTransform: 'uppercase',
  },
  duelCard: {
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: Colors.border,
    borderLeftWidth: 2,
    borderLeftColor: Colors.white,
    padding: Spacing.md,
    gap: Spacing.sm,
    ...Shape.card,
    backgroundColor: Colors.bg,
  },
  duelTitle: {
    fontFamily: Fonts.heading,
    fontSize: 16,
    color: Colors.white,
    letterSpacing: Letter.serif,
  },
  duelTeaser: {
    fontFamily: Fonts.body,
    fontSize: 10,
    color: Colors.muted,
    lineHeight: 15,
    letterSpacing: Letter.sans,
  },
  duelRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginTop: Spacing.sm,
  },
  duelPole: {
    flex: 1,
    fontFamily: Fonts.label,
    fontSize: 9,
    color: Colors.dim,
    lineHeight: 14,
    letterSpacing: Letter.labelCaps,
    textTransform: 'uppercase',
  },
  duelSep: { width: 1, backgroundColor: Colors.border, alignSelf: 'stretch' },
  hr: { height: 1, backgroundColor: Colors.border, marginVertical: Spacing.lg },
  draftCard: {
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: Colors.border,
    borderLeftWidth: 2,
    borderLeftColor: Colors.white,
    padding: Spacing.md,
    gap: Spacing.xs,
    ...Shape.card,
  },
  meta: {
    fontFamily: Fonts.label,
    fontSize: 9,
    color: Colors.muted,
    letterSpacing: Letter.labelCaps,
    textTransform: 'uppercase',
  },
  draftTitle: {
    fontFamily: Fonts.heading,
    fontSize: 15,
    color: Colors.white,
    letterSpacing: Letter.serif,
  },
  draftBody: {
    fontFamily: Fonts.body,
    fontSize: 12,
    color: Colors.textSecondary,
    lineHeight: 18,
    letterSpacing: Letter.sans,
  },
  shield: {
    fontFamily: Fonts.body,
    fontSize: 9,
    color: Colors.muted,
    marginTop: 4,
    letterSpacing: Letter.sans,
  },
  reason: {
    fontFamily: Fonts.body,
    fontSize: 9,
    color: Colors.muted,
    letterSpacing: Letter.sans,
  },
  actions: { flexDirection: 'row', gap: Spacing.sm, marginTop: Spacing.md },
  actionGhost: {
    flex: 1,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: Colors.border,
    paddingVertical: 12,
    alignItems: 'center',
    ...Shape.control,
  },
  actionGhostText: {
    fontFamily: Fonts.label,
    fontSize: 10,
    color: Colors.white,
    letterSpacing: Letter.labelCaps,
    textTransform: 'uppercase',
  },
  center: { paddingVertical: 40, alignItems: 'center' },
  empty: {
    fontFamily: Fonts.body,
    fontSize: 11,
    color: Colors.muted,
    letterSpacing: Letter.sans,
    textAlign: 'center',
    marginTop: Spacing.md,
  },
});
