import { db } from './client';
import { logApiError } from './client';

export interface WeatherData {
  city: string;
  temp: number;
  feels_like: number;
  description: string;
  icon: string;
  humidity: number;
  wind_speed: number;
  /** Edge `weather` yanıtı — canlı veya yedek */
  _source?: 'open-meteo' | 'fallback';
}

const LOCAL_FALLBACK: WeatherData = {
  city: '',
  temp: 0,
  feels_like: 0,
  description: 'Bos',
  icon: '02d',
  humidity: 0,
  wind_speed: 0,
  _source: 'fallback',
};

export async function fetchWeather(lat: number, lon: number): Promise<WeatherData | null> {
  try {
    try {
      const { data, error } = await db.functions.invoke('weather', {
        body: { lat, lon },
      });
      if (error) throw error;
      const row = data as WeatherData & { error?: string };
      if (row && typeof row.city === 'string' && typeof row.temp === 'number') {
        return row;
      }
      return LOCAL_FALLBACK;
    } catch {
      return LOCAL_FALLBACK;
    }
  } catch (e) {
    logApiError('weather.fetchWeather', e);
    return LOCAL_FALLBACK;
  }
}
