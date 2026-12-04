import { act, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { MemoryRouter } from 'react-router-dom';
import NotificationDrawer from './NotificationDrawer';

function Harness() {
  const [open, setOpen] = useState(false);
  return <><button onClick={() => setOpen(true)}>Open bell</button><NotificationDrawer id="test-notifications" open={open} onClose={() => setOpen(false)}><p>Booking approved</p></NotificationDrawer></>;
}
beforeAll(() => {
  HTMLDialogElement.prototype.showModal ??= function () { this.setAttribute('open', ''); };
  HTMLDialogElement.prototype.close ??= function () { this.removeAttribute('open'); };
});
beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('requestAnimationFrame', (fn: FrameRequestCallback) => setTimeout(() => fn(performance.now()), 16));
  vi.stubGlobal('cancelAnimationFrame', clearTimeout);
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  vi.spyOn(HTMLDialogElement.prototype, 'showModal').mockImplementation(function (this: HTMLDialogElement) { this.setAttribute('open', ''); this.querySelector<HTMLButtonElement>('button')?.focus(); });
  vi.spyOn(HTMLDialogElement.prototype, 'close').mockImplementation(function (this: HTMLDialogElement) { this.removeAttribute('open'); this.dispatchEvent(new Event('close')); });
});
afterEach(() => { vi.clearAllTimers(); vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });
function show() { render(<MemoryRouter><Harness /></MemoryRouter>); const bell = screen.getByRole('button', { name: 'Open bell' }); bell.focus(); fireEvent.click(bell); return screen.getByRole('dialog', { name: 'Notifications' }); }

it('portals the drawer to the body, focuses close, and keeps it visible through its slow exit', () => {
  const drawer = show();
  expect(drawer.parentElement).toBe(document.body);
  expect(screen.getByRole('button', { name: 'Close notifications' })).toHaveFocus();
  act(() => vi.advanceTimersByTime(40));
  expect(drawer).toHaveAttribute('data-state', 'open');
  fireEvent.click(screen.getByRole('button', { name: 'Close notifications' }));
  expect(drawer).toHaveAttribute('open');
  expect(drawer).toHaveAttribute('data-state', 'closed');
  expect(screen.getByText('Booking approved')).toBeInTheDocument();
  act(() => vi.advanceTimersByTime(700));
  expect(drawer).toHaveAttribute('open');
  act(() => vi.advanceTimersByTime(200));
  expect(drawer).not.toHaveAttribute('open');
  expect(screen.getByRole('button', { name: 'Open bell' })).toHaveFocus();
});

it('animates Escape dismissal and closes immediately for reduced motion', () => {
  const drawer = show();
  fireEvent(drawer, new Event('cancel', { cancelable: true }));
  expect(drawer).toHaveAttribute('data-state', 'closed');
  act(() => vi.advanceTimersByTime(900));
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  fireEvent.click(screen.getByRole('button', { name: 'Open bell' }));
  fireEvent.click(screen.getByRole('button', { name: 'Close notifications' }));
  expect(drawer).not.toHaveAttribute('open');
});

it('does not let an old exit timeout close a reopened drawer', () => {
  const drawer = show();
  act(() => vi.advanceTimersByTime(40));
  fireEvent.click(screen.getByRole('button', { name: 'Close notifications' }));
  act(() => vi.advanceTimersByTime(400));
  fireEvent.click(screen.getByRole('button', { name: 'Open bell' }));
  act(() => vi.advanceTimersByTime(900));
  expect(drawer).toHaveAttribute('open');
  expect(drawer).toHaveAttribute('data-state', 'open');
});

it('dismisses through the backdrop without dismissing clicks inside', () => {
  const drawer = show();
  vi.spyOn(drawer, 'getBoundingClientRect').mockReturnValue({ left: 500, right: 1000, top: 0, bottom: 800 } as DOMRect);
  fireEvent.click(drawer, { clientX: 750, clientY: 200 });
  act(() => vi.advanceTimersByTime(40));
  expect(drawer).toHaveAttribute('data-state', 'open');
  fireEvent.click(drawer, { clientX: 100, clientY: 200 });
  expect(drawer).toHaveAttribute('data-state', 'closed');
});
