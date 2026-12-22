import React from 'react';
import { BarChart3, ChevronDown, ChevronUp, Filter } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { Opportunity } from '../types/radar';
import {
  buildCountryCompensationChartData,
  type ChartBenchmarkRole,
  type CountryChartDatum,
} from '../utils/compensationComparator';

interface CountryCompensationChartProps {
  opportunities: Opportunity[];
  userResidenceCountry: string;
  activeCountryFilter: string;
  onFilterByCountry: (countryKey: string) => void;
}

const ROLE_OPTIONS: Array<{ id: ChartBenchmarkRole; label: string }> = [
  { id: 'internship', label: 'Internships' },
  { id: 'entry-level', label: 'Entry-level' },
  { id: 'stipend', label: 'Fellowships y becas' },
];

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{ payload: CountryChartDatum }>;
}

const CountryChartTooltip: React.FC<CustomTooltipProps> = ({ active, payload }) => {
  if (!active || !payload?.length) return null;
  const item = payload[0].payload;

  return (
    <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 shadow-sm text-xs space-y-1.5 min-w-[220px]">
      <div className="flex items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-1.5">
        <span className="font-semibold text-slate-900 dark:text-slate-50">
          {item.countryLabel}
        </span>
        <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
          COL {item.costOfLivingIndex}
        </span>
      </div>

      <div className="flex items-center justify-between gap-3">
        <span className="text-slate-500 dark:text-slate-400">Media salarial est.:</span>
        <span className="font-mono font-semibold text-blue-600 dark:text-blue-400 tabular-nums">
          ${item.avgSalaryUsd.toLocaleString('en-US')} USD/mes
        </span>
      </div>
      <div className="flex items-center justify-between gap-3 text-[11px] text-slate-500 dark:text-slate-400">
        <span>Rango estimado:</span>
        <span className="font-mono tabular-nums">
          ${item.salaryMinUsd.toLocaleString('en-US')}–${item.salaryMaxUsd.toLocaleString('en-US')}
        </span>
      </div>

      <div className="flex items-center justify-between gap-3 pt-1 border-t border-slate-100 dark:border-slate-800">
        <span className="text-slate-500 dark:text-slate-400">Subsidio reubicación est.:</span>
        <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
          ${item.avgRelocationUsd.toLocaleString('en-US')} USD
        </span>
      </div>
      <div className="flex items-center justify-between gap-3 text-[11px] text-slate-500 dark:text-slate-400">
        <span>Ofertas activas en Radar:</span>
        <span className="font-mono tabular-nums">{item.activeOffersCount}</span>
      </div>
    </div>
  );
};

