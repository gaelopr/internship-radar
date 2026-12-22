import React from 'react';
import {
  Bell,
  Chrome,
  Download,
  FileText,
  Mail,
  Shield,
  Trash2,
} from 'lucide-react';
import type {
  CareerDna,
  CvVersion,
  InterviewPracticeSession,
  Opportunity,
  OpportunityAlert,
  SkillLearningPlan,
  TrackedApplication,
} from '../types/radar';
import type { AppLanguage } from '../utils/i18n';
import {
  buildAutofillProfilePayload,
  generateChromeExtensionBundle,
} from '../utils/chromeExtension';
import {
  readAnalyticsConsent,
  writeAnalyticsConsent,
} from '../utils/telemetry';
import {
  fetchNotificationPreferences,
  saveNotificationPreferences,
  type NotificationPreferencesDoc,
} from '../services/radarStore';
import {
  fetchCommercialConfig,
  sendDigestEmailNow,
} from '../services/commercialService';

export type SettingsTabId = 'account' | 'extension' | 'privacy' | 'terms' | 'refunds';

interface SettingsLegalViewProps {
  uid: string;
  isSignedIn: boolean;
  userEmail: string;
  language: AppLanguage;
  initialSubTab?: SettingsTabId;
  dna: CareerDna;
  applications: TrackedApplication[];
  cvVersions: CvVersion[];
  alerts: OpportunityAlert[];
  skillPlans: SkillLearningPlan[];
  interviews: InterviewPracticeSession[];
  opportunities: Opportunity[];
  onDeleteAllData: () => Promise<void>;
}

const LOCAL_PREFS_KEY = 'ir_notification_prefs_v1';

