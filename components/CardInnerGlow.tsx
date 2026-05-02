import { StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';

/** Saf siyah zeminde neredeyse görünmez iç ışıltı — kart derinliği */
export default function CardInnerGlow() {
  return (
    <LinearGradient
      pointerEvents="none"
      colors={['rgba(255,255,255,0.055)', 'rgba(255,255,255,0)', 'rgba(255,255,255,0.028)']}
      locations={[0, 0.42, 1]}
      start={{ x: 0.15, y: 0 }}
      end={{ x: 0.85, y: 1 }}
      style={StyleSheet.absoluteFillObject}
    />
  );
}

