import { useCallback, useMemo, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, Alert } from 'react-native';
import { Colors, Fonts } from '../../constants/design';
import GameScreenShell from './GameScreenShell';
import { GamePlay } from './gamePlayTheme';
import { SeaBattleDeckBackground, SeaBattleHeroArt, SeaBattleWaterBackground } from './visual/SVGGameArt';

const N = 10;
const SHIPS = [5, 4, 3, 3, 2];

type Shot = 'unknown' | 'hit' | 'miss';

function randInt(max: number) {
  return Math.floor(Math.random() * max);
}

function placeRandomShips(): number[][] {
  const board = Array.from({ length: N }, () => Array(N).fill(0));
  let shipId = 1;
  for (const len of SHIPS) {
    let placed = false;
    for (let attempt = 0; attempt < 500 && !placed; attempt++) {
      const horiz = Math.random() > 0.5;
      const r = horiz ? randInt(N) : randInt(N - len + 1);
      const c = horiz ? randInt(N - len + 1) : randInt(N);
      let ok = true;
      for (let i = 0; i < len; i++) {
        const rr = horiz ? r : r + i;
        const cc = horiz ? c + i : c;
        if (board[rr][cc] !== 0) ok = false;
      }
      if (!ok) continue;
      for (let i = 0; i < len; i++) {
        const rr = horiz ? r : r + i;
        const cc = horiz ? c + i : c;
        board[rr][cc] = shipId;
      }
      shipId++;
      placed = true;
    }
    if (!placed) return placeRandomShips();
  }
  return board;
}

function freshShots(): Shot[][] {
  return Array.from({ length: N }, () => Array<Shot>(N).fill('unknown'));
}

function remainingCells(ships: number[][], shots: Shot[][]): number {
  let cells = 0;
  let hits = 0;
  for (let r = 0; r < N; r++) {
    for (let c = 0; c < N; c++) {
      if (ships[r][c] > 0) cells++;
      if (shots[r][c] === 'hit') hits++;
    }
  }
  return cells - hits;
}

const CS = 30;
const GAP = 3;
const GRID_W = N * CS + (N - 1) * GAP;