function downloadTextFile(filename: string, content: string, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export const SettingsLegalView: React.FC<SettingsLegalViewProps> = ({
  uid,
  isSignedIn,
  userEmail,
  language,
  initialSubTab = 'account',
  dna,
  applications,
  cvVersions,
  alerts,
  skillPlans,
  interviews,
  opportunities,
  onDeleteAllData,
}) => {
  const isEn = language === 'en';
  const [subTab, setSubTab] = React.useState<SettingsTabId>(initialSubTab);

  React.useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  const [prefs, setPrefs] = React.useState<Omit<NotificationPreferencesDoc, 'uid'>>(() => {
    const defaults: Omit<NotificationPreferencesDoc, 'uid'> = {
      digestEnabled: false,
      digestFrequency: 'weekly',
      deadlineReminderHours: 48,
      watchedCompanyAlerts: true,
      analyticsConsent: readAnalyticsConsent(),
      pushEnabled: false,
    };
    if (typeof window === 'undefined') return defaults;
    try {
      const raw = window.localStorage.getItem(LOCAL_PREFS_KEY);
      if (!raw) return defaults;
      const parsed = JSON.parse(raw) as Partial<NotificationPreferencesDoc>;
      return {
        ...defaults,
        ...parsed,
        analyticsConsent: readAnalyticsConsent(),
      };
    } catch {
      return defaults;
    }
  });

  const [resendConfigured, setResendConfigured] = React.useState<boolean | null>(null);
  const [savingPrefs, setSavingPrefs] = React.useState(false);
  const [sendingTest, setSendingTest] = React.useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = React.useState(false);
  const [deleteText, setDeleteText] = React.useState('');
  const [deleting, setDeleting] = React.useState(false);
  const [feedback, setFeedback] = React.useState<{ type: 'ok' | 'warn'; text: string } | null>(null);

  React.useEffect(() => {
    fetchCommercialConfig()
      .then((cfg) => setResendConfigured(cfg.features.resendConfigured))
      .catch(() => setResendConfigured(false));
  }, []);

  React.useEffect(() => {
    if (!isSignedIn) return;
    fetchNotificationPreferences(uid)
      .then((cloud) => {
        if (!cloud) return;
        setPrefs({
          digestEnabled: cloud.digestEnabled,
          digestFrequency: cloud.digestFrequency,
          deadlineReminderHours: cloud.deadlineReminderHours,
          watchedCompanyAlerts: cloud.watchedCompanyAlerts,
          analyticsConsent: cloud.analyticsConsent,
          pushEnabled: cloud.pushEnabled,
        });
        writeAnalyticsConsent(cloud.analyticsConsent);
      })
      .catch(() => {
        // Stay on local prefs if unavailable
      });
  }, [isSignedIn, uid]);

  async function handleSavePrefs(e: React.FormEvent) {
    e.preventDefault();
    setSavingPrefs(true);
    setFeedback(null);
    writeAnalyticsConsent(prefs.analyticsConsent);
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(LOCAL_PREFS_KEY, JSON.stringify(prefs));
    }
    try {
      if (isSignedIn) {
        await saveNotificationPreferences(uid, prefs);
      }
      setFeedback({
        type: 'ok',
        text: isEn
          ? 'Preferences saved.'
          : 'Preferencias guardadas.',
      });
    } catch {
      setFeedback({
        type: 'warn',
        text: isEn
          ? 'Saved locally; could not sync to cloud right now.'
          : 'Guardado localmente; no se pudo sincronizar con la nube ahora.',
      });
    } finally {
      setSavingPrefs(false);
    }
  }

  async function handleEnablePush() {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setFeedback({
        type: 'warn',
        text: isEn
          ? 'Browser notifications are not supported on this device.'
          : 'Las notificaciones del navegador no están disponibles en este dispositivo.',
      });
      return;
    }
    const perm = await Notification.requestPermission();
    const enabled = perm === 'granted';
    setPrefs((p) => ({ ...p, pushEnabled: enabled }));
    setFeedback({
      type: enabled ? 'ok' : 'warn',
      text: enabled
        ? isEn
          ? 'Push notifications enabled.'
          : 'Notificaciones push activadas.'
        : isEn
          ? 'Notification permission was denied in browser settings.'
          : 'El permiso de notificaciones fue denegado en el navegador.',
    });
  }

  async function handleSendTestDigest() {
    const emailTarget = userEmail || dna.contact?.email || '';
    if (!emailTarget) {
      setFeedback({
        type: 'warn',
        text: isEn
          ? 'Add an email in your profile or sign in with Google first.'
          : 'Añade un correo en tu perfil o inicia sesión con Google primero.',
      });
      return;
    }
    setSendingTest(true);
    setFeedback(null);
    try {
      await sendDigestEmailNow({
        email: emailTarget,
        language,
        items: opportunities.slice(0, 5).map((o) => ({
          title: o.title,
          company: o.company,
          deadline: o.deadline,
          sourceUrl: o.sourceUrl,
        })),
      });
      setFeedback({
        type: 'ok',
        text: isEn
          ? `Digest email sent to ${emailTarget}.`
          : `Resumen enviado a ${emailTarget}.`,
      });
    } catch (err) {
      setFeedback({
        type: 'warn',
        text:
          err instanceof Error
            ? err.message
            : isEn
              ? 'Email sending requires RESEND_API_KEY in server environment.'
              : 'El envío de correo requiere configurar RESEND_API_KEY en el servidor.',
      });
    } finally {
      setSendingTest(false);
    }
  }

  function handleExportAllJson() {
    const payload = {
      exportedAt: new Date().toISOString(),
      dna,
      applications,
      cvVersions,
      alerts,
      skillPlans,
      interviews,
      notificationPreferences: prefs,
    };
    downloadTextFile(
      `internship-radar-data-${new Date().toISOString().slice(0, 10)}.json`,
      JSON.stringify(payload, null, 2),
      'application/json;charset=utf-8',
    );
  }

  async function handleConfirmDelete() {
    const expected = isEn ? 'DELETE' : 'ELIMINAR';
    if (deleteText.trim().toUpperCase() !== expected) return;
    setDeleting(true);
    try {
      await onDeleteAllData();
      setConfirmDeleteOpen(false);
      setDeleteText('');
    } finally {
      setDeleting(false);
    }
  }

  const autofillProfile = React.useMemo(() => buildAutofillProfilePayload(dna), [dna]);
  const extensionBundle = React.useMemo(() => generateChromeExtensionBundle(dna), [dna]);

  const navTabs: Array<{ id: SettingsTabId; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'account', label: isEn ? 'Notifications & Account' : 'Notificaciones y Cuenta', icon: Bell },
    { id: 'extension', label: isEn ? 'Chrome Extension' : 'Extensión Chrome', icon: Chrome },
    { id: 'privacy', label: isEn ? 'Privacy' : 'Privacidad', icon: Shield },
    { id: 'terms', label: isEn ? 'Terms' : 'Términos', icon: FileText },
    { id: 'refunds', label: isEn ? 'Refunds' : 'Reembolsos', icon: FileText },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-display font-bold text-slate-900 dark:text-slate-50">
          {isEn ? 'Settings, Extension & Legal' : 'Ajustes, Extensión y Legal'}
        </h2>
        <p className="text-sm text-slate-600 dark:text-slate-300">
          {isEn
            ? 'Manage email digests, privacy consent, your ATS autofill Chrome extension, and data controls.'
            : 'Gestiona resúmenes por correo, consentimiento de privacidad, la extensión de autocompletado ATS y tus datos.'}
        </p>
      </div>

      {/* Sub-navigation */}
      <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800 w-fit max-w-full">
        {navTabs.map((tab) => {
          const Icon = tab.icon;
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              aria-pressed={active}
              onClick={() => setSubTab(tab.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                active
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-50 shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {feedback && (
        <div
          role="status"
          className={`rounded-xl border px-4 py-3 text-xs font-medium ${
            feedback.type === 'ok'
              ? 'border-emerald-200 dark:border-emerald-900/50 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300'
              : 'border-amber-200 dark:border-amber-900/50 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {subTab === 'account' && (
        <div className="space-y-6">
          <form
            onSubmit={handleSavePrefs}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-5 text-xs"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-50">
                {isEn ? 'Email digest & reminder preferences' : 'Preferencias de correo y recordatorios'}
              </h3>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                {resendConfigured
                  ? isEn
                    ? 'Email provider connected'
                    : 'Proveedor de correo conectado'
                  : isEn
                    ? 'Resend API key not configured yet'
                    : 'RESEND_API_KEY pendiente de configurar'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="flex items-start gap-2.5 text-slate-700 dark:text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={prefs.digestEnabled}
                  onChange={(e) => setPrefs((p) => ({ ...p, digestEnabled: e.target.checked }))}
                  className="mt-0.5"
                />
                <span>
                  <span className="font-semibold block">
                    {isEn ? 'Email digest for top matches' : 'Resumen por correo de mejores matches'}
                  </span>
                  <span className="text-slate-500 dark:text-slate-400">
                    {isEn ? 'Receive curated internships matching your Career DNA.' : 'Recibe vacantes seleccionadas según tu Career DNA.'}
                  </span>
                </span>
              </label>

              <label className="flex items-start gap-2.5 text-slate-700 dark:text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={prefs.watchedCompanyAlerts}
                  onChange={(e) => setPrefs((p) => ({ ...p, watchedCompanyAlerts: e.target.checked }))}
                  className="mt-0.5"
                />
                <span>
                  <span className="font-semibold block">
                    {isEn ? 'Watched company alerts' : 'Alertas de empresas seguidas'}
                  </span>
                  <span className="text-slate-500 dark:text-slate-400">
                    {isEn ? 'Highlight new roles from companies you follow.' : 'Destaca nuevas vacantes en tus empresas seguidas.'}
                  </span>
                </span>
              </label>

              <label className="space-y-1 block">
                <span className="font-semibold text-slate-700 dark:text-slate-200">
                  {isEn ? 'Digest frequency' : 'Frecuencia de envío'}
                </span>
                <select
                  value={prefs.digestFrequency}
                  onChange={(e) =>
                    setPrefs((p) => ({
                      ...p,
                      digestFrequency: e.target.value as 'daily' | 'weekly' | 'off',
                    }))
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                >
                  <option value="daily">{isEn ? 'Daily' : 'Diario'}</option>
                  <option value="weekly">{isEn ? 'Weekly' : 'Semanal'}</option>
                  <option value="off">{isEn ? 'Off' : 'Desactivado'}</option>
                </select>
              </label>

              <label className="space-y-1 block">
                <span className="font-semibold text-slate-700 dark:text-slate-200">
                  {isEn ? 'Deadline reminder window (hours)' : 'Anticipación de recordatorio (horas)'}
                </span>
                <input
                  type="number"
                  min={6}
                  max={168}
                  value={prefs.deadlineReminderHours}
                  onChange={(e) =>
                    setPrefs((p) => ({
                      ...p,
                      deadlineReminderHours: Math.max(6, Math.min(168, Number(e.target.value) || 48)),
                    }))
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 tabular-nums"
                />
              </label>
            </div>

            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-3">
              <label className="flex items-start gap-2.5 text-slate-700 dark:text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={prefs.analyticsConsent}
                  onChange={(e) => setPrefs((p) => ({ ...p, analyticsConsent: e.target.checked }))}
                  className="mt-0.5"
                />
                <span>
                  <span className="font-semibold block">
                    {isEn ? 'Optional product analytics consent' : 'Consentimiento opcional de analítica'}
                  </span>
                  <span className="text-slate-500 dark:text-slate-400">
                    {isEn
                      ? 'Disabled by default. Only sends anonymous usage events when enabled and configured.'
                      : 'Desactivado por defecto. Solo envía eventos anónimos si lo activas y hay clave configurada.'}
                  </span>
                </span>
              </label>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="submit"
                  disabled={savingPrefs}
                  className="px-4 py-2 rounded-lg font-semibold bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 hover:opacity-90 whitespace-nowrap disabled:opacity-50"
                >
                  {savingPrefs ? (isEn ? 'Saving…' : 'Guardando…') : isEn ? 'Save preferences' : 'Guardar preferencias'}
                </button>
                <button
                  type="button"
                  onClick={() => void handleEnablePush()}
                  className="px-3.5 py-2 rounded-lg font-semibold border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                >
                  {prefs.pushEnabled
                    ? isEn
                      ? 'Push active'
                      : 'Push activo'
                    : isEn
                      ? 'Enable browser push'
                      : 'Activar notificaciones push'}
                </button>
                <button
                  type="button"
                  disabled={sendingTest}
                  onClick={() => void handleSendTestDigest()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg font-semibold border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap disabled:opacity-50"
                >
                  <Mail className="w-3.5 h-3.5" />
                  {sendingTest
                    ? isEn
                      ? 'Sending…'
                      : 'Enviando…'
                    : isEn
                      ? 'Send test digest'
                      : 'Enviar resumen de prueba'}
                </button>
              </div>
            </div>
          </form>

          {/* Data Export & Deletion */}
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-50">
              {isEn ? 'Your data & portability' : 'Tus datos y portabilidad'}
            </h3>
            <p className="text-slate-600 dark:text-slate-300">
              {isEn
                ? 'Download a complete JSON copy of your Career DNA, applications, CV versions, alerts, skill plans, and interview sessions, or permanently wipe your account data.'
                : 'Descarga una copia JSON completa de tu Career DNA, aplicaciones, versiones de CV, alertas, planes de estudio y entrevistas, o elimina todos tus datos de forma permanente.'}
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handleExportAllJson}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg font-semibold border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                {isEn ? 'Export all data (JSON)' : 'Exportar todos mis datos (JSON)'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmDeleteOpen((v) => !v)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg font-semibold border border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 whitespace-nowrap"
              >
                <Trash2 className="w-3.5 h-3.5" />
                {isEn ? 'Delete all data / account' : 'Eliminar todos mis datos / cuenta'}
              </button>
            </div>

            {confirmDeleteOpen && (
              <div className="rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50/70 dark:bg-red-950/25 p-4 space-y-3">
                <p className="font-semibold text-red-800 dark:text-red-300">
                  {isEn
                    ? 'This action permanently deletes your cloud and local Internship Radar records. Type DELETE to confirm.'
                    : 'Esta acción elimina permanentemente tus registros locales y en la nube. Escribe ELIMINAR para confirmar.'}
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={deleteText}
                    onChange={(e) => setDeleteText(e.target.value)}
                    placeholder={isEn ? 'DELETE' : 'ELIMINAR'}
                    className="px-3 py-2 rounded-lg border border-red-300 dark:border-red-800 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  />
                  <button
                    type="button"
                    disabled={
                      deleting ||
                      deleteText.trim().toUpperCase() !== (isEn ? 'DELETE' : 'ELIMINAR')
                    }
                    onClick={() => void handleConfirmDelete()}
                    className="px-4 py-2 rounded-lg font-semibold bg-red-600 text-white hover:bg-red-700 disabled:opacity-40 whitespace-nowrap"
                  >
                    {deleting
                      ? isEn
                        ? 'Deleting…'
                        : 'Eliminando…'
                      : isEn
                        ? 'Confirm permanent delete'
                        : 'Confirmar eliminación'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmDeleteOpen(false);
                      setDeleteText('');
                    }}
                    className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200"
                  >
                    {isEn ? 'Cancel' : 'Cancelar'}
                  </button>
                </div>
              </div>
            )}
          </section>
        </div>
      )}

      {subTab === 'extension' && (
        <div className="space-y-5">
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
            <div className="space-y-1">
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-50">
                {isEn
                  ? 'Internship Radar Autofill (Manifest V3 Extension)'
                  : 'Extensión de autocompletado ATS (Manifest V3)'}
              </h3>
              <p className="text-slate-600 dark:text-slate-300">
                {isEn
                  ? 'One-click autofill for Greenhouse, Lever, Ashby, and Workday forms preloaded with your Career DNA.'
                  : 'Autocompletado en un clic para Greenhouse, Lever, Ashby y Workday preconfigurado con tu Career DNA.'}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">
              <div>
                <p className="text-slate-500 dark:text-slate-400">{isEn ? 'Name' : 'Nombre'}</p>
                <p className="font-semibold text-slate-900 dark:text-slate-100">{autofillProfile.fullName || '—'}</p>
              </div>
              <div>
                <p className="text-slate-500 dark:text-slate-400">Email</p>
                <p className="font-semibold text-slate-900 dark:text-slate-100">{autofillProfile.email || userEmail || '—'}</p>
              </div>
              <div>
                <p className="text-slate-500 dark:text-slate-400">{isEn ? 'University' : 'Universidad'}</p>
                <p className="font-semibold text-slate-900 dark:text-slate-100">{autofillProfile.university || '—'}</p>
              </div>
              <div>
                <p className="text-slate-500 dark:text-slate-400">LinkedIn</p>
                <p className="font-semibold text-slate-900 dark:text-slate-100 truncate">{autofillProfile.linkedin || '—'}</p>
              </div>
              <div>
                <p className="text-slate-500 dark:text-slate-400">GitHub</p>
                <p className="font-semibold text-slate-900 dark:text-slate-100 truncate">{autofillProfile.github || '—'}</p>
              </div>
              <div>
                <p className="text-slate-500 dark:text-slate-400">{isEn ? 'Skills bundled' : 'Skills incluidas'}</p>
                <p className="font-semibold text-slate-900 dark:text-slate-100 tabular-nums">{autofillProfile.skills.length}</p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {[
                { name: 'manifest.json', content: extensionBundle.manifestJson, mime: 'application/json' },
                { name: 'content.js', content: extensionBundle.contentJs, mime: 'text/javascript' },
                { name: 'popup.html', content: extensionBundle.popupHtml, mime: 'text/html' },
                { name: 'popup.js', content: extensionBundle.popupJs, mime: 'text/javascript' },
                { name: 'README.md', content: extensionBundle.readmeMd, mime: 'text/markdown' },
              ].map((file) => (
                <button
                  key={file.name}
                  type="button"
                  onClick={() => downloadTextFile(file.name, file.content, file.mime)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg font-mono font-medium border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  {file.name}
                </button>
              ))}
            </div>

            <ol className="list-decimal list-inside space-y-1.5 text-slate-600 dark:text-slate-300 pt-1">
              <li>
                {isEn
                  ? 'Save all 5 downloaded files into one local folder (e.g. internship-radar-extension).'
                  : 'Guarda los 5 archivos descargados dentro de una misma carpeta.'}
              </li>
              <li>
                {isEn
                  ? 'Open chrome://extensions in Chrome, Edge, or Brave and turn on Developer mode.'
                  : 'Abre chrome://extensions en Chrome, Edge o Brave y activa el Modo desarrollador.'}
              </li>
              <li>
                {isEn
                  ? 'Click "Load unpacked" and choose that folder.'
                  : 'Haz clic en "Cargar descomprimida" y selecciona esa carpeta.'}
              </li>
              <li>
                {isEn
                  ? 'Visit any Greenhouse, Lever, Ashby, or Workday job page and click Autofill.'
                  : 'Abre cualquier oferta en Greenhouse, Lever, Ashby o Workday y pulsa Autofill.'}
              </li>
            </ol>
          </section>
        </div>
      )}

      {subTab === 'privacy' && (
        <article className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4 text-sm text-slate-700 dark:text-slate-300 leading-relaxed max-w-3xl">
          <h3 className="text-lg font-bold text-slate-900 dark:text-slate-50">
            {isEn ? 'Privacy Policy' : 'Política de Privacidad'}
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {isEn ? 'Effective date: December 2026' : 'Vigente desde: diciembre de 2026'}
          </p>
          <p>
            {isEn
              ? 'Internship Radar stores your Career DNA, applications, CV versions, alerts, skill plans, and interview sessions solely to deliver job matching, CV tailoring, interview practice, and tracking features. In local mode, data remains on your browser. When you sign in with Google, records sync privately to your authenticated Firebase Firestore path.'
              : 'Internship Radar almacena tu Career DNA, aplicaciones, versiones de CV, alertas, planes de estudio y entrevistas únicamente para ofrecer matching, adaptación de CV, práctica de entrevistas y seguimiento. En modo local, los datos permanecen en tu navegador. Al iniciar sesión con Google, se sincronizan de forma privada bajo tu cuenta autenticada.'}
          </p>
          <p>
            {isEn
              ? 'We do not sell your personal information. Anonymous community compensation reports never include your email, name, or user identifier. Optional analytics are disabled by default until you explicitly grant consent.'
              : 'No vendemos tus datos personales. Los reportes anónimos de salarios no incluyen tu correo, nombre ni identificador de usuario. La analítica opcional está desactivada por defecto hasta que otorgues consentimiento.'}
          </p>
          <p>
            {isEn
              ? 'You may export all records as JSON or permanently delete your account data at any time from the Notifications & Account tab.'
              : 'Puedes exportar todos tus registros en JSON o eliminar permanentemente tus datos en cualquier momento desde la pestaña Notificaciones y Cuenta.'}
          </p>
        </article>
      )}

      {subTab === 'terms' && (
        <article className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4 text-sm text-slate-700 dark:text-slate-300 leading-relaxed max-w-3xl">
          <h3 className="text-lg font-bold text-slate-900 dark:text-slate-50">
            {isEn ? 'Terms of Service' : 'Términos de Servicio'}
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {isEn ? 'Effective date: December 2026' : 'Vigente desde: diciembre de 2026'}
          </p>
          <p>
            {isEn
              ? 'Internship Radar aggregates publicly accessible internship listings and redirects you directly to official employer portals. Match percentages, ATS scores, and interview feedback are informational estimates to support your preparation and do not guarantee hiring outcomes.'
              : 'Internship Radar recopila vacantes públicas y te redirige directamente a los portales oficiales de cada empresa. Los porcentajes de afinidad, puntuaciones ATS y retroalimentación de entrevistas son estimaciones orientativas y no garantizan ofertas laborales.'}
          </p>
          <p>
            {isEn
              ? 'You agree to review all generated CVs, cover letters, and application answers for truthfulness before submitting to employers, and not to abuse automated quotas or attempt unauthorized access to other accounts.'
              : 'Te comprometes a revisar la veracidad de todo CV, carta o respuesta antes de enviarla a una empresa y a no abusar de las cuotas automatizadas ni intentar acceder a cuentas de terceros.'}
          </p>
          <p>
            {isEn
              ? 'Paid subscription tiers, when enabled via Paddle or PayPal, are verified strictly on the server via signed webhooks and enforced using daily usage quotas.'
              : 'Los planes de pago, cuando están habilitados mediante Paddle o PayPal, se verifican estrictamente en el servidor mediante webhooks firmados y cuotas diarias.'}
          </p>
        </article>
      )}

      {subTab === 'refunds' && (
        <article className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4 text-sm text-slate-700 dark:text-slate-300 leading-relaxed max-w-3xl">
          <h3 className="text-lg font-bold text-slate-900 dark:text-slate-50">
            {isEn ? 'Refunds & Cancellation Policy' : 'Política de Reembolsos y Cancelación'}
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {isEn ? 'Effective date: December 2026' : 'Vigente desde: diciembre de 2026'}
          </p>
          <p>
            {isEn
              ? 'You can cancel your monthly or annual subscription at any time from your Paddle receipt link or your PayPal Subscriptions settings. Cancellation stops future renewals while preserving your paid quota through the end of the active billing period.'
              : 'Puedes cancelar tu suscripción mensual o anual en cualquier momento desde el enlace de tu recibo de Paddle o desde tu cuenta de PayPal (Suscripciones). La cancelación detiene futuras renovaciones manteniendo tu cuota hasta el final del periodo pagado.'}
          </p>
          <p>
            {isEn
              ? 'First-time Plus or Pro subscribers are eligible for a full refund within 14 days of initial purchase if they are not satisfied with the service.'
              : 'Los suscriptores nuevos de Plus o Pro pueden solicitar un reembolso completo dentro de los primeros 14 días desde su compra inicial si el servicio no cumple sus expectativas.'}
          </p>
        </article>
      )}
    </div>
  );
};
