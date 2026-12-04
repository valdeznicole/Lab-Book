import { useEffect, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { useAuth } from '../modules/auth/hooks/auth';

export default function NativeConnection() {
  const { error } = useAuth();
  const [online, setOnline] = useState(navigator.onLine);
  const native = Capacitor.isNativePlatform();
  const retry = () => window.dispatchEvent(new Event('comlab:resume'));
  useEffect(() => {
    if (!native) return;
    const connected = () => { setOnline(true); retry(); };
    const disconnected = () => setOnline(false);
    window.addEventListener('online', connected);
    window.addEventListener('offline', disconnected);
    return () => {
      window.removeEventListener('online', connected);
      window.removeEventListener('offline', disconnected);
    };
  }, [native]);
  if (!native || (online && !error)) return null;
  return <div role="status" className="fixed inset-x-3 top-3 z-[70] mx-auto flex max-w-xl items-center justify-between gap-3 rounded-xl bg-slate-900 p-3 text-sm text-white shadow-lg">
    <span>{online ? error : 'You’re offline. Connect to the internet to update lab data.'}</span>
    <button type="button" onClick={retry} className="shrink-0 rounded-lg border border-white/40 px-3 py-2 font-semibold">Retry</button>
  </div>;
}
