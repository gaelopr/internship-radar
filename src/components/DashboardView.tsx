import React from 'react';
import {
  ArrowRight,
  Bell,
  CalendarClock,
  CheckCircle2,
  Compass,
  FileText,
  Flame,
  Layers,
  Link2,
  Loader2,
  Mic,
} from 'lucide-react';
import type {
  CareerDna,
  CvVersion,
  InterviewPracticeSession,
  Opportunity,
  SkillLearningPlan,
  TrackedApplication,
} from '../types/radar';
import { evaluateEligibility } from '../utils/eligibilityEngine';
import { calculateOpportunityMatch } from '../utils/matchEngine';
import { analyzeLocalSkillGaps, daysUntilDeadline } from '../utils/opportunityFilter';
import { buildDashboardAnalytics, computeWeeklyActivityStats } from '../utils/dashboardMetrics';
import { isInternshipOpportunity } from '../utils/specificJobsFeed';
import { getEligibilitySummaryLabel, getStatusLabel, t, type AppLanguage } from '../utils/i18n';

import {
  buildDailyTopMatchesDigest,
} from '../utils/pwaAndDigest';
import { parseExternalJobUrl } from '../services/aiService';

interface DashboardViewProps {
  dna: CareerDna;
  opportunities: Opportunity[];
  applications: TrackedApplication[];
  cvVersions?: CvVersion[];
  skillPlans: SkillLearningPlan[];
  interviews: InterviewPracticeSession[];
  weeklyGoalTarget: number;
  onboardingCompleted: boolean;
  language?: AppLanguage;
  overdueFollowUps?: number;
  feedLoading?: boolean;
  liveFeedReady?: boolean;
  watchedCompanies?: string[];
  seenWatchedIds?: Set<string>;
  onUpdateWeeklyGoal: (target: number) => void;
  onNavigate: (tab: string) => void;
  onInspectOpportunity: (opp: Opportunity) => void;
  onSaveOpportunityToPipeline?: (opp: Opportunity, matchScore: number) => Promise<void> | void;
  onOpenDiscoveryForCompany?: (company: string) => void;
  onLoadSampleWorkspace?: () => void;
  onStartOnboarding: () => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  dna,
  opportunities,
  applications,
  cvVersions = [],
  skillPlans: _skillPlans,
  interviews,
  weeklyGoalTarget,
  onboardingCompleted,
  language = 'es',
  overdueFollowUps = 0,
  feedLoading = false,
  liveFeedReady = true,
  watchedCompanies = [],
  seenWatchedIds = new Set<string>(),
  onUpdateWeeklyGoal,
  onNavigate,
  onInspectOpportunity,
  onSaveOpportunityToPipeline,
  onOpenDiscoveryForCompany,
  onLoadSampleWorkspace,
  onStartOnboarding,
}) => {
  const isEn = language === 'en';
  const [quickUrl, setQuickUrl] = React.useState('');
  const [importingUrl, setImportingUrl] = React.useState(false);
  const [importError, setImportError] = React.useState<string | null>(null);
  const [importSuccess, setImportSuccess] = React.useState<string | null>(null);
  const scoredOpportunities = React.useMemo(() => {
    return opportunities
      .filter((opp) => isInternshipOpportunity(opp))
      .map((opp) => ({
        opp,
        match: calculateOpportunityMatch(dna, opp),
        eligibility: evaluateEligibility(dna, opp),
      }))
      .sort((a, b) => {
        if (b.match.score !== a.match.score) return b.match.score - a.match.score;
        return (b.opp.publishedAt || '').localeCompare(a.opp.publishedAt || '');
      });
  }, [dna, opportunities]);

  const topRecommended = scoredOpportunities.slice(0, 5);
  const eligibleCount = scoredOpportunities.filter(
    (item) => item.eligibility.overall !== 'ineligible',
  ).length;

  const activeApplications = applications.filter(
    (a) => !['Rejected', 'Withdrawn'].includes(a.status),
  );
  const upcomingInterviews = applications.filter(
    (a) => a.status === 'Interview' || a.status === 'Assessment',
  );

  const upcomingDeadlines = React.useMemo(() => {
    const fromApps = applications
      .filter((a) => a.deadline)
      .map((a) => ({
        id: a.id,
        title: a.title,
        company: a.company,
        deadline: a.deadline as string,
        days: daysUntilDeadline(a.deadline ?? null),
        origin: 'Pipeline',
      }));
    const fromOpps = topRecommended
      .filter((item) => item.opp.deadline)
      .map((item) => ({
        id: item.opp.id,
        title: item.opp.title,
        company: item.opp.company,
        deadline: item.opp.deadline as string,
        days: daysUntilDeadline(item.opp.deadline),
        origin: 'Radar',
      }));
    const merged = [...fromApps, ...fromOpps].filter(
      (d) => d.days !== null && d.days >= 0,
    );
    const seen = new Set<string>();
    const deduped = merged.filter((item) => {
      const key = item.title.trim().toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    return deduped
      .sort((a, b) => (a.days ?? 999) - (b.days ?? 999))
      .slice(0, 3);
  }, [applications, topRecommended]);

  const gapSummary = React.useMemo(() => {
    const targetOpps = topRecommended.map((x) => x.opp);
    return analyzeLocalSkillGaps(dna, targetOpps);
  }, [dna, topRecommended]);

  const analytics = React.useMemo(
    () => buildDashboardAnalytics({ dna, applications, cvVersions }),
    [dna, applications, cvVersions],
  );

  const weeklyActivity = React.useMemo(
    () => computeWeeklyActivityStats(applications, interviews, new Date(), language),
    [applications, interviews, language],
  );
  const weeklyProgressCount = weeklyActivity.totalThisWeek || analytics.submittedOrBeyondCount + interviews.length;
  const weeklyPct = Math.min(
    100,
    Math.round((weeklyProgressCount / Math.max(1, weeklyGoalTarget)) * 100),
  );
  const maxStageCount = Math.max(
    1,
    ...analytics.stageBuckets.map((b) => b.count),
  );
  const maxDayCount = Math.max(1, ...weeklyActivity.days.map((d) => d.count));

  const watchedCompanyCounts = React.useMemo(() => {
    return watchedCompanies.slice(0, 8).map((companyName) => {
      const lower = companyName.toLowerCase();
      const count = scoredOpportunities.filter((x) =>
        x.opp.company.toLowerCase().includes(lower),
      ).length;
      return { companyName, count };
    });
  }, [watchedCompanies, scoredOpportunities]);

  const showFeedSkeleton = feedLoading && !liveFeedReady;

  const savedOppIds = React.useMemo(
    () => new Set(applications.map((a) => a.opportunityId)),
    [applications],
  );

  const dailyDigest = React.useMemo(
    () =>
      buildDailyTopMatchesDigest({
        dna,
        opportunities,
        watchedCompanies,
        savedOpportunityIds: savedOppIds,
        seenWatchedIds,
        limit: 3,
        language,
      }),
    [dna, opportunities, watchedCompanies, savedOppIds, seenWatchedIds, language],
  );

  async function handleQuickImportUrl(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = quickUrl.trim();
    if (!trimmed) return;
    setImportError(null);
    setImportSuccess(null);
    setImportingUrl(true);
    try {
      const parsed = await parseExternalJobUrl(trimmed);
      const newOpp: Opportunity = {
        id: `ext_${Date.now()}`,
        title: parsed.title || 'Internship',
        company: parsed.company || 'Company',
        country: dna.residenceCountry || 'Global',
        modality: 'hybrid',
        category: 'internship',
        area: dna.targetAreas[0] || 'Software Engineering',
        compensationType: 'unspecified',
        compensationText: '',
        educationLevel: 'undergraduate',
        minExperienceYears: 0,
        internationalEligible: 'unknown',
        sponsorship: 'unknown',
        languages: ['English'],
        duration: '',
        minAge: null,
        requiredSkills: parsed.extractedSkills || [],
        preferredSkills: [],
        specificRequirements: [],
        description: parsed.description || '',
        source: 'Imported URL',
        sourceUrl: trimmed,
        publishedAt: new Date().toISOString().slice(0, 10),
        verifiedAt: new Date().toISOString().slice(0, 10),
        deadline: null,
        availabilityStatus: 'active',
      };
      const match = calculateOpportunityMatch(dna, newOpp);
      if (onSaveOpportunityToPipeline) {
        await onSaveOpportunityToPipeline(newOpp, match.score);
      }
      setQuickUrl('');
      setImportSuccess(
        isEn
          ? `Added "${newOpp.title}" at ${newOpp.company} to your Pipeline.`
          : `Añadimos "${newOpp.title}" en ${newOpp.company} a tu Pipeline.`,
      );
    } catch (err) {
      setImportError(
        err instanceof Error
          ? err.message
          : isEn
            ? 'Could not import that job link.'
            : 'No se pudo importar ese enlace.',
      );
    } finally {
      setImportingUrl(false);
    }
  }

  const interviewAvg = interviews.length
    ? Math.round(interviews.reduce((sum, s) => sum + s.score, 0) / interviews.length)
    : null;

  return (
    <div className="space-y-6">
      {/* Clean Welcome Row */}
      <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-slate-200 dark:border-slate-800">
        <div className="space-y-1">
          <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
            {t(language, 'dashHello')} {dna.fullName.split(' ')[0]}
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 tabular-nums">
            {dna.residenceCountry || 'Global'} ·{' '}
            {showFeedSkeleton
              ? t(language, 'dashSyncingLive')
              : `${scoredOpportunities.length.toLocaleString('en-US')} ${t(language, 'dashActiveOpps')}`}
            {interviewAvg !== null ? ` · ${t(language, 'dashInterviews')} ${interviewAvg}/100` : ''}
            {overdueFollowUps > 0 ? ` · ${overdueFollowUps} ${t(language, 'dashOverdueFollowUps')}` : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('discovery')}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold bg-blue-600 text-white hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0"
          >
            <Compass className="w-4 h-4" />
            {t(language, 'dashExploreBtn')}
          </button>
          <button
            type="button"
            onClick={() => onNavigate('interview')}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
          >
            <Mic className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            {t(language, 'dashInterviewBtn')}
          </button>
          {!onboardingCompleted ? (
            <button
              type="button"
              onClick={onStartOnboarding}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
            >
              {t(language, 'dashCompleteProfile')}
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onNavigate('cv')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
            >
              <FileText className="w-4 h-4" />
              {t(language, 'dashMyCv')}
            </button>
          )}
        </div>
      </section>

      {/* Quick Job URL Import + Daily Top Matches */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-50">
              {isEn ? 'Daily top matches' : 'Mejores vacantes de hoy'}
            </h3>
            <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
              {isEn ? 'Curated by fit & watched' : 'Según tu perfil y seguimiento'}
            </span>
          </div>
          {showFeedSkeleton ? (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {[1, 2, 3].map((n) => (
                <div
                  key={n}
                  className="h-20 rounded-lg bg-slate-100 dark:bg-slate-800/70 animate-pulse"
                />
              ))}
            </div>
          ) : dailyDigest.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {isEn
                ? 'Explore live roles to refresh your daily picks.'
                : 'Explora vacantes activas para actualizar tu resumen diario.'}
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-stretch">
              {dailyDigest.map((pick) => (
                <button
                  key={pick.opportunity.id}
                  type="button"
                  onClick={() => onInspectOpportunity(pick.opportunity)}
                  className="text-left h-full flex flex-col justify-between gap-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-3 hover:border-blue-500 hover:bg-white dark:hover:bg-slate-900 transition-colors"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 truncate">
                        {pick.opportunity.company}
                      </span>
                      <span className="font-mono text-[11px] font-bold text-blue-600 dark:text-blue-400 tabular-nums shrink-0">
                        {pick.matchScore}%
                      </span>
                    </div>
                    <p className="text-xs font-medium text-slate-900 dark:text-slate-100 line-clamp-2 leading-snug">
                      {pick.opportunity.title}
                    </p>
                  </div>
                  <p
                    className={`text-[10px] truncate ${
                      pick.isNewSinceLastVisit
                        ? 'text-emerald-700 dark:text-emerald-400 font-semibold'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {pick.reason}
                  </p>
                </button>
              ))}
            </div>
          )}
        </div>

        <form
          onSubmit={(e) => void handleQuickImportUrl(e)}
          className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col justify-between gap-3"
        >
          <div className="space-y-1">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-50 flex items-center gap-1.5">
              <Link2 className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              {isEn ? 'Quick-import job URL' : 'Importar vacante por URL'}
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {isEn
                ? 'Paste a Greenhouse, Ashby, Lever, or career page link to save directly to your Pipeline.'
                : 'Pega un enlace de Greenhouse, Ashby, Lever o portal oficial para guardarlo en tu Pipeline.'}
            </p>
          </div>
          <div className="space-y-2">
            <div className="flex gap-2">
              <input
                type="url"
                value={quickUrl}
                onChange={(e) => {
                  setQuickUrl(e.target.value);
                  setImportError(null);
                  setImportSuccess(null);
                }}
                placeholder="https://boards.greenhouse.io/..."
                className="flex-1 min-w-0 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
              />
              <button
                type="submit"
                disabled={importingUrl || !quickUrl.trim()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 hover:opacity-90 disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                {importingUrl && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {isEn ? 'Import' : 'Importar'}
              </button>
            </div>
            <p className="font-mono text-[10px] text-slate-400 dark:text-slate-500">
              {isEn
                ? 'Supports: Greenhouse · Ashby · Lever · Workday · Simplify'
                : 'Compatible: Greenhouse · Ashby · Lever · Workday · Simplify'}
            </p>
          </div>
          {importError && (
            <p className="text-[11px] text-red-600 dark:text-red-400">{importError}</p>
          )}
          {importSuccess && (
            <p className="text-[11px] text-emerald-700 dark:text-emerald-400 font-medium">
              {importSuccess}
            </p>
          )}
        </form>
      </section>

      {/* 3-Column KPI Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>{t(language, 'dashCompatTitle')}</span>
            <Compass className="w-4 h-4 text-blue-600 dark:text-blue-400" />
          </div>
          <p className="text-2xl font-bold text-slate-900 dark:text-slate-50 tabular-nums">
            {showFeedSkeleton ? (
              <span className="inline-block h-7 w-16 rounded bg-slate-100 dark:bg-slate-800 animate-pulse align-middle" />
            ) : (
              eligibleCount.toLocaleString('en-US')
            )}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {showFeedSkeleton
              ? t(language, 'dashSyncingLive')
              : `${scoredOpportunities.length.toLocaleString('en-US')} ${t(language, 'dashOfActive')}`}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>{t(language, 'dashPipelineTitle')}</span>
            <Layers className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <p className="text-2xl font-bold text-slate-900 dark:text-slate-50 tabular-nums">
            {activeApplications.length}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {upcomingInterviews.length} {t(language, 'dashInInterview')}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>{t(language, 'dashWeeklyGoal')}</span>
            <select
              aria-label={t(language, 'dashWeeklyGoal')}
              value={weeklyGoalTarget}
              onChange={(e) => onUpdateWeeklyGoal(Number(e.target.value))}
              className="bg-transparent font-mono text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded px-1.5 py-0.5 text-xs"
            >
              {[3, 5, 8, 10, 15].map((n) => (
                <option key={n} value={n} className="bg-white dark:bg-slate-900">
                  {n}{t(language, 'dashPerWeek')}
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-baseline justify-between">
            <p className="text-2xl font-bold text-slate-900 dark:text-slate-50 tabular-nums">
              {weeklyProgressCount}/{weeklyGoalTarget}
            </p>
            <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              Skills {gapSummary.coveragePercent}%
            </span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full bg-blue-600 dark:bg-blue-500 transition-all duration-300"
              style={{ width: `${weeklyPct}%` }}
            />
          </div>
          <div className="flex items-center justify-between gap-2 pt-1 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
            <span className="inline-flex items-center gap-1">
              <Flame className="w-3 h-3 text-amber-500" />
              {weeklyActivity.streakDays}{t(language, 'dashDaysShort')} {t(language, 'dashStreak')}
            </span>
            <span>
              {weeklyActivity.appliedThisWeek} {t(language, 'dashAppliedShort')} · {weeklyActivity.interviewsThisWeek} {t(language, 'dashInterviewsShort')}
            </span>
          </div>
          <div className="flex items-end gap-1 h-7 pt-0.5" aria-label={t(language, 'dashThisWeek')}>
            {weeklyActivity.days.map((day) => (
              <div
                key={day.dateIso}
                title={`${day.dateIso}: ${day.count}`}
                className="flex-1 flex flex-col items-center gap-0.5"
              >
                <div
                  className={`w-full rounded-sm ${
                    day.count > 0 ? 'bg-blue-500 dark:bg-blue-400' : 'bg-slate-100 dark:bg-slate-800'
                  }`}
                  style={{
                    height: day.count > 0 ? `${Math.max(6, Math.round((day.count / maxDayCount) * 18))}px` : '4px',
                  }}
                />
                <span className="text-[9px] text-slate-400 leading-none">{day.label}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Main 2-Column Workspace */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-50">
              {t(language, 'dashRecommended')}
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('discovery')}
              className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0"
            >
              {t(language, 'dashViewAll')} ({scoredOpportunities.length.toLocaleString('en-US')})
            </button>
          </div>

          <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            {showFeedSkeleton ? (
              <div className="p-4 space-y-3">
                {[1, 2, 3, 4].map((n) => (
                  <div
                    key={n}
                    className="h-14 rounded-lg bg-slate-100 dark:bg-slate-800/70 animate-pulse"
                  />
                ))}
              </div>
            ) : topRecommended.length === 0 ? (
              <div className="p-6 text-sm text-slate-500 dark:text-slate-400">
                {t(language, 'dashNoOpps')}
              </div>
            ) : (
              topRecommended.map(({ opp, match, eligibility }) => (
                <div
                  key={opp.id}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-medium text-slate-700 dark:text-slate-300">
                        {opp.company}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{opp.country}</span>
                      <span aria-hidden="true">·</span>
                      <span className="capitalize">{opp.modality}</span>
                    </div>
                    <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {opp.title}
                    </h4>
                    <span
                      className={`block text-xs ${
                        eligibility.overall === 'eligible'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : eligibility.overall === 'ineligible'
                            ? 'text-red-700 dark:text-red-400'
                            : 'text-amber-700 dark:text-amber-400'
                      }`}
                    >
                      {getEligibilitySummaryLabel(language, eligibility)}
                    </span>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <span className="font-mono text-sm font-bold text-slate-900 dark:text-slate-50 tabular-nums">
                      {match.score}%
                    </span>
                    <button
                      type="button"
                      onClick={() => onInspectOpportunity(opp)}
                      className="px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
                    >
                      {t(language, 'dashAnalyze')}
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Right column: Single Clean Summary Card */}
        <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-5">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-50 flex items-center gap-2">
                <CalendarClock className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                {t(language, 'dashDeadlines')}
              </h3>
              <button
                type="button"
                onClick={() => onNavigate('tracker')}
                className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
              >
                {t(language, 'dashOpenPipeline')}
              </button>
            </div>

            {upcomingDeadlines.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {t(language, 'dashNoDeadlines')}
              </p>
            ) : (
              <ul className="space-y-2.5">
                {upcomingDeadlines.map((d) => (
                  <li
                    key={`${d.origin}_${d.id}`}
                    className="flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-slate-800 dark:text-slate-200 truncate">
                        {d.title}
                      </p>
                      <p className="text-slate-500 dark:text-slate-400">{d.company}</p>
                    </div>
                    <span className="font-mono font-semibold text-amber-700 dark:text-amber-400 tabular-nums whitespace-nowrap shrink-0">
                      {d.days === 0 ? t(language, 'dashToday') : `${d.days}d`}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-50 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                {t(language, 'dashNextSteps')}
              </h3>
              <button
                type="button"
                onClick={() => onNavigate('skills')}
                className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
              >
                Skill Gap
              </button>
            </div>

            {applications.length === 0 ? (
              <div className="space-y-2">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {isEn
                    ? 'Your pipeline is clean. Save internships from Discovery or import a link above.'
                    : 'Tu pipeline está vacío y listo. Guarda vacantes desde Empleos o importa un enlace arriba.'}
                </p>
                {onLoadSampleWorkspace && (
                  <button
                    type="button"
                    onClick={onLoadSampleWorkspace}
                    className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
                  >
                    {isEn ? 'Load sample cards' : 'Cargar ejemplos opcionales'}
                  </button>
                )}
              </div>
            ) : (
              applications.slice(0, 2).map((app) => (
                <div key={app.id} className="text-xs flex items-start justify-between gap-2">
                  <p className="text-slate-700 dark:text-slate-300">
                    <span className="font-medium text-slate-900 dark:text-slate-100">{app.company}:</span>{' '}
                    {app.nextAction || t(language, 'dashDefineNext')}
                  </p>
                  <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
                    {getStatusLabel(language, app.status)}
                  </span>
                </div>
              ))
            )}
          </div>

          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-700 dark:text-slate-300">
                {t(language, 'dashPipelineState')}
              </span>
              <span className="font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                {t(language, 'dashProfile')} {analytics.profileCompletenessPct}%
                {analytics.bestCvAtsScore !== null ? ` · CV ${analytics.bestCvAtsScore}%` : ''}
              </span>
            </div>
            <div className="space-y-1.5">
              {analytics.stageBuckets.map((bucket) => {
                const pct =
                  bucket.count === 0
                    ? 0
                    : Math.max(12, Math.round((bucket.count / maxStageCount) * 100));
                return (
                  <div key={bucket.key} className="grid grid-cols-12 items-center gap-2 text-[11px]">
                    <span className="col-span-4 text-slate-600 dark:text-slate-300 truncate">
                      {language === 'en'
                        ? bucket.key === 'prep'
                          ? 'Preparation'
                          : bucket.key === 'applied'
                            ? 'Applied'
                            : bucket.key === 'interview'
                              ? 'Interviews'
                              : bucket.key === 'offer'
                                ? 'Offers'
                                : bucket.label
                        : bucket.label}
                    </span>
                    <div className="col-span-6 h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full bg-blue-600 dark:bg-blue-500 transition-all duration-300"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span className="col-span-2 text-right font-mono font-semibold text-slate-800 dark:text-slate-200 tabular-nums">
                      {bucket.count}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                <Bell className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                {t(language, 'dashWatchedTitle')}
              </h3>
              <button
                type="button"
                onClick={() => onNavigate('discovery')}
                className="text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline"
              >
                {t(language, 'dashExploreBtn')}
              </button>
            </div>
            {watchedCompanyCounts.length === 0 ? (
              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                {t(language, 'dashWatchedEmpty')}
              </p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {watchedCompanyCounts.map(({ companyName, count }) => (
                  <button
                    key={companyName}
                    type="button"
                    onClick={() => {
                      if (onOpenDiscoveryForCompany) {
                        onOpenDiscoveryForCompany(companyName);
                      } else {
                        onNavigate('discovery');
                      }
                    }}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-[11px] font-medium text-slate-800 dark:text-slate-200 hover:border-blue-500 transition-colors tabular-nums"
                  >
                    <span>{companyName}</span>
                    <span className={`font-mono ${count > 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400'}`}>
                      {showFeedSkeleton ? '…' : count}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
};
