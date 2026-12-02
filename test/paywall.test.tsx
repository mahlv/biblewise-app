import { Alert, Linking, Text } from 'react-native';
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
  return { SafeAreaView: View, useSafeAreaInsets: () => ({ top: 24, bottom: 0, left: 0, right: 0 }) };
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
    expect(all).toContain('1 year');
    expect(all).toContain('1 month');
    expect(all).toContain('SAVE 42%');
    expect(all).toContain('MOST POPULAR');
    // Monthly comes pre-selected.
    expect(all).toContain('Cancel anytime. Renews at $9.99/mo.');
    expect(all).toContain('With Premium you get');
    expect(all).toContain('Up to 10 recordings per month');
  });

  it('follows the selected plan in the renewal text', async () => {
    const tree = await renderPaywall();
    await act(async () => pressable(tree, '1 year').props.onPress());
    expect(texts(tree)).toContain('Cancel anytime. Renews at $69.99/yr.');
  });

  describe('free trial on the monthly plan', () => {
    const monthlyTrial: StorePackage = {
      ...monthly,
      product: { ...monthly.product, introPrice: { price: 0, periodUnit: 'WEEK', periodNumberOfUnits: 1 } },
    };

    it('shows $0, the trial length and what it costs afterwards, all read from the store', async () => {
      mockedLoad.mockResolvedValue({ annual, monthly: monthlyTrial });
      const tree = await renderPaywall();
      const all = texts(tree);
      expect(all).toContain('Free');
      expect(all).toContain('$0');
      expect(all).toContain('Free 7 days');
      expect(all).toContain('then $9.99/mo');
      // The paid price is not shown as the card price, and the annual card is untouched.
      expect(all).not.toContain('$9.99');
      expect(all).toContain('$69.99');

      expect(all).toContain('7 days free, then $9.99/month. Cancel anytime.');
      expect(pressable(tree, 'Try for Free')).toBeTruthy();
    });

    it('keeps the normal price when the store reports no free trial', async () => {
      const tree = await renderPaywall();
      const all = texts(tree);
      expect(all).toContain('$9.99');
      expect(all).toContain('Billed monthly');
      expect(all).not.toContain('Free');
      expect(all).not.toContain('Free 7 days');
    });
  });

  it('buys the selected package, refreshes the plan on the server and leaves', async () => {
    mockedPurchase.mockResolvedValue({ status: 'purchased' });
    const tree = await renderPaywall();
    await act(async () => pressable(tree, 'Subscribe').props.onPress());
    await flush();
    expect(mockedPurchase).toHaveBeenCalledWith(monthly);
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

  it('links to the store page where the subscription is managed', async () => {
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
    const tree = await renderPaywall();
    await act(async () => pressable(tree, 'Manage subscription').props.onPress());
    expect(openURL).toHaveBeenCalledWith(expect.stringMatching(/subscriptions/));
  });

  it('offers a retry when the store cannot be reached', async () => {
    mockedLoad.mockRejectedValueOnce(new Error('offline'));
    const tree = await renderPaywall();
    expect(texts(tree).some((text) => text.startsWith('Plans are not available'))).toBe(true);
    expect(texts(tree)).toContain('Try again');
  });
});
