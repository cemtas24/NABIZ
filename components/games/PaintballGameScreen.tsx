import { useCallback, useMemo, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, Alert } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Colors, Fonts } from '../../constants/design';
import GameScreenShell from './GameScreenShell';
import { GamePlay } from './gamePlayTheme';
import { PaintballArenaVignette } from './visual/SVGGameArt';

const N = 11;
type Cell = '.' | '#' | 'P' | 'A' | '*';

const DR: Record<string, [number, number]> = {
  N: [-1, 0],
  S: [1, 0],
  E: [0, 1],
  W: [0, -1],
};

function emptyGrid(): Cell[][] {
  return Array.from({ length: N }, () => Array<Cell>(N).fill('.'));
}

function clone(g: Cell[][]) {
  return g.map((r) => r.slice());
}

function placeWalls(g: Cell[][]) {
  const rnd = () => Math.floor(Math.random() * (N - 2)) + 1;
  for (let k = 0; k < 10; k++) {
    const r = rnd();
    const c = rnd();
    if ((r === 1 && c === 5) || (r === N - 2 && c === 5)) continue;
    if (g[r][c] === '.') g[r][c] = '#';
  }
}

export default function PaintballGameScreen() {
  const [grid, setGrid] = useState<Cell[][]>(() => {
    const g = emptyGrid();
    placeWalls(g);
    g[1][5] = 'P';
    g[N - 2][5] = 'A';
    return g;
  });
  const [turn, setTurn] = useState<'human' | 'ai'>('human');
  const [gameOver, setGameOver] = useState<'human' | 'ai' | null>(null);

  const findPos = useCallback((who: 'P' | 'A') => {
    for (let r = 0; r < N; r++) {
      for (let c = 0; c < N; c++) {
        if (grid[r][c] === who) return { r, c };
      }
    }
    return { r: 1, c: 5 };
  }, [grid]);

  const tryMove = (dir: keyof typeof DR) => {
    if (gameOver || turn !== 'human') return;
    const [dr, dc] = DR[dir];
    const { r, c } = findPos('P');
    const nr = r + dr;
    const nc = c + dc;
    if (nr < 0 || nr >= N || nc < 0 || nc >= N) return;
    const t = grid[nr][nc];
    if (t !== '.' && t !== '*') return;
    const next = clone(grid);
    next[r][c] = next[r][c] === 'P' ? '.' : '*';
    next[nr][nc] = 'P';
    setGrid(next);
    setTurn('ai');
    setTimeout(() => aiTurn(next), 400);
  };

  const fire = (dir: keyof typeof DR) => {
    if (gameOver || turn !== 'human') return;
    const [dr, dc] = DR[dir];
    const { r, c } = findPos('P');
    const next = clone(grid);
    let cr = r + dr;
    let cc = c + dc;
    while (cr >= 0 && cr < N && cc >= 0 && cc < N) {
      const cell = next[cr][cc];
      if (cell === '#') break;
      if (cell === 'A') {
        setGameOver('human');
        Alert.alert('Vuruş', 'Rakibi boyadın, kazandın.');
        next[cr][cc] = '*';
        setGrid(next);
        return;
      }
      if (cell === '.' || cell === '*') next[cr][cc] = '*';
      cr += dr;
      cc += dc;
    }
    setGrid(next);
    setTurn('ai');
    setTimeout(() => aiTurn(next), 450);
  };

  const aiTurn = (g: Cell[][]) => {
    if (gameOver) return;
    const aiPos = (() => {
      for (let r = 0; r < N; r++) {
        for (let c = 0; c < N; c++) {
          if (g[r][c] === 'A') return { r, c };
        }
      }
      return { r: N - 2, c: 5 };
    })();
    const dirs = ['N', 'S', 'E', 'W'] as const;
    if (Math.random() > 0.45) {
      const shuffled = [...dirs].sort(() => Math.random() - 0.5);
      for (const d of shuffled) {
        const [dr, dc] = DR[d];
        const nr = aiPos.r + dr;
        const nc = aiPos.c + dc;
        if (nr < 0 || nr >= N || nc < 0 || nc >= N) continue;
        const t = g[nr][nc];
        if (t === '.' || t === '*') {
          const next = clone(g);
          next[aiPos.r][aiPos.c] = next[aiPos.r][aiPos.c] === 'A' ? '.' : '*';
          next[nr][nc] = 'A';
          setGrid(next);
          setTurn('human');
          return;
        }
      }
    }
    const d = dirs[Math.floor(Math.random() * dirs.length)];
    const [dr, dc] = DR[d];
    let cr = aiPos.r + dr;
    let cc = aiPos.c + dc;
    const next = clone(g);
    while (cr >= 0 && cr < N && cc >= 0 && cc < N) {
      const cell = next[cr][cc];
      if (cell === '#') break;
      if (cell === 'P') {
        setGameOver('ai');
        Alert.alert('Vuruş', 'Rakip seni boyadı.');
        next[cr][cc] = '*';
        setGrid(next);
        return;
      }
      if (cell === '.' || cell === '*') next[cr][cc] = '*';
      cr += dr;
      cc += dc;
    }
    setGrid(next);
    setTurn('human');
  };

  const reset = () => {
    const g = emptyGrid();
    placeWalls(g);
    g[1][5] = 'P';
    g[N - 2][5] = 'A';
    setGrid(g);
    setTurn('human');
    setGameOver(null);
  };

  const board = useMemo(
    () =>
      grid
        .map((row, r) =>
          row.map((cell, c) => {
            const bg =
              cell === '#'
                ? 'rgba(55,55,60,0.95)'
                : cell === 'P'
                  ? 'rgba(90, 200, 255, 0.92)'
                  : cell === 'A'
                    ? 'rgba(255, 95, 95, 0.92)'
                    : cell === '*'
                      ? 'rgba(255, 200, 90, 0.42)'
                      : 'rgba(30, 48, 32, 0.85)';
            return <View key={`${r}-${c}`} style={[styles.cell, { backgroundColor: bg }]} />;
          }),
        )
        .flat(),
    [grid],
  );

  return (
    <GameScreenShell title="Paintball" subtitle="Hareket et veya boya hattı gönder. Duvarlar engel.">
      <ScrollView contentContainerStyle={[GamePlay.scroll, styles.scrollAlign]} showsVerticalScrollIndicator={false}>
        <View style={GamePlay.metaWrap}>
          <Text style={GamePlay.metaText}>
            {gameOver === 'human' ? 'KAZANDIN.' : gameOver === 'ai' ? 'KAYBETTİN.' : turn === 'human' ? 'SIRA SENDE' : 'RAKİP HAMLEDE…'}
          </Text>
        </View>

        <View style={[GamePlay.panel, { alignItems: 'center' }]}>
          <View style={[styles.arena, { width: PB_DIM, height: PB_DIM }]}>
            <LinearGradient
              colors={['#1a3d22', '#0f2415', '#0a1810']}
              style={StyleSheet.absoluteFill}
            />
            <View style={styles.grid}>{board}</View>
            <PaintballArenaVignette width={PB_DIM} height={PB_DIM} />
          </View>
        </View>

        <View style={[GamePlay.panel, { marginTop: 12 }]}>
          <Text style={GamePlay.sectionLabel}>HAREKET</Text>
          <View style={styles.row4}>
            {(['N', 'S', 'E', 'W'] as const).map((d) => (
              <TouchableOpacity key={d} style={styles.btn} onPress={() => tryMove(d)} disabled={!!gameOver || turn !== 'human'}>
                <Text style={styles.btnTxt}>{d}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <Text style={[GamePlay.sectionLabel, { marginTop: 12 }]}>BOYAMA ATIŞI</Text>
          <View style={styles.row4}>
            {(['N', 'S', 'E', 'W'] as const).map((d) => (
              <TouchableOpacity key={`f-${d}`} style={styles.btnFire} onPress={() => fire(d)} disabled={!!gameOver || turn !== 'human'}>
                <Text style={styles.btnTxt}>{d}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        <TouchableOpacity style={[GamePlay.primaryBtn, { marginTop: 16 }]} onPress={reset} activeOpacity={0.9}>
          <Text style={GamePlay.primaryBtnText}>Yeni saha</Text>
        </TouchableOpacity>
      </ScrollView>
    </GameScreenShell>
  );
}

const SZ = 28;
const PB_GAP = 3;
const PB_DIM = N * SZ + (N - 1) * PB_GAP;

const styles = StyleSheet.create({
  scrollAlign: { alignItems: 'center' },
  arena: {
    position: 'relative',
    borderRadius: 12,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.15)',
  },
  grid: {
    ...StyleSheet.absoluteFillObject,
    flexDirection: 'row',
    flexWrap: 'wrap',
    width: PB_DIM,
    gap: PB_GAP,
  },
  cell: {
    width: SZ,
    height: SZ,
    borderRadius: 6,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(0,0,0,0.35)',
  },
  row4: { flexDirection: 'row', gap: 8, flexWrap: 'wrap', justifyContent: 'center' },
  btn: {
    width: 68,
    height: 46,
    borderRadius: 12,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.35)',
  },
  btnFire: {
    width: 68,
    height: 46,
    borderRadius: 12,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255, 200, 120, 0.55)',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 200, 120, 0.14)',
  },
  btnTxt: { fontFamily: Fonts.bodyBold, fontSize: 15, color: Colors.white },
});
