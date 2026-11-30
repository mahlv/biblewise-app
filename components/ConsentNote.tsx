import { Linking, StyleSheet, Text, View } from 'react-native';
import { Trans } from 'react-i18next';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { PRIVACY_POLICY_URL, TERMS_OF_USE_URL } from '../constants/legal';
import { colors, fonts, spacing } from '../theme/tokens';

const openLink = (url: string) => void Linking.openURL(url).catch(() => undefined);

/**
 * "By continuing, you agree to our Privacy Policy and Terms of Use." with both
 * documents tappable. The translation marks them with `<privacy>` and `<terms>`.
 */
export function ConsentNote() {
  return (
    <View style={styles.row}>
      <MaterialCommunityIcons name="check-circle" size={18} color={colors.tertiary} />
      <Text style={styles.text}>
        <Trans
          i18nKey="onboarding.welcome.consent"
          components={{
            privacy: (
              <Text style={styles.link} accessibilityRole="link" onPress={() => openLink(PRIVACY_POLICY_URL)} />
            ),
            terms: <Text style={styles.link} accessibilityRole="link" onPress={() => openLink(TERMS_OF_USE_URL)} />,
          }}
        />
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.sm,
  },
  text: {
    flexShrink: 1,
    fontFamily: fonts.body,
    fontSize: 12,
    lineHeight: 17,
    color: colors.onSurfaceVariant,
    textAlign: 'center',
  },
  link: {
    fontFamily: fonts.bodySemiBold,
    color: colors.primary,
    textDecorationLine: 'underline',
  },
});
