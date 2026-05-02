import { View, Text, TouchableOpacity, StyleSheet, Animated } from 'react-native';
import { useEffect, useRef } from 'react';
import { Colors, Fonts, Spacing, Radius } from '../constants/design';
import { queryClient } from '../lib/queryClient';

interface Props {
  onRetry?: () => void;
}

export default function OfflineScreen({ onRetry }: Props) {
  const pulse = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 0.5, duration: 800, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 1, duration: 800, useNativeDriver: true }),
      ])
    ).start();
  }, [pulse]);

  const handleRetry = () => {
    queryClient.invalidateQueries();
    onRetry?.();
  };

  return (
    <View style={styles.container}>
      <Animated.Text style={[styles.icon, { opacity: pulse }]}>📡</Animated.Text>
      <Text style={styles.title}>Bağlantı Yok</Text>
      <Text style={styles.desc}>
        İnternet bağlantın kesildi. Lütfen bağlantını kontrol et.
      </Text>
      <TouchableOpacity style={styles.btn} onPress={handleRetry} activeOpacity={0.8}>
        <Text style={styles.btnText}>Tekrar Dene</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.bg,
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.xl,
    gap: Spacing.lg,
  },
  icon: { fontSize: 64 },
  title: {
    fontFamily: Fonts.heading,
    fontSize: 26,
    color: Colors.text,
    textAlign: 'center',
  },
  desc: {
    fontFamily: Fonts.body,
    fontSize: 15,
    color: Colors.muted,
    textAlign: 'center',
    lineHeight: 24,
  },
  btn: {
    backgroundColor: Colors.red,
    paddingVertical: 14,
    paddingHorizontal: 40,
    borderRadius: Radius.full,
    marginTop: Spacing.md,
  },
  btnText: {
    fontFamily: Fonts.bodyBold,
    fontSize: 16,
    color: Colors.white,
  },
});
