import React from 'react';
import { Award, CheckCircle2, Download, MessageSquareQuote, Target } from 'lucide-react';
import type { InterviewPracticeSession } from '../../types/radar';
import { buildInterviewReportMarkdown } from '../../utils/interviewEngine';

interface InterviewEvaluationReportProps {
  session: InterviewPracticeSession;
  onPracticeAgain: () => void;
  onGoToHandsOn: () => void;
}

export const InterviewEvaluationReport: React.FC<InterviewEvaluationReportProps> = ({
  session,
  onPracticeAgain,
  onGoToHandsOn,
}) => {
  const readinessBadge =
    session.readinessLevel === 'high' || session.score >= 80
      ? { label: 'Preparación Alta', cls: 'text-emerald-700 dark:text-emerald-400' }
      : session.readinessLevel === 'developing' || session.score < 60
        ? { label: 'En Desarrollo', cls: 'text-amber-700 dark:text-amber-400' }
        : { label: 'Preparación Moderada', cls: 'text-blue-700 dark:text-blue-400' };

  function handleExportReport() {
    const md = buildInterviewReportMarkdown(session);
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const safeName = `${session.company}_${session.roleTitle}`.replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 48);
    a.download = `Interview_Report_${safeName}.md`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-5 text-xs">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
        <div>
          <span className={`font-semibold ${readinessBadge.cls}`}>
            {readinessBadge.label}
          </span>
          <h3 className="text-lg font-bold text-slate-900 dark:text-slate-50 mt-0.5">
            Evaluación de entrevista — {session.company}
          </h3>
          <p className="text-slate-500 dark:text-slate-400">
            {session.roleTitle}
            {typeof session.durationSeconds === 'number'
              ? ` · Duración ${Math.floor(session.durationSeconds / 60)}m ${session.durationSeconds % 60}s`
              : ''}
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="text-right">
            <span className="font-mono text-2xl font-bold text-slate-900 dark:text-slate-50 tabular-nums">
              {session.score}/100
            </span>
            <span className="block text-[11px] text-slate-500 dark:text-slate-400">
              Puntuación global
            </span>
          </div>
          <Award className="w-7 h-7 text-blue-600 dark:text-blue-400 shrink-0" />
        </div>
      </div>

      <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
        {session.feedbackSummary}
      </p>

      {session.competencyScores && session.competencyScores.length > 0 && (
        <div className="space-y-2.5">
          <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-50">
            Desglose por competencias
          </h4>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {session.competencyScores.map((comp) => (
              <div
                key={comp.key}
                className="p-3 rounded-lg border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 space-y-1.5"
              >
                <div className="flex justify-between font-semibold text-slate-800 dark:text-slate-200">
                  <span>{comp.label}</span>
                  <span className="font-mono tabular-nums">{comp.score}/100</span>
                </div>
                <div className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-blue-600 dark:bg-blue-500"
                    style={{ width: `${comp.score}%` }}
                  />
                </div>
                <p className="text-slate-600 dark:text-slate-400">{comp.comment}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {session.answerCitations && session.answerCitations.length > 0 && (
        <div className="space-y-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
          <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-50 flex items-center gap-1.5">
            <MessageSquareQuote className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            Análisis de respuestas específicas
          </h4>
          <div className="space-y-2.5">
            {session.answerCitations.map((cit, idx) => (
              <div
                key={idx}
                className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 space-y-1.5"
              >
                <p className="italic text-slate-700 dark:text-slate-300">
                  "{cit.quote}"
                </p>
                <p className="text-slate-600 dark:text-slate-400">
                  <span className="font-semibold text-slate-800 dark:text-slate-200">Diagnóstico:</span>{' '}
                  {cit.assessment}
                </p>
                <p className="text-emerald-700 dark:text-emerald-400">
                  <span className="font-semibold">Enfoque más sólido:</span> {cit.betterApproach}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-100 dark:border-slate-800">
        <div>
          <p className="font-semibold text-emerald-700 dark:text-emerald-400 mb-1.5 flex items-center gap-1">
            <CheckCircle2 className="w-3.5 h-3.5" />
            Fortalezas observadas
          </p>
          <ul className="list-disc pl-4 space-y-1 text-slate-600 dark:text-slate-300">
            {session.strengths.map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ul>
        </div>

        <div>
          <p className="font-semibold text-amber-700 dark:text-amber-400 mb-1.5 flex items-center gap-1">
            <Target className="w-3.5 h-3.5" />
            Debilidades y mejoras prioritarias
          </p>
          <ul className="list-disc pl-4 space-y-1 text-slate-600 dark:text-slate-300">
            {(session.weaknesses?.length ? session.weaknesses : session.improvements).map((w, i) => (
              <li key={i}>{w}</li>
            ))}
          </ul>
        </div>
      </div>

      {session.recommendedExercises && session.recommendedExercises.length > 0 && (
        <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
          <p className="font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
            Ejercicios recomendados
          </p>
          <ul className="list-disc pl-4 space-y-1 text-slate-600 dark:text-slate-300">
            {session.recommendedExercises.map((ex, i) => (
              <li key={i}>{ex}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
        <button
          type="button"
          onClick={onPracticeAgain}
          className="px-4 py-2 rounded-lg text-xs font-semibold bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900"
        >
          Iniciar otra simulación
        </button>
        <button
          type="button"
          onClick={onGoToHandsOn}
          className="px-4 py-2 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200"
        >
          Ir a práctica aplicada (Hands-On)
        </button>
        <button
          type="button"
          onClick={handleExportReport}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
        >
          <Download className="w-3.5 h-3.5" />
          Exportar reporte (.md)
        </button>
      </div>
    </div>
  );
};
