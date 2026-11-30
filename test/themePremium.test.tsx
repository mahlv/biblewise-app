import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { ThemePickerSheet } from '../components/ThemePickerSheet';
import { ThemeRow } from '../components/ThemeRow';
import { AppPressable } from '../components/ui/AppPressable';
import { BIBLE_THEMES, isThemeUnlocked } from '../constants/bibleThemes';
import { changeLanguage } from '../lib/i18n';

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: { getItem: () => Promise.resolve(null), setItem: () => Promise.resolve() },
}));

const FREE_THEME = BIBLE_THEMES.find((theme) => !theme.isPremium)!;
const PREMIUM_THEME = BIBLE_THEMES.find((theme) => theme.isPremium)!;

describe('premium Bible themes', () => {
  beforeEach(() => changeLanguage('en'));
  afterEach(() => changeLanguage('pt-BR'));

  it('keeps free themes open and premium themes behind the subscription', () => {
    expect(isThemeUnlocked(FREE_THEME, false)).toBe(true);
    expect(isThemeUnlocked(PREMIUM_THEME, false)).toBe(false);
    expect(isThemeUnlocked(PREMIUM_THEME, true)).toBe(true);
  });

  const renderSheet = (isPremium: boolean) => {
    const onApply = jest.fn();
    const onClose = jest.fn();
    const onRequestPaywall = jest.fn();
    let tree!: ReactTestRenderer;
    act(() => {
      tree = create(
        <ThemePickerSheet
          visible
          appliedThemeId={FREE_THEME.id}
          isPremium={isPremium}
          onApply={onApply}
          onClose={onClose}
          onRequestPaywall={onRequestPaywall}
        />,
      );
    });
    const pickPremiumThenApply = () => {
      const rows = tree.root.findAllByType(ThemeRow);
      act(() => rows.find((row) => row.props.theme.id === PREMIUM_THEME.id)!.props.onPress());
      const apply = tree.root.findAll((node) => node.type === AppPressable && node.props.accessibilityLabel === 'Apply Selected Theme');
      expect(apply).toHaveLength(1);
      act(() => apply[0]!.props.onPress());
    };
    return { tree, onApply, onClose, onRequestPaywall, pickPremiumThenApply };
  };

  it('opens the paywall instead of applying a premium theme without a subscription', () => {
    const { onApply, onClose, onRequestPaywall, pickPremiumThenApply } = renderSheet(false);
    pickPremiumThenApply();
    expect(onRequestPaywall).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalled();
    expect(onApply).not.toHaveBeenCalled();
  });

  it('applies a premium theme for subscribers', () => {
    const { onApply, onRequestPaywall, pickPremiumThenApply } = renderSheet(true);
    pickPremiumThenApply();
    expect(onApply).toHaveBeenCalledWith(PREMIUM_THEME.id);
    expect(onRequestPaywall).not.toHaveBeenCalled();
  });
});
