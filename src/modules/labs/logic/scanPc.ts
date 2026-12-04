import { publicOrigin } from '../../../shared/publicOrigin';

export function checkInRoute(text: string): string | null {
  try {
    const url = new URL(text);
    return url.origin === publicOrigin() && url.protocol === 'https:' && !url.username && !url.password && !url.search && !url.hash && /^\/checkin\/[a-zA-Z0-9_-]+$/.test(url.pathname)
      ? url.pathname : null;
  } catch { return null; }
}

export async function scanPc(): Promise<string | null> {
  const { CapacitorBarcodeScanner, CapacitorBarcodeScannerTypeHint, CapacitorBarcodeScannerAndroidScanningLibrary } = await import('@capacitor/barcode-scanner');
  let text: string;
  try {
    const result = await CapacitorBarcodeScanner.scanBarcode({
      hint: CapacitorBarcodeScannerTypeHint.QR_CODE,
      scanInstructions: 'Scan the QR sticker on your ComLab PC',
      cancelButtonAccessibilityLabel: 'Cancel scanning',
      torchButtonOnAccessibilityLabel: 'Turn flashlight off',
      torchButtonOffAccessibilityLabel: 'Turn flashlight on',
      android: { scanningLibrary: CapacitorBarcodeScannerAndroidScanningLibrary.ZXING },
    });
    text = result.ScanResult;
  } catch (error) {
    const code = (error as { code?: string } | null)?.code;
    if (code === 'OS-PLUG-BARC-0006') return null;
    if (code === 'OS-PLUG-BARC-0007') throw new Error('Allow camera permission in Android app settings, then try again.');
    throw new Error('Could not open the scanner. Please try again.');
  }
  if (!text) return null;
  const route = checkInRoute(text);
  if (!route) throw new Error('Scan a ComLab PC sticker. This QR code is not a valid PC check-in link.');
  return route;
}
