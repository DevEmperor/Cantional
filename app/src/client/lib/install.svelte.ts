// "Install as an app": Chrome and Edge announce that Cantional can be installed (beforeinstallprompt) and
// open their own install dialog when asked; Safari on iPhone and iPad never asks, so there a short
// instruction (Share → Add to Home Screen) stands in. Installed, Cantional opens in full screen and the
// browser keeps its songs for good.
import { storageGet, storageSet } from './util.ts';

interface InstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const KEY = 'cantional.installHint';

const standalone =
  typeof matchMedia !== 'undefined' &&
  (matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true);

// iPadOS reports itself as a Mac; touch points tell them apart.
const ios = typeof navigator !== 'undefined' && (/iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));

export const install = $state({
  prompt: null as InstallPromptEvent | null,
  installed: standalone,
  ios: ios && !standalone,
  dismissed: storageGet<boolean>(KEY, false),
});

if (typeof window !== 'undefined') {
  addEventListener('beforeinstallprompt', (e) => {
    // Our own notice instead of the browser's small banner. (iPhone and iPad never send it.)
    e.preventDefault();
    if (!install.ios) install.prompt = e as InstallPromptEvent;
  });
  addEventListener('appinstalled', () => {
    install.prompt = null;
    install.installed = true;
  });
}

/** Something to offer: a browser install dialog, or the instruction for iPhone and iPad. */
export function canInstall(): boolean {
  return !install.installed && (!!install.prompt || install.ios);
}

export async function promptInstall() {
  const p = install.prompt;
  if (!p) return;
  await p.prompt();
  const { outcome } = await p.userChoice;
  install.prompt = null;
  if (outcome === 'accepted') install.installed = true;
}

/** "Not now" on the start page; Settings still offers it. */
export function dismissInstall() {
  install.dismissed = true;
  storageSet(KEY, true);
}
