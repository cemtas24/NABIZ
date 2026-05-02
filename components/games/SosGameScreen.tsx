import { useCallback, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView } from 'react-native';
import { Colors, Fonts, Radius } from '../../constants/design';
import GameScreenShell from './GameScreenShell';
import { GamePlay } from './gamePlayTheme';
import { SosWoodBackdrop } from './visual/SVGGameArt';

const ROWS = 5;
const COLS = 5;

type Cell = null | 'S' | 'O';

function countSos(board: Cell[][]): number {
  let total = 0;
  const isSos = (a: Cell, b: Cell, c: Cell) => a === 'S' && b === 'O' && c === 'S';

  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      if (c + 2 < COLS && isSos(board[r][c], board[r][c + 1], board[r][c + 2])) total++;
      if (r + 2 < ROWS && isSos(board[r][c], board[r + 1][c], board[r + 2][c])) total++;
      if (r + 2 < ROWS && c + 2 < COLS && isSos(board[r][c], board[r + 1][c + 1], board[r + 2][c + 2])) total++;
      if (r + 2 < ROWS && c - 2 >= 0 && isSos(board[r][c], board[r + 1][c - 1], board[r + 2][c - 2])) total++;
    }
  }
  return total;
}

function emptyBoard(): Cell[][] {
  return Array.from({ length: ROWS }, () => Array<Cell>(COLS).fill(null));
}

export default function SosGameScreen() {
  const [board, setBoard] = useState<Cell[][]>(() => emptyBoard());
  const [humanScore, setHumanScore] = useState(0);
  const [aiScore, setAiScore] = useState(0);
  const [turn, setTurn] = useState<'human' | 'ai'>('human');
  const [pick, setPick] = useState<'S' | 'O' | null>(null);
  const [gameOver, setGameOver] = useState(false);

  const aiMove = useCallback((current: Cell[][]) => {
    const empties: { r: number; c: number }[] = [];
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        if (current[r][c] === null) empties.push({ r, c });
      }
    }
    if (empties.length === 0) return;

    let best: { r: number; c: number; letter: 'S' | 'O'; gain: number } | null = null;
    for (const { r, c } of empties) {
      for (const letter of ['S', 'O'] as const) {
        const next = current.map((row) => row.slice());
        next[r][c] = letter;
        const before = countSos(current);
        const after = countSos(next);
        const gain = after - before;
        if (!best || gain > best.gain || (gain === best.gain && Math.random() > 0.5)) {
          best = { r, c, letter, gain };
        }
      }
    }
    const chosen = best ?? { ...empties[Math.floor(Math.random() * empties.length)], letter: Math.random() > 0.5 ? 'S' : 'O', gain: 0 };
    const next = current.map((row) => row.slice());
    next[chosen.r][chosen.c] = chosen.letter;
    const before = countSos(current);
    const after = countSos(next);
    const pts = after - before;
    setAiScore((s) => s + pts);
    setBoard(next);
    if (next.every((row) => row.every((cell) => cell !== null))) {
      setGameOver(true);
    } else {
      setTurn('human');
    }
  }, []);

  const onCellPress = (r: number, c: number) => {
    if (gameOver || turn !== 'human' || board[r][c] !== null || !pick) return;
    const before = countSos(board);
    const next = board.map((row) => row.slice());
    next[r][c] = pick;
    const after = countSos(next);
    const pts = after - before;
    setHumanScore((s) => s + pts);
    setBoard(next);
    setPick(null);
    const done = next.every((row) => row.every((cell) => cell !== null));
    if (done) {
      setGameOver(true);
      return;
    }
    setTurn('ai');
    setTimeout(() => aiMove(next), 350);
  };

  const reset = () => {
    setBoard(emptyBoard());
    setHumanScore(0);
    setAiScore(0);
    setTurn('human');
    setPick(null);
    setGameOver(false);
  };

  const endMsg =
    gameOver &&
    (humanScore > aiScore ? 'Kazandın!' : humanScore < aiScore ? 'Kaybettin.' : 'Berabere.');

  return (
    <GameScreenShell title="SOS" subtitle="S–O–S dizileri kur, rakibini geç.">
      <ScrollView contentContainerStyle={[GamePlay.scroll, styles.scrollAlign]} showsVerticalScrollIndicator={false}>
        <View style={styles.scoreWrap}>
          <View style={styles.scoreChip}>
            <Text style={styles.scoreChipLabel}>SEN</Text>
            <Text style={styles.scoreChipVal}>{humanScore}</Text>
          </View>
          <View style={styles.scoreChip}>
            <Text style={styles.scoreChipLabel}>RAKİP</Text>
            <Text style={styles.scoreChipVal}>{aiScore}</Text>
          </View>
        </View>

        <View style={GamePlay.metaWrap}>
          <Text style={GamePlay.metaText}>
            {gameOver ? (endMsg as string) : turn === 'human' ? 'Önce S veya O seç, sonra boş kareye dokun.' : 'Bilgisayar oynuyor…'}
          </Text>
        </View>

        <View style={GamePlay.panel}>
          <Text style={GamePlay.sectionLabel}>HARF SEÇ</Text>
          <View style={styles.pickRow}>
            {(['S', 'O'] as const).map((L) => (
              <TouchableOpacity
                key={L}
                style={[styles.pickBtn, pick === L && styles.pickBtnOn, (turn !== 'human' || gameOver) && styles.pickBtnOff]}
                onPress={() => turn === 'human' && !gameOver && setPick(L)}
                disabled={turn !== 'human' || gameOver}
              >
                <Text style={styles.pickTxt}>{L}</Text>
              </TouchableOpacity>
            ))}
          </View>

          <Text style={[GamePlay.sectionLabel, { marginTop: 14 }]}>TAHTA</Text>
          <View style={[styles.boardHost, { width: BR_W, height: BR_H }]}>
            <SosWoodBackdrop width={BR_W} height={BR_H} />
            <View style={styles.gridOnWood}>
              {board.map((row, r) =>
                row.map((cell, c) => (
                  <TouchableOpacity
                    key={`${r}-${c}`}
                    style={[styles.cell, cell && styles.cellFilled]}
                    onPress={() => onCellPress(r, c)}
                    activeOpacity={0.85}
                    disabled={gameOver || turn !== 'human' || cell !== null || !pick}
                  >
                    <Text style={styles.cellTxt}>{cell ?? ''}</Text>
                  </TouchableOpacity>
                )),
              )}
            </View>
          </View>
        </View>

        <TouchableOpacity style={[GamePlay.primaryBtn, { marginTop: 18 }]} onPress={reset} activeOpacity={0.9}>
          <Text style={GamePlay.primaryBtnText}>Yeni oyun</Text>
        </TouchableOpacity>
      </ScrollView>
    </GameScreenShell>
  );
}

