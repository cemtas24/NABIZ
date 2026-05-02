import { Image, StyleSheet, Text, View } from 'react-native';

type Props = {
  subtitle?: string;
};

export default function BrandSplash({ subtitle = 'Nabız Elite yükleniyor...' }: Props) {
  return (
    <View style={styles.root}>
      <Image source={require('../assets/branding/image_f27d1e.png')} style={styles.logo} resizeMode="contain" />
      {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#000000',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  logo: {
    width: 260,
    height: 140,
  },
  subtitle: {
    marginTop: 20,
    color: '#9f9f9f',
    fontSize: 12,
    letterSpacing: 1.3,
    textTransform: 'uppercase',
  },
});
