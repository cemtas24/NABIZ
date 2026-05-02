import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Platform, StyleSheet, Text, View } from 'react-native';
import { BlurView } from 'expo-blur';
import { useLocation } from '../hooks/useLocation';
import { useWeather } from '../hooks/useWeather';
import { fetchWeather, type WeatherData } from '../api/weather';
import { Fonts, Shape, Typography } from '../constants/design';
import { publishPlaceLine } from '../lib/publishTurkish';
import WeatherLottie, { weatherVariantFromIcon } from './WeatherLottie';

const CITIES: Array<{ name: string; lat: number; lon: number }> = [
  { name: 'İstanbul', lat: 41.0082, lon: 28.9784 },
  { name: 'Ankara', lat: 39.9334, lon: 32.8597 },
  { name: 'İzmir', lat: 38.4237, lon: 27.1428 },
];

function isGenericWeatherCity(name: string): boolean {
  return /türkiye|turkiye|şehirler|sehirler|country/i.test(name);
}

/** Sıcaklık: yumuşak serif + küçük °C (konum satırlarıyla ortalanır). */
function DegBlock({ value, centered }: { value: string; centered?: boolean }) {
  if (value === '—') {
    return <Text style={[styles.degDash, centered && styles.degDashCenter]}>—</Text>;
  }
  const num = value.replace(/[°\u00B0]\s*C?$/i, '').trim();
  return (
    <View style={[styles.degRow, centered && styles.degRowCenter]}>
      <Text style={styles.degNum}>{num}</Text>
      <Text style={styles.degUnit}>°C</Text>
    </View>
  );
}

export default function WeatherCard() {
  const { lat, lon, granted, loading: locLoading, placeLabel, placeLine1, placeLine2 } = useLocation();
  const { data: weather, isLoading: wxLoading, isFetching } = useWeather(lat, lon);
  const [cityWeather, setCityWeather] = useState<WeatherData[]>([]);
  const [cityIdx, setCityIdx] = useState(0);
  const fade = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    let active = true;
    const loadCities = async () => {
      const rows = await Promise.all(CITIES.map((city) => fetchWeather(city.lat, city.lon)));
      if (!active) return;
      const normalized: WeatherData[] = rows
        .map((r, i) => (r ? { ...r, city: CITIES[i].name } : null))
        .filter((v): v is WeatherData => v !== null);
      setCityWeather(normalized);
    };
    loadCities();
    const interval = setInterval(loadCities, 8 * 60_000);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, []);

  useEffect(() => {
    if (cityWeather.length <= 1) return;
    const t = setInterval(() => {
      Animated.timing(fade, { toValue: 0.12, duration: 200, useNativeDriver: true }).start(({ finished }) => {
        if (!finished) return;
        setCityIdx((i) => (i + 1) % cityWeather.length);
        Animated.timing(fade, { toValue: 1, duration: 240, useNativeDriver: true }).start();
      });
    }, 3400);
    return () => clearInterval(t);
  }, [cityWeather.length, fade]);

  const rotatingCity = useMemo(
    () => (cityWeather.length ? cityWeather[cityIdx % cityWeather.length] : null),
    [cityWeather, cityIdx],
  );

  const placeFromApi =
    weather?.city?.trim() && !isGenericWeatherCity(weather.city) ? publishPlaceLine(weather.city) : '';

  const resolvedPlace = useMemo(() => {
    if (placeLine1?.trim()) return publishPlaceLine(placeLine1);
    if (placeLabel?.trim()) return publishPlaceLine(placeLabel);
    if (granted && placeFromApi) return placeFromApi;
    return 'Konum kapalı';
  }, [placeLabel, placeLine1, granted, placeFromApi]);

  const resolvedPlaceSub = useMemo(() => {
    if (placeLine2?.trim()) return publishPlaceLine(placeLine2);
    return '';
  }, [placeLine2]);

  const localTemp = useMemo(() => {
    if (locLoading || wxLoading || isFetching) return '—';
    if (!granted) return '—';
    if (typeof weather?.temp === 'number') return `${weather.temp}\u00B0`;
    return '—';
  }, [granted, isFetching, locLoading, weather?.temp, wxLoading]);

  const rotatingCityName = useMemo(() => {
    if (!rotatingCity) return 'İstanbul';
    return publishPlaceLine(rotatingCity.city ?? '');
  }, [rotatingCity]);

  const rotatingTemp = useMemo(() => {
    if (!rotatingCity) return '—';
    if (typeof rotatingCity.temp === 'number') return `${rotatingCity.temp}\u00B0`;
    return '—';
  }, [rotatingCity]);

  const localVariant = weatherVariantFromIcon(weather?.icon ?? '02d');
  const rotatingVariant = weatherVariantFromIcon(rotatingCity?.icon ?? '02d');

  const inner = (
    <View style={styles.panel}>
      <View style={styles.half}>
        <View style={styles.wxRow}>
          <WeatherLottie variant={localVariant} />
          <View style={[styles.textCol, styles.textColStack]}>
            <Text style={styles.placeTop} numberOfLines={2}>
              {resolvedPlace}
            </Text>
            {resolvedPlaceSub ? (
              <Text style={styles.placeSubCenter} numberOfLines={2}>
                {resolvedPlaceSub}
              </Text>
            ) : null}
            <View style={styles.degAnchor}>
              <DegBlock value={localTemp} centered />
            </View>
          </View>
        </View>
      </View>
      <View style={styles.half}>
        <Animated.View style={[styles.wxRow, styles.halfStretch, { opacity: fade }]}>
          <WeatherLottie variant={rotatingVariant} />
          <View style={[styles.textCol, styles.textColStack]}>
            <Text style={styles.cityNameCenter} numberOfLines={2}>
              {rotatingCityName}
            </Text>
            <View style={styles.degAnchor}>
              <DegBlock value={rotatingTemp} centered />
            </View>
          </View>
        </Animated.View>
      </View>
    </View>
  );

  const shellStyle = [styles.shell, Shape.pill];
  if (Platform.OS === 'web') return <View style={[shellStyle, styles.fallback]}>{inner}</View>;
  return (
    <BlurView intensity={20} tint="dark" style={shellStyle}>
      {inner}
    </BlurView>
  );
}

