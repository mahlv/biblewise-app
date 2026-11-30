import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Image, Linking, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useAction } from 'convex/react';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { api } from '../convex/_generated/api';
import { AppPressable } from '../components/ui/AppPressable';
import { PRIVACY_POLICY_URL, TERMS_OF_USE_URL } from '../constants/legal';
import { useOnboarding } from '../hooks/useOnboarding';
import { useToast } from '../hooks/useToast';
import { haptics } from '../lib/haptics';
import {
  annualSavingsPercent,
  hasFreeTrial,
  loadPackages,
  perMonthPrice,
  purchasePackage,
  restorePurchases,
  type PaywallPackages,
  type StorePackage,
} from '../lib/purchases';
import { MONTHLY_RECORDING_LIMITS } from '../lib/subscriptionLimits';
import { colors, fonts, radius, shadow, spacing } from '../theme/tokens';

type PlanId = 'annual' | 'monthly';
type LoadState = 'loading' | 'ready' | 'error';

const BENEFIT_KEYS = [
  'paywall.benefitRecordings',
  'paywall.benefitSummaries',
  'paywall.benefitWall',
  'paywall.benefitThemes',
  'paywall.benefitJournal',
] as const;

const REFRESH_RETRY_DELAY_MS = 1500;

/** Leaves the paywall: back to where it was opened from (Home or the recorder gate). */
function leave() {
  if (router.canGoBack()) router.back();
  else router.replace('/home');
}

