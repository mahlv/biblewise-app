import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Image, Linking, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useAction } from 'convex/react';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { api } from '../convex/_generated/api';
import { AppPressable } from '../components/ui/AppPressable';
import { PRIVACY_POLICY_URL, TERMS_OF_USE_URL } from '../constants/legal';
import { useOnboarding } from '../hooks/useOnboarding';
import { useToast } from '../hooks/useToast';
import { haptics } from '../lib/haptics';
import { openManageSubscription } from '../lib/manageSubscription';
import {
  annualSavingsPercent,
  formatPrice,
  freeTrialInfo,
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

const BENEFITS = [
  { key: 'paywall.benefitRecordings', icon: 'microphone' },
  { key: 'paywall.benefitSummaries', icon: 'text-box-check-outline' },
  { key: 'paywall.benefitWall', icon: 'hands-pray' },
  { key: 'paywall.benefitThemes', icon: 'palette-outline' },
] as const;

const REFRESH_RETRY_DELAY_MS = 1500;

const HERO_IMAGE = require('../assets/paywall/paywall-bible-background.jpg');
/**
 * Visible hero height below the status bar; kept short so the plans and the benefits fit on the first
 * screen. The image is square, so it is shifted to keep the Bible in view.
 */
const HERO_BODY_HEIGHT = 150;
const HERO_BODY_HEIGHT_SMALL = 100;
const SMALL_SCREEN_HEIGHT = 780;
/** Share of the (square) image height where the open Bible sits. */
const HERO_FOCUS = 0.65;
const LOGO_SIZE = 72;
/** The page background fully transparent, so the fade does not turn grey on Android. */
const BACKGROUND_TRANSPARENT = 'rgba(255,248,246,0)';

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
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const heroHeight = (height < SMALL_SCREEN_HEIGHT ? HERO_BODY_HEIGHT_SMALL : HERO_BODY_HEIGHT) + insets.top;
  // Cover the hero with the square image, centred on the Bible instead of the middle of the picture.
  const heroImageTop = Math.max(heroHeight - width, Math.min(0, heroHeight * 0.4 - width * HERO_FOCUS));

  const [packages, setPackages] = useState<PaywallPackages>({ annual: null, monthly: null });
  const [loadState, setLoadState] = useState<LoadState>('loading');
  const [selected, setSelected] = useState<PlanId>('monthly');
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
        // The monthly plan (with the free trial) comes pre-selected.
        setSelected(loaded.monthly ? 'monthly' : 'annual');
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

  /** Free trial of a package, worded from what the store reports (null when there is none). */
  const trialOf = (item: StorePackage | null): { duration: string; free: string } | null => {
    const info = item ? freeTrialInfo(item) : null;
    if (!item || !info) return null;
    return {
      duration: t(info.unit === 'day' ? 'paywall.trialDays' : 'paywall.trialMonths', { count: info.count }),
      free: formatPrice(0, item.product.currencyCode),
    };
  };
  const annualTrial = trialOf(annual);
  const monthlyTrial = trialOf(monthly);
  const chosenTrial = selected === 'annual' ? annualTrial : monthlyTrial;

  const ctaLabel = hasFreeTrial(chosen) ? t('paywall.ctaTrial') : t('paywall.ctaSubscribe');
  const footer = !chosen
    ? ''
    : chosenTrial
      ? t(selected === 'annual' ? 'paywall.trialFooterYearly' : 'paywall.trialFooterMonthly', {
          duration: chosenTrial.duration,
          price: chosen.product.priceString,
        })
      : t(selected === 'annual' ? 'paywall.renewsYearly' : 'paywall.renewsMonthly', { price: chosen.product.priceString });

  return (
    <SafeAreaView style={styles.screen} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={[styles.hero, { height: heroHeight }]} accessible={false} importantForAccessibility="no-hide-descendants">
          <Image
            source={HERO_IMAGE}
            style={{ position: 'absolute', left: 0, top: heroImageTop, width, height: width }}
            resizeMode="cover"
            accessibilityIgnoresInvertColors
          />
          <LinearGradient colors={['rgba(40,10,0,0.45)', 'rgba(40,10,0,0)']} style={styles.heroTopFade} pointerEvents="none" />
          <LinearGradient colors={[BACKGROUND_TRANSPARENT, colors.background]} style={styles.heroBottomFade} pointerEvents="none" />
        </View>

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
                subtitle={
                  annualTrial
                    ? t('paywall.thenPerYear', { price: annual.product.priceString })
                    : t('paywall.justPerMonth', { price: perMonthPrice(annual.product.price, annual.product.currencyCode) })
                }
                subtitleAccent
                price={annualTrial ? annualTrial.free : annual.product.priceString}
                unit={annualTrial ? undefined : t('paywall.perYear')}
                priceNote={annualTrial ? t('paywall.trialBadge', { duration: annualTrial.duration }) : undefined}
                badge={savings > 0 ? t('paywall.save', { percent: savings }) : undefined}
              />
            ) : null}
            {monthly ? (
              <PlanCard
                selected={selected === 'monthly'}
                onPress={() => setSelected('monthly')}
                // "Free" only when the store really offers a trial to this account.
                title={monthlyTrial ? t('paywall.freePlan') : t('paywall.monthly')}
                subtitle={monthlyTrial ? t('paywall.thenPerMonth', { price: monthly.product.priceString }) : t('paywall.billedMonthly')}
                price={monthlyTrial ? monthlyTrial.free : monthly.product.priceString}
                unit={monthlyTrial ? undefined : t('paywall.perMonth')}
                priceNote={monthlyTrial ? t('paywall.trialBadge', { duration: monthlyTrial.duration }) : undefined}
                badge={t('paywall.mostPopular')}
              />
            ) : null}
          </View>
        ) : null}

        <View style={styles.benefits}>
          <Text style={styles.benefitsTitle} accessibilityRole="header">
            {t('paywall.benefitsTitle')}
          </Text>
          {BENEFITS.map(({ key, icon }) => (
            <View key={key} style={styles.benefit}>
              <View style={styles.benefitIcon}>
                <MaterialCommunityIcons name={icon} size={16} color={colors.primary} />
              </View>
              <Text style={styles.benefitText}>{t(key, { limit: MONTHLY_RECORDING_LIMITS.premium })}</Text>
              <MaterialCommunityIcons name="check-circle" size={18} color={colors.tertiary} />
            </View>
          ))}
        </View>
      </ScrollView>

      <AppPressable
        onPress={leave}
        accessibilityRole="button"
        accessibilityLabel={t('paywall.close')}
        hitSlop={8}
        style={[styles.closeButton, { top: insets.top + spacing.sm }]}
      >
        <MaterialCommunityIcons name="close" size={20} color={colors.onSurface} />
      </AppPressable>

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
          <AppPressable onPress={openManageSubscription} accessibilityRole="link" accessibilityLabel={t('paywall.manage')}>
            <Text style={styles.link}>{t('paywall.manage')}</Text>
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
  /** Missing for a free trial, where the price is "$0" and `priceNote` explains it. */
  unit?: string;
  /** Small line under the price, e.g. "Free 7 days". */
  priceNote?: string;
  badge?: string;
}

