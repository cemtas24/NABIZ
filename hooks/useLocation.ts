import { useState, useEffect } from 'react';
import * as Location from 'expo-location';
import { publishPlaceLine } from '../lib/publishTurkish';

export interface LocationState {
  lat: number | null;
  lon: number | null;
  granted: boolean;
  loading: boolean;
  /** İlçe, il — reverse geocode; izin yoksa null */
  placeLabel: string | null;
  /** Mahalle / ilçe satırı (ör. Alibeyköy) */
  placeLine1: string | null;
  /** İlçe / il satırı (ör. Eyüpsultan) */
  placeLine2: string | null;
}

export function useLocation(): LocationState {
  const [state, setState] = useState<LocationState>({
    lat: null,
    lon: null,
    granted: false,
    loading: true,
    placeLabel: null,
    placeLine1: null,
    placeLine2: null,
  });

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (!mounted) return;
        if (status !== 'granted') {
          setState({
            lat: null,
            lon: null,
            granted: false,
            loading: false,
            placeLabel: null,
            placeLine1: null,
            placeLine2: null,
          });
          return;
        }
        const loc = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
        });
        if (!mounted) return;
        let placeLabel: string | null = null;
        let placeLine1: string | null = null;
        let placeLine2: string | null = null;
        try {
          const geo = await Location.reverseGeocodeAsync({
            latitude: loc.coords.latitude,
            longitude: loc.coords.longitude,
          });
          if (geo?.length) {
            const g = geo[0];
            const district = g.district?.trim() ? publishPlaceLine(g.district) : '';
            const sub = g.subregion?.trim() ? publishPlaceLine(String(g.subregion)) : '';
            const cityLine = g.city?.trim() ? publishPlaceLine(String(g.city)) : '';
            if (district && sub) {
              placeLine1 = district;
              placeLine2 = sub;
              placeLabel = `${district}, ${sub}`;
            } else if (district && cityLine) {
              placeLine1 = district;
              placeLine2 = cityLine;
              placeLabel = `${district}, ${cityLine}`;
            } else if (district) {
              placeLine1 = district;
              placeLabel = district;
            } else if (sub && cityLine) {
              placeLine1 = sub;
              placeLine2 = cityLine;
              placeLabel = `${sub}, ${cityLine}`;
            } else if (cityLine) {
              placeLine1 = cityLine;
              placeLabel = cityLine;
            } else if (sub) {
              placeLine1 = sub;
              placeLabel = sub;
            } else {
              placeLabel = null;
            }
          }
        } catch {
          placeLabel = null;
          placeLine1 = null;
          placeLine2 = null;
        }
        setState({
          lat: loc.coords.latitude,
          lon: loc.coords.longitude,
          granted: true,
          loading: false,
          placeLabel,
          placeLine1,
          placeLine2,
        });
      } catch {
        if (mounted)
          setState({
            lat: null,
            lon: null,
            granted: false,
            loading: false,
            placeLabel: null,
            placeLine1: null,
            placeLine2: null,
          });
      }
    })();
    return () => { mounted = false; };
  }, []);

  return state;
}
