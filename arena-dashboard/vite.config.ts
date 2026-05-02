import type { IncomingMessage } from 'node:http';
import path from 'node:path';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import { runAiEditorial } from './api/ai-editorial-logic';
import { runImageAlternativesSearch } from './api/image-alternatives-logic';
import { suggestQuestions } from './api/suggest-questions-logic';
import { deleteQuestionById } from './api/delete-question-logic';
import { insertQuestionByJwt } from './api/insert-question-logic';
import { moderateQuestionComments } from './api/moderate-question-comments-logic';
import { runNewsScraper } from './api/run-news-scraper-logic';
import { cleanupOldNewsDrafts } from './api/cleanup-news-drafts-logic';
import { publishNewsDirect } from './api/publish-news-logic';
import { generateSocialContents } from './api/generate-social-content-logic';

/** Vite root + üst klasör + (vite kökünden farklıysa) process.cwd() — .env tek yerde olsa da bulunur. */
function resolveEnvKeys(mode: string, viteRoot: string) {
  const root = viteRoot || process.cwd();
  const parent = path.resolve(root, '..');
  const cwd = process.cwd();
  const fromRoot = loadEnv(mode, root, '');
  const fromParent = loadEnv(mode, parent, '');
  const fromCwd = path.resolve(cwd) === path.resolve(root) ? ({} as Record<string, string>) : loadEnv(mode, cwd, '');
  const get = (key: string): string => {
    const a = String(process.env[key] ?? '').trim();
    if (a) return a;
    const b = String(fromRoot[key] ?? '').trim();
    if (b) return b;
    const c = String(fromParent[key] ?? '').trim();
    if (c) return c;
    const d = String(fromCwd[key] ?? '').trim();
    if (d) return d;
    return '';
  };
  return { get, root, parent };
}

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => {
      chunks.push(c);
    });
    req.on('end', () => {
      resolve(Buffer.concat(chunks).toString('utf-8'));
    });
    req.on('error', reject);
  });
}