export default function SeaBattleGameScreen() {
  const [round, setRound] = useState(0);
  const [enemyShips, setEnemyShips] = useState(() => placeRandomShips());
  const [ownShips, setOwnShips] = useState(() => placeRandomShips());
  const [enemyView, setEnemyView] = useState(freshShots);
  const [ownView, setOwnView] = useState(freshShots);
  const [turn, setTurn] = useState<'human' | 'ai'>('human');
  const [gameOver, setGameOver] = useState<'human' | 'ai' | null>(null);

  const enemyRemaining = useMemo(() => remainingCells(enemyShips, enemyView), [enemyShips, enemyView]);
  const ownRemaining = useMemo(() => remainingCells(ownShips, ownView), [ownShips, ownView]);

  const newRound = useCallback(() => {
    setEnemyShips(placeRandomShips());
    setOwnShips(placeRandomShips());
    setEnemyView(freshShots());
    setOwnView(freshShots());
    setTurn('human');
    setGameOver(null);
    setRound((r) => r + 1);
  }, []);

  const aiShot = useCallback(() => {
    setOwnView((prevOwn) => {
      const candidates: { r: number; c: number }[] = [];
      for (let r = 0; r < N; r++) {
        for (let c = 0; c < N; c++) {
          if (prevOwn[r][c] === 'unknown') candidates.push({ r, c });
        }
      }
      if (candidates.length === 0) return prevOwn;
      const hits: { r: number; c: number }[] = [];
      for (let r = 0; r < N; r++) {
        for (let c = 0; c < N; c++) {
          if (prevOwn[r][c] === 'hit') hits.push({ r, c });
        }
      }
      let pick: { r: number; c: number };
      if (hits.length > 0 && Math.random() > 0.35) {
        const h = hits[randInt(hits.length)];
        const neigh = [
          { r: h.r - 1, c: h.c },
          { r: h.r + 1, c: h.c },
          { r: h.r, c: h.c - 1 },
          { r: h.r, c: h.c + 1 },
        ].filter((p) => p.r >= 0 && p.r < N && p.c >= 0 && p.c < N && prevOwn[p.r][p.c] === 'unknown');
        pick = neigh.length ? neigh[randInt(neigh.length)] : candidates[randInt(candidates.length)];
      } else {
        pick = candidates[randInt(candidates.length)];
      }
      const next = prevOwn.map((row) => row.slice());
      const hit = ownShips[pick.r][pick.c] > 0;
      next[pick.r][pick.c] = hit ? 'hit' : 'miss';
      const left = remainingCells(ownShips, next);
      if (left <= 0) setGameOver('ai');
      else setTurn('human');
      return next;
    });
  }, [ownShips]);

  const onEnemyCell = (r: number, c: number) => {
    if (gameOver || turn !== 'human') return;
    setEnemyView((prev) => {
      if (prev[r][c] !== 'unknown') return prev;
      const hit = enemyShips[r][c] > 0;
      const next = prev.map((row) => row.slice());
      next[r][c] = hit ? 'hit' : 'miss';
      const left = remainingCells(enemyShips, next);
      if (left <= 0) {
        setGameOver('human');
        Alert.alert('Zafer', 'Tüm filoyu batırdın.');
      } else {
        setTurn('ai');
        setTimeout(aiShot, 450);
      }
      return next;
    });
  };

  const cellEnemy = (r: number, c: number) => {
    const s = enemyView[r][c];
    const bg =
      s === 'hit'
        ? 'rgba(255,60,48,0.72)'
        : s === 'miss'
          ? 'rgba(255,255,255,0.22)'
          : 'transparent';
    return (
      <TouchableOpacity
        key={`e-${round}-${r}-${c}`}
        style={[styles.cell, { backgroundColor: bg }]}
        onPress={() => onEnemyCell(r, c)}
        disabled={gameOver !== null || turn !== 'human' || s !== 'unknown'}
      >
        {s === 'hit' ? (
          <View style={styles.hitBurst} />
        ) : s === 'miss' ? (
          <Text style={styles.cellMarkMiss}>·</Text>
        ) : null}
      </TouchableOpacity>
    );
  };

  const cellOwn = (r: number, c: number) => {
    const s = ownView[r][c];
    const ship = ownShips[r][c] > 0;
    const bg =
      s === 'hit'
        ? 'rgba(255,60,48,0.75)'
        : s === 'miss'
          ? 'rgba(255,255,255,0.18)'
          : ship
            ? 'rgba(180, 210, 255, 0.55)'
            : 'transparent';
    return (
      <View key={`o-${round}-${r}-${c}`} style={[styles.cell, { backgroundColor: bg }]}>
        {s === 'hit' ? <View style={styles.hitBurst} /> : s === 'miss' ? <Text style={styles.cellMarkMiss}>·</Text> : null}
        {ship && s !== 'hit' ? <View style={styles.shipDot} /> : null}
      </View>
    );
  };

  const enemyGrid = useMemo(
    () =>
      Array.from({ length: N }, (_, r) =>
        Array.from({ length: N }, (_, c) => cellEnemy(r, c)),
      ).flat(),
    [enemyView, turn, gameOver, round, enemyShips],
  );

  const ownGrid = useMemo(
    () =>
      Array.from({ length: N }, (_, r) =>
        Array.from({ length: N }, (_, c) => cellOwn(r, c)),
      ).flat(),
    [ownView, round, ownShips],
  );

  return (
    <GameScreenShell title="Amiral Battı" subtitle="Rakip alanına dokun; sıra sende iken atış yap.">
      <ScrollView contentContainerStyle={[GamePlay.scroll, styles.scrollAlign]} showsVerticalScrollIndicator={false}>
        <View style={styles.hero}>
          <SeaBattleHeroArt width={Math.min(360, GRID_W)} />
        </View>

        <View style={GamePlay.metaWrap}>
          <Text style={GamePlay.metaText}>
            {gameOver === 'human'
              ? 'Kazandın.'
              : gameOver === 'ai'
                ? 'Kaybettin.'
                : turn === 'human'
                  ? `SIRA SENDE · RAKİP GEMİ: ${enemyRemaining}`
                  : 'RAKİP ATIŞ YAPIYOR…'}
          </Text>
        </View>

        <View style={GamePlay.panel}>
          <Text style={GamePlay.sectionLabel}>RAKİP ALANI</Text>
          <View style={[styles.gridHost, { width: GRID_W, height: GRID_W }]}>
            <SeaBattleWaterBackground n={N} cell={CS} gap={GAP} />
            <View style={styles.gridOverlay}>{enemyGrid}</View>
          </View>
        </View>

        <View style={[GamePlay.panel, { marginTop: 12 }]}>
          <Text style={GamePlay.sectionLabel}>SENİN FİLON</Text>
          <View style={[styles.gridHost, { width: GRID_W, height: GRID_W }]}>
            <SeaBattleDeckBackground n={N} cell={CS} gap={GAP} />
            <View style={styles.gridOverlay}>{ownGrid}</View>
          </View>
          <Text style={styles.footer}>Kalan gemi hücren: {ownRemaining}</Text>
        </View>

        <TouchableOpacity style={[GamePlay.primaryBtn, { marginTop: 18 }]} onPress={newRound} activeOpacity={0.9}>
          <Text style={GamePlay.primaryBtnText}>Yeni savaş</Text>
        </TouchableOpacity>
      </ScrollView>
    </GameScreenShell>
  );
}

const styles = StyleSheet.create({
  scrollAlign: { alignItems: 'center' },
  hero: { marginBottom: 12, borderRadius: 14, overflow: 'hidden', alignSelf: 'center' },
  gridHost: {
    alignSelf: 'center',
    position: 'relative',
    borderRadius: 12,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.18)',
  },
  gridOverlay: {
    ...StyleSheet.absoluteFillObject,
    flexDirection: 'row',
    flexWrap: 'wrap',
    width: GRID_W,
    gap: GAP,
  },
  cell: {
    width: CS,
    height: CS,
    borderRadius: 6,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  hitBurst: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: 'rgba(255,200,80,0.95)',
    borderWidth: 2,
    borderColor: 'rgba(255,80,40,0.9)',
  },
  cellMarkMiss: { fontFamily: Fonts.bodyBold, fontSize: 18, color: 'rgba(255,255,255,0.75)' },
  shipDot: {
    width: 10,
    height: 10,
    borderRadius: 2,
    backgroundColor: 'rgba(30,45,70,0.85)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.35)',
  },
  footer: { fontFamily: Fonts.mono, fontSize: 11, color: 'rgba(255,255,255,0.45)', marginTop: 12 },
});
