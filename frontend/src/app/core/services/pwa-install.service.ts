import { computed, Injectable, signal } from '@angular/core';

interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
  prompt(): Promise<void>;
}

const IOS_TIP_KEY = 'freshcost_ios_install_tip_dismissed';

@Injectable({ providedIn: 'root' })
export class PwaInstallService {
  private deferredPrompt: BeforeInstallPromptEvent | null = null;

  readonly canInstallPrompt = signal(false);
  readonly isStandalone = signal(this.detectStandalone());
  readonly isIos = signal(this.detectIos());
  readonly iosTipDismissed = signal(this.readIosDismissed());

  readonly showIosHint = computed(
    () => this.isIos() && !this.isStandalone() && !this.canInstallPrompt() && !this.iosTipDismissed(),
  );

  constructor() {
    if (typeof window === 'undefined') return;

    window.addEventListener('beforeinstallprompt', (event) => {
      event.preventDefault();
      this.deferredPrompt = event as BeforeInstallPromptEvent;
      this.canInstallPrompt.set(true);
    });

    window.addEventListener('appinstalled', () => {
      this.deferredPrompt = null;
      this.canInstallPrompt.set(false);
      this.isStandalone.set(true);
    });
  }

  async promptInstall(): Promise<boolean> {
    if (!this.deferredPrompt) return false;
    await this.deferredPrompt.prompt();
    const choice = await this.deferredPrompt.userChoice;
    this.deferredPrompt = null;
    this.canInstallPrompt.set(false);
    if (choice.outcome === 'accepted') {
      this.isStandalone.set(true);
      return true;
    }
    return false;
  }

  dismissIosHint(): void {
    this.iosTipDismissed.set(true);
    try {
      sessionStorage.setItem(IOS_TIP_KEY, '1');
    } catch {
      // Ignorar si sessionStorage no está disponible
    }
  }

  private detectStandalone(): boolean {
    if (typeof window === 'undefined') return false;
    const matchStandalone =
      typeof window.matchMedia === 'function' && window.matchMedia('(display-mode: standalone)').matches;
    const iosStandalone = Boolean((window.navigator as unknown as { standalone?: boolean }).standalone);
    return matchStandalone || iosStandalone;
  }

  private detectIos(): boolean {
    if (typeof navigator === 'undefined') return false;
    return /iphone|ipad|ipod/i.test(navigator.userAgent);
  }

  private readIosDismissed(): boolean {
    try {
      return typeof sessionStorage !== 'undefined' && sessionStorage.getItem(IOS_TIP_KEY) === '1';
    } catch {
      return false;
    }
  }
}
