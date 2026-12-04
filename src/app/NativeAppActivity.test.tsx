import { render, waitFor } from '@testing-library/react';
import NativeAppActivity from './NativeAppActivity';

const mocks = vi.hoisted(() => ({
  platform: vi.fn(),
  getInfo: vi.fn(async () => ({ installationId: 'installation-1', model: 'Pixel 8', androidVersion: '15' })),
  record: vi.fn(async () => {}),
}));

vi.mock('@capacitor/core', () => ({
  Capacitor: { getPlatform: mocks.platform, isPluginAvailable: () => true },
  registerPlugin: () => ({ getInfo: mocks.getInfo }),
}));
vi.mock('@capacitor/app', () => ({ App: { getInfo: async () => ({ version: '1.5' }) } }));
vi.mock('../modules/auth/hooks/auth', () => ({ useAuth: () => ({ profile: { id: 'student-1', approved: true } }) }));
vi.mock('../shared/data/api', () => ({ api: { demo: false, recordAppActivity: mocks.record } }));

beforeEach(() => vi.clearAllMocks());

it('reports Android activity on launch and resume', async () => {
  mocks.platform.mockReturnValue('android');
  render(<NativeAppActivity />);
  await waitFor(() => expect(mocks.record).toHaveBeenCalledWith('student-1', {
    installationId: 'installation-1', model: 'Pixel 8', androidVersion: '15', appVersion: '1.5',
  }));
  window.dispatchEvent(new Event('comlab:resume'));
  await waitFor(() => expect(mocks.record).toHaveBeenCalledTimes(2));
});

it('does not report a web session as an Android installation', () => {
  mocks.platform.mockReturnValue('web');
  render(<NativeAppActivity />);
  expect(mocks.getInfo).not.toHaveBeenCalled();
  expect(mocks.record).not.toHaveBeenCalled();
});
