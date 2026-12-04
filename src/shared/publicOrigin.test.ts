import { Capacitor } from '@capacitor/core';
import { publicOrigin } from './publicOrigin';

vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: vi.fn() } }));

it('uses public links in the Android app instead of its local WebView address', () => {
  vi.mocked(Capacitor.isNativePlatform).mockReturnValue(true);
  expect(publicOrigin()).toBe('https://smcbi-computer-laboratory-managemen.vercel.app');
});

it('keeps the current website origin in a browser', () => {
  vi.mocked(Capacitor.isNativePlatform).mockReturnValue(false);
  expect(publicOrigin()).toBe(window.location.origin);
});