function PlanCard({ selected, onPress, title, subtitle, subtitleAccent, price, unit, priceNote, badge }: PlanCardProps) {
  return (
    <AppPressable
      onPress={onPress}
      haptic="selection"
      feedback="scale"
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      accessibilityLabel={`${title}, ${price} ${priceNote ?? unit ?? ''}`.trim()}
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
      <View style={styles.planPriceColumn}>
        <Text style={styles.planPrice}>
          {price}
          {unit ? <Text style={styles.planUnit}> {unit}</Text> : null}
        </Text>
        {priceNote ? <Text style={styles.planPriceNote}>{priceNote}</Text> : null}
      </View>
    </AppPressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  hero: { overflow: 'hidden', backgroundColor: colors.surfaceContainer },
  heroTopFade: { position: 'absolute', top: 0, left: 0, right: 0, height: 90 },
  heroBottomFade: { position: 'absolute', bottom: 0, left: 0, right: 0, height: 110 },
  closeButton: {
    position: 'absolute',
    right: spacing.xl,
    width: 36,
    height: 36,
    borderRadius: radius.pill,
    backgroundColor: 'rgba(255,255,255,0.85)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: { paddingBottom: spacing.md, gap: spacing.md },
  // The logo straddles the bottom edge of the hero (half over the picture, half over the page).
  header: { alignItems: 'center', gap: 2, marginTop: -(LOGO_SIZE / 2) - spacing.md, paddingHorizontal: spacing.xl },
  logo: { width: LOGO_SIZE, height: LOGO_SIZE, borderRadius: radius.pill, backgroundColor: colors.surfaceContainerLowest, alignItems: 'center', justifyContent: 'center', ...shadow },
  logoImage: { width: LOGO_SIZE - 6, height: LOGO_SIZE - 6, borderRadius: radius.pill },
  title: { fontFamily: fonts.titleBold, fontSize: 25, color: colors.onSurface, textAlign: 'center', marginTop: spacing.sm },
  subtitle: { fontFamily: fonts.body, fontSize: 14, color: colors.outline, textAlign: 'center' },
  benefits: {
    gap: spacing.sm,
    marginHorizontal: spacing.xl,
    backgroundColor: colors.surfaceContainerLowest,
    borderRadius: radius.lg,
    borderWidth: 1.5,
    borderColor: colors.primary,
    padding: spacing.md,
  },
  benefitsTitle: { fontFamily: fonts.bodyBold, fontSize: 15, color: colors.primary, textAlign: 'center' },
  benefit: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  benefitIcon: { width: 28, height: 28, borderRadius: radius.pill, backgroundColor: colors.surfaceContainer, alignItems: 'center', justifyContent: 'center' },
  benefitText: { flex: 1, fontFamily: fonts.bodySemiBold, fontSize: 13, color: colors.onSurface },
  state: { alignItems: 'center', gap: spacing.md, paddingVertical: spacing.xxl, paddingHorizontal: spacing.xl },
  stateText: { fontFamily: fonts.body, fontSize: 14, color: colors.onSurfaceVariant, textAlign: 'center' },
  retry: { paddingHorizontal: spacing.xl, paddingVertical: spacing.sm, borderRadius: radius.pill, backgroundColor: colors.surfaceContainer },
  retryText: { fontFamily: fonts.bodySemiBold, fontSize: 14, color: colors.primary },
  plans: { gap: spacing.lg, paddingTop: spacing.sm, paddingHorizontal: spacing.xl },
  plan: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surfaceContainerLowest,
    borderRadius: radius.lg,
    borderWidth: 1.5,
    borderColor: colors.outlineVariant,
    paddingVertical: spacing.md,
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
  planPriceColumn: { alignItems: 'flex-end', gap: 2 },
  planPrice: { fontFamily: fonts.bodyBold, fontSize: 20, color: colors.onSurface },
  planPriceNote: { fontFamily: fonts.bodySemiBold, fontSize: 12, color: colors.tertiary },
  planUnit: { fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.outline },
  footer: { paddingHorizontal: spacing.xl, paddingTop: spacing.sm, paddingBottom: spacing.xs, gap: spacing.sm },
  cta: {
    minHeight: 52,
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
