import { useEffect, useRef } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View, Image } from 'react-native';

type Props = {
  canAnimate: boolean;
  onDone: () => void;
};

export default function XStyleSplash({ canAnimate, onDone }: Props) {
  const scale = useRef(new Animated.Value(1)).current;
  const opacity = useRef(new Animated.Value(1)).current;
  const running = useRef(false);

  const run = () => {
    if (!canAnimate || running.current) return;
    running.current = true;
    Animated.sequence([
      Animated.timing(scale, {
        toValue: 1.18,
        duration: 220,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
      Animated.parallel([
        Animated.timing(scale, {
          toValue: 6.4,
          duration: 580,
          easing: Easing.inOut(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 0,
          duration: 520,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
      ]),
    ]).start(() => onDone());
  };

  useEffect(() => {
    // Veri hazırsa kullanıcı dokunuşu beklenir (X-style).
  }, [canAnimate]);

  return (
    <Pressable style={styles.root} onPressIn={run}>
      <Animated.View style={{ opacity, transform: [{ scale }] }}>
        <View style={styles.logoWrap}>
          <Image source={require('../assets/branding/image_f27d1e.png')} style={styles.logo} resizeMode="contain" />
        </View>
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#000',
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoWrap: {
    width: 280,
    height: 180,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logo: {
    width: 260,
    height: 140,
  },
});