const styles = StyleSheet.create({
  shell: {
    marginHorizontal: 20,
    marginBottom: 8,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(220,228,238,0.24)',
    backgroundColor: 'rgba(8,10,14,0.55)',
    borderRadius: 50,
  },
  fallback: { backgroundColor: 'rgba(8,10,14,0.65)' },
  panel: {
    flexDirection: 'row',
    alignItems: 'stretch',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 10,
    minHeight: 58,
    gap: 10,
  },
  half: { flex: 1, minWidth: 0 },
  halfStretch: { flex: 1, minWidth: 0 },
  wxRow: { flexDirection: 'row', alignItems: 'center', gap: 8, minWidth: 0 },
  textCol: { flex: 1, minWidth: 0, justifyContent: 'center', gap: 2 },
  /** Konum + sıcaklık dikey yığın, yarıda ortalanır */
  textColStack: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    paddingVertical: 2,
  },
  placeTop: {
    ...Typography.weatherCapsule,
    fontFamily: Fonts.serifMedium,
    fontSize: 11,
    color: '#FFFFFF',
    letterSpacing: -0.28,
    textAlign: 'center',
    width: '100%',
  },
  placeSubCenter: {
    ...Typography.weatherCapsule,
    fontFamily: Fonts.body,
    fontSize: 9,
    color: 'rgba(200,208,218,0.88)',
    textAlign: 'center',
    width: '100%',
    marginTop: 1,
  },
  cityNameCenter: {
    ...Typography.weatherCapsule,
    fontFamily: Fonts.serifMedium,
    fontSize: 11,
    color: '#FFFFFF',
    letterSpacing: -0.28,
    textAlign: 'center',
    width: '100%',
  },
  degAnchor: { marginTop: 4, alignItems: 'center', width: '100%' },
  degRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'flex-end',
    minWidth: 44,
  },
  degRowCenter: { justifyContent: 'center', width: '100%' },
  degNum: {
    fontFamily: Fonts.serifMedium,
    fontSize: 15,
    letterSpacing: -0.4,
    color: '#FFFFFF',
    fontVariant: ['tabular-nums'],
  },
  degUnit: {
    fontFamily: Fonts.body,
    fontSize: 9,
    letterSpacing: 0.15,
    color: 'rgba(200,208,218,0.88)',
    marginLeft: 2,
  },
  degDash: {
    fontFamily: Fonts.serifMedium,
    fontSize: 14,
    color: 'rgba(200,208,218,0.75)',
    minWidth: 44,
    textAlign: 'right',
  },
  degDashCenter: { textAlign: 'center', alignSelf: 'center', width: '100%' },
});
