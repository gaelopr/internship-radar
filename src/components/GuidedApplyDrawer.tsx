import React from 'react';
import {
  CalendarPlus,
  Check,
  Copy,
  Download,
  ExternalLink,
  FileCheck2,
  FileText,
  Kanban,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import type {
  CareerDna,
  CvVersion,
  Opportunity,
  TrackedApplication,
} from '../types/radar';
import {
  buildApplicationKitFields,
  buildSuggestedAnswers,
  computeDefaultFollowUpDate,
} from '../utils/applicationKit';
import { buildCalendarIcs, buildRecruiterNote } from '../utils/internshipMeta';
import {
  buildTailoredCoverLetter,
  downloadCoverLetterDocx,
  downloadCoverLetterPdf,
} from '../utils/coverLetter';
import {
  generateCvDocxBlob,
  generateVectorCvPdf,
} from '../utils/cvPdfHelper';
import { generateCopilotPackage } from '../services/aiService';
import { sanitizeHttpUrl } from '../utils/security';
import { t, type AppLanguage } from '../utils/i18n';

interface GuidedApplyDrawerProps {
  uid: string;
  dna: CareerDna;
  opportunity: Opportunity;
  matchScore: number;
  cvVersions: CvVersion[];
  existingApplication?: TrackedApplication;
  language: AppLanguage;
  onClose: () => void;
  onConfirmApplied: (app: TrackedApplication, isCreate: boolean) => Promise<void> | void;
  onOptimizeCv: (opp: Opportunity) => void;
  onOpenCvVersion?: (cvId: string) => void;
  onOpenPipeline: () => void;
}

export const GuidedApplyDrawer: React.FC<GuidedApplyDrawerProps> = ({
  uid,
  dna,
  opportunity,
  matchScore,
  cvVersions,
  existingApplication,
  language,
  onClose,
  onConfirmApplied,
  onOptimizeCv,
  onOpenCvVersion,
  onOpenPipeline,
}) => {
  const todayIso = React.useMemo(() => new Date().toISOString().slice(0, 10), []);
  const safePortalUrl = React.useMemo(
    () => sanitizeHttpUrl(opportunity.sourceUrl),
    [opportunity.sourceUrl],
  );

  const recommendedCvId = React.useMemo(() => {
    if (existingApplication?.linkedCvVersionId) return existingApplication.linkedCvVersionId;
    const byOpp = cvVersions.find((c) => c.targetOpportunityId === opportunity.id);
    if (byOpp) return byOpp.id;
    const comp = opportunity.company.trim().toLowerCase();
    const byCompany = cvVersions.find(
      (c) => c.targetCompany?.trim().toLowerCase() === comp || c.name.toLowerCase().includes(comp),
    );
    if (byCompany) return byCompany.id;
    const sorted = [...cvVersions].sort((a, b) => (b.atsScore || 0) - (a.atsScore || 0));
    return sorted[0]?.id || '';
  }, [cvVersions, existingApplication?.linkedCvVersionId, opportunity.company, opportunity.id]);

  const [selectedCvId, setSelectedCvId] = React.useState<string>(recommendedCvId);
  const [followUpDate, setFollowUpDate] = React.useState<string>(
    () => existingApplication?.followUpDate || computeDefaultFollowUpDate(todayIso, 7),
  );
  const [notes, setNotes] = React.useState<string>(
    () => existingApplication?.notes || '',
  );
  const [copiedKey, setCopiedKey] = React.useState<string | null>(null);
  const [answers, setAnswers] = React.useState(() =>
    buildSuggestedAnswers(dna, opportunity, language),
  );
  const [recruiterNote, setRecruiterNote] = React.useState(() =>
    buildRecruiterNote(dna, opportunity, language),
  );
  const [coverLetter, setCoverLetter] = React.useState(() =>
    buildTailoredCoverLetter(dna, opportunity, language),
  );
  const [exportingLetter, setExportingLetter] = React.useState<'pdf' | 'docx' | null>(null);
  const [icsSaved, setIcsSaved] = React.useState<string | null>(null);
  const [aiLoading, setAiLoading] = React.useState(false);
  const [aiError, setAiError] = React.useState<string | null>(null);
  const [downloading, setDownloading] = React.useState<'pdf' | 'docx' | null>(null);
  const [downloadError, setDownloadError] = React.useState<string | null>(null);
  const [savingApplied, setSavingApplied] = React.useState(false);
  const [justMarkedApplied, setJustMarkedApplied] = React.useState(false);

  const fields = React.useMemo(
    () => buildApplicationKitFields(dna, language),
    [dna, language],
  );

  const missingContact = !dna.contact?.email?.trim() || !dna.contact?.phone?.trim();
  const selectedCv = cvVersions.find((c) => c.id === selectedCvId) || cvVersions[0] || null;
  const alreadyApplied =
    existingApplication?.status === 'Applied' ||
    existingApplication?.status === 'Assessment' ||
    existingApplication?.status === 'Interview' ||
    existingApplication?.status === 'Offer';

  // Close cleanly on Escape key
  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  async function handleCopy(key: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
    }
    setCopiedKey(key);
    window.setTimeout(() => {
      setCopiedKey((prev) => (prev === key ? null : prev));
    }, 1800);
  }

  function safeFileBase(): string {
    const raw = `${dna.fullName}_${opportunity.company}_CV`;
    return raw.replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 60);
  }

  async function handleDownloadPdf() {
    if (!selectedCv) return;
    setDownloading('pdf');
    setDownloadError(null);
    try {
      const doc = generateVectorCvPdf(selectedCv, dna);
      doc.save(`${safeFileBase()}.pdf`);
    } catch {
      setDownloadError(
        language === 'en'
          ? 'Could not generate the PDF file.'
          : 'No se pudo generar el archivo PDF.',
      );
    } finally {
      setDownloading(null);
    }
  }

  async function handleDownloadDocx() {
    if (!selectedCv) return;
    setDownloading('docx');
    setDownloadError(null);
    try {
      const blob = await generateCvDocxBlob(selectedCv, dna);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${safeFileBase()}.docx`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      setDownloadError(
        language === 'en'
          ? 'Could not generate the DOCX file.'
          : 'No se pudo generar el archivo DOCX.',
      );
    } finally {
      setDownloading(null);
    }
  }

  function handleExportIcs(kind: 'followup' | 'deadline') {
    const targetDate = kind === 'deadline' && opportunity.deadline ? opportunity.deadline : followUpDate;
    if (!targetDate) return;
    const isDeadline = kind === 'deadline';
    const ics = buildCalendarIcs({
      title: isDeadline
        ? `${language === 'en' ? 'Deadline' : 'Fecha límite'}: ${opportunity.title}`
        : `${language === 'en' ? 'Follow up' : 'Seguimiento'}: ${opportunity.title}`,
      company: opportunity.company,
      dateIso: targetDate,
      description: isDeadline
        ? `${opportunity.title} @ ${opportunity.company}. ${language === 'en' ? 'Official portal' : 'Portal oficial'}: ${safePortalUrl || ''}`
        : `${language === 'en' ? 'Follow up on your internship application' : 'Dar seguimiento a tu postulación'} (${opportunity.title}). ${notes ? `\n${notes}` : ''}`,
      url: safePortalUrl || undefined,
    });
    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${safeFileBase().replace(/_CV$/, '')}_${kind}.ics`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setIcsSaved(kind);
    window.setTimeout(() => setIcsSaved((prev) => (prev === kind ? null : prev)), 2200);
  }

  async function handleEnhanceWithAi() {
    setAiLoading(true);
    setAiError(null);
    try {
      const pkg = await generateCopilotPackage(dna, opportunity, language);
      if (pkg.coverLetter?.trim()) {
        setCoverLetter(pkg.coverLetter.trim());
      }
      setAnswers((prev) => {
        const next = prev.map((item) => {
          if (item.key === 'coverLetter' && pkg.coverLetter?.trim()) {
            return { ...item, value: pkg.coverLetter.trim() };
          }
          if (item.key === 'whyCompany' && pkg.tailoredSummary?.trim()) {
            return { ...item, value: pkg.tailoredSummary.trim() };
          }
          if (item.key === 'experienceHighlight' && pkg.tailoredHighlights?.length) {
            return {
              ...item,
              value: pkg.tailoredHighlights
                .slice(0, 3)
                .map((b) => `• ${b}`)
                .join('\n'),
            };
          }
          return item;
        });
        return next;
      });
    } catch (err) {
      setAiError(
        err instanceof Error
          ? err.message
          : language === 'en'
            ? 'Could not enhance drafts right now. You can edit and copy the local drafts.'
            : 'No se pudieron mejorar las respuestas ahora. Puedes editar y copiar los borradores locales.',
      );
    } finally {
      setAiLoading(false);
    }
  }

  async function handleMarkApplied() {
    setSavingApplied(true);
    try {
      const isCreate = !existingApplication;
      const docs = new Set<string>(existingApplication?.documentsUsed || []);
      if (selectedCv) docs.add(selectedCv.name);
      const record: TrackedApplication = existingApplication
        ? {
            ...existingApplication,
            status: 'Applied',
            appliedDate: existingApplication.appliedDate || todayIso,
            followUpDate: followUpDate || undefined,
            linkedCvVersionId: selectedCv?.id || existingApplication.linkedCvVersionId,
            documentsUsed: Array.from(docs),
            notes: notes.trim(),
            nextAction:
              language === 'en'
                ? 'Follow up with recruiting team'
                : 'Dar seguimiento al equipo de selección',
          }
        : {
            id: `app_${Date.now()}`,
            uid,
            opportunityId: opportunity.id,
            title: opportunity.title,
            company: opportunity.company,
            source: opportunity.source,
            sourceUrl: safePortalUrl || 'https://example.com',
            status: 'Applied',
            appliedDate: todayIso,
            deadline: opportunity.deadline || undefined,
            followUpDate: followUpDate || undefined,
            linkedCvVersionId: selectedCv?.id || undefined,
            documentsUsed: Array.from(docs),
            nextAction:
              language === 'en'
                ? 'Follow up with recruiting team'
                : 'Dar seguimiento al equipo de selección',
            notes: notes.trim(),
            copilotApproved: true,
            matchScore,
          };
      await onConfirmApplied(record, isCreate);
      setJustMarkedApplied(true);
    } finally {
      setSavingApplied(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label={`${t(language, 'applyTitle')} — ${opportunity.title}`}
    >
      <div
        className="fixed inset-0 bg-slate-950/50 backdrop-blur-[1px]"
        onClick={onClose}
      />

      <aside className="relative z-10 w-full max-w-xl h-full bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 flex flex-col">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-3 shrink-0">
          <div className="min-w-0 space-y-1">
            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                {opportunity.company}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{matchScore}% Match</span>
            </div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-50 leading-snug">
              {opportunity.title}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {t(language, 'applySubtitle')}
            </p>
          </div>
          <button
            type="button"
            aria-label={t(language, 'closeMenu')}
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
          {/* Official portal launch bar */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {t(language, 'applyHonestNote')}
            </p>
            {safePortalUrl ? (
              <a
                href={safePortalUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 hover:opacity-90 whitespace-nowrap shrink-0"
              >
                {t(language, 'applyOfficialPortal')}
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            ) : null}
          </div>

          {/* Step 1: CV Ready */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-50 flex items-center gap-2">
                <FileText className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                {t(language, 'applyStepCv')}
              </h3>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOptimizeCv(opportunity);
                }}
                className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap"
              >
                <FileCheck2 className="w-3.5 h-3.5" />
                {t(language, 'applyOptimizeCv')}
              </button>
            </div>

            {cvVersions.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 rounded-lg border border-slate-200 dark:border-slate-800 p-3">
                {t(language, 'applyNoCv')}
              </p>
            ) : (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-3">
                <div>
                  <label
                    htmlFor="apply-cv-select"
                    className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1"
                  >
                    {t(language, 'applySelectCv')}
                  </label>
                  <select
                    id="apply-cv-select"
                    value={selectedCv?.id || ''}
                    onChange={(e) => setSelectedCvId(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  >
                    {cvVersions.map((cv) => (
                      <option key={cv.id} value={cv.id}>
                        {cv.name} ({cv.atsScore}% ATS)
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={downloading !== null}
                    onClick={() => void handleDownloadPdf()}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50"
                  >
                    <Download className="w-3.5 h-3.5" />
                    {downloading === 'pdf' ? '...' : t(language, 'applyDownloadPdf')}
                  </button>
                  <button
                    type="button"
                    disabled={downloading !== null}
                    onClick={() => void handleDownloadDocx()}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
                  >
                    <Download className="w-3.5 h-3.5" />
                    {downloading === 'docx' ? '...' : t(language, 'applyDownloadDocx')}
                  </button>
                  {selectedCv && onOpenCvVersion && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenCvVersion(selectedCv.id);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/30"
                    >
                      <FileCheck2 className="w-3.5 h-3.5" />
                      {t(language, 'applyEditInStudio')}
                    </button>
                  )}
                </div>
                {downloadError && (
                  <p className="text-xs text-red-600 dark:text-red-400">{downloadError}</p>
                )}
              </div>
            )}
          </section>

          {/* Step 2: Copy-ready Profile Fields */}
          <section className="space-y-2.5">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-50">
              {t(language, 'applyStepFields')}
            </h3>
            {missingContact && (
              <p className="text-[11px] text-amber-700 dark:text-amber-400">
                {t(language, 'applyMissingContact')}
              </p>
            )}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-200 dark:divide-slate-800">
              {fields.map((field) => {
                const isCopied = copiedKey === field.key;
                return (
                  <div
                    key={field.key}
                    className="px-3.5 py-2.5 flex items-start justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                        {field.label}
                      </span>
                      <span className="block text-slate-900 dark:text-slate-100 break-words mt-0.5">
                        {field.value}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleCopy(field.key, field.value)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-medium border whitespace-nowrap shrink-0 transition-colors ${
                        isCopied
                          ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-400'
                          : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      {isCopied ? (
                        <>
                          <Check className="w-3 h-3" />
                          {t(language, 'applyCopied')}
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" />
                          {t(language, 'applyCopy')}
                        </>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Step 3: Cover Letter & Suggested Screening Answers */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-50">
                {t(language, 'applyStepAnswers')}
              </h3>
              <button
                type="button"
                disabled={aiLoading}
                onClick={() => void handleEnhanceWithAi()}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border border-blue-200 dark:border-blue-800 bg-blue-50/70 dark:bg-blue-950/30 text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/40 disabled:opacity-50 whitespace-nowrap"
              >
                <Sparkles className="w-3 h-3" />
                {aiLoading ? t(language, 'applyImprovingAi') : t(language, 'applyImproveAi')}
              </button>
            </div>
            {aiError && (
              <p className="text-xs text-amber-700 dark:text-amber-400">{aiError}</p>
            )}
            <div className="space-y-3">
              {answers.filter((ans) => ans.key !== 'coverLetter').map((ans) => {
                const isCopied = copiedKey === ans.key;
                return (
                  <div
                    key={ans.key}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor={`ans-${ans.key}`}
                        className="text-xs font-semibold text-slate-800 dark:text-slate-200"
                      >
                        {ans.label}
                      </label>
                      <button
                        type="button"
                        onClick={() => void handleCopy(ans.key, ans.value)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium border whitespace-nowrap ${
                          isCopied
                            ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-400'
                            : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                        }`}
                      >
                        {isCopied ? (
                          <>
                            <Check className="w-3 h-3" />
                            {t(language, 'applyCopied')}
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" />
                            {t(language, 'applyCopy')}
                          </>
                        )}
                      </button>
                    </div>
                    <textarea
                      id={`ans-${ans.key}`}
                      rows={ans.key === 'coverLetter' ? 6 : 3}
                      value={ans.value}
                      onChange={(e) => {
                        const val = e.target.value;
                        setAnswers((prev) =>
                          prev.map((item) =>
                            item.key === ans.key ? { ...item, value: val } : item,
                          ),
                        );
                      }}
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 leading-relaxed"
                    />
                  </div>
                );
              })}

              {/* Full Tailored Cover Letter with PDF / DOCX Export */}
              <div className="rounded-xl border border-blue-200/80 dark:border-blue-900/60 bg-blue-50/30 dark:bg-blue-950/20 p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor="ans-cover-letter-export"
                    className="text-xs font-semibold text-slate-900 dark:text-slate-100 inline-flex items-center gap-1.5"
                  >
                    <FileText className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                    {t(language, 'applyCoverLetterLabel')}
                  </label>
                  <button
                    type="button"
                    onClick={() => setCoverLetter(buildTailoredCoverLetter(dna, opportunity, language))}
                    className="text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline"
                  >
                    {t(language, 'applyRegenerateLetter')}
                  </button>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {t(language, 'applyCoverLetterHint')}
                </p>
                <textarea
                  id="ans-cover-letter-export"
                  rows={8}
                  value={coverLetter}
                  onChange={(e) => setCoverLetter(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 leading-relaxed"
                />
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void handleCopy('coverLetterFull', coverLetter)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-medium border whitespace-nowrap ${
                      copiedKey === 'coverLetterFull'
                        ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-400'
                        : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    {copiedKey === 'coverLetterFull' ? (
                      <>
                        <Check className="w-3 h-3" />
                        {t(language, 'applyCopied')}
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" />
                        {t(language, 'applyCopy')}
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    disabled={exportingLetter !== null}
                    onClick={() => {
                      setExportingLetter('pdf');
                      try {
                        downloadCoverLetterPdf(coverLetter, dna, opportunity);
                      } finally {
                        setExportingLetter(null);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-semibold bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap"
                  >
                    <Download className="w-3 h-3" />
                    {exportingLetter === 'pdf' ? '...' : t(language, 'applyDownloadLetterPdf')}
                  </button>
                  <button
                    type="button"
                    disabled={exportingLetter !== null}
                    onClick={async () => {
                      setExportingLetter('docx');
                      try {
                        await downloadCoverLetterDocx(coverLetter, dna, opportunity);
                      } finally {
                        setExportingLetter(null);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-semibold border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
                  >
                    <Download className="w-3 h-3" />
                    {exportingLetter === 'docx' ? '...' : t(language, 'applyDownloadLetterDocx')}
                  </button>
                </div>
              </div>

              {/* Recruiter Outreach Note */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="ans-recruiter-note"
                    className="text-xs font-semibold text-slate-800 dark:text-slate-200 inline-flex items-center gap-1.5"
                  >
                    <Send className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                    {t(language, 'applyRecruiterNoteLabel')}
                  </label>
                  <button
                    type="button"
                    onClick={() => void handleCopy('recruiterNote', recruiterNote)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium border whitespace-nowrap ${
                      copiedKey === 'recruiterNote'
                        ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-400'
                        : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    {copiedKey === 'recruiterNote' ? (
                      <>
                        <Check className="w-3 h-3" />
                        {t(language, 'applyCopied')}
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" />
                        {t(language, 'applyCopy')}
                      </>
                    )}
                  </button>
                </div>
                <textarea
                  id="ans-recruiter-note"
                  rows={5}
                  value={recruiterNote}
                  onChange={(e) => setRecruiterNote(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 leading-relaxed"
                />
              </div>
            </div>
          </section>

          {/* Step 4: Confirm & Track */}
          <section className="space-y-2.5 pb-4">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-50 flex items-center gap-2">
              <Kanban className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              {t(language, 'applyStepConfirm')}
            </h3>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-3 text-xs">
              <div>
                <label
                  htmlFor="apply-followup"
                  className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1"
                >
                  {t(language, 'applyFollowUpLabel')}
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    id="apply-followup"
                    type="date"
                    value={followUpDate}
                    onChange={(e) => setFollowUpDate(e.target.value)}
                    className="flex-1 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  />
                  <button
                    type="button"
                    onClick={() => handleExportIcs('followup')}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-[11px] font-semibold border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                  >
                    {icsSaved === 'followup' ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                        {t(language, 'applyIcsDownloaded')}
                      </>
                    ) : (
                      <>
                        <CalendarPlus className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                        {t(language, 'applyExportIcs')}
                      </>
                    )}
                  </button>
                </div>
                {opportunity.deadline && (
                  <button
                    type="button"
                    onClick={() => handleExportIcs('deadline')}
                    className="mt-2 inline-flex items-center gap-1.5 text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline"
                  >
                    <CalendarPlus className="w-3.5 h-3.5" />
                    {icsSaved === 'deadline'
                      ? t(language, 'applyIcsDownloaded')
                      : `${t(language, 'applyExportDeadlineIcs')} (${opportunity.deadline})`}
                  </button>
                )}
              </div>
              <div>
                <label
                  htmlFor="apply-notes"
                  className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1"
                >
                  {t(language, 'applyNotesLabel')}
                </label>
                <textarea
                  id="apply-notes"
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder={t(language, 'applyNotesPlaceholder')}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </div>

              {justMarkedApplied ? (
                <div className="rounded-lg border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/30 p-3 flex items-center justify-between gap-3">
                  <span className="text-emerald-800 dark:text-emerald-300 font-semibold flex items-center gap-1.5">
                    <Check className="w-4 h-4" />
                    {t(language, 'applyUpdatedSuccess')}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenPipeline();
                    }}
                    className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-700 text-white hover:bg-emerald-800 whitespace-nowrap"
                  >
                    {t(language, 'applyOpenPipeline')}
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={savingApplied}
                  onClick={() => void handleMarkApplied()}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-xs font-semibold bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  <Check className="w-4 h-4" />
                  {alreadyApplied
                    ? t(language, 'applyAlreadyApplied')
                    : t(language, 'applyMarkApplied')}
                </button>
              )}
            </div>
          </section>
        </div>
      </aside>
    </div>
  );
};
