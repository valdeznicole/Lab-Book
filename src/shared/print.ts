import { Capacitor, registerPlugin } from '@capacitor/core';

const NativePrint = registerPlugin<{ print(): Promise<void> }>('ComLabPrint');
export async function printPage() {
  if (Capacitor.isNativePlatform()) await NativePrint.print();
  else window.print();
}
