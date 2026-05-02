import { useEffect } from 'react';
import { View, StyleSheet } from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withRepeat,
  withTiming,
  Easing,
  interpolate,
} from 'react-native-reanimated';
import { Colors } from '../constants/design';

/**
 * Bundle tarzı geometrik preloader — dönen daire yok, Nabız çizgisi nabız atar.
 * `onLight`: açık zemin üzerinde (ör. beyaz buton).
 */
export default function NabizLoader({
  size = 40,
  tone = 'onDark',
}: {
  size?: number;
  tone?: 'onDark' | 'onLight';
}) {
  const phase = useSharedValue(0);

  useEffect(() => {
    phase.value = withRepeat(
      withTiming(1, { duration: 1200, easing: Easing.inOut(Easing.ease) }),
      -1,
      false,
    );
  }, []);

  const beat1 = useAnimatedStyle(() => ({
    transform: [{ scaleY: interpolate(phase.value, [0, 0.14, 0.24, 1], [0.3, 1.9, 0.45, 0.3]) }],
    opacity: interpolate(phase.value, [0, 0.1, 0.3, 1], [0.45, 1, 0.55, 0.45]),
  }));
  const beat2 = useAnimatedStyle(() => ({
    transform: [{ scaleY: interpolate(phase.value, [0, 0.36, 0.48, 1], [0.3, 1.4, 0.4, 0.3]) }],
    opacity: interpolate(phase.value, [0, 0.28, 0.52, 1], [0.35, 0.95, 0.5, 0.35]),
  }));
  const scanStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: interpolate(phase.value, [0, 1], [-size * 0.55, size * 0.55]) }],
    opacity: interpolate(phase.value, [0, 0.12, 0.78, 1], [0.15, 1, 0.9, 0.15]),
  }));

  const barColor = tone === 'onLight' ? Colors.black : Colors.white;

  return (
    <View style={[styles.wrap, { width: size, height: size * 0.38 }]}>
      <View style={[styles.rail, { width: size, borderColor: `${barColor}22` }]}>
        <Animated.View style={[styles.beat, { left: size * 0.26, backgroundColor: barColor }, beat1]} />
        <Animated.View style={[styles.beat, { left: size * 0.52, backgroundColor: barColor }, beat2]} />
        <Animated.View style={[styles.scan, { backgroundColor: barColor }, scanStyle]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  rail: {
    height: 3,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    position: 'relative',
    overflow: 'hidden',
  },
  beat: {
    position: 'absolute',
    bottom: -4,
    width: 2,
    height: 14,
  },
  scan: {
    position: 'absolute',
    bottom: -3,
    height: 2,
    width: 9,
    borderRadius: 99,
  },
});
