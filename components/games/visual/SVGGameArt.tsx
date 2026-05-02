import { StyleSheet, View, type ViewStyle } from 'react-native';
import Svg, {
  Circle,
  Defs,
  Ellipse,
  G,
  Line,
  Path,
  RadialGradient,
  Rect,
  Stop,
  LinearGradient as SvgLinearGradient,
} from 'react-native-svg';

/** Amiral Battı — su ızgarası (dokunma üstte şeffaf katman) */
export function SeaBattleWaterBackground({
  n,
  cell,
  gap,
}: {
  n: number;
  cell: number;
  gap: number;
}) {
  const w = n * cell + (n - 1) * gap;
  const rects = [];
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      const x = c * (cell + gap);
      const y = r * (cell + gap);
      const rr = 22 + ((r * 11 + c * 7) % 18);
      const gg = 72 + ((r * 5 + c * 13) % 28);
      const bb = 128 + ((r + c * 9) % 32);
      rects.push(
        <Rect
          key={`w-${r}-${c}`}
          x={x}
          y={y}
          width={cell}
          height={cell}
          rx={5}
          ry={5}
          fill={`rgb(${rr},${gg},${bb})`}
          stroke="rgba(255,255,255,0.14)"
          strokeWidth={0.6}
        />,
      );
    }
  }
  return (
    <Svg width={w} height={w} style={StyleSheet.absoluteFill}>
      <Defs>
        <SvgLinearGradient id="seaShine" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="rgba(255,255,255,0.12)" />
          <Stop offset="0.45" stopColor="rgba(0,0,0,0)" />
          <Stop offset="1" stopColor="rgba(0,0,0,0.2)" />
        </SvgLinearGradient>
      </Defs>
      {rects}
      <Rect x={0} y={0} width={w} height={w} fill="url(#seaShine)" pointerEvents="none" />
    </Svg>
  );
}

/** Üst süs — dalga + gemi silüeti */
export function SeaBattleHeroArt({ width }: { width: number }) {
  const h = 76;
  return (
    <Svg width={width} height={h} viewBox={`0 0 ${width} ${h}`}>
      <Defs>
        <SvgLinearGradient id="heroSky" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#1a3a5c" />
          <Stop offset="1" stopColor="#0d1f33" />
        </SvgLinearGradient>
      </Defs>
      <Rect width={width} height={h} fill="url(#heroSky)" rx={14} />
      <Path
        d={`M0 ${h * 0.72} Q ${width * 0.25} ${h * 0.62} ${width * 0.5} ${h * 0.7} T ${width} ${h * 0.68} L ${width} ${h} L 0 ${h} Z`}
        fill="rgba(15,55,95,0.85)"
      />
      <Path
        d={`M ${width * 0.12} ${h * 0.58} L ${width * 0.42} ${h * 0.52} L ${width * 0.88} ${h * 0.48} L ${width * 0.82} ${h * 0.62} L ${width * 0.2} ${h * 0.68} Z`}
        fill="rgba(40,50,65,0.95)"
        stroke="rgba(255,255,255,0.2)"
        strokeWidth={1}
      />
      <Rect x={width * 0.38} y={h * 0.42} width={width * 0.22} height={4} rx={1} fill="rgba(255,255,255,0.35)" />
      <Circle cx={width * 0.72} cy={h * 0.38} r={5} fill="rgba(255,220,120,0.9)" />
    </Svg>
  );
}

/** Filo tahtası — güverte tonu */
export function SeaBattleDeckBackground({ n, cell, gap }: { n: number; cell: number; gap: number }) {
  const w = n * cell + (n - 1) * gap;
  const rects = [];
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      const x = c * (cell + gap);
      const y = r * (cell + gap);
      const wood = 38 + ((r + c * 4) % 18);
      rects.push(
        <Rect
          key={`d-${r}-${c}`}
          x={x}
          y={y}
          width={cell}
          height={cell}
          rx={5}
          fill={`rgb(${wood + 40},${wood + 28},${wood + 12})`}
          stroke="rgba(0,0,0,0.35)"
          strokeWidth={0.5}
        />,
      );
    }
  }
  return <Svg width={w} height={w}>{rects}</Svg>;
}

type TankProps = { style?: ViewStyle; facing?: 'left' | 'right'; variant?: 'player' | 'enemy' };

export function TankSprite({ style, facing = 'left', variant = 'player' }: TankProps) {
  const isEnemy = variant === 'enemy';
  const gradId = `tHull-${variant}-${facing}`;
  return (
    <View style={[{ width: 48, height: 28 }, style]}>
      <Svg width={48} height={28} viewBox="0 0 48 28">
        <Defs>
          <RadialGradient id={gradId} cx="40%" cy="35%">
            <Stop offset="0" stopColor={isEnemy ? 'rgba(255,200,190,0.95)' : 'rgba(200,230,255,0.95)'} />
            <Stop offset="0.55" stopColor={isEnemy ? '#c0392b' : '#4a7ab0'} />
            <Stop offset="1" stopColor={isEnemy ? '#4a1515' : '#1e3355'} />
          </RadialGradient>
        </Defs>
        <G transform={facing === 'right' ? 'translate(48,0) scale(-1,1)' : undefined}>
          <Ellipse cx={24} cy={20} rx={18} ry={7} fill={`url(#${gradId})`} stroke="rgba(0,0,0,0.35)" strokeWidth={0.8} />
          <Rect x={14} y={10} width={18} height={10} rx={2} fill={isEnemy ? 'rgba(90,30,30,0.95)' : 'rgba(35,55,80,0.95)'} stroke="rgba(255,255,255,0.25)" />
          <Rect x={2} y={14} width={16} height={4} rx={1} fill="#1a1a1a" />
          <Circle cx={24} cy={8} r={5} fill={isEnemy ? 'rgba(200,80,80,0.95)' : 'rgba(90,120,160,0.9)'} stroke="rgba(255,255,255,0.3)" />
        </G>
      </Svg>
    </View>
  );
}

