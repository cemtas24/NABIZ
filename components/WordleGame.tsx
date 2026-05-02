import { useState, useEffect } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, Alert,
} from 'react-native';
import { useGameStore } from '../stores/gameStore';
import { useAuthStore } from '../stores/authStore';
import { saveWordleResult } from '../lib/supabase';
import { Colors, Fonts, Radius, Spacing } from '../constants/design';
import { requireMemberOrWelcome } from '../lib/gateAuth';

const TURKISH_KEYBOARD = [
  ['E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P', 'Ğ', 'Ü'],
  ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L', 'Ş', 'İ'],
  ['Z', 'X', 'C', 'V', 'B', 'N', 'M', 'Ö', 'Ç'],
];

const STATUS_COLORS = {
  correct: '#30D158',
  present: '#FFD60A',
  absent: '#3a3a3e',
  empty: 'rgba(255,255,255,0.06)',
};

type Props = {
  /** Misafir veya üye fark etmeksizin oynanabilsin (Oyunlar sekmesi için). */
  allowWithoutMember?: boolean;
};

export default function WordleGame({ allowWithoutMember = false }: Props) {
  const {
    wordleGame,
    wordleGuesses,
    wordleStatuses,
    wordleSolved,
    wordleFinished,
    makeGuess,
  } = useGameStore();
  const { user } = useAuthStore();
  const [currentInput, setCurrentInput] = useState('');

  useEffect(() => {
    if (wordleFinished && user && wordleGame) {
      saveWordleResult(user.id, wordleGame.date, wordleGuesses.length, wordleSolved).catch(() => {});
    }
  }, [wordleFinished]);

  const handleKey = (key: string) => {
    if (wordleFinished) return;
    if (key === '⌫') {
      setCurrentInput((prev) => prev.slice(0, -1));
      return;
    }
    if (!allowWithoutMember && !requireMemberOrWelcome()) return;
    if (key === '↵') {
      submitGuess();
      return;
    }
    if (currentInput.length < 5) {
      setCurrentInput((prev) => prev + key);
    }
  };

  const submitGuess = async () => {
    if (currentInput.length !== 5) {
      Alert.alert('', '5 harfli bir kelime girin');
      return;
    }
    makeGuess(currentInput);
    setCurrentInput('');
  };

  const getKeyColor = (key: string): string => {
    let color: string = STATUS_COLORS.absent;
    for (let r = 0; r < wordleGuesses.length; r++) {
      const guess = wordleGuesses[r];
      const statuses = wordleStatuses[r];
      for (let c = 0; c < guess.length; c++) {
        if (guess[c] === key) {
          if (statuses[c] === 'correct') return STATUS_COLORS.correct;
          if (statuses[c] === 'present' && color !== STATUS_COLORS.correct) color = STATUS_COLORS.present;
          if (statuses[c] === 'absent' && color === STATUS_COLORS.absent) color = Colors.muted;
        }
      }
    }
    return color;
  };

  const renderGrid = () => {
    const rows = [];
    for (let r = 0; r < 6; r++) {
      const cells = [];
      for (let c = 0; c < 5; c++) {
        let letter = '';
        let status: 'correct' | 'present' | 'absent' | 'empty' = 'empty';

        if (r < wordleGuesses.length) {
          letter = wordleGuesses[r][c] ?? '';
          status = wordleStatuses[r]?.[c] ?? 'absent';
        } else if (r === wordleGuesses.length && !wordleFinished) {
          letter = currentInput[c] ?? '';
          status = 'empty';
        }

        cells.push(
          <View
            key={c}
            style={[
              styles.cell,
              { backgroundColor: STATUS_COLORS[status] },
              status !== 'empty' && r < wordleGuesses.length && styles.cellRevealed,
              r === wordleGuesses.length && c < currentInput.length && styles.cellActive,
            ]}
          >
            <Text style={styles.cellText}>{letter}</Text>
          </View>
        );
      }
      rows.push(<View key={r} style={styles.row}>{cells}</View>);
    }
    return rows;
  };

  if (!wordleGame) return null;

  return (
    <View style={styles.container}>
      {wordleFinished && (
        <View style={[styles.banner, { backgroundColor: wordleSolved ? 'rgba(48,209,88,0.18)' : 'rgba(255,69,58,0.18)' }]}>
          <Text style={[styles.bannerText, { color: wordleSolved ? '#30D158' : '#FF453A' }]}>
            {wordleSolved ? `🎉 Tebrikler! ${wordleGuesses.length}/6 denemede buldun!` : `😞 Kelime: ${wordleGame.word}`}
          </Text>
        </View>
      )}

      <View style={styles.grid}>{renderGrid()}</View>

      <View style={styles.keyboard}>
        {TURKISH_KEYBOARD.map((row, ri) => (
          <View key={ri} style={styles.keyRow}>
            {ri === 2 && (
              <TouchableOpacity style={[styles.key, styles.keyWide]} onPress={() => handleKey('↵')}>
                <Text style={styles.keyText}>GİR</Text>
              </TouchableOpacity>
            )}
            {row.map((key) => (
              <TouchableOpacity
                key={key}
                style={[styles.key, { backgroundColor: getKeyColor(key) as any }]}
                onPress={() => handleKey(key)}
              >
                <Text style={styles.keyText}>{key}</Text>
              </TouchableOpacity>
            ))}
            {ri === 2 && (
              <TouchableOpacity style={[styles.key, styles.keyWide]} onPress={() => handleKey('⌫')}>
                <Text style={styles.keyText}>⌫</Text>
              </TouchableOpacity>
            )}
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { alignItems: 'center', gap: Spacing.xl, width: '100%' },
  banner: {
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.md,
    borderRadius: 18,
    borderCurve: 'continuous',
    width: '100%',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  bannerText: { fontFamily: Fonts.bodyBold, fontSize: 15, textAlign: 'center' },
  grid: { gap: 7 },
  row: { flexDirection: 'row', gap: 7 },
  cell: {
    width: 58,
    height: 58,
    borderRadius: 10,
    borderCurve: 'continuous',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.14)',
  },
  cellRevealed: { borderColor: 'rgba(0,0,0,0.25)' },
  cellActive: { borderColor: 'rgba(255,255,255,0.55)', borderWidth: 2 },
  cellText: { fontFamily: Fonts.logo, fontSize: 28, color: Colors.text },
  keyboard: { gap: 8, width: '100%' },
  keyRow: { flexDirection: 'row', justifyContent: 'center', gap: 5, flexWrap: 'wrap' },
  key: {
    minWidth: 32,
    height: 46,
    paddingHorizontal: 7,
    backgroundColor: '#2c2c30',
    borderRadius: 8,
    borderCurve: 'continuous',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: 3,
    borderColor: 'rgba(0,0,0,0.45)',
  },
  keyWide: { minWidth: 52, paddingHorizontal: 10 },
  keyText: { fontFamily: Fonts.bodyBold, fontSize: 13, color: Colors.text },
});
