import { useQuery } from '@tanstack/react-query';
import { fetchWeather, WeatherData } from '../api/weather';

export function useWeather(lat: number | null, lon: number | null) {
  return useQuery<WeatherData | null>({
    queryKey: ['weather', lat, lon],
    queryFn: async () => {
      if (lat == null || lon == null) return null;
      try {
        return await fetchWeather(lat, lon);
      } catch {
        return null;
      }
    },
    enabled: lat != null && lon != null,
    staleTime: 10 * 60 * 1000,
    gcTime: 30 * 60 * 1000,
    retry: false,
    throwOnError: false,
  });
}
