import type { TextStyle, ViewStyle } from 'react-native';

// NABIZ — Lüks dijital gazete / özel kulüp estetiği
// Serif başlıklar + geniş aralıklı sans mikro etiketler, sürekli kavis (squircle), derin siyah

export const Colors = {
  bg: '#000000',
  surface1: '#0A0A0A',
  surface2: '#0C0C0C',
  surface3: '#111111',

  text: '#FFFFFF',
  white: '#FFFFFF',
  black: '#000000',

  border: 'rgba(255,255,255,0.08)',
  borderLight: 'rgba(255,255,255,0.1)',
  borderHover: 'rgba(255,255,255,0.14)',

  muted: 'rgba(255,255,255,0.42)',
  mutedAlt: 'rgba(255,255,255,0.38)',
  dim: 'rgba(255,255,255,0.72)',
  textSecondary: 'rgba(255,255,255,0.72)',
  tertiary: 'rgba(255,255,255,0.42)',

  glass: 'rgba(255,255,255,0.04)',
  glass2: 'rgba(255,255,255,0.06)',
  glass3: 'rgba(255,255,255,0.08)',

  red: '#FF3B30',
  green: '#30D158',
  gold: '#D4AF37',
  blue: '#0B1B3A',
  purple: '#FFFFFF',
  orange: '#FFFFFF',
  cyan: '#FFFFFF',

  overlay: 'rgba(0,0,0,0.88)',

  /** Apple News / Arena derinlik bölmesi — yalnızca siyah tonları */
  arenaSplitLeft: '#000000',
  arenaSplitRight: '#050505',
} as const;

/** Başlık serif — ince, geniş; gövde sans; mikro etiket geniş aralık */
export const Letter = {
  serif: -0.5 as const,
  sans: -0.28 as const,
  labelCaps: 2.6 as const,
  logo: -0.5 as const,
  /** Haber / Arena dev başlık — sert, oturaklı */
  display: -2 as const,
} as const;

export const Fonts = {
  logo: 'BebasNeue_400Regular',
  /** Başlıklar — EB Garamond (serif) */
  serif: 'EBGaramond_400Regular',
  serifMedium: 'EBGaramond_500Medium',
  serifSemibold: 'EBGaramond_600SemiBold',
  heading: 'EBGaramond_500Medium',
  headingBold: 'EBGaramond_700Bold',
  headingMedium: 'EBGaramond_600SemiBold',
  /** Editoryal başlık */
  editorial: 'EBGaramond_700Bold',
  ebGaramond: 'EBGaramond_400Regular',
  ebGaramondMedium: 'EBGaramond_500Medium',
  ebGaramondSemibold: 'EBGaramond_600SemiBold',
  ebGaramondBold: 'EBGaramond_700Bold',
  /** Alternatif sans editorial — Inter 900 */
  editorialSans: 'Inter_900Black',
  /** Gövde — Inter */
  body: 'Inter_400Regular',
  bodyMedium: 'Inter_500Medium',
  bodyBold: 'Inter_700Bold',
  /** Mikro / etiket — Inter semibold, çoğunlukla uppercase + Letter.labelCaps */
  label: 'Inter_600SemiBold',
  micro: 'Inter_600SemiBold',
  mono: 'RobotoMono_400Regular',
} as const;

export const TextGlow = {
  textShadowColor: 'rgba(255,255,255,0.22)',
  textShadowOffset: { width: 0, height: 0 },
  textShadowRadius: 12,
} as const;

/** Apple News — başlıkta hafif derinlik (beyaz metin / siyah zemin) */
export const TextShadows = {
  headlineDepth: {
    textShadowColor: 'rgba(255,255,255,0.5)',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 10,
  },
} as const;

export const Spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
  xxxl: 48,
} as const;

/** Squircle hissi: büyük yarıçap + iOS sürekli kavis */
export const Radius = {
  sm: 14,
  md: 20,
  lg: 28,
  xl: 32,
  xxl: 36,
  full: 9999,
} as const;

/** Kart / butonlarda Apple tarzı sürekli eğri (RN 0.73+) */
export const Shape: Record<'card' | 'control' | 'pill', ViewStyle> = {
  card: { borderRadius: Radius.lg, borderCurve: 'continuous' },
  control: { borderRadius: Radius.md, borderCurve: 'continuous' },
  pill: { borderRadius: Radius.xl, borderCurve: 'continuous' },
};

export const CategoryColors: Record<string, string> = {
  ekonomi: '#FFFFFF',
  spor: '#FFFFFF',
  gundem: '#FFFFFF',
  magazin: '#FFFFFF',
  dunya: '#FFFFFF',
  teknoloji: '#FFFFFF',
  siyaset: '#FFFFFF',
};

