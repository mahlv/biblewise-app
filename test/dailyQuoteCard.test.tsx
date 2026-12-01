import { Share, Text } from 'react-native';
import { act, create, type ReactTestInstance } from 'react-test-renderer';
import { DailyQuoteCard } from '../components/home/DailyQuoteCard';
import { QuoteCard } from '../components/QuoteCard';
import { AppPressable } from '../components/ui/AppPressable';
import { BRAND_NAME, WEBSITE_DISPLAY } from '../constants/brand';
import { changeLanguage } from '../lib/i18n';
import { DEFAULT_QUOTE_STYLE } from '../lib/quoteStyle';

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: { getItem: () => Promise.resolve(null), setItem: () => Promise.resolve() },
}));

const mockToast = jest.fn();
jest.mock('../hooks/useToast', () => ({ useToast: () => mockToast }));

const textsOf = (root: ReactTestInstance) =>
  root.findAllByType(Text).map((node) => [node.props.children].flat(Infinity).filter((part) => typeof part === 'string').join(''));

describe('Verse of the Day card', () => {
  beforeEach(() => changeLanguage('en'));
  afterEach(() => changeLanguage('pt-BR'));

  it('opens the art editor on Share instead of sending plain text', () => {
    const onShare = jest.fn();
    const plainShare = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction' });
    let tree!: ReturnType<typeof create>;
    act(() => {
      tree = create(
        <DailyQuoteCard
          quote="The Lord is my shepherd."
          reference="Psalms 23:1"
          favorite={false}
          bookmarked={false}
          onShare={onShare}
          onToggleFavorite={() => undefined}
          onToggleBookmark={() => undefined}
        />,
      );
    });

    expect(textsOf(tree.root)).toEqual(expect.arrayContaining(['Psalms 23:1']));
    const share = tree.root.findAll((node) => node.type === AppPressable && node.props.accessibilityLabel === 'Share');
    expect(share).toHaveLength(1);
    act(() => share[0]!.props.onPress());

    expect(onShare).toHaveBeenCalledTimes(1);
    expect(plainShare).not.toHaveBeenCalled();
    plainShare.mockRestore();
  });
});

describe('shareable quote art', () => {
  it('carries the verse, its reference and the app brand with the website', () => {
    let tree!: ReturnType<typeof create>;
    act(() => {
      tree = create(
        <QuoteCard quote="The Lord is my shepherd." attribution="Psalms 23:1" dateLabel="01 DEC 2026" style={DEFAULT_QUOTE_STYLE} width={350} />,
      );
    });
    const all = textsOf(tree.root);
    expect(all).toContain('“The Lord is my shepherd.”');
    expect(all).toContain('— PSALMS 23:1');
    expect(all).toContain(BRAND_NAME.toUpperCase());
    expect(all).toContain(WEBSITE_DISPLAY);
  });
});
