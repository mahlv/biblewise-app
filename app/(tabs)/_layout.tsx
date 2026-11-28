import { View } from 'react-native';
import { Tabs } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppTabBar } from '../../components/AppTabBar';
import { MicFab } from '../../components/MicFab';
import { useStartRecording } from '../../hooks/useStartRecording';
import { colors } from '../../theme/tokens';

/** Approximate tab bar content height, used to float the mic button above it. */
const TAB_BAR_HEIGHT = 58;

function TabsWithFab() {
  const insets = useSafeAreaInsets();
  const { t } = useTranslation();
  const { startRecording } = useStartRecording();

  return (
    <View style={{ flex: 1 }}>
      <Tabs
        tabBar={(props) => <AppTabBar {...props} />}
        screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: colors.background } }}
      >
        <Tabs.Screen name="home" options={{ title: t('tabs.home') }} />
        <Tabs.Screen name="bible" options={{ title: t('tabs.bible') }} />
        <Tabs.Screen name="diary" options={{ title: t('tabs.diary') }} />
      </Tabs>
      <View style={{ position: 'absolute', right: 20, bottom: TAB_BAR_HEIGHT + Math.max(insets.bottom, 8) + 12 }}>
        <MicFab onPress={startRecording} />
      </View>
    </View>
  );
}

/** Main area: shared bottom tab bar (Início / Bíblia / Diário) plus the floating mic button. */
export default function MainLayout() {
  return <TabsWithFab />;
}
