import { Capacitor } from '@capacitor/core';

// Native assets run on localhost; shared QR and email links must open the public site.
export const publicOrigin = () => Capacitor.isNativePlatform()
  ? 'https://smcbi-computer-laboratory-managemen.vercel.app'
  : window.location.origin;
