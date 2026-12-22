import React from 'react';
import {
  Briefcase,
  CheckCircle2,
  AlertCircle,
  Link2,
  Loader2,
  Sparkles,
  Wand2,
} from 'lucide-react';
import type {
  CareerDna,
  CvVersion,
  CvWritingStyle,
  Opportunity,
} from '../../types/radar';
import {
  generateCvSummariesWithAi,
  optimizeCvBulletWithAi,
  parseExternalJobUrl,
  tailorCvWithAi,
} from '../../services/aiService';
import {
  analyzeCompetencyEvidence,
  type AtsActionSuggestion,
  type RealTimeAtsReport,
} from '../../utils/atsAnalyzer';
import { WRITING_STYLE_OPTIONS } from '../../utils/cvTemplates';
import { AtsRealtimePanel } from '../AtsRealtimePanel';

export type RightIntelligenceTab = 'writing' | 'ats' | 'tailor' | 'quality';

interface CvRightIntelligencePanelProps {
  draft: CvVersion;
  dna: CareerDna;
  opportunities: Opportunity[];
  activeTargetOpportunity: Opportunity | null;
  targetOpportunityId: string;
  customJobDescription: string;
  atsReport: RealTimeAtsReport;
  language: 'es' | 'en';
  activeTab: RightIntelligenceTab;
  onTabChange: (tab: RightIntelligenceTab) => void;
  focusedBulletIndex: number;
  onFocusedBulletIndexChange: (index: number) => void;
  onChangeDraft: React.Dispatch<React.SetStateAction<CvVersion>>;
  onSelectOpportunity: (oppId: string, opp: Opportunity | null) => void;
  onChangeCustomJd: (jd: string) => void;
  onAddSkillFromDna: (term: string) => void;
  onApplyAtsSuggestion: (sug: AtsActionSuggestion) => void;
  onCreateTailoredVersion: (newVersion: CvVersion) => Promise<void> | void;
}

