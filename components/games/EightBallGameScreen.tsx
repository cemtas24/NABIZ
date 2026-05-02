import { useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, Dimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Colors, Fonts } from '../../constants/design';
import GameScreenShell from './GameScreenShell';
import { GamePlay } from './gamePlayTheme';
import { BilliardBallGraphic } from './visual/SVGGameArt';

const TABLE_W = Math.min(320, Dimensions.get('window').width - 32);
const TABLE_H = 168;
const R = 6;
const POCKET_R = 11;
const FRICTION = 0.987;
const REST = 0.86;
const MIN_V = 0.08;

type Ball = { id: number; x: number; y: number; vx: number; vy: number; p: boolean };

const POCKETS = [
  { x: 10, y: 10 },
  { x: TABLE_W / 2, y: 8 },
  { x: TABLE_W - 10, y: 10 },
  { x: 10, y: TABLE_H - 10 },
  { x: TABLE_W / 2, y: TABLE_H - 8 },
  { x: TABLE_W - 10, y: TABLE_H - 10 },
];

function initBalls(): Ball[] {
  const balls: Ball[] = [{ id: 0, x: 52, y: TABLE_H / 2, vx: 0, vy: 0, p: false }];
  const cx = TABLE_W - 62;
  const cy = TABLE_H / 2;
  let id = 1;
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col <= row; col++) {
      const ox = (col - row / 2) * (R * 2 + 1.2);
      const oy = row * (R * 1.75);
      balls.push({ id: id++, x: cx + ox, y: cy + oy, vx: 0, vy: 0, p: false });
    }
  }
  return balls;
}

function dist(a: Ball, b: Ball) {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.sqrt(dx * dx + dy * dy);
}

