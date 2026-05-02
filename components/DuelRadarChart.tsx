import { View, StyleSheet, Text } from 'react-native';
import Svg, { Polygon, Line, Circle } from 'react-native-svg';
import { Colors, Fonts, Letter } from '../constants/design';

type Props = {
  leftPct: number;
  rightPct: number;
  leftLabel: string;
  rightLabel: string;
  width?: number;
  height?: number;
};

/**
 * İki eksenli minimal radar — Sol / Sağ oyları parlayan çokgen olarak.
 */
export default function DuelRadarChart({
  leftPct,
  rightPct,
  leftLabel,
  rightLabel,
  width = 160,
  height = 100,
}: Props) {
  const cx = width / 2;
  const cy = height / 2 + 6;
  const r = Math.min(width, height) * 0.38;
  const leftR = (r * Math.max(8, Math.min(100, leftPct))) / 100;
  const rightR = (r * Math.max(8, Math.min(100, rightPct))) / 100;

  const deg = (d: number) => (d * Math.PI) / 180;
  const p1x = cx + leftR * Math.cos(deg(-90));
  const p1y = cy + leftR * Math.sin(deg(-90));
  const p2x = cx + rightR * Math.cos(deg(90));
  const p2y = cy + rightR * Math.sin(deg(90));
  const p3x = cx + r * 0.35 * Math.cos(deg(180));
  const p3y = cy + r * 0.35 * Math.sin(deg(180));
  const points = `${p1x},${p1y} ${p2x},${p2y} ${p3x},${p3y}`;

  return (
    <View style={[styles.wrap, { width, height: height + 22 }]}>
      <Svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
        <Line x1={cx} y1={cy - r} x2={cx} y2={cy + r} stroke={Colors.white} strokeWidth={1} opacity={0.15} />
        <Line x1={cx - r} y1={cy} x2={cx + r} y2={cy} stroke={Colors.white} strokeWidth={1} opacity={0.12} />
        <Circle cx={cx} cy={cy} r={r} stroke={Colors.border} strokeWidth={1} fill="none" />
        <Polygon points={points} fill="rgba(255,255,255,0.12)" stroke={Colors.white} strokeWidth={1} />
      </Svg>
      <View style={styles.labels}>
        <Text style={[styles.lbl, styles.lblLeft]} numberOfLines={1}>{leftLabel}</Text>
        <Text style={[styles.lbl, styles.lblRight]} numberOfLines={1}>{rightLabel}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center' },
  labels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    width: '100%',
    paddingHorizontal: 4,
    marginTop: 4,
  },
  lbl: {
    flex: 1,
    fontFamily: Fonts.label,
    fontSize: 9,
    color: Colors.muted,
    letterSpacing: Letter.labelCaps,
    textTransform: 'uppercase',
  },
  lblLeft: { textAlign: 'left' },
  lblRight: { textAlign: 'right' },
});
