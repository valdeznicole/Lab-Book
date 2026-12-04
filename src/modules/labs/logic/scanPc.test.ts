import { CapacitorBarcodeScanner } from '@capacitor/barcode-scanner';
import { checkInRoute, scanPc } from './scanPc';

vi.mock('../../../shared/publicOrigin', () => ({ publicOrigin: () => 'https://smcbi-computer-laboratory-managemen.vercel.app' }));
vi.mock('@capacitor/barcode-scanner', async importOriginal => {
  const original = await importOriginal<typeof import('@capacitor/barcode-scanner')>();
  return { ...original, CapacitorBarcodeScanner: { scanBarcode: vi.fn() } };
});
const origin = 'https://smcbi-computer-laboratory-managemen.vercel.app';

it('accepts an existing ComLab PC sticker and returns an internal check-in route', () => {
  expect(checkInRoute(`${origin}/checkin/lab1-pc01`)).toBe('/checkin/lab1-pc01');
});
it.each([
  'javascript:alert(1)', 'https://evil.test/checkin/lab1-pc01', `${origin}.evil.test/checkin/a`,
  `${origin}/messages`, `${origin}/checkin/`, `${origin}/checkin/a/b`, `${origin}/checkin/%2Fetc`,
  `${origin}/checkin/a?redirect=https://evil.test`, `${origin}/checkin/a#anything`,
  `${origin.replace('https:', 'http:')}/checkin/a`, `${origin.replace('https://', 'https://user:pass@')}/checkin/a`,
])('rejects untrusted or malformed QR content: %s', text => {
  expect(checkInRoute(text)).toBeNull();
});
it('scans and returns a validated check-in route', async () => {
  vi.mocked(CapacitorBarcodeScanner.scanBarcode).mockResolvedValue({ ScanResult: `${origin}/checkin/netlab-pc02`, format: 0 });
  expect(await scanPc()).toBe('/checkin/netlab-pc02');
});
it('rejects a QR code for another website', async () => {
  vi.mocked(CapacitorBarcodeScanner.scanBarcode).mockResolvedValue({ ScanResult: 'https://evil.test', format: 0 });
  await expect(scanPc()).rejects.toThrow('ComLab PC sticker');
});
it('treats scanner cancellation as a normal exit', async () => {
  vi.mocked(CapacitorBarcodeScanner.scanBarcode).mockRejectedValue({ code: 'OS-PLUG-BARC-0006' });
  expect(await scanPc()).toBeNull();
});
it('explains denied camera permission', async () => {
  vi.mocked(CapacitorBarcodeScanner.scanBarcode).mockRejectedValue({ code: 'OS-PLUG-BARC-0007' });
  await expect(scanPc()).rejects.toThrow('camera permission');
});
it('reports scanner failures without navigating', async () => {
  vi.mocked(CapacitorBarcodeScanner.scanBarcode).mockRejectedValue(new Error('Hardware failed'));
  await expect(scanPc()).rejects.toThrow('Could not open the scanner');
});
