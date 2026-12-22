import React from 'react';
import {
  Bell,
  BookmarkPlus,
  CalendarClock,
  CheckCheck,
  FileCheck2,
  Inbox,
  Plus,
  Trash2,
} from 'lucide-react';
import type {
  Modality,
  Opportunity,
  OpportunityAlert,
  OpportunityCategory,
  TrackedApplication,
} from '../types/radar';
import {
  countMatchesForAlert,
  type AlertInboxItem,
} from '../utils/alertInbox';
import { t, type AppLanguage } from '../utils/i18n';

interface AlertsAndPlansViewProps {
  uid: string;
  alerts: OpportunityAlert[];
  opportunities: Opportunity[];
  applications?: TrackedApplication[];
  inboxItems: AlertInboxItem[];
  savedOpportunityIds?: Set<string>;
  watchedCompanies?: string[];
  newWatchedRoles?: Opportunity[];
  language?: AppLanguage;
  onMarkInboxRead: (ids: string[]) => void;
  onSaveAlert: (alert: OpportunityAlert, isCreate: boolean) => Promise<void> | void;
  onDeleteAlert: (id: string) => Promise<void> | void;
  onToggleWatchCompany?: (company: string) => Promise<void> | void;
  onAcknowledgeNewWatched?: () => void;
  onInspectOpportunity?: (opp: Opportunity) => void;
  onSaveOpportunityToPipeline?: (opp: Opportunity) => void;
  onTailorCvForOpportunity?: (opp: Opportunity) => void;
  onOpenSettings?: () => void;
  onOpenPlans?: () => void;
}

const POPULAR_WATCH_COMPANIES = [
  'OpenAI',
  'Google',
  'Anthropic',
  'Stripe',
  'Microsoft',
  'Amazon',
  'Pinterest',
  'NVIDIA',
];

