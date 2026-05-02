import {
  Modal,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Pressable,
} from 'react-native';
import { Colors, Fonts, Spacing, Letter, Shape } from '../constants/design';

type Props = {
  visible: boolean;
  title: string;
  message: string;
  primaryLabel?: string;
  onPrimary: () => void;
  onRequestClose?: () => void;
};

/**
 * Siyah / transparan zemin, ince beyaz kontür — Bundle estetiğine yakın sistem modali.
 */
export default function LuxeModal({
  visible,
  title,
  message,
  primaryLabel = 'Tamam',
  onPrimary,
  onRequestClose,
}: Props) {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onRequestClose ?? onPrimary}
    >
      <Pressable style={styles.backdrop} onPress={onPrimary}>
        <Pressable style={styles.card} onPress={(e) => e.stopPropagation?.()}>
          <View style={styles.rule} />
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.message}>{message}</Text>
          <TouchableOpacity style={styles.btn} onPress={onPrimary} activeOpacity={0.88}>
            <Text style={styles.btnText}>{primaryLabel}</Text>
          </TouchableOpacity>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.72)',
    justifyContent: 'center',
    padding: Spacing.xl,
  },
  card: {
    backgroundColor: 'rgba(0,0,0,0.92)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: Colors.white,
    paddingVertical: Spacing.xl,
    paddingHorizontal: Spacing.xl,
    gap: Spacing.md,
    ...Shape.card,
  },
  rule: {
    height: 1,
    backgroundColor: Colors.border,
    marginBottom: Spacing.xs,
  },
  title: {
    fontFamily: Fonts.heading,
    fontSize: 20,
    color: Colors.white,
    letterSpacing: Letter.serif,
  },
  message: {
    fontFamily: Fonts.body,
    fontSize: 14,
    color: Colors.muted,
    lineHeight: 22,
    letterSpacing: Letter.sans,
  },
  btn: {
    marginTop: Spacing.sm,
    borderWidth: 1,
    borderColor: Colors.white,
    backgroundColor: Colors.black,
    paddingVertical: 14,
    alignItems: 'center',
  },
  btnText: {
    fontFamily: Fonts.bodyBold,
    fontSize: 15,
    color: Colors.white,
    letterSpacing: Letter.sans,
  },
});
