/** Tam sayfa yönlendirme — React Router takılmalarını baypas eder. */
export function postLoginHardHref(): string {
  const b = (import.meta.env.BASE_URL ?? '/').replace(/\/$/, '');
  return b ? `${b}/taslaklar` : '/taslaklar';
}
