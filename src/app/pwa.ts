export const IOS_INSTALL_TIP = 'Tap Share → Add to Home Screen to install Fourbeat';
export const SHARE_TITLE = 'Fourbeat';
export const SHARE_TEXT = 'Play Fourbeat — 4-lane rhythm game!';
export const LINK_COPIED = 'Link copied!';

export interface InstallPromptLike {
  preventDefault: () => void;
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: string }>;
}

export interface StandaloneView {
  matchMedia?: (query: string) => { matches: boolean };
  navigator?: object;
}

export interface AppleNavigator {
  userAgent?: string;
  platform?: string;
  maxTouchPoints?: number;
  standalone?: boolean;
}

export type InstallOffer = 'hidden' | 'prompt' | 'ios-tip';
export type ShareResult = 'shared' | 'copied' | 'cancelled' | 'failed';

export function isStandaloneMode(view: StandaloneView): boolean {
  const display = view.matchMedia?.('(display-mode: standalone)').matches === true;
  const apple = (view.navigator as { standalone?: boolean } | undefined)?.standalone === true;
  return display || apple;
}

export function isAppleTouchDevice(nav: AppleNavigator): boolean {
  const ua = nav.userAgent ?? '';
  if (/iPhone|iPad|iPod/i.test(ua)) return true;
  return nav.platform === 'MacIntel' && (nav.maxTouchPoints ?? 0) > 1;
}

export function installOffer(state: {
  standalone: boolean;
  installed: boolean;
  hasPrompt: boolean;
  appleTouch: boolean;
}): InstallOffer {
  if (state.standalone || state.installed) return 'hidden';
  if (state.hasPrompt) return 'prompt';
  if (state.appleTouch) return 'ios-tip';
  return 'hidden';
}

export function cleanAppUrl(location: { origin: string; pathname: string }): string {
  return `${location.origin}${location.pathname}`;
}

export function isAbortError(error: unknown): boolean {
  return Boolean(error && typeof error === 'object' && 'name' in error && (error as { name?: string }).name === 'AbortError');
}

export async function promptInstall(event: InstallPromptLike): Promise<'accepted' | 'dismissed'> {
  await event.prompt();
  const choice = await event.userChoice;
  return choice.outcome === 'accepted' ? 'accepted' : 'dismissed';
}

export function createInstallSession() {
  let promptEvent: InstallPromptLike | null = null;
  let installed = false;

  const offerFor = (env: { standalone: boolean; appleTouch: boolean }) =>
    installOffer({
      standalone: env.standalone,
      installed,
      hasPrompt: promptEvent !== null,
      appleTouch: env.appleTouch,
    });

  return {
    capture(event: InstallPromptLike) {
      event.preventDefault();
      promptEvent = event;
    },
    markInstalled() {
      installed = true;
      promptEvent = null;
    },
    offer: offerFor,
    async activate(env: { standalone: boolean; appleTouch: boolean }) {
      const offer = offerFor(env);
      if (offer === 'prompt' && promptEvent) {
        const event = promptEvent;
        promptEvent = null;
        const outcome = await promptInstall(event);
        if (outcome === 'accepted') installed = true;
        return outcome;
      }
      if (offer === 'ios-tip') return 'ios-tip' as const;
      return 'hidden' as const;
    },
  };
}

export function legacyCopy(text: string, doc: Document): boolean {
  const area = doc.createElement('textarea');
  area.value = text;
  area.setAttribute('readonly', '');
  area.style.position = 'fixed';
  area.style.left = '-9999px';
  doc.body.appendChild(area);
  area.select();
  let copied = false;
  try {
    copied = doc.execCommand('copy');
  } catch {
    copied = false;
  }
  area.remove();
  return copied;
}

export async function shareFourbeat(
  url: string,
  api: {
    share?: (data: { title: string; text: string; url: string }) => Promise<void>;
    writeText?: (value: string) => Promise<void>;
    legacyCopy?: (value: string) => boolean;
  },
): Promise<ShareResult> {
  if (api.share) {
    try {
      await api.share({ title: SHARE_TITLE, text: SHARE_TEXT, url });
      return 'shared';
    } catch (error) {
      if (isAbortError(error)) return 'cancelled';
    }
  }
  if (api.writeText) {
    try {
      await api.writeText(url);
      return 'copied';
    } catch {
      // Fall through to the legacy copy path.
    }
  }
  if (api.legacyCopy?.(url)) return 'copied';
  return 'failed';
}

export function mountFriendActions(options: {
  installBtn: HTMLButtonElement;
  shareBtn: HTMLButtonElement;
  tip: HTMLElement;
  tipClose: HTMLButtonElement;
  toast: (message: string) => void;
}): void {
  const session = createInstallSession();
  const env = () => ({
    standalone: isStandaloneMode(window),
    appleTouch: isAppleTouchDevice(navigator),
  });

  const syncInstall = () => {
    const offer = session.offer(env());
    options.installBtn.hidden = offer === 'hidden';
    if (offer !== 'ios-tip') options.tip.hidden = true;
  };

  const hideTip = () => {
    options.tip.hidden = true;
  };

  window.addEventListener('beforeinstallprompt', (event) => {
    session.capture(event as unknown as InstallPromptLike);
    syncInstall();
  });
  window.addEventListener('appinstalled', () => {
    session.markInstalled();
    hideTip();
    syncInstall();
  });

  options.installBtn.addEventListener('click', () => {
    void session.activate(env()).then((result) => {
      if (result === 'ios-tip') {
        options.tip.hidden = !options.tip.hidden;
        return;
      }
      hideTip();
      syncInstall();
    });
  });
  options.tipClose.addEventListener('click', hideTip);

  options.shareBtn.addEventListener('click', () => {
    const url = cleanAppUrl(window.location);
    const share = typeof navigator.share === 'function' ? navigator.share.bind(navigator) : undefined;
    const writeText =
      navigator.clipboard && typeof navigator.clipboard.writeText === 'function'
        ? navigator.clipboard.writeText.bind(navigator.clipboard)
        : undefined;
    void shareFourbeat(url, {
      share,
      writeText,
      legacyCopy: (value) => legacyCopy(value, document),
    }).then((result) => {
      if (result === 'copied') options.toast(LINK_COPIED);
    });
  });

  syncInstall();
}
