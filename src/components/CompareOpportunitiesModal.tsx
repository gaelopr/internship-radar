import React from 'react';
import {
  BookmarkPlus,
  Check,
  ExternalLink,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type { CareerDna, Opportunity } from '../types/radar';
import { buildOpportunityComparisonMatrix } from '../utils/opportunityComparison';
import { sanitizeHttpUrl } from '../utils/security';
import { getEligibilitySummaryLabel, type AppLanguage } from '../utils/i18n';

interface CompareOpportunitiesModalProps {
  dna: CareerDna;
  opportunities: Opportunity[];
  savedOpportunityIds: Set<string>;
  language?: AppLanguage;
  onRemoveOpportunity: (id: string) => void;
  onSaveToTracker: (opp: Opportunity, matchScore: number) => void;
  onOpenCopilot: (opp: Opportunity) => void;
  onClose: () => void;
}

export const CompareOpportunitiesModal: React.FC<CompareOpportunitiesModalProps> = ({
  dna,
  opportunities,
  savedOpportunityIds,
  language = 'es',
  onRemoveOpportunity,
  onSaveToTracker,
  onOpenCopilot,
  onClose,
}) => {
  const isEn = language === 'en';
  const matrix = React.useMemo(
    () => buildOpportunityComparisonMatrix(dna, opportunities),
    [dna, opportunities],
  );

  React.useEffect(() => {
    function handleKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onClose]);

  const formatTriState = (val: 'yes' | 'no' | 'unknown') =>
    val === 'yes'
      ? isEn
        ? 'Yes'
        : 'Sí'
      : val === 'no'
        ? 'No'
        : isEn
          ? 'Unspecified'
          : 'No especificado';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60"
      role="dialog"
      aria-modal="true"
      aria-labelledby="compare-modal-title"
    >
      <div className="w-full max-w-5xl max-h-[90vh] flex flex-col rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
          <div>
            <h3
              id="compare-modal-title"
              className="text-lg font-bold text-slate-900 dark:text-slate-50"
            >
              {isEn
                ? `Opportunity comparison (${matrix.columns.length})`
                : `Comparador de oportunidades (${matrix.columns.length})`}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {isEn
                ? `Side-by-side view based on your Career DNA (${dna.residenceCountry || 'Global'}). Match score estimates alignment with public requirements, not hiring odds.`
                : `Evaluación lado a lado según tu Career DNA (${dna.residenceCountry || 'Global'}). El Match conocido mide afinidad con requisitos públicos, no probabilidad de contratación.`}
            </p>
          </div>
          <button
            type="button"
            aria-label={isEn ? 'Close opportunity comparison' : 'Cerrar comparador de oportunidades'}
            onClick={onClose}
            className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Comparison Table */}
        <div className="flex-1 overflow-auto p-5">
          {matrix.columns.length < 2 ? (
            <div className="py-10 text-center space-y-2 text-sm text-slate-500 dark:text-slate-400">
              <p>
                {isEn
                  ? 'Select at least 2 opportunities to compare them side by side.'
                  : 'Selecciona al menos 2 oportunidades para compararlas lado a lado.'}
              </p>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-lg text-xs font-semibold bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900"
              >
                {isEn ? 'Back to Jobs' : 'Volver a Discovery'}
              </button>
            </div>
          ) : (
            <table className="w-full min-w-[680px] border-collapse text-xs text-left">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800">
                  <th className="py-3 pr-4 w-44 font-semibold text-slate-500 dark:text-slate-400 align-top">
                    {isEn ? 'Criterion' : 'Criterio'}
                  </th>
                  {matrix.columns.map(({ opportunity }) => (
                    <th
                      key={opportunity.id}
                      className="py-3 px-3 align-top border-l border-slate-100 dark:border-slate-800"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                            {opportunity.company}
                          </p>
                          <p className="text-sm font-bold text-slate-900 dark:text-slate-50 leading-snug mt-0.5">
                            {opportunity.title}
                          </p>
                        </div>
                        <button
                          type="button"
                          aria-label={
                            isEn
                              ? `Remove ${opportunity.title} from comparison`
                              : `Quitar ${opportunity.title} de la comparación`
                          }
                          onClick={() => onRemoveOpportunity(opportunity.id)}
                          className="p-1 rounded text-slate-400 hover:text-red-600 dark:hover:text-red-400 shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {/* Match */}
                <tr>
                  <th className="py-3 pr-4 font-medium text-slate-600 dark:text-slate-300">
                    {isEn ? 'Known match' : 'Match conocido'}
                  </th>
                  {matrix.columns.map(({ opportunity, match }) => {
                    const isBest = matrix.highestMatchId === opportunity.id;
                    return (
                      <td
                        key={opportunity.id}
                        className="py-3 px-3 border-l border-slate-100 dark:border-slate-800"
                      >
                        <div className="flex items-baseline gap-2">
                          <span className="font-mono text-base font-bold text-slate-900 dark:text-slate-50 tabular-nums">
                            {match.score}%
                          </span>
                          {isBest && (
                            <span className="text-[11px] font-semibold text-blue-600 dark:text-blue-400">
                              {isEn ? 'Highest match' : 'Mayor match'}
                            </span>
                          )}
                        </div>
                      </td>
                    );
                  })}
                </tr>

                {/* Eligibility */}
                <tr>
                  <th className="py-3 pr-4 font-medium text-slate-600 dark:text-slate-300 align-top">
                    {isEn ? 'Eligibility' : 'Elegibilidad'}
                  </th>
                  {matrix.columns.map(({ opportunity, eligibility }) => (
                    <td
                      key={opportunity.id}
                      className="py-3 px-3 border-l border-slate-100 dark:border-slate-800 align-top space-y-1"
                    >
                      <p
                        className={`font-semibold ${
                          eligibility.overall === 'eligible'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : eligibility.overall === 'ineligible'
                              ? 'text-red-700 dark:text-red-400'
                              : 'text-amber-700 dark:text-amber-400'
                        }`}
                      >
                        {getEligibilitySummaryLabel(language, eligibility)}
                      </p>
                      <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                        {isEn
                          ? `${eligibility.counts.cumple} met · ${eligibility.counts.noCumple} missing · ${eligibility.counts.verifica} verify`
                          : `${eligibility.counts.cumple} cumple · ${eligibility.counts.noCumple} no cumple · ${eligibility.counts.verifica} verificar`}
                      </p>
                    </td>
                  ))}
                </tr>

                {/* Location & Modality */}
                <tr>
                  <th className="py-3 pr-4 font-medium text-slate-600 dark:text-slate-300">
                    {isEn ? 'Country & modality' : 'País y modalidad'}
                  </th>
                  {matrix.columns.map(({ opportunity }) => (
                    <td
                      key={opportunity.id}
                      className="py-3 px-3 border-l border-slate-100 dark:border-slate-800 text-slate-800 dark:text-slate-200"
                    >
                      {opportunity.country} · <span className="capitalize">{opportunity.modality}</span> · {opportunity.duration}
                    </td>
                  ))}
                </tr>

                {/* Sponsorship & International */}
                <tr>
                  <th className="py-3 pr-4 font-medium text-slate-600 dark:text-slate-300">
                    {isEn ? 'International / Sponsorship' : 'Internacional / Sponsorship'}
                  </th>
                  {matrix.columns.map(({ opportunity }) => (
                    <td
                      key={opportunity.id}
                      className="py-3 px-3 border-l border-slate-100 dark:border-slate-800 text-slate-700 dark:text-slate-300"
                    >
                      {isEn ? 'International' : 'Internacional'}: {formatTriState(opportunity.internationalEligible)} · Visa: {formatTriState(opportunity.sponsorship)}
                    </td>
                  ))}
                </tr>

                {/* Declared & Estimated Compensation */}
                <tr>
                  <th className="py-3 pr-4 font-medium text-slate-600 dark:text-slate-300 align-top">
                    {isEn ? 'Pay & country estimate' : 'Salario y est. por país'}
                  </th>
                  {matrix.columns.map(({ opportunity, compensation }) => (
                    <td
                      key={opportunity.id}
                      className="py-3 px-3 border-l border-slate-100 dark:border-slate-800 align-top space-y-0.5"
                    >
                      <p className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                        {compensation.opportunitySide.salaryRangeLabel}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {isEn ? 'Posted' : 'Declarado'}: {opportunity.compensationText}
                      </p>
                    </td>
                  ))}
                </tr>

                {/* Relocation Subsidy */}
                <tr>
                  <th className="py-3 pr-4 font-medium text-slate-600 dark:text-slate-300 align-top">
                    {isEn ? 'Est. relocation support' : 'Subsidio reubicación est.'}
                  </th>
                  {matrix.columns.map(({ opportunity, compensation }) => (
                    <td
                      key={opportunity.id}
                      className="py-3 px-3 border-l border-slate-100 dark:border-slate-800 align-top text-slate-700 dark:text-slate-300"
                    >
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        {compensation.opportunitySide.relocationTier}
                      </span>{' '}
                      · {compensation.opportunitySide.relocationSummary}
                    </td>
                  ))}
                </tr>

                {/* Deadline */}
                <tr>
                  <th className="py-3 pr-4 font-medium text-slate-600 dark:text-slate-300">
                    {isEn ? 'Deadline' : 'Fecha límite'}
                  </th>
                  {matrix.columns.map(({ opportunity, daysRemaining }) => (
                    <td
                      key={opportunity.id}
                      className="py-3 px-3 border-l border-slate-100 dark:border-slate-800 font-mono text-slate-800 dark:text-slate-200 tabular-nums"
                    >
                      {opportunity.deadline
                        ? `${opportunity.deadline} (${daysRemaining ?? 0}d)`
                        : isEn
                          ? 'Rolling / No fixed close'
                          : 'Continua / Sin cierre fijo'}
                    </td>
                  ))}
                </tr>

                {/* Skills Coverage */}
                <tr>
                  <th className="py-3 pr-4 font-medium text-slate-600 dark:text-slate-300 align-top">
                    {isEn ? 'Skills vs your DNA' : 'Habilidades vs tu DNA'}
                  </th>
                  {matrix.columns.map(({ opportunity, matchedSkills, missingSkills }) => (
                    <td
                      key={opportunity.id}
                      className="py-3 px-3 border-l border-slate-100 dark:border-slate-800 align-top space-y-1.5"
                    >
                      <p className="text-emerald-700 dark:text-emerald-400">
                        <span className="font-semibold">{isEn ? 'Matched:' : 'Cubiertas:'}</span>{' '}
                        {matchedSkills.length > 0
                          ? matchedSkills.join(', ')
                          : isEn
                            ? 'No direct match'
                            : 'Ninguna coincidencia directa'}
                      </p>
                      <p className="text-amber-700 dark:text-amber-400">
                        <span className="font-semibold">{isEn ? 'Missing:' : 'Faltantes:'}</span>{' '}
                        {missingSkills.length > 0
                          ? missingSkills.join(', ')
                          : isEn
                            ? '0 listed gaps'
                            : '0 faltantes listadas'}
                      </p>
                    </td>
                  ))}
                </tr>

                {/* Actions */}
                <tr>
                  <th className="py-4 pr-4 font-medium text-slate-600 dark:text-slate-300 align-top">
                    {isEn ? 'Actions' : 'Acciones'}
                  </th>
                  {matrix.columns.map(({ opportunity, match }) => {
                    const isSaved = savedOpportunityIds.has(opportunity.id);
                    return (
                      <td
                        key={opportunity.id}
                        className="py-4 px-3 border-l border-slate-100 dark:border-slate-800 align-top space-y-2"
                      >
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              onOpenCopilot(opportunity);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 whitespace-nowrap"
                          >
                            <Sparkles className="w-3.5 h-3.5" />
                            Copilot
                          </button>
                          <button
                            type="button"
                            disabled={isSaved}
                            onClick={() => onSaveToTracker(opportunity, match.score)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-blue-600 text-white hover:bg-blue-700 disabled:bg-emerald-600 whitespace-nowrap"
                          >
                            {isSaved ? (
                              <>
                                <Check className="w-3.5 h-3.5" />
                                {isEn ? 'In Tracker' : 'En Tracker'}
                              </>
                            ) : (
                              <>
                                <BookmarkPlus className="w-3.5 h-3.5" />
                                {isEn ? 'Save to Tracker' : 'Guardar en Tracker'}
                              </>
                            )}
                          </button>
                        </div>
                        {(() => {
                          const safeUrl = sanitizeHttpUrl(opportunity.sourceUrl);
                          return safeUrl ? (
                            <a
                              href={safeUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline"
                            >
                              {isEn
                                ? `Official portal (${opportunity.source})`
                                : `Fuente oficial (${opportunity.source})`}
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          ) : (
                            <span className="text-[11px] text-slate-400">
                              {isEn
                                ? `Unverifiable link (${opportunity.source})`
                                : `Enlace no verificable (${opportunity.source})`}
                            </span>
                          );
                        })()}
                      </td>
                    );
                  })}
                </tr>
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
};
