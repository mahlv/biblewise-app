import { StyleSheet, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, fonts, radius, spacing } from '../theme/tokens';
import { BibleReader } from './BibleReader';
import { AppPressable } from './ui/AppPressable';

interface Props {
  statusLabel: string;
  /** Elapsed time, already formatted. */
  clock: string;
  isRecording: boolean;
  canToggle: boolean;
  onToggle: () => void;
  onClose: () => void;
}

/**
 * The Bible on top of the recorder, to follow the sermon while it is recorded. Not a route and not a
 * Modal: the recorder underneath stays mounted (the audio keeps going) and the reader's own sheets
 * can open normally.
 */
export function RecordingBibleOverlay({ statusLabel, clock, isRecording, canToggle, onToggle, onClose }: Props) {
  const { t } = useTranslation();
  return (
    <View style={StyleSheet.absoluteFill} accessibilityViewIsModal>
      <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
        <View style={styles.bar}>
          <View style={styles.status} accessibilityLiveRegion="polite">
            <View style={[styles.dot, !isRecording && styles.dotPaused]} />
            <Text style={styles.statusText}>{statusLabel}</Text>
            <Text style={styles.clock} accessibilityRole="timer">
              {clock}
            </Text>
          </View>
          <AppPressable
            haptic="medium"
            onPress={onToggle}
            disabled={!canToggle}
            accessibilityRole="button"
            accessibilityLabel={isRecording ? t('recording.pause') : t('recording.resume')}
            hitSlop={6}
            style={styles.toggle}
          >
            <MaterialCommunityIcons name={isRecording ? 'pause' : 'play'} size={20} color={colors.onPrimary} />
          </AppPressable>
          <AppPressable onPress={onClose} accessibilityRole="button" accessibilityLabel={t('recording.backToRecording')} hitSlop={6} style={styles.back}>
            <MaterialCommunityIcons name="microphone" size={16} color="#101A44" />
            <Text style={styles.backText} numberOfLines={1}>
              {t('recording.backToRecording')}
            </Text>
          </AppPressable>
        </View>
        <View style={styles.reader}>
          <BibleReader duringRecording />
        </View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#101A44' },
  bar: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  status: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#FF4D6D' },
  dotPaused: { backgroundColor: '#F7F052' },
  statusText: { flexShrink: 1, fontFamily: fonts.bodySemiBold, fontSize: 12, color: '#F4ECEC' },
  clock: { fontFamily: fonts.bodyBold, fontSize: 14, color: '#FFFFFF', fontVariant: ['tabular-nums'] },
  toggle: { width: 34, height: 34, borderRadius: radius.pill, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  back: { maxWidth: '48%', flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#FFFFFF', borderRadius: radius.pill, paddingHorizontal: spacing.md, height: 34 },
  backText: { flexShrink: 1, fontFamily: fonts.bodySemiBold, fontSize: 12, color: '#101A44' },
  reader: { flex: 1 },
});
