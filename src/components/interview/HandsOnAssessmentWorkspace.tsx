import React from 'react';
import {
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Code2,
  Lightbulb,
  Loader2,
  Play,
  RotateCcw,
  Send,
  XCircle,
} from 'lucide-react';
import type {
  AssessmentDomain,
  HandsOnAssessmentFeedback,
  HandsOnAssessmentTask,
  InterviewPracticeSession,
} from '../../types/radar';
import {
  ASSESSMENT_DOMAIN_LABELS,
  computeFinanceSheetTotals,
} from '../../utils/interviewEngine';
import {
  ASSESSMENT_CATALOG,
  materializeCatalogTask,
  type AssessmentCatalogItem,
} from '../../utils/assessmentCatalog';
import {
  runJsCodeInSandbox,
  type SandboxTestResult,
} from '../../utils/codeSandboxRunner';
import { evaluateHandsOnAssessment } from '../../services/aiService';

function renderInlineCode(text: string): React.ReactNode {
  const parts = text.split(/(`[^`]+`)/g);
  return parts.map((part, idx) =>
    part.startsWith('`') && part.endsWith('`') && part.length > 2 ? (
      <code
        key={idx}
        className="px-1 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-mono text-[11px] text-slate-900 dark:text-slate-100"
      >
        {part.slice(1, -1)}
      </code>
    ) : (
      <React.Fragment key={idx}>{part}</React.Fragment>
    ),
  );
}

interface HandsOnAssessmentWorkspaceProps {
  task: HandsOnAssessmentTask;
  uid: string;
  language: 'es' | 'en';
  onSaveResult: (session: InterviewPracticeSession) => Promise<void> | void;
}

const DOMAIN_FILTER_OPTIONS: Array<{ value: 'all' | AssessmentDomain; es: string; en: string }> = [
  { value: 'all', es: 'Todos', en: 'All' },
  { value: 'coding', es: 'Código / LeetCode', en: 'Coding / LeetCode' },
  { value: 'finance-sheet', es: 'Finanzas', en: 'Finance' },
  { value: 'case-strategy', es: 'Caso / Estrategia', en: 'Case / Strategy' },
  { value: 'design-critique', es: 'Producto / UX', en: 'Product / UX' },
  { value: 'sales-roleplay', es: 'Ventas', en: 'Sales' },
  { value: 'research-design', es: 'Investigación / ML', en: 'Research / ML' },
];

export const HandsOnAssessmentWorkspace: React.FC<HandsOnAssessmentWorkspaceProps> = ({
  task: defaultTask,
  uid,
  language,
  onSaveResult,
}) => {
  const isEn = language === 'en';
  const [domainFilter, setDomainFilter] = React.useState<'all' | AssessmentDomain>('all');
  const [difficultyFilter, setDifficultyFilter] = React.useState<'all' | 'easy' | 'medium' | 'hard'>('all');
  const [selectedCatalogId, setSelectedCatalogId] = React.useState<string>(() => {
    const matched = ASSESSMENT_CATALOG.find((item) => item.domain === defaultTask.domain);
    return matched?.id || ASSESSMENT_CATALOG[0].id;
  });

  const filteredCatalog = React.useMemo(() => {
    return ASSESSMENT_CATALOG.filter((item) => {
      if (domainFilter !== 'all' && item.domain !== domainFilter) return false;
      if (difficultyFilter !== 'all' && item.difficulty !== difficultyFilter) return false;
      return true;
    });
  }, [domainFilter, difficultyFilter]);

  const activeCatalogItem: AssessmentCatalogItem | undefined = React.useMemo(() => {
    return ASSESSMENT_CATALOG.find((item) => item.id === selectedCatalogId);
  }, [selectedCatalogId]);

  const activeTask: HandsOnAssessmentTask = React.useMemo(() => {
    if (activeCatalogItem) {
      return materializeCatalogTask(activeCatalogItem, {
        company: defaultTask.company,
        roleTitle: defaultTask.roleTitle,
        language,
      });
    }
    return defaultTask;
  }, [activeCatalogItem, defaultTask, language]);

  const [code, setCode] = React.useState(activeTask.starterCode || '');
  const [testResults, setTestResults] = React.useState<SandboxTestResult[]>([]);
  const [runningTests, setRunningTests] = React.useState(false);
  const [showHints, setShowHints] = React.useState(false);
  const [showSolution, setShowSolution] = React.useState(false);

  const [sheetRows, setSheetRows] = React.useState(activeTask.spreadsheetRows || []);
  const [promptAnswers, setPromptAnswers] = React.useState<Record<string, string>>({});
  const [secondsLeft, setSecondsLeft] = React.useState(activeTask.timeLimitMinutes * 60);
  const [timerRunning, setTimerRunning] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const [feedback, setFeedback] = React.useState<HandsOnAssessmentFeedback | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);

  React.useEffect(() => {
    setCode(activeTask.starterCode || '');
    setTestResults([]);
    setShowHints(false);
    setShowSolution(false);
    setSheetRows(activeTask.spreadsheetRows || []);
    setPromptAnswers({});
    setSecondsLeft(activeTask.timeLimitMinutes * 60);
    setTimerRunning(false);
    setFeedback(null);
    setNotice(null);
  }, [activeTask.id, activeTask.timeLimitMinutes, activeTask.starterCode, activeTask.spreadsheetRows]);

  React.useEffect(() => {
    if (!timerRunning || secondsLeft <= 0) return;
    const id = window.setInterval(() => {
      setSecondsLeft((s) => Math.max(0, s - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning, secondsLeft]);

  const financeTotals = React.useMemo(
    () => (activeTask.domain === 'finance-sheet' ? computeFinanceSheetTotals(sheetRows) : null),
    [sheetRows, activeTask.domain],
  );

  async function handleRunTests() {
    if (!activeTask.testCases?.length) return;
    setRunningTests(true);
    try {
      const outcome = await runJsCodeInSandbox(code, activeTask.testCases, 2000);
      setTestResults(outcome.results);
      if (!timerRunning) setTimerRunning(true);
    } finally {
      setRunningTests(false);
    }
  }

  function handleEditorKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      if (!runningTests && activeTask.testCases?.length) {
        void handleRunTests();
      }
      return;
    }
    if (e.key === 'Tab') {
      e.preventDefault();
      const el = e.currentTarget;
      const start = el.selectionStart;
      const end = el.selectionEnd;
      const next = `${code.slice(0, start)}  ${code.slice(end)}`;
      setCode(next);
      window.requestAnimationFrame(() => {
        el.selectionStart = start + 2;
        el.selectionEnd = start + 2;
      });
    }
  }

  async function handleSubmit() {
    setSubmitting(true);
    setNotice(null);

    let submissionText = '';
    let testSummary = '';
    let latestResults = testResults;

    if (activeTask.domain === 'coding') {
      if (activeTask.testCases?.length && latestResults.length === 0) {
        const outcome = await runJsCodeInSandbox(code, activeTask.testCases, 2000);
        latestResults = outcome.results;
        setTestResults(latestResults);
      }
      const passed = latestResults.filter((r) => r.passed).length;
      testSummary = `${passed}/${latestResults.length} unit tests passed in isolated sandbox`;
      submissionText = code;
    } else if (activeTask.domain === 'finance-sheet') {
      const rowsText = sheetRows
        .map((r) => `${r.metric}: Y1=${r.year1}, Y2=${r.year2}, Y3=${r.year3} ${r.unit}`)
        .join('\n');
      const totalsText = financeTotals
        ? `Y3 EBITDA Margin=${financeTotals.year3.ebitdaMarginPct}%, Y3 FCF=${financeTotals.year3.fcf}K USD`
        : '';
      const promptsText = (activeTask.structuredPrompts || [])
        .map((p) => `${p.label}:\n${promptAnswers[p.id] || '(Sin respuesta)'}`)
        .join('\n\n');
      testSummary = totalsText;
      submissionText = `${rowsText}\n${totalsText}\n\n${promptsText}`;
    } else {
      submissionText = (activeTask.structuredPrompts || [])
        .map((p) => `${p.label}:\n${promptAnswers[p.id] || '(Sin respuesta)'}`)
        .join('\n\n');
    }

    let resultFeedback: HandsOnAssessmentFeedback;
    try {
      resultFeedback = await evaluateHandsOnAssessment({
        roleTitle: activeTask.roleTitle,
        company: activeTask.company,
        domain: activeTask.domain,
        title: activeTask.title,
        scenario: activeTask.scenario,
        submissionText,
        testSummary,
        language,
      });
    } catch {
      const passedCount = latestResults.filter((t) => t.passed).length;
      const totalTests = activeTask.testCases?.length || 0;
      const wordCount = submissionText.trim().split(/\s+/).filter(Boolean).length;
      const computedScore =
        activeTask.domain === 'coding' && totalTests > 0
          ? Math.round((passedCount / totalTests) * 85 + (wordCount > 15 ? 10 : 5))
          : activeTask.domain === 'finance-sheet' && financeTotals
            ? Math.min(95, (financeTotals.year3.fcf > 0 ? 78 : 62) + Math.min(17, Math.floor(wordCount / 8)))
            : Math.min(92, Math.max(45, 45 + Math.round(wordCount / 4)));

      resultFeedback = {
        score: Math.max(0, Math.min(100, computedScore)),
        summary: isEn
          ? 'Evaluated using local deterministic rubric (no active AI key configured).'
          : 'Evaluación generada con rúbrica local determinista (sin conexión activa al evaluador IA).',
        strengths: [
          activeTask.domain === 'coding'
            ? isEn
              ? `Executed sandbox tests: ${passedCount}/${totalTests} passed.`
              : `Pruebas ejecutadas en sandbox aislado: ${passedCount}/${totalTests} aprobadas.`
            : isEn
              ? `Structured submission completed for ${activeTask.company} (${wordCount} words).`
              : `Respuesta estructurada completada para ${activeTask.company} (${wordCount} palabras).`,
        ],
        improvements: [
          isEn
            ? 'Double-check edge cases, state exact time/space complexity, and quantify trade-offs.'
            : 'Verifica casos límite, indica la complejidad exacta y cuantifica tus trade-offs.',
        ],
        rubricBreakdown: activeTask.evaluationCriteria.map((crit, idx) => ({
          key: `crit_${idx}`,
          label: crit.slice(0, 60),
          score: computedScore,
          comment: isEn ? 'Scored via local rubric.' : 'Criterio verificado con rúbrica local.',
        })),
        betterApproach: isEn
          ? 'Walk through your solution out loud with one edge case and exact Big-O complexity.'
          : 'Explica tu solución en voz alta probando un caso límite y justificando complejidad Big-O.',
      };
      setNotice(isEn ? 'Evaluated with local rubric.' : 'Evaluado con rúbrica local determinista.');
    }

    setFeedback(resultFeedback);
    await onSaveResult({
      id: `assess_${Date.now()}`,
      uid,
      roleTitle: activeTask.roleTitle,
      company: activeTask.company,
      category: activeTask.domain === 'coding' ? 'technical' : 'mixed',
      question: `[${activeTask.categoryLabel || ASSESSMENT_DOMAIN_LABELS[activeTask.domain]}] ${activeTask.title}`,
      userAnswer: submissionText.slice(0, 4500),
      feedbackSummary: resultFeedback.summary,
      strengths: resultFeedback.strengths,
      improvements: resultFeedback.improvements,
      score: resultFeedback.score,
      mode: 'assessment',
      assessmentDomain: activeTask.domain,
      competencyScores: resultFeedback.rubricBreakdown,
    });
    setSubmitting(false);
  }

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const ss = String(secondsLeft % 60).padStart(2, '0');
  const passedCount = testResults.filter((r) => r.passed).length;

  const difficultyLabel = (diff?: 'easy' | 'medium' | 'hard') => {
    if (diff === 'easy') return isEn ? 'Easy' : 'Fácil';
    if (diff === 'hard') return isEn ? 'Hard' : 'Difícil';
    return isEn ? 'Medium' : 'Media';
  };

  const difficultyClass = (diff?: 'easy' | 'medium' | 'hard') => {
    if (diff === 'easy') return 'text-emerald-700 dark:text-emerald-400';
    if (diff === 'hard') return 'text-red-700 dark:text-red-400';
    return 'text-amber-700 dark:text-amber-400';
  };

  return (
    <div className="space-y-5">
      {/* Real Company & LeetCode Problem Catalog Browser */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-50">
              {isEn ? 'Real company & LeetCode problem bank' : 'Banco de retos reales de empresas y LeetCode'}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {isEn
                ? `${ASSESSMENT_CATALOG.length} interactive challenges modeled after real OA, coding, finance, consulting, and ML loops.`
                : `${ASSESSMENT_CATALOG.length} retos interactivos basados en pruebas reales (OA, LeetCode, banca, consultoría y ML).`}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0 text-xs">
            <select
              aria-label={isEn ? 'Filter by domain' : 'Filtrar por área'}
              value={domainFilter}
              onChange={(e) => setDomainFilter(e.target.value as 'all' | AssessmentDomain)}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            >
              {DOMAIN_FILTER_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {isEn ? opt.en : opt.es}
                </option>
              ))}
            </select>
            <select
              aria-label={isEn ? 'Filter by difficulty' : 'Filtrar por dificultad'}
              value={difficultyFilter}
              onChange={(e) => setDifficultyFilter(e.target.value as 'all' | 'easy' | 'medium' | 'hard')}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            >
              <option value="all">{isEn ? 'All levels' : 'Toda dificultad'}</option>
              <option value="easy">{isEn ? 'Easy' : 'Fácil'}</option>
              <option value="medium">{isEn ? 'Medium' : 'Media'}</option>
              <option value="hard">{isEn ? 'Hard' : 'Difícil'}</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 pt-1 max-h-52 overflow-y-auto pr-1">
          {filteredCatalog.map((item) => {
            const active = item.id === selectedCatalogId;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSelectedCatalogId(item.id)}
                className={`text-left px-3 py-2.5 rounded-lg border transition-colors space-y-1 ${
                  active
                    ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/30 dark:border-blue-500'
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className={`font-semibold ${difficultyClass(item.difficulty)}`}>
                    {difficultyLabel(item.difficulty)}
                  </span>
                  <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    {item.timeLimitMinutes}m
                  </span>
                </div>
                <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                  {isEn ? item.titleEn : item.titleEs}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {item.companyStyles.slice(0, 3).join(' · ')}
                </p>
              </button>
            );
          })}
          {filteredCatalog.length === 0 && (
            <p className="col-span-full text-xs text-slate-500 dark:text-slate-400 py-3 text-center">
              {isEn ? 'No challenges match this filter.' : 'Ningún reto coincide con este filtro.'}
            </p>
          )}
        </div>
      </div>

      {/* Main Split-Pane LeetCode / Assessment Studio */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Left Pane: Problem Statement, Examples, Constraints, Hints */}
        <div className="xl:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                <span className={`font-semibold ${difficultyClass(activeTask.difficulty)}`}>
                  {difficultyLabel(activeTask.difficulty)}
                </span>
                <span aria-hidden="true">·</span>
                <span>{activeTask.categoryLabel || ASSESSMENT_DOMAIN_LABELS[activeTask.domain]}</span>
              </div>
              <h3 className="text-lg font-bold text-slate-900 dark:text-slate-50 leading-snug">
                {activeTask.title}
              </h3>
              {activeTask.expectedComplexity && (
                <p className="text-[11px] font-mono text-blue-700 dark:text-blue-400">
                  {activeTask.expectedComplexity}
                </p>
              )}
              {activeTask.companyStyles?.length ? (
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {isEn ? 'Asked style:' : 'Estilo frecuente en:'}{' '}
                  <span className="font-medium text-slate-700 dark:text-slate-300">
                    {activeTask.companyStyles.join(' · ')}
                  </span>
                </p>
              ) : null}
            </div>
          </div>

          <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
            {renderInlineCode(activeTask.scenario)}
          </p>

          {activeTask.examples && activeTask.examples.length > 0 && (
            <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                {isEn ? 'Examples' : 'Ejemplos'}
              </p>
              {activeTask.examples.map((ex, i) => (
                <div
                  key={i}
                  className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 font-mono text-[11px] space-y-1 text-slate-800 dark:text-slate-200 border border-slate-100 dark:border-slate-800"
                >
                  <div>
                    <span className="text-slate-500 dark:text-slate-400">Input: </span>
                    {ex.input}
                  </div>
                  <div>
                    <span className="text-slate-500 dark:text-slate-400">Output: </span>
                    <span className="font-semibold text-blue-700 dark:text-blue-400">{ex.output}</span>
                  </div>
                  {ex.explanation && (
                    <div className="font-sans text-slate-600 dark:text-slate-400 pt-0.5">
                      {ex.explanation}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {activeTask.constraints && activeTask.constraints.length > 0 && (
            <div className="space-y-1.5 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
              <p className="font-semibold text-slate-900 dark:text-slate-100">
                {isEn ? 'Constraints' : 'Restricciones'}
              </p>
              <ul className="list-disc pl-4 space-y-0.5 font-mono text-[11px] text-slate-600 dark:text-slate-300">
                {activeTask.constraints.map((c, i) => (
                  <li key={i}>{c}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
            <p className="font-semibold text-slate-900 dark:text-slate-100">
              {isEn ? 'Requirements & grading rubric' : 'Requisitos y criterios de evaluación'}
            </p>
            <ul className="list-disc pl-4 space-y-1 text-slate-600 dark:text-slate-300">
              {activeTask.instructions.map((inst, i) => (
                <li key={i}>{renderInlineCode(inst)}</li>
              ))}
            </ul>
            <ul className="list-disc pl-4 space-y-1 text-slate-500 dark:text-slate-400 pt-1">
              {activeTask.evaluationCriteria.map((crit, i) => (
                <li key={i}>{renderInlineCode(crit)}</li>
              ))}
            </ul>
          </div>

          {activeTask.hints && activeTask.hints.length > 0 && (
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setShowHints((v) => !v)}
                className="w-full flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-200 hover:text-blue-600 dark:hover:text-blue-400"
              >
                <span className="inline-flex items-center gap-1.5">
                  <Lightbulb className="w-3.5 h-3.5 text-amber-500" />
                  {isEn ? `Hints (${activeTask.hints.length})` : `Pistas progresivas (${activeTask.hints.length})`}
                </span>
                {showHints ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
              </button>
              {showHints && (
                <ol className="mt-2 list-decimal pl-4 space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
                  {activeTask.hints.map((hint, i) => (
                    <li key={i}>{renderInlineCode(hint)}</li>
                  ))}
                </ol>
              )}
            </div>
          )}
        </div>

        {/* Right Pane: Interactive Workspace (Code Editor / Finance Sheet / Case Prompts) */}
        <div className="xl:col-span-7 space-y-4">
          {/* Timer & Action Bar */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                <Clock className="w-3.5 h-3.5 text-slate-500" />
                {mm}:{ss}
              </span>
              <button
                type="button"
                onClick={() => setTimerRunning((v) => !v)}
                className="px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                {timerRunning ? (isEn ? 'Pause' : 'Pausar') : isEn ? 'Start timer' : 'Iniciar reloj'}
              </button>
            </div>

            {activeTask.domain === 'coding' && (
              <div className="flex flex-wrap items-center gap-2">
                {activeTask.referenceSolution && (
                  <button
                    type="button"
                    onClick={() => setShowSolution((v) => !v)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    <BookOpen className="w-3.5 h-3.5" />
                    {showSolution
                      ? isEn ? 'Hide solution' : 'Ocultar solución'
                      : isEn ? 'Reference' : 'Solución guía'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setCode(activeTask.starterCode || '');
                    setTestResults([]);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  {isEn ? 'Reset' : 'Restablecer'}
                </button>
                <button
                  type="button"
                  onClick={() => void handleRunTests()}
                  disabled={runningTests}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 hover:opacity-90"
                >
                  {runningTests ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
                  {isEn ? 'Run tests' : 'Ejecutar tests'}
                </button>
              </div>
            )}
          </div>

          {activeTask.domain === 'coding' && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
              <div className="px-4 py-2 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                <label htmlFor="coding-sandbox-editor" className="inline-flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-300">
                  <Code2 className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                  JavaScript · Web Worker Sandbox
                </label>
                <div className="flex items-center gap-3">
                  {testResults.length > 0 && (
                    <span
                      className={`font-mono font-semibold tabular-nums ${
                        passedCount === testResults.length
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-amber-700 dark:text-amber-400'
                      }`}
                    >
                      {passedCount === testResults.length
                        ? isEn ? `Accepted ${passedCount}/${testResults.length}` : `Aceptado ${passedCount}/${testResults.length}`
                        : `${passedCount}/${testResults.length}`}
                    </span>
                  )}
                  <span className="hidden sm:inline">
                    {isEn ? 'Tab indents · ⌘/Ctrl+Enter runs' : 'Tab indenta · ⌘/Ctrl+Enter ejecuta'}
                  </span>
                </div>
              </div>
              <textarea
                id="coding-sandbox-editor"
                rows={13}
                spellCheck={false}
                value={code}
                onKeyDown={handleEditorKeyDown}
                onChange={(e) => setCode(e.target.value)}
                className="w-full font-mono text-xs leading-relaxed p-4 bg-slate-950 text-slate-100 focus:outline-none focus:ring-2 focus:ring-inset focus:ring-blue-500"
              />

              {showSolution && activeTask.referenceSolution && (
                <div className="p-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-800 dark:text-slate-200">
                      {isEn ? 'Reference optimal solution' : 'Solución óptima de referencia'}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setCode(activeTask.referenceSolution || '');
                        setTestResults([]);
                      }}
                      className="text-blue-600 dark:text-blue-400 hover:underline font-medium"
                    >
                      {isEn ? 'Load into editor' : 'Cargar en el editor'}
                    </button>
                  </div>
                  <pre className="p-3 rounded-lg bg-slate-900 text-slate-100 font-mono text-[11px] overflow-x-auto leading-relaxed">
                    {activeTask.referenceSolution}
                  </pre>
                </div>
              )}

              {testResults.length > 0 && (
                <div className="p-4 border-t border-slate-200 dark:border-slate-800 space-y-2 text-xs">
                  <p className="font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                    {passedCount === testResults.length
                      ? isEn
                        ? `Accepted — ${passedCount}/${testResults.length} test cases passed`
                        : `Aceptado — ${passedCount}/${testResults.length} casos de prueba aprobados`
                      : isEn
                        ? `${passedCount}/${testResults.length} test cases passed`
                        : `${passedCount}/${testResults.length} casos de prueba aprobados`}
                  </p>
                  <div className="space-y-1.5">
                    {testResults.map((res) => (
                      <div
                        key={res.id}
                        className={`p-2.5 rounded-lg border flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                          res.passed
                            ? 'border-emerald-200 dark:border-emerald-900/50 bg-emerald-50/50 dark:bg-emerald-950/20'
                            : 'border-red-200 dark:border-red-900/50 bg-red-50/50 dark:bg-red-950/20'
                        }`}
                      >
                        <span className="inline-flex items-center gap-1.5 font-medium text-slate-800 dark:text-slate-200">
                          {res.passed ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                          ) : (
                            <XCircle className="w-3.5 h-3.5 text-red-600 dark:text-red-400 shrink-0" />
                          )}
                          {res.label}
                        </span>
                        <span className="font-mono text-[11px] text-slate-600 dark:text-slate-400 tabular-nums">
                          {res.error
                            ? res.error
                            : `${isEn ? 'Expected' : 'Esperado'}: ${res.expectedJson} · ${isEn ? 'Got' : 'Obtenido'}: ${res.actualJson}`}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {activeTask.domain === 'finance-sheet' && financeTotals && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
              <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-50">
                {isEn ? 'Editable Financial Model (K USD)' : 'Modelo Financiero Editable (en K USD)'}
              </h4>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                      <th className="py-2 pr-3 font-medium">{isEn ? 'Line Item' : 'Partida'}</th>
                      <th className="py-2 px-2 font-medium text-right">{isEn ? 'Year 1' : 'Año 1'}</th>
                      <th className="py-2 px-2 font-medium text-right">{isEn ? 'Year 2' : 'Año 2'}</th>
                      <th className="py-2 px-2 font-medium text-right">{isEn ? 'Year 3' : 'Año 3'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {sheetRows.map((row, idx) => (
                      <tr key={row.id}>
                        <td className="py-2 pr-3 font-medium text-slate-800 dark:text-slate-200">
                          {row.metric}
                        </td>
                        {(['year1', 'year2', 'year3'] as const).map((yr) => (
                          <td key={yr} className="py-1.5 px-2 text-right">
                            <input
                              type="number"
                              aria-label={`${row.metric} ${yr}`}
                              value={row[yr]}
                              onChange={(e) => {
                                const val = Number(e.target.value) || 0;
                                setSheetRows((prev) => {
                                  const next = [...prev];
                                  next[idx] = { ...row, [yr]: val };
                                  return next;
                                });
                              }}
                              className="w-24 text-right font-mono tabular-nums px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                            />
                          </td>
                        ))}
                      </tr>
                    ))}
                    <tr className="bg-slate-50/70 dark:bg-slate-800/40 font-semibold">
                      <td className="py-2 pr-3 text-slate-800 dark:text-slate-200">
                        {isEn ? 'Gross Profit' : 'Utilidad Bruta'}
                      </td>
                      <td className="py-2 px-2 text-right font-mono tabular-nums">{financeTotals.year1.grossProfit}</td>
                      <td className="py-2 px-2 text-right font-mono tabular-nums">{financeTotals.year2.grossProfit}</td>
                      <td className="py-2 px-2 text-right font-mono tabular-nums">{financeTotals.year3.grossProfit}</td>
                    </tr>
                    <tr className="bg-slate-50/70 dark:bg-slate-800/40 font-semibold">
                      <td className="py-2 pr-3 text-slate-800 dark:text-slate-200">EBITDA / Margin %</td>
                      <td className="py-2 px-2 text-right font-mono tabular-nums">
                        {financeTotals.year1.ebitda} ({financeTotals.year1.ebitdaMarginPct}%)
                      </td>
                      <td className="py-2 px-2 text-right font-mono tabular-nums">
                        {financeTotals.year2.ebitda} ({financeTotals.year2.ebitdaMarginPct}%)
                      </td>
                      <td className="py-2 px-2 text-right font-mono tabular-nums">
                        {financeTotals.year3.ebitda} ({financeTotals.year3.ebitdaMarginPct}%)
                      </td>
                    </tr>
                    <tr className="bg-blue-50/50 dark:bg-blue-950/30 font-bold">
                      <td className="py-2 pr-3 text-slate-900 dark:text-slate-50">
                        {isEn ? 'Free Cash Flow (FCF)' : 'Flujo de Caja Libre (FCF)'}
                      </td>
                      <td className="py-2 px-2 text-right font-mono tabular-nums">{financeTotals.year1.fcf}</td>
                      <td className="py-2 px-2 text-right font-mono tabular-nums">{financeTotals.year2.fcf}</td>
                      <td className="py-2 px-2 text-right font-mono tabular-nums">{financeTotals.year3.fcf}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTask.structuredPrompts && activeTask.structuredPrompts.length > 0 && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
              {activeTask.structuredPrompts.map((prompt) => (
                <div key={prompt.id} className="space-y-1.5 text-xs">
                  <label
                    htmlFor={`prompt_${prompt.id}`}
                    className="block font-semibold text-slate-800 dark:text-slate-200"
                  >
                    {prompt.label}
                  </label>
                  <textarea
                    id={`prompt_${prompt.id}`}
                    rows={3}
                    value={promptAnswers[prompt.id] || ''}
                    onChange={(e) =>
                      setPromptAnswers((prev) => ({ ...prev, [prompt.id]: e.target.value }))
                    }
                    placeholder={prompt.placeholder}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  />
                </div>
              ))}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {notice || (isEn
                ? 'Submit to receive rubric-based scoring saved in your history.'
                : 'Al enviar, recibirás evaluación por rúbrica guardada en tu historial.')}
            </span>
            <button
              type="button"
              onClick={() => void handleSubmit()}
              disabled={submitting}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs font-semibold bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              {isEn ? 'Submit & evaluate' : 'Enviar y evaluar reto'}
            </button>
          </div>

          {feedback && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-bold text-slate-900 dark:text-slate-50">
                  {isEn ? 'Assessment result' : 'Resultado de la práctica'}
                </h4>
                <span className="font-mono text-xl font-bold text-blue-600 dark:text-blue-400 tabular-nums">
                  {feedback.score}/100
                </span>
              </div>
              <p className="text-slate-700 dark:text-slate-300 leading-relaxed">{feedback.summary}</p>
              {feedback.rubricBreakdown.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                  {feedback.rubricBreakdown.map((item) => (
                    <div
                      key={item.key}
                      className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800 space-y-1"
                    >
                      <div className="flex justify-between font-semibold text-slate-800 dark:text-slate-200 gap-2">
                        <span>{item.label}</span>
                        <span className="font-mono tabular-nums shrink-0">{item.score}/100</span>
                      </div>
                      <p className="text-slate-600 dark:text-slate-400">{item.comment}</p>
                    </div>
                  ))}
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100 dark:border-slate-800">
                <div>
                  <p className="font-semibold text-emerald-700 dark:text-emerald-400 mb-1">
                    {isEn ? 'Strengths' : 'Aciertos'}
                  </p>
                  <ul className="list-disc pl-4 space-y-1 text-slate-600 dark:text-slate-300">
                    {feedback.strengths.map((s, i) => (
                      <li key={i}>{s}</li>
                    ))}
                  </ul>
                </div>
                <div>
                  <p className="font-semibold text-amber-700 dark:text-amber-400 mb-1">
                    {isEn ? 'Key improvements' : 'Mejoras clave'}
                  </p>
                  <ul className="list-disc pl-4 space-y-1 text-slate-600 dark:text-slate-300">
                    {feedback.improvements.map((m, i) => (
                      <li key={i}>{m}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
