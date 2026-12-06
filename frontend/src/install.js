// "Install the app" support: keeps the browser's install prompt so a button can trigger it.
import { useEffect, useState } from 'react';
import { isIOS, isStandalone } from './push';

let deferred = null;
const listeners = new Set();
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e; listeners.forEach((f) => f()); });
  window.addEventListener('appinstalled', () => { deferred = null; listeners.forEach((f) => f()); });
}

export function useInstall() {
  const [, tick] = useState(0);
  useEffect(() => { const f = () => tick((n) => n + 1); listeners.add(f); return () => listeners.delete(f); }, []);
  return {
    installed: isStandalone(),
    canPrompt: !!deferred,
    ios: isIOS(),
    async install() {
      if (!deferred) return 'unavailable';
      const event = deferred;
      deferred = null; // one prompt per event
      event.prompt();
      const choice = await event.userChoice.catch(() => ({ outcome: 'dismissed' }));
      listeners.forEach((f) => f());
      return choice && choice.outcome;
    },
  };
}