/** Premium paywall: plans come from RevenueCat; prices, savings and renewal text are never hardcoded. */
export default function PaywallScreen() {
  const { t } = useTranslation();
  const toast = useToast();
  const { anonymousId } = useOnboarding();
  const refreshPlan = useAction(api.subscriptions.refreshPlan);

  const [packages, setPackages] = useState<PaywallPackages>({ annual: null, monthly: null });
  const [loadState, setLoadState] = useState<LoadState>('loading');
  const [selected, setSelected] = useState<PlanId>('annual');
  const [purchasing, setPurchasing] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const busy = purchasing || restoring;

  // Plans are fetched from the store; `reloadKey` re-runs the effect for "Try again".
  const [reloadKey, setReloadKey] = useState(0);
  useEffect(() => {
    let cancelled = false;
    loadPackages()
      .then((loaded) => {
        if (cancelled) return;
        if (!loaded.annual && !loaded.monthly) throw new Error('No packages');
        setPackages(loaded);
        setSelected(loaded.annual ? 'annual' : 'monthly');
        setLoadState('ready');
      })
      .catch(() => {
        if (!cancelled) setLoadState('error');
      });
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  const retryLoad = () => {
    setLoadState('loading');
    setReloadKey((key) => key + 1);
  };

  /** Asks the server to re-read the subscription; retries once because the store can take a moment. */
  const syncPlan = useCallback(async (): Promise<boolean> => {
    if (!anonymousId) return false;
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        if ((await refreshPlan({ anonymousId })) === 'premium') return true;
      } catch {
        // Try once more, then let the background sync (app start / foreground) finish the job.
      }
      if (attempt === 0) await new Promise((resolve) => setTimeout(resolve, REFRESH_RETRY_DELAY_MS));
    }
    return false;
  }, [anonymousId, refreshPlan]);

  const { annual, monthly } = packages;
  const chosen: StorePackage | null = selected === 'annual' ? annual : monthly;
  const savings = annual && monthly ? annualSavingsPercent(monthly.product.price, annual.product.price) : 0;

  const handlePurchase = async () => {
    if (!chosen || busy) return;
    setPurchasing(true);
    try {
      const result = await purchasePackage(chosen);
      if (result.status === 'cancelled') return;
      if (result.status === 'failed') {
        haptics.error();
        Alert.alert(t('paywall.purchaseFailedTitle'), t('paywall.purchaseFailedBody'));
        return;
      }
      haptics.success();
      await syncPlan();
      toast(t('paywall.success'));
      leave();
    } finally {
      setPurchasing(false);
    }
  };

  const handleRestore = async () => {
    if (busy) return;
    setRestoring(true);
    try {
      const result = await restorePurchases();
      if (result.status === 'failed') {
        Alert.alert(t('paywall.restoreTitle'), t('paywall.restoreFailed'));
        return;
      }
      if (!result.isPremium) {
        Alert.alert(t('paywall.restoreTitle'), t('paywall.restoreNone'));
        return;
      }
      haptics.success();
      await syncPlan();
      toast(t('paywall.restoreDone'));
      leave();
    } finally {
      setRestoring(false);
    }
  };

  const openLink = (url: string) => void Linking.openURL(url).catch(() => undefined);

  const ctaLabel = hasFreeTrial(chosen) ? t('paywall.ctaTrial') : t('paywall.ctaSubscribe');
  const footer = chosen
    ? t(selected === 'annual' ? 'paywall.renewsYearly' : 'paywall.renewsMonthly', { price: chosen.product.priceString })
    : '';

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
      <View style={styles.closeRow}>
        <AppPressable onPress={leave} accessibilityRole="button" accessibilityLabel={t('paywall.close')} hitSlop={8} style={styles.closeButton}>
          <MaterialCommunityIcons name="close" size={20} color={colors.onSurfaceVariant} />
        </AppPressable>
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <View style={styles.logo} accessibilityRole="image" accessibilityLabel={t('onboarding.logoLabel')}>
            <Image source={require('../assets/bw logo/bw-logo-v1.png')} style={styles.logoImage} resizeMode="cover" />
          </View>
          <Text style={styles.title} accessibilityRole="header">
            {t('paywall.title')}
          </Text>
          <Text style={styles.subtitle}>{t('paywall.subtitle')}</Text>
        </View>

        {loadState === 'loading' ? (
          <View style={styles.state}>
            <ActivityIndicator color={colors.primary} />
            <Text style={styles.stateText}>{t('paywall.loading')}</Text>
          </View>
        ) : null}

        {loadState === 'error' ? (
          <View style={styles.state}>
            <Text style={styles.stateText}>{t('paywall.unavailable')}</Text>
            <AppPressable onPress={retryLoad} accessibilityRole="button" style={styles.retry}>
              <Text style={styles.retryText}>{t('paywall.retry')}</Text>
            </AppPressable>
          </View>
        ) : null}

        {loadState === 'ready' ? (
          <View style={styles.plans}>
            {annual ? (
              <PlanCard
                selected={selected === 'annual'}
                onPress={() => setSelected('annual')}
                title={t('paywall.annual')}
                subtitle={t('paywall.justPerMonth', { price: perMonthPrice(annual.product.price, annual.product.currencyCode) })}
                subtitleAccent
                price={annual.product.priceString}
                unit={t('paywall.perYear')}
                badge={savings > 0 ? `${t('paywall.mostPopular')} • ${t('paywall.save', { percent: savings })}` : t('paywall.mostPopular')}
              />
            ) : null}
            {monthly ? (
              <PlanCard
                selected={selected === 'monthly'}
                onPress={() => setSelected('monthly')}
                title={t('paywall.monthly')}
                subtitle={t('paywall.billedMonthly')}
                price={monthly.product.priceString}
                unit={t('paywall.perMonth')}
              />
            ) : null}
          </View>
        ) : null}

        <View style={styles.benefits}>
          {BENEFIT_KEYS.map((key) => (
            <View key={key} style={styles.benefit}>
              <View style={styles.check}>
                <MaterialCommunityIcons name="check" size={16} color={colors.tertiary} />
              </View>
              <Text style={styles.benefitText}>{t(key, { limit: MONTHLY_RECORDING_LIMITS.premium })}</Text>
            </View>
          ))}
        </View>
      </ScrollView>

      <View style={styles.footer}>
        <AppPressable
          onPress={() => void handlePurchase()}
          disabled={!chosen || busy}
          accessibilityRole="button"
          accessibilityLabel={ctaLabel}
          accessibilityState={{ disabled: !chosen || busy, busy: purchasing }}
          style={[styles.cta, (!chosen || busy) && styles.ctaDisabled]}
        >
          {purchasing ? (
            <ActivityIndicator color={colors.onPrimary} />
          ) : (
            <>
              <Text style={styles.ctaText}>{ctaLabel}</Text>
              <MaterialCommunityIcons name="arrow-right" size={20} color={colors.onPrimary} />
            </>
          )}
        </AppPressable>

        {footer ? (
          <View style={styles.renews}>
            <MaterialCommunityIcons name="autorenew" size={16} color={colors.tertiary} />
            <Text style={styles.renewsText}>{footer}</Text>
          </View>
        ) : null}

        <View style={styles.links}>
          <AppPressable onPress={() => void handleRestore()} disabled={busy} accessibilityRole="button" accessibilityLabel={t('paywall.restore')}>
            <Text style={styles.link}>{restoring ? t('paywall.loading') : t('paywall.restore')}</Text>
          </AppPressable>
          <Text style={styles.dot}>•</Text>
          <AppPressable onPress={() => openLink(TERMS_OF_USE_URL)} accessibilityRole="link" accessibilityLabel={t('paywall.terms')}>
            <Text style={styles.link}>{t('paywall.terms')}</Text>
          </AppPressable>
          <Text style={styles.dot}>•</Text>
          <AppPressable onPress={() => openLink(PRIVACY_POLICY_URL)} accessibilityRole="link" accessibilityLabel={t('paywall.privacy')}>
            <Text style={styles.link}>{t('paywall.privacy')}</Text>
          </AppPressable>
        </View>
      </View>
    </SafeAreaView>
  );
}

interface PlanCardProps {
  selected: boolean;
  onPress: () => void;
  title: string;
  subtitle: string;
  subtitleAccent?: boolean;
  price: string;
  unit: string;
  badge?: string;
}