const CELL = 56;
const BOARD_GAP = 5;
const BR_W = COLS * CELL + (COLS - 1) * BOARD_GAP;
const BR_H = ROWS * CELL + (ROWS - 1) * BOARD_GAP;

const styles = StyleSheet.create({
  scrollAlign: { alignItems: 'center' },
  scoreWrap: { flexDirection: 'row', gap: 10, marginBottom: 12, alignSelf: 'center' },
  scoreChip: {
    minWidth: 100,
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 14,
    borderCurve: 'continuous',
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.12)',
    alignItems: 'center',
  },
  scoreChipLabel: { fontFamily: Fonts.label, fontSize: 9, letterSpacing: 1.2, color: 'rgba(255,255,255,0.45)' },
  scoreChipVal: { fontFamily: Fonts.logo, fontSize: 26, color: Colors.white, marginTop: 2 },
  pickRow: { flexDirection: 'row', gap: 12, justifyContent: 'center' },
  pickBtn: {
    width: 76,
    height: 52,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.35)',
  },
  pickBtnOn: { borderColor: '#fff', backgroundColor: 'rgba(255,255,255,0.12)' },
  pickBtnOff: { opacity: 0.45 },
  pickTxt: { fontFamily: Fonts.logo, fontSize: 30, color: Colors.white },
  boardHost: {
    alignSelf: 'center',
    position: 'relative',
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: 'rgba(45, 28, 14, 0.95)',
  },
  gridOnWood: {
    ...StyleSheet.absoluteFillObject,
    flexDirection: 'row',
    flexWrap: 'wrap',
    width: BR_W,
    gap: BOARD_GAP,
  },
  cell: {
    width: CELL,
    height: CELL,
    borderRadius: 10,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(0,0,0,0.35)',
    backgroundColor: 'rgba(0,0,0,0.25)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cellFilled: { backgroundColor: 'rgba(255,255,255,0.22)', borderColor: 'rgba(255,255,255,0.35)' },
  cellTxt: { fontFamily: Fonts.logo, fontSize: 32, color: Colors.white },
});
