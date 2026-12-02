import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { QuoteShareSheet } from '../components/QuoteShareSheet';
import { AppPressable } from '../components/ui/AppPressable';
import { changeLanguage } from '../lib/i18n';
import { DEFAULT_QUOTE_STYLE } from '../lib/quoteStyle';

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: { getItem: () => Promise.resolve(null), setItem: () => Promise.resolve() },
}));

const mockToast = jest.fn();
jest.mock('../hooks/useToast', () => ({
  useToast: () => mockToast,
  ToastProvider: ({ children }: { children: unknown }) => children,
}));

const mockSave = jest.fn(() => Promise.resolve());
const mockPermission = jest.fn((_writeOnly: boolean) => Promise.resolve({ granted: true }));
jest.mock('expo-media-library/legacy', () => ({
  requestPermissionsAsync: (writeOnly: boolean) => mockPermission(writeOnly),
  saveToLibraryAsync: () => mockSave(),
}));
jest.mock('react-native-view-shot', () => ({ captureRef: () => Promise.resolve('/tmp/art.png') }));

describe('saving the verse art to the gallery', () => {
  beforeEach(() => changeLanguage('en'));
  afterEach(() => changeLanguage('pt-BR'));

  it('asks for write-only access and saves through the legacy media library API', async () => {
    let tree!: ReactTestRenderer;
    await act(async () => {
      tree = create(
        <QuoteShareSheet visible onClose={() => undefined} quote="The Lord is my shepherd." dateLabel="02 DEC 2026" style={DEFAULT_QUOTE_STYLE} onChangeStyle={() => undefined} />,
      );
    });
    const download = tree.root.findAll((node) => node.type === AppPressable && node.props.accessibilityLabel === 'Download image');
    expect(download).toHaveLength(1);
    await act(async () => download[0]!.props.onPress());

    expect(mockPermission).toHaveBeenCalledWith(true);
    expect(mockSave).toHaveBeenCalledTimes(1);
    expect(mockToast).toHaveBeenCalledWith('Image saved to gallery');
    // Rendering the whole sheet is slow on a loaded machine; the default 5 s was not always enough.
  }, 30_000);
});
