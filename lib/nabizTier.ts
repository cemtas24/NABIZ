/** Nabız rütbesi — `total_points` ile otomatik (App Store / profil). */
export type NabizTierId = 'caylak' | 'gozlemci' | 'elit';

export type NabizTier = {
  id: NabizTierId;
  label: string;
  rangeLabel: string;
  icon: string;
  accent: string;
};

const WHITE = '#FFFFFF';
const DIM = 'rgba(255,255,255,0.5)';

export function getNabizTier(totalPoints: number): NabizTier {
  const p = Math.max(0, Math.floor(Number(totalPoints) || 0));
  if (p >= 500) {
    return {
      id: 'elit',
      label: 'Elit',
      rangeLabel: '500+ puan',
      icon: '▣',
      accent: WHITE,
    };
  }
  if (p >= 100) {
    return {
      id: 'gozlemci',
      label: 'Gözlemci',
      rangeLabel: '100 — 499 puan',
      icon: '◇',
      accent: WHITE,
    };
  }
  return {
    id: 'caylak',
    label: 'Çaylak',
    rangeLabel: '0 — 99 puan',
    icon: '○',
    accent: DIM,
  };
}

export function tierBadgeBorder(tier: NabizTier): string {
  return tier.id === 'caylak' ? 'rgba(255,255,255,0.35)' : '#FFFFFF';
}