function aiEditorialDevMiddleware(): Plugin {
  function attachPanelApiMiddleware(server: {
    middlewares: { use: (fn: (req: IncomingMessage, res: import('node:http').ServerResponse, next: () => void) => void) => void };
    config: { mode: string; root: string };
  }) {
    const envPick = resolveEnvKeys(server.config.mode, server.config.root);

    server.middlewares.use((req, res, next) => {
      void (async () => {
        try {
          await runPanelApi(req, res, next, envPick);
        } catch (err) {
          console.error('[NABIZ-PANEL] /api/* middleware istisna:', err);
          if (res.writableEnded) return;
          res.statusCode = 500;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(
            JSON.stringify({
              error: err instanceof Error ? err.message : 'Panel API dahili hata; terminal loguna bakın.',
            }),
          );
        }
      })();
    });
  }

  async function runPanelApi(
    req: IncomingMessage,
    res: import('node:http').ServerResponse,
    next: () => void,
    envPick: ReturnType<typeof resolveEnvKeys>,
  ): Promise<void> {
        const pathOnly = req.url?.split('?')[0] ?? '';
        if (
          pathOnly !== '/api/ai-editorial' &&
          pathOnly !== '/api/suggest-questions' &&
          pathOnly !== '/api/insert-question' &&
          pathOnly !== '/api/delete-question' &&
          pathOnly !== '/api/moderate-question-comments' &&
          pathOnly !== '/api/run-news-scraper' &&
          pathOnly !== '/api/trigger-scraper' &&
          pathOnly !== '/api/cleanup-news-drafts' &&
          pathOnly !== '/api/generate-social-content' &&
          pathOnly !== '/api/publish-news' &&
          pathOnly !== '/api/image-alternatives'
        ) {
          next();
          return;
        }

        const supabaseUrl =
          envPick.get('SUPABASE_URL') ||
          envPick.get('VITE_SUPABASE_URL') ||
          envPick.get('EXPO_PUBLIC_SUPABASE_URL') ||
          '';
        const serviceKey =
          envPick.get('SUPABASE_SERVICE_ROLE_KEY') ||
          envPick.get('VITE_SUPABASE_ANON_KEY') ||
          envPick.get('EXPO_PUBLIC_SUPABASE_ANON_KEY') ||
          '';
        const strictServiceKey = envPick.get('SUPABASE_SERVICE_ROLE_KEY');
        const anonKey =
          envPick.get('VITE_SUPABASE_ANON_KEY') ||
          envPick.get('EXPO_PUBLIC_SUPABASE_ANON_KEY') ||
          envPick.get('SUPABASE_ANON_KEY') ||
          '';
        const openaiKey = envPick.get('OPENAI_API_KEY') || envPick.get('VITE_OPENAI_API_KEY');
        const anthropicKey = envPick.get('ANTHROPIC_API_KEY');
        const unsplashAccessKey = envPick.get('UNSPLASH_ACCESS_KEY');
        const pexelsApiKey = envPick.get('PEXELS_API_KEY');
        const cronSecret = envPick.get('CRON_SECRET');

        if (req.method === 'OPTIONS') {
          res.statusCode = 204;
          res.setHeader('Access-Control-Allow-Origin', '*');
          res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
          res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
          res.end();
          return;
        }

        if (pathOnly === '/api/suggest-questions') {
          if (req.method !== 'POST') {
            res.statusCode = 405;
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.end(JSON.stringify({ error: 'Method not allowed' }));
            return;
          }
          let target: 'nabiz' | 'arena' = 'nabiz';
          try {
            const bodyText = await readBody(req as IncomingMessage);
            const parsed = bodyText ? (JSON.parse(bodyText) as { target?: string }) : {};
            if (parsed.target === 'arena') target = 'arena';
          } catch {
            res.statusCode = 400;
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.end(JSON.stringify({ error: 'Geçersiz JSON gövdesi.' }));
            return;
          }
          const items = await suggestQuestions(openaiKey, target, {
            supabaseUrl: supabaseUrl || undefined,
            serviceKey: strictServiceKey?.trim() ? strictServiceKey.trim() : undefined,
          });
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.statusCode = 200;
          res.end(JSON.stringify({ items }));
          return;
        }

        if (pathOnly === '/api/insert-question') {
          if (req.method !== 'POST') {
            res.statusCode = 405;
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.end(JSON.stringify({ error: 'Method not allowed' }));
            return;
          }
          if (!strictServiceKey.trim()) {
            console.error(
              '[NABIZ-PANEL] vite.config.ts → /api/insert-question: SUPABASE_SERVICE_ROLE_KEY boş.',
            );
            res.statusCode = 500;
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.end(
              JSON.stringify({
                error:
                  'SUPABASE_SERVICE_ROLE_KEY gerekli (soru ekleme). .env dosyasını arena-dashboard/ veya üst dizine koyun.',
              }),
            );
            return;
          }
          const authHeader = req.headers.authorization;
          const jwt =
            typeof authHeader === 'string' && authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
          let bodyJson: {
            text?: string;
            option_a?: string;
            option_b?: string;
            option_c?: string;
            type?: string;
            category?: string;
          } = {};
          try {
            const bodyText = await readBody(req as IncomingMessage);
            bodyJson = bodyText ? (JSON.parse(bodyText) as typeof bodyJson) : {};
          } catch {
            res.statusCode = 400;
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.end(JSON.stringify({ error: 'Geçersiz JSON gövdesi.' }));
            return;
          }
          const typ = bodyJson.type === 'arena' ? 'arena' : 'nabiz';
          const ins = await insertQuestionByJwt(
            jwt,
            {
              text: String(bodyJson.text ?? ''),
              option_a: String(bodyJson.option_a ?? ''),
              option_b: String(bodyJson.option_b ?? ''),
              option_c: String(bodyJson.option_c ?? ''),
              type: typ,
              category: String(bodyJson.category ?? 'gundem'),
            },
            { supabaseUrl, serviceKey: strictServiceKey },
          );
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          if (!ins.ok) {
            res.statusCode = ins.status;
            res.end(JSON.stringify({ error: ins.error }));
            return;
          }
          res.statusCode = 200;
          res.end(JSON.stringify({ ok: true, id: ins.id }));
          return;
        }

        if (pathOnly === '/api/delete-question') {
          if (req.method !== 'POST') {
            res.statusCode = 405;
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.end(JSON.stringify({ error: 'Method not allowed' }));
            return;
          }
          if (!strictServiceKey.trim()) {
            console.error(
              '[NABIZ-PANEL] vite.config.ts → configureServer middleware → /api/delete-question dalı (yaklaşık satır 120–135): ' +
                'SUPABASE_SERVICE_ROLE_KEY boş. Denenen sıra: process.env → loadEnv(viteRoot) → loadEnv(parent). ' +
                `viteRoot=${envPick.root} | parent=${envPick.parent} | cwd=${process.cwd()}`,
            );
            res.statusCode = 500;
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.end(
              JSON.stringify({
                error:
                  'SUPABASE_SERVICE_ROLE_KEY gerekli (soru silme). Terminalde vite.config.ts satır referansı ve klasör yolları loglandı. .env dosyasını arena-dashboard/ veya bir üst dizine koyun; değişken adı tam olarak SUPABASE_SERVICE_ROLE_KEY olmalı.',
              }),
            );
            return;
          }
          const authHeader = req.headers.authorization;
          const jwt =
            typeof authHeader === 'string' && authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
          let questionId = '';
          try {
            const bodyText = await readBody(req as IncomingMessage);
            const parsed = bodyText ? (JSON.parse(bodyText) as { id?: string }) : {};
            questionId = typeof parsed.id === 'string' ? parsed.id : '';
          } catch {
            res.statusCode = 400;
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.end(JSON.stringify({ error: 'Geçersiz JSON gövdesi.' }));
            return;
          }
          const del = await deleteQuestionById(jwt, questionId, {
            supabaseUrl,
            serviceKey: strictServiceKey,
          });
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          if (!del.ok) {
            res.statusCode = del.status;
            res.end(JSON.stringify({ error: del.error }));
            return;
          }
          res.statusCode = 200;
          res.end(JSON.stringify({ ok: true, id: del.deletedId }));
          return;
        }

        if (pathOnly === '/api/moderate-question-comments') {
          if (req.method !== 'POST') {
            res.statusCode = 405;
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.end(JSON.stringify({ error: 'Method not allowed' }));
            return;
          }
          if (!strictServiceKey.trim()) {
            console.error(
              '[NABIZ-PANEL] vite.config.ts → configureServer middleware → /api/moderate-question-comments dalı (yaklaşık satır 155–170): ' +
                'SUPABASE_SERVICE_ROLE_KEY boş. Aynı .env çözümlemesi delete-question ile paylaşılıyor.',
            );
            res.statusCode = 500;
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.end(
              JSON.stringify({
                error:
                  'SUPABASE_SERVICE_ROLE_KEY gerekli (moderasyon). Detay için geliştirici terminaline bakın (vite.config.ts log).',
              }),
            );
            return;
          }
          const authHeader = req.headers.authorization;
          const jwt =
            typeof authHeader === 'string' && authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
          let bodyJson: { action?: string; ids?: string[] } = {};
          try {
            const bodyText = await readBody(req as IncomingMessage);
            bodyJson = bodyText ? (JSON.parse(bodyText) as { action?: string; ids?: string[] }) : {};
          } catch {
            res.statusCode = 400;
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.end(JSON.stringify({ error: 'Geçersiz JSON gövdesi.' }));
            return;
          }
          const rawAction = bodyJson.action;
          let action: 'delete' | 'spam_true' | 'spam_false';
          if (rawAction === 'spam_true') action = 'spam_true';
          else if (rawAction === 'spam_false') action = 'spam_false';
          else if (rawAction === 'delete') action = 'delete';
          else {
            res.statusCode = 400;
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.end(JSON.stringify({ error: 'action: delete | spam_true | spam_false' }));
            return;
          }
          const mod = await moderateQuestionComments(jwt, { action, ids: bodyJson.ids ?? [] }, {
            supabaseUrl,
            serviceKey: strictServiceKey,
          });
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          if (!mod.ok) {
            res.statusCode = mod.status;
            res.end(JSON.stringify({ error: mod.error }));
            return;
          }
          res.statusCode = 200;
          res.end(JSON.stringify({ ok: true, affected: mod.affected }));
          return;
        }

        if (pathOnly === '/api/run-news-scraper' || pathOnly === '/api/trigger-scraper') {
          if (req.method !== 'POST') {
            res.statusCode = 405;
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.end(JSON.stringify({ error: 'Method not allowed' }));
            return;
          }
          const authHeader = typeof req.headers.authorization === 'string' ? req.headers.authorization : '';
          const jwt = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
          let bodyJson: { limit?: number | string; category?: string } = {};
          try {
            const bodyText = await readBody(req as IncomingMessage);
            bodyJson = bodyText ? (JSON.parse(bodyText) as typeof bodyJson) : {};
          } catch {
            res.statusCode = 400;
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.end(JSON.stringify({ error: 'Geçersiz JSON gövdesi.' }));
            return;
          }
          const limitRaw = bodyJson.limit;
          const limit =
            typeof limitRaw === 'number'
              ? limitRaw
              : typeof limitRaw === 'string'
                ? Number.parseInt(limitRaw, 10)
                : 64;
          const cat =
            typeof bodyJson.category === 'string' && bodyJson.category.trim()
              ? bodyJson.category.trim().toLowerCase()
              : undefined;
          const rr = await runNewsScraper(authHeader, jwt, {
            supabaseUrl,
            serviceKey: strictServiceKey,
            cronSecret: cronSecret || undefined,
          }, limit, { background: false, category: cat });
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          if (!rr.ok) {
            res.statusCode = rr.status;
            res.end(JSON.stringify({ error: rr.error, output: rr.output ?? '' }));
            return;
          }
          const gr = await generateSocialContents(authHeader, jwt, {
            supabaseUrl,
            serviceKey: strictServiceKey,
            cronSecret: cronSecret || undefined,
          }, 96);
          res.statusCode = 200;
          res.end(
            JSON.stringify({
              ok: true,
              output: rr.output,
              social_generated: gr.ok ? gr.generated : 0,
            }),
          );
          return;
        }

        if (pathOnly === '/api/generate-social-content') {
          if (req.method !== 'POST') {
            res.statusCode = 405;
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.end(JSON.stringify({ error: 'Method not allowed' }));
            return;
          }
          const authHeader = typeof req.headers.authorization === 'string' ? req.headers.authorization : '';
          const jwt = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
          let bodyJson: { limit?: number | string } = {};
          try {
            const bodyText = await readBody(req as IncomingMessage);
            bodyJson = bodyText ? (JSON.parse(bodyText) as typeof bodyJson) : {};
          } catch {
            res.statusCode = 400;
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.end(JSON.stringify({ error: 'Geçersiz JSON gövdesi.' }));
            return;
          }
          const limitRaw = bodyJson.limit;
          const limit =
            typeof limitRaw === 'number'
              ? limitRaw
              : typeof limitRaw === 'string'
                ? Number.parseInt(limitRaw, 10)
                : 48;
          const gr = await generateSocialContents(authHeader, jwt, {
            supabaseUrl,
            serviceKey: strictServiceKey,
            cronSecret: cronSecret || undefined,
          }, limit);
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          if (!gr.ok) {
            res.statusCode = gr.status;
            res.end(JSON.stringify({ error: gr.error }));
            return;
          }
          res.statusCode = 200;
          res.end(JSON.stringify({ ok: true, generated: gr.generated }));
          return;
        }

        if (pathOnly === '/api/cleanup-news-drafts') {
          if (req.method !== 'POST') {
            res.statusCode = 405;
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.end(JSON.stringify({ error: 'Method not allowed' }));
            return;
          }
          if (!strictServiceKey.trim()) {
            res.statusCode = 500;
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.end(JSON.stringify({ error: 'SUPABASE_SERVICE_ROLE_KEY gerekli (taslak temizliği).' }));
            return;
          }
          const authHeader = typeof req.headers.authorization === 'string' ? req.headers.authorization : '';
          const jwt = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
          let keepHours = 24;
          let mode: 'hours' | 'today' | 'sweep_1800' = 'today';
          try {
            const bodyText = await readBody(req as IncomingMessage);
            const bodyJson = bodyText
              ? (JSON.parse(bodyText) as { keepHours?: number | string; mode?: string })
              : {};
            const raw = bodyJson.keepHours;
            keepHours =
              typeof raw === 'number' ? raw : typeof raw === 'string' ? Number.parseInt(raw, 10) : 24;
            if (bodyJson.mode === 'hours') mode = 'hours';
            else if (bodyJson.mode === 'sweep_1800') mode = 'sweep_1800';
            else if (bodyJson.mode === 'today') mode = 'today';
          } catch {
            res.statusCode = 400;
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.end(JSON.stringify({ error: 'Geçersiz JSON gövdesi.' }));
            return;
          }
          const rr = await cleanupOldNewsDrafts(authHeader, jwt, {
            supabaseUrl,
            serviceKey: strictServiceKey,
            cronSecret: cronSecret || undefined,
          }, keepHours, mode);
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          if (!rr.ok) {
            res.statusCode = rr.status;
            res.end(JSON.stringify({ error: rr.error }));
            return;
          }
          res.statusCode = 200;
          res.end(JSON.stringify({ ok: true, deleted: rr.deleted }));
          return;
        }

        if (pathOnly === '/api/image-alternatives') {
          if (req.method !== 'POST') {
            res.statusCode = 405;
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.end(JSON.stringify({ error: 'Method not allowed' }));
            return;
          }
          const authHeader = typeof req.headers.authorization === 'string' ? req.headers.authorization : '';
          const jwt = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
          let query = '';
          try {
            const bodyText = await readBody(req as IncomingMessage);
            const parsed = bodyText ? (JSON.parse(bodyText) as { query?: string }) : {};
            query = typeof parsed.query === 'string' ? parsed.query : '';
          } catch {
            res.statusCode = 400;
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.end(JSON.stringify({ error: 'Geçersiz JSON gövdesi.' }));
            return;
          }
          const alt = await runImageAlternativesSearch(jwt, {
            supabaseUrl,
            serviceKey,
            anonKey,
            unsplashAccessKey: unsplashAccessKey || undefined,
            pexelsApiKey: pexelsApiKey || undefined,
          }, query);
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          if (!alt.ok) {
            res.statusCode = alt.status;
            res.end(JSON.stringify({ error: alt.error }));
            return;
          }
          res.statusCode = 200;
          res.end(JSON.stringify({ ok: true, urls: alt.urls }));
          return;
        }

        if (pathOnly === '/api/publish-news') {
          if (req.method !== 'POST') {
            res.statusCode = 405;
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.end(JSON.stringify({ error: 'Method not allowed' }));
            return;
          }
          if (!strictServiceKey.trim()) {
            res.statusCode = 500;
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.end(JSON.stringify({ error: 'SUPABASE_SERVICE_ROLE_KEY gerekli (yayın motoru).' }));
            return;
          }
          const authHeader = typeof req.headers.authorization === 'string' ? req.headers.authorization : '';
          const jwt = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
          let bodyJson: {
            draftId?: string;
            publishedNewsId?: string | null;
            refreshToken?: string | null;
            news?: Record<string, unknown>;
          } = {};
          try {
            const bodyText = await readBody(req as IncomingMessage);
            bodyJson = bodyText ? (JSON.parse(bodyText) as typeof bodyJson) : {};
          } catch {
            res.statusCode = 400;
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.end(JSON.stringify({ error: 'Geçersiz JSON gövdesi.' }));
            return;
          }
          const draftId = typeof bodyJson.draftId === 'string' ? bodyJson.draftId : '';
          const news = bodyJson.news;
          if (!draftId || !news || typeof news.title !== 'string' || typeof news.content !== 'string') {
            res.statusCode = 400;
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.end(JSON.stringify({ error: 'draftId ve news (title, content) gerekli.' }));
            return;
          }
          const pr = await publishNewsDirect(
            jwt,
            { supabaseUrl, serviceKey: strictServiceKey },
            {
              draftId,
              publishedNewsId: bodyJson.publishedNewsId ?? null,
              refreshToken: bodyJson.refreshToken ?? null,
              news: {
                title: news.title,
                summary: typeof news.summary === 'string' || news.summary === null ? (news.summary as string | null) : null,
                content: news.content as string,
                category: String(news.category ?? 'gundem'),
                image_url:
                  typeof news.image_url === 'string' || news.image_url === null
                    ? (news.image_url as string | null)
                    : null,
                is_breaking: Boolean(news.is_breaking),
                show_polling: news.show_polling !== false,
                published_at:
                  typeof news.published_at === 'string' ? news.published_at : new Date().toISOString(),
                source_url:
                  typeof news.source_url === 'string'
                    ? news.source_url
                    : news.source_url === null
                      ? null
                      : undefined,
                app_summary:
                  typeof (news as { app_summary?: unknown }).app_summary === 'string' ||
                  (news as { app_summary?: unknown }).app_summary === null
                    ? ((news as { app_summary?: string | null }).app_summary ?? null)
                    : undefined,
                social_headline:
                  typeof (news as { social_headline?: unknown }).social_headline === 'string' ||
                  (news as { social_headline?: unknown }).social_headline === null
                    ? ((news as { social_headline?: string | null }).social_headline ?? null)
                    : undefined,
              },
            },
          );
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          if (!pr.ok) {
            res.statusCode = pr.status;
            res.end(JSON.stringify({ error: pr.error }));
            return;
          }
          res.statusCode = 200;
          res.end(JSON.stringify({ ok: true, newsId: pr.newsId, draftLinked: pr.draftLinked }));
          return;
        }

        if (req.method !== 'POST') {
          res.statusCode = 405;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(JSON.stringify({ error: 'Method not allowed' }));
          return;
        }

        const authHeader = req.headers.authorization;
        const jwt = typeof authHeader === 'string' && authHeader.startsWith('Bearer ')
          ? authHeader.slice(7)
          : null;

        let rawText = '';
        try {
          const bodyText = await readBody(req as IncomingMessage);
          const parsed = bodyText ? JSON.parse(bodyText) : {};
          rawText = typeof parsed.rawText === 'string' ? parsed.rawText : '';
        } catch {
          res.statusCode = 400;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(JSON.stringify({ error: 'Geçersiz JSON gövdesi.' }));
          return;
        }

        if (!openaiKey?.trim() && !anthropicKey?.trim()) {
          res.statusCode = 503;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(
            JSON.stringify({
              error:
                'OPENAI_API_KEY veya ANTHROPIC_API_KEY yok; pırlanta özet motoru çalışmıyor. .env dosyasını güncelleyin.',
            }),
          );
          return;
        }

        if (!strictServiceKey?.trim()) {
          res.statusCode = 500;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(
            JSON.stringify({
              error:
                'SUPABASE_SERVICE_ROLE_KEY zorunlu (AI oturum doğrulama). arena-dashboard/.env veya monorepo kök .env içine ekleyin.',
            }),
          );
          return;
        }

        const result = await runAiEditorial(rawText, jwt ?? '', {
          supabaseUrl,
          serviceKey: strictServiceKey,
          anonKey,
          openaiKey,
          anthropicKey: anthropicKey || '',
          unsplashAccessKey: unsplashAccessKey || undefined,
          pexelsApiKey: pexelsApiKey || undefined,
        });

        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        if (!result.ok) {
          res.statusCode = result.status;
          res.end(JSON.stringify({ error: result.error }));
          return;
        }
        res.statusCode = 200;
        res.end(
          JSON.stringify({
            title: result.title,
            summary: result.summary,
            body: result.body,
            appSummary: result.appSummary,
            socialHeadline: result.socialHeadline,
            ...(result.imageUrl != null && result.imageUrl !== ''
              ? { imageUrl: result.imageUrl }
              : {}),
            ...(Array.isArray(result.imageAlternatives) ? { imageAlternatives: result.imageAlternatives } : {}),
          }),
        );
  }

  return {
    name: 'ai-editorial-dev-api',
    configureServer: attachPanelApiMiddleware,
    configurePreviewServer: attachPanelApiMiddleware,
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const supa = (env.SUPABASE_URL || env.VITE_SUPABASE_URL || '').replace(/\/$/, '');
  return {
  plugins: [react(), aiEditorialDevMiddleware()],
  server: {
    port: 5175,
    strictPort: true,
    host: true,
    hmr: { overlay: true, timeout: 120 },
    watch: { usePolling: true, interval: 100 },
    proxy: {
      '/api/proxy': {
        target: supa,
        changeOrigin: true,
        secure: false,
        rewrite: (p) => p.replace(/^\/api\/proxy\/?/, '/'),
      },
      '/supabase-rest': {
        target: supa,
        changeOrigin: true,
        secure: false,
        rewrite: (p) => p.replace(/^\/supabase-rest/, '/rest/v1'),
      },
      '/supabase-auth': {
        target: supa,
        changeOrigin: true,
        secure: false,
        rewrite: (p) => p.replace(/^\/supabase-auth/, '/auth/v1'),
      },
    },
  },
  build: { outDir: 'dist', sourcemap: true },
};
});
