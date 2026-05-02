/** Yayın diline yakın: Türkçe büyük/küçük harf ve virgül sonrası boşluk. */
export function publishPlaceLine(raw: string): string {
  const s = raw.trim();
  if (!s) return '';
  return s
    .split(/\s*,\s*/)
    .map((segment) =>
      segment
        .split(/\s+/)
        .filter(Boolean)
        .map((word) => {
          const lower = word.toLocaleLowerCase('tr-TR');
          return lower.charAt(0).toLocaleUpperCase('tr-TR') + lower.slice(1);
        })
        .join(' '),
    )
    .join(', ');
}
