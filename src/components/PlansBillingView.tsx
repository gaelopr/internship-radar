import React from 'react';
import {
  Building2,
  Check,
  CreditCard,
  ExternalLink,
  Mail,
  Send,
  ShieldCheck,
} from 'lucide-react';
import type { PlanTier } from '../types/radar';
import type { AppLanguage } from '../utils/i18n';
import { PLAN_DEFINITIONS, getPlanDefinition } from '../utils/commercial';
import {
  createBillingCheckoutSession,
  fetchCommercialConfig,
  fetchMyUsageQuota,
  openBillingCustomerPortal,
  submitUniversityPilotInquiry,
  type CommercialFeaturesStatus,
  type UsageSnapshot,
} from '../services/commercialService';
import { trackEvent } from '../utils/telemetry';

interface PlansBillingViewProps {
  currentPlan: PlanTier;
  isSignedIn: boolean;
  userEmail?: string;
  language: AppLanguage;
  onRequestSignIn: () => void;
  onOpenSettings?: () => void;
}

export const PlansBillingView: React.FC<PlansBillingViewProps> = ({
  currentPlan,
  isSignedIn,
  userEmail = '',
  language,
  onRequestSignIn,
  onOpenSettings,
}) => {
  const isEn = language === 'en';
  const [billingCycle, setBillingCycle] = React.useState<'monthly' | 'annual'>('annual');
  const [provider, setProvider] = React.useState<'paddle' | 'paypal'>('paddle');
  const [features, setFeatures] = React.useState<CommercialFeaturesStatus | null>(null);
  const [usage, setUsage] = React.useState<UsageSnapshot | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [busyPlan, setBusyPlan] = React.useState<string | null>(null);
  const [feedback, setFeedback] = React.useState<{ type: 'ok' | 'warn'; text: string } | null>(null);

  // University pilot form
  const [institution, setInstitution] = React.useState('');
  const [contactName, setContactName] = React.useState('');
  const [workEmail, setWorkEmail] = React.useState(userEmail);
  const [country, setCountry] = React.useState('');
  const [cohortSize, setCohortSize] = React.useState(200);
  const [notes, setNotes] = React.useState('');
  const [submittingInquiry, setSubmittingInquiry] = React.useState(false);

  React.useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([
      fetchCommercialConfig().catch(() => null),
      fetchMyUsageQuota().catch(() => null),
    ])
      .then(([cfg, usageSnap]) => {
        if (!active) return;
        if (cfg) setFeatures(cfg.features);
        if (usageSnap) setUsage(usageSnap);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [isSignedIn]);

  const activePlanDef = getPlanDefinition(currentPlan);

  async function handleCheckout(plan: 'plus' | 'pro') {
    setFeedback(null);
    if (!isSignedIn) {
      setFeedback({
        type: 'warn',
        text: isEn
          ? 'Sign in with Google first to link your subscription safely to your account.'
          : 'Inicia sesión con Google primero para vincular tu suscripción a tu cuenta de forma segura.',
      });
      return;
    }
    setBusyPlan(plan);
    try {
      trackEvent('billing_checkout_started', { plan, billingCycle, provider });
      const res = await createBillingCheckoutSession({ provider, plan, billingCycle });
      if (res.checkoutUrl && res.checkoutUrl.startsWith('https://')) {
        window.location.assign(res.checkoutUrl);
      } else {
        setFeedback({
          type: 'warn',
          text: isEn
            ? 'Checkout URL was not returned by the billing server.'
            : 'El servidor de facturación no devolvió una URL válida.',
        });
      }
    } catch (err) {
      setFeedback({
        type: 'warn',
        text:
          err instanceof Error
            ? err.message
            : isEn
              ? 'Billing is not connected yet in this environment.'
              : 'La facturación en vivo aún no está conectada en este entorno.',
      });
    } finally {
      setBusyPlan(null);
    }
  }

  async function handleOpenPortal() {
    setFeedback(null);
    if (!isSignedIn) {
      onRequestSignIn();
      return;
    }
    setBusyPlan('portal');
    try {
      const res = await openBillingCustomerPortal();
      if (res.url && res.url.startsWith('https://')) {
        window.location.assign(res.url);
      }
    } catch (err) {
      setFeedback({
        type: 'warn',
        text:
          err instanceof Error
            ? err.message
            : isEn
              ? 'Customer billing portal is not active yet.'
              : 'El portal de gestión de pagos aún no está activo.',
      });
    } finally {
      setBusyPlan(null);
    }
  }

  async function handleSubmitUniversity(e: React.FormEvent) {
    e.preventDefault();
    if (!institution.trim() || !contactName.trim() || !workEmail.trim()) return;
    setSubmittingInquiry(true);
    setFeedback(null);
    try {
      await submitUniversityPilotInquiry({
        institution: institution.trim(),
        contactName: contactName.trim(),
        workEmail: workEmail.trim(),
        country: country.trim() || 'Global',
        cohortSize: Math.max(10, Number(cohortSize) || 100),
        notes: notes.trim(),
      });
      trackEvent('university_pilot_inquiry', { cohortSize });
      setInstitution('');
      setContactName('');
      setNotes('');
      setFeedback({
        type: 'ok',
        text: isEn
          ? 'University pilot inquiry recorded. Configure Resend email secrets to also receive instant inbox alerts.'
          : 'Solicitud de piloto universitario registrada. Configura Resend para recibir notificaciones instantáneas por correo.',
      });
    } catch (err) {
      setFeedback({
        type: 'warn',
        text:
          err instanceof Error
            ? err.message
            : isEn
              ? 'Could not submit inquiry right now.'
              : 'No se pudo enviar la solicitud en este momento.',
      });
    } finally {
      setSubmittingInquiry(false);
    }
  }

  const quotaRows = usage
    ? [
        {
          key: 'ai',
          label: isEn ? 'AI requests today' : 'Solicitudes IA hoy',
          used: usage.usage.ai.used,
          limit: usage.usage.ai.limit,
        },
        {
          key: 'contact',
          label: isEn ? 'Recruiter lookups today' : 'Búsquedas de reclutadores hoy',
          used: usage.usage.contact.used,
          limit: usage.usage.contact.limit,
        },
        {
          key: 'voice',
          label: isEn ? 'Voice interview sessions today' : 'Sesiones de voz hoy',
          used: usage.usage.voice.used,
          limit: usage.usage.voice.limit,
        },
      ]
    : [];

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-2xl font-display font-bold text-slate-900 dark:text-slate-50">
            {isEn ? 'Plans & Billing' : 'Planes y Facturación'}
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            {isEn
              ? 'Server-verified daily quotas, transparent tiers, and institutional licensing for universities.'
              : 'Cuotas diarias verificadas en servidor, niveles transparentes y licencias para universidades.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <div
            role="group"
            aria-label={isEn ? 'Payment provider' : 'Método de pago'}
            className="inline-flex items-center rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 p-0.5 text-xs font-semibold"
          >
            <button
              type="button"
              aria-pressed={provider === 'paddle'}
              onClick={() => setProvider('paddle')}
              className={`px-3 py-1.5 rounded-md whitespace-nowrap shrink-0 transition-colors ${
                provider === 'paddle'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-50 shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Paddle
            </button>
            <button
              type="button"
              aria-pressed={provider === 'paypal'}
              onClick={() => setProvider('paypal')}
              className={`px-3 py-1.5 rounded-md whitespace-nowrap shrink-0 transition-colors ${
                provider === 'paypal'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-50 shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              PayPal
            </button>
          </div>

          <div
            role="group"
            aria-label={isEn ? 'Billing cycle' : 'Ciclo de facturación'}
            className="inline-flex items-center rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 p-0.5 text-xs font-semibold"
          >
            <button
              type="button"
              aria-pressed={billingCycle === 'monthly'}
              onClick={() => setBillingCycle('monthly')}
              className={`px-3 py-1.5 rounded-md whitespace-nowrap shrink-0 transition-colors ${
                billingCycle === 'monthly'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-50 shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {isEn ? 'Monthly' : 'Mensual'}
            </button>
            <button
              type="button"
              aria-pressed={billingCycle === 'annual'}
              onClick={() => setBillingCycle('annual')}
              className={`px-3 py-1.5 rounded-md whitespace-nowrap shrink-0 transition-colors ${
                billingCycle === 'annual'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-50 shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {isEn ? 'Annual (−20%)' : 'Anual (−20%)'}
            </button>
          </div>
        </div>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          role="status"
          className={`rounded-xl border px-4 py-3 text-xs font-medium flex flex-wrap items-center justify-between gap-3 ${
            feedback.type === 'ok'
              ? 'border-emerald-200 dark:border-emerald-900/50 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300'
              : 'border-amber-200 dark:border-amber-900/50 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300'
          }`}
        >
          <span>{feedback.text}</span>
          {!isSignedIn && feedback.type === 'warn' && (
            <button
              type="button"
              onClick={onRequestSignIn}
              className="px-3 py-1.5 rounded-lg bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 font-semibold whitespace-nowrap shrink-0 hover:opacity-90"
            >
              {isEn ? 'Sign in with Google' : 'Iniciar sesión con Google'}
            </button>
          )}
        </div>
      )}

      {/* Honest Billing Status Notice */}
      {!loading &&
        features &&
        !(provider === 'paddle' ? features.paddleConfigured : features.paypalConfigured) && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3 text-xs text-slate-600 dark:text-slate-300 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
              <p>
                {provider === 'paddle'
                  ? isEn
                    ? 'Paddle Billing is ready to activate: add PADDLE_API_KEY, PADDLE_WEBHOOK_SECRET, and your price IDs in Secrets (.env.example). Plan upgrades are verified exclusively by server webhooks.'
                    : 'Paddle Billing está listo para activarse: añade PADDLE_API_KEY, PADDLE_WEBHOOK_SECRET y tus IDs de precio en Secrets (.env.example). Los cambios de plan solo se validan por webhook verificado.'
                  : isEn
                    ? 'PayPal Subscriptions is ready to activate: add PAYPAL_CLIENT_ID, PAYPAL_CLIENT_SECRET, PAYPAL_WEBHOOK_ID, and your plan IDs in Secrets (.env.example). Plan upgrades are verified exclusively by server webhooks.'
                    : 'PayPal Suscripciones está listo para activarse: añade PAYPAL_CLIENT_ID, PAYPAL_CLIENT_SECRET, PAYPAL_WEBHOOK_ID y tus IDs de plan en Secrets (.env.example). Los cambios de plan solo se validan por webhook verificado.'}
              </p>
            </div>
            {onOpenSettings && (
              <button
                type="button"
                onClick={onOpenSettings}
                className="text-blue-600 dark:text-blue-400 font-semibold hover:underline whitespace-nowrap shrink-0 self-start sm:self-auto"
              >
                {isEn ? 'Digest & privacy settings' : 'Ajustes de correo y privacidad'}
              </button>
            )}
          </div>
        )}

      {/* Current Plan & Live Daily Usage */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {isEn ? 'Current plan' : 'Plan actual'} · {usage?.dayKey || new Date().toISOString().slice(0, 10)}
            </p>
            <h3 className="text-lg font-bold text-slate-900 dark:text-slate-50">
              {activePlanDef.name}
            </h3>
          </div>
          <div className="flex items-center gap-2">
            {currentPlan !== 'free' && (
              <button
                type="button"
                disabled={busyPlan === 'portal'}
                onClick={() => void handleOpenPortal()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 disabled:opacity-50"
              >
                <CreditCard className="w-3.5 h-3.5" />
                {isEn ? 'Manage subscription' : 'Gestionar suscripción'}
              </button>
            )}
          </div>
        </div>

        {quotaRows.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-1">
            {quotaRows.map((row) => {
              const pct = Math.min(100, Math.round((row.used / Math.max(1, row.limit)) * 100));
              return (
                <div key={row.key} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-600 dark:text-slate-300">{row.label}</span>
                    <span className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                      {row.used}/{row.limit}
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full transition-all ${
                        pct >= 90
                          ? 'bg-red-600 dark:bg-red-500'
                          : pct >= 70
                            ? 'bg-amber-500'
                            : 'bg-blue-600 dark:bg-blue-500'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {isEn
              ? 'Usage counters sync automatically when you make AI, recruiter lookup, or voice interview requests.'
              : 'Los contadores de uso se actualizan automáticamente al usar IA, búsqueda de contactos o voz.'}
          </p>
        )}
      </section>

      {/* Plan Cards Grid */}
      <section className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        {PLAN_DEFINITIONS.map((plan) => {
          const isCurrent = plan.id === currentPlan;
          const isCustom = plan.id === 'university';
          const price =
            billingCycle === 'annual' ? plan.annualMonthlyUsd : plan.monthlyUsd;
          const limitItems = [
            isEn
              ? `${plan.limits.aiRequestsPerDay} AI requests / day`
              : `${plan.limits.aiRequestsPerDay} solicitudes IA / día`,
            isEn
              ? `${plan.limits.voiceMinutesPerDay} voice minutes / day`
              : `${plan.limits.voiceMinutesPerDay} min de voz / día`,
            isEn
              ? `${plan.limits.contactLookupsPerDay} recruiter lookups / day`
              : `${plan.limits.contactLookupsPerDay} búsquedas reclutador / día`,
            isEn
              ? `Up to ${plan.limits.cvVersionsMax} CV versions`
              : `Hasta ${plan.limits.cvVersionsMax} versiones de CV`,
            isEn
              ? `${plan.limits.watchedCompaniesMax} watched companies`
              : `${plan.limits.watchedCompaniesMax} empresas seguidas`,
            plan.limits.emailDigestEnabled
              ? isEn
                ? 'Scheduled email digest'
                : 'Resumen diario/semanal por correo'
              : isEn
                ? 'In-app alert inbox'
                : 'Bandeja de alertas en la app',
          ];

          if (plan.limits.b2bCohortAnalytics) {
            limitItems.push(
              isEn ? 'Cohort analytics & CSV export' : 'Analítica de cohorte y CSV',
            );
          }

          return (
            <article
              key={plan.id}
              className={`rounded-xl border p-5 flex flex-col justify-between gap-5 bg-white dark:bg-slate-900 ${
                plan.highlighted
                  ? 'border-blue-600 dark:border-blue-500 ring-1 ring-blue-600/20'
                  : 'border-slate-200 dark:border-slate-800'
              }`}
            >
              <div className="space-y-4">
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-base font-bold text-slate-900 dark:text-slate-50">
                      {plan.name}
                    </h3>
                    {isCurrent && (
                      <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                        {isEn ? 'Active' : 'Activo'}
                      </span>
                    )}
                    {!isCurrent && plan.highlighted && (
                      <span className="text-[11px] font-semibold text-blue-600 dark:text-blue-400">
                        {isEn ? 'Popular' : 'Popular'}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {isEn ? plan.taglineEn : plan.taglineEs}
                  </p>
                </div>

                <div>
                  {isCustom ? (
                    <p className="text-2xl font-display font-bold text-slate-900 dark:text-slate-50">
                      {isEn ? 'Custom' : 'A medida'}
                    </p>
                  ) : (
                    <div className="flex items-baseline gap-1">
                      <span className="text-3xl font-display font-bold text-slate-900 dark:text-slate-50 tabular-nums">
                        ${price}
                      </span>
                      <span className="text-xs text-slate-500 dark:text-slate-400">
                        /{isEn ? 'mo' : 'mes'}
                        {billingCycle === 'annual' && price > 0
                          ? isEn
                            ? ' billed yearly'
                            : ' anual'
                          : ''}
                      </span>
                    </div>
                  )}
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                    {isEn ? plan.audienceEn : plan.audienceEs}
                  </p>
                </div>

                <ul className="space-y-2 text-xs text-slate-700 dark:text-slate-300">
                  {limitItems.map((line) => (
                    <li key={line} className="flex items-start gap-2">
                      <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                      <span>{line}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div>
                {isCurrent ? (
                  <button
                    type="button"
                    disabled
                    className="w-full py-2.5 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 whitespace-nowrap"
                  >
                    {isEn ? 'Current plan' : 'Plan actual'}
                  </button>
                ) : plan.id === 'free' ? (
                  <button
                    type="button"
                    disabled
                    className="w-full py-2.5 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 whitespace-nowrap"
                  >
                    {isEn ? 'Included for everyone' : 'Incluido por defecto'}
                  </button>
                ) : plan.id === 'university' ? (
                  <a
                    href="#university-pilot-form"
                    className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 rounded-lg text-xs font-semibold border border-slate-900 dark:border-slate-200 text-slate-900 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                  >
                    <Building2 className="w-3.5 h-3.5" />
                    {isEn ? 'Request pilot' : 'Solicitar piloto'}
                  </a>
                ) : (
                  <button
                    type="button"
                    disabled={busyPlan === plan.id}
                    onClick={() => void handleCheckout(plan.id as 'plus' | 'pro')}
                    className={`w-full inline-flex items-center justify-center gap-1.5 py-2.5 rounded-lg text-xs font-semibold whitespace-nowrap disabled:opacity-50 ${
                      plan.highlighted
                        ? 'bg-blue-600 text-white hover:bg-blue-700'
                        : 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 hover:opacity-90'
                    }`}
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    {busyPlan === plan.id
                      ? isEn
                        ? 'Connecting…'
                        : 'Conectando…'
                      : isEn
                        ? `Upgrade to ${plan.name} · ${provider === 'paddle' ? 'Paddle' : 'PayPal'}`
                        : `Pasar a ${plan.name} · ${provider === 'paddle' ? 'Paddle' : 'PayPal'}`}
                  </button>
                )}
              </div>
            </article>
          );
        })}
      </section>

      {/* University Pilot Inquiry Form */}
      <section
        id="university-pilot-form"
        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4"
      >
        <div className="flex items-start gap-3">
          <Building2 className="w-5 h-5 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-50">
              {isEn
                ? 'University & Career Center Pilot'
                : 'Piloto para Universidades y Career Centers'}
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
              {isEn
                ? 'Request campus-wide seats, SSO onboarding, and anonymized placement readiness reports.'
                : 'Solicita licencias para tu campus, integración SSO y reportes anonimizados de empleabilidad.'}
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmitUniversity} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
          <input
            type="text"
            required
            aria-label={isEn ? 'Institution name' : 'Nombre de la institución'}
            value={institution}
            onChange={(e) => setInstitution(e.target.value)}
            placeholder={isEn ? 'University / Organization' : 'Universidad u organización'}
            className="px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
          />
          <input
            type="text"
            required
            aria-label={isEn ? 'Contact name' : 'Nombre de contacto'}
            value={contactName}
            onChange={(e) => setContactName(e.target.value)}
            placeholder={isEn ? 'Your full name' : 'Tu nombre completo'}
            className="px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
          />
          <input
            type="email"
            required
            aria-label={isEn ? 'Work email' : 'Correo institucional'}
            value={workEmail}
            onChange={(e) => setWorkEmail(e.target.value)}
            placeholder={isEn ? 'name@university.edu' : 'nombre@universidad.edu'}
            className="px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
          />
          <input
            type="text"
            aria-label={isEn ? 'Country' : 'País'}
            value={country}
            onChange={(e) => setCountry(e.target.value)}
            placeholder={isEn ? 'Country' : 'País'}
            className="px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
          />
          <input
            type="number"
            min={10}
            max={50000}
            aria-label={isEn ? 'Estimated cohort size' : 'Tamaño estimado de cohorte'}
            value={cohortSize}
            onChange={(e) => setCohortSize(Number(e.target.value))}
            placeholder={isEn ? 'Students count' : 'Estudiantes'}
            className="px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 tabular-nums"
          />
          <input
            type="text"
            aria-label={isEn ? 'Notes' : 'Notas'}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder={isEn ? 'Target semester or integration needs' : 'Semestre objetivo o notas'}
            className="px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
          />
          <div className="sm:col-span-2 lg:col-span-3 flex flex-wrap items-center justify-between gap-3 pt-1">
            <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
              <Mail className="w-3.5 h-3.5" />
              {isEn
                ? 'Responses usually within 1 business day.'
                : 'Respuesta habitual en 1 día hábil.'}
            </span>
            <button
              type="submit"
              disabled={submittingInquiry}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 hover:opacity-90 whitespace-nowrap disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" />
              {submittingInquiry
                ? isEn
                  ? 'Sending…'
                  : 'Enviando…'
                : isEn
                  ? 'Submit pilot inquiry'
                  : 'Enviar solicitud'}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
};
