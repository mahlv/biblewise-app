import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { useMutation, useQuery } from 'convex/react';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { api } from '../../convex/_generated/api';
import type { Id } from '../../convex/_generated/dataModel';
import { LanguageSwitcher, currentLanguageName } from '../../components/LanguageSwitcher';
import { PrimaryButton } from '../../components/PrimaryButton';
import { ProfileTextField } from '../../components/ProfileTextField';
import { useOnboarding } from '../../hooks/useOnboarding';
import { useToast } from '../../hooks/useToast';
import { haptics, isHapticsEnabled, setHapticsEnabled } from '../../lib/haptics';
import { openManageSubscription } from '../../lib/manageSubscription';
import { AGE_RANGES, type AgeRange } from '../../lib/onboardingOptions';
import { isMissingNativeModule, pickAndUploadProfileImage } from '../../lib/profileImage';
import { syncWidget } from '../../lib/widgetSync';
import { serverErrorMessage } from '../../lib/serverError';
import { brandGradient, colors, fonts, radius, spacing } from '../../theme/tokens';
import { AppPressable } from '../../components/ui/AppPressable';

const EMAIL_FORMAT = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const AVATAR_SIZE = 120;

/** Edit profile: photo, name, age range, email, country, city and church. */
export default function EditProfileScreen() {
  const { anonymousId } = useOnboarding();
  const toast = useToast();
  const { t } = useTranslation();
  const [languageOpen, setLanguageOpen] = useState(false);
  const user = useQuery(api.users.getUserByAnonymousId, anonymousId ? { anonymousId } : 'skip');
  const generateUploadUrl = useMutation(api.users.generateProfileImageUploadUrl);
  const updateProfile = useMutation(api.users.updateUserProfile);

  const [vibration, setVibration] = useState(isHapticsEnabled());
  const [name, setName] = useState('');
  const [ageRange, setAgeRange] = useState<AgeRange | null>(null);
  const [email, setEmail] = useState('');
  const [country, setCountry] = useState('');
  const [city, setCity] = useState('');
  const [churchName, setChurchName] = useState('');
  const [emailError, setEmailError] = useState<string | null>(null);

  const [previewUri, setPreviewUri] = useState<string | null>(null);
  const [newImageId, setNewImageId] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);

  // Pre-fill once; later live updates from Convex must not overwrite what the user is typing.
  const hydrated = useRef(false);
  useEffect(() => {
    if (!user || hydrated.current) return;
    hydrated.current = true;
    setName(user.name ?? '');
    setAgeRange(user.ageRange);
    setEmail(user.email ?? '');
    setCountry(user.country ?? '');
    setCity(user.city ?? '');
    setChurchName(user.churchName ?? '');
  }, [user]);

  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/home'));

  const handlePickImage = async () => {
    if (!anonymousId || uploading) return;
    setUploading(true);
    try {
      const picked = await pickAndUploadProfileImage(() => generateUploadUrl({ anonymousId }));
      if (picked) {
        setPreviewUri(picked.uri);
        setNewImageId(picked.storageId);
      }
    } catch (error) {
      if (isMissingNativeModule(error)) {
        Alert.alert(t('profile.updateNeededTitle'), t('profile.updateNeededBody'));
      } else {
        Alert.alert(t('profile.photoFailed'), t('common.tryAgain'));
      }
    } finally {
      setUploading(false);
    }
  };

  const handleSave = async () => {
    if (!anonymousId || saving || uploading) return;
    const trimmedEmail = email.trim();
    if (trimmedEmail && !EMAIL_FORMAT.test(trimmedEmail)) {
      setEmailError(t('profile.emailInvalid'));
      return;
    }

    setSaving(true);
    try {
      await updateProfile({
        anonymousId,
        name,
        email: trimmedEmail,
        country,
        city,
        churchName,
        ...(ageRange ? { ageRange } : {}),
        ...(newImageId ? { profileImageId: newImageId as Id<'_storage'> } : {}),
      });
      haptics.success();
      toast(t('profile.updated'));
      goBack();
    } catch (error) {
      haptics.error();
      Alert.alert(t('profile.saveFailed'), serverErrorMessage(error, t('common.tryAgain')));
      setSaving(false);
    }
  };

  const avatarUri = previewUri ?? user?.profileImageUrl ?? null;
  const initial = name.trim()[0]?.toUpperCase();

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <AppPressable onPress={goBack} accessibilityRole="button" accessibilityLabel={t('common.back')} style={styles.headerButton}>
          <MaterialCommunityIcons name="arrow-left" size={24} color={colors.onSurface} />
        </AppPressable>
        <Text style={styles.headerTitle}>{t('profile.title')}</Text>
        <View style={styles.headerButton} />
      </View>

      {user === undefined ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.primary} />
        </View>
      ) : (
        <KeyboardAvoidingView style={styles.flex} behavior="padding">
          <ScrollView
            contentContainerStyle={styles.content}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <AppPressable
              onPress={handlePickImage}
              accessibilityRole="button"
              accessibilityLabel={t('profile.changePhoto')}
              style={styles.avatarWrapper}
            >
              {avatarUri ? (
                <Image source={{ uri: avatarUri }} style={styles.avatar} />
              ) : (
                <LinearGradient
                  colors={brandGradient.colors}
                  locations={brandGradient.locations}
                  start={brandGradient.start}
                  end={brandGradient.end}
                  style={styles.avatar}
                >
                  {initial ? (
                    <Text style={styles.initial}>{initial}</Text>
                  ) : (
                    <MaterialCommunityIcons name="account" size={56} color={colors.onPrimary} />
                  )}
                </LinearGradient>
              )}
              {uploading ? (
                <View style={[styles.avatar, styles.avatarOverlay]}>
                  <ActivityIndicator color={colors.onPrimary} />
                </View>
              ) : null}
              <View style={styles.cameraBadge}>
                <MaterialCommunityIcons name="camera" size={16} color={colors.onPrimary} />
              </View>
            </AppPressable>

            <View style={styles.form}>
              <ProfileTextField label={t('profile.name')} value={name} onChangeText={setName} placeholder={t('profile.namePlaceholder')} autoComplete="name" maxLength={80} />

              <View style={styles.ageGroup}>
                <Text style={styles.ageLabel}>{t('profile.age')}</Text>
                <View style={styles.chips}>
                  {AGE_RANGES.map((range) => {
                    const selected = ageRange === range;
                    return (
                      <AppPressable haptic="selection"
                        key={range}
                        onPress={() => setAgeRange(range)}
                        accessibilityRole="button"
                        accessibilityState={{ selected }}
                        style={[styles.chip, selected && styles.chipSelected]}
                      >
                        <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{range}</Text>
                      </AppPressable>
                    );
                  })}
                </View>
              </View>

              <ProfileTextField
                label={t('profile.email')}
                value={email}
                onChangeText={(value) => {
                  setEmail(value);
                  if (emailError) setEmailError(null);
                }}
                placeholder={t('profile.emailPlaceholder')}
                keyboardType="email-address"
                autoCapitalize="none"
                autoComplete="email"
                error={emailError}
              />
              <ProfileTextField label={t('profile.country')} value={country} onChangeText={setCountry} placeholder={t('profile.countryPlaceholder')} maxLength={120} />
              <ProfileTextField label={t('profile.city')} value={city} onChangeText={setCity} placeholder={t('profile.cityPlaceholder')} maxLength={120} />
              <ProfileTextField
                label={t('profile.church')}
                value={churchName}
                onChangeText={setChurchName}
                placeholder={t('profile.churchPlaceholder')}
                maxLength={120}
              />
            </View>

            <AppPressable
              haptic="selection"
              onPress={() => setLanguageOpen(true)}
              accessibilityRole="button"
              accessibilityLabel={`${t('language.title')}: ${currentLanguageName()}`}
              style={styles.preference}
            >
              <View style={styles.preferenceTexts}>
                <Text style={styles.preferenceTitle}>{t('language.title')}</Text>
                <Text style={styles.preferenceBody}>{currentLanguageName()}</Text>
              </View>
              <MaterialCommunityIcons name="chevron-right" size={22} color={colors.outline} />
            </AppPressable>

            <View style={styles.preference}>
              <View style={styles.preferenceTexts}>
                <Text style={styles.preferenceTitle}>{t('profile.haptics')}</Text>
                <Text style={styles.preferenceBody}>{t('profile.hapticsBody')}</Text>
              </View>
              <Switch
                value={vibration}
                onValueChange={(value) => {
                  setVibration(value);
                  void setHapticsEnabled(value).then(() => {
                    if (value) haptics.selection();
                  });
                }}
                trackColor={{ false: colors.outlineVariant, true: colors.primary }}
                thumbColor={colors.onPrimary}
                accessibilityLabel={t('profile.haptics')}
              />
            </View>

            {/* Only subscribers have something to manage; the church plan is not sold through the store. */}
            {user?.plan === 'premium' ? (
              <AppPressable
                onPress={openManageSubscription}
                accessibilityRole="link"
                accessibilityLabel={t('paywall.manage')}
                style={styles.preference}
              >
                <View style={styles.preferenceTexts}>
                  <Text style={styles.preferenceTitle}>{t('paywall.manage')}</Text>
                  <Text style={styles.preferenceBody}>{t('paywall.manageHint')}</Text>
                </View>
                <MaterialCommunityIcons name="open-in-new" size={20} color={colors.outline} />
              </AppPressable>
            ) : null}
          </ScrollView>

          <View style={styles.footer}>
            <PrimaryButton label={t('common.save')} showArrow={false} onPress={handleSave} loading={saving} disabled={uploading} />
          </View>
        </KeyboardAvoidingView>
      )}
      {/* The widget text follows the app language, so redraw it after a change. */}
      <LanguageSwitcher visible={languageOpen} onClose={() => setLanguageOpen(false)} onChanged={() => void syncWidget()} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  headerButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { fontFamily: fonts.titleSemiBold, fontSize: 22, color: colors.onSurface },
  content: { paddingHorizontal: spacing.xl, paddingTop: spacing.md, paddingBottom: spacing.xxl, gap: spacing.xxl },
  avatarWrapper: { alignSelf: 'center' },
  avatar: {
    width: AVATAR_SIZE,
    height: AVATAR_SIZE,
    borderRadius: AVATAR_SIZE / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarOverlay: { position: 'absolute', backgroundColor: 'rgba(58,10,0,0.45)' },
  initial: { fontFamily: fonts.titleSemiBold, fontSize: 52, color: colors.onPrimary },
  cameraBadge: {
    position: 'absolute',
    right: 2,
    bottom: 2,
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary,
    borderWidth: 3,
    borderColor: colors.background,
  },
  form: { gap: spacing.lg },
  preference: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, backgroundColor: colors.surfaceContainerLowest, borderRadius: radius.lg, padding: spacing.lg },
  preferenceTexts: { flex: 1, gap: 2 },
  preferenceTitle: { fontFamily: fonts.bodyBold, fontSize: 15, color: colors.onSurface },
  preferenceBody: { fontFamily: fonts.body, fontSize: 12, color: colors.onSurfaceVariant },
  ageGroup: { gap: 6 },
  ageLabel: { fontFamily: fonts.bodySemiBold, fontSize: 13, color: colors.onSurfaceVariant },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: {
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
    backgroundColor: colors.surfaceContainerLowest,
    paddingHorizontal: spacing.lg,
    paddingVertical: 10,
  },
  chipSelected: { backgroundColor: colors.selectedContainer, borderColor: colors.primary },
  chipText: { fontFamily: fonts.bodyMedium, fontSize: 14, color: colors.onSurfaceVariant },
  chipTextSelected: { fontFamily: fonts.bodySemiBold, color: colors.primary },
  footer: { paddingHorizontal: spacing.xl, paddingTop: spacing.sm, paddingBottom: spacing.md },
});
