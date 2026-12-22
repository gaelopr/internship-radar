import React from 'react';
import { CloudUpload, Loader2, X } from 'lucide-react';
import type { CareerDna } from '../types/radar';
import type { AppLanguage } from '../utils/i18n';

interface LocalMergeModalProps {
  localDna: CareerDna;
  localGoal: number;
  cloudName: string;
  language: AppLanguage;
  merging: boolean;
  onMerge: () => Promise<void>;
  onKeepCloud: () => void;
}

export const LocalMergeModal: React.FC<LocalMergeModalProps> = ({
  localDna,
  localGoal,
  cloudName,
  language,
  merging,
  onMerge,
  onKeepCloud,
}) => {
  const isEn = language === 'en';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-[1px]">
      <div
        role="dialog"
        aria-modal="true"
        className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-2xl space-y-5"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400">
              <CloudUpload className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-50">
                {isEn
                  ? 'Merge your local profile?'
                  : '¿Fusionar tu perfil local?'}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {isEn
                  ? `Signed in as ${cloudName}`
                  : `Sesión iniciada como ${cloudName}`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onKeepCloud}
            aria-label={isEn ? 'Close' : 'Cerrar'}
            className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-3.5 text-xs space-y-1.5 text-slate-700 dark:text-slate-300">
          <p className="font-semibold text-slate-900 dark:text-slate-100">
            {localDna.fullName}
          </p>
          <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
            {localDna.residenceCountry || '—'} · {localDna.skills.length} skills ·{' '}
            {localDna.targetAreas.length}{' '}
            {isEn ? 'areas' : 'áreas'} · {localGoal}
            {isEn ? '/wk' : '/sem'}
          </p>
          <p className="text-[11px] leading-relaxed pt-1">
            {isEn
              ? 'We found survey data saved in this browser. You can copy it into your Google cloud profile now or keep your existing cloud data.'
              : 'Encontramos datos de tu encuesta guardados en este navegador. Puedes copiarlos a tu cuenta de Google ahora o conservar tus datos de la nube.'}
          </p>
        </div>

        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
          <button
            type="button"
            disabled={merging}
            onClick={onKeepCloud}
            className="px-4 py-2 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            {isEn ? 'Keep cloud data' : 'Conservar nube'}
          </button>
          <button
            type="button"
            disabled={merging}
            onClick={() => void onMerge()}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-60"
          >
            {merging && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            {isEn ? 'Merge into Google account' : 'Fusionar con Google'}
          </button>
        </div>
      </div>
    </div>
  );
};
