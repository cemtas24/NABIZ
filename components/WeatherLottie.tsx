import { StyleSheet, View } from 'react-native';
import WeatherSvgFallback from './WeatherSvgFallback';

export type WeatherLottieVariant = 'sun' | 'cloud' | 'rain' | 'snow' | 'suncloud' | 'wind';

export function weatherVariantFromIcon(icon: string): WeatherLottieVariant {
  const i = icon.slice(0, 3);
  if (i === '01d' || i === '01n') return 'sun';
  if (i === '02d' || i === '02n') return 'suncloud';
  if (i === '50d' || i === '50n') return 'wind';
  if (i === '13d' || i === '13n') return 'snow';
  if (i === '09d' || i === '09n' || i === '10d' || i === '10n') return 'rain';
  return 'cloud';
}

export default function WeatherLottie({ variant }: { variant: WeatherLottieVariant }) {
  return (
    <View style={styles.wrap}>
      <WeatherSvgFallback variant={variant} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { width: 28, height: 28, alignItems: 'center', justifyContent: 'center' },
});
