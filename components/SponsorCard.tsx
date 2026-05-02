import { View, Text, StyleSheet, TouchableOpacity, Image, Linking } from 'react-native';
import { Sponsor } from '../lib/supabase';
import { Colors, Fonts, Spacing, Letter, Shape } from '../constants/design';
import CardInnerGlow from './CardInnerGlow';

interface Props {
  sponsor: Sponsor;
}

export default function SponsorCard({ sponsor }: Props) {
  const handlePress = () => {
    if (sponsor.url) Linking.openURL(sponsor.url);
  };

  return (
    <TouchableOpacity style={styles.card} onPress={handlePress} activeOpacity={0.9}>
      <CardInnerGlow />
      <View style={styles.sponsorBadge}>
        <Text style={styles.sponsorText}>Sponsorlu</Text>
      </View>
      <View style={styles.body}>
        {sponsor.logo_url && (
          <Image source={{ uri: sponsor.logo_url }} style={styles.logo} resizeMode="contain" />
        )}
        <View style={styles.content}>
          <Text style={styles.brand}>{sponsor.brand_name}</Text>
          <Text style={styles.title} numberOfLines={2}>{sponsor.title}</Text>
          {sponsor.description && (
            <Text style={styles.desc} numberOfLines={2}>{sponsor.description}</Text>
          )}
        </View>
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    ...Shape.card,
    backgroundColor: Colors.surface2,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: Colors.border,
    marginHorizontal: Spacing.lg,
    marginBottom: Spacing.lg,
    overflow: 'hidden',
    position: 'relative',
  },
  sponsorBadge: {
    backgroundColor: Colors.surface1,
    paddingHorizontal: Spacing.md,
    paddingVertical: 4,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
    alignSelf: 'flex-start',
  },
  sponsorText: {
    fontFamily: Fonts.label,
    fontSize: 9,
    color: Colors.muted,
    letterSpacing: Letter.labelCaps,
    textTransform: 'uppercase',
  },
  body: { flexDirection: 'row', padding: Spacing.lg, gap: Spacing.md, alignItems: 'center' },
  logo: { width: 48, height: 48, borderRadius: 16 },
  content: { flex: 1 },
  brand: { fontFamily: Fonts.body, fontSize: 11, color: Colors.muted, marginBottom: 3 },
  title: {
    fontFamily: Fonts.heading,
    fontSize: 16,
    color: Colors.text,
    lineHeight: 22,
    letterSpacing: Letter.serif,
  },
  desc: { fontFamily: Fonts.body, fontSize: 13, color: Colors.muted, marginTop: 4, lineHeight: 19 },
});
