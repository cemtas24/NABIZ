import { useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, Dimensions, Alert } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Colors, Fonts } from '../../constants/design';
import GameScreenShell from './GameScreenShell';
import { GamePlay } from './gamePlayTheme';
import { TankSkyOverlay, TankSprite } from './visual/SVGGameArt';

const W = Math.min(340, Dimensions.get('window').width - 40);
const H = 200;
const COLS = 34;
const BUCKET = W / COLS;

function genTerrain(): number[] {
  return Array.from({ length: COLS }, (_, i) => 48 + Math.sin(i / 4.2) * 28 + ((i * 17) % 23));
}

function groundY(terrain: number[], x: number): number {
  const t = Math.max(0, Math.min(COLS - 1, x / BUCKET));
  const i0 = Math.floor(t);
  const i1 = Math.min(COLS - 1, i0 + 1);
  const f = t - i0;
  return terrain[i0] * (1 - f) + terrain[i1] * f;
}

type Proj = { x: number; y: number; vx: number; vy: number };

export default function TanksGameScreen() {
  const [terrain] = useState(() => genTerrain());
  const tankX = 28;
  const enemyX = W - 28;
  const [angle, setAngle] = useState(62);
  const [power, setPower] = useState(52);
  const [turn, setTurn] = useState<'human' | 'ai'>('human');
  const [gameOver, setGameOver] = useState<'human' | 'ai' | null>(null);
  const [proj, setProj] = useState<Proj | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const tankY = useMemo(() => H - groundY(terrain, tankX) - 14, [terrain]);
  const enemyY = useMemo(() => H - groundY(terrain, enemyX) - 14, [terrain]);

  const clearTimer = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  const hitTank = (x: number, y: number, tx: number, ty: number) => {
    const dx = x - tx;
    const dy = y - ty;
    return dx * dx + dy * dy < 26 * 26;
  };

  const runShot = (fromX: number, fromY: number, deg: number, spd: number, shooter: 'human' | 'ai') => {
    clearTimer();
    const rad = (deg * Math.PI) / 180;
    const vx = Math.cos(rad) * spd * 0.34;
    const vy = -Math.sin(rad) * spd * 0.34;
    let x = fromX;
    let y = fromY;
    let vyCur = vy;
    const g = 0.16;
    timerRef.current = setInterval(() => {
      vyCur += g;
      x += vx;
      y += vyCur;
      const gy = H - groundY(terrain, x);
      if (y >= gy) {
        clearTimer();
        setProj(null);
        if (shooter === 'human') {
          setTurn('ai');
          setTimeout(() => {
            const d = 115 + Math.random() * 35;
            const s = 42 + Math.random() * 38;
            setProj({ x: enemyX, y: enemyY, vx: 0, vy: 0 });
            runShot(enemyX, enemyY, d, s, 'ai');
          }, 450);
        } else {
          setTurn('human');
        }
        return;
      }
      setProj({ x, y, vx, vy: vyCur });
      const targetX = shooter === 'human' ? enemyX : tankX;
      const targetY = shooter === 'human' ? enemyY : tankY;
      if (hitTank(x, y, targetX, targetY)) {
        clearTimer();
        setProj(null);
        if (shooter === 'human') {
          setGameOver('human');
          Alert.alert('İsabet', 'Rakip tankı vurdun.');
        } else {
          setGameOver('ai');
          Alert.alert('İsabet', 'Rakip seni vurdu.');
        }
      }
    }, 22);
  };

  const fire = () => {
    if (gameOver || turn !== 'human' || proj) return;
    setProj({ x: tankX, y: tankY, vx: 0, vy: 0 });
    runShot(tankX, tankY, angle, power, 'human');
  };

  const reset = () => {
    clearTimer();
    setProj(null);
    setTurn('human');
    setGameOver(null);
    setAngle(62);
    setPower(52);
  };

  return (
    <GameScreenShell title="Tank Savaşı" subtitle="Açı ve güç ayarla, ateş et. Yerçekimi var.">
      <ScrollView contentContainerStyle={[GamePlay.scroll, styles.scrollAlign]} showsVerticalScrollIndicator={false}>
        <View style={GamePlay.metaWrap}>
          <Text style={GamePlay.metaText}>
            {gameOver === 'human' ? 'KAZANDIN.' : gameOver === 'ai' ? 'KAYBETTİN.' : turn === 'human' ? 'SIRA SENDE' : 'RAKİP ATEŞ EDİYOR…'}
          </Text>
        </View>

        <View style={[GamePlay.panel, { padding: 10, alignItems: 'center' }]}>
          <View style={[styles.field, { width: W, height: H }]}>
            <LinearGradient
              colors={['#4a8ec2', '#7eb8d4', '#9a8060', '#3d2e1c']}
              locations={[0, 0.38, 0.58, 1]}
              style={StyleSheet.absoluteFill}
            />
            <TankSkyOverlay width={W} height={H} />
            {terrain.map((h, i) => (
              <View key={i} style={{ position: 'absolute', left: i * BUCKET, top: H - h, width: BUCKET + 0.5 }}>
                <View
                  style={[
                    styles.groundCol,
                    { width: BUCKET + 0.5, height: h - 4, top: 4 },
                  ]}
                />
                <View style={[styles.grassCap, { width: BUCKET + 2 }]} />
              </View>
            ))}
            <TankSprite
              style={{ position: 'absolute', left: tankX - 24, top: tankY - 12 }}
              variant="player"
              facing="right"
            />
            <TankSprite
              style={{ position: 'absolute', left: enemyX - 24, top: enemyY - 12 }}
              variant="enemy"
              facing="left"
            />
            {proj ? (
              <View style={[styles.shell, { left: proj.x - 5, top: proj.y - 5 }]}>
                <View style={styles.shellCore} />
              </View>
            ) : null}
          </View>
        </View>

        <View style={[GamePlay.panel, { marginTop: 12 }]}>
          <Text style={GamePlay.sectionLabel}>NİŞAN</Text>
          <View style={styles.row}>
            <Text style={styles.lbl}>Açı {angle}°</Text>
            <View style={styles.stepRow}>
              <TouchableOpacity style={styles.step} onPress={() => setAngle((a) => Math.max(25, a - 3))} disabled={!!gameOver || turn !== 'human'}>
                <Text style={styles.stepTxt}>−</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.step} onPress={() => setAngle((a) => Math.min(155, a + 3))} disabled={!!gameOver || turn !== 'human'}>
                <Text style={styles.stepTxt}>+</Text>
              </TouchableOpacity>
            </View>
          </View>
          <View style={styles.row}>
            <Text style={styles.lbl}>Güç {power}</Text>
            <View style={styles.stepRow}>
              <TouchableOpacity style={styles.step} onPress={() => setPower((p) => Math.max(18, p - 4))} disabled={!!gameOver || turn !== 'human'}>
                <Text style={styles.stepTxt}>−</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.step} onPress={() => setPower((p) => Math.min(100, p + 4))} disabled={!!gameOver || turn !== 'human'}>
                <Text style={styles.stepTxt}>+</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>

        <TouchableOpacity
          style={[GamePlay.primaryBtn, { marginTop: 14, width: '100%', maxWidth: 340 }, (gameOver || turn !== 'human' || !!proj) && styles.fireOff]}
          onPress={fire}
          disabled={!!gameOver || turn !== 'human' || !!proj}
          activeOpacity={0.9}
        >
          <Text style={GamePlay.primaryBtnText}>Ateş</Text>
        </TouchableOpacity>

        <TouchableOpacity style={GamePlay.ghostBtn} onPress={reset}>
          <Text style={GamePlay.ghostBtnText}>Sıfırla</Text>
        </TouchableOpacity>
      </ScrollView>
    </GameScreenShell>
  );
}

