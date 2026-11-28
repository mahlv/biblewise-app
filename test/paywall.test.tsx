import { Alert, Text } from 'react-native';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';
import PaywallScreen from '../app/paywall';
import { AppPressable } from '../components/ui/AppPressable';
import { changeLanguage } from '../lib/i18n';
import { loadPackages, purchasePackage, restorePurchases, type StorePackage } from '../lib/purchases';

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: { getItem: () => Promise.resolve(null), setItem: () => Promise.resolve() },
}));

const mockBack = jest.fn();
jest.mock('expo-router', () => ({
  router: { back: () => mockBack(), canGoBack: () => true, replace: jest.fn(), push: jest.fn() },
}));

const mockRefreshPlan = jest.fn();
jest.mock('convex/react', () => ({ useAction: () => mockRefreshPlan }));

jest.mock('react-native-safe-area-context', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { View } = require('react-native');
  return { SafeAreaView: View };
});

jest.mock('../hooks/useOnboarding', () => ({ useOnboarding: () => ({ anonymousId: 'device-1' }) }));
const mockToast = jest.fn();
jest.mock('../hooks/useToast', () => ({ useToast: () => mockToast }));

jest.mock('../lib/purchases', () => ({
  ...jest.requireActual('../lib/purchases'),
  loadPackages: jest.fn(),
  purchasePackage: jest.fn(),
  restorePurchases: jest.fn(),
}));

const annual: StorePackage = {
  identifier: '$rc_annual',
  packageType: 'ANNUAL',
  product: { price: 69.99, priceString: '$69.99', currencyCode: 'USD' },
};
const monthly: StorePackage = {
  identifier: '$rc_monthly',
  packageType: 'MONTHLY',
  product: { price: 9.99, priceString: '$9.99', currencyCode: 'USD' },
};

const flush = () => act(async () => undefined);

async function renderPaywall(): Promise<ReactTestRenderer> {
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(<PaywallScreen />);
  });
  await flush();
  return tree;
}

const texts = (tree: ReactTestRenderer) =>
  tree.root.findAllByType(Text).map((node) => [node.props.children].flat(Infinity).filter((part) => typeof part === 'string').join(''));

const pressable = (tree: ReactTestRenderer, label: string): ReactTestInstance => {
  const match = tree.root.findAll((node) => node.type === AppPressable && node.props.accessibilityLabel?.startsWith(label));
  if (!match[0]) throw new Error(`No pressable labelled "${label}"`);
  return match[0];
};

describe('paywall screen', () => {
  const mockedLoad = loadPackages as jest.Mock;
  const mockedPurchase = purchasePackage as jest.Mock;
  const mockedRestore = restorePurchases as jest.Mock;

  beforeEach(async () => {
    jest.clearAllMocks();
    mockedLoad.mockResolvedValue({ annual, monthly });
    mockRefreshPlan.mockResolvedValue('premium');
    jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    await act(() => changeLanguage('en'));
  });
  afterEach(async () => {
    jest.restoreAllMocks();
    await act(() => changeLanguage('pt-BR'));
  });

  it('shows store prices and derives the saving and the per-month price from them', async () => {
    const all = texts(await renderPaywall());
    expect(all).toContain('$69.99');
    expect(all).toContain(' /yr');
    expect(all).toContain('$9.99');
    expect(all).toContain(' /mo');
    expect(all).toContain('Just $5.83/mo');
    expect(all).toContain('MOST POPULAR • SAVE 42%');
    expect(all).toContain('Cancel anytime. Renews at $69.99/yr.');
    expect(all).toContain('Up to 10 recordings per month');
  });

  it('follows the selected plan in the renewal text', async () => {
    const tree = await renderPaywall();
    await act(async () => pressable(tree, 'Premium Monthly').props.onPress());
    expect(texts(tree)).toContain('Cancel anytime. Renews at $9.99/mo.');
  });

  it('buys the selected package, refreshes the plan on the server and leaves', async () => {
    mockedPurchase.mockResolvedValue({ status: 'purchased' });
    const tree = await renderPaywall();
    await act(async () => pressable(tree, 'Subscribe').props.onPress());
    await flush();
    expect(mockedPurchase).toHaveBeenCalledWith(annual);
    expect(mockRefreshPlan).toHaveBeenCalledWith({ anonymousId: 'device-1' });
    expect(mockToast).toHaveBeenCalledWith('Premium activated. Thank you!');
    expect(mockBack).toHaveBeenCalled();
  });

  it('stays silent when the user cancels the store sheet', async () => {
    mockedPurchase.mockResolvedValue({ status: 'cancelled' });
    const tree = await renderPaywall();
    await act(async () => pressable(tree, 'Subscribe').props.onPress());
    await flush();
    expect(Alert.alert).not.toHaveBeenCalled();
    expect(mockRefreshPlan).not.toHaveBeenCalled();
    expect(mockBack).not.toHaveBeenCalled();
  });

  it('shows a friendly alert when the purchase fails', async () => {
    mockedPurchase.mockResolvedValue({ status: 'failed', error: new Error('network') });
    const tree = await renderPaywall();
    await act(async () => pressable(tree, 'Subscribe').props.onPress());
    await flush();
    expect(Alert.alert).toHaveBeenCalledWith('Purchase not completed', expect.stringContaining('You were not charged'));
    expect(mockBack).not.toHaveBeenCalled();
  });

  it('restores purchases, and says so when there is nothing to restore', async () => {
    mockedRestore.mockResolvedValueOnce({ status: 'restored', isPremium: false });
    const tree = await renderPaywall();
    await act(async () => pressable(tree, 'Restore').props.onPress?.());
    expect(Alert.alert).toHaveBeenCalledWith('Restore Purchases', expect.stringContaining("didn't find"));
    expect(mockBack).not.toHaveBeenCalled();
  });

  it('offers a retry when the store cannot be reached', async () => {
    mockedLoad.mockRejectedValueOnce(new Error('offline'));
    const tree = await renderPaywall();
    expect(texts(tree).some((text) => text.startsWith('Plans are not available'))).toBe(true);
    expect(texts(tree)).toContain('Try again');
  });
});