function PlanCard({ selected, onPress, title, subtitle, subtitleAccent, price, unit, badge }: PlanCardProps) {
  return (
    <AppPressable
      onPress={onPress}
      haptic="selection"
      feedback="scale"
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      accessibilityLabel={`${title}, ${price} ${unit}`}
      style={[styles.plan, selected && styles.planSelected]}
    >
      {badge ? (
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{badge}</Text>
        </View>
      ) : null}
      <View style={[styles.radio, selected && styles.radioSelected]}>{selected ? <View style={styles.radioDot} /> : null}</View>
      <View style={styles.planInfo}>
        <Text style={styles.planTitle}>{title}</Text>
        <Text style={[styles.planSubtitle, subtitleAccent && styles.planSubtitleAccent]}>{subtitle}</Text>
      </View>
      <Text style={styles.planPrice}>
        {price}
        <Text style={styles.planUnit}> {unit}</Text>
      </Text>
    </AppPressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  closeRow: { alignItems: 'flex-end', paddingHorizontal: spacing.xl, paddingTop: spacing.sm },
  closeButton: { width: 36, height: 36, borderRadius: radius.pill, backgroundColor: colors.surfaceContainer, alignItems: 'center', justifyContent: 'center' },
  content: { paddingHorizontal: spacing.xl, paddingBottom: spacing.lg, gap: spacing.xxl },
  header: { alignItems: 'center', gap: spacing.sm, paddingTop: spacing.sm },
  logo: { width: 84, height: 84, borderRadius: radius.pill, backgroundColor: colors.surfaceContainerLowest, alignItems: 'center', justifyContent: 'center', ...shadow },
  logoImage: { width: 84, height: 84, borderRadius: radius.pill },
  title: { fontFamily: fonts.titleBold, fontSize: 30, color: colors.onSurface, textAlign: 'center', marginTop: spacing.md },
  subtitle: { fontFamily: fonts.body, fontSize: 15, color: colors.outline, textAlign: 'center' },
  benefits: { gap: spacing.sm },
  benefit: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surfaceContainerLowest,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
  },
  check: { width: 26, height: 26, borderRadius: radius.pill, backgroundColor: '#DDF3E3', alignItems: 'center', justifyContent: 'center' },
  benefitText: { flex: 1, fontFamily: fonts.bodySemiBold, fontSize: 14, color: colors.onSurface },
  state: { alignItems: 'center', gap: spacing.md, paddingVertical: spacing.xxl },
  stateText: { fontFamily: fonts.body, fontSize: 14, color: colors.onSurfaceVariant, textAlign: 'center' },
  retry: { paddingHorizontal: spacing.xl, paddingVertical: spacing.sm, borderRadius: radius.pill, backgroundColor: colors.surfaceContainer },
  retryText: { fontFamily: fonts.bodySemiBold, fontSize: 14, color: colors.primary },
  plans: { gap: spacing.md, paddingTop: spacing.sm },
  plan: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surfaceContainerLowest,
    borderRadius: radius.lg,
    borderWidth: 1.5,
    borderColor: colors.outlineVariant,
    paddingVertical: spacing.lg,
    paddingHorizontal: spacing.lg,
  },
  planSelected: { borderColor: colors.primary },
  badge: { position: 'absolute', top: -12, right: spacing.lg, backgroundColor: colors.primary, borderRadius: radius.pill, paddingHorizontal: spacing.md, paddingVertical: 4 },
  badgeText: { fontFamily: fonts.bodyBold, fontSize: 11, letterSpacing: 0.4, color: colors.onPrimary },
  radio: { width: 26, height: 26, borderRadius: radius.pill, borderWidth: 2, borderColor: colors.outlineVariant, alignItems: 'center', justifyContent: 'center' },
  radioSelected: { borderColor: colors.primary },
  radioDot: { width: 12, height: 12, borderRadius: radius.pill, backgroundColor: colors.primary },
  planInfo: { flex: 1, gap: 2 },
  planTitle: { fontFamily: fonts.bodyBold, fontSize: 17, color: colors.onSurface },
  planSubtitle: { fontFamily: fonts.body, fontSize: 13, color: colors.outline },
  planSubtitleAccent: { fontFamily: fonts.bodySemiBold, color: colors.primary },
  planPrice: { fontFamily: fonts.bodyBold, fontSize: 20, color: colors.onSurface },
  planUnit: { fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.outline },
  footer: { paddingHorizontal: spacing.xl, paddingTop: spacing.sm, paddingBottom: spacing.sm, gap: spacing.md },
  cta: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    backgroundColor: colors.primary,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.xl,
    ...shadow,
    shadowOpacity: 0.25,
  },
  ctaDisabled: { opacity: 0.6 },
  ctaText: { flexShrink: 1, fontFamily: fonts.bodyBold, fontSize: 16, color: colors.onPrimary, textAlign: 'center' },
  renews: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm },
  renewsText: { fontFamily: fonts.body, fontSize: 13, color: colors.outline },
  links: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', gap: spacing.sm },
  link: { fontFamily: fonts.bodyMedium, fontSize: 12, color: colors.outline },
  dot: { fontFamily: fonts.body, fontSize: 12, color: colors.outline },
});