export const CategoryLabels: Record<string, string> = {
  ekonomi: 'Ekonomi',
  spor: 'Spor',
  gundem: 'Gündem',
  magazin: 'Magazin',
  dunya: 'Dünya',
  teknoloji: 'Teknoloji',
  siyaset: 'Siyaset',
};

/** Tek tipografi — hava, nav, finans modal satırları */
export const Typography = {
  /** Hava kapsülü: sol / sağ eşit, otoriter mono */
  weatherCapsule: {
    fontFamily: Fonts.mono,
    fontSize: 11,
    letterSpacing: 0.35,
    color: Colors.white,
  } satisfies TextStyle,
  /** Haber kategori şeridi */
  feedNavCategory: {
    fontFamily: Fonts.mono,
    fontSize: 14,
    letterSpacing: 0.45,
    color: 'rgba(255,255,255,0.55)',
  } satisfies TextStyle,
  feedNavCategoryActive: {
    fontFamily: Fonts.mono,
    fontSize: 14,
    letterSpacing: 0.45,
    color: Colors.white,
  } satisfies TextStyle,
  financeModalSection: {
    fontFamily: Fonts.label,
    fontSize: 11,
    letterSpacing: 1.2,
    color: Colors.muted,
    textTransform: 'uppercase' as const,
  } satisfies TextStyle,
  financeModalRow: {
    fontFamily: Fonts.mono,
    fontSize: 12,
    letterSpacing: 0.4,
    color: Colors.white,
  } satisfies TextStyle,

  /** Türkiye Nabzı — bölüm başlığı (otoriter, dar aralık) */
  nabizBrandTitle: {
    fontFamily: Fonts.editorial,
    fontSize: 26,
    letterSpacing: -1.35,
    color: Colors.white,
  } satisfies TextStyle,
  nabizBrandSubtitle: {
    fontFamily: Fonts.label,
    fontSize: 9,
    letterSpacing: Letter.labelCaps,
    color: Colors.muted,
    textTransform: 'uppercase' as const,
  } satisfies TextStyle,
  /** Nabız anket sorusu — serif lüks gövde */
  nabizQuestion: {
    fontFamily: Fonts.serif,
    fontSize: 19,
    lineHeight: 28,
    letterSpacing: Letter.serif,
    color: Colors.white,
  } satisfies TextStyle,
  nabizOptionLabel: {
    fontFamily: Fonts.body,
    fontSize: 14,
    letterSpacing: Letter.sans,
    color: Colors.dim,
  } satisfies TextStyle,
  nabizOptionLabelGlow: {
    fontFamily: Fonts.bodyMedium,
    fontSize: 14,
    color: Colors.white,
    textShadowColor: 'rgba(255,255,255,0.85)',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 14,
  } satisfies TextStyle,
  nabizOptionKey: {
    fontFamily: Fonts.mono,
    fontSize: 10,
    letterSpacing: 0.6,
    color: Colors.muted,
  } satisfies TextStyle,
  nabizPct: {
    fontFamily: Fonts.bodyMedium,
    fontSize: 12,
    letterSpacing: 0.2,
    color: Colors.muted,
  } satisfies TextStyle,

  /** Arena — tez etiketleri (sans, okunaklı) */
  arenaThesisLabel: {
    fontFamily: Fonts.bodyMedium,
    fontSize: 13,
    lineHeight: 18,
    letterSpacing: Letter.sans,
    color: 'rgba(255,255,255,0.88)',
  } satisfies TextStyle,
  arenaHeadline: {
    fontFamily: Fonts.editorial,
    fontSize: 44,
    lineHeight: 46,
    letterSpacing: Letter.display,
    color: Colors.white,
  } satisfies TextStyle,
  /** Arena üst marka */
  arenaBrandMark: {
    fontFamily: Fonts.editorial,
    fontSize: 22,
    letterSpacing: Letter.display,
    color: Colors.white,
  } satisfies TextStyle,
  /** Arena canlı oy yüzdesi — mono + glow */
  arenaPctGlow: {
    fontFamily: Fonts.mono,
    fontSize: 22,
    letterSpacing: 0.8,
    color: Colors.white,
    textShadowColor: 'rgba(255,255,255,0.78)',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 14,
  } satisfies TextStyle,
  /** Arena yüzde — net mono (çubuktan bağımsız, sert veri) */
  arenaPctMono: {
    fontFamily: Fonts.mono,
    fontSize: 17,
    letterSpacing: 1,
    color: Colors.white,
    fontVariant: ['tabular-nums'],
  } satisfies TextStyle,
  arenaCommentPreview: {
    fontFamily: Fonts.body,
    fontSize: 13,
    lineHeight: 19,
    color: 'rgba(255,255,255,0.82)',
  } satisfies TextStyle,
  arenaCommentMeta: {
    fontFamily: Fonts.mono,
    fontSize: 9,
    letterSpacing: 0.45,
    color: Colors.muted,
  } satisfies TextStyle,
} as const;
