import React from 'react';
import { ArrowLeftRight, ChevronDown, ChevronUp } from 'lucide-react';
import type { Opportunity } from '../types/radar';
import { compareOpportunityCompensation } from '../utils/compensationComparator';

interface SalaryRelocationComparatorProps {
  opportunity: Opportunity;
  userResidenceCountry: string;
  defaultExpanded?: boolean;
}

export const SalaryRelocationComparator: React.FC<SalaryRelocationComparatorProps> = ({
  opportunity,
  userResidenceCountry,
  defaultExpanded = false,
}) => {
  const [expanded, setExpanded] = React.useState(defaultExpanded);
  const [compareCountry, setCompareCountry] = React.useState<string>('');
  const selectId = React.useId();

  const comparison = React.useMemo(
    () =>
      compareOpportunityCompensation(
        opportunity,
        userResidenceCountry,
        compareCountry || undefined,
      ),
    [opportunity, userResidenceCountry, compareCountry],
  );

  const { opportunitySide, comparisonSide } = comparison;

  const maxBarCeiling = React.useMemo(() => {
    const oppMax = opportunitySide.salaryMonthlyUsd?.[1] ?? 0;
    const cmpMax = comparisonSide.salaryMonthlyUsd?.[1] ?? 0;
    return Math.max(oppMax, cmpMax, 1);
  }, [opportunitySide.salaryMonthlyUsd, comparisonSide.salaryMonthlyUsd]);

  const oppBarPct = opportunitySide.salaryMonthlyUsd
    ? Math.max(
        8,
        Math.round(
          (((opportunitySide.salaryMonthlyUsd[0] + opportunitySide.salaryMonthlyUsd[1]) / 2) /
            maxBarCeiling) *
            100,
        ),
      )
    : 0;

  const cmpBarPct = comparisonSide.salaryMonthlyUsd
    ? Math.max(
        8,
        Math.round(
          (((comparisonSide.salaryMonthlyUsd[0] + comparisonSide.salaryMonthlyUsd[1]) / 2) /
            maxBarCeiling) *
            100,
        ),
      )
    : 0;

  const compactRelocText = opportunitySide.relocationRangeUsd
    ? opportunitySide.relocationRangeUsd[1] === 0
      ? 'No aplica'
      : opportunitySide.relocationRangeUsd[0] === 0
        ? `Hasta $${opportunitySide.relocationRangeUsd[1].toLocaleString('en-US')} USD`
        : `$${opportunitySide.relocationRangeUsd[0].toLocaleString('en-US')}–$${opportunitySide.relocationRangeUsd[1].toLocaleString('en-US')} USD`
    : opportunitySide.relocationTier;

  return (
    <div className="mt-2.5 pt-2.5 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
      {/* Compact 1-line summary visible on every opportunity card */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-slate-600 dark:text-slate-300 min-w-0">
          <span>
            Salario est. ({opportunitySide.countryLabel}):{' '}
            <strong className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
              {opportunitySide.salaryRangeLabel}
            </strong>
          </span>
          <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
            ·
          </span>
          <span>
            Subsidio reubicación est.:{' '}
            <strong className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
              {compactRelocText}
            </strong>
          </span>
          {comparison.salaryDeltaPercent !== null && (
            <>
              <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
                ·
              </span>
              <span
                className={`font-mono font-semibold tabular-nums ${
                  comparison.salaryDeltaPercent >= 0
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-amber-700 dark:text-amber-400'
                }`}
              >
                {comparison.salaryDeltaPercent >= 0 ? '+' : ''}
                {comparison.salaryDeltaPercent}% vs {comparisonSide.countryLabel}
              </span>
            </>
          )}
        </div>

        <button
          type="button"
          aria-expanded={expanded}
          aria-label={
            expanded
              ? `Ocultar comparador por país para ${opportunity.title}`
              : `Comparar por país para ${opportunity.title}`
          }
          onClick={() => setExpanded((prev) => !prev)}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300 whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          <ArrowLeftRight className="w-3.5 h-3.5" />
          <span>{expanded ? 'Ocultar comparador' : 'Comparar por país'}</span>
          {expanded ? (
            <ChevronUp className="w-3.5 h-3.5" />
          ) : (
            <ChevronDown className="w-3.5 h-3.5" />
          )}
        </button>
      </div>

      {/* Expandable Side-by-Side Country Comparator */}
      {expanded && (
        <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2.5 border-b border-slate-100 dark:border-slate-800">
            <div>
              <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                Comparador estimado de salario y subsidio de reubicación
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Oferta declarada: {comparison.declaredCompensation}
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <label
                htmlFor={selectId}
                className="text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap"
              >
                Comparar contra:
              </label>
              <select
                id={selectId}
                value={comparison.selectedCompareCountry}
                onChange={(e) => setCompareCountry(e.target.value)}
                className="px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              >
                {comparison.availableCountries.map((countryName) => (
                  <option key={countryName} value={countryName}>
                    {countryName}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            {/* Column 1: Opportunity Country */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-slate-900 dark:text-slate-100">
                  Destino: {opportunitySide.countryLabel}
                </span>
                <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                  Costo vida: {opportunitySide.costOfLivingIndex}
                </span>
              </div>

              <div className="space-y-1">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-slate-500 dark:text-slate-400">Rango mensual est.</span>
                  <span className="font-mono font-semibold text-slate-900 dark:text-slate-50 tabular-nums">
                    {opportunitySide.salaryRangeLabel}
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-blue-600 dark:bg-blue-500 transition-all duration-200"
                    style={{ width: `${oppBarPct}%` }}
                  />
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                  {opportunitySide.localCurrencyLabel}
                </p>
              </div>

              <div className="pt-1 border-t border-slate-100 dark:border-slate-800 space-y-0.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500 dark:text-slate-400">Subsidio reubicación</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    {opportunitySide.relocationTier}
                  </span>
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                  {opportunitySide.relocationSummary}
                </p>
              </div>
            </div>

            {/* Column 2: Comparison Country */}
            <div className="space-y-2 sm:border-l sm:border-slate-100 sm:dark:border-slate-800 sm:pl-4">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-slate-900 dark:text-slate-100">
                  Referencia: {comparisonSide.countryLabel}
                </span>
                <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                  Costo vida: {comparisonSide.costOfLivingIndex}
                </span>
              </div>

              <div className="space-y-1">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-slate-500 dark:text-slate-400">Rango mensual est.</span>
                  <span className="font-mono font-semibold text-slate-900 dark:text-slate-50 tabular-nums">
                    {comparisonSide.salaryRangeLabel}
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-slate-600 dark:bg-slate-400 transition-all duration-200"
                    style={{ width: `${cmpBarPct}%` }}
                  />
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                  {comparisonSide.localCurrencyLabel}
                </p>
              </div>

              <div className="pt-1 border-t border-slate-100 dark:border-slate-800 space-y-0.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500 dark:text-slate-400">Subsidio reubicación</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    {comparisonSide.relocationTier}
                  </span>
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                  {comparisonSide.relocationSummary}
                </p>
              </div>
            </div>
          </div>

          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1 text-[11px] text-slate-500 dark:text-slate-400">
            <p className="font-medium text-slate-700 dark:text-slate-300 tabular-nums">
              {comparison.salaryDeltaPercent !== null
                ? `Diferencia salarial est.: ${comparison.salaryDeltaPercent >= 0 ? '+' : ''}${comparison.salaryDeltaPercent}% en ${opportunitySide.countryLabel} frente a ${comparisonSide.countryLabel}`
                : 'Comparativa salarial directa no aplicable para categorías sin salario mensual.'}
              {comparison.relocationDeltaUsd !== null &&
              comparison.relocationDeltaUsd !== 0
                ? ` · Diferencia en reubicación est.: ${comparison.relocationDeltaUsd > 0 ? '+' : '-'}$${Math.abs(comparison.relocationDeltaUsd).toLocaleString('en-US')} USD`
                : ''}
            </p>
            <p>{comparison.disclaimer}</p>
          </div>
        </div>
      )}
    </div>
  );
};
