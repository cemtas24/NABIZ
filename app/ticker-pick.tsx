import { useCallback, useEffect, useState } from 'react';
import {
  Pressable,
  SectionList,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { BlurView } from 'expo-blur';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  getTickerCatalogSections,
  loadTickerWatchlist,
  saveTickerWatchlist,
  type TickerCatalogRow,
} from '../services/tickerWatchlist';
import { Colors, Fonts, Radius, Shape } from '../constants/design';

export default function TickerPickScreen() {
  const { height: winH } = useWindowDimensions();
  const sheetHeight = Math.round(winH * 0.88);
  const sections = getTickerCatalogSections();
  const [watchIds, setWatchIds] = useState<string[]>([]);

  useEffect(() => {
    loadTickerWatchlist().then(setWatchIds);
  }, []);

  const toggle = useCallback((id: string) => {
    setWatchIds((prev) => {
      const has = prev.includes(id);
      let next: string[];
      if (has) {
        next = prev.filter((x) => x !== id);
        if (next.length === 0) return prev;
      } else {
        next = [...prev, id];
      }
      saveTickerWatchlist(next).catch(() => {});
      return next;
    });
  }, []);

  const close = () => router.back();

  return (
    <View style={styles.root}>
      <Pressable style={styles.backdrop} onPress={close} />
      <BlurView intensity={32} tint="dark" style={[styles.card, { height: sheetHeight }]}>
        <SafeAreaView edges={['top', 'bottom']} style={styles.safe}>
          <Text style={styles.title}>Bantınızı düzenleyin</Text>
          <Text style={styles.subtitle}>
            Döviz, BIST, emtia, küresel hisse ve kripto ekleyin; seçtikleriniz üst şeritte sırayla görünür. En az bir
            enstrüman seçili kalır.
          </Text>
          <SectionList<TickerCatalogRow, { title: string; data: TickerCatalogRow[] }>
            sections={sections}
            keyExtractor={(it) => it.id}
            stickySectionHeadersEnabled={false}
            renderSectionHeader={({ section }) => (
              <View style={styles.sectionHeader}>
                <Text style={styles.sectionTitle}>{section.title}</Text>
              </View>
            )}
            renderItem={({ item }) => {
              const active = watchIds.includes(item.id);
              return (
                <TouchableOpacity
                  style={[styles.row, Shape.control]}
                  onPress={() => toggle(item.id)}
                  activeOpacity={0.75}
                >
                  <View style={styles.rowLeft}>
                    <Text style={styles.sym}>{item.id}</Text>
                    <Text style={styles.lbl}>{item.label}</Text>
                  </View>
                  <View style={[styles.pill, active && styles.pillOn]}>
                    <Text style={[styles.pillTxt, active && styles.pillTxtOn]}>{active ? 'Seçili' : 'Ekle'}</Text>
                  </View>
                </TouchableOpacity>
              );
            }}
            SectionSeparatorComponent={() => <View style={styles.sep} />}
            style={styles.list}
            contentContainerStyle={styles.listContent}
          />
          <TouchableOpacity style={styles.closeBtn} onPress={close} activeOpacity={0.85}>
            <Text style={styles.closeTxt}>Kapat</Text>
          </TouchableOpacity>
        </SafeAreaView>
      </BlurView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFillObject },
  card: {
    borderTopLeftRadius: Radius.lg,
    borderTopRightRadius: Radius.lg,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  safe: { flex: 1, paddingHorizontal: 18, paddingBottom: 12 },
  title: {
    fontFamily: Fonts.serifMedium,
    fontSize: 22,
    letterSpacing: -0.4,
    color: Colors.white,
    marginTop: 8,
  },
  subtitle: {
    fontFamily: Fonts.body,
    fontSize: 13,
    color: 'rgba(200,208,218,0.82)',
    marginTop: 8,
    marginBottom: 12,
    lineHeight: 19,
  },
  sectionHeader: {
    paddingTop: 12,
    paddingBottom: 8,
    marginTop: 4,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(255,255,255,0.06)',
  },
  sectionTitle: {
    fontFamily: Fonts.bodyMedium,
    fontSize: 10,
    letterSpacing: 1.1,
    color: 'rgba(160,168,180,0.95)',
    textTransform: 'uppercase',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    paddingHorizontal: 12,
    marginBottom: 6,
    backgroundColor: 'rgba(255,255,255,0.03)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  rowLeft: { flex: 1, paddingRight: 10 },
  sym: { fontFamily: Fonts.bodyBold, fontSize: 13, color: Colors.white, letterSpacing: -0.15 },
  lbl: { fontFamily: Fonts.body, fontSize: 12, color: 'rgba(180,188,200,0.88)', marginTop: 2 },
  pill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.2)',
  },
  pillOn: { backgroundColor: 'rgba(255,255,255,0.12)', borderColor: 'rgba(255,255,255,0.35)' },
  pillTxt: { fontFamily: Fonts.bodyMedium, fontSize: 10, color: 'rgba(200,208,218,0.9)' },
  pillTxtOn: { color: Colors.white },
  sep: { height: 6 },
  list: { flex: 1, minHeight: 120 },
  listContent: { paddingBottom: 24, flexGrow: 1 },
  closeBtn: {
    marginTop: 4,
    alignSelf: 'center',
    paddingVertical: 12,
    paddingHorizontal: 28,
    borderRadius: Radius.md,
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  closeTxt: { fontFamily: Fonts.serifMedium, fontSize: 16, color: Colors.white, letterSpacing: -0.35 },
});