export function TankSkyOverlay({ width, height }: { width: number; height: number }) {
  const hSky = height * 0.52;
  return (
    <Svg width={width} height={height} style={StyleSheet.absoluteFill} pointerEvents="none">
      <Defs>
        <SvgLinearGradient id="skyG" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="rgba(180,220,255,0.35)" />
          <Stop offset="1" stopColor="rgba(0,0,0,0)" />
        </SvgLinearGradient>
      </Defs>
      <Rect x={0} y={0} width={width} height={hSky} fill="url(#skyG)" />
      <Ellipse cx={width * 0.22} cy={height * 0.14} rx={22} ry={10} fill="rgba(255,255,255,0.2)" />
      <Ellipse cx={width * 0.78} cy={height * 0.1} rx={18} ry={8} fill="rgba(255,255,255,0.14)" />
      <Circle cx={width * 0.88} cy={height * 0.12} r={12} fill="rgba(255,230,180,0.45)" />
    </Svg>
  );
}

type BallKind = 'cue' | 'gold' | 'red' | 'blue' | 'purple';

const BALL_PALETTE: Record<BallKind, { light: string; mid: string; dark: string }> = {
  cue: { light: '#ffffff', mid: '#e8e8e8', dark: '#9a9a9a' },
  gold: { light: '#fff8c4', mid: '#f1c40f', dark: '#9a7209' },
  red: { light: '#ffb4b4', mid: '#e74c3c', dark: '#7b1f16' },
  blue: { light: '#b8e8ff', mid: '#3498db', dark: '#1a4d7a' },
  purple: { light: '#e8d4ff', mid: '#9b59b6', dark: '#4a2352' },
};

function ballKindForId(id: number): BallKind {
  if (id === 0) return 'cue';
  const m = (id - 1) % 4;
  if (m === 0) return 'gold';
  if (m === 1) return 'red';
  if (m === 2) return 'blue';
  return 'purple';
}

export function BilliardBallGraphic({ r, ballId }: { r: number; ballId: number }) {
  const kind = ballKindForId(ballId);
  const pal = BALL_PALETTE[kind];
  const gid = `bg-${ballId}-${kind}`;
  const size = r * 2 + 2;
  return (
    <Svg width={size} height={size} pointerEvents="none">
      <Defs>
        <RadialGradient id={gid} cx="32%" cy="32%">
          <Stop offset="0" stopColor={pal.light} stopOpacity={1} />
          <Stop offset="0.45" stopColor={pal.mid} />
          <Stop offset="1" stopColor={pal.dark} />
        </RadialGradient>
      </Defs>
      <Circle cx={r + 1} cy={r + 1} r={r + 0.5} fill="rgba(0,0,0,0.45)" />
      <Circle cx={r + 1} cy={r + 1} r={r} fill={`url(#${gid})`} stroke="rgba(0,0,0,0.4)" strokeWidth={0.8} />
      <Circle cx={r + 1 - r * 0.35} cy={r + 1 - r * 0.35} r={r * 0.28} fill="rgba(255,255,255,0.55)" />
      {kind !== 'cue' ? (
        <Line x1={r + 1 - r * 0.65} y1={r + 1} x2={r + 1 + r * 0.65} y2={r + 1} stroke="rgba(255,255,255,0.35)" strokeWidth={1} />
      ) : null}
    </Svg>
  );
}

/** SOS — ahşap doku + hafif ızgara */
export function SosWoodBackdrop({ width, height }: { width: number; height: number }) {
  return (
    <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
      <Defs>
        <SvgLinearGradient id="woodSos" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#6b4423" />
          <Stop offset="0.5" stopColor="#4a2c16" />
          <Stop offset="1" stopColor="#2d1a0c" />
        </SvgLinearGradient>
      </Defs>
      <Rect width={width} height={height} rx={14} fill="url(#woodSos)" />
      {Array.from({ length: 8 }).map((_, i) => (
        <Line
          key={`g-${i}`}
          x1={0}
          y1={(height / 8) * i}
          x2={width}
          y2={(height / 8) * i}
          stroke="rgba(0,0,0,0.12)"
          strokeWidth={0.5}
        />
      ))}
    </Svg>
  );
}

/** Paintball — saha sis / kenar vinyet */
export function PaintballArenaVignette({ width, height }: { width: number; height: number }) {
  return (
    <Svg width={width} height={height} style={StyleSheet.absoluteFill} pointerEvents="none">
      <Defs>
        <RadialGradient id="pbVig" cx="50%" cy="48%">
          <Stop offset="0.65" stopColor="rgba(0,0,0,0)" />
          <Stop offset="1" stopColor="rgba(0,0,0,0.38)" />
        </RadialGradient>
      </Defs>
      <Rect width={width} height={height} fill="url(#pbVig)" />
    </Svg>
  );
}
