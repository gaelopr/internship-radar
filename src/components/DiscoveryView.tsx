import React from 'react';
import {
  BarChart3,
  Bell,
  BellRing,
  Bookmark,
  BookmarkPlus,
  Check,
  ExternalLink,
  FileCheck2,
  Globe,
  LayoutGrid,
  MessageSquare,
  RefreshCw,
  Scale,
  Search,
  SlidersHorizontal,
  Sparkles,
  Table2,
  X,
} from 'lucide-react';
import type {
  CareerDna,
  Opportunity,
  OpportunityCategory,
  OpportunityFilters,
} from '../types/radar';
import { evaluateEligibility } from '../utils/eligibilityEngine';
import { calculateOpportunityMatch } from '../utils/matchEngine';
import { filterActiveOpportunities } from '../utils/opportunityFilter';
import { sanitizeHttpUrl } from '../utils/security';
import { runGroundedWebSearch } from '../services/aiService';
import { SalaryRelocationComparator } from './SalaryRelocationComparator';
import { CompareOpportunitiesModal } from './CompareOpportunitiesModal';
import { CountryCompensationChart } from './CountryCompensationChart';
import { getEligibilitySummaryLabel, t, type AppLanguage } from '../utils/i18n';
import { formatRelativeUpdateTime } from '../utils/applicationKit';
import { isGenericDirectoryListing, isInternshipOpportunity } from '../utils/specificJobsFeed';
import {
  ALL_SECTORS,
  ALL_TERMS,
  SECTOR_LABELS,
  TERM_LABELS,
  inferInternshipSector,
  inferInternshipTerm,
  type InternshipSector,
  type InternshipTerm,
} from '../utils/internshipMeta';
import {
  createFilterPreset,
  loadFilterPresets,
  saveFilterPresets,
  type SavedFilterPreset,
} from '../utils/filterPresets';

interface DiscoveryViewProps {
  dna: CareerDna;
  opportunities: Opportunity[];
  sourcesChecked: string[];
  loading: boolean;
  error: string | null;
  savedOpportunityIds: Set<string>;
  selectedOpportunity: Opportunity | null;
  language?: AppLanguage;
  lastUpdatedAt?: string | null;
  newJobsCount?: number;
  watchedCompanies?: string[];
  initialQuery?: string;
  onClearInitialQuery?: () => void;
  onToggleWatchCompany?: (company: string) => void;
  onDismissNewJobs?: () => void;
  onSelectOpportunity: (opp: Opportunity | null) => void;
  onRefreshFeed: () => void;
  onSaveToTracker: (opp: Opportunity, matchScore: number) => void;
  onOpenCopilot: (opp: Opportunity) => void;
  onOpenGuidedApply?: (opp: Opportunity) => void;
  onOptimizeCvForOpportunity?: (opp: Opportunity) => void;
  onPracticeInterviewForOpportunity?: (opp: Opportunity) => void;
}

const INTERNSHIP_CATEGORY_OPTIONS: Array<{ value: OpportunityCategory | 'all'; label: string }> = [
  { value: 'all', label: 'Todos los internships' },
  { value: 'internship', label: 'Internships' },
  { value: 'remote-internship', label: 'Remote internships' },
  { value: 'research', label: 'Research internships' },
];

const INITIAL_FILTERS: OpportunityFilters = {
  query: '',
  category: 'all',
  country: 'all',
  modality: 'all',
  compensation: 'all',
  salaryRange: 'all',
  relocationSubsidy: 'all',
  deadlineWindow: 'all',
  educationLevel: 'all',
  area: 'all',
  maxExperience: 'all',
  internationalOnly: false,
  sponsorshipOnly: false,
  language: 'all',
  duration: 'all',
  sector: 'all',
  term: 'all',
  watchedOnly: false,
};

const PAGE_SIZE = 30;

