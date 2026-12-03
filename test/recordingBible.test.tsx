import { Alert, BackHandler, Text, View } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import RecordingScreen from '../app/recording';
import { AppPressable } from '../components/ui/AppPressable';
import { changeLanguage } from '../lib/i18n';

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: { getItem: () => Promise.resolve(null), setItem: () => Promise.resolve() },
}));

const mockRecorder = {
  uri: null,
  prepareToRecordAsync: jest.fn(() => Promise.resolve()),
  record: jest.fn(),
  pause: jest.fn(),
  stop: jest.fn(() => Promise.resolve()),
};
jest.mock('expo-audio', () => ({
  AudioQuality: { MEDIUM: 'medium' },
  IOSOutputFormat: { MPEG4AAC: 'aac' },
  requestRecordingPermissionsAsync: () => Promise.resolve({ granted: true }),
  setAudioModeAsync: () => Promise.resolve(),
  useAudioRecorder: () => mockRecorder,
  useAudioRecorderState: () => ({ durationMillis: 65_000, metering: -30 }),
}));
jest.mock('expo-keep-awake', () => ({ activateKeepAwakeAsync: () => Promise.resolve(), deactivateKeepAwake: () => Promise.resolve() }));
jest.mock('expo-file-system', () => ({ File: class {} }));
jest.mock('expo-router', () => ({ router: { back: jest.fn(), push: jest.fn() } }));
jest.mock('react-native-safe-area-context', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { View: MockView } = require('react-native');
  return { SafeAreaView: MockView };
});
jest.mock('../hooks/useOnboarding', () => ({ useOnboarding: () => ({ anonymousId: 'device-1' }) }));
jest.mock('../hooks/useToast', () => ({ useToast: () => jest.fn() }));
jest.mock('../components/ProcessingSheet', () => ({ ProcessingSheet: () => null }));
jest.mock('../components/RecordingWaveform', () => ({ RecordingWaveform: () => null }));
jest.mock('../components/BibleReader', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { Text: MockText } = require('react-native');
  return { BibleReader: ({ duringRecording }: { duringRecording?: boolean }) => <MockText>{duringRecording ? 'BIBLE-WHILE-RECORDING' : 'BIBLE'}</MockText> };
});

const hasText = (tree: ReactTestRenderer, value: string) => tree.root.findAllByType(Text).some((node) => node.props.children === value);
const press = async (tree: ReactTestRenderer, label: string) => {
  const found = tree.root.findAll((node) => node.type === AppPressable && node.props.accessibilityLabel === label);
  expect(found.length).toBeGreaterThan(0);
  await act(async () => found[found.length - 1]!.props.onPress());
};

// Rendering the whole recorder is slow on a loaded machine.
jest.setTimeout(30_000);

describe('reading the Bible while recording', () => {
  /** The latest Android back handler registered by the screen. */
  let back: (() => void) | undefined;

  beforeEach(async () => {
    jest.clearAllMocks();
    jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_event, handler) => {
      back = () => void handler({} as Parameters<typeof handler>[0]);
      return { remove: () => undefined };
    });
    jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    await changeLanguage('en');
  });
  afterEach(async () => {
    jest.restoreAllMocks();
    await changeLanguage('pt-BR');
  });

  const render = async () => {
    let tree!: ReactTestRenderer;
    await act(async () => {
      tree = create(
        <View>
          <RecordingScreen />
        </View>,
      );
    });
    return tree;
  };

  it('opens the Bible on top without stopping the recording, and comes back', async () => {
    const tree = await render();
    expect(mockRecorder.record).toHaveBeenCalledTimes(1);

    await press(tree, 'Open the Bible');
    expect(hasText(tree, 'BIBLE-WHILE-RECORDING')).toBe(true);
    expect(hasText(tree, '00:01:05')).toBe(true);
    expect(mockRecorder.stop).not.toHaveBeenCalled();
    expect(mockRecorder.pause).not.toHaveBeenCalled();

    await press(tree, 'Back to recording');
    expect(hasText(tree, 'BIBLE-WHILE-RECORDING')).toBe(false);
    expect(mockRecorder.stop).not.toHaveBeenCalled();
  });

  it('uses the Android back button to close the Bible, not to discard the recording', async () => {
    const tree = await render();
    await press(tree, 'Open the Bible');

    await act(async () => back!());
    expect(hasText(tree, 'BIBLE-WHILE-RECORDING')).toBe(false);
    expect(Alert.alert).not.toHaveBeenCalled();

    // On the recorder itself, back still asks before discarding.
    await act(async () => back!());
    expect(Alert.alert).toHaveBeenCalledTimes(1);
  });
});
