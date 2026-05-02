import { useState, useRef } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Animated } from 'react-native';
import { Colors, Fonts, Spacing, Radius, Letter } from '../constants/design';
import type { StockGame } from '../api/stockGame';
import LiveDot from './ui/LiveDot';

interface Props {
  game: StockGame;
  userPrediction: 'up' | 'down' | null;
  onPredict: (gameId: string, prediction: 'up' | 'down') => void;
  disabled?: boolean;
}

function formatPrice(price: number): string {
  if (price >= 1000) return price.toLocaleString('tr-TR', { maximumFractionDigits: 0 });
  return price.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export default function StockGameCard({ game, userPrediction, onPredict, disabled }: Props) {
  const [localPred, setLocalPred] = useState<'up' | 'down' | null>(userPrediction);
  const fadeAnim = useRef(new Animated.Value(0)).current;

  const handlePredict = (pred: 'up' | 'down') => {
    if (localPred || disabled) return;
    setLocalPred(pred);
    Animated.timing(fadeAnim, { toValue: 1, duration: 400, useNativeDriver: true }).start();
    onPredict(game.id, pred);
  };

  const isResolved = game.result != null;
  const isCorrect = isResolved && localPred === game.result;

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <Text style={styles.symbol}>{game.display_name}</Text>
          <View style={styles.liveBadge}>
            {!isResolved && <LiveDot color={Colors.green} size={6} />}
            <Text style={[styles.liveText, isResolved && { color: Colors.dim }]}>
              {isResolved ? 'Sonuçlandı' : 'Canlı'}
            </Text>
          </View>
        </View>
        <View style={styles.priceBox}>
          <Text style={styles.price}>{formatPrice(game.ref_price)}</Text>
          {isResolved && game.close_price && (
            <Text style={[
              styles.closedPrice,
              { color: game.result === 'up' ? Colors.green : Colors.red },
            ]}>
              {formatPrice(game.close_price)}
              {' '}{game.result === 'up' ? '↑' : '↓'}
            </Text>
          )}
        </View>
      </View>

      {!localPred && !isResolved ? (
        <View style={styles.buttons}>
          <TouchableOpacity
            style={[styles.btn, styles.btnUp]}
            onPress={() => handlePredict('up')}
            activeOpacity={0.75}
          >
            <Text style={styles.arrow}>↑</Text>
            <Text style={[styles.btnText, { color: Colors.green }]}>Yükselir</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.btn, styles.btnDown]}
            onPress={() => handlePredict('down')}
            activeOpacity={0.75}
          >
            <Text style={styles.arrow}>↓</Text>
            <Text style={[styles.btnText, { color: Colors.red }]}>Düşer</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <Animated.View style={[styles.resultRow, { opacity: localPred ? 1 : fadeAnim }]}>
          <View style={[
            styles.predBadge,
            localPred === 'up' ? styles.predUp : styles.predDown,
            isCorrect && styles.predCorrect,
          ]}>
            <Text style={[styles.predText, { color: localPred === 'up' ? Colors.green : Colors.red }]}>
              {localPred === 'up' ? '↑ Yükselir' : '↓ Düşer'} tahmininde bulundun
            </Text>
          </View>
          {isResolved && (
            <Text style={[styles.resultLabel, { color: isCorrect ? Colors.green : Colors.red }]}>
              {isCorrect ? '✓ Doğru! +30 puan' : '✗ Yanlış tahmin'}
            </Text>
          )}
        </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: Colors.surface2,
    borderWidth: 0.5,
    borderColor: Colors.border,
    borderRadius: Radius.xl,
    padding: Spacing.lg,
    gap: Spacing.md,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerLeft: { gap: 4 },
  symbol: { fontFamily: Fonts.bodyBold, fontSize: 15, color: Colors.text },
  liveBadge: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  liveText: { fontFamily: Fonts.body, fontSize: 11, color: Colors.green },
  priceBox: { alignItems: 'flex-end', gap: 2 },
  price: { fontFamily: Fonts.logo, fontSize: 22, color: Colors.text, letterSpacing: Letter.logo },
  closedPrice: { fontFamily: Fonts.bodyBold, fontSize: 13 },
  buttons: { flexDirection: 'row', gap: Spacing.sm },
  btn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    borderRadius: Radius.md,
    borderWidth: 0.5,
  },
  btnUp: {
    backgroundColor: `${Colors.green}12`,
    borderColor: `${Colors.green}40`,
  },
  btnDown: {
    backgroundColor: `${Colors.red}12`,
    borderColor: `${Colors.red}40`,
  },
  arrow: { fontSize: 16, color: Colors.text },
  btnText: { fontFamily: Fonts.bodyBold, fontSize: 14 },
  resultRow: { gap: Spacing.xs },
  predBadge: {
    paddingHorizontal: Spacing.md,
    paddingVertical: 8,
    borderRadius: Radius.md,
    borderWidth: 0.5,
  },
  predUp: { backgroundColor: `${Colors.green}10`, borderColor: `${Colors.green}30` },
  predDown: { backgroundColor: `${Colors.red}10`, borderColor: `${Colors.red}30` },
  predCorrect: { borderWidth: 1 },
  predText: { fontFamily: Fonts.bodyMedium, fontSize: 13 },
  resultLabel: { fontFamily: Fonts.bodyBold, fontSize: 13, textAlign: 'right' },
});
