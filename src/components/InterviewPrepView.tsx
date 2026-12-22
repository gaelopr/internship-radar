import React from 'react';
import {
  BookOpenCheck,
  Briefcase,
  CheckCircle2,
  ClipboardCheck,
  Info,
  Loader2,
  MessageSquare,
  Mic,
  PhoneCall,
  Send,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import type {
  AssessmentDomain,
  CareerDna,
  InterviewBrief,
  InterviewFormat,
  InterviewPracticeSession,
  InterviewTranscriptTurn,
  Opportunity,
  TrackedApplication,
} from '../types/radar';
import {
  evaluateFullInterview,
  evaluateInterviewAnswer,
  fetchInterviewBrief,
  fetchInterviewQuestions,
} from '../services/aiService';
import {
  ASSESSMENT_DOMAIN_LABELS,
  INTERVIEW_FORMAT_LABELS,
  buildLocalAssessmentTask,
  buildLocalInterviewBrief,
  getCompanyInterviewRubric,
  inferInterviewFormat,
} from '../utils/interviewEngine';
import {
  getInterviewerPersona,
  type InterviewStrictness,
} from '../utils/assessmentCatalog';
import { VoiceCallSimulator } from './interview/VoiceCallSimulator';
import { HandsOnAssessmentWorkspace } from './interview/HandsOnAssessmentWorkspace';
import { InterviewEvaluationReport } from './interview/InterviewEvaluationReport';

interface InterviewPrepViewProps {
  dna: CareerDna;
  sessions: InterviewPracticeSession[];
  opportunities?: Opportunity[];
  applications?: TrackedApplication[];
  selectedOpportunity?: Opportunity | null;
  onSelectOpportunity?: (opp: Opportunity | null) => void;
  language: 'es' | 'en';
  onSaveSession: (session: InterviewPracticeSession) => Promise<void> | void;
}

const DEFAULT_QUESTIONS = [
  {
    question:
      'Cuéntame sobre un proyecto técnico o académico en el que resolviste un problema complejo con recursos limitados.',
    focusArea: 'Resolución de problemas y estructura STAR',
    type: 'behavioral',
  },
  {
    question:
      '¿Cómo diseñas pruebas y depuras errores antes de enviar cambios a un repositorio colaborativo?',
    focusArea: 'Calidad de ingeniería y Git',
    type: 'technical',
  },
  {
    question:
      '¿Por qué te interesa esta oportunidad y cómo conecta con tus objetivos de aprendizaje actuales?',
    focusArea: 'Motivación y alineación',
    type: 'behavioral',
  },
];

type SimulatorWorkspaceTab = 'voice' | 'hands-on' | 'written';

export const InterviewPrepView: React.FC<InterviewPrepViewProps> = ({
  dna,
  sessions,
  opportunities = [],
  applications = [],
  selectedOpportunity = null,
  onSelectOpportunity,
  language,
  onSaveSession,
}) => {
  const isEn = language === 'en';
  const [workspaceTab, setWorkspaceTab] = React.useState<SimulatorWorkspaceTab>('voice');
  const [roleTitle, setRoleTitle] = React.useState(
    selectedOpportunity?.title || dna.targetAreas[0] || 'Software Engineering Intern',
  );
  const [company, setCompany] = React.useState(
    selectedOpportunity?.company || 'Amazon',
  );
  const [formatOverride, setFormatOverride] = React.useState<InterviewFormat | 'auto'>('auto');
  const [domainOverride, setDomainOverride] = React.useState<AssessmentDomain | 'auto'>('auto');
  const [strictness, setStrictness] = React.useState<InterviewStrictness>('realistic');

  // Company-specific brief
  const [brief, setBrief] = React.useState<InterviewBrief>(() =>
    buildLocalInterviewBrief({
      roleTitle: selectedOpportunity?.title || dna.targetAreas[0] || 'Software Engineering Intern',
      company: selectedOpportunity?.company || 'Amazon',
      opportunity: selectedOpportunity,
      dna,
    }),
  );
  const [briefLoading, setBriefLoading] = React.useState(false);

  // Voice Call state
  const [callActive, setCallActive] = React.useState(false);
  const [evaluatingCall, setEvaluatingCall] = React.useState(false);
  const [completedReport, setCompletedReport] =
    React.useState<InterviewPracticeSession | null>(null);

  // Written STAR bank state (preserved & enhanced)
  const [category, setCategory] = React.useState<'technical' | 'behavioral' | 'mixed'>('mixed');
  const [questions, setQuestions] = React.useState(DEFAULT_QUESTIONS);
  const [activeQuestion, setActiveQuestion] = React.useState(DEFAULT_QUESTIONS[0].question);
  const [answer, setAnswer] = React.useState('');
  const [showStarGuide, setShowStarGuide] = React.useState(true);
  const [loadingQuestions, setLoadingQuestions] = React.useState(false);
  const [evaluating, setEvaluating] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [latestFeedback, setLatestFeedback] =
    React.useState<InterviewPracticeSession | null>(null);
  const [historyFilter, setHistoryFilter] = React.useState('');

  React.useEffect(() => {
    if (selectedOpportunity) {
      setRoleTitle(selectedOpportunity.title);
      setCompany(selectedOpportunity.company);
    }
  }, [selectedOpportunity]);

  // Keep local brief immediately responsive when role/company/format changes
  React.useEffect(() => {
    const base = buildLocalInterviewBrief({
      roleTitle: roleTitle || 'Intern',
      company: company || 'Company',
      opportunity: selectedOpportunity,
      dna,
    });
    if (formatOverride !== 'auto') {
      base.recommendedFormat = formatOverride;
      base.formatLabel = INTERVIEW_FORMAT_LABELS[formatOverride];
    }
    setBrief(base);
  }, [roleTitle, company, selectedOpportunity, dna, formatOverride]);

  const effectiveDomain: AssessmentDomain = React.useMemo(() => {
    if (domainOverride !== 'auto') return domainOverride;
    return inferInterviewFormat({
      roleTitle,
      area: selectedOpportunity?.area,
      company,
    }).assessmentDomain;
  }, [domainOverride, roleTitle, selectedOpportunity?.area, company]);

  const assessmentTask = React.useMemo(() => {
    return buildLocalAssessmentTask({
      roleTitle: roleTitle || 'Intern',
      company: company || 'Company',
      opportunity: selectedOpportunity,
      domainOverride: domainOverride !== 'auto' ? domainOverride : undefined,
    });
  }, [roleTitle, company, selectedOpportunity, domainOverride]);

  const companyRubric = React.useMemo(
    () => getCompanyInterviewRubric(brief.company, brief.roleTitle, brief.recommendedFormat),
    [brief.company, brief.roleTitle, brief.recommendedFormat],
  );

  const interviewerPersona = React.useMemo(
    () => getInterviewerPersona(brief.company, brief.recommendedFormat),
    [brief.company, brief.recommendedFormat],
  );

  const filteredSessions = React.useMemo(() => {
    const q = historyFilter.trim().toLowerCase();
    if (!q) return sessions;
    return sessions.filter(
      (s) =>
        s.company.toLowerCase().includes(q) ||
        s.roleTitle.toLowerCase().includes(q) ||
        s.question.toLowerCase().includes(q),
    );
  }, [sessions, historyFilter]);

  const vacancyOptions = React.useMemo(() => {
    const items: Array<{ id: string; label: string; title: string; company: string; opp?: Opportunity }> = [];
    const seen = new Set<string>();
    if (selectedOpportunity) {
      items.push({
        id: selectedOpportunity.id,
        label: `${selectedOpportunity.title} — ${selectedOpportunity.company}`,
        title: selectedOpportunity.title,
        company: selectedOpportunity.company,
        opp: selectedOpportunity,
      });
      seen.add(selectedOpportunity.id);
    }
    for (const app of applications.slice(0, 15)) {
      if (seen.has(app.opportunityId)) continue;
      seen.add(app.opportunityId);
      items.push({
        id: app.opportunityId,
        label: `[Pipeline] ${app.title} — ${app.company}`,
        title: app.title,
        company: app.company,
        opp: opportunities.find((o) => o.id === app.opportunityId),
      });
    }
    for (const opp of opportunities.slice(0, 45)) {
      if (seen.has(opp.id)) continue;
      seen.add(opp.id);
      items.push({
        id: opp.id,
        label: `${opp.title} — ${opp.company}`,
        title: opp.title,
        company: opp.company,
        opp,
      });
    }
    return items;
  }, [selectedOpportunity, applications, opportunities]);

  async function handleRefreshBriefWithAi() {
    setBriefLoading(true);
    setError(null);
    try {
      const nextBrief = await fetchInterviewBrief({
        roleTitle,
        company,
        opportunity: selectedOpportunity,
        dna,
        language,
      });
      if (formatOverride !== 'auto') {
        nextBrief.recommendedFormat = formatOverride;
        nextBrief.formatLabel = INTERVIEW_FORMAT_LABELS[formatOverride];
      }
      setBrief(nextBrief);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error generando brief de entrevista.');
    } finally {
      setBriefLoading(false);
    }
  }

  async function handleFinishVoiceCall(payload: {
    transcript: InterviewTranscriptTurn[];
    durationSeconds: number;
    mode: 'live-voice' | 'turn-voice' | 'text';
  }) {
    setCallActive(false);
    setEvaluatingCall(true);
    setError(null);

    const candidateAnswers = payload.transcript
      .filter((t) => t.speaker === 'candidate')
      .map((t) => t.text);
    const interviewerPrompts = payload.transcript
      .filter((t) => t.speaker === 'interviewer')
      .map((t) => t.text);

    const combinedUserAnswer =
      candidateAnswers.join('\n\n') || '(Sesión finalizada sin respuestas del candidato)';
    const firstQuestion =
      interviewerPrompts[0] || `Simulación ${brief.formatLabel} para ${brief.roleTitle}`;

    try {
      const evalRes = await evaluateFullInterview({
        roleTitle: brief.roleTitle,
        company: brief.company,
        format: brief.recommendedFormat,
        durationSeconds: payload.durationSeconds,
        transcript: payload.transcript,
        language,
      });

      const session: InterviewPracticeSession = {
        id: `int_${Date.now()}`,
        uid: dna.uid,
        roleTitle: brief.roleTitle,
        company: brief.company,
        category:
          brief.recommendedFormat === 'behavioral'
            ? 'behavioral'
            : brief.recommendedFormat === 'coding' ||
                brief.recommendedFormat === 'technical' ||
                brief.recommendedFormat === 'system-design'
              ? 'technical'
              : 'mixed',
        question: firstQuestion,
        userAnswer: combinedUserAnswer,
        feedbackSummary: evalRes.feedbackSummary,
        strengths: evalRes.strengths,
        weaknesses: evalRes.weaknesses,
        improvements: evalRes.improvements,
        competencyScores: evalRes.competencyScores,
        answerCitations: evalRes.answerCitations,
        recommendedExercises: evalRes.recommendedExercises,
        readinessLevel: evalRes.readinessLevel,
        durationSeconds: payload.durationSeconds,
        mode: payload.mode,
        format: brief.recommendedFormat,
        transcript: payload.transcript,
        score: evalRes.score,
      };
      await onSaveSession(session);
      setCompletedReport(session);
    } catch {
      // Local deterministic evaluation fallback when API key isn't active
      const totalWords = combinedUserAnswer.trim().split(/\s+/).filter(Boolean).length;
      const turnsCount = candidateAnswers.length;
      const localScore =
        turnsCount === 0
          ? 35
          : Math.min(92, Math.max(55, 50 + turnsCount * 10 + Math.min(22, Math.floor(totalWords / 8))));

      const fallbackSession: InterviewPracticeSession = {
        id: `int_${Date.now()}`,
        uid: dna.uid,
        roleTitle: brief.roleTitle,
        company: brief.company,
        category: 'mixed',
        question: firstQuestion,
        userAnswer: combinedUserAnswer,
        feedbackSummary: `Evaluación local de la sesión (${turnsCount} respuestas registradas, ${totalWords} palabras totales). Para rúbrica contextual completa con Gemini, configura GEMINI_API_KEY en el servidor.`,
        strengths: [
          turnsCount > 0
            ? `Completaste ${turnsCount} turno(s) de respuesta estructurada para ${brief.company}.`
            : 'Iniciaste la sesión de simulación y exploraste la dinámica de entrevista.',
        ],
        weaknesses: [
          totalWords < 40
            ? 'Respuestas demasiado breves; expande el contexto, decisiones propias y resultados cuantificados.'
            : 'Asegúrate de cerrar cada respuesta con métricas o impacto concreto.',
        ],
        improvements: [
          'Incluye cifras verificables y trade-offs técnicos o de negocio en cada ejemplo.',
        ],
        competencyScores: [
          {
            key: 'clarity',
            label: 'Claridad y estructura',
            score: localScore,
            comment: 'Basado en longitud y continuidad de tus intervenciones.',
          },
          {
            key: 'role_fit',
            label: 'Alineación al puesto',
            score: Math.max(50, localScore - 4),
            comment: `Contexto aplicado a ${brief.roleTitle} en ${brief.company}.`,
          },
        ],
        answerCitations: candidateAnswers.slice(0, 2).map((ans) => ({
          quote: ans.slice(0, 180),
          assessment: 'Respuesta registrada durante la simulación.',
          betterApproach: 'Conecta la acción específica con un resultado cuantificable (ej. % mejora, tiempo ahorrado).',
        })),
        recommendedExercises: [
          `Completar la práctica aplicada (${ASSESSMENT_DOMAIN_LABELS[effectiveDomain]}) para ${brief.company}.`,
        ],
        readinessLevel: localScore >= 80 ? 'high' : localScore >= 60 ? 'moderate' : 'developing',
        durationSeconds: payload.durationSeconds,
        mode: payload.mode,
        format: brief.recommendedFormat,
        transcript: payload.transcript,
        score: localScore,
      };
      await onSaveSession(fallbackSession);
      setCompletedReport(fallbackSession);
    } finally {
      setEvaluatingCall(false);
    }
  }

  async function handleGenerateQuestions() {
    setLoadingQuestions(true);
    setError(null);
    try {
      const res = await fetchInterviewQuestions({
        roleTitle,
        company,
        category,
        dna,
        language,
      });
      if (res.questions?.length) {
        setQuestions(res.questions);
        setActiveQuestion(res.questions[0].question);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudieron generar preguntas.');
    } finally {
      setLoadingQuestions(false);
    }
  }

  async function handleEvaluateWritten(e: React.FormEvent) {
    e.preventDefault();
    if (!answer.trim() || !activeQuestion.trim()) return;
    setEvaluating(true);
    setError(null);
    try {
      const evalRes = await evaluateInterviewAnswer({
        roleTitle,
        company,
        category,
        question: activeQuestion,
        userAnswer: answer.trim(),
        language,
      });
      const session: InterviewPracticeSession = {
        id: `int_${Date.now()}`,
        uid: dna.uid,
        roleTitle,
        company,
        category,
        question: activeQuestion,
        userAnswer: answer.trim(),
        feedbackSummary: evalRes.feedbackSummary,
        strengths: evalRes.strengths ?? [],
        improvements: evalRes.improvements ?? [],
        score: evalRes.score ?? 75,
        mode: 'text',
        format: brief.recommendedFormat,
      };
      await onSaveSession(session);
      setLatestFeedback(session);
      setAnswer('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al evaluar la respuesta.');
    } finally {
      setEvaluating(false);
    }
  }

  const avgScore = sessions.length
    ? Math.round(sessions.reduce((s, x) => s + x.score, 0) / sessions.length)
    : null;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 dark:text-slate-50">
            {isEn ? 'Interview Simulator & Assessments' : 'Simulador de entrevistas y retos reales'}
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            {isEn
              ? 'Real-time voice interview simulator, company-specific intelligence, and role-adapted hands-on assessments.'
              : 'Simulador de entrevistas por voz en tiempo real, inteligencia por empresa y evaluaciones prácticas adaptadas al puesto.'}
          </p>
        </div>
        {avgScore !== null && (
          <div className="text-right shrink-0">
            <span className="font-mono text-xl font-bold text-slate-900 dark:text-slate-50 tabular-nums">
              {avgScore}/100
            </span>
            <span className="block text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {isEn ? `Average across ${sessions.length} sessions` : `Promedio en ${sessions.length} sesiones`}
            </span>
          </div>
        )}
      </div>

      {/* Vacancy & Role Config Bar */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 text-xs">
        {vacancyOptions.length > 0 && (
          <div className="flex flex-col sm:flex-row sm:items-center gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
            <label
              htmlFor="interview-vacancy-sync"
              className="text-slate-500 dark:text-slate-400 font-medium whitespace-nowrap inline-flex items-center gap-1.5"
            >
              <Briefcase className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
              {isEn ? 'Role from Radar or Pipeline:' : 'Vacante del Radar o Pipeline:'}
            </label>
            <select
              id="interview-vacancy-sync"
              value={selectedOpportunity?.id || ''}
              onChange={(e) => {
                const picked = vacancyOptions.find((v) => v.id === e.target.value);
                if (!picked) {
                  onSelectOpportunity?.(null);
                  return;
                }
                setRoleTitle(picked.title);
                setCompany(picked.company);
                setCompletedReport(null);
                if (picked.opp && onSelectOpportunity) {
                  onSelectOpportunity(picked.opp);
                }
              }}
              className="flex-1 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            >
              <option value="">{isEn ? 'Custom (manual)' : 'Personalizado (manual)'}</option>
              {vacancyOptions.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
          <div className="sm:col-span-4">
            <label htmlFor="sim-role" className="block mb-1 text-slate-500 dark:text-slate-400">
              {isEn ? 'Target role' : 'Puesto objetivo'}
            </label>
            <input
              id="sim-role"
              type="text"
              value={roleTitle}
              onChange={(e) => setRoleTitle(e.target.value)}
              placeholder={isEn ? 'e.g. Software Engineering Intern' : 'Ej. Software Engineering Intern'}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
          </div>
          <div className="sm:col-span-3">
            <label htmlFor="sim-company" className="block mb-1 text-slate-500 dark:text-slate-400">
              {isEn ? 'Company' : 'Empresa'}
            </label>
            <input
              id="sim-company"
              type="text"
              value={company}
              onChange={(e) => setCompany(e.target.value)}
              placeholder={isEn ? 'e.g. Amazon, Stripe, Goldman Sachs' : 'Ej. Amazon, Stripe, Goldman Sachs'}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
          </div>
          <div className="sm:col-span-5">
            <label htmlFor="sim-format" className="block mb-1 text-slate-500 dark:text-slate-400">
              {isEn ? 'Adaptive interview format' : 'Formato adaptativo de entrevista'}
            </label>
            <select
              id="sim-format"
              value={formatOverride}
              onChange={(e) =>
                setFormatOverride(e.target.value as InterviewFormat | 'auto')
              }
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            >
              <option value="auto">
                {isEn ? `Auto (${brief.formatLabel})` : `Automático (${brief.formatLabel})`}
              </option>
              {(Object.keys(INTERVIEW_FORMAT_LABELS) as InterviewFormat[]).map((fmt) => (
                <option key={fmt} value={fmt}>
                  {INTERVIEW_FORMAT_LABELS[fmt]}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Workspace Mode Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div
            role="tablist"
            aria-label={isEn ? 'Interview preparation mode' : 'Modo de preparación de entrevista'}
            className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800/80"
          >
            <button
              type="button"
              role="tab"
              aria-selected={workspaceTab === 'voice'}
              onClick={() => setWorkspaceTab('voice')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md font-medium transition-colors whitespace-nowrap ${
                workspaceTab === 'voice'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-50 shadow-sm'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <Mic className="w-3.5 h-3.5" />
              {isEn ? 'Voice interview (AI)' : 'Entrevista por voz (IA)'}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={workspaceTab === 'hands-on'}
              onClick={() => setWorkspaceTab('hands-on')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md font-medium transition-colors whitespace-nowrap ${
                workspaceTab === 'hands-on'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-50 shadow-sm'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <ClipboardCheck className="w-3.5 h-3.5" />
              {isEn ? 'Hands-on practice' : 'Práctica aplicada (Hands-On)'}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={workspaceTab === 'written'}
              onClick={() => setWorkspaceTab('written')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md font-medium transition-colors whitespace-nowrap ${
                workspaceTab === 'written'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-50 shadow-sm'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <BookOpenCheck className="w-3.5 h-3.5" />
              {isEn ? 'STAR question bank' : 'Banco de preguntas STAR'}
            </button>
          </div>

          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            {brief.department} · {brief.seniority} · {brief.country}
          </span>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-950/30 p-3 text-xs text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {/* TAB 1: Realistic Voice Interview Simulator + Company Intelligence Brief */}
      {workspaceTab === 'voice' && (
        <div className="space-y-6">
          {completedReport && !callActive && !evaluatingCall && (
            <InterviewEvaluationReport
              session={completedReport}
              onPracticeAgain={() => {
                setCompletedReport(null);
                setCallActive(true);
              }}
              onGoToHandsOn={() => setWorkspaceTab('hands-on')}
            />
          )}

          {!callActive && !evaluatingCall && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              {/* Company & Role Intelligence Brief */}
              <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="text-base font-bold text-slate-900 dark:text-slate-50">
                      {isEn ? `Interview intelligence — ${brief.company}` : `Inteligencia de entrevista — ${brief.company}`}
                    </h3>
                    <p className="text-slate-500 dark:text-slate-400 mt-0.5">
                      {brief.roleTitle} · {isEn ? 'Format' : 'Formato'}: {brief.formatLabel}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleRefreshBriefWithAi()}
                    disabled={briefLoading}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
                  >
                    {briefLoading ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                    )}
                    {isEn ? 'Enrich with AI' : 'Enriquecer con IA'}
                  </button>
                </div>

                {/* Verified Company Public Facts */}
                <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <p className="font-semibold text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Información pública verificada de {brief.company}
                  </p>
                  {brief.verifiedCompanyFacts.map((fact, idx) => (
                    <div
                      key={idx}
                      className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800 space-y-1"
                    >
                      <p className="font-semibold text-slate-800 dark:text-slate-200">
                        {fact.title}
                      </p>
                      <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                        {fact.detail}
                      </p>
                      {fact.source && (
                        <p className="text-[11px] text-slate-400 dark:text-slate-500">
                          Fuente: {fact.source}
                        </p>
                      )}
                    </div>
                  ))}
                </div>

                {/* General Industry Practices */}
                <div className="space-y-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <p className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                    <Info className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                    Prácticas estándar de industria ({brief.department})
                  </p>
                  <ul className="list-disc pl-4 space-y-1 text-slate-600 dark:text-slate-300">
                    {brief.industryPractices.map((practice, idx) => (
                      <li key={idx}>{practice}</li>
                    ))}
                  </ul>
                </div>

                {/* Company-specific Evaluation Rubric */}
                <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <p className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                    <ClipboardCheck className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                    Rúbrica de evaluación ({brief.company})
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {companyRubric.map((crit) => (
                      <div
                        key={crit.key}
                        className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800 space-y-0.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-slate-800 dark:text-slate-200">
                            {crit.label}
                          </span>
                          <span className="font-mono text-[11px] font-semibold text-blue-600 dark:text-blue-400 tabular-nums">
                            {crit.weightPct}%
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                          {crit.focus}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Simulation Practice Transparency Notice */}
                <div className="rounded-lg border border-amber-200/80 dark:border-amber-900/50 bg-amber-50/60 dark:bg-amber-950/20 p-3 flex items-start gap-2 text-[11px] text-amber-800 dark:text-amber-300">
                  <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{brief.groundingNotice}</span>
                </div>
              </div>

              {/* Launch Call Card */}
              <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
                <div className="flex items-start gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
                  <div className="w-10 h-10 rounded-full bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-semibold text-xs flex items-center justify-center shrink-0">
                    {interviewerPersona.initials}
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-slate-900 dark:text-slate-50 truncate">
                      {interviewerPersona.name}
                    </p>
                    <p className="text-[11px] font-medium text-blue-600 dark:text-blue-400">
                      {isEn ? interviewerPersona.titleEn : interviewerPersona.titleEs}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                      {isEn ? interviewerPersona.styleEn : interviewerPersona.styleEs}
                    </p>
                  </div>
                </div>

                {/* Interview Realism / Strictness */}
                <div className="space-y-1.5">
                  <p className="font-semibold text-slate-700 dark:text-slate-300">
                    {isEn ? 'Interview realism & pressure:' : 'Nivel de exigencia y realismo:'}
                  </p>
                  <div
                    role="group"
                    aria-label={isEn ? 'Interview strictness' : 'Nivel de exigencia'}
                    className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800/80"
                  >
                    {(
                      [
                        { id: 'standard', es: 'Estándar', en: 'Standard' },
                        { id: 'realistic', es: 'Realista', en: 'Realistic' },
                        { id: 'bar-raiser', es: 'Bar Raiser', en: 'Bar Raiser' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        aria-pressed={strictness === opt.id}
                        onClick={() => setStrictness(opt.id)}
                        className={`px-2 py-1.5 rounded-md font-medium transition-colors text-[11px] whitespace-nowrap ${
                          strictness === opt.id
                            ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-50 shadow-sm'
                            : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100'
                        }`}
                      >
                        {isEn ? opt.en : opt.es}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <p className="font-semibold text-slate-700 dark:text-slate-300">
                    {isEn ? 'Planned stages:' : 'Etapas planificadas:'}
                  </p>
                  <ol className="space-y-1 text-slate-600 dark:text-slate-400">
                    {brief.stages.map((st) => (
                      <li key={st} className="px-2.5 py-1.5 rounded bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800">
                        {st}
                      </li>
                    ))}
                  </ol>
                </div>

                <div className="space-y-1 text-[11px] text-slate-500 dark:text-slate-400 pt-1">
                  {brief.simulationFocus.map((f, i) => (
                    <p key={i}>• {f}</p>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setCompletedReport(null);
                    setCallActive(true);
                  }}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-lg text-sm font-semibold bg-blue-600 text-white hover:bg-blue-700 transition-colors"
                >
                  <PhoneCall className="w-4 h-4" />
                  {isEn ? 'Start realistic interview' : 'Iniciar entrevista realista'}
                </button>
              </div>
            </div>
          )}

          {callActive && (
            <VoiceCallSimulator
              brief={brief}
              dna={dna}
              opportunity={selectedOpportunity}
              language={language}
              persona={interviewerPersona}
              strictness={strictness}
              onFinishCall={(payload) => void handleFinishVoiceCall(payload)}
              onCancelCall={() => setCallActive(false)}
            />
          )}

          {evaluatingCall && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center space-y-3">
              <Loader2 className="w-6 h-6 animate-spin text-blue-600 mx-auto" />
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Generando evaluación detallada por competencias...
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Analizando tus respuestas, citas textuales y plan de mejora.
              </p>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: Domain-Adapted Hands-On Assessment */}
      {workspaceTab === 'hands-on' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <span className="text-slate-600 dark:text-slate-300">
              Tipo de prueba recomendada para <span className="font-semibold text-slate-900 dark:text-slate-100">{roleTitle}</span>:
            </span>
            <select
              aria-label="Seleccionar dominio de práctica aplicada"
              value={domainOverride}
              onChange={(e) => setDomainOverride(e.target.value as AssessmentDomain | 'auto')}
              className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            >
              <option value="auto">
                Automático ({ASSESSMENT_DOMAIN_LABELS[effectiveDomain]})
              </option>
              {(Object.keys(ASSESSMENT_DOMAIN_LABELS) as AssessmentDomain[]).map((dom) => (
                <option key={dom} value={dom}>
                  {ASSESSMENT_DOMAIN_LABELS[dom]}
                </option>
              ))}
            </select>
          </div>

          <HandsOnAssessmentWorkspace
            task={assessmentTask}
            uid={dna.uid}
            language={language}
            onSaveResult={onSaveSession}
          />
        </div>
      )}

      {/* TAB 3: Written STAR Question Bank */}
      {workspaceTab === 'written' && (
        <div className="space-y-5">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <select
              aria-label="Categoría de preguntas"
              value={category}
              onChange={(e) =>
                setCategory(e.target.value as 'technical' | 'behavioral' | 'mixed')
              }
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            >
              <option value="mixed">Mixta (Técnica + Conductual)</option>
              <option value="technical">Técnica</option>
              <option value="behavioral">Conductual (STAR)</option>
            </select>
            <button
              type="button"
              onClick={handleGenerateQuestions}
              disabled={loadingQuestions}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg font-semibold bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 disabled:opacity-50"
            >
              {loadingQuestions ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
              Generar preguntas por puesto
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-5 space-y-2.5">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-50">
                Preguntas de simulación
              </h3>
              {questions.map((q, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setActiveQuestion(q.question)}
                  className={`w-full text-left p-4 rounded-xl border transition-colors text-xs space-y-1 ${
                    activeQuestion === q.question
                      ? 'border-blue-600 bg-white dark:bg-slate-900'
                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  <span className="text-[11px] font-medium text-blue-600 dark:text-blue-400">
                    {q.type} · {q.focusArea}
                  </span>
                  <p className="text-sm font-medium text-slate-900 dark:text-slate-100 leading-snug">
                    {q.question}
                  </p>
                </button>
              ))}
            </div>

            <div className="lg:col-span-7 space-y-5">
              <form
                onSubmit={handleEvaluateWritten}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4"
              >
                <div className="space-y-1">
                  <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                    <MessageSquare className="w-3.5 h-3.5" />
                    Pregunta activa
                  </p>
                  <p className="text-base font-semibold text-slate-900 dark:text-slate-50">
                    {activeQuestion}
                  </p>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1 text-xs">
                    <label
                      htmlFor="interview-answer"
                      className="text-slate-500 dark:text-slate-400"
                    >
                      Tu respuesta (usa situación, acción concreta y resultado)
                    </label>
                    <button
                      type="button"
                      onClick={() => setShowStarGuide((v) => !v)}
                      className="text-blue-600 dark:text-blue-400 hover:underline font-medium"
                    >
                      {showStarGuide ? 'Ocultar guía STAR' : 'Ver guía STAR'}
                    </button>
                  </div>
                  {showStarGuide && (
                    <div className="mb-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-2.5 grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] text-slate-600 dark:text-slate-300">
                      <div>
                        <span className="font-semibold text-slate-900 dark:text-slate-100">S · Situación:</span>{' '}
                        Contexto breve
                      </div>
                      <div>
                        <span className="font-semibold text-slate-900 dark:text-slate-100">T · Tarea:</span>{' '}
                        Tu objetivo exacto
                      </div>
                      <div>
                        <span className="font-semibold text-slate-900 dark:text-slate-100">A · Acción:</span>{' '}
                        Qué decidiste tú
                      </div>
                      <div>
                        <span className="font-semibold text-slate-900 dark:text-slate-100">R · Resultado:</span>{' '}
                        Impacto medible
                      </div>
                    </div>
                  )}
                  <textarea
                    id="interview-answer"
                    rows={6}
                    required
                    value={answer}
                    onChange={(e) => setAnswer(e.target.value)}
                    placeholder="Redacta aquí tu respuesta como en una entrevista real..."
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  />
                </div>

                <div className="flex items-center justify-between gap-3">
                  <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    {answer.trim() ? answer.trim().split(/\s+/).length : 0} palabras (meta: 80–180)
                  </span>
                  <button
                    type="submit"
                    disabled={evaluating || !answer.trim()}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs font-semibold bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50"
                  >
                    {evaluating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                    Evaluar respuesta
                  </button>
                </div>
              </form>

              {latestFeedback && (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 text-xs">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-50">
                      Feedback estructurado
                    </h3>
                    <span className="font-mono text-lg font-bold text-blue-600 dark:text-blue-400 tabular-nums">
                      {latestFeedback.score}/100
                    </span>
                  </div>
                  <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
                    {latestFeedback.feedbackSummary}
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <div>
                      <p className="font-semibold text-emerald-700 dark:text-emerald-400 mb-1">
                        Puntos fuertes
                      </p>
                      <ul className="list-disc pl-4 space-y-1 text-slate-600 dark:text-slate-300">
                        {latestFeedback.strengths.map((s, i) => (
                          <li key={i}>{s}</li>
                        ))}
                      </ul>
                    </div>
                    <div>
                      <p className="font-semibold text-amber-700 dark:text-amber-400 mb-1">
                        Cómo mejorar
                      </p>
                      <ul className="list-disc pl-4 space-y-1 text-slate-600 dark:text-slate-300">
                        {latestFeedback.improvements.map((m, i) => (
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
      )}

      {/* Session Progress History */}
      {sessions.length > 0 && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 text-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-50">
              {isEn
                ? `Saved reports (${filteredSessions.length}/${sessions.length})`
                : `Reportes guardados (${filteredSessions.length}/${sessions.length})`}
            </h3>
            <input
              type="text"
              aria-label={isEn ? 'Filter interview reports' : 'Filtrar reportes de entrevista'}
              value={historyFilter}
              onChange={(e) => setHistoryFilter(e.target.value)}
              placeholder={isEn ? 'Filter by company or role...' : 'Filtrar por empresa o puesto...'}
              className="w-full sm:w-56 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
          </div>

          {sessions.length >= 2 && (
            <div className="flex items-end gap-1.5 h-12 pt-2 px-1" aria-label="Tendencia de puntuaciones">
              {sessions
                .slice(0, 10)
                .reverse()
                .map((s) => (
                  <div
                    key={s.id}
                    title={`${s.company}: ${s.score}/100`}
                    className="flex-1 flex flex-col items-center gap-1"
                  >
                    <div
                      className={`w-full rounded-t ${
                        s.score >= 80
                          ? 'bg-emerald-500'
                          : s.score >= 60
                            ? 'bg-blue-500'
                            : 'bg-amber-500'
                      }`}
                      style={{ height: `${Math.max(12, Math.round((s.score / 100) * 32))}px` }}
                    />
                    <span className="text-[10px] font-mono text-slate-400 tabular-nums">
                      {s.score}
                    </span>
                  </div>
                ))}
            </div>
          )}

          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {filteredSessions.slice(0, 10).map((s) => (
              <div key={s.id} className="py-2.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-medium text-slate-800 dark:text-slate-200 truncate">
                    {s.question}
                  </p>
                  <p className="text-slate-500 dark:text-slate-400">
                    {s.company} · {s.roleTitle} ·{' '}
                    {s.mode === 'assessment'
                      ? 'Práctica aplicada'
                      : s.mode === 'live-voice'
                        ? 'Voz Live'
                        : s.mode === 'turn-voice'
                          ? 'Voz por turnos'
                          : s.category}
                  </p>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="font-mono font-bold tabular-nums text-slate-900 dark:text-slate-100">
                    {s.score}/100
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setCompletedReport(s);
                      setWorkspaceTab('voice');
                      setCallActive(false);
                    }}
                    className="text-blue-600 dark:text-blue-400 hover:underline font-medium"
                  >
                    Ver reporte
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
