import { StyleSheet } from 'react-native';
import { Fonts, Radius } from '../../constants/design';

/** Oyun içi ortak görünüm — koyu panel, kapsül meta, birincil buton */
export const GamePlay = {
  scroll: { padding: 16, paddingBottom: 44 },
  panel: {
    backgroundColor: '#151518',
    borderRadius: 22,
    borderCurve: 'continuous' as const,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.11)',
    padding: 14,
    alignSelf: 'stretch' as const,
    maxWidth: 400,
    width: '100%' as const,
  },
  metaWrap: {
    alignSelf: 'center' as const,
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: Radius.full,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.1)',
    marginBottom: 14,
  },
  metaText: {
    fontFamily: Fonts.mono,
    fontSize: 11,
    letterSpacing: 0.45,
    color: 'rgba(255,255,255,0.75)',
    textAlign: 'center' as const,
  },
  sectionLabel: {
    fontFamily: Fonts.label,
    fontSize: 10,
    letterSpacing: 1.35,
    color: 'rgba(255,255,255,0.42)',
    marginBottom: 8,
    marginTop: 4,
  },
  primaryBtn: {
    alignSelf: 'center' as const,
    paddingVertical: 14,
    paddingHorizontal: 28,
    borderRadius: Radius.full,
    borderCurve: 'continuous' as const,
    backgroundColor: '#FFFFFF',
  },
  primaryBtnText: { fontFamily: Fonts.bodyBold, fontSize: 15, color: '#0a0a0a' },
  ghostBtn: {
    alignSelf: 'center' as const,
    marginTop: 12,
    paddingVertical: 12,
    paddingHorizontal: 22,
    borderRadius: Radius.full,
    borderCurve: 'continuous' as const,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.16)',
    backgroundColor: 'rgba(255,255,255,0.04)',
  },
  ghostBtnText: { fontFamily: Fonts.bodyMedium, fontSize: 14, color: 'rgba(255,255,255,0.9)' },
};
