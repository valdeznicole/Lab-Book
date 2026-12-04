import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';

export function initializeNative() {
  if (!Capacitor.isNativePlatform()) return;
  void App.addListener('backButton', ({ canGoBack }) => {
    const dialogs = document.querySelectorAll<HTMLDialogElement>('dialog[open]');
    const dialog = document.activeElement?.closest<HTMLDialogElement>('dialog[open]') ?? dialogs[dialogs.length - 1];
    if (dialog) dialog.close();
    else if (!window.dispatchEvent(new Event('comlab:back', { cancelable: true }))) return;
    else if (canGoBack) window.history.back();
    else void App.minimizeApp();
  });
  void App.addListener('appStateChange', ({ isActive }) => {
    if (isActive) window.dispatchEvent(new Event('comlab:resume'));
  });
}
