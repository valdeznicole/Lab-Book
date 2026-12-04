import { act, fireEvent, render, screen } from '@testing-library/react';
import { toast, ToastHost } from './ui';

beforeEach(() => { vi.useFakeTimers(); vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: false }))); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

it('keeps a dismissed notification visible until its exit finishes', () => {
  render(<ToastHost />);
  act(() => toast('Account restored', 'Access is available again'));
  fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
  expect(screen.getByRole('status')).toHaveAttribute('data-leaving', 'true');
  act(() => vi.advanceTimersByTime(400));
  expect(screen.queryByRole('status')).not.toBeInTheDocument();
});

it('automatically exits and limits the stack to three notifications', () => {
  render(<ToastHost />);
  act(() => { toast('One'); toast('Two'); toast('Three'); toast('Could not save', 'Try again', 'error'); });
  expect(screen.getAllByRole('status')).toHaveLength(3);
  expect(screen.queryByText('One')).not.toBeInTheDocument();
  act(() => vi.advanceTimersByTime(5200));
  expect(screen.getAllByRole('status').every(e => e.dataset.leaving === 'true')).toBe(true);
  act(() => vi.advanceTimersByTime(400));
  expect(screen.queryByRole('status')).not.toBeInTheDocument();
});

it('dismisses immediately with reduced motion', () => {
  vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: true })));
  render(<ToastHost />);
  act(() => toast('Saved'));
  fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
  expect(screen.queryByRole('status')).not.toBeInTheDocument();
});
