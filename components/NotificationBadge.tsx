import { StyleSheet, Text, View } from 'react-native';
import { colors, fonts } from '../theme/tokens';

/** Unread-count bubble for the notification bell (hidden at zero); shared by Home and the Bible tab. */
export function NotificationBadge({ count }: { count: number }) {
  if (count <= 0) return null;
  return (
    <View style={styles.badge}>
      <Text style={styles.text}>{count > 99 ? '99+' : count}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    position: 'absolute',
    top: 2,
    right: 0,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#E5252A',
    borderWidth: 1.5,
    borderColor: colors.background,
  },
  text: { fontFamily: fonts.bodyBold, fontSize: 10, lineHeight: 12, color: colors.onPrimary },
});
