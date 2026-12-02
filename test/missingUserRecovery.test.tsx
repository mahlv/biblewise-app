import { act, create } from 'react-test-renderer';
import { useMissingUserRecovery } from '../hooks/useMissingUserRecovery';

const mockReset = jest.fn(() => Promise.resolve());
let mockState = { completed: true, anonymousId: 'device-1' as string | null };
jest.mock('../hooks/useOnboarding', () => ({ useOnboarding: () => ({ ...mockState, reset: mockReset }) }));

let mockUser: unknown;
const mockUseQuery = jest.fn((_query: unknown, args: unknown) => (args === 'skip' ? undefined : mockUser));
jest.mock('convex/react', () => ({ useQuery: (query: unknown, args: unknown) => mockUseQuery(query, args) }));

function Probe() {
  useMissingUserRecovery();
  return null;
}

const run = () => act(() => void create(<Probe />));

describe('missing user recovery', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockState = { completed: true, anonymousId: 'device-1' };
  });

  it('returns to onboarding when the server has no such user', () => {
    mockUser = null;
    run();
    expect(mockReset).toHaveBeenCalledTimes(1);
  });

  it('does nothing while loading or offline, or when the user exists', () => {
    mockUser = undefined;
    run();
    mockUser = { _id: 'u1' };
    run();
    expect(mockReset).not.toHaveBeenCalled();
  });

  it('does not ask the server before onboarding is done', () => {
    mockState = { completed: false, anonymousId: 'device-1' };
    mockUser = null;
    run();
    expect(mockUseQuery).toHaveBeenCalledWith(expect.anything(), 'skip');
    expect(mockReset).not.toHaveBeenCalled();
  });
});
