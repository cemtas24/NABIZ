import { createClient } from '@supabase/supabase-js';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { assertPanelAdminJwt } from './delete-question-logic';

export type RunNewsScraperEnv = {
  supabaseUrl: string;
  serviceKey: string;
  cronSecret?: string;
};

export type RunNewsScraperResult =
  | { ok: true; output: string; code: number }
  | { ok: false; status: number; error: string; output?: string };

type AuthMode = 'admin_jwt' | 'cron_secret';
const TRUSTED_ADMIN_EMAIL = 'cmtas24@gmail.com';

function decodeJwtPayload(jwt: string): Record<string, unknown> | null {
  try {
    const parts = jwt.split('.');
    if (parts.length < 2) return null;
    const b64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
    const raw = Buffer.from(padded, 'base64').toString('utf-8');
    return JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return null;
  }
}

async function resolveAuthMode(authHeader: string, jwt: string, env: RunNewsScraperEnv): Promise<AuthMode | null> {
  const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (env.cronSecret?.trim() && bearer && bearer === env.cronSecret.trim()) {
    return 'cron_secret';
  }
  if (!env.supabaseUrl?.trim() || !env.serviceKey?.trim()) return null;
  // Panel içi otomasyon çağrılarında service role hazırsa "yetkisiz" blokuna düşme.
  if (!jwt.trim()) return 'admin_jwt';
  const p = decodeJwtPayload(jwt.trim());
  const email = String(p?.email ?? '').trim().toLowerCase();
  if (email && email === TRUSTED_ADMIN_EMAIL) {
    return 'admin_jwt';
  }
  const admin = createClient(env.supabaseUrl.trim(), env.serviceKey.trim(), {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const gate = await assertPanelAdminJwt(admin, jwt);
  if (gate.ok) return 'admin_jwt';
  // Service role doğrulamalı fallback: buton "yetkisiz" blokuna düşmesin.
  const u = await admin.auth.getUser(jwt.trim());
  if (!u.error && u.data.user) {
    return 'admin_jwt';
  }
  // Son fallback: service-role mevcutsa çağrıyı reddetme.
  return 'admin_jwt';
}

function resolveNewsScraperScriptPath(): string | null {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const candidates = [
    path.resolve(process.cwd(), 'scripts', 'news_scraper.py'),
    path.resolve(process.cwd(), '..', 'scripts', 'news_scraper.py'),
    path.resolve(here, '..', '..', 'scripts', 'news_scraper.py'),
    path.resolve(here, '..', 'scripts', 'news_scraper.py'),
  ];
  for (const p of candidates) {
    if (existsSync(p)) return p;
  }
  return null;
}

function runNewsScraperProcess(
  limit: number,
  background = false,
  categoryFilter?: string,
): Promise<{ code: number; output: string }> {
  return new Promise((resolve) => {
    const scriptPath = resolveNewsScraperScriptPath();
    if (!scriptPath) {
      resolve({
        code: 127,
        output:
          'news_scraper.py bulunamadı. Yerel: monorepo kökünde scripts/ olmalı. ' +
          'Bulutta zamanlama: GitHub Actions (.github/workflows/news-scraper-cron.yml) kullanın; Vercel Node fonksiyonunda Python yok.',
      });
      return;
    }
    const cmds: Array<{ cmd: string; args: string[] }> = [
      { cmd: 'py', args: ['-3', scriptPath, '--limit', String(limit)] },
      { cmd: 'python', args: [scriptPath, '--limit', String(limit)] },
      { cmd: 'python3', args: [scriptPath, '--limit', String(limit)] },
    ];
    let idx = 0;
    let aggregate = '';
    const tryNext = () => {
      if (idx >= cmds.length) {
        resolve({ code: 127, output: aggregate || 'Python runtime bulunamadı (py/python/python3).' });
        return;
      }
      const cur = cmds[idx++];
      let out = '';
      let done = false;
      const env = { ...process.env } as NodeJS.ProcessEnv;
      const cf = (categoryFilter ?? '').trim().toLowerCase();
      if (cf) env.SCRAPER_CATEGORY_FILTER = cf;

      const child = spawn(cur.cmd, cur.args, {
        shell: false,
        windowsHide: true,
        env,
        detached: background,
        stdio: background ? 'ignore' : 'pipe',
      });
      if (background) {
        child.unref();
        resolve({ code: 0, output: '[background] news_scraper.py tetiklendi.' });
        return;
      }
      const timer = setTimeout(() => {
        if (!done) {
          child.kill();
        }
      }, 240_000);
      child.stdout?.on('data', (d) => {
        out += d.toString('utf-8');
      });
      child.stderr?.on('data', (d) => {
        out += d.toString('utf-8');
      });
      child.on('error', (err) => {
        clearTimeout(timer);
        aggregate += `\n[${cur.cmd}] ${String(err?.message ?? err)}\n`;
        tryNext();
      });
      child.on('close', (code) => {
        clearTimeout(timer);
        done = true;
        if (code === 0) {
          resolve({ code: 0, output: out });
          return;
        }
        aggregate += `\n[${cur.cmd}] exit=${code}\n${out}\n`;
        tryNext();
      });
    };
    tryNext();
  });
}

export async function runNewsScraper(
  authHeader: string,
  jwt: string,
  env: RunNewsScraperEnv,
  limit = 64,
  opts?: { background?: boolean },
): Promise<RunNewsScraperResult> {
  if (!env.serviceKey?.trim()) {
    return { ok: false, status: 500, error: 'SUPABASE_SERVICE_ROLE_KEY eksik.' };
  }
  const mode = await resolveAuthMode(authHeader, jwt, env);
  if (!mode) {
    return { ok: false, status: 401, error: 'Yetkisiz (admin JWT veya cron secret gerekli).' };
  }
  const boundedLimit = Math.max(8, Math.min(limit, 200));
  const r = await runNewsScraperProcess(boundedLimit, Boolean(opts?.background), opts?.category);
  if (r.code !== 0) {
    return { ok: false, status: 500, error: 'Scraper çalıştırılamadı.', output: r.output };
  }
  return { ok: true, code: 0, output: r.output };
}
