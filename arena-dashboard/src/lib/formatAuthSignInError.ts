import type { AuthError } from '@supabase/supabase-js';

/**
 * Supabase çoğu durumda aynı İngilizce mesajı döner; kullanıcıya olası nedenleri özetler.
 */
export function formatAuthSignInError(err: AuthError, projectUrl: string | undefined): string {
  const raw = (err.message || '').trim();
  const lower = raw.toLowerCase();

  const isInvalidCreds =
    lower.includes('invalid login') ||
    lower.includes('invalid credentials') ||
    lower.includes('email not confirmed') ||
    lower.includes('user not found');

  if (!isInvalidCreds) {
    return raw || 'Giriş başarısız.';
  }

  let host = '(URL bilinmiyor)';
  if (projectUrl) {
    try {
      host = new URL(projectUrl).host;
    } catch {
      host = '(geçersiz VITE_SUPABASE_URL)';
    }
  }

  return [
    raw,
    '',
    'Olası nedenler (aynı mesaj hepsi için kullanılabilir):',
    '• E-posta veya şifre yanlış → Authentication → Users’ta kullanıcıyı bulun; “Send magic link” / şifre sıfırlama kullanın.',
    '• Mobil uygulamada sadece TELEFON ile kayıt olduysan: Auth’ta “telefon kullanıcısı” ile “e-posta+şifre kullanıcısı” farklı kayıtlar olur. Users’ta e-postanı seç → Identities: “email” yoksa şifre ile girilemez; ya e-posta kimliği ekle ya da NABIZ PANEL için ayrı e-posta ile “Add user” oluştur.',
    '• Bu e-posta ile hiç kullanıcı yok → Users sekmesinde “Add user” / kayıt akışıyla oluşturun.',
    '• E-posta onayı kapalı değilse → Gelen kutudaki onay linkine tıklayın (Providers → Email → Confirm email).',
    `• Yanlış proje → .env içindeki URL şu host’a işaret etmeli: ${host} (mobil uygulamadaki Supabase URL ile aynı olmalı).`,
    '• “Publishable” anahtarda sorun yaşanıyorsa → Supabase Dashboard → Settings → API → Legacy “anon” JWT’yi VITE_SUPABASE_ANON_KEY olarak deneyin.',
  ].join('\n');
}
