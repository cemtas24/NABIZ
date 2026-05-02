import type { VercelRequest, VercelResponse } from '@vercel/node';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const supabaseUrl = (process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL ?? '').trim().replace(/\/$/, '');
  if (!supabaseUrl) return res.status(500).json({ error: 'SUPABASE_URL eksik' });
  const tail = Array.isArray(req.query.path) ? req.query.path.join('/') : String(req.query.path ?? '');
  const target = `${supabaseUrl}/${tail}`;
  const method = req.method ?? 'GET';
  const headers: Record<string, string> = {};
  for (const [k, v] of Object.entries(req.headers)) {
    if (!v) continue;
    if (Array.isArray(v)) headers[k] = v.join(', ');
    else headers[k] = v;
  }
  const body =
    method === 'GET' || method === 'HEAD'
      ? undefined
      : typeof req.body === 'string'
        ? req.body
        : JSON.stringify(req.body ?? {});
  const r = await fetch(target, { method, headers, body });
  const text = await r.text();
  res.status(r.status);
  const ctype = r.headers.get('content-type');
  if (ctype) res.setHeader('Content-Type', ctype);
  return res.send(text);
}

