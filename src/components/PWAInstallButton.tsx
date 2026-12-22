import React from 'react';
import { Download, WifiOff } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';
import type { AppLanguage } from '../utils/i18n';

interface PWAInstallButtonProps {
  language: AppLanguage;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ language }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = React.useState(false);
  const isEn = language === 'en';

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
      >
        <Download className="w-3.5 h-3.5" />
        {isEn ? 'Install app' : 'Instalar app'}
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
        >
          <Download className="w-3.5 h-3.5" />
          {isEn ? 'Install on iOS' : 'Instalar en iOS'}
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
            <div className="w-full max-w-sm rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-xl space-y-3">
              <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-50">
                {isEn ? 'Install on iPhone / iPad' : 'Instalar en iPhone / iPad'}
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {isEn ? (
                  <>
                    1. Tap the <strong>Share</strong> button in Safari.
                    <br />
                    2. Choose <strong>Add to Home Screen</strong>.
                  </>
                ) : (
                  <>
                    1. Toca el botón <strong>Compartir</strong> en Safari.
                    <br />
                    2. Selecciona <strong>Añadir a pantalla de inicio</strong>.
                  </>
                )}
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full rounded-lg bg-slate-900 dark:bg-slate-100 py-2 text-xs font-semibold text-white dark:text-slate-900"
              >
                {isEn ? 'Close' : 'Cerrar'}
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

export const OfflineIndicator: React.FC<{ language: AppLanguage }> = ({ language }) => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div className="fixed bottom-4 left-4 z-50 inline-flex items-center gap-2 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950 px-3 py-1.5 text-xs font-medium text-amber-900 dark:text-amber-200 shadow-lg">
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      {language === 'en'
        ? 'Offline mode — showing cached data.'
        : 'Sin conexión — mostrando datos en caché.'}
    </div>
  );
};