export default function EightBallGameScreen() {
  const [balls, setBalls] = useState<Ball[]>(() => initBalls());
  const [angle, setAngle] = useState(0);
  const [power, setPower] = useState(48);
  const [running, setRunning] = useState(false);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const clear = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  const anyMoving = (b: Ball[]) => b.some((x) => !x.p && (Math.abs(x.vx) > MIN_V || Math.abs(x.vy) > MIN_V));

  const step = (prev: Ball[]): Ball[] => {
    const next = prev.map((b) => ({ ...b }));
    const dt = 1.15;
    for (const b of next) {
      if (b.p) continue;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.vx *= FRICTION;
      b.vy *= FRICTION;
      if (Math.abs(b.vx) < MIN_V) b.vx = 0;
      if (Math.abs(b.vy) < MIN_V) b.vy = 0;
      if (b.x < R) {
        b.x = R;
        b.vx = -b.vx * REST;
      }
      if (b.x > TABLE_W - R) {
        b.x = TABLE_W - R;
        b.vx = -b.vx * REST;
      }
      if (b.y < R) {
        b.y = R;
        b.vy = -b.vy * REST;
      }
      if (b.y > TABLE_H - R) {
        b.y = TABLE_H - R;
        b.vy = -b.vy * REST;
      }
      for (const p of POCKETS) {
        const dx = b.x - p.x;
        const dy = b.y - p.y;
        if (dx * dx + dy * dy < POCKET_R * POCKET_R) {
          b.p = true;
          b.vx = 0;
          b.vy = 0;
        }
      }
    }
    for (let i = 0; i < next.length; i++) {
      for (let j = i + 1; j < next.length; j++) {
        const a = next[i];
        const b = next[j];
        if (a.p || b.p) continue;
        const d = dist(a, b);
        if (d < R * 2 && d > 0.001) {
          const nx = (b.x - a.x) / d;
          const ny = (b.y - a.y) / d;
          const overlap = R * 2 - d;
          a.x -= (nx * overlap) / 2;
          a.y -= (ny * overlap) / 2;
          b.x += (nx * overlap) / 2;
          b.y += (ny * overlap) / 2;
          const rvx = b.vx - a.vx;
          const rvy = b.vy - a.vy;
          const velAlong = rvx * nx + rvy * ny;
          if (velAlong < 0) {
            const imp = (-(1 + REST) * velAlong) / 2;
            a.vx -= imp * nx;
            a.vy -= imp * ny;
            b.vx += imp * nx;
            b.vy += imp * ny;
          }
        }
      }
    }
    return next;
  };

  useEffect(
    () => () => {
      clear();
    },
    [],
  );

  const startLoop = () => {
    clear();
    setRunning(true);
    timerRef.current = setInterval(() => {
      setBalls((prev) => {
        const n = step(prev);
        if (!anyMoving(n)) {
          clear();
          setRunning(false);
        }
        return n;
      });
    }, 16);
  };

  const strike = () => {
    if (running) return;
    const cue = balls.find((b) => b.id === 0 && !b.p);
    if (!cue) return;
    const rad = (angle * Math.PI) / 180;
    const spd = power * 0.14;
    setBalls((prev) =>
      prev.map((b) => (b.id === 0 && !b.p ? { ...b, vx: Math.cos(rad) * spd, vy: Math.sin(rad) * spd } : b)),
    );
    setTimeout(() => startLoop(), 0);
  };

  const reset = () => {
    clear();
    setBalls(initBalls());
    setAngle(0);
    setPower(48);
    setRunning(false);
  };

  const cue = balls.find((b) => b.id === 0);

  return (
    <GameScreenShell title="8 Ball" subtitle="Açı ve güç ile istaka vuruşu. Toplar durunca tekrar vur.">
      <ScrollView contentContainerStyle={[GamePlay.scroll, styles.scrollAlign]} showsVerticalScrollIndicator={false}>
        <View style={GamePlay.metaWrap}>
          <Text style={GamePlay.metaText}>{running ? 'TOPLAR HAREKETTE…' : 'SIRA SENDE — VURUŞ HAZIR'}</Text>
        </View>

        <View style={[GamePlay.panel, { padding: 12, alignItems: 'center' }]}>
          <View style={[styles.tableRail, { width: TABLE_W + 14, height: TABLE_H + 14 }]}>
            <LinearGradient
              colors={['#5c3d1e', '#3d2810', '#2a1a08']}
              style={StyleSheet.absoluteFill}
            />
            <View style={[styles.table, { width: TABLE_W, height: TABLE_H }]}>
              <LinearGradient colors={['#0f5c38', '#0a4028', '#063220']} style={StyleSheet.absoluteFill} />
              {POCKETS.map((p, i) => (
                <View key={i} style={[styles.pocket, { left: p.x - POCKET_R / 1.2, top: p.y - POCKET_R / 1.2 }]} />
              ))}
              {balls
                .filter((b) => !b.p)
                .map((b) => (
                  <View key={b.id} style={[styles.ballWrap, { left: b.x - R - 1, top: b.y - R - 1 }]}>
                    <BilliardBallGraphic r={R} ballId={b.id} />
                  </View>
                ))}
            </View>
          </View>
        </View>

        <View style={[GamePlay.panel, { marginTop: 12 }]}>
          <Text style={GamePlay.sectionLabel}>AÇI · GÜÇ</Text>
          <Text style={styles.lbl}>Açı {angle}°</Text>
          <View style={styles.row}>
            <TouchableOpacity style={styles.step} onPress={() => setAngle((a) => (a - 6 + 360) % 360)} disabled={running}>
              <Text style={styles.stepTxt}>−</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.step} onPress={() => setAngle((a) => (a + 6) % 360)} disabled={running}>
              <Text style={styles.stepTxt}>+</Text>
            </TouchableOpacity>
          </View>
          <Text style={[styles.lbl, { marginTop: 8 }]}>Güç {power}</Text>
          <View style={styles.row}>
            <TouchableOpacity style={styles.step} onPress={() => setPower((p) => Math.max(12, p - 6))} disabled={running}>
              <Text style={styles.stepTxt}>−</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.step} onPress={() => setPower((p) => Math.min(100, p + 6))} disabled={running}>
              <Text style={styles.stepTxt}>+</Text>
            </TouchableOpacity>
          </View>
        </View>

        <TouchableOpacity
          style={[GamePlay.primaryBtn, { marginTop: 14, width: '100%', maxWidth: 320 }, running && styles.fireOff]}
          onPress={strike}
          disabled={running || !cue}
          activeOpacity={0.9}
        >
          <Text style={GamePlay.primaryBtnText}>{running ? 'Bekleniyor…' : 'Vuruş'}</Text>
        </TouchableOpacity>

        <TouchableOpacity style={GamePlay.ghostBtn} onPress={reset}>
          <Text style={GamePlay.ghostBtnText}>Masayı sıfırla</Text>
        </TouchableOpacity>
      </ScrollView>
    </GameScreenShell>
  );
}

const styles = StyleSheet.create({
  scrollAlign: { alignItems: 'center' },
  tableRail: {
    borderRadius: 18,
    borderCurve: 'continuous',
    padding: 7,
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  table: {
    borderRadius: 12,
    borderCurve: 'continuous',
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: 'rgba(0,0,0,0.45)',
  },
  pocket: {
    position: 'absolute',
    width: POCKET_R * 1.6,
    height: POCKET_R * 1.6,
    borderRadius: 999,
    backgroundColor: '#050508',
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  ballWrap: {
    position: 'absolute',
    width: R * 2 + 2,
    height: R * 2 + 2,
    justifyContent: 'center',
    alignItems: 'center',
  },
  lbl: { alignSelf: 'flex-start', fontFamily: Fonts.bodyMedium, fontSize: 13, color: 'rgba(255,255,255,0.75)', marginTop: 4 },
  row: { flexDirection: 'row', gap: 8, marginBottom: 4, alignSelf: 'stretch', justifyContent: 'center' },
  step: {
    width: 54,
    height: 44,
    borderRadius: 12,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.35)',
  },
  stepTxt: { fontFamily: Fonts.logo, fontSize: 22, color: Colors.white },
  fireOff: { opacity: 0.55 },
});
