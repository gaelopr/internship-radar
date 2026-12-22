import React from 'react';
import {
  Building2,
  Download,
  GraduationCap,
  Plus,
  Search,
  Users,
} from 'lucide-react';
import type {
  CvVersion,
  InterviewPracticeSession,
  TrackedApplication,
} from '../types/radar';
import type { AppLanguage } from '../utils/i18n';
import {
  INITIAL_COMMUNITY_BENCHMARKS,
  aggregateCommunityByCompany,
  readLocalCommunityReports,
  writeLocalCommunityReports,
  type CommunityReport,
} from '../utils/communityData';
import {
  createCommunityReport,
  fetchCommunityReports,
} from '../services/radarStore';
import { trackEvent } from '../utils/telemetry';

interface CommunityHubViewProps {
  isSignedIn: boolean;
  language: AppLanguage;
  applications: TrackedApplication[];
  cvVersions: CvVersion[];
  interviews: InterviewPracticeSession[];
  onOpenPlans?: () => void;
}

export const CommunityHubView: React.FC<CommunityHubViewProps> = ({
  isSignedIn,
  language,
  applications,
  cvVersions,
  interviews,
  onOpenPlans,
}) => {
  const isEn = language === 'en';
  const [subTab, setSubTab] = React.useState<'community' | 'university'>('community');
  const [query, setQuery] = React.useState('');
  const [reports, setReports] = React.useState<CommunityReport[]>(() => {
    const local = readLocalCommunityReports();
    return [...local, ...INITIAL_COMMUNITY_BENCHMARKS];
  });
  const [submitting, setSubmitting] = React.useState(false);
  const [statusMsg, setStatusMsg] = React.useState<string | null>(null);

  // Anonymous submission form state
  const [company, setCompany] = React.useState('');
  const [roleTitle, setRoleTitle] = React.useState('');
  const [country, setCountry] = React.useState('United States');
  const [cycle, setCycle] = React.useState('Summer 2026');
  const [compensationMonthlyUsd, setCompensationMonthlyUsd] = React.useState(4500);
  const [difficulty, setDifficulty] = React.useState<'easy' | 'medium' | 'hard'>('medium');
  const [outcome, setOutcome] = React.useState<'offer' | 'rejected' | 'pending' | 'interviewing'>('interviewing');
  const [responseTimeDays, setResponseTimeDays] = React.useState(12);
  const [interviewStages, setInterviewStages] = React.useState(3);
  const [oaTopicsRaw, setOaTopicsRaw] = React.useState('');
  const [notes, setNotes] = React.useState('');

  React.useEffect(() => {
    if (!isSignedIn) return;
    let active = true;
    fetchCommunityReports(40)
      .then((cloudReports) => {
        if (!active || cloudReports.length === 0) return;
        const local = readLocalCommunityReports();
        const mergedMap = new Map<string, CommunityReport>();
        for (const r of [...cloudReports, ...local, ...INITIAL_COMMUNITY_BENCHMARKS]) {
          mergedMap.set(r.id, r);
        }
        setReports(Array.from(mergedMap.values()));
      })
      .catch(() => {
        // Stay on local + reference benchmarks gracefully when offline
      });
    return () => {
      active = false;
    };
  }, [isSignedIn]);

  const filteredReports = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return reports;
    return reports.filter(
      (r) =>
        r.company.toLowerCase().includes(q) ||
        r.roleTitle.toLowerCase().includes(q) ||
        r.country.toLowerCase().includes(q) ||
        r.oaTopics.some((t) => t.toLowerCase().includes(q)),
    );
  }, [reports, query]);

  const summaries = React.useMemo(
    () => aggregateCommunityByCompany(filteredReports),
    [filteredReports],
  );

  const avgCompAll = React.useMemo(() => {
    const comps = filteredReports.map((r) => r.compensationMonthlyUsd).filter((n) => n > 0);
    return comps.length ? Math.round(comps.reduce((a, b) => a + b, 0) / comps.length) : 0;
  }, [filteredReports]);

  const avgResponseAll = React.useMemo(() => {
    return filteredReports.length
      ? Math.round(
          filteredReports.reduce((a, r) => a + r.responseTimeDays, 0) / filteredReports.length,
        )
      : 0;
  }, [filteredReports]);

  async function handleSubmitReport(e: React.FormEvent) {
    e.preventDefault();
    if (!company.trim() || !roleTitle.trim()) return;
    setSubmitting(true);
    setStatusMsg(null);

    const topics = oaTopicsRaw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 8);

    const newItem: CommunityReport = {
      id: `local_${Date.now()}`,
      company: company.trim(),
      roleTitle: roleTitle.trim(),
      country: country.trim() || 'Global',
      cycle: cycle.trim() || 'Summer 2026',
      compensationMonthlyUsd: Math.max(0, Math.round(Number(compensationMonthlyUsd) || 0)),
      currency: 'USD',
      difficulty,
      outcome,
      responseTimeDays: Math.max(0, Math.round(Number(responseTimeDays) || 0)),
      interviewStages: Math.max(1, Math.min(12, Math.round(Number(interviewStages) || 1))),
      oaTopics: topics,
      notes: notes.trim(),
      visibility: 'public',
      createdAt: new Date().toISOString().slice(0, 10),
    };

    try {
      if (isSignedIn) {
        const cloudId = await createCommunityReport({
          company: newItem.company,
          roleTitle: newItem.roleTitle,
          country: newItem.country,
          cycle: newItem.cycle,
          compensationMonthlyUsd: newItem.compensationMonthlyUsd,
          currency: newItem.currency,
          difficulty: newItem.difficulty,
          outcome: newItem.outcome,
          responseTimeDays: newItem.responseTimeDays,
          interviewStages: newItem.interviewStages,
          oaTopics: newItem.oaTopics,
          notes: newItem.notes,
        });
        if (cloudId) newItem.id = cloudId;
      }
      const nextLocal = [newItem, ...readLocalCommunityReports()];
      writeLocalCommunityReports(nextLocal);
      setReports((prev) => [newItem, ...prev]);
      setCompany('');
      setRoleTitle('');
      setOaTopicsRaw('');
      setNotes('');
      trackEvent('community_report_submitted', { company: newItem.company });
      setStatusMsg(
        isSignedIn
          ? isEn
            ? 'Anonymous report published to the community database.'
            : 'Reporte anónimo publicado en la comunidad.'
          : isEn
            ? 'Report saved locally. Sign in with Google to share it with all candidates.'
            : 'Reporte guardado localmente. Inicia sesión con Google para compartirlo con la comunidad.',
      );
    } catch {
      const nextLocal = [newItem, ...readLocalCommunityReports()];
      writeLocalCommunityReports(nextLocal);
      setReports((prev) => [newItem, ...prev]);
      setStatusMsg(
        isEn
          ? 'Saved locally (cloud sync unavailable right now).'
          : 'Guardado localmente (sincronización no disponible por ahora).',
      );
    } finally {
      setSubmitting(false);
    }
  }

  // Real cohort readiness summary derived from workspace data
  const cohortMetrics = React.useMemo(() => {
    const appliedOrBeyond = applications.filter(
      (a) => a.status !== 'Saved' && a.status !== 'Preparing',
    ).length;
    const interviewing = applications.filter((a) => a.status === 'Interview').length;
    const offers = applications.filter((a) => a.status === 'Offer').length;
    const bestAts = cvVersions.reduce((max, cv) => Math.max(max, Math.round(cv.atsScore || 0)), 0);
    const avgInterview = interviews.length
      ? Math.round(interviews.reduce((sum, s) => sum + (s.score || 0), 0) / interviews.length)
      : 0;
    return {
      totalSaved: applications.length,
      appliedOrBeyond,
      interviewing,
      offers,
      bestAts,
      avgInterview,
      mockCount: interviews.length,
    };
  }, [applications, cvVersions, interviews]);

  function handleExportCohortCsv() {
    const rows = [
      ['Metric', 'Current Workspace', 'Target Benchmark'],
      ['Applications tracked', String(cohortMetrics.totalSaved), '15+'],
      ['Submitted / active', String(cohortMetrics.appliedOrBeyond), '10+'],
      ['Interviews reached', String(cohortMetrics.interviewing), '3+'],
      ['Offers', String(cohortMetrics.offers), '1+'],
      ['Best CV ATS score', `${cohortMetrics.bestAts}%`, '80%+'],
      ['Mock interview average', `${cohortMetrics.avgInterview}%`, '75%+'],
      ['Mock interviews completed', String(cohortMetrics.mockCount), '5+'],
    ];
    const csv = '\uFEFF' + rows.map((r) => r.map((v) => `"${v.replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `internship-radar-cohort-readiness-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
      {/* Header & Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-2xl font-display font-bold text-slate-900 dark:text-slate-50">
            {isEn ? 'Community & Career Center' : 'Comunidad y Universidades'}
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            {isEn
              ? 'Anonymous internship compensation, OA topics, response times, and cohort readiness metrics.'
              : 'Salarios anónimos, temas de OA, tiempos de respuesta y métricas de empleabilidad por cohorte.'}
          </p>
        </div>

        <div className="inline-flex items-center rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 p-0.5 text-xs font-semibold self-start sm:self-auto">
          <button
            type="button"
            aria-pressed={subTab === 'community'}
            onClick={() => setSubTab('community')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md whitespace-nowrap shrink-0 transition-colors ${
              subTab === 'community'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-50 shadow-xs'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            {isEn ? 'Salaries & OAs' : 'Salarios y OAs'}
          </button>
          <button
            type="button"
            aria-pressed={subTab === 'university'}
            onClick={() => setSubTab('university')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md whitespace-nowrap shrink-0 transition-colors ${
              subTab === 'university'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-50 shadow-xs'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            <GraduationCap className="w-3.5 h-3.5" />
            {isEn ? 'University · Career Center' : 'Universidad · Career Center'}
          </button>
        </div>
      </div>

      {subTab === 'community' ? (
        <div className="space-y-6">
          {/* Search & KPI summary */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                aria-label={isEn ? 'Filter community reports' : 'Filtrar reportes'}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={
                  isEn
                    ? 'Search company, role, country, or OA topic…'
                    : 'Buscar empresa, rol, país o tema OA…'
                }
                className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-slate-100"
              />
            </div>

            <div className="flex flex-wrap items-center gap-6 text-xs">
              <div>
                <p className="text-slate-500 dark:text-slate-400">
                  {isEn ? 'Reports shown' : 'Reportes'}
                </p>
                <p className="font-mono text-base font-bold text-slate-900 dark:text-slate-50 tabular-nums">
                  {filteredReports.length}
                </p>
              </div>
              <div>
                <p className="text-slate-500 dark:text-slate-400">
                  {isEn ? 'Avg monthly comp' : 'Comp. mensual prom.'}
                </p>
                <p className="font-mono text-base font-bold text-slate-900 dark:text-slate-50 tabular-nums">
                  ${avgCompAll.toLocaleString()}
                </p>
              </div>
              <div>
                <p className="text-slate-500 dark:text-slate-400">
                  {isEn ? 'Avg response' : 'Respuesta prom.'}
                </p>
                <p className="font-mono text-base font-bold text-slate-900 dark:text-slate-50 tabular-nums">
                  {avgResponseAll}d
                </p>
              </div>
            </div>
          </div>

          <p className="text-xs text-slate-500 dark:text-slate-400">
            {isEn
              ? 'Reference benchmark data + anonymous community submissions. Individual offers vary by country, degree level, and cycle.'
              : 'Datos de referencia + reportes anónimos de la comunidad. Las ofertas reales varían según país, nivel académico y ciclo.'}
          </p>

          {/* Aggregated Company Cards */}
          <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {summaries.map((s) => (
              <article
                key={s.company}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 text-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-slate-50">
                      {s.company}
                    </h3>
                    <p className="text-slate-500 dark:text-slate-400 tabular-nums">
                      {s.reportsCount}{' '}
                      {isEn
                        ? s.reportsCount === 1 ? 'report' : 'reports'
                        : s.reportsCount === 1 ? 'reporte' : 'reportes'}{' '}
                      · {s.avgStages} {isEn ? 'stages avg' : 'etapas prom.'}
                    </p>
                  </div>
                  <p className="font-mono text-sm font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                    ${s.avgMonthlyUsd.toLocaleString()}/{isEn ? 'mo' : 'mes'}
                  </p>
                </div>

                <p className="text-slate-600 dark:text-slate-300 tabular-nums">
                  {isEn ? 'Response' : 'Respuesta'}: {s.avgResponseDays}d ·{' '}
                  {isEn ? 'Offer rate' : 'Tasa de oferta'}: {s.offerRatePct}%
                </p>

                {s.topTopics.length > 0 && (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {isEn ? 'Common OA topics' : 'Temas OA frecuentes'}:{' '}
                    <span className="text-slate-700 dark:text-slate-200 font-medium">
                      {s.topTopics.join(' · ')}
                    </span>
                  </p>
                )}
              </article>
            ))}
          </section>

          {/* Anonymous Report Form */}
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Plus className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-50">
                {isEn
                  ? 'Share an anonymous compensation or OA report'
                  : 'Compartir reporte anónimo de salario u OA'}
              </h3>
            </div>

            {statusMsg && (
              <p
                role="status"
                className="text-xs font-medium text-emerald-700 dark:text-emerald-400"
              >
                {statusMsg}
              </p>
            )}

            <form
              onSubmit={handleSubmitReport}
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs"
            >
              <label className="space-y-1 block">
                <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                  {isEn ? 'Company' : 'Empresa'}
                </span>
                <input
                  type="text"
                  required
                  value={company}
                  onChange={(e) => setCompany(e.target.value)}
                  placeholder={isEn ? 'e.g. Stripe' : 'ej. Stripe'}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </label>
              <label className="space-y-1 block">
                <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                  {isEn ? 'Role title' : 'Rol'}
                </span>
                <input
                  type="text"
                  required
                  value={roleTitle}
                  onChange={(e) => setRoleTitle(e.target.value)}
                  placeholder={isEn ? 'e.g. SWE Intern' : 'ej. SWE Intern'}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </label>
              <label className="space-y-1 block">
                <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                  {isEn ? 'Country' : 'País'}
                </span>
                <input
                  type="text"
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                  placeholder={isEn ? 'Country' : 'País'}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </label>
              <label className="space-y-1 block">
                <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                  {isEn ? 'Cycle' : 'Ciclo'}
                </span>
                <input
                  type="text"
                  value={cycle}
                  onChange={(e) => setCycle(e.target.value)}
                  placeholder="Summer 2026"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </label>
              <label className="space-y-1 block">
                <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                  {isEn ? 'Monthly pay (USD)' : 'Salario mensual (USD)'}
                </span>
                <input
                  type="number"
                  min={0}
                  max={35000}
                  value={compensationMonthlyUsd}
                  onChange={(e) => setCompensationMonthlyUsd(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 tabular-nums"
                />
              </label>
              <label className="space-y-1 block">
                <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                  {isEn ? 'Difficulty' : 'Dificultad'}
                </span>
                <select
                  value={difficulty}
                  onChange={(e) => setDifficulty(e.target.value as 'easy' | 'medium' | 'hard')}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                >
                  <option value="easy">{isEn ? 'Easy' : 'Fácil'}</option>
                  <option value="medium">{isEn ? 'Medium' : 'Media'}</option>
                  <option value="hard">{isEn ? 'Hard' : 'Alta'}</option>
                </select>
              </label>
              <label className="space-y-1 block">
                <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                  {isEn ? 'Outcome' : 'Resultado'}
                </span>
                <select
                  value={outcome}
                  onChange={(e) =>
                    setOutcome(e.target.value as 'offer' | 'rejected' | 'pending' | 'interviewing')
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                >
                  <option value="offer">{isEn ? 'Offer' : 'Oferta'}</option>
                  <option value="interviewing">{isEn ? 'Interviewing' : 'En entrevista'}</option>
                  <option value="pending">{isEn ? 'Pending' : 'Pendiente'}</option>
                  <option value="rejected">{isEn ? 'Rejected' : 'Rechazado'}</option>
                </select>
              </label>
              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-1 block">
                  <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                    {isEn ? 'Reply (days)' : 'Resp. (días)'}
                  </span>
                  <input
                    type="number"
                    min={0}
                    max={365}
                    value={responseTimeDays}
                    onChange={(e) => setResponseTimeDays(Number(e.target.value))}
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 tabular-nums"
                  />
                </label>
                <label className="space-y-1 block">
                  <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                    {isEn ? 'Stages' : 'Etapas'}
                  </span>
                  <input
                    type="number"
                    min={1}
                    max={12}
                    value={interviewStages}
                    onChange={(e) => setInterviewStages(Number(e.target.value))}
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 tabular-nums"
                  />
                </label>
              </div>
              <input
                type="text"
                aria-label={isEn ? 'OA topics comma separated' : 'Temas OA separados por coma'}
                value={oaTopicsRaw}
                onChange={(e) => setOaTopicsRaw(e.target.value)}
                placeholder={
                  isEn
                    ? 'OA topics (e.g. Graphs, SQL, API Design)'
                    : 'Temas OA (ej. Grafos, SQL, APIs)'
                }
                className="sm:col-span-2 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
              <input
                type="text"
                aria-label={isEn ? 'Interview notes' : 'Notas del proceso'}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={
                  isEn
                    ? 'Brief tips (never include personal info)'
                    : 'Consejos breves (sin datos personales)'
                }
                className="sm:col-span-2 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
              <div className="sm:col-span-2 lg:col-span-4 flex justify-end">
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg font-semibold bg-blue-600 text-white hover:bg-blue-700 whitespace-nowrap disabled:opacity-50"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {submitting
                    ? isEn
                      ? 'Publishing…'
                      : 'Publicando…'
                    : isEn
                      ? 'Publish anonymous report'
                      : 'Publicar reporte anónimo'}
                </button>
              </div>
            </form>
          </section>

          {/* Recent Detailed Entries */}
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
            {filteredReports.slice(0, 12).map((r) => (
              <div key={r.id} className="p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-2 text-xs">
                <div className="space-y-1">
                  <p className="font-semibold text-slate-900 dark:text-slate-100">
                    {r.company} · {r.roleTitle}
                  </p>
                  <p className="text-slate-500 dark:text-slate-400">
                    {r.country} · {r.cycle} · {r.difficulty} · {r.outcome} · {r.responseTimeDays}d
                  </p>
                  {r.notes && (
                    <p className="text-slate-600 dark:text-slate-300 max-w-2xl">{r.notes}</p>
                  )}
                </div>
                <div className="text-left sm:text-right shrink-0">
                  <p className="font-mono font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                    ${r.compensationMonthlyUsd.toLocaleString()}/{isEn ? 'mo' : 'mes'}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {r.oaTopics.slice(0, 3).join(' · ')}
                  </p>
                </div>
              </div>
            ))}
          </section>
        </div>
      ) : (
        /* University / Career Center Cohort Readiness Tab */
        <div className="space-y-6">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-50">
                {isEn
                  ? 'Cohort Readiness Snapshot (Workspace Preview)'
                  : 'Resumen de Preparación de Cohorte (Vista previa de tu espacio)'}
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                {isEn
                  ? 'Calculated from real applications, CV ATS scores, and mock interviews in this workspace. Institutional plans aggregate entire graduating cohorts.'
                  : 'Calculado a partir de tus aplicaciones, puntuaciones ATS y simulaciones reales. Los planes universitarios agregan generaciones completas.'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleExportCohortCsv}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                {isEn ? 'Export CSV' : 'Exportar CSV'}
              </button>
              {onOpenPlans && (
                <button
                  type="button"
                  onClick={onOpenPlans}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 hover:opacity-90 whitespace-nowrap"
                >
                  <Building2 className="w-3.5 h-3.5" />
                  {isEn ? 'Request campus pilot' : 'Solicitar piloto'}
                </button>
              )}
            </div>
          </div>

          <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              {
                label: isEn ? 'Active applications' : 'Aplicaciones enviadas',
                value: String(cohortMetrics.appliedOrBeyond),
                target: isEn ? 'Target: 10+' : 'Meta: 10+',
              },
              {
                label: isEn ? 'Best CV ATS score' : 'Mejor ATS de CV',
                value: `${cohortMetrics.bestAts}%`,
                target: isEn ? 'Target: 80%+' : 'Meta: 80%+',
              },
              {
                label: isEn ? 'Mock interviews' : 'Entrevistas simuladas',
                value: String(cohortMetrics.mockCount),
                target: isEn ? 'Target: 5+' : 'Meta: 5+',
              },
              {
                label: isEn ? 'Offers reached' : 'Ofertas obtenidas',
                value: String(cohortMetrics.offers),
                target: isEn ? 'Target: 1+' : 'Meta: 1+',
              },
            ].map((kpi) => (
              <div
                key={kpi.label}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1"
              >
                <p className="text-xs text-slate-500 dark:text-slate-400">{kpi.label}</p>
                <p className="font-mono text-2xl font-bold text-slate-900 dark:text-slate-50 tabular-nums">
                  {kpi.value}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">{kpi.target}</p>
              </div>
            ))}
          </section>

          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 text-xs text-slate-600 dark:text-slate-300 space-y-2">
            <h4 className="text-sm font-bold text-slate-900 dark:text-slate-50">
              {isEn
                ? 'What Career Centers unlock with University licensing'
                : 'Qué incluye la licencia para Career Centers'}
            </h4>
            <p>
              {isEn
                ? 'SSO provisioning for student cohorts · Advisor oversight with anonymized readiness benchmarks · Live ATS internship digest alerts · CSV placement reporting for accreditation reviews.'
                : 'Acceso SSO para cohortes · Panel para orientadores con métricas anonimizadas · Alertas semanales de internships verificados · Exportación CSV para informes de acreditación.'}
            </p>
          </section>
        </div>
      )}
    </div>
  );
};
