import React, { useEffect, useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { soundEngine } from '../game/soundEngine';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export const InstallPWABanner: React.FC = () => {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isIOSHint, setIsIOSHint] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;

    if (isStandalone) return;

    const ua = window.navigator.userAgent;
    const isIOS = /iPad|iPhone|iPod/.test(ua) && !(window as unknown as { MSStream?: unknown }).MSStream;
    if (isIOS) {
      setIsIOSHint(true);
    }

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const onInstalled = () => {
      setDeferredPrompt(null);
      setIsIOSHint(false);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  if (dismissed || (!deferredPrompt && !isIOSHint)) return null;

  const handleInstallClick = async () => {
    if (!deferredPrompt) return;
    soundEngine.playClick();
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setDeferredPrompt(null);
    }
  };

  return (
    <div className="pwa-install-banner">
      {deferredPrompt ? (
        <>
          <div className="pwa-banner-text">
            <strong>📲 Install Ghost Castle App</strong>
            <span>Launch fullscreen right from your home screen!</span>
          </div>
          <button type="button" className="pwa-install-btn" onClick={handleInstallClick}>
            <Download size={16} /> Install
          </button>
        </>
      ) : (
        <div className="pwa-banner-text">
          <strong>📲 Install on iPhone / iPad</strong>
          <span>
            Tap <Share size={13} style={{ display: 'inline', verticalAlign: 'middle' }} />{' '}
            <strong>Share</strong> → <strong>Add to Home Screen</strong> to play fullscreen!
          </span>
        </div>
      )}
      <button
        type="button"
        className="pwa-dismiss-btn"
        aria-label="Dismiss install tip"
        onClick={() => setDismissed(true)}
      >
        <X size={16} />
      </button>
    </div>
  );
};