export const AlertsAndPlansView: React.FC<AlertsAndPlansViewProps> = ({
  uid,
  alerts,
  opportunities,
  inboxItems,
  savedOpportunityIds = new Set<string>(),
  watchedCompanies = [],
  newWatchedRoles = [],
  language = 'es',
  onMarkInboxRead,
  onSaveAlert,
  onDeleteAlert,
  onToggleWatchCompany,
  onAcknowledgeNewWatched,
  onInspectOpportunity,
  onSaveOpportunityToPipeline,
  onTailorCvForOpportunity,
  onOpenSettings,
  onOpenPlans,
}) => {
  const isEn = language === 'en';
  const [name, setName] = React.useState('');
  const [countries, setCountries] = React.useState('Global');
  const [industries, setIndustries] = React.useState('Software Engineering');
  const [companies, setCompanies] = React.useState('');
  const [roleType, setRoleType] = React.useState<OpportunityCategory>('remote-internship');
  const [modality, setModality] = React.useState<Modality>('remote');
  const [paidOnly, setPaidOnly] = React.useState(true);
  const [deadlineWithinDays, setDeadlineWithinDays] = React.useState(60);
  const [inboxFilter, setInboxFilter] = React.useState<'all' | 'unread' | 'deadlines' | 'matches'>('all');

  const oppMap = React.useMemo(() => {
    const map = new Map<string, Opportunity>();
    for (const o of opportunities) map.set(o.id, o);
    return map;
  }, [opportunities]);

  const unreadCount = React.useMemo(
    () => inboxItems.filter((item) => !item.read).length,
    [inboxItems],
  );

  const visibleInbox = React.useMemo(() => {
    return inboxItems.filter((item) => {
      if (inboxFilter === 'unread') return !item.read;
      if (inboxFilter === 'deadlines') return item.kind === 'deadline' || item.kind === 'followup';
      if (inboxFilter === 'matches') return item.kind === 'match';
      return true;
    });
  }, [inboxItems, inboxFilter]);

  async function handleAddAlert(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    const item: OpportunityAlert = {
      id: `alert_${Date.now()}`,
      uid,
      name: name.trim(),
      countries: countries.split(',').map((s) => s.trim()).filter(Boolean),
      industries: industries.split(',').map((s) => s.trim()).filter(Boolean),
      companies: companies.split(',').map((s) => s.trim()).filter(Boolean),
      roleTypes: [roleType],
      modalities: [modality],
      paidOnly,
      deadlineWithinDays,
      active: true,
    };
    await onSaveAlert(item, true);
    setName('');
  }

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 dark:text-slate-50">
            {t(language, 'alertsTitle')}
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            {t(language, 'alertsSubtitle')}
          </p>
        </div>
        {unreadCount > 0 && (
          <button
            type="button"
            onClick={() => onMarkInboxRead(inboxItems.map((i) => i.id))}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 self-start sm:self-auto whitespace-nowrap"
          >
            <CheckCheck className="w-3.5 h-3.5" />
            {t(language, 'alertsMarkAllRead')} ({unreadCount})
          </button>
        )}
      </div>

      {/* Quick-Watch Companies & New Roles Banner */}
      {onToggleWatchCompany && (
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-50">
              {isEn ? 'Quick-watch companies' : 'Seguir empresas clave'}
            </h3>
            {newWatchedRoles.length > 0 && onAcknowledgeNewWatched && (
              <button
                type="button"
                onClick={onAcknowledgeNewWatched}
                className="text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline tabular-nums"
              >
                {newWatchedRoles.length}{' '}
                {isEn ? 'new role(s) — mark seen' : 'nueva(s) — marcar vistas'}
              </button>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            {POPULAR_WATCH_COMPANIES.map((company) => {
              const active = watchedCompanies.some(
                (w) => w.toLowerCase() === company.toLowerCase(),
              );
              return (
                <button
                  key={company}
                  type="button"
                  aria-pressed={active}
                  onClick={() => void onToggleWatchCompany(company)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                    active
                      ? 'border-blue-600 bg-blue-600 text-white'
                      : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 hover:border-slate-400'
                  }`}
                >
                  {active ? `✓ ${company}` : `+ ${company}`}
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Live In-App Alert Inbox & Deadline Reminders */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Inbox className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-50">
              {t(language, 'alertsInboxTitle')}
            </h3>
            <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {unreadCount} {t(language, 'alertsUnread')}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs">
            {(
              [
                { id: 'all', label: t(language, 'alertsFilterAll') },
                { id: 'unread', label: t(language, 'alertsFilterUnread') },
                { id: 'deadlines', label: t(language, 'alertsFilterDeadlines') },
                { id: 'matches', label: t(language, 'alertsFilterMatches') },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setInboxFilter(tab.id)}
                className={`px-2.5 py-1 rounded-md font-medium transition-colors whitespace-nowrap ${
                  inboxFilter === tab.id
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-50 shadow-xs'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {visibleInbox.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
            {t(language, 'alertsAllCaughtUp')}
          </div>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-slate-800 max-h-[420px] overflow-y-auto">
            {visibleInbox.slice(0, 40).map((item) => {
              const linkedOpp = item.opportunityId ? oppMap.get(item.opportunityId) : undefined;
              const isSaved = item.opportunityId ? savedOpportunityIds.has(item.opportunityId) : false;
              const isDeadlineOrFollowUp = item.kind === 'deadline' || item.kind === 'followup';
              return (
                <div
                  key={item.id}
                  className={`p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs transition-colors ${
                    item.read
                      ? 'opacity-75'
                      : 'bg-blue-50/30 dark:bg-blue-950/15'
                  }`}
                >
                  <div className="flex items-start gap-3 min-w-0">
                    {isDeadlineOrFollowUp ? (
                      <CalendarClock
                        className={`w-4 h-4 mt-0.5 shrink-0 ${
                          item.priority === 'high'
                            ? 'text-red-600 dark:text-red-400'
                            : 'text-amber-600 dark:text-amber-400'
                        }`}
                      />
                    ) : (
                      <Bell className="w-4 h-4 mt-0.5 text-blue-600 dark:text-blue-400 shrink-0" />
                    )}
                    <div className="space-y-0.5 min-w-0">
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {item.title}
                      </p>
                      <p className="text-slate-600 dark:text-slate-300">
                        <span className="font-medium">{item.company}</span> · {item.subtitle}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {linkedOpp && onInspectOpportunity && (
                      <button
                        type="button"
                        onClick={() => {
                          onMarkInboxRead([item.id]);
                          onInspectOpportunity(linkedOpp);
                        }}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 font-medium"
                      >
                        {t(language, 'alertsOpenOpp')}
                      </button>
                    )}
                    {linkedOpp && onSaveOpportunityToPipeline && (
                      <button
                        type="button"
                        disabled={isSaved}
                        onClick={() => {
                          onMarkInboxRead([item.id]);
                          onSaveOpportunityToPipeline(linkedOpp);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 font-medium disabled:opacity-50"
                      >
                        <BookmarkPlus className="w-3.5 h-3.5" />
                        {isSaved ? t(language, 'alertsSavedLabel') : t(language, 'alertsSavePipeline')}
                      </button>
                    )}
                    {linkedOpp && onTailorCvForOpportunity && (
                      <button
                        type="button"
                        onClick={() => {
                          onMarkInboxRead([item.id]);
                          onTailorCvForOpportunity(linkedOpp);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 font-medium hover:opacity-90"
                      >
                        <FileCheck2 className="w-3.5 h-3.5" />
                        {t(language, 'alertsPrepCv')}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Alert Rules Management */}
      <section className="space-y-4">
        <h3 className="text-lg font-bold text-slate-900 dark:text-slate-50">
          {t(language, 'alertsRulesTitle')}
        </h3>

        <form
          onSubmit={handleAddAlert}
          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs"
        >
          <input
            type="text"
            required
            aria-label={language === 'en' ? 'Alert name' : 'Nombre de la alerta'}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={language === 'en' ? 'Name (e.g. AI Internships EU)' : 'Nombre (ej. Becas AI Europa)'}
            className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
          />
          <input
            type="text"
            aria-label={language === 'en' ? 'Countries' : 'Países'}
            value={countries}
            onChange={(e) => setCountries(e.target.value)}
            placeholder={language === 'en' ? 'Countries (Global, Germany)' : 'Países (Global, Germany)'}
            className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
          />
          <input
            type="text"
            aria-label={language === 'en' ? 'Industries' : 'Industrias'}
            value={industries}
            onChange={(e) => setIndustries(e.target.value)}
            placeholder={language === 'en' ? 'Industries' : 'Industrias'}
            className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
          />
          <input
            type="text"
            aria-label={language === 'en' ? 'Companies' : 'Empresas'}
            value={companies}
            onChange={(e) => setCompanies(e.target.value)}
            placeholder={language === 'en' ? 'Specific companies (optional)' : 'Empresas específicas (opcional)'}
            className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
          />
          <select
            aria-label={language === 'en' ? 'Role category' : 'Tipo de puesto'}
            value={roleType}
            onChange={(e) => setRoleType(e.target.value as OpportunityCategory)}
            className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
          >
            <option value="internship">Internship</option>
            <option value="remote-internship">Remote Internship</option>
            <option value="fellowship">Fellowship</option>
            <option value="scholarship">Scholarship</option>
            <option value="research">Research</option>
            <option value="entry-level">Entry-Level</option>
          </select>
          <select
            aria-label={language === 'en' ? 'Modality' : 'Modalidad'}
            value={modality}
            onChange={(e) => setModality(e.target.value as Modality)}
            className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
          >
            <option value="remote">{t(language, 'discoveryRemote')}</option>
            <option value="hybrid">{t(language, 'discoveryHybrid')}</option>
            <option value="onsite">{t(language, 'discoveryOnsite')}</option>
          </select>
          <div className="flex items-center gap-3 px-2">
            <label className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={paidOnly}
                onChange={(e) => setPaidOnly(e.target.checked)}
              />
              {t(language, 'alertsPaidOnly')}
            </label>
            <input
              type="number"
              min={7}
              max={365}
              aria-label={language === 'en' ? 'Deadline window in days' : 'Ventana de fecha límite en días'}
              value={deadlineWithinDays}
              onChange={(e) => setDeadlineWithinDays(Number(e.target.value))}
              className="w-16 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 tabular-nums"
            />
            <span className="text-slate-500">{t(language, 'alertsDays')}</span>
          </div>
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg font-semibold bg-blue-600 text-white hover:bg-blue-700"
          >
            <Plus className="w-3.5 h-3.5" />
            {t(language, 'alertsCreateBtn')}
          </button>
        </form>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {alerts.map((alert) => {
            const matchedCount = countMatchesForAlert(opportunities, alert);
            return (
              <div
                key={alert.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex items-center justify-between gap-4 text-xs"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <Bell className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                    <span className="font-semibold text-sm text-slate-900 dark:text-slate-100 truncate">
                      {alert.name}
                    </span>
                  </div>
                  <p className="text-slate-500 dark:text-slate-400">
                    {alert.countries.join(', ')} · {alert.modalities.join(', ')} ·{' '}
                    {alert.paidOnly ? t(language, 'alertsPaidOnly') : t(language, 'alertsFilterAll')} ·{' '}
                    <span className="font-mono font-semibold text-slate-700 dark:text-slate-200 tabular-nums">
                      {matchedCount} {t(language, 'alertsMatchesActive')}
                    </span>
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      void onSaveAlert({ ...alert, active: !alert.active }, false)
                    }
                    className={`px-3 py-1.5 rounded-lg font-medium border ${
                      alert.active
                        ? 'border-emerald-600 text-emerald-700 dark:text-emerald-400'
                        : 'border-slate-200 dark:border-slate-700 text-slate-500'
                    }`}
                  >
                    {alert.active ? t(language, 'alertsActive') : t(language, 'alertsPaused')}
                  </button>
                  <button
                    type="button"
                    aria-label={`${t(language, 'trackerDelete')} ${alert.name}`}
                    onClick={() => void onDeleteAlert(alert.id)}
                    className="p-1.5 text-slate-400 hover:text-red-600"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Email Digest & Plans Link Banner */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-600 dark:text-slate-300">
        <div className="space-y-0.5">
          <p className="font-semibold text-slate-900 dark:text-slate-100">
            {isEn
              ? 'Email digests, push reminders & higher AI quotas'
              : 'Resúmenes por correo, recordatorios push y mayores cuotas de IA'}
          </p>
          <p>
            {isEn
              ? 'Configure scheduled Top Matches emails or compare Free, Plus, Pro, and University plans.'
              : 'Configura envíos programados de mejores matches o compara los planes Free, Plus, Pro y University.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {onOpenSettings && (
            <button
              type="button"
              onClick={onOpenSettings}
              className="px-3 py-1.5 rounded-lg font-semibold border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              {isEn ? 'Digest settings' : 'Ajustes de correo'}
            </button>
          )}
          {onOpenPlans && (
            <button
              type="button"
              onClick={onOpenPlans}
              className="px-3 py-1.5 rounded-lg font-semibold bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 hover:opacity-90 whitespace-nowrap"
            >
              {isEn ? 'View plans' : 'Ver planes'}
            </button>
          )}
        </div>
      </section>
    </div>
  );
};
