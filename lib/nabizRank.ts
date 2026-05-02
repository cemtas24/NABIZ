/** Nabız puanına göre kısa rütbe etiketi (Arena ön izleme vb.) */
export function nabizRankFromPoints(pts: number): string {
  if (pts >= 8000) return 'Elit';
  if (pts >= 4000) return 'Kulüp';
  if (pts >= 1500) return 'Nabızçı';
  if (pts >= 400) return 'Saha';
  return 'Yeni ses';
}
