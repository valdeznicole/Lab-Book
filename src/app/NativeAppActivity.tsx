import { useEffect } from 'react';
import { App } from '@capacitor/app';
import { Capacitor, registerPlugin } from '@capacitor/core';
import { useAuth } from '../modules/auth/hooks/auth';
import { api, type AppDevice } from '../shared/data/api';

const Device = registerPlugin<{ getInfo(): Promise<Omit<AppDevice, 'appVersion'>> }>('ComLabDevice');

export default function NativeAppActivity() {
  const { profile } = useAuth();
  const profileId = profile?.approved ? profile.id : undefined;
  useEffect(() => {
    if (!profileId || api.demo || Capacitor.getPlatform() !== 'android' || !Capacitor.isPluginAvailable('ComLabDevice')) return;
    let active = true;
    const record = async () => {
      try {
        const [device, app] = await Promise.all([Device.getInfo(), App.getInfo()]);
        if (active) await api.recordAppActivity(profileId, { ...device, appVersion: app.version });
      } catch {
        // Activity reporting cannot block sign-in. The next resume can retry.
      }
    };
    void record();
    window.addEventListener('comlab:resume', record);
    return () => {
      active = false;
      window.removeEventListener('comlab:resume', record);
    };
  }, [profileId]);
  return null;
}
