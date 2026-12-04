import { fireEvent, render, screen } from '@testing-library/react';
import NativeConnection from './NativeConnection';
import { Capacitor } from '@capacitor/core';

vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: vi.fn(() => true) } }));
vi.mock('../modules/auth/hooks/auth', () => ({ useAuth: () => ({ error: 'Unable to connect.' }) }));

it('offers native connection recovery and retries mounted data', () => {
  const resume = vi.fn();
  window.addEventListener('comlab:resume', resume);
  const view = render(<NativeConnection />);
  fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
  expect(resume).toHaveBeenCalledOnce();
  fireEvent(window, new Event('online'));
  expect(resume).toHaveBeenCalledTimes(2);
  view.unmount();
  fireEvent(window, new Event('online'));
  expect(resume).toHaveBeenCalledTimes(2);
  window.removeEventListener('comlab:resume', resume);
});

it('does not show the native banner on the website', () => {
  vi.mocked(Capacitor.isNativePlatform).mockReturnValue(false);
  render(<NativeConnection />);
  expect(screen.queryByRole('status')).not.toBeInTheDocument();
});
