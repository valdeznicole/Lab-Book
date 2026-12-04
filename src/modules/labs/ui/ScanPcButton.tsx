import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Capacitor } from '@capacitor/core';
import { QrCode } from 'lucide-react';
import { Button } from '../../../shared/ui/ui';
import { scanPc } from '../logic/scanPc';

export default function ScanPcButton() {
  const navigate = useNavigate();
  const active = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!Capacitor.isNativePlatform()) return null;
  async function scan() {
    if (active.current) return;
    active.current = true;
    setBusy(true); setError(null);
    try {
      const route = await scanPc();
      if (route) navigate(route);
    } catch (e) { setError((e as Error).message); }
    finally { active.current = false; setBusy(false); }
  }
  return <div className="mt-3">
    <Button type="button" disabled={busy} onClick={() => void scan()}><QrCode size={16} />{busy ? 'Scanning…' : 'Scan PC QR'}</Button>
    {error && <p role="alert" className="mt-2 text-sm text-broken">{error}</p>}
  </div>;
}
