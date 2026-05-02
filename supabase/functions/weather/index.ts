// Edge Function: Open-Meteo proxy + güvenli fallback.
import { serve } from 'https://deno.land/std@0.177.0/http/server.ts';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-apikey, x-client-info, content-type',
};

export type WeatherPayload = {
  city: string;
  temp: number;
  feels_like: number;
  description: string;
  icon: string;
  humidity: number;
  wind_speed: number;
  _source?: 'open-meteo' | 'fallback';
};

function fallbackPayload(lat: number, lon: number, reason: string): WeatherPayload {
  const label = Number.isFinite(lat) && Number.isFinite(lon)
    ? `Konum (${lat.toFixed(1)}°, ${lon.toFixed(1)}°)`
    : 'Türkiye';
  return {
    city: label,
    temp: 19,
    feels_like: 18,
    description: `Canlı hava servisi şu an kullanılamıyor (${reason}). Tahmini gösterim.`,
    icon: '02d',
    humidity: 58,
    wind_speed: 4,
    _source: 'fallback',
  };
}

function jsonResponse(body: WeatherPayload, status = 200, extra: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json', ...extra },
  });
}

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });

  let lat = NaN;
  let lon = NaN;

  try {
    let rawBody: unknown = {};
    try {
      rawBody = await req.json();
    } catch {
      return jsonResponse(fallbackPayload(41, 29, 'geçersiz JSON'), 200, {
        'X-Weather-Source': 'fallback',
        'X-Weather-Reason': 'json_parse',
      });
    }

    const b = rawBody as { lat?: unknown; lon?: unknown };
    lat = Number(b.lat);
    lon = Number(b.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
      return jsonResponse(fallbackPayload(41, 29, 'lat/lon eksik'), 200, {
        'X-Weather-Source': 'fallback',
        'X-Weather-Reason': 'missing_coords',
      });
    }

    const url =
      `https://api.open-meteo.com/v1/forecast` +
      `?lat=${encodeURIComponent(String(lat))}&lon=${encodeURIComponent(String(lon))}` +
      `&current=temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code` +
      `&timezone=Europe/Istanbul`;

    let res: Response;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 12_000);
    try {
      res = await fetch(url, { signal: ctrl.signal });
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'fetch_timeout';
      return jsonResponse(fallbackPayload(lat, lon, msg), 200, {
        'X-Weather-Source': 'fallback',
        'X-Weather-Reason': 'fetch_failed',
      });
    } finally {
      clearTimeout(timer);
    }

    let raw: Record<string, unknown>;
    try {
      raw = await res.json() as Record<string, unknown>;
    } catch {
      return jsonResponse(fallbackPayload(lat, lon, 'Open-Meteo yanıtı JSON değil'), 200, {
        'X-Weather-Source': 'fallback',
        'X-Weather-Reason': 'invalid_json',
      });
    }

    if (!res.ok) {
      const errMsg = String(raw.message ?? raw.status ?? `HTTP_${res.status}`);
      return jsonPayloadFromWeatherError(lat, lon, errMsg);
    }

    const current = raw.current as Record<string, unknown> | undefined;
    if (!current) {
      return jsonResponse(fallbackPayload(lat, lon, 'Open-Meteo şeması eksik'), 200, {
        'X-Weather-Source': 'fallback',
        'X-Weather-Reason': 'schema',
      });
    }

    const payload: WeatherPayload = {
      city: 'Konum',
      temp: Math.round(Number(current.temperature_2m ?? 0)),
      feels_like: Math.round(Number(current.temperature_2m ?? 0)),
      description: `Kod ${String(current.weather_code ?? '--')}`,
      icon: '02d',
      humidity: Math.round(Number(current.relative_humidity_2m ?? 0)),
      wind_speed: Math.round(Number(current.wind_speed_10m ?? 0)),
      _source: 'open-meteo',
    };

    return jsonResponse(payload, 200, { 'X-Weather-Source': 'open-meteo' });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return jsonResponse(fallbackPayload(Number.isFinite(lat) ? lat : 41, Number.isFinite(lon) ? lon : 29, msg), 200, {
      'X-Weather-Source': 'fallback',
      'X-Weather-Reason': 'uncaught',
    });
  }
});

function jsonPayloadFromWeatherError(lat: number, lon: number, message: string) {
  return jsonResponse(fallbackPayload(lat, lon, message), 200, {
    'X-Weather-Source': 'fallback',
    'X-Weather-Reason': 'provider_error',
  });
}