export const CountryCompensationChart: React.FC<CountryCompensationChartProps> = ({
  opportunities,
  userResidenceCountry,
  activeCountryFilter,
  onFilterByCountry,
}) => {
  const [expanded, setExpanded] = React.useState(true);
  const [roleType, setRoleType] = React.useState<ChartBenchmarkRole>('internship');
  const [selectedCountryKey, setSelectedCountryKey] = React.useState<string>('United States');

  const chartData = React.useMemo(
    () => buildCountryCompensationChartData(roleType, opportunities),
    [roleType, opportunities],
  );

  const selectedDatum = React.useMemo(
    () =>
      chartData.find((d) => d.countryKey === selectedCountryKey) ??
      chartData.find(
        (d) => d.countryKey.toLowerCase() === userResidenceCountry.trim().toLowerCase(),
      ) ??
      chartData[0],
    [chartData, selectedCountryKey, userResidenceCountry],
  );

  const isFilteredToSelected =
    selectedDatum &&
    activeCountryFilter.toLowerCase() === selectedDatum.countryKey.toLowerCase();

  return (
    <section
      aria-label="Comparativa visual de salarios y subsidios por país"
      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-4"
    >
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-50">
              Medias salariales y subsidios estimados por país (USD)
            </h3>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Haz clic en cualquier barra para inspeccionar el país o filtrar oportunidades disponibles.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {expanded && (
            <div
              role="group"
              aria-label="Categoría salarial del gráfico"
              className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800"
            >
              {ROLE_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setRoleType(opt.id)}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    roleType === opt.id
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-50 shadow-sm'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-50'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}

          <button
            type="button"
            aria-expanded={expanded}
            onClick={() => setExpanded((v) => !v)}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <span>{expanded ? 'Ocultar gráfico' : 'Mostrar gráfico'}</span>
            {expanded ? (
              <ChevronUp className="w-3.5 h-3.5" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" />
            )}
          </button>
        </div>
      </div>

      {expanded && (
        <>
          {/* Inline Legend */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300">
            <div className="flex flex-wrap items-center gap-4">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-blue-600 dark:bg-blue-500 inline-block" />
                Media salarial mensual est. (USD/mes)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-emerald-600 dark:bg-emerald-500 inline-block" />
                Subsidio de reubicación est. (USD)
              </span>
            </div>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              Valores referenciales de mercado
            </span>
          </div>

          {/* Recharts Interactive BarChart */}
          <div className="w-full h-[270px] min-w-0 text-slate-500 dark:text-slate-400">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={chartData}
                margin={{ top: 8, right: 12, left: 4, bottom: 8 }}
                barGap={4}
                onClick={(state) => {
                  const clickedLabel = state?.activeLabel;
                  if (typeof clickedLabel === 'string') {
                    const matched = chartData.find((d) => d.shortLabel === clickedLabel);
                    if (matched) setSelectedCountryKey(matched.countryKey);
                  }
                }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  stroke="currentColor"
                  strokeOpacity={0.14}
                />
                <XAxis
                  dataKey="shortLabel"
                  tick={{ fill: 'currentColor', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  interval={0}
                  angle={-20}
                  textAnchor="end"
                  height={44}
                />
                <YAxis
                  tick={{ fill: 'currentColor', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  width={54}
                  tickFormatter={(val: number) =>
                    val >= 1000 ? `$${(val / 1000).toFixed(1)}k` : `$${val}`
                  }
                />
                <Tooltip
                  cursor={{ fill: 'currentColor', fillOpacity: 0.06 }}
                  content={<CountryChartTooltip />}
                />
                <Bar
                  dataKey="avgSalaryUsd"
                  name="Media salarial mensual est."
                  radius={[4, 4, 0, 0]}
                  cursor="pointer"
                  onClick={(entry) => {
                    const key = (entry as unknown as { payload?: CountryChartDatum })?.payload
                      ?.countryKey;
                    if (key) setSelectedCountryKey(key);
                  }}
                >
                  {chartData.map((entry) => (
                    <Cell
                      key={`sal_${entry.countryKey}`}
                      fill={
                        entry.countryKey === selectedDatum?.countryKey
                          ? '#1d4ed8'
                          : '#3b82f6'
                      }
                      fillOpacity={entry.countryKey === selectedDatum?.countryKey ? 1 : 0.78}
                    />
                  ))}
                </Bar>
                <Bar
                  dataKey="avgRelocationUsd"
                  name="Subsidio reubicación est."
                  radius={[4, 4, 0, 0]}
                  cursor="pointer"
                  onClick={(entry) => {
                    const key = (entry as unknown as { payload?: CountryChartDatum })?.payload
                      ?.countryKey;
                    if (key) setSelectedCountryKey(key);
                  }}
                >
                  {chartData.map((entry) => (
                    <Cell
                      key={`rel_${entry.countryKey}`}
                      fill={
                        entry.countryKey === selectedDatum?.countryKey
                          ? '#047857'
                          : '#10b981'
                      }
                      fillOpacity={entry.countryKey === selectedDatum?.countryKey ? 1 : 0.78}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          {/* Interactive Selected Country Detail Strip */}
          {selectedDatum && (
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-slate-600 dark:text-slate-300">
                <span className="font-semibold text-slate-900 dark:text-slate-50">
                  {selectedDatum.countryLabel}
                </span>
                <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
                  ·
                </span>
                <span className="font-mono tabular-nums">
                  Salario medio est.:{' '}
                  <strong className="text-slate-900 dark:text-slate-100">
                    ${selectedDatum.avgSalaryUsd.toLocaleString('en-US')} USD/mes
                  </strong>
                </span>
                <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
                  ·
                </span>
                <span className="font-mono tabular-nums">
                  Subsidio est.:{' '}
                  <strong className="text-slate-900 dark:text-slate-100">
                    ${selectedDatum.avgRelocationUsd.toLocaleString('en-US')} USD
                  </strong>
                </span>
                <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
                  ·
                </span>
                <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  COL {selectedDatum.costOfLivingIndex} · {selectedDatum.activeOffersCount} activas
                </span>
              </div>

              {selectedDatum.activeOffersCount > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    onFilterByCountry(isFilteredToSelected ? 'all' : selectedDatum.countryKey)
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 self-start sm:self-auto"
                >
                  <Filter className="w-3.5 h-3.5" />
                  {isFilteredToSelected
                    ? 'Mostrar todos los países'
                    : `Filtrar por ${selectedDatum.countryLabel}`}
                </button>
              )}
            </div>
          )}
        </>
      )}
    </section>
  );
};
