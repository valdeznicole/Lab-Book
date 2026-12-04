import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { Capacitor } from '@capacitor/core';
import ScanPcButton from './ScanPcButton';
import { scanPc } from '../logic/scanPc';

vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: vi.fn(() => true) } }));
vi.mock('../logic/scanPc', () => ({ scanPc: vi.fn() }));
function Location() { return <p>{useLocation().pathname}</p>; }
function show() { render(<MemoryRouter><ScanPcButton /><Location /></MemoryRouter>); }
beforeEach(() => vi.mocked(Capacitor.isNativePlatform).mockReturnValue(true));

it('opens check-in after scanning and prevents duplicate launches while scanning', async () => {
  let resolve!: (value: string) => void;
  vi.mocked(scanPc).mockReturnValue(new Promise(r => { resolve = r; }));
  show();
  fireEvent.click(screen.getByRole('button', { name: 'Scan PC QR' }));
  expect(screen.getByRole('button', { name: 'Scanning…' })).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: 'Scanning…' }));
  expect(scanPc).toHaveBeenCalledOnce();
  await act(async () => resolve('/checkin/lab1-pc01'));
  expect(screen.getByText('/checkin/lab1-pc01')).toBeInTheDocument();
});
it('shows a scanner error and lets the student try again', async () => {
  vi.mocked(scanPc).mockRejectedValue(new Error('Allow camera permission'));
  show();
  fireEvent.click(screen.getByRole('button', { name: 'Scan PC QR' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Allow camera permission');
  expect(screen.getByRole('button', { name: 'Scan PC QR' })).toBeEnabled();
  expect(screen.getByText('/')).toBeInTheDocument();
});
it('leaves the website without a native scan button', () => {
  vi.mocked(Capacitor.isNativePlatform).mockReturnValue(false);
  show();
  expect(screen.queryByRole('button')).not.toBeInTheDocument();
});
