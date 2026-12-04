import { fireEvent, render, screen } from '@testing-library/react';
import { AuthProvider, useAuth } from './auth';
import { authRepo } from '../data/repository';
import type { Profile } from '../../../shared/data/types';

vi.mock('../data/repository', () => ({ authRepo: { getSession: vi.fn(), onAuthChange: vi.fn(() => () => {}) } }));
beforeEach(() => vi.mocked(authRepo.getSession).mockReset());
function Probe() {
  const { profile, error, loading, refresh } = useAuth();
  return <><p>{loading ? 'Loading' : profile?.full_name ?? 'Signed out'}</p><p>{error}</p><button onClick={() => void refresh()}>Retry</button></>;
}

it('recovers a failed startup without an unhandled rejection', async () => {
  vi.mocked(authRepo.getSession).mockRejectedValueOnce(new Error('Network unavailable')).mockResolvedValueOnce({ full_name: 'Maria' } as Profile);
  render(<AuthProvider><Probe /></AuthProvider>);
  expect(await screen.findByText(/unable to connect/i)).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
  expect(await screen.findByText('Maria')).toBeInTheDocument();
  expect(screen.queryByText(/unable to connect/i)).not.toBeInTheDocument();
});

it('keeps the current profile during a temporary connection failure', async () => {
  vi.mocked(authRepo.getSession).mockResolvedValueOnce({ full_name: 'Maria' } as Profile).mockRejectedValueOnce(new Error('Offline'));
  render(<AuthProvider><Probe /></AuthProvider>);
  await screen.findByText('Maria');
  fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
  await screen.findByText(/unable to connect/i);
  expect(screen.getByText('Maria')).toBeInTheDocument();
});