export const CvRightIntelligencePanel: React.FC<CvRightIntelligencePanelProps> = ({
  draft,
  dna,
  opportunities,
  activeTargetOpportunity,
  targetOpportunityId,
  customJobDescription,
  atsReport,
  language,
  activeTab,
  onTabChange,
  focusedBulletIndex,
  onFocusedBulletIndexChange,
  onChangeDraft,
  onSelectOpportunity,
  onChangeCustomJd,
  onAddSkillFromDna,
  onApplyAtsSuggestion,
  onCreateTailoredVersion,
}) => {
  // Writing Assistant State
  const [style, setStyle] = React.useState<CvWritingStyle>('quantified-impact');
  const [userMetricContext, setUserMetricContext] = React.useState('');
  const [bulletLoading, setBulletLoading] = React.useState(false);
  const [bulletResult, setBulletResult] = React.useState<{
    original: string;
    improvedBullet: string;
    rationale: string;
    needsMetricClarification: boolean;
    clarificationPrompt: string;
  } | null>(null);

  const [summaryLoading, setSummaryLoading] = React.useState(false);
  const [summaryVariations, setSummaryVariations] = React.useState<
    Array<{ label: string; text: string }>
  >([]);

  // Tailoring & URL Parsing State
  const [vacancySearch, setVacancySearch] = React.useState('');
  const [externalUrl, setExternalUrl] = React.useState('');
  const [urlParsing, setUrlParsing] = React.useState(false);
  const [tailorLoading, setTailorLoading] = React.useState(false);
  const [panelError, setPanelError] = React.useState<string | null>(null);
  const [atsReanalyzeTick, setAtsReanalyzeTick] = React.useState(0);

  const currentBullet = draft.highlights[focusedBulletIndex] ?? draft.highlights[0] ?? '';

  const filteredOpportunities = React.useMemo(() => {
    const q = vacancySearch.trim().toLowerCase();
    const list = q
      ? opportunities.filter(
          (o) =>
            o.title.toLowerCase().includes(q) ||
            o.company.toLowerCase().includes(q) ||
            o.requiredSkills.some((s) => s.toLowerCase().includes(q)),
        )
      : opportunities;
    return list.slice(0, 60);
  }, [opportunities, vacancySearch]);

  const competencyEvidence = React.useMemo(
    () => analyzeCompetencyEvidence(dna, draft),
    [dna, draft],
  );

  async function handleOptimizeBullet() {
    if (!currentBullet.trim()) return;
    setBulletLoading(true);
    setPanelError(null);
    try {
      const res = await optimizeCvBulletWithAi({
        bullet: currentBullet,
        style,
        targetRole: draft.targetRole,
        userMetricContext: userMetricContext.trim() || undefined,
        dna,
        language,
      });
      setBulletResult({
        original: currentBullet,
        improvedBullet: res.improvedBullet,
        rationale: res.rationale,
        needsMetricClarification: res.needsMetricClarification,
        clarificationPrompt: res.clarificationPrompt,
      });
    } catch (err) {
      setPanelError(err instanceof Error ? err.message : 'Error optimizando el logro.');
    } finally {
      setBulletLoading(false);
    }
  }

  async function handleGenerateSummaries() {
    setSummaryLoading(true);
    setPanelError(null);
    try {
      const res = await generateCvSummariesWithAi({
        dna,
        targetRole: draft.targetRole,
        language,
      });
      setSummaryVariations(res.variations);
    } catch (err) {
      setPanelError(err instanceof Error ? err.message : 'Error generando resúmenes.');
    } finally {
      setSummaryLoading(false);
    }
  }

  async function handleImportJobUrl() {
    if (!externalUrl.trim()) return;
    setUrlParsing(true);
    setPanelError(null);
    try {
      const parsed = await parseExternalJobUrl(externalUrl.trim());
      onSelectOpportunity('custom', null);
      const mergedDesc = [
        parsed.title ? `Puesto: ${parsed.title}` : '',
        parsed.company ? `Empresa: ${parsed.company}` : '',
        parsed.extractedSkills.length ? `Skills: ${parsed.extractedSkills.join(', ')}` : '',
        parsed.description,
      ]
        .filter(Boolean)
        .join('\n');
      onChangeCustomJd(mergedDesc);
      if (parsed.title) {
        onChangeDraft((prev) => ({
          ...prev,
          targetRole: parsed.title,
          targetCompany: parsed.company || prev.targetCompany,
        }));
      }
    } catch (err) {
      setPanelError(err instanceof Error ? err.message : 'No se pudo leer la URL.');
    } finally {
      setUrlParsing(false);
    }
  }

  async function handleTailor(asNewVersion: boolean) {
    setTailorLoading(true);
    setPanelError(null);
    try {
      const roleTitle = activeTargetOpportunity?.title || draft.targetRole;
      const company = activeTargetOpportunity?.company || draft.targetCompany || 'Empresa objetivo';
      const jdText = [
        activeTargetOpportunity?.description || '',
        customJobDescription,
      ]
        .filter(Boolean)
        .join('\n');

      const res = await tailorCvWithAi({
        dna,
        targetRole: roleTitle,
        jobDescription: jdText,
        requiredSkills: activeTargetOpportunity?.requiredSkills ?? [],
        language,
      });

      const validSkills = res.recommendedSkillsOrder.filter((s) =>
        dna.skills.some((d) => d.toLowerCase() === s.toLowerCase()),
      );

      if (asNewVersion) {
        const created: CvVersion = {
          ...draft,
          id: `cv_${Date.now()}`,
          name: `${company} — ${roleTitle}`.slice(0, 60),
          targetRole: roleTitle,
          targetCompany: company,
          targetOpportunityId: activeTargetOpportunity?.id,
          customJobDescription: customJobDescription || undefined,
          summary: res.tailoredSummary || draft.summary,
          highlights: res.tailoredHighlights.length ? res.tailoredHighlights : draft.highlights,
          selectedSkills: validSkills.length ? validSkills : draft.selectedSkills,
          atsNotes: res.atsNotes,
          lastTailoredAt: new Date().toISOString(),
        };
        await onCreateTailoredVersion(created);
      } else {
        onChangeDraft((prev) => ({
          ...prev,
          targetRole: roleTitle,
          targetCompany: company,
          targetOpportunityId: activeTargetOpportunity?.id,
          customJobDescription: customJobDescription || undefined,
          summary: res.tailoredSummary || prev.summary,
          highlights: res.tailoredHighlights.length ? res.tailoredHighlights : prev.highlights,
          selectedSkills: validSkills.length ? validSkills : prev.selectedSkills,
          atsNotes: res.atsNotes,
          lastTailoredAt: new Date().toISOString(),
        }));
      }
    } catch (err) {
      setPanelError(err instanceof Error ? err.message : 'No se pudo adaptar el CV.');
    } finally {
      setTailorLoading(false);
    }
  }

  return (
    <aside
      aria-label="Panel de inteligencia IA, ATS y vacante"
      className="space-y-3 text-xs"
      data-print-hide="true"
    >
      {/* 4-Tab Switcher */}
      <div
        role="tablist"
        aria-label="Herramientas inteligentes del CV"
        className="grid grid-cols-4 gap-1 p-1 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
      >
        {(
          [
            { id: 'writing', label: 'Redacción' },
            { id: 'ats', label: `ATS ${atsReport.overallScore}` },
            { id: 'tailor', label: 'Vacante' },
            { id: 'quality', label: 'Calidad' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            role="tab"
            type="button"
            aria-selected={activeTab === tab.id}
            onClick={() => onTabChange(tab.id)}
            className={`py-1.5 px-2 rounded-lg font-semibold transition-colors whitespace-nowrap tabular-nums ${
              activeTab === tab.id
                ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {panelError && (
        <div className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 p-3 text-red-700 dark:text-red-300">
          {panelError}
        </div>
      )}

      {/* Tab 1: AI Writing Assistant */}
      {activeTab === 'writing' && (
        <div className="space-y-3">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <div className="flex items-center gap-2">
              <Wand2 className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-50">
                Optimizador de logros (Honestidad estricta)
              </h3>
            </div>

            <div>
              <label htmlFor="ai-bullet-select" className="block mb-1 text-slate-500 dark:text-slate-400">
                Logro seleccionado ({draft.highlights.length})
              </label>
              <select
                id="ai-bullet-select"
                value={focusedBulletIndex}
                onChange={(e) => {
                  onFocusedBulletIndexChange(Number(e.target.value));
                  setBulletResult(null);
                }}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              >
                {draft.highlights.map((h, i) => (
                  <option key={i} value={i}>
                    #{i + 1}: {h.slice(0, 65)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="ai-writing-style" className="block mb-1 text-slate-500 dark:text-slate-400">
                Estilo de redacción
              </label>
              <select
                id="ai-writing-style"
                value={style}
                onChange={(e) => setStyle(e.target.value as CvWritingStyle)}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              >
                {WRITING_STYLE_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label} — {opt.description}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="ai-metric-context" className="block mb-1 text-slate-500 dark:text-slate-400">
                Dato o métrica real adicional (opcional, si existe)
              </label>
              <input
                id="ai-metric-context"
                type="text"
                value={userMetricContext}
                onChange={(e) => setUserMetricContext(e.target.value)}
                placeholder="Ej. 120 usuarios activos, reducción del 25%..."
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>

            <button
              type="button"
              disabled={bulletLoading || !currentBullet.trim()}
              onClick={() => void handleOptimizeBullet()}
              className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg font-semibold bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 disabled:opacity-50"
            >
              {bulletLoading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Sparkles className="w-3.5 h-3.5" />
              )}
              Mejorar logro seleccionado
            </button>

            {bulletResult && (
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
                <div className="space-y-1">
                  <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    Original
                  </p>
                  <p className="p-2 rounded-lg bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-400 line-through">
                    {bulletResult.original}
                  </p>
                </div>
                <div className="space-y-1">
                  <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                    Propuesta optimizada
                  </p>
                  <p className="p-2 rounded-lg border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/60 dark:bg-emerald-950/30 text-slate-900 dark:text-slate-100">
                    {bulletResult.improvedBullet}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {bulletResult.rationale}
                  </p>
                </div>

                {bulletResult.needsMetricClarification && bulletResult.clarificationPrompt && (
                  <div className="p-2.5 rounded-lg border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/30 text-[11px] text-amber-800 dark:text-amber-300">
                    <span className="font-semibold block">Falta evidencia numérica verificable:</span>
                    {bulletResult.clarificationPrompt}
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => {
                    onChangeDraft((prev) => {
                      const next = [...prev.highlights];
                      next[focusedBulletIndex] = bulletResult.improvedBullet;
                      return { ...prev, highlights: next };
                    });
                    setBulletResult(null);
                  }}
                  className="w-full py-1.5 px-3 rounded-lg font-semibold bg-blue-600 text-white hover:bg-blue-700"
                >
                  Aplicar al documento
                </button>
              </div>
            )}
          </div>

          {/* 3-Variation Summary Generator */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-50">
                Resumen profesional (3 enfoques)
              </h3>
              <button
                type="button"
                disabled={summaryLoading}
                onClick={() => void handleGenerateSummaries()}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-medium border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
              >
                {summaryLoading ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : (
                  <Sparkles className="w-3 h-3" />
                )}
                Generar
              </button>
            </div>

            {summaryVariations.length > 0 ? (
              <div className="space-y-2">
                {summaryVariations.map((v, i) => (
                  <div
                    key={i}
                    className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 space-y-1.5"
                  >
                    <p className="font-semibold text-slate-800 dark:text-slate-100">{v.label}</p>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                      {v.text}
                    </p>
                    <button
                      type="button"
                      onClick={() => onChangeDraft((p) => ({ ...p, summary: v.text }))}
                      className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                    >
                      Usar este resumen
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Genera 3 resúmenes basados exclusivamente en tu Career DNA para el puesto actual.
              </p>
            )}
          </div>
        </div>
      )}

      {/* Tab 2: Real-Time ATS Analyzer */}
      {activeTab === 'ats' && (
        <div key={atsReanalyzeTick} className="space-y-2">
          <AtsRealtimePanel
            report={atsReport}
            onAddSkillFromDna={onAddSkillFromDna}
            onApplySuggestion={onApplyAtsSuggestion}
            onReanalyze={() => setAtsReanalyzeTick((t) => t + 1)}
          />
          <p className="px-1 text-[11px] text-slate-500 dark:text-slate-400">
            {atsReport.methodologyDisclaimer}
          </p>
        </div>
      )}

      {/* Tab 3: Job Description Tailoring Engine */}
      {activeTab === 'tailor' && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex items-center gap-2">
            <Briefcase className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-50">
              Adaptar CV a una vacante
            </h3>
          </div>

          <div className="space-y-2">
            <label htmlFor="tailor-search-opp" className="block text-slate-500 dark:text-slate-400">
              Buscar vacante de Empleos o Fortune 500
            </label>
            <input
              id="tailor-search-opp"
              type="text"
              value={vacancySearch}
              onChange={(e) => setVacancySearch(e.target.value)}
              placeholder="Empresa, puesto o tecnología..."
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
            <select
              aria-label="Seleccionar vacante objetivo"
              value={targetOpportunityId}
              onChange={(e) => {
                const nextId = e.target.value;
                if (nextId === 'custom') {
                  onSelectOpportunity('custom', null);
                } else {
                  const found = opportunities.find((o) => o.id === nextId) ?? null;
                  onSelectOpportunity(nextId, found);
                }
              }}
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            >
              {filteredOpportunities.map((opp) => (
                <option key={opp.id} value={opp.id}>
                  {opp.title} — {opp.company} ({opp.country})
                </option>
              ))}
              <option value="custom">Vacante externa / texto personalizado</option>
            </select>
          </div>

          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1.5">
            <label htmlFor="tailor-job-url" className="block text-slate-500 dark:text-slate-400">
              O importar desde URL pública de vacante
            </label>
            <div className="flex gap-1.5">
              <input
                id="tailor-job-url"
                type="url"
                value={externalUrl}
                onChange={(e) => setExternalUrl(e.target.value)}
                placeholder="https://careers.company.com/..."
                className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
              <button
                type="button"
                disabled={urlParsing || !externalUrl.trim()}
                onClick={() => void handleImportJobUrl()}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 shrink-0"
              >
                {urlParsing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Link2 className="w-3.5 h-3.5" />}
                Leer
              </button>
            </div>
          </div>

          <div>
            <label htmlFor="tailor-custom-jd" className="block mb-1 text-slate-500 dark:text-slate-400">
              Descripción / requisitos de la vacante
            </label>
            <textarea
              id="tailor-custom-jd"
              rows={4}
              value={customJobDescription}
              onChange={(e) => onChangeCustomJd(e.target.value)}
              placeholder="Pega aquí los requisitos del puesto para medir keywords en tiempo real y generar adaptación..."
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
          </div>

          <div className="space-y-2 pt-1">
            <button
              type="button"
              disabled={tailorLoading}
              onClick={() => void handleTailor(true)}
              className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg font-semibold bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {tailorLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
              Crear nueva versión adaptada
            </button>
            <button
              type="button"
              disabled={tailorLoading}
              onClick={() => void handleTailor(false)}
              className="w-full py-1.5 px-3 rounded-lg font-medium border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
            >
              Adaptar la versión actual en su lugar
            </button>
          </div>
        </div>
      )}

      {/* Tab 4: Quality Center & 10-Category Competency Evidence */}
      {activeTab === 'quality' && (
        <div className="space-y-3">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-50">
              Centro de calidad del CV
            </h3>
            <ul className="space-y-2">
              {atsReport.qualityCenter.map((item) => (
                <li key={item.id} className="flex items-start gap-2 text-[11px]">
                  {item.status === 'good' ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                  ) : (
                    <AlertCircle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                  )}
                  <div>
                    <p className="font-semibold text-slate-800 dark:text-slate-100">{item.label}</p>
                    <p className="text-slate-500 dark:text-slate-400">{item.detail}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-50">
              Matriz de competencias con evidencia
            </h3>
            {competencyEvidence.length === 0 ? (
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Añade habilidades a tu CV o Perfil Maestro para visualizar respaldo por categoría.
              </p>
            ) : (
              <div className="space-y-2.5">
                {competencyEvidence.map((cat) => (
                  <div
                    key={cat.id}
                    className="pb-2 last:pb-0 border-b last:border-b-0 border-slate-100 dark:border-slate-800 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-800 dark:text-slate-100">
                        {cat.label}
                      </span>
                      <span
                        className={`text-[11px] font-medium ${
                          cat.strength === 'strong'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : cat.strength === 'moderate'
                              ? 'text-blue-600 dark:text-blue-400'
                              : 'text-amber-600 dark:text-amber-400'
                        }`}
                      >
                        {cat.strength === 'strong'
                          ? 'Evidencia sólida'
                          : cat.strength === 'moderate'
                            ? 'Respaldo parcial'
                            : 'Sin evidencia en logros'}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300">
                      {cat.matchedSkills.join(' · ')}
                    </p>
                    {cat.evidenceSources.length > 0 && (
                      <p className="text-[10px] text-slate-400">
                        Respaldo: {cat.evidenceSources.join(' / ')}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </aside>
  );
};