const styles = StyleSheet.create({
  scrollAlign: { alignItems: 'center' },
  field: {
    borderRadius: 16,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.18)',
    overflow: 'hidden',
  },
  groundCol: {
    backgroundColor: 'rgba(62, 48, 32, 0.92)',
    borderLeftWidth: StyleSheet.hairlineWidth,
    borderRightWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(0,0,0,0.25)',
  },
  grassCap: {
    position: 'absolute',
    top: 0,
    left: -0.5,
    height: 6,
    backgroundColor: 'rgba(55, 120, 55, 0.75)',
    borderTopLeftRadius: 2,
    borderTopRightRadius: 2,
  },
  shell: {
    position: 'absolute',
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: 'rgba(255,240,200,0.35)',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#ffaa00',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.95,
    shadowRadius: 8,
    elevation: 6,
  },
  shellCore: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: '#fffef5',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(200,80,0,0.6)',
  },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', width: '100%', marginBottom: 10 },
  lbl: { fontFamily: Fonts.bodyMedium, fontSize: 14, color: 'rgba(255,255,255,0.9)' },
  stepRow: { flexDirection: 'row', gap: 8 },
  step: {
    width: 46,
    height: 42,
    borderRadius: 12,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.35)',
  },
  stepTxt: { fontFamily: Fonts.logo, fontSize: 22, color: Colors.white },
  fireOff: { opacity: 0.45 },
});