export const DiscoveryView: React.FC<DiscoveryViewProps> = ({
  dna,
  opportunities,
  sourcesChecked: _sourcesChecked,
  loading,
  error,
  savedOpportunityIds,
  selectedOpportunity,
  language = 'es',
  lastUpdatedAt = null,
  newJobsCount = 0,
  watchedCompanies = [],
  initialQuery = '',
  onClearInitialQuery,
  onToggleWatchCompany,
  onDismissNewJobs,
  onSelectOpportunity,
  onRefreshFeed,
  onSaveToTracker,
  onOpenCopilot,
  onOpenGuidedApply,
  onOptimizeCvForOpportunity,
  onPracticeInterviewForOpportunity,
}) => {
  const [filters, setFilters] = React.useState<OpportunityFilters>(INITIAL_FILTERS);
  const [sourcePreset, setSourcePreset] = React.useState<
    'all' | 'corporate-ats' | 'global-500' | 'remote-feeds' | 'programs'
  >('all');
  const [globalRankRange, setGlobalRankRange] = React.useState<
    'all' | '1-100' | '101-200' | '201-300' | '301-400' | '401-500'
  >('all');
  const [viewMode, setViewMode] = React.useState<'cards' | 'table'>('cards');
  const [watchInput, setWatchInput] = React.useState('');
  const [showWatchManager, setShowWatchManager] = React.useState(false);
  const [filterPresets, setFilterPresets] = React.useState<SavedFilterPreset[]>(() =>
    loadFilterPresets(),
  );
  const [showPresetForm, setShowPresetForm] = React.useState(false);
  const [presetNameInput, setPresetNameInput] = React.useState('');
  const searchInputRef = React.useRef<HTMLInputElement | null>(null);
  const [visibleCount, setVisibleCount] = React.useState(PAGE_SIZE);
  const [showAdvanced, setShowAdvanced] = React.useState(false);
  const [showCountryChart, setShowCountryChart] = React.useState(false);
  const [showWebSearch, setShowWebSearch] = React.useState(false);
  const [compareIds, setCompareIds] = React.useState<string[]>([]);
  const [compareModalOpen, setCompareModalOpen] = React.useState(false);

  React.useEffect(() => {
    if (initialQuery) {
      setFilters((f) => ({ ...f, query: initialQuery }));
      onClearInitialQuery?.();
    }
  }, [initialQuery, onClearInitialQuery]);

  // "/" keyboard shortcut focuses discovery search input
  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey) return;
      const tag = (e.target as HTMLElement | null)?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
      e.preventDefault();
      searchInputRef.current?.focus();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  function handleSaveCurrentPreset(e: React.FormEvent) {
    e.preventDefault();
    const name = presetNameInput.trim();
    if (!name) return;
    const mappedScope =
      sourcePreset === 'corporate-ats' ? 'tech-ats' : sourcePreset;
    const next = [createFilterPreset(name, filters, mappedScope), ...filterPresets].slice(0, 12);
    setFilterPresets(next);
    saveFilterPresets(next);
    setPresetNameInput('');
    setShowPresetForm(false);
  }

  function handleApplyPreset(preset: SavedFilterPreset) {
    setFilters({ ...INITIAL_FILTERS, ...preset.filters });
    setSourcePreset(preset.scopeTab === 'tech-ats' ? 'corporate-ats' : preset.scopeTab);
    setVisibleCount(PAGE_SIZE);
  }

  function handleDeletePreset(id: string) {
    const next = filterPresets.filter((p) => p.id !== id);
    setFilterPresets(next);
    saveFilterPresets(next);
  }

  const watchedLowerSet = React.useMemo(
    () => new Set(watchedCompanies.map((c) => c.trim().toLowerCase())),
    [watchedCompanies],
  );
  const isWatched = React.useCallback(
    (company: string) => {
      const target = company.trim().toLowerCase();
      if (watchedLowerSet.has(target)) return true;
      for (const w of watchedLowerSet) {
        if (w && target.includes(w)) return true;
      }
      return false;
    },
    [watchedLowerSet],
  );

  // Live grounded web search state
  const [webQuery, setWebQuery] = React.useState('');
  const [webCountry, setWebCountry] = React.useState(dna.residenceCountry || 'Global');
  const [webLoading, setWebLoading] = React.useState(false);
  const [webError, setWebError] = React.useState<string | null>(null);
  const [webResult, setWebResult] = React.useState<{
    summary: string;
    groundedLinks: Array<{ uri: string; title?: string }>;
    verifiedAt: string;
  } | null>(null);

  const uniqueCountries = React.useMemo(() => {
    const counts = new Map<string, number>();
    opportunities.forEach((o) => {
      if (sourcePreset !== 'global-500' && !isInternshipOpportunity(o)) return;
      if (o.country) counts.set(o.country, (counts.get(o.country) || 0) + 1);
    });
    return Array.from(counts.entries())
      .sort((a, b) => {
        if (b[1] !== a[1]) return b[1] - a[1];
        return a[0].localeCompare(b[0]);
      })
      .map(([country]) => country);
  }, [opportunities, sourcePreset]);

  const uniqueAreas = React.useMemo(() => {
    const set = new Set<string>();
    opportunities.forEach((o) => {
      if (o.area) set.add(o.area);
    });
    return Array.from(set).sort();
  }, [opportunities]);

  const activeAdvancedCount = React.useMemo(() => {
    let count = 0;
    if (filters.salaryRange && filters.salaryRange !== 'all') count++;
    if (filters.relocationSubsidy && filters.relocationSubsidy !== 'all') count++;
    if (filters.compensation !== 'all') count++;
    if (filters.deadlineWindow !== 'all') count++;
    if (filters.educationLevel !== 'all') count++;
    if (filters.area !== 'all') count++;
    if (filters.maxExperience !== 'all') count++;
    if (filters.language !== 'all') count++;
    if (filters.duration !== 'all') count++;
    if (filters.internationalOnly) count++;
    if (filters.sponsorshipOnly) count++;
    return count;
  }, [filters]);

  const hasAnyFilter =
    Boolean(filters.query.trim()) ||
    filters.category !== 'all' ||
    filters.country !== 'all' ||
    filters.modality !== 'all' ||
    (filters.sector && filters.sector !== 'all') ||
    (filters.term && filters.term !== 'all') ||
    Boolean(filters.watchedOnly) ||
    sourcePreset !== 'all' ||
    activeAdvancedCount > 0;

  const specificOpportunitiesCount = React.useMemo(
    () => opportunities.filter((o) => isInternshipOpportunity(o)).length,
    [opportunities],
  );

  const filtered = React.useMemo(() => {
    const active = filterActiveOpportunities(opportunities, filters).filter((opp) => {
      if (sourcePreset === 'global-500') {
        if (!opp.globalRank) return false;
        if (globalRankRange === '1-100') return opp.globalRank >= 1 && opp.globalRank <= 100;
        if (globalRankRange === '101-200') return opp.globalRank >= 101 && opp.globalRank <= 200;
        if (globalRankRange === '201-300') return opp.globalRank >= 201 && opp.globalRank <= 300;
        if (globalRankRange === '301-400') return opp.globalRank >= 301 && opp.globalRank <= 400;
        if (globalRankRange === '401-500') return opp.globalRank >= 401 && opp.globalRank <= 500;
        return true;
      }
      if (!isInternshipOpportunity(opp)) return false;
      if (filters.watchedOnly && !isWatched(opp.company)) {
        return false;
      }
      if (sourcePreset === 'corporate-ats') {
        return (
          opp.source.includes('ATS (Greenhouse)') ||
          opp.source.includes('ATS (Ashby)') ||
          opp.source.includes('ATS (Lever)') ||
          opp.source.includes('ATS (SmartRecruiters)') ||
          opp.source.includes('Amazon Jobs') ||
          opp.source.includes('Google Careers') ||
          opp.source.includes('Microsoft Careers') ||
          opp.source.includes('Simplify') ||
          opp.source.includes('Summer 2027 Tracker')
        );
      }
      if (sourcePreset === 'remote-feeds') {
        return opp.modality === 'remote' || opp.category === 'remote-internship';
      }
      return true;
    });
    return active
      .map((opp) => ({
        opp,
        match: calculateOpportunityMatch(dna, opp),
        eligibility: evaluateEligibility(dna, opp),
      }))
      .sort((a, b) => {
        if (sourcePreset === 'global-500') {
          const rankDiff = (a.opp.globalRank ?? 9999) - (b.opp.globalRank ?? 9999);
          if (rankDiff !== 0) return rankDiff;
          // Show individual specific roles before generic corporate directory cards
          const genDiff =
            Number(isGenericDirectoryListing(a.opp)) -
            Number(isGenericDirectoryListing(b.opp));
          if (genDiff !== 0) return genDiff;
        }
        if (b.match.score !== a.match.score) {
          return b.match.score - a.match.score;
        }
        // Tie-break by most recently posted date so fresh internships float up
        return (b.opp.publishedAt || '').localeCompare(a.opp.publishedAt || '');
      });
  }, [opportunities, filters, sourcePreset, globalRankRange, dna, isWatched]);

  React.useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [filters, sourcePreset, globalRankRange]);

  const visibleItems = React.useMemo(
    () => filtered.slice(0, visibleCount),
    [filtered, visibleCount],
  );

  const inspected = selectedOpportunity
    ? {
        opp: selectedOpportunity,
        match: calculateOpportunityMatch(dna, selectedOpportunity),
        eligibility: evaluateEligibility(dna, selectedOpportunity),
      }
    : null;

  const comparedOpportunities = React.useMemo(
    () =>
      compareIds
        .map((id) => opportunities.find((o) => o.id === id))
        .filter((o): o is Opportunity => Boolean(o)),
    [compareIds, opportunities],
  );

  function toggleCompareOpportunity(id: string) {
    setCompareIds((prev) => {
      if (prev.includes(id)) {
        return prev.filter((item) => item !== id);
      }
      if (prev.length >= 3) {
        return [...prev.slice(1), id];
      }
      return [...prev, id];
    });
  }

  async function handleWebSearch(e: React.FormEvent) {
    e.preventDefault();
    if (!webQuery.trim()) return;
    setWebLoading(true);
    setWebError(null);
    try {
      const res = await runGroundedWebSearch(webQuery.trim(), webCountry.trim() || 'Global');
      setWebResult(res);
    } catch (err) {
      setWebError(err instanceof Error ? err.message : 'No se pudo completar la búsqueda web.');
    } finally {
      setWebLoading(false);
    }
  }

  return (
    <div className="space-y-4">
      {/* Compact Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h2 className="text-2xl font-bold text-slate-900 dark:text-slate-50">
            {t(language, 'discoveryTitle')}
          </h2>
          <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {specificOpportunitiesCount.toLocaleString('en-US')} {t(language, 'discoveryActiveCount')}
          </span>
          <span className="text-xs text-slate-400 dark:text-slate-500">
            · {formatRelativeUpdateTime(lastUpdatedAt, language)} · {t(language, 'discoveryAutoUpdateOn')}
          </span>
        </div>
        <button
          type="button"
          onClick={onRefreshFeed}
          disabled={loading}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          {t(language, 'discoveryRefresh')}
        </button>
      </div>

      {newJobsCount > 0 && (
        <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/30 px-4 py-2.5 flex items-center justify-between gap-3 text-xs">
          <span className="font-semibold text-emerald-800 dark:text-emerald-300 tabular-nums">
            +{newJobsCount} {t(language, 'discoveryNewJobsFound')}
          </span>
          {onDismissNewJobs && (
            <button
              type="button"
              onClick={onDismissNewJobs}
              className="text-emerald-700 dark:text-emerald-400 font-medium hover:underline whitespace-nowrap"
            >
              {t(language, 'discoveryDismiss')}
            </button>
          )}
        </div>
      )}

      {/* Unified Unclipped Search & Filter Bar */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 space-y-2.5">
        {/* Row 1: Wide Search + Filters Button */}
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="flex-1 relative min-w-0">
            <label htmlFor="opp-search" className="sr-only">
              Buscar oportunidades
            </label>
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              ref={searchInputRef}
              id="opp-search"
              type="text"
              value={filters.query}
              onChange={(e) => setFilters((f) => ({ ...f, query: e.target.value }))}
              placeholder={t(language, 'discoverySearchPlaceholder')}
              className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div
              role="group"
              aria-label="Cambiar vista"
              className="inline-flex items-center rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-0.5"
            >
              <button
                type="button"
                aria-pressed={viewMode === 'cards'}
                aria-label={t(language, 'discoveryViewCards')}
                onClick={() => setViewMode('cards')}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                  viewMode === 'cards'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-50 shadow-xs'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span className="hidden md:inline">{t(language, 'discoveryViewCards')}</span>
              </button>
              <button
                type="button"
                aria-pressed={viewMode === 'table'}
                aria-label={t(language, 'discoveryViewTable')}
                onClick={() => setViewMode('table')}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                  viewMode === 'table'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-50 shadow-xs'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                <Table2 className="w-3.5 h-3.5" />
                <span className="hidden md:inline">{t(language, 'discoveryViewTable')}</span>
              </button>
            </div>

            <button
              type="button"
              aria-expanded={showAdvanced}
              onClick={() => setShowAdvanced((v) => !v)}
              className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border whitespace-nowrap transition-colors ${
                showAdvanced || activeAdvancedCount > 0
                  ? 'border-blue-600 bg-blue-50 text-blue-700 dark:border-blue-500 dark:bg-blue-950/40 dark:text-blue-300'
                  : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>
                {t(language, 'discoveryFilters')}{activeAdvancedCount > 0 ? ` (${activeAdvancedCount})` : ''}
              </span>
            </button>
          </div>
        </div>

        {/* Row 2: Unclipped Category, Sector, Term, Country, Modality Selects */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
          <div>
            <label htmlFor="filter-category" className="sr-only">
              Categoría
            </label>
            <select
              id="filter-category"
              value={filters.category}
              onChange={(e) =>
                setFilters((f) => ({
                  ...f,
                  category: e.target.value as OpportunityCategory | 'all',
                }))
              }
              className="w-full px-2.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            >
              {INTERNSHIP_CATEGORY_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.value === 'all' ? t(language, 'discoveryAllCategory') : opt.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="filter-sector" className="sr-only">
              Sector
            </label>
            <select
              id="filter-sector"
              value={filters.sector || 'all'}
              onChange={(e) => setFilters((f) => ({ ...f, sector: e.target.value }))}
              className="w-full px-2.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            >
              <option value="all">{t(language, 'discoveryAllSectors')}</option>
              {ALL_SECTORS.map((sec) => (
                <option key={sec} value={sec}>
                  {SECTOR_LABELS[language][sec as InternshipSector]}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="filter-term" className="sr-only">
              Temporada
            </label>
            <select
              id="filter-term"
              value={filters.term || 'all'}
              onChange={(e) => setFilters((f) => ({ ...f, term: e.target.value }))}
              className="w-full px-2.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            >
              <option value="all">{t(language, 'discoveryAllTerms')}</option>
              {ALL_TERMS.map((term) => (
                <option key={term} value={term}>
                  {TERM_LABELS[language][term as InternshipTerm]}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="filter-country" className="sr-only">
              País
            </label>
            <select
              id="filter-country"
              value={filters.country}
              onChange={(e) => setFilters((f) => ({ ...f, country: e.target.value }))}
              className="w-full px-2.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            >
              <option value="all">{t(language, 'discoveryAnyCountry')}</option>
              {uniqueCountries.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="filter-modality" className="sr-only">
              Modalidad
            </label>
            <select
              id="filter-modality"
              value={filters.modality}
              onChange={(e) =>
                setFilters((f) => ({
                  ...f,
                  modality: e.target.value as OpportunityFilters['modality'],
                }))
              }
              className="w-full px-2.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            >
              <option value="all">{t(language, 'discoveryAllModality')}</option>
              <option value="remote">{t(language, 'discoveryRemote')}</option>
              <option value="hybrid">{t(language, 'discoveryHybrid')}</option>
              <option value="onsite">{t(language, 'discoveryOnsite')}</option>
            </select>
          </div>
        </div>

        {/* Collapsible Advanced Filters (including Salary Range & Relocation Subsidy) */}
        {showAdvanced && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs">
            <div>
              <label
                htmlFor="filter-salary-range"
                className="block mb-1 text-slate-500 dark:text-slate-400"
              >
                Rango salarial est. (USD/mes)
              </label>
              <select
                id="filter-salary-range"
                value={filters.salaryRange ?? 'all'}
                onChange={(e) =>
                  setFilters((f) => ({
                    ...f,
                    salaryRange: e.target.value as OpportunityFilters['salaryRange'],
                  }))
                }
                className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 tabular-nums"
              >
                <option value="all">Cualquier rango salarial est.</option>
                <option value="up-to-1500">Hasta $1,500 USD/mes</option>
                <option value="1500-3000">$1,500 – $3,000 USD/mes</option>
                <option value="3000-5000">$3,000 – $5,000 USD/mes</option>
                <option value="5000-plus">+$5,000 USD/mes</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="filter-relocation"
                className="block mb-1 text-slate-500 dark:text-slate-400"
              >
                Subsidio de reubicación est.
              </label>
              <select
                id="filter-relocation"
                value={filters.relocationSubsidy ?? 'all'}
                onChange={(e) =>
                  setFilters((f) => ({
                    ...f,
                    relocationSubsidy: e.target.value as OpportunityFilters['relocationSubsidy'],
                  }))
                }
                className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              >
                <option value="all">Cualquier subsidio o traslado</option>
                <option value="any-physical">Con subsidio de traslado ($300+ USD)</option>
                <option value="high">Subsidio alto ($1,500+ USD / vuelo+vivienda)</option>
                <option value="remote-stipend">Bono de equipo remoto (hasta $600 USD)</option>
              </select>
            </div>

            <div>
              <label htmlFor="filter-comp" className="block mb-1 text-slate-500 dark:text-slate-400">
                Remuneración
              </label>
              <select
                id="filter-comp"
                value={filters.compensation}
                onChange={(e) =>
                  setFilters((f) => ({
                    ...f,
                    compensation: e.target.value as OpportunityFilters['compensation'],
                  }))
                }
                className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              >
                <option value="all">Cualquiera</option>
                <option value="paid">Salario</option>
                <option value="stipend">Estipendio / Beca</option>
                <option value="unpaid">Sin remuneración</option>
              </select>
            </div>

            <div>
              <label htmlFor="filter-deadline" className="block mb-1 text-slate-500 dark:text-slate-400">
                Fecha límite
              </label>
              <select
                id="filter-deadline"
                value={filters.deadlineWindow}
                onChange={(e) =>
                  setFilters((f) => ({
                    ...f,
                    deadlineWindow: e.target.value as OpportunityFilters['deadlineWindow'],
                  }))
                }
                className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              >
                <option value="all">Cualquier fecha activa</option>
                <option value="7d">Próximos 7 días</option>
                <option value="30d">Próximos 30 días</option>
                <option value="90d">Próximos 90 días</option>
              </select>
            </div>

            <div>
              <label htmlFor="filter-edu" className="block mb-1 text-slate-500 dark:text-slate-400">
                Nivel educativo
              </label>
              <select
                id="filter-edu"
                value={filters.educationLevel}
                onChange={(e) =>
                  setFilters((f) => ({
                    ...f,
                    educationLevel: e.target.value as OpportunityFilters['educationLevel'],
                  }))
                }
                className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              >
                <option value="all">Todos los niveles</option>
                <option value="high-school">Secundaria / Bachillerato</option>
                <option value="undergraduate">Universitario (Grado)</option>
                <option value="recent-grad">Recién graduado</option>
                <option value="graduate">Posgrado / Maestría</option>
                <option value="phd">Doctorado</option>
              </select>
            </div>

            <div>
              <label htmlFor="filter-area" className="block mb-1 text-slate-500 dark:text-slate-400">
                Área profesional
              </label>
              <select
                id="filter-area"
                value={filters.area}
                onChange={(e) => setFilters((f) => ({ ...f, area: e.target.value }))}
                className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              >
                <option value="all">Todas las áreas</option>
                {uniqueAreas.map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="filter-exp" className="block mb-1 text-slate-500 dark:text-slate-400">
                Experiencia máxima
              </label>
              <select
                id="filter-exp"
                value={filters.maxExperience}
                onChange={(e) =>
                  setFilters((f) => ({
                    ...f,
                    maxExperience: e.target.value as OpportunityFilters['maxExperience'],
                  }))
                }
                className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              >
                <option value="all">Sin filtro</option>
                <option value="0">0 años (Sin experiencia)</option>
                <option value="1">Hasta 1 año</option>
                <option value="2">Hasta 2 años</option>
              </select>
            </div>

            <div>
              <label htmlFor="filter-lang" className="block mb-1 text-slate-500 dark:text-slate-400">
                Idioma
              </label>
              <input
                id="filter-lang"
                type="text"
                value={filters.language === 'all' ? '' : filters.language}
                onChange={(e) =>
                  setFilters((f) => ({ ...f, language: e.target.value || 'all' }))
                }
                placeholder="Ej. English, Spanish"
                className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label htmlFor="filter-duration" className="block mb-1 text-slate-500 dark:text-slate-400">
                Duración
              </label>
              <input
                id="filter-duration"
                type="text"
                value={filters.duration === 'all' ? '' : filters.duration}
                onChange={(e) =>
                  setFilters((f) => ({ ...f, duration: e.target.value || 'all' }))
                }
                placeholder="Ej. 12 weeks, months"
                className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>

            <div className="sm:col-span-2 lg:col-span-3 flex flex-wrap items-center gap-4 pt-2">
              <label className="inline-flex items-center gap-2 text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={filters.internationalOnly}
                  onChange={(e) =>
                    setFilters((f) => ({ ...f, internationalOnly: e.target.checked }))
                  }
                  className="rounded border-slate-300"
                />
                Elegibilidad internacional
              </label>
              <label className="inline-flex items-center gap-2 text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={filters.sponsorshipOnly}
                  onChange={(e) =>
                    setFilters((f) => ({ ...f, sponsorshipOnly: e.target.checked }))
                  }
                  className="rounded border-slate-300"
                />
                Con sponsorship confirmado
              </label>
            </div>
          </div>
        )}

        {/* Compact Toolbar: Source Presets + Secondary Tool Toggles */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div
            role="group"
            aria-label="Filtrar por tipo de fuente"
            className="flex flex-wrap items-center gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800/80"
          >
            {(
              [
                { id: 'all', label: t(language, 'discoveryAllSources') },
                { id: 'global-500', label: t(language, 'discoveryGlobal500') },
                { id: 'corporate-ats', label: t(language, 'discoveryTechAts') },
                { id: 'remote-feeds', label: t(language, 'discoveryRemoteFeeds') },
              ] as const
            ).map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => setSourcePreset(preset.id)}
                className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  sourcePreset === preset.id
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-50 shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-50'
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>

          {sourcePreset === 'global-500' && (
            <div className="flex items-center gap-2">
              <label htmlFor="global-rank-range" className="text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                Puestos:
              </label>
              <select
                id="global-rank-range"
                value={globalRankRange}
                onChange={(e) =>
                  setGlobalRankRange(
                    e.target.value as 'all' | '1-100' | '101-200' | '201-300' | '301-400' | '401-500',
                  )
                }
                className="px-2.5 py-1 rounded-md text-xs font-mono border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              >
                <option value="all">Todos 1–500</option>
                <option value="1-100">1–100</option>
                <option value="101-200">101–200</option>
                <option value="201-300">201–300</option>
                <option value="301-400">301–400</option>
                <option value="401-500">401–500</option>
              </select>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              aria-pressed={Boolean(filters.watchedOnly)}
              onClick={() =>
                setFilters((f) => ({ ...f, watchedOnly: !f.watchedOnly }))
              }
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium border transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                filters.watchedOnly
                  ? 'border-amber-500 bg-amber-50 text-amber-800 dark:border-amber-500 dark:bg-amber-950/40 dark:text-amber-300'
                  : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <Bell className="w-3.5 h-3.5" />
              {t(language, 'discoveryWatchedOnly')}{watchedCompanies.length > 0 ? ` (${watchedCompanies.length})` : ''}
            </button>

            {onToggleWatchCompany && (
              <button
                type="button"
                aria-expanded={showWatchManager}
                onClick={() => setShowWatchManager((v) => !v)}
                className="px-2 py-1 rounded-md text-xs font-medium border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                {language === 'en' ? '+ Company' : '+ Empresa'}
              </button>
            )}

            <button
              type="button"
              aria-expanded={showPresetForm}
              onClick={() => setShowPresetForm((v) => !v)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              <Bookmark className="w-3 h-3" />
              {t(language, 'discoverySavePreset')}
            </button>

            <button
              type="button"
              aria-pressed={filters.internationalOnly}
              onClick={() =>
                setFilters((f) => ({ ...f, internationalOnly: !f.internationalOnly }))
              }
              className={`px-2.5 py-1 rounded-md text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
                filters.internationalOnly
                  ? 'border-emerald-600 bg-emerald-50 text-emerald-700 dark:border-emerald-500 dark:bg-emerald-950/40 dark:text-emerald-300'
                  : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              {t(language, 'discoveryIntlBtn')}
            </button>

            <button
              type="button"
              aria-pressed={filters.sponsorshipOnly}
              onClick={() =>
                setFilters((f) => ({ ...f, sponsorshipOnly: !f.sponsorshipOnly }))
              }
              className={`px-2.5 py-1 rounded-md text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
                filters.sponsorshipOnly
                  ? 'border-blue-600 bg-blue-50 text-blue-700 dark:border-blue-500 dark:bg-blue-950/40 dark:text-blue-300'
                  : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              {t(language, 'discoveryVisaBtn')}
            </button>

            <button
              type="button"
              aria-expanded={showCountryChart}
              onClick={() => setShowCountryChart((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
                showCountryChart
                  ? 'border-blue-600 bg-blue-50 text-blue-700 dark:border-blue-500 dark:bg-blue-950/40 dark:text-blue-300'
                  : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" />
              {t(language, 'discoverySalaryChart')}
            </button>

            <button
              type="button"
              aria-expanded={showWebSearch}
              onClick={() => setShowWebSearch((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
                showWebSearch
                  ? 'border-blue-600 bg-blue-50 text-blue-700 dark:border-blue-500 dark:bg-blue-950/40 dark:text-blue-300'
                  : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <Globe className="w-3.5 h-3.5" />
              {t(language, 'discoveryWebSearch')}
            </button>

            {hasAnyFilter && (
              <button
                type="button"
                onClick={() => {
                  setFilters(INITIAL_FILTERS);
                  setSourcePreset('all');
                  setGlobalRankRange('all');
                }}
                className="px-2 py-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0"
              >
                {t(language, 'discoveryClear')}
              </button>
            )}
          </div>
        </div>

        {/* Inline Watched Companies Quick Manager (lets user watch OpenAI etc. even at 0 open roles) */}
        {showWatchManager && onToggleWatchCompany && (
          <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center gap-2.5 text-xs">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const clean = watchInput.trim();
                if (!clean) return;
                onToggleWatchCompany(clean);
                setWatchInput('');
              }}
              className="flex items-center gap-2 shrink-0"
            >
              <input
                type="text"
                aria-label={t(language, 'discoveryWatchPlaceholder')}
                value={watchInput}
                onChange={(e) => setWatchInput(e.target.value)}
                placeholder={t(language, 'discoveryWatchPlaceholder')}
                className="w-56 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
              <button
                type="submit"
                disabled={!watchInput.trim()}
                className="px-3 py-1.5 rounded-lg font-semibold bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 disabled:opacity-50"
              >
                {t(language, 'discoveryWatchAdd')}
              </button>
            </form>
            <div className="flex flex-wrap items-center gap-1.5">
              {watchedCompanies.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => onToggleWatchCompany(c)}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 font-medium"
                >
                  <span>{c}</span>
                  <X className="w-3 h-3" />
                </button>
              ))}
              {['OpenAI', 'Google', 'Pinterest'].filter((c) => !watchedLowerSet.has(c.toLowerCase())).map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => onToggleWatchCompany(preset)}
                  className="px-2 py-1 rounded-md border border-dashed border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:border-blue-500 hover:text-blue-600"
                >
                  + {preset}
                </button>
              ))}
            </div>
          </div>
        )}
        {/* Saved Filter Presets Row */}
        {(showPresetForm || filterPresets.length > 0) && (
          <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center gap-2 text-xs">
            {showPresetForm && (
              <form onSubmit={handleSaveCurrentPreset} className="flex items-center gap-2 shrink-0">
                <input
                  type="text"
                  aria-label={t(language, 'discoveryPresetPlaceholder')}
                  value={presetNameInput}
                  onChange={(e) => setPresetNameInput(e.target.value)}
                  placeholder={t(language, 'discoveryPresetPlaceholder')}
                  className="w-56 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
                <button
                  type="submit"
                  disabled={!presetNameInput.trim()}
                  className="px-3 py-1.5 rounded-lg font-semibold bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  {t(language, 'discoveryPresetSaveBtn')}
                </button>
              </form>
            )}
            {filterPresets.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] text-slate-400 mr-1">
                  {t(language, 'discoveryPresetsTitle')}:
                </span>
                {filterPresets.map((preset) => (
                  <span
                    key={preset.id}
                    className="inline-flex items-center rounded-md border border-blue-200 dark:border-blue-800 bg-blue-50/70 dark:bg-blue-950/30 text-blue-700 dark:text-blue-300 overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() => handleApplyPreset(preset)}
                      className="px-2 py-1 font-medium hover:bg-blue-100/70 dark:hover:bg-blue-900/40"
                    >
                      {preset.name}
                    </button>
                    <button
                      type="button"
                      aria-label={`${language === 'en' ? 'Remove preset' : 'Eliminar preset'} ${preset.name}`}
                      onClick={() => handleDeletePreset(preset.id)}
                      className="px-1 py-1 hover:bg-blue-100 dark:hover:bg-blue-900/60"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Collapsible Grounded Web Search */}
      {showWebSearch && (
        <div className="space-y-3">
          <form
            onSubmit={handleWebSearch}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 flex flex-col lg:flex-row lg:items-center gap-2.5"
          >
            <div className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 shrink-0">
              <Globe className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <span>Búsqueda web verificada:</span>
            </div>
            <input
              type="text"
              aria-label="Consulta de búsqueda web verificada"
              value={webQuery}
              onChange={(e) => setWebQuery(e.target.value)}
              placeholder="Ej. data science summer internship o becas ingeniería Europa"
              className="flex-1 px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
            <input
              type="text"
              aria-label="País objetivo para búsqueda web"
              value={webCountry}
              onChange={(e) => setWebCountry(e.target.value)}
              placeholder="País / Global"
              className="w-full lg:w-40 px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
            <button
              type="submit"
              disabled={webLoading || !webQuery.trim()}
              className="px-4 py-2 rounded-lg text-xs font-semibold bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 hover:opacity-90 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              {webLoading ? 'Buscando...' : 'Consultar'}
            </button>
          </form>

          {webError && (
            <div className="rounded-xl border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-950/30 p-3.5 text-xs text-red-700 dark:text-red-300">
              {webError}
            </div>
          )}

          {webResult && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-50">
                  Resultados verificados ({webResult.verifiedAt})
                </h3>
                <button
                  type="button"
                  aria-label="Cerrar resultados web"
                  onClick={() => setWebResult(null)}
                  className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-xs text-slate-700 dark:text-slate-300 whitespace-pre-line leading-relaxed">
                {webResult.summary}
              </p>
              {webResult.groundedLinks.length > 0 && (
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap gap-3">
                  {webResult.groundedLinks.map((link) => {
                    const safeUri = sanitizeHttpUrl(link.uri);
                    if (!safeUri) return null;
                    return (
                      <a
                        key={safeUri}
                        href={safeUri}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
                      >
                        {link.title || safeUri}
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Collapsible Interactive Recharts Country Chart */}
      {showCountryChart && (
        <CountryCompensationChart
          opportunities={opportunities}
          userResidenceCountry={dna.residenceCountry}
          activeCountryFilter={filters.country}
          onFilterByCountry={(countryKey) =>
            setFilters((f) => ({ ...f, country: countryKey }))
          }
        />
      )}

      {error && (
        <div className="rounded-xl border border-amber-200 dark:border-amber-900/50 bg-amber-50 dark:bg-amber-950/30 p-3.5 text-xs text-amber-800 dark:text-amber-300">
          Aviso de carga de feed: {error}. Mostrando programas oficiales verificados.
        </div>
      )}

      {/* Comparison Selection Bar */}
      {comparedOpportunities.length > 0 && (
        <div className="rounded-xl border border-blue-200 dark:border-blue-900/60 bg-white dark:bg-slate-900 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
            <Scale className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
            <span className="font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
              {comparedOpportunities.length}/3 para comparar:
            </span>
            <span className="text-slate-600 dark:text-slate-300 truncate max-w-xl">
              {comparedOpportunities.map((o) => o.title).join(' · ')}
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setCompareIds([])}
              className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              Limpiar
            </button>
            <button
              type="button"
              disabled={comparedOpportunities.length < 2}
              onClick={() => setCompareModalOpen(true)}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 disabled:opacity-50 whitespace-nowrap"
            >
              Comparar ({comparedOpportunities.length})
            </button>
          </div>
        </div>
      )}

      {/* Results + Inspector Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className={`${inspected ? 'lg:col-span-7' : 'lg:col-span-12'} space-y-2.5`}>
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span className="tabular-nums">
              {language === 'en'
                ? `Showing ${Math.min(visibleCount, filtered.length).toLocaleString('en-US')} of ${filtered.length.toLocaleString('en-US')} results`
                : `Mostrando ${Math.min(visibleCount, filtered.length).toLocaleString('en-US')} de ${filtered.length.toLocaleString('en-US')} resultados`}
            </span>
            <span>
              {sourcePreset === 'global-500'
                ? language === 'en'
                  ? 'Sorted by Global 500 rank'
                  : 'Ordenadas por ranking Global 500'
                : language === 'en'
                  ? 'Sorted by match score'
                  : 'Ordenadas por compatibilidad'}
            </span>
          </div>

          {loading && filtered.length === 0 ? (
            <div className="space-y-2.5">
              {[1, 2, 3, 4].map((n) => (
                <div
                  key={n}
                  className="h-24 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 animate-pulse"
                />
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center space-y-3">
              <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                Ninguna oportunidad activa coincide con estos filtros.
              </p>
              <button
                type="button"
                onClick={() => {
                  setFilters(INITIAL_FILTERS);
                  setSourcePreset('all');
                }}
                className="px-4 py-2 rounded-lg text-xs font-semibold bg-blue-600 text-white hover:bg-blue-700"
              >
                Restablecer filtros
              </button>
            </div>
          ) : viewMode === 'table' ? (
            <div className="space-y-2.5">
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
                <table className="w-full table-fixed text-left text-xs min-w-[780px]">
                  <thead className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <tr>
                      <th className="py-2.5 px-2.5 font-semibold w-[17%]">{t(language, 'discoveryColCompany')}</th>
                      <th className="py-2.5 px-2.5 font-semibold w-[31%]">{t(language, 'discoveryColRole')}</th>
                      <th className="py-2.5 px-2.5 font-semibold w-[12%]">{t(language, 'discoveryColCountry')}</th>
                      <th className="py-2.5 px-2.5 font-semibold w-[13%] hidden md:table-cell">{t(language, 'discoveryColSector')}</th>
                      <th className="py-2.5 px-2.5 font-semibold w-[11%] hidden xl:table-cell">{t(language, 'discoveryColTerm')}</th>
                      <th className="py-2.5 px-2 font-semibold text-right w-[6%]">{t(language, 'discoveryColMatch')}</th>
                      <th className="py-2.5 px-2.5 font-semibold text-right w-[104px]">{t(language, 'discoveryColActions')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {visibleItems.map(({ opp, match }) => {
                      const isSaved = savedOpportunityIds.has(opp.id);
                      const watching = isWatched(opp.company);
                      const sector = inferInternshipSector(opp);
                      const term = inferInternshipTerm(opp);
                      return (
                        <tr
                          key={opp.id}
                          className={`hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors ${
                            selectedOpportunity?.id === opp.id ? 'bg-blue-50/50 dark:bg-blue-950/20' : ''
                          }`}
                        >
                          <td className="py-2.5 px-2.5">
                            <div className="flex items-center gap-1.5 min-w-0">
                              {onToggleWatchCompany && (
                                <button
                                  type="button"
                                  aria-label={watching ? `${t(language, 'discoveryWatchingBtn')} ${opp.company}` : `${t(language, 'discoveryWatchBtn')} ${opp.company}`}
                                  onClick={() => onToggleWatchCompany(opp.company)}
                                  className={`p-0.5 rounded shrink-0 transition-colors ${
                                    watching
                                      ? 'text-amber-600 dark:text-amber-400'
                                      : 'text-slate-300 dark:text-slate-600 hover:text-amber-500'
                                  }`}
                                >
                                  {watching ? <BellRing className="w-3.5 h-3.5" /> : <Bell className="w-3.5 h-3.5" />}
                                </button>
                              )}
                              <span className="font-semibold text-slate-900 dark:text-slate-100 truncate">{opp.company}</span>
                            </div>
                          </td>
                          <td className="py-2.5 px-2.5">
                            <button
                              type="button"
                              onClick={() => onSelectOpportunity(opp)}
                              title={opp.title}
                              className="text-left font-medium text-slate-800 dark:text-slate-200 hover:text-blue-600 dark:hover:text-blue-400 truncate block w-full"
                            >
                              {opp.title}
                            </button>
                          </td>
                          <td className="py-2.5 px-2.5 text-slate-600 dark:text-slate-300 truncate">
                            {opp.country}
                          </td>
                          <td className="py-2.5 px-2.5 text-slate-500 dark:text-slate-400 truncate hidden md:table-cell">
                            {SECTOR_LABELS[language][sector]}
                          </td>
                          <td className="py-2.5 px-2.5 text-slate-500 dark:text-slate-400 truncate hidden xl:table-cell">
                            {TERM_LABELS[language][term]}
                          </td>
                          <td className="py-2.5 px-2 text-right font-mono font-bold tabular-nums text-slate-900 dark:text-slate-50 whitespace-nowrap">
                            {match.score}%
                          </td>
                          <td className="py-2.5 px-2.5 text-right whitespace-nowrap w-[104px]">
                            <div className="inline-flex items-center justify-end gap-1">
                              <button
                                type="button"
                                disabled={isSaved}
                                title={isSaved ? 'Guardado' : 'Guardar en Pipeline'}
                                onClick={() => onSaveToTracker(opp, match.score)}
                                className="p-1.5 rounded text-[11px] font-medium border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:text-emerald-600 disabled:border-emerald-200"
                              >
                                {isSaved ? <Check className="w-3 h-3" /> : <BookmarkPlus className="w-3 h-3" />}
                              </button>
                              {onOpenGuidedApply && (
                                <button
                                  type="button"
                                  onClick={() => onOpenGuidedApply(opp)}
                                  className="px-2 py-1 rounded text-[11px] font-semibold bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 hover:opacity-90"
                                >
                                  {t(language, 'discoveryApplyBtn')}
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {visibleCount < filtered.length && (
                <div className="pt-2 flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
                    className="px-5 py-2.5 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors tabular-nums"
                  >
                    Cargar {Math.min(PAGE_SIZE, filtered.length - visibleCount)} más (
                    {(filtered.length - visibleCount).toLocaleString('en-US')} restantes)
                  </button>
                  {filtered.length - visibleCount > 100 && (
                    <button
                      type="button"
                      onClick={() => setVisibleCount((prev) => prev + 100)}
                      className="px-4 py-2.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors tabular-nums"
                    >
                      Cargar 100 más
                    </button>
                  )}
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-2.5">
              {visibleItems.map(({ opp, match, eligibility }) => {
                const isSelected = selectedOpportunity?.id === opp.id;
                const isSaved = savedOpportunityIds.has(opp.id);
                const watching = isWatched(opp.company);
                const remainingActions = filtered.length - visibleCount;
                void remainingActions;
                return (
                  <article
                    key={opp.id}
                    className={`rounded-xl border p-4 bg-white dark:bg-slate-900 transition-colors ${
                      isSelected
                        ? 'border-blue-600 dark:border-blue-500'
                        : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
                          {typeof opp.globalRank === 'number' && (
                            <span className="font-mono font-semibold text-blue-700 dark:text-blue-400 tabular-nums">
                              #{opp.globalRank}
                            </span>
                          )}
                          <span className="font-semibold text-slate-800 dark:text-slate-200">
                            {opp.company}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {opp.city && !opp.city.toLowerCase().includes(opp.country.toLowerCase())
                              ? `${opp.city}, ${opp.country}`
                              : opp.city || opp.country}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="capitalize">{opp.modality}</span>
                          <span aria-hidden="true">·</span>
                          <span>{opp.source}</span>
                        </div>

                        <h3 className="text-base font-semibold text-slate-900 dark:text-slate-50">
                          <button
                            type="button"
                            onClick={() => onSelectOpportunity(opp)}
                            className="text-left hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
                          >
                            {opp.title}
                          </button>
                        </h3>

                        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
                          <span
                            className={
                              eligibility.overall === 'eligible'
                                ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                                : eligibility.overall === 'ineligible'
                                  ? 'text-red-700 dark:text-red-400 font-medium'
                                  : 'text-amber-700 dark:text-amber-400 font-medium'
                            }
                          >
                            {language === 'en' ? 'Eligibility' : 'Elegibilidad'}: {getEligibilitySummaryLabel(language, eligibility)}
                          </span>
                          {/[$£€]\s*\d/.test(opp.compensationText || '') && (
                            <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
                              {opp.compensationText}
                            </span>
                          )}
                          {opp.publishedAt && (
                            <span className="tabular-nums text-slate-500 dark:text-slate-400">
                              {language === 'en' ? 'Posted' : 'Publicada'}: {opp.publishedAt}
                            </span>
                          )}
                          {opp.duration &&
                            !/^(n\/a|none|unknown|-)$/i.test(opp.duration.trim()) &&
                            !opp.duration.includes('típico') &&
                            opp.duration !== 'Internships & Graduate Programs' && (
                              <span className="text-slate-600 dark:text-slate-300">
                                {opp.duration}
                              </span>
                            )}
                          {opp.deadline && (
                            <span className="tabular-nums text-slate-600 dark:text-slate-300">
                              {t(language, 'trackerDeadline')}: {opp.deadline}
                            </span>
                          )}
                          {opp.sponsorship === 'yes' && (
                            <span className="text-blue-700 dark:text-blue-400 font-medium">
                              {t(language, 'discoveryVisaConfirmed')}
                            </span>
                          )}
                          {opp.internationalEligible === 'yes' && (
                            <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                              {t(language, 'discoveryIntlConfirmed')}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-col items-start sm:items-end justify-between gap-2 shrink-0 pt-1 sm:pt-0">
                        <div className="text-left sm:text-right flex sm:block items-baseline gap-1.5">
                          <span className="font-mono text-base font-bold text-slate-900 dark:text-slate-50 tabular-nums">
                            {match.score}%
                          </span>
                          <span className="text-[11px] text-slate-500 dark:text-slate-400 sm:block">
                            Match
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          {onToggleWatchCompany && (
                            <button
                              type="button"
                              aria-pressed={watching}
                              aria-label={watching ? `${t(language, 'discoveryWatchingBtn')} ${opp.company}` : `${t(language, 'discoveryWatchBtn')} ${opp.company}`}
                              onClick={() => onToggleWatchCompany(opp.company)}
                              className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-medium border whitespace-nowrap transition-colors ${
                                watching
                                  ? 'border-amber-400 bg-amber-50 text-amber-800 dark:border-amber-600 dark:bg-amber-950/40 dark:text-amber-300'
                                  : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                              }`}
                            >
                              {watching ? <BellRing className="w-3.5 h-3.5" /> : <Bell className="w-3.5 h-3.5" />}
                            </button>
                          )}
                          <button
                            type="button"
                            aria-pressed={compareIds.includes(opp.id)}
                            aria-label={
                              compareIds.includes(opp.id)
                                ? `Quitar ${opp.title} de comparar`
                                : `Comparar ${opp.title}`
                            }
                            onClick={() => toggleCompareOpportunity(opp.id)}
                            className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border whitespace-nowrap transition-colors ${
                              compareIds.includes(opp.id)
                                ? 'border-blue-600 bg-blue-50 text-blue-700 dark:border-blue-500 dark:bg-blue-950/40 dark:text-blue-300'
                                : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                            }`}
                          >
                            {compareIds.includes(opp.id) ? 'Comparando' : 'Comparar'}
                          </button>
                          <button
                            type="button"
                            onClick={() => onSelectOpportunity(opp)}
                            className="px-2.5 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                          >
                            Detalles
                          </button>
                          <button
                            type="button"
                            onClick={() => onSaveToTracker(opp, match.score)}
                            disabled={isSaved}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-blue-600 text-white hover:bg-blue-700 disabled:bg-emerald-600 whitespace-nowrap"
                          >
                            {isSaved ? (
                              <>
                                <Check className="w-3.5 h-3.5" />
                                Guardada
                              </>
                            ) : (
                              <>
                                <BookmarkPlus className="w-3.5 h-3.5" />
                                Guardar
                              </>
                            )}
                          </button>
                          {(() => {
                            if (onOpenGuidedApply) {
                              return (
                                <button
                                  type="button"
                                  aria-label={`${t(language, 'applyTitle')} — ${opp.title}`}
                                  onClick={() => onOpenGuidedApply(opp)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 hover:opacity-90 whitespace-nowrap"
                                >
                                  {t(language, 'discoveryApplyBtn')}
                                  <ExternalLink className="w-3 h-3" />
                                </button>
                              );
                            }
                            const safeCardUrl = sanitizeHttpUrl(opp.sourceUrl);
                            return safeCardUrl ? (
                              <a
                                href={safeCardUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                aria-label={`Aplicar en portal oficial para ${opp.title}`}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 hover:opacity-90 whitespace-nowrap"
                              >
                                {t(language, 'discoveryApplyBtn')}
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            ) : (
                              <span className="text-[11px] text-slate-400 px-2">No válido</span>
                            );
                          })()}
                        </div>
                      </div>
                    </div>

                    <SalaryRelocationComparator
                      opportunity={opp}
                      userResidenceCountry={dna.residenceCountry}
                    />
                  </article>
                );
              })}

              {visibleCount < filtered.length && (
                <div className="pt-2 flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
                    className="px-5 py-2.5 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors tabular-nums"
                  >
                    Cargar {Math.min(PAGE_SIZE, filtered.length - visibleCount)} más (
                    {(filtered.length - visibleCount).toLocaleString('en-US')} restantes)
                  </button>
                  {filtered.length - visibleCount > 100 && (
                    <button
                      type="button"
                      onClick={() => setVisibleCount((prev) => prev + 100)}
                      className="px-4 py-2.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors tabular-nums"
                    >
                      Cargar 100 más
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Eligibility & Match Inspector Panel */}
        {inspected && (
          <aside className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-5 lg:sticky lg:top-20 lg:max-h-[calc(100vh-6rem)] lg:overflow-y-auto">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {inspected.opp.company} · {inspected.opp.source}
                </p>
                <h3 className="text-lg font-bold text-slate-900 dark:text-slate-50 mt-0.5">
                  {inspected.opp.title}
                </h3>
              </div>
              <button
                type="button"
                aria-label="Cerrar inspector de oportunidad"
                onClick={() => onSelectOpportunity(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {inspected.opp.description && (
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed line-clamp-4">
                {inspected.opp.description}
              </p>
            )}

            {/* Source & Verification Metadata */}
            <div className="text-xs text-slate-600 dark:text-slate-300 space-y-1.5 pb-4 border-b border-slate-100 dark:border-slate-800">
              <div className="flex justify-between">
                <span className="text-slate-500 dark:text-slate-400">Publicación:</span>
                <span className="font-mono tabular-nums">
                  {inspected.opp.publishedAt ?? 'No disponible'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500 dark:text-slate-400">Última verificación:</span>
                <span className="font-mono tabular-nums">{inspected.opp.verifiedAt}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500 dark:text-slate-400">Fecha límite:</span>
                <span className="font-mono tabular-nums">
                  {inspected.opp.deadline ?? 'No especificada / continua'}
                </span>
              </div>
              <div className="flex justify-between items-center pt-1">
                <span className="text-slate-500 dark:text-slate-400">Enlace oficial:</span>
                {(() => {
                  const safeInspectorUrl = sanitizeHttpUrl(inspected.opp.sourceUrl);
                  return safeInspectorUrl ? (
                    <a
                      href={safeInspectorUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-medium text-blue-600 dark:text-blue-400 hover:underline"
                    >
                      Abrir convocatoria original
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  ) : (
                    <span className="text-slate-400">Enlace no verificable</span>
                  );
                })()}
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex flex-wrap gap-2">
              {onOpenGuidedApply && (
                <button
                  type="button"
                  onClick={() => onOpenGuidedApply(inspected.opp)}
                  className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-xs font-semibold bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 hover:opacity-90 whitespace-nowrap"
                >
                  <ExternalLink className="w-4 h-4" />
                  {t(language, 'applyTitle')}
                </button>
              )}
              <button
                type="button"
                onClick={() => onOpenCopilot(inspected.opp)}
                className="inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-lg text-xs font-semibold bg-blue-600 text-white hover:bg-blue-700 whitespace-nowrap"
              >
                <Sparkles className="w-4 h-4" />
                Copilot
              </button>
              {onOptimizeCvForOpportunity && (
                <button
                  type="button"
                  onClick={() => onOptimizeCvForOpportunity(inspected.opp)}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-lg text-xs font-semibold border border-blue-200 dark:border-blue-800 bg-blue-50/70 dark:bg-blue-950/30 text-blue-800 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/40 whitespace-nowrap"
                >
                  <FileCheck2 className="w-4 h-4" />
                  Optimizar CV (ATS)
                </button>
              )}
              {onPracticeInterviewForOpportunity && (
                <button
                  type="button"
                  onClick={() => onPracticeInterviewForOpportunity(inspected.opp)}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                >
                  <MessageSquare className="w-4 h-4" />
                  Practicar entrevista
                </button>
              )}
              <button
                type="button"
                onClick={() => onSaveToTracker(inspected.opp, inspected.match.score)}
                disabled={savedOpportunityIds.has(inspected.opp.id)}
                className="px-4 py-2.5 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap"
              >
                {savedOpportunityIds.has(inspected.opp.id) ? 'En Tracker' : 'Guardar en Tracker'}
              </button>
            </div>

            {/* Eligibility Engine Breakdown */}
            <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-50">
                  Eligibility Engine
                </h4>
                <span className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                  {inspected.eligibility.counts.cumple} cumple · {inspected.eligibility.counts.noCumple} no cumple
                </span>
              </div>

              <div className="space-y-2.5">
                {inspected.eligibility.criteria.map((c) => (
                  <div
                    key={c.key}
                    className="text-xs pb-2 border-b last:border-b-0 border-slate-100 dark:border-slate-800"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-slate-800 dark:text-slate-200">
                        {c.label}
                      </span>
                      <span
                        className={`font-semibold whitespace-nowrap ${
                          c.status === 'Cumple'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : c.status === 'No cumple'
                              ? 'text-red-700 dark:text-red-400'
                              : c.status === 'Necesita verificación'
                                ? 'text-amber-700 dark:text-amber-400'
                                : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {c.status}
                      </span>
                    </div>
                    <p className="text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                      {c.reason}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            {/* Explainable Match Breakdown */}
            <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-50">
                  Opportunity Match ({inspected.match.score}%)
                </h4>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                {inspected.match.disclaimer}
              </p>

              <div className="space-y-2">
                {inspected.match.factors.map((f) => (
                  <div key={f.key} className="text-xs space-y-1">
                    <div className="flex justify-between">
                      <span className="text-slate-700 dark:text-slate-300 font-medium">
                        {f.label}
                      </span>
                      <span className="font-mono text-slate-900 dark:text-slate-100 tabular-nums">
                        {f.score}/{f.maxScore}
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full bg-blue-600 dark:bg-blue-500"
                        style={{ width: `${Math.round((f.score / f.maxScore) * 100)}%` }}
                      />
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">{f.detail}</p>
                  </div>
                ))}
              </div>
            </div>
          </aside>
        )}
      </div>

      {compareModalOpen && (
        <CompareOpportunitiesModal
          dna={dna}
          opportunities={comparedOpportunities}
          savedOpportunityIds={savedOpportunityIds}
          language={language}
          onRemoveOpportunity={(id) =>
            setCompareIds((prev) => prev.filter((item) => item !== id))
          }
          onSaveToTracker={onSaveToTracker}
          onOpenCopilot={onOpenCopilot}
          onClose={() => setCompareModalOpen(false)}
        />
      )}
    </div>
  );
};
