import React from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FileCheck2,
  Plus,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react';
import type { AtsActionSuggestion, RealTimeAtsReport } from '../utils/atsAnalyzer';

interface AtsRealtimePanelProps {
  report: RealTimeAtsReport;
  onAddSkillFromDna: (term: string) => void;
  onApplySuggestion: (suggestion: AtsActionSuggestion) => void;
  onReanalyze?: () => void;
}

export const AtsRealtimePanel: React.FC<AtsRealtimePanelProps> = ({
  report,
  onAddSkillFromDna,
  onApplySuggestion,
  onReanalyze,
}) => {
  const matchedKeywords = report.keywords.filter((k) => k.status === 'matched');
  const addableKeywords = report.keywords.filter((k) => k.status === 'in-dna-addable');
  const missingGapKeywords = report.keywords.filter((k) => k.status === 'missing-gap');

  const scoreToneClass =
    report.readinessTone === 'emerald'
      ? 'text-emerald-700 dark:text-emerald-400'
      : report.readinessTone === 'amber'
        ? 'text-amber-700 dark:text-amber-400'
        : 'text-red-700 dark:text-red-400';

  const barToneClass =
    report.readinessTone === 'emerald'
      ? 'bg-emerald-600 dark:bg-emerald-500'
      : report.readinessTone === 'amber'
        ? 'bg-amber-600 dark:bg-amber-500'
        : 'bg-red-600 dark:bg-red-500';

  return (
    <section
      aria-label="Analizador de compatibilidad ATS en tiempo real"
      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4 text-xs"
    >
      {/* Header & Real-time Score */}
      <div className="space-y-2 pb-3 border-b border-slate-100 dark:border-slate-800">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0 pt-0.5">
            <FileCheck2 className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-50 leading-snug">
              Analizador ATS en tiempo real
            </h3>
          </div>

          <div className="text-right shrink-0">
            <div className="flex items-baseline justify-end gap-1">
              <span
                data-testid="ats-overall-score"
                className="font-mono text-2xl font-bold text-slate-900 dark:text-slate-50 tabular-nums"
              >
                {report.overallScore}
              </span>
              <span className="font-mono text-xs text-slate-400 tabular-nums">/100</span>
            </div>
            <span className={`block text-[11px] font-semibold ${scoreToneClass}`}>
              {report.readinessLabel}
            </span>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2">
          <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
            Objetivo: {report.targetLabel}
          </p>
          {onReanalyze && (
            <button
              type="button"
              onClick={onReanalyze}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              <RefreshCw className="w-3 h-3" />
              Reanalizar
            </button>
          )}
        </div>
      </div>

      {/* Progress & Quick Telemetry Strip */}
      <div className="space-y-2.5">
        <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
          <div
            className={`h-full transition-all duration-150 ${barToneClass}`}
            style={{ width: `${report.overallScore}%` }}
          />
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
          <span>
            Palabras clave: <strong className="text-slate-800 dark:text-slate-200">{report.stats.matchedKeywordsCount}/{report.stats.totalKeywordsCount}</strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            Logros cuantificados: <strong className="text-slate-800 dark:text-slate-200">{report.stats.quantifiedBullets}/{report.stats.bulletCount}</strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            Verbos de acción: <strong className="text-slate-800 dark:text-slate-200">{report.stats.actionVerbBullets}/{report.stats.bulletCount}</strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            Extensión CV: <strong className="text-slate-800 dark:text-slate-200">{report.stats.wordCount} palabras</strong>
          </span>
        </div>
      </div>

      {/* 5 Weighted ATS Dimensions */}
      <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
        <h4 className="text-xs font-semibold text-slate-800 dark:text-slate-200">
          Desglose de compatibilidad ATS
        </h4>
        <div className="space-y-2.5">
          {report.dimensions.map((dim) => {
            const pct = dim.maxScore > 0 ? Math.round((dim.score / dim.maxScore) * 100) : 0;
            const fill =
              dim.status === 'strong'
                ? 'bg-emerald-600 dark:bg-emerald-500'
                : dim.status === 'moderate'
                  ? 'bg-blue-600 dark:bg-blue-500'
                  : 'bg-amber-600 dark:bg-amber-500';
            return (
              <div key={dim.key} className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-slate-700 dark:text-slate-200">
                    {dim.label}
                  </span>
                  <span className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums shrink-0">
                    {dim.score}/{dim.maxScore}
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full transition-all duration-150 ${fill}`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">{dim.detail}</p>
              </div>
            );
          })}
        </div>
      </div>

      {/* Keyword Gap & Career DNA Instant Sync */}
      <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h4 className="text-xs font-semibold text-slate-800 dark:text-slate-200">
            Palabras clave frente a la vacante
          </h4>
          <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
            {matchedKeywords.length} cubiertas · {addableKeywords.length} en Career DNA · {missingGapKeywords.length} brecha
          </span>
        </div>

        {addableKeywords.length > 0 && (
          <div className="space-y-1.5">
            <p className="text-[11px] font-medium text-blue-700 dark:text-blue-400">
              Disponibles en tu Career DNA (1 clic para incluir en este CV):
            </p>
            <div className="flex flex-wrap gap-1.5">
              {addableKeywords.map((kw) => (
                <button
                  key={kw.term}
                  type="button"
                  onClick={() => onAddSkillFromDna(kw.term)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium border border-blue-200 dark:border-blue-800 bg-blue-50/70 dark:bg-blue-950/30 text-blue-800 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/40 transition-colors"
                >
                  <Plus className="w-3 h-3" />
                  Añadir {kw.term}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[11px]">
          <div className="space-y-1">
            <p className="font-semibold text-emerald-700 dark:text-emerald-400">
              Detectadas en tu CV ({matchedKeywords.length})
            </p>
            {matchedKeywords.length > 0 ? (
              <ul className="space-y-1 text-slate-600 dark:text-slate-300">
                {matchedKeywords.map((kw) => (
                  <li key={kw.term} className="flex items-baseline justify-between gap-2">
                    <span className="font-medium text-slate-800 dark:text-slate-100 shrink-0">
                      {kw.term}
                    </span>
                    <span className="text-slate-400 dark:text-slate-500 text-right truncate max-w-[140px]">
                      {kw.foundIn.join(', ')}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-slate-500 dark:text-slate-400">
                Aún no coinciden palabras clave de la vacante.
              </p>
            )}
          </div>

          <div className="space-y-1">
            <p className="font-semibold text-amber-700 dark:text-amber-400">
              Brechas reales ({missingGapKeywords.length})
            </p>
            {missingGapKeywords.length > 0 ? (
              <ul className="space-y-1 text-slate-600 dark:text-slate-300">
                {missingGapKeywords.map((kw) => (
                  <li key={kw.term} className="flex items-baseline justify-between gap-2">
                    <span>{kw.term}</span>
                    <span className="text-slate-400 dark:text-slate-500">
                      {kw.importance === 'required'
                        ? 'Requerida'
                        : kw.importance === 'preferred'
                          ? 'Deseable'
                          : 'Título'}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-slate-500 dark:text-slate-400">
                Sin brechas técnicas detectadas frente a esta vacante.
              </p>
            )}
          </div>
        </div>
        {missingGapKeywords.length > 0 && (
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Regla de honestidad: nunca añadas al CV habilidades que aún no posees; úsalas como guía en Skill Gap.
          </p>
        )}
      </div>

      {/* Prioritized Live Optimizations */}
      {report.suggestions.length > 0 && (
        <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
          <h4 className="text-xs font-semibold text-slate-800 dark:text-slate-200">
            Acciones de mayor impacto
          </h4>
          <ul className="space-y-2">
            {report.suggestions.map((sug) => (
              <li
                key={sug.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 last:pb-0 border-b last:border-b-0 border-slate-100 dark:border-slate-800"
              >
                <div className="space-y-0.5 min-w-0">
                  <p className="font-medium text-slate-800 dark:text-slate-200">
                    {sug.title}
                    {sug.impactPoints > 0 && (
                      <span className="ml-2 font-mono text-[11px] text-blue-600 dark:text-blue-400 tabular-nums">
                        +{sug.impactPoints} pts est.
                      </span>
                    )}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">{sug.detail}</p>
                </div>
                {sug.actionType && (
                  <button
                    type="button"
                    onClick={() => onApplySuggestion(sug)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                  >
                    <RefreshCw className="w-3 h-3" />
                    Aplicar
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Structural ATS Checks */}
      <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2">
        <h4 className="text-xs font-semibold text-slate-800 dark:text-slate-200">
          Validación de formato y parser ATS
        </h4>
        <ul className="space-y-1.5">
          {report.checks.map((chk) => (
            <li key={chk.id} className="flex items-start gap-2 text-[11px]">
              {chk.severity === 'pass' ? (
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
              ) : chk.severity === 'warn' ? (
                <AlertCircle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              ) : (
                <ShieldAlert className="w-3.5 h-3.5 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
              )}
              <div>
                <span className="font-medium text-slate-800 dark:text-slate-200">{chk.label}</span>
                <span className="text-slate-500 dark:text-slate-400"> — {chk.detail}</span>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
};
