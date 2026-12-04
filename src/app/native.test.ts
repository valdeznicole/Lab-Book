import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';
import { initializeNative } from './native';

vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: vi.fn() } }));
vi.mock('@capacitor/app', () => ({ App: { addListener: vi.fn(), minimizeApp: vi.fn() } }));
afterEach(() => vi.restoreAllMocks());

it('leaves browsers alone', () => {
  vi.mocked(Capacitor.isNativePlatform).mockReturnValue(false);
  initializeNative();
  expect(App.addListener).not.toHaveBeenCalled();
});

it('closes dialogs before navigating back, and minimizes at the first page', () => {
  vi.mocked(Capacitor.isNativePlatform).mockReturnValue(true);
  initializeNative();
  const back = vi.mocked(App.addListener).mock.calls.filter(call => call[0] === 'backButton').at(-1)![1] as (event: { canGoBack: boolean }) => void;
  const dialog = document.createElement('dialog');
  dialog.setAttribute('open', '');
  dialog.close = vi.fn();
  document.body.appendChild(dialog);
  const historyBack = vi.spyOn(window.history, 'back').mockImplementation(() => {});
  back({ canGoBack: true });
  expect(dialog.close).toHaveBeenCalledOnce();
  expect(historyBack).not.toHaveBeenCalled();
  dialog.remove();
  back({ canGoBack: true });
  expect(historyBack).toHaveBeenCalledOnce();
  back({ canGoBack: false });
  expect(App.minimizeApp).toHaveBeenCalledOnce();
});

it('lets floating overlays handle Back before navigating', () => {
  vi.mocked(Capacitor.isNativePlatform).mockReturnValue(true);
  initializeNative();
  const back = vi.mocked(App.addListener).mock.calls.filter(call => call[0] === 'backButton').at(-1)![1] as (event: { canGoBack: boolean }) => void;
  const close = vi.fn((event: Event) => event.preventDefault());
  window.addEventListener('comlab:back', close);
  const historyBack = vi.spyOn(window.history, 'back').mockImplementation(() => {});
  back({ canGoBack: true });
  expect(close).toHaveBeenCalledOnce();
  expect(historyBack).not.toHaveBeenCalled();
  window.removeEventListener('comlab:back', close);
});

it('closes the focused review dialog before an underlying portaled drawer', () => {
  vi.mocked(Capacitor.isNativePlatform).mockReturnValue(true);
  initializeNative();
  const back = vi.mocked(App.addListener).mock.calls.filter(call => call[0] === 'backButton').at(-1)![1] as (event: { canGoBack: boolean }) => void;
  const review = document.createElement('dialog');
  const drawer = document.createElement('dialog');
  for (const dialog of [review, drawer]) { dialog.setAttribute('open', ''); dialog.tabIndex = -1; dialog.close = vi.fn(); document.body.appendChild(dialog); }
  review.focus();
  back({ canGoBack: true });
  review.remove(); drawer.remove();
  expect(review.close).toHaveBeenCalledOnce();
  expect(drawer.close).not.toHaveBeenCalled();
});
