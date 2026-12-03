import { StyleSheet, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { colors, fonts, radius, spacing } from '../theme/tokens';
import { NotificationBadge } from './NotificationBadge';
import { AppPressable } from './ui/AppPressable';

interface Props {
  versionLabel: string;
  bookLabel: string;
  onPressVersion: () => void;
  onPressBook: () => void;
  /** Unread notifications; the bell shows the same count badge as Home. */
  unreadCount: number;
  /** Leave out to hide the bell (while recording). */
  onPressNotifications?: () => void;
  onPressTheme: () => void;
}

function Pill({ label, onPress, accessibilityLabel }: { label: string; onPress: () => void; accessibilityLabel: string }) {
  return (
    <AppPressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={({ pressed }) => [styles.pill, pressed && { opacity: 0.8 }]}
    >
      <Text style={styles.pillText} numberOfLines={1}>
        {label}
      </Text>
      <MaterialCommunityIcons name="chevron-down" size={16} color={colors.onSurfaceVariant} />
    </AppPressable>
  );
}

function RoundButton({ icon, onPress, label, unreadCount }: { icon: 'bell-outline' | 'format-size'; onPress: () => void; label: string; unreadCount?: number }) {
  return (
    <AppPressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.round, pressed && { opacity: 0.8 }]}
    >
      <MaterialCommunityIcons name={icon} size={20} color={colors.primary} />
      {unreadCount ? <NotificationBadge count={unreadCount} /> : null}
    </AppPressable>
  );
}

/** Fixed top bar: version + book selectors on the left, notifications + theme on the right. */
export function BibleTopBar({ versionLabel, bookLabel, unreadCount, onPressVersion, onPressBook, onPressNotifications, onPressTheme }: Props) {
  const { t } = useTranslation();
  return (
    <View style={styles.row}>
      <View style={styles.left}>
        <Pill label={versionLabel} onPress={onPressVersion} accessibilityLabel={t('bible.topBar.version', { version: versionLabel })} />
        <Pill label={bookLabel} onPress={onPressBook} accessibilityLabel={t('bible.topBar.book', { book: bookLabel })} />
      </View>
      <View style={styles.right}>
        {onPressNotifications ? (
          <RoundButton icon="bell-outline" label={t('home.notifications')} onPress={onPressNotifications} unreadCount={unreadCount} />
        ) : null}
        <RoundButton icon="format-size" label={t('bible.topBar.themes')} onPress={onPressTheme} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  left: { flex: 1, flexDirection: 'row', gap: spacing.sm },
  right: { flexDirection: 'row', gap: spacing.sm },
  pill: {
    flexShrink: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    backgroundColor: colors.surfaceContainer,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    height: 36,
  },
  pillText: { flexShrink: 1, fontFamily: fonts.bodySemiBold, fontSize: 13, color: colors.onSurface },
  round: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.surfaceContainer,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
