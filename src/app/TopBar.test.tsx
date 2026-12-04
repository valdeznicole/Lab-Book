import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import TopBar from './TopBar';

vi.mock('../modules/messages/hooks/useMessages', () => ({ useMessages: () => ({ unread: 0 }) }));

beforeEach(() => {
  localStorage.clear();
  document.documentElement.className = '';
  document.documentElement.removeAttribute('style');
  vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: false })));
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); Reflect.deleteProperty(document, 'startViewTransition'); });

function show() {
  render(<MemoryRouter><TopBar role="student" pages={[]} bells={null} /></MemoryRouter>);
}

it('reveals either theme from the control and waits for the ripple before accepting another change', async () => {
  let finish!: () => void;
  const transition = vi.fn((update: () => void) => {
    update();
    return { ready: Promise.resolve(), finished: new Promise<void>((resolve) => { finish = resolve; }) };
  });
  Object.defineProperty(document, 'startViewTransition', { configurable: true, value: transition });
  show();
  const dark = screen.getByRole('radio', { name: 'dark' });
  fireEvent.click(dark, { clientX: 120, clientY: 40, detail: 1 });
  expect(document.documentElement.style.getPropertyValue('--theme-x')).toBe('120px');
  expect(document.documentElement).toHaveClass('dark', 'liquid-switching');
  fireEvent.click(screen.getByRole('radio', { name: 'light' }));
  expect(transition).toHaveBeenCalledTimes(1);
  finish();
  await waitFor(() => expect(document.documentElement).not.toHaveClass('liquid-switching'));
  fireEvent.click(screen.getByRole('radio', { name: 'light' }));
  expect(document.documentElement).not.toHaveClass('dark');
  finish();
});

it('uses the control center for keyboard activation', async () => {
  Object.defineProperty(document, 'startViewTransition', { configurable: true, value: (update: () => void) => { update(); return { ready: Promise.resolve(), finished: Promise.resolve() }; } });
  show();
  const dark = screen.getByRole('radio', { name: 'dark' });
  vi.spyOn(dark, 'getBoundingClientRect').mockReturnValue({ left: 200, top: 20, width: 40, height: 32 } as DOMRect);
  fireEvent.click(dark, { detail: 0 });
  expect(document.documentElement.style.getPropertyValue('--theme-x')).toBe('220px');
  expect(document.documentElement.style.getPropertyValue('--theme-y')).toBe('36px');
  await waitFor(() => expect(document.documentElement).not.toHaveClass('liquid-switching'));
});

it('changes the theme immediately when reduced motion is requested', () => {
  vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: true })));
  const transition = vi.fn();
  Object.defineProperty(document, 'startViewTransition', { configurable: true, value: transition });
  show();
  fireEvent.click(screen.getByRole('radio', { name: 'dark' }));
  expect(document.documentElement).toHaveClass('dark');
  expect(transition).not.toHaveBeenCalled();
});

it('fades colours when view transitions are unavailable', async () => {
  Object.defineProperty(document, 'startViewTransition', { configurable: true, value: undefined });
  show();
  fireEvent.click(screen.getByRole('radio', { name: 'dark' }));
  expect(document.documentElement).toHaveClass('dark', 'theme-fade');
  await waitFor(() => expect(document.documentElement).not.toHaveClass('theme-fade'), { timeout: 1500 });
  expect(localStorage.getItem('comlab-theme')).toBe('dark');
});
