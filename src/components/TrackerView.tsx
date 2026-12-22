import React from 'react';
import {
  Calendar,
  CalendarPlus,
  ChevronLeft,
  ChevronRight,
  Columns3,
  Download,
  ExternalLink,
  FileCheck2,
  FileText,
  GripVertical,
  List,
  Mail,
  MessageSquare,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type {
  ApplicationStatus,
  CvVersion,
  TrackedApplication,
} from '../types/radar';
import { APPLICATION_STATUSES } from '../types/radar';
import { sanitizeHttpUrl } from '../utils/security';
import {
  computePipelineAnalytics,
  getFollowUpState,
} from '../utils/pipelineAnalytics';
import {
  buildApplicationsCsv,
  buildBatchCalendarIcs,
  buildMonthCalendarGrid,
} from '../utils/pipelineExports';
import {
  buildFollowUpMailtoUrl,
  extractEmailFromContactString,
} from '../utils/contactLookup';
import { ContactEmailFinder } from './ContactEmailFinder';
import { OutreachSequencePanel } from './OutreachSequencePanel';
import {
  parseOutreachLogFromNotes,
  serializeOutreachLogIntoNotes,
} from '../utils/outreachSequences';
import {
  getStatusLabel,
  t,
  type AppLanguage,
} from '../utils/i18n';

interface TrackerViewProps {
  uid: string;
  applications: TrackedApplication[];
  cvVersions?: CvVersion[];
  candidateName?: string;
  candidateHeadline?: string;
  candidateSkills?: string[];
  language?: AppLanguage;
  onSaveApplication: (app: TrackedApplication, isCreate: boolean) => Promise<void> | void;
  onDeleteApplication: (id: string) => Promise<void> | void;
  onLoadSampleWorkspace?: () => void;
  onOpenCvVersion?: (cvId: string) => void;
  onOpenGuidedApply?: (app: TrackedApplication) => void;
  onOptimizeCvFromApp?: (app: TrackedApplication) => void;
  onPracticeInterviewFromApp?: (app: TrackedApplication) => void;
}

export const TrackerView: React.FC<TrackerViewProps> = ({
  uid,
  applications,
  cvVersions = [],
  candidateName,
  candidateHeadline,
  candidateSkills = [],
  language = 'es',
  onSaveApplication,
  onDeleteApplication,
  onLoadSampleWorkspace,
  onOpenCvVersion,
  onOpenGuidedApply,
  onOptimizeCvFromApp,
  onPracticeInterviewFromApp,
}) => {
  const [viewMode, setViewMode] = React.useState<'kanban' | 'calendar'>('kanban');
  const [editing, setEditing] = React.useState<TrackedApplication | null>(null);
  const [showNewForm, setShowNewForm] = React.useState(false);
  const [newTitle, setNewTitle] = React.useState('');
  const [newCompany, setNewCompany] = React.useState('');
  const [newUrl, setNewUrl] = React.useState('');
  const [newDeadline, setNewDeadline] = React.useState('');
  const [newCvId, setNewCvId] = React.useState('');
  const [formError, setFormError] = React.useState<string | null>(null);
  const [searchQuery, setSearchQuery] = React.useState('');
  const [stageScope, setStageScope] = React.useState<
    'all' | 'active' | 'with-deadline' | 'overdue'
  >('all');
  const [draggedAppId, setDraggedAppId] = React.useState<string | null>(null);
  const [dragOverStage, setDragOverStage] = React.useState<ApplicationStatus | null>(null);
  const [calendarLayout, setCalendarLayout] = React.useState<'month' | 'list'>('month');
  const [calendarMonth, setCalendarMonth] = React.useState(() => {
    const now = new Date();
    return { year: now.getUTCFullYear(), monthIndex: now.getUTCMonth() };
  });
  const [selectedDayIso, setSelectedDayIso] = React.useState<string>(
    () => new Date().toISOString().slice(0, 10),
  );
  const [exportFeedback, setExportFeedback] = React.useState<string | null>(null);
  const [hideEmptyColumns, setHideEmptyColumns] = React.useState(false);

  React.useEffect(() => {
    if (!editing) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setEditing(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [editing]);

  const cvMap = React.useMemo(() => {
    const map = new Map<string, CvVersion>();
    for (const cv of cvVersions) map.set(cv.id, cv);
    return map;
  }, [cvVersions]);

  async function handleMoveStatus(app: TrackedApplication, nextStatus: ApplicationStatus) {
    if (app.status === nextStatus) return;
    const today = new Date().toISOString().slice(0, 10);
    await onSaveApplication(
      {
        ...app,
        status: nextStatus,
        appliedDate:
          nextStatus === 'Applied' && !app.appliedDate ? today : app.appliedDate,
      },
      false,
    );
  }

  async function handleCreateManual(e: React.FormEvent) {
    e.preventDefault();
    if (!newTitle.trim() || !newCompany.trim()) return;
    setFormError(null);

    let validatedUrl = 'https://example.com';
    if (newUrl.trim()) {
      const parsed = sanitizeHttpUrl(newUrl.trim());
      if (!parsed) {
        setFormError(t(language, 'trackerInvalidUrl'));
        return;
      }
      validatedUrl = parsed;
    }

    const item: TrackedApplication = {
      id: `app_${Date.now()}`,
      uid,
      opportunityId: `manual_${Date.now()}`,
      title: newTitle.trim(),
      company: newCompany.trim(),
      source: 'Manual entry',
      sourceUrl: validatedUrl,
      status: 'Saved',
      deadline: newDeadline || undefined,
      linkedCvVersionId: newCvId || undefined,
      documentsUsed: newCvId && cvMap.get(newCvId) ? [cvMap.get(newCvId)!.name] : [],
      nextAction:
        language === 'en'
          ? 'Review requirements and tailor CV'
          : 'Revisar requisitos y adaptar CV',
      notes: '',
      copilotApproved: false,
      matchScore: 70,
    };
    await onSaveApplication(item, true);
    setNewTitle('');
    setNewCompany('');
    setNewUrl('');
    setNewDeadline('');
    setNewCvId('');
    setShowNewForm(false);
  }

  const filteredApplications = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return applications.filter((a) => {
      if (stageScope === 'active' && ['Rejected', 'Withdrawn'].includes(a.status)) {
        return false;
      }
      if (stageScope === 'with-deadline' && !a.deadline && !a.followUpDate) {
        return false;
      }
      if (stageScope === 'overdue') {
        const fu = getFollowUpState(a);
        if (fu.state !== 'overdue' && fu.state !== 'auto-reminder') return false;
      }
      if (!q) return true;
      return (
        a.title.toLowerCase().includes(q) ||
        a.company.toLowerCase().includes(q) ||
        (a.nextAction ?? '').toLowerCase().includes(q)
      );
    });
  }, [applications, searchQuery, stageScope]);

  const calendarEntries = React.useMemo(() => {
    const entries: Array<{
      key: string;
      date: string;
      kind: 'deadline' | 'followup';
      app: TrackedApplication;
    }> = [];
    for (const app of filteredApplications) {
      if (app.deadline) {
        entries.push({ key: `dl_${app.id}`, date: app.deadline, kind: 'deadline', app });
      }
      if (app.followUpDate) {
        entries.push({ key: `fu_${app.id}`, date: app.followUpDate, kind: 'followup', app });
      }
    }
    return entries.sort((a, b) => a.date.localeCompare(b.date));
  }, [filteredApplications]);

  const analytics = React.useMemo(
    () => computePipelineAnalytics(applications),
    [applications],
  );

  function handleDropOnStage(e: React.DragEvent, stage: ApplicationStatus) {
    e.preventDefault();
    setDragOverStage(null);
    const id = draggedAppId || e.dataTransfer.getData('text/plain');
    setDraggedAppId(null);
    if (!id) return;
    const found = applications.find((a) => a.id === id);
    if (found && found.status !== stage) {
      void handleMoveStatus(found, stage);
    }
  }

  function triggerDownload(content: string, mime: string, filename: string) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function handleExportCsv() {
    const csv = buildApplicationsCsv(filteredApplications, language);
    triggerDownload(csv, 'text/csv;charset=utf-8', `internship-pipeline-${new Date().toISOString().slice(0, 10)}.csv`);
    setExportFeedback(language === 'en' ? 'CSV downloaded' : 'CSV descargado');
    window.setTimeout(() => setExportFeedback(null), 2200);
  }

  function handleExportBatchIcs() {
    const { ics, eventCount } = buildBatchCalendarIcs(filteredApplications, language);
    if (eventCount === 0) {
      setExportFeedback(language === 'en' ? 'No dates to export' : 'Sin fechas para exportar');
      window.setTimeout(() => setExportFeedback(null), 2200);
      return;
    }
    triggerDownload(ics, 'text/calendar;charset=utf-8', 'internship-radar-deadlines.ics');
    setExportFeedback(
      language === 'en' ? `${eventCount} events exported` : `${eventCount} fechas exportadas`,
    );
    window.setTimeout(() => setExportFeedback(null), 2200);
  }

  const eventsByDay = React.useMemo(() => {
    const map = new Map<string, typeof calendarEntries>();
    for (const entry of calendarEntries) {
      const key = entry.date.slice(0, 10);
      const list = map.get(key) || [];
      list.push(entry);
      map.set(key, list);
    }
    return map;
  }, [calendarEntries]);

  const monthCells = React.useMemo(
    () => buildMonthCalendarGrid(calendarMonth.year, calendarMonth.monthIndex),
    [calendarMonth.monthIndex, calendarMonth.year],
  );

  const monthLabel = React.useMemo(() => {
    const d = new Date(Date.UTC(calendarMonth.year, calendarMonth.monthIndex, 15));
    return d.toLocaleDateString(language === 'en' ? 'en-US' : 'es-MX', {
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    });
  }, [calendarMonth.monthIndex, calendarMonth.year, language]);

  const weekDayHeaders =
    language === 'en'
      ? ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
      : ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 dark:text-slate-50">
            {t(language, 'trackerTitle')}
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            {t(language, 'trackerSubtitle')}
          </p>
        </div>

        <div className="flex flex-wrap lg:flex-nowrap items-center gap-1.5 shrink-0">
          <div className="flex items-center gap-0.5 p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 shrink-0">
            <button
              type="button"
              onClick={() => setViewMode('kanban')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap ${
                viewMode === 'kanban'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <Columns3 className="w-3.5 h-3.5" />
              {t(language, 'trackerKanban')}
            </button>
            <button
              type="button"
              onClick={() => setViewMode('calendar')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap ${
                viewMode === 'calendar'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <Calendar className="w-3.5 h-3.5" />
              {t(language, 'trackerCalendar')}
            </button>
          </div>

          <button
            type="button"
            onClick={handleExportCsv}
            title={t(language, 'trackerExportCsv')}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            <span>CSV</span>
          </button>

          <button
            type="button"
            onClick={handleExportBatchIcs}
            title={t(language, 'trackerExportIcsAll')}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <CalendarPlus className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
            <span>.ics</span>
          </button>

          <button
            type="button"
            onClick={() => setShowNewForm((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-blue-600 text-white hover:bg-blue-700 whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            {t(language, 'trackerNewApp')}
          </button>
        </div>
      </div>

      {exportFeedback && (
        <div className="rounded-lg border border-emerald-200 dark:border-emerald-900/50 bg-emerald-50 dark:bg-emerald-950/30 px-3 py-2 text-xs font-medium text-emerald-800 dark:text-emerald-300">
          {exportFeedback}
        </div>
      )}

      {applications.length === 0 && (
        <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="space-y-0.5">
            <p className="font-semibold text-slate-900 dark:text-slate-100">
              {language === 'en' ? 'Your pipeline is clean and ready' : 'Tu pipeline está vacío y listo'}
            </p>
            <p className="text-slate-500 dark:text-slate-400">
              {language === 'en'
                ? 'Save internships from Discovery, add one manually, or load optional sample cards.'
                : 'Guarda vacantes desde Empleos, añade una manualmente o carga ejemplos opcionales.'}
            </p>
          </div>
          {onLoadSampleWorkspace && (
            <button
              type="button"
              onClick={onLoadSampleWorkspace}
              className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              {language === 'en' ? 'Load sample cards' : 'Cargar ejemplos'}
            </button>
          )}
        </div>
      )}

      {showNewForm && (
        <form
          onSubmit={handleCreateManual}
          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 text-xs"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
            <input
              type="text"
              required
              aria-label={language === 'en' ? 'Role title' : 'Puesto'}
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder={language === 'en' ? 'Role (e.g. Product Intern)' : 'Puesto (ej. Product Intern)'}
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
            <input
              type="text"
              required
              aria-label={language === 'en' ? 'Company' : 'Empresa'}
              value={newCompany}
              onChange={(e) => setNewCompany(e.target.value)}
              placeholder={language === 'en' ? 'Company or organization' : 'Empresa u organización'}
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
            <input
              type="url"
              aria-label={language === 'en' ? 'Official URL' : 'Enlace oficial'}
              value={newUrl}
              onChange={(e) => {
                setNewUrl(e.target.value);
                if (formError) setFormError(null);
              }}
              placeholder="https://..."
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
            <input
              type="date"
              aria-label={t(language, 'trackerDeadline')}
              value={newDeadline}
              onChange={(e) => setNewDeadline(e.target.value)}
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
            <select
              aria-label={t(language, 'trackerLinkedCv')}
              value={newCvId}
              onChange={(e) => setNewCvId(e.target.value)}
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            >
              <option value="">{t(language, 'trackerNoLinkedCv')}</option>
              {cvVersions.map((cv) => (
                <option key={cv.id} value={cv.id}>
                  {cv.name}
                </option>
              ))}
            </select>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg font-semibold bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900"
            >
              {t(language, 'trackerAddSaved')}
            </button>
          </div>
          {formError && <p className="text-red-600 dark:text-red-400">{formError}</p>}
        </form>
      )}

      {/* Funnel & Response Analytics Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
          <span className="text-slate-500 dark:text-slate-400">
            {t(language, 'trackerMetricActive')}
          </span>
          <p className="font-mono text-lg font-bold text-slate-900 dark:text-slate-50 tabular-nums mt-0.5">
            {analytics.active}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
          <span className="text-slate-500 dark:text-slate-400">
            {t(language, 'trackerMetricResponse')}
          </span>
          <p className="font-mono text-lg font-bold text-blue-600 dark:text-blue-400 tabular-nums mt-0.5">
            {analytics.responseRatePct}%
          </p>
          <span className="text-[11px] text-slate-400 tabular-nums">
            {analytics.responseCount}/{analytics.appliedOrBeyond}
          </span>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
          <span className="text-slate-500 dark:text-slate-400">
            {t(language, 'trackerMetricInterview')}
          </span>
          <p className="font-mono text-lg font-bold text-indigo-600 dark:text-indigo-400 tabular-nums mt-0.5">
            {analytics.interviewRatePct}%
          </p>
          <span className="text-[11px] text-slate-400 tabular-nums">
            {analytics.interviewCount} {language === 'en' ? 'interviews/offers' : 'entrev./ofertas'}
          </span>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
          <span className="text-slate-500 dark:text-slate-400">
            {t(language, 'trackerMetricOffers')}
          </span>
          <p className="font-mono text-lg font-bold text-emerald-600 dark:text-emerald-400 tabular-nums mt-0.5">
            {analytics.offerCount}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 col-span-2 sm:col-span-1">
          <span className="text-slate-500 dark:text-slate-400">
            {t(language, 'trackerMetricAvgMatch')}
          </span>
          <p className="font-mono text-lg font-bold text-slate-900 dark:text-slate-50 tabular-nums mt-0.5">
            {analytics.avgMatchScore}%
          </p>
          {analytics.overdueFollowUps > 0 && (
            <span className="text-[11px] text-amber-700 dark:text-amber-400 font-medium tabular-nums">
              {analytics.overdueFollowUps} {t(language, 'dashOverdueFollowUps')}
            </span>
          )}
        </div>
      </div>

      {/* Search & Scope Filter Bar */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
        <div className="relative flex-1 max-w-md">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            aria-label={t(language, 'trackerSearchPlaceholder')}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t(language, 'trackerSearchPlaceholder')}
            className="w-full pl-8 pr-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
          />
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'all', label: `${t(language, 'trackerAll')} (${applications.length})` },
              { id: 'active', label: t(language, 'trackerOnlyActive') },
              { id: 'with-deadline', label: t(language, 'trackerWithDeadline') },
              {
                id: 'overdue',
                label: `${t(language, 'trackerOverdueOnly')}${
                  analytics.overdueFollowUps > 0 ? ` (${analytics.overdueFollowUps})` : ''
                }`,
              },
            ] as const
          ).map((scope) => (
            <button
              key={scope.id}
              type="button"
              onClick={() => setStageScope(scope.id)}
              className={`px-3 py-1.5 rounded-lg font-medium transition-colors whitespace-nowrap ${
                stageScope === scope.id
                  ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              {scope.label}
            </button>
          ))}
        </div>
      </div>

      {viewMode === 'kanban' ? (
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
            <span>{t(language, 'trackerDragHint')}</span>
            {filteredApplications.length > 0 && (
              <button
                type="button"
                aria-pressed={hideEmptyColumns}
                onClick={() => setHideEmptyColumns((v) => !v)}
                className={`px-2.5 py-1 rounded-md border transition-colors font-medium whitespace-nowrap ${
                  hideEmptyColumns
                    ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/30 text-blue-700 dark:text-blue-300'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                {language === 'en' ? 'Active columns only' : 'Solo columnas con tarjetas'}
              </button>
            )}
          </div>
          <div className="flex gap-3.5 overflow-x-auto pb-4">
            {APPLICATION_STATUSES.filter((stage) =>
              !hideEmptyColumns || filteredApplications.some((a) => a.status === stage),
            ).map((stage) => {
              const items = filteredApplications.filter((a) => a.status === stage);
              const isDropTarget = dragOverStage === stage;
              return (
                <section
                  key={stage}
                  aria-label={getStatusLabel(language, stage)}
                  onDragOver={(e) => {
                    e.preventDefault();
                    if (dragOverStage !== stage) setDragOverStage(stage);
                  }}
                  onDragLeave={() => {
                    if (dragOverStage === stage) setDragOverStage(null);
                  }}
                  onDrop={(e) => handleDropOnStage(e, stage)}
                  className={`w-72 shrink-0 rounded-xl border p-3 space-y-3 transition-colors ${
                    isDropTarget
                      ? 'border-blue-500 bg-blue-50/60 dark:bg-blue-950/30'
                      : 'border-slate-200 dark:border-slate-800 bg-slate-100/70 dark:bg-slate-900/60'
                  }`}
                >
                  <div className="flex items-center justify-between px-1">
                    <h3 className="text-xs font-bold text-slate-800 dark:text-slate-200">
                      {getStatusLabel(language, stage)}
                    </h3>
                    <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {items.length}
                    </span>
                  </div>

                  {items.length === 0 ? (
                    <p className="text-[11px] text-slate-400 dark:text-slate-500 px-1 py-4">
                      {t(language, 'trackerEmptyStage')}
                    </p>
                  ) : (
                    <div className="space-y-2.5">
                      {items.map((app) => {
                        const fu = getFollowUpState(app);
                        const linkedCv = app.linkedCvVersionId
                          ? cvMap.get(app.linkedCvVersionId)
                          : undefined;
                        return (
                          <article
                            key={app.id}
                            draggable
                            onDragStart={(e) => {
                              setDraggedAppId(app.id);
                              e.dataTransfer.setData('text/plain', app.id);
                              e.dataTransfer.effectAllowed = 'move';
                            }}
                            onDragEnd={() => {
                              setDraggedAppId(null);
                              setDragOverStage(null);
                            }}
                            className={`rounded-lg border bg-white dark:bg-slate-950 p-3 space-y-2 text-xs cursor-grab active:cursor-grabbing ${
                              draggedAppId === app.id
                                ? 'opacity-50 border-blue-500'
                                : 'border-slate-200 dark:border-slate-700/80'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex items-start gap-1.5 min-w-0">
                                <GripVertical className="w-3.5 h-3.5 text-slate-300 dark:text-slate-600 mt-0.5 shrink-0" />
                                <div className="min-w-0">
                                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                    {app.company}
                                  </p>
                                  <h4 className="font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                                    {app.title}
                                  </h4>
                                </div>
                              </div>
                              <span className="font-mono text-[11px] font-semibold text-slate-700 dark:text-slate-300 tabular-nums shrink-0">
                                {app.matchScore}%
                              </span>
                            </div>

                            {app.nextAction && (
                              <p className="text-[11px] text-slate-600 dark:text-slate-300">
                                {t(language, 'trackerNext')}: {app.nextAction}
                              </p>
                            )}

                            {app.deadline && (
                              <p className="text-[11px] font-mono text-amber-700 dark:text-amber-400 tabular-nums">
                                {t(language, 'trackerDeadline')}: {app.deadline}
                              </p>
                            )}

                            {(fu.state === 'overdue' ||
                              fu.state === 'auto-reminder' ||
                              fu.state === 'due-soon' ||
                              fu.state === 'scheduled') && (
                              <p
                                className={`text-[11px] font-medium tabular-nums ${
                                  fu.state === 'overdue' || fu.state === 'auto-reminder'
                                    ? 'text-red-600 dark:text-red-400'
                                    : fu.state === 'due-soon'
                                      ? 'text-amber-700 dark:text-amber-400'
                                      : 'text-slate-500 dark:text-slate-400'
                                }`}
                              >
                                {fu.state === 'overdue'
                                  ? `${t(language, 'trackerFollowUpOverdue')} (${app.followUpDate})`
                                  : fu.state === 'auto-reminder'
                                    ? `${t(language, 'trackerFollowUp')} (+${Math.abs(fu.daysDelta ?? 7)}d)`
                                    : fu.state === 'due-soon'
                                      ? `${t(language, 'trackerFollowUpSoon')} (${app.followUpDate})`
                                      : `${t(language, 'trackerFollowUp')}: ${app.followUpDate}`}
                              </p>
                            )}

                            {linkedCv && (
                              <button
                                type="button"
                                onClick={() => onOpenCvVersion?.(linkedCv.id)}
                                className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline max-w-full"
                              >
                                <FileText className="w-3 h-3 shrink-0" />
                                <span className="truncate">{linkedCv.name}</span>
                              </button>
                            )}

                            {(() => {
                              const savedEmail = extractEmailFromContactString(app.contact);
                              const mailto = savedEmail
                                ? buildFollowUpMailtoUrl({
                                    email: savedEmail,
                                    company: app.company,
                                    roleTitle: app.title,
                                    candidateName,
                                    language,
                                  })
                                : null;
                              if (savedEmail && mailto) {
                                return (
                                  <a
                                    href={mailto}
                                    onClick={(e) => e.stopPropagation()}
                                    className="inline-flex items-center gap-1 text-[11px] font-mono text-emerald-700 dark:text-emerald-400 hover:underline max-w-full"
                                    title={t(language, 'contactSendFollowUp')}
                                  >
                                    <Mail className="w-3 h-3 shrink-0" />
                                    <span className="truncate">{savedEmail}</span>
                                  </a>
                                );
                              }
                              return (
                                <button
                                  type="button"
                                  onClick={() => setEditing(app)}
                                  className="inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400"
                                >
                                  <Mail className="w-3 h-3 shrink-0" />
                                  {t(language, 'contactQuickFind')}
                                </button>
                              );
                            })()}

                            <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                              <select
                                aria-label={`${t(language, 'trackerStage')} ${app.title}`}
                                value={app.status}
                                onChange={(e) =>
                                  void handleMoveStatus(
                                    app,
                                    e.target.value as ApplicationStatus,
                                  )
                                }
                                className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-[11px] text-slate-800 dark:text-slate-200"
                              >
                                {APPLICATION_STATUSES.map((s) => (
                                  <option key={s} value={s}>
                                    {getStatusLabel(language, s)}
                                  </option>
                                ))}
                              </select>
                              <div className="flex items-center gap-2 shrink-0">
                                {onOpenGuidedApply &&
                                  !['Applied', 'Assessment', 'Interview', 'Offer', 'Rejected', 'Withdrawn'].includes(
                                    app.status,
                                  ) && (
                                    <button
                                      type="button"
                                      onClick={() => onOpenGuidedApply(app)}
                                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 hover:underline whitespace-nowrap"
                                    >
                                      <ExternalLink className="w-3 h-3" />
                                      {t(language, 'discoveryApplyBtn')}
                                    </button>
                                  )}
                                <button
                                  type="button"
                                  onClick={() => setEditing(app)}
                                  className="text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap"
                                >
                                  {t(language, 'trackerDetails')}
                                </button>
                              </div>
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              {calendarLayout === 'month' && (
                <>
                  <button
                    type="button"
                    aria-label={t(language, 'trackerPrevMonth')}
                    onClick={() =>
                      setCalendarMonth((prev) =>
                        prev.monthIndex === 0
                          ? { year: prev.year - 1, monthIndex: 11 }
                          : { year: prev.year, monthIndex: prev.monthIndex - 1 },
                      )
                    }
                    className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-50 capitalize min-w-[140px] text-center">
                    {monthLabel}
                  </h3>
                  <button
                    type="button"
                    aria-label={t(language, 'trackerNextMonth')}
                    onClick={() =>
                      setCalendarMonth((prev) =>
                        prev.monthIndex === 11
                          ? { year: prev.year + 1, monthIndex: 0 }
                          : { year: prev.year, monthIndex: prev.monthIndex + 1 },
                      )
                    }
                    className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </>
              )}
            </div>

            <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs">
              <button
                type="button"
                onClick={() => setCalendarLayout('month')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-medium ${
                  calendarLayout === 'month'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <Calendar className="w-3.5 h-3.5" />
                {t(language, 'trackerCalendarMonth')}
              </button>
              <button
                type="button"
                onClick={() => setCalendarLayout('list')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-medium ${
                  calendarLayout === 'list'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <List className="w-3.5 h-3.5" />
                {t(language, 'trackerCalendarList')}
              </button>
            </div>
          </div>

          {calendarLayout === 'month' ? (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
              <div className="lg:col-span-8 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
                <div className="grid grid-cols-7 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">
                  {weekDayHeaders.map((wd) => (
                    <div
                      key={wd}
                      className="py-2 text-center text-[11px] font-semibold text-slate-500 dark:text-slate-400"
                    >
                      {wd}
                    </div>
                  ))}
                </div>
                <div className="grid grid-cols-7 divide-x divide-y divide-slate-100 dark:divide-slate-800">
                  {monthCells.map((cell) => {
                    const dayEvents = eventsByDay.get(cell.dateIso) || [];
                    const isSelected = selectedDayIso === cell.dateIso;
                    return (
                      <button
                        key={cell.dateIso}
                        type="button"
                        onClick={() => setSelectedDayIso(cell.dateIso)}
                        className={`min-h-[78px] p-1.5 text-left flex flex-col gap-1 transition-colors ${
                          isSelected
                            ? 'bg-blue-50/70 dark:bg-blue-950/35 ring-1 ring-inset ring-blue-500'
                            : cell.inCurrentMonth
                              ? 'bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                              : 'bg-slate-50/60 dark:bg-slate-950/40 text-slate-400 dark:text-slate-600'
                        }`}
                      >
                        <span
                          className={`inline-flex items-center justify-center w-5 h-5 rounded-full text-[11px] font-mono tabular-nums ${
                            cell.isToday
                              ? 'bg-blue-600 text-white font-bold'
                              : cell.inCurrentMonth
                                ? 'text-slate-700 dark:text-slate-300 font-medium'
                                : 'text-slate-400 dark:text-slate-600'
                          }`}
                        >
                          {cell.dayNumber}
                        </span>
                        {dayEvents.slice(0, 2).map((ev) => (
                          <span
                            key={ev.key}
                            className={`block truncate rounded px-1 py-0.5 text-[10px] font-medium ${
                              ev.kind === 'deadline'
                                ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300'
                                : 'bg-blue-100 dark:bg-blue-950/60 text-blue-800 dark:text-blue-300'
                            }`}
                          >
                            {ev.app.company}
                          </span>
                        ))}
                        {dayEvents.length > 2 && (
                          <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400 px-0.5">
                            +{dayEvents.length - 2}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="lg:col-span-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-mono font-bold text-slate-900 dark:text-slate-50 tabular-nums">
                    {selectedDayIso}
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    {(eventsByDay.get(selectedDayIso) || []).length}{' '}
                    {language === 'en' ? 'events' : 'eventos'}
                  </span>
                </div>
                {(eventsByDay.get(selectedDayIso) || []).length === 0 ? (
                  <p className="text-slate-500 dark:text-slate-400 leading-relaxed py-3">
                    {t(language, 'trackerNoEventsDay')}
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {(eventsByDay.get(selectedDayIso) || []).map(({ key, kind, app }) => (
                      <div
                        key={key}
                        className="rounded-lg border border-slate-200 dark:border-slate-800 p-3 space-y-1.5"
                      >
                        <span
                          className={`inline-block text-[10px] font-semibold uppercase tracking-wide ${
                            kind === 'deadline'
                              ? 'text-amber-700 dark:text-amber-400'
                              : 'text-blue-600 dark:text-blue-400'
                          }`}
                        >
                          {kind === 'deadline'
                            ? t(language, 'trackerDeadline')
                            : t(language, 'trackerFollowUp')}
                        </span>
                        <p className="font-semibold text-slate-900 dark:text-slate-100">
                          {app.title}
                        </p>
                        <p className="text-slate-500 dark:text-slate-400">{app.company}</p>
                        <button
                          type="button"
                          onClick={() => setEditing(app)}
                          className="text-blue-600 dark:text-blue-400 font-medium hover:underline"
                        >
                          {t(language, 'trackerEditRecord')}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-200 dark:divide-slate-800">
              {calendarEntries.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                  {t(language, 'trackerNoDeadlines')}
                </div>
              ) : (
                calendarEntries.map(({ key, date, kind, app }) => (
                  <div
                    key={key}
                    className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                  >
                    <div className="space-y-0.5">
                      <p
                        className={`font-mono font-semibold tabular-nums ${
                          kind === 'deadline'
                            ? 'text-amber-700 dark:text-amber-400'
                            : 'text-blue-600 dark:text-blue-400'
                        }`}
                      >
                        {date} ·{' '}
                        {kind === 'deadline'
                          ? t(language, 'trackerDeadline')
                          : t(language, 'trackerFollowUp')}
                      </p>
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {app.title} — {app.company}
                      </p>
                      <p className="text-slate-500 dark:text-slate-400">
                        {getStatusLabel(language, app.status)} · {t(language, 'trackerNext')}:{' '}
                        {app.nextAction || '—'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setEditing(app)}
                      className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 font-medium text-slate-800 dark:text-slate-200 self-start sm:self-center"
                    >
                      {t(language, 'trackerEditRecord')}
                    </button>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      )}

      {/* Detail Editor Modal */}
      {editing && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t(language, 'trackerEditRecord')}
          className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4"
        >
          <div className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4 text-xs">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-slate-500 dark:text-slate-400">{editing.company}</p>
                <h3 className="text-lg font-bold text-slate-900 dark:text-slate-50">
                  {editing.title}
                </h3>
              </div>
              <button
                type="button"
                aria-label={t(language, 'closeMenu')}
                onClick={() => setEditing(null)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block mb-1 text-slate-500 dark:text-slate-400">
                  {t(language, 'trackerStage')}
                </label>
                <select
                  value={editing.status}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      status: e.target.value as ApplicationStatus,
                    })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                >
                  {APPLICATION_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {getStatusLabel(language, s)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block mb-1 text-slate-500 dark:text-slate-400">
                  {t(language, 'trackerAppliedDate')}
                </label>
                <input
                  type="date"
                  value={editing.appliedDate || ''}
                  onChange={(e) =>
                    setEditing({ ...editing, appliedDate: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block mb-1 text-slate-500 dark:text-slate-400">
                  {t(language, 'trackerDeadline')}
                </label>
                <input
                  type="date"
                  value={editing.deadline || ''}
                  onChange={(e) =>
                    setEditing({ ...editing, deadline: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block mb-1 text-slate-500 dark:text-slate-400">
                  {t(language, 'trackerFollowUp')}
                </label>
                <input
                  type="date"
                  value={editing.followUpDate || ''}
                  onChange={(e) =>
                    setEditing({ ...editing, followUpDate: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block mb-1 text-slate-500 dark:text-slate-400">
                  {t(language, 'trackerLinkedCv')}
                </label>
                <select
                  value={editing.linkedCvVersionId || ''}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      linkedCvVersionId: e.target.value || undefined,
                    })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                >
                  <option value="">{t(language, 'trackerNoLinkedCv')}</option>
                  {cvVersions.map((cv) => (
                    <option key={cv.id} value={cv.id}>
                      {cv.name} ({cv.atsScore}%)
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-slate-500 dark:text-slate-400">
                    {t(language, 'trackerContact')}
                  </label>
                  {(() => {
                    const email = extractEmailFromContactString(editing.contact);
                    const mailto = email
                      ? buildFollowUpMailtoUrl({
                          email,
                          company: editing.company,
                          roleTitle: editing.title,
                          candidateName,
                          language,
                        })
                      : null;
                    return mailto ? (
                      <a
                        href={mailto}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline"
                      >
                        <Mail className="w-3 h-3" />
                        {t(language, 'contactDraftEmail')}
                      </a>
                    ) : null;
                  })()}
                </div>
                <input
                  type="text"
                  value={editing.contact || ''}
                  onChange={(e) =>
                    setEditing({ ...editing, contact: e.target.value })
                  }
                  placeholder="recruiter@company.com"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>

            <ContactEmailFinder
              company={editing.company}
              roleTitle={editing.title}
              sourceUrl={editing.sourceUrl}
              candidateName={candidateName}
              currentContact={editing.contact}
              language={language}
              onSelectContact={(val) => setEditing({ ...editing, contact: val })}
            />

            <OutreachSequencePanel
              company={editing.company}
              roleTitle={editing.title}
              contact={editing.contact}
              appliedDate={editing.appliedDate}
              rawNotes={editing.notes}
              candidateName={candidateName}
              headline={candidateHeadline}
              topSkills={candidateSkills}
              language={language}
              onUpdateNotesAndFollowUp={({ notes, followUpDate }) =>
                setEditing({
                  ...editing,
                  notes,
                  ...(followUpDate ? { followUpDate } : {}),
                })
              }
            />

            <div>
              <label className="block mb-1 text-slate-500 dark:text-slate-400">
                {t(language, 'trackerNextAction')}
              </label>
              <input
                type="text"
                value={editing.nextAction || ''}
                onChange={(e) =>
                  setEditing({ ...editing, nextAction: e.target.value })
                }
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block mb-1 text-slate-500 dark:text-slate-400">
                {t(language, 'trackerDocsUsed')}
              </label>
              <input
                type="text"
                value={editing.documentsUsed.join(', ')}
                onChange={(e) =>
                  setEditing({
                    ...editing,
                    documentsUsed: e.target.value
                      .split(',')
                      .map((s) => s.trim())
                      .filter(Boolean),
                  })
                }
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block mb-1 text-slate-500 dark:text-slate-400">
                {t(language, 'trackerNotes')}
              </label>
              <textarea
                rows={4}
                value={parseOutreachLogFromNotes(editing.notes).cleanNotes}
                onChange={(e) => {
                  const { entries } = parseOutreachLogFromNotes(editing.notes);
                  setEditing({
                    ...editing,
                    notes: serializeOutreachLogIntoNotes(e.target.value, entries),
                  });
                }}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={async () => {
                    await onDeleteApplication(editing.id);
                    setEditing(null);
                  }}
                  className="inline-flex items-center gap-1 text-red-600 dark:text-red-400 font-medium"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  {t(language, 'trackerDelete')}
                </button>
                {(() => {
                  const safeEditUrl = sanitizeHttpUrl(editing.sourceUrl);
                  return safeEditUrl ? (
                    <a
                      href={safeEditUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-400 hover:underline"
                    >
                      {t(language, 'trackerOriginalLink')}
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  ) : (
                    <span className="text-slate-400">{t(language, 'trackerUnverifiedLink')}</span>
                  );
                })()}
                {editing.linkedCvVersionId && onOpenCvVersion && (
                  <button
                    type="button"
                    onClick={() => {
                      const cvId = editing.linkedCvVersionId!;
                      setEditing(null);
                      onOpenCvVersion(cvId);
                    }}
                    className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-400 hover:underline font-medium"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    {t(language, 'trackerOpenCv')}
                  </button>
                )}
                {onOptimizeCvFromApp && (
                  <button
                    type="button"
                    onClick={() => {
                      const target = editing;
                      setEditing(null);
                      onOptimizeCvFromApp(target);
                    }}
                    className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-300 hover:text-blue-600 font-medium"
                  >
                    <FileCheck2 className="w-3.5 h-3.5" />
                    {t(language, 'trackerOptimizeCv')}
                  </button>
                )}
                {onPracticeInterviewFromApp && (
                  <button
                    type="button"
                    onClick={() => {
                      const target = editing;
                      setEditing(null);
                      onPracticeInterviewFromApp(target);
                    }}
                    className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-300 hover:text-blue-600 font-medium"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    {t(language, 'trackerPracticeInterview')}
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={async () => {
                  await onSaveApplication(editing, false);
                  setEditing(null);
                }}
                className="px-4 py-2 rounded-lg font-semibold bg-blue-600 text-white hover:bg-blue-700"
              >
                {t(language, 'trackerSaveChanges')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
