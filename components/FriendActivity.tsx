import { View, Text, StyleSheet, Image } from 'react-native';
import { Colors, Fonts, Radius, Spacing } from '../constants/design';

export interface ActivityItem {
  id: string;
  friendUsername: string;
  friendAvatar?: string | null;
  type: 'vote' | 'quiz' | 'prediction' | 'wordle';
  content: string;
  timestamp: string;
}

interface Props {
  activities: ActivityItem[];
}

function timeAgo(dateStr: string): string {
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'Az önce';
  if (mins < 60) return `${mins} dk önce`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs} sa önce`;
  return `${Math.floor(hrs / 24)} gün önce`;
}

const TYPE_ICONS = { vote: '👇', quiz: '📝', prediction: '🔮', wordle: '🟩' };

export default function FriendActivity({ activities }: Props) {
  if (activities.length === 0) {
    return (
      <View style={styles.empty}>
        <Text style={styles.emptyText}>Henüz arkadaş aktivitesi yok</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {activities.map((item) => (
        <View key={item.id} style={styles.item}>
          <View style={styles.avatar}>
            {item.friendAvatar ? (
              <Image source={{ uri: item.friendAvatar }} style={styles.avatarImg} />
            ) : (
              <Text style={styles.avatarPlaceholder}>
                {item.friendUsername.charAt(0).toUpperCase()}
              </Text>
            )}
          </View>
          <View style={styles.content}>
            <Text style={styles.text}>
              <Text style={styles.username}>{item.friendUsername}</Text>
              {' '}
              <Text>{item.content}</Text>
            </Text>
            <Text style={styles.time}>{timeAgo(item.timestamp)}</Text>
          </View>
          <Text style={styles.icon}>{TYPE_ICONS[item.type]}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: Spacing.sm },
  empty: { padding: Spacing.xl, alignItems: 'center' },
  emptyText: { fontFamily: Fonts.body, fontSize: 14, color: Colors.muted },
  item: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.md,
    backgroundColor: Colors.surface1,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: Spacing.md,
  },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Colors.surface2,
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
  },
  avatarImg: { width: '100%', height: '100%' },
  avatarPlaceholder: { fontFamily: Fonts.bodyBold, fontSize: 16, color: Colors.text },
  content: { flex: 1 },
  text: { fontFamily: Fonts.body, fontSize: 13, color: Colors.muted, lineHeight: 20 },
  username: { fontFamily: Fonts.bodyBold, color: Colors.text },
  time: { fontFamily: Fonts.body, fontSize: 11, color: Colors.muted, marginTop: 3 },
  icon: { fontSize: 20 },
});
