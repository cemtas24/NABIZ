import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Line, Path } from 'react-native-svg';
import type { WeatherLottieVariant } from './WeatherLottie';

const ST = '#FFFFFF';
const SW = 1.5;
const VB = 24;

/** Sert / lüks: düz siyah zemin üzerinde beyaz çizgisel ikonlar (dolu renk yok). */
function SvgFrame({ children }: { children: ReactNode }) {
  return (
    <Svg width={26} height={26} viewBox={`0 0 ${VB} ${VB}`}>
      {children}
    </Svg>
  );
}

function SunOutline() {
  return (
    <SvgFrame>
      <Circle cx={12} cy={12} r={3.8} fill="none" stroke={ST} strokeWidth={SW} />
      {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
        <Line
          key={deg}
          x1={12}
          y1={3.2}
          x2={12}
          y2={5.4}
          stroke={ST}
          strokeWidth={SW}
          strokeLinecap="round"
          transform={`rotate(${deg} 12 12)`}
        />
      ))}
    </SvgFrame>
  );
}

function CloudOutline() {
  return (
    <SvgFrame>
      <Path
        d="M6.5 16.5h11.2c2.4 0 4.3-1.9 4.3-4.2 0-2-1.4-3.6-3.3-4-.4-2.4-2.6-4.2-5.1-4.2-1.6 0-3 .7-3.9 1.8-.5-.1-1-.2-1.5-.2-2.5 0-4.5 2-4.5 4.5 0 .4 0 .8.1 1.2-1.1.7-1.8 1.9-1.8 3.3 0 2.1 1.7 3.8 3.8 3.8z"
        fill="none"
        stroke={ST}
        strokeWidth={SW}
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    </SvgFrame>
  );
}

function SunCloudOutline() {
  return (
    <SvgFrame>
      <Circle cx={15.5} cy={8.5} r={2.6} fill="none" stroke={ST} strokeWidth={SW} />
      {[30, 70, 110].map((deg) => (
        <Line
          key={deg}
          x1={15.5}
          y1={4.5}
          x2={15.5}
          y2={6}
          stroke={ST}
          strokeWidth={SW}
          strokeLinecap="round"
          transform={`rotate(${deg} 15.5 8.5)`}
        />
      ))}
      <Path
        d="M4.5 17.5h11c2 0 3.6-1.5 3.8-3.4.3-2.1-1.4-3.9-3.5-4.1-.3-1.9-1.9-3.3-3.8-3.5-1.2 0-2.3.4-3.1 1.1-.4 0-.8-.1-1.2-.1-2 0-3.6 1.6-3.6 3.6 0 .3 0 .6.1.9-1 .5-1.7 1.5-1.7 2.7 0 1.7 1.4 3.1 3.1 3.1z"
        fill="none"
        stroke={ST}
        strokeWidth={SW}
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    </SvgFrame>
  );
}

function RainOutline() {
  return (
    <SvgFrame>
      <Path
        d="M5.5 15.5h12.5c2.1 0 3.8-1.7 3.8-3.8 0-1.8-1.2-3.3-2.9-3.7-.3-2-1.8-3.5-3.7-3.7-1.2 0-2.2.5-2.9 1.3-.4 0-.9-.1-1.3-.1-1.9 0-3.4 1.5-3.4 3.4 0 .3 0 .5.1.8-1 .4-1.6 1.3-1.6 2.3 0 1.4 1.1 2.5 2.5 2.5z"
        fill="none"
        stroke={ST}
        strokeWidth={SW}
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      <Line x1={8} y1={18.5} x2={7} y2={22.5} stroke={ST} strokeWidth={SW} strokeLinecap="round" />
      <Line x1={12} y1={18.5} x2={11} y2={22.5} stroke={ST} strokeWidth={SW} strokeLinecap="round" />
      <Line x1={16} y1={18.5} x2={15} y2={22.5} stroke={ST} strokeWidth={SW} strokeLinecap="round" />
    </SvgFrame>
  );
}

function SnowOutline() {
  return (
    <SvgFrame>
      <Path
        d="M5.5 15.5h12.5c2.1 0 3.8-1.7 3.8-3.8 0-1.8-1.2-3.3-2.9-3.7-.3-2-1.8-3.5-3.7-3.7-1.2 0-2.2.5-2.9 1.3-.4 0-.9-.1-1.3-.1-1.9 0-3.4 1.5-3.4 3.4 0 .3 0 .5.1.8-1 .4-1.6 1.3-1.6 2.3 0 1.4 1.1 2.5 2.5 2.5z"
        fill="none"
        stroke={ST}
        strokeWidth={SW}
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      {[
        [10, 19],
        [12, 18.2],
        [14, 19],
      ].map(([cx, cy], i) => (
        <Path
          key={i}
          d={`M${cx - 1.1} ${cy}h2.2M${cx} ${cy - 1.1}v2.2M${cx - 0.8} ${cy - 0.8}l1.6 1.6M${cx + 0.8} ${cy - 0.8}l-1.6 1.6`}
          stroke={ST}
          strokeWidth={SW * 0.75}
          strokeLinecap="round"
        />
      ))}
    </SvgFrame>
  );
}

function WindOutline() {
  return (
    <SvgFrame>
      <Path
        d="M4.5 9.5h9.5c1.6 0 2.6-.9 2.6-2.1 0-1.3-1-2.2-2.4-2.2-.9 0-1.7.4-2.1 1"
        fill="none"
        stroke={ST}
        strokeWidth={SW}
        strokeLinecap="round"
      />
      <Path
        d="M4 13.5h13c1.4 0 2.3.8 2.3 1.9 0 1.2-.9 2-2.3 2-.8 0-1.5-.3-1.9-.9"
        fill="none"
        stroke={ST}
        strokeWidth={SW}
        strokeLinecap="round"
      />
      <Path
        d="M5.5 17.5h7.5c1 0 1.6.6 1.6 1.4 0 .9-.6 1.5-1.6 1.5-.5 0-1-.2-1.3-.5"
        fill="none"
        stroke={ST}
        strokeWidth={SW}
        strokeLinecap="round"
      />
    </SvgFrame>
  );
}

export default function WeatherSvgFallback({ variant }: { variant: WeatherLottieVariant }) {
  let inner: ReactNode;
  if (variant === 'sun') inner = <SunOutline />;
  else if (variant === 'suncloud') inner = <SunCloudOutline />;
  else if (variant === 'rain') inner = <RainOutline />;
  else if (variant === 'snow') inner = <SnowOutline />;
  else if (variant === 'wind') inner = <WindOutline />;
  else inner = <CloudOutline />;
  return <View style={styles.box}>{inner}</View>;
}

const styles = StyleSheet.create({
  box: { width: 28, height: 28, alignItems: 'center', justifyContent: 'center' },
});
