import type { Opportunity, OpportunityCategory } from '../types/radar';

export interface CountryBenchmarkProfile {
  key: string;
  label: string;
  currencyCode: string;
  usdToLocalRate: number;
  /** Baseline monthly USD intern/fellowship range [min, max] */
  internMonthlyUsd: [number, number];
  /** Baseline monthly USD entry-level range [min, max] */
  entryLevelMonthlyUsd: [number, number];
  /** Baseline monthly USD scholarship/research stipend range [min, max] */
  stipendMonthlyUsd: [number, number];
  /** Typical relocation subsidy range in USD when onsite/relocating [min, max] */
  relocationUsdRange: [number, number];
  relocationDetailOnsite: string;
  relocationDetailVisaBonus: string;
  costOfLivingIndex: number; // 100 = US baseline
}

export const COUNTRY_BENCHMARKS: CountryBenchmarkProfile[] = [
  {
    key: 'United States',
    label: 'United States',
    currencyCode: 'USD',
    usdToLocalRate: 1,
    internMonthlyUsd: [4200, 7800],
    entryLevelMonthlyUsd: [5800, 9600],
    stipendMonthlyUsd: [3200, 6200],
    relocationUsdRange: [1500, 4500],
    relocationDetailOnsite: '$1,500–$4,500 USD est. (vuelo + vivienda corporativa)',
    relocationDetailVisaBonus: '$2,000–$5,000 USD est. (vuelo, vivienda y soporte J-1/visa)',
    costOfLivingIndex: 100,
  },
  {
    key: 'Switzerland',
    label: 'Switzerland',
    currencyCode: 'CHF',
    usdToLocalRate: 0.88,
    internMonthlyUsd: [3600, 5600],
    entryLevelMonthlyUsd: [6200, 9200],
    stipendMonthlyUsd: [3400, 4800],
    relocationUsdRange: [1200, 2800],
    relocationDetailOnsite: '$1,200–$2,800 USD est. (subsidio de traslado + viaje)',
    relocationDetailVisaBonus: '$1,500–$3,200 USD est. (permiso cantonal + viaje + instalación)',
    costOfLivingIndex: 122,
  },
  {
    key: 'Germany',
    label: 'Germany',
    currencyCode: 'EUR',
    usdToLocalRate: 0.92,
    internMonthlyUsd: [1800, 3100],
    entryLevelMonthlyUsd: [3900, 5800],
    stipendMonthlyUsd: [1300, 2200],
    relocationUsdRange: [900, 2500],
    relocationDetailOnsite: '$900–$2,500 USD est. (billete + apoyo inicial de alquiler)',
    relocationDetailVisaBonus: '$1,200–$3,000 USD est. (traslado UE + gestión de visa)',
    costOfLivingIndex: 74,
  },
  {
    key: 'United Kingdom',
    label: 'United Kingdom',
    currencyCode: 'GBP',
    usdToLocalRate: 0.79,
    internMonthlyUsd: [2400, 4400],
    entryLevelMonthlyUsd: [3700, 6200],
    stipendMonthlyUsd: [1800, 3000],
    relocationUsdRange: [1000, 2800],
    relocationDetailOnsite: '$1,000–$2,800 USD est. (vuelo + depósito temporal)',
    relocationDetailVisaBonus: '$1,500–$3,500 USD est. (traslado + cobertura parcial de visa)',
    costOfLivingIndex: 82,
  },
  {
    key: 'Netherlands',
    label: 'Netherlands',
    currencyCode: 'EUR',
    usdToLocalRate: 0.92,
    internMonthlyUsd: [1400, 2800],
    entryLevelMonthlyUsd: [3800, 5600],
    stipendMonthlyUsd: [1400, 2400],
    relocationUsdRange: [1000, 2600],
    relocationDetailOnsite: '$1,000–$2,600 USD est. (traslado + alojamiento temporal)',
    relocationDetailVisaBonus: '$1,500–$3,200 USD est. (sponsorship IND + viaje)',
    costOfLivingIndex: 79,
  },
  {
    key: 'European Union',
    label: 'European Union',
    currencyCode: 'EUR',
    usdToLocalRate: 0.92,
    internMonthlyUsd: [1300, 2600],
    entryLevelMonthlyUsd: [3100, 5000],
    stipendMonthlyUsd: [1400, 2100],
    relocationUsdRange: [1000, 3000],
    relocationDetailOnsite: '$1,000–$3,000 USD est. (contribución viaje/instalación UE)',
    relocationDetailVisaBonus: '$1,500–$3,500 USD est. (movilidad + instalación académica/laboral)',
    costOfLivingIndex: 70,
  },
  {
    key: 'Canada',
    label: 'Canada',
    currencyCode: 'CAD',
    usdToLocalRate: 1.38,
    internMonthlyUsd: [2600, 4500],
    entryLevelMonthlyUsd: [4000, 6500],
    stipendMonthlyUsd: [2000, 3400],
    relocationUsdRange: [1000, 2800],
    relocationDetailOnsite: '$1,000–$2,800 USD est. (vuelo + vivienda inicial)',
    relocationDetailVisaBonus: '$1,400–$3,400 USD est. (permiso de trabajo + traslado)',
    costOfLivingIndex: 76,
  },
  {
    key: 'Spain',
    label: 'Spain',
    currencyCode: 'EUR',
    usdToLocalRate: 0.92,
    internMonthlyUsd: [950, 1750],
    entryLevelMonthlyUsd: [2200, 3600],
    stipendMonthlyUsd: [1000, 1700],
    relocationUsdRange: [500, 1500],
    relocationDetailOnsite: '$500–$1,500 USD est. (ayuda puntual de traslado)',
    relocationDetailVisaBonus: '$800–$2,000 USD est. (viaje + trámite inicial)',
    costOfLivingIndex: 58,
  },
  {
    key: 'Mexico',
    label: 'Mexico',
    currencyCode: 'MXN',
    usdToLocalRate: 19.5,
    internMonthlyUsd: [550, 1250],
    entryLevelMonthlyUsd: [1300, 2600],
    stipendMonthlyUsd: [650, 1200],
    relocationUsdRange: [300, 1000],
    relocationDetailOnsite: '$300–$1,000 USD est. (apoyo nacional o traslado puntual)',
    relocationDetailVisaBonus: '$500–$1,400 USD est. (vuelo regional + instalación)',
    costOfLivingIndex: 43,
  },
  {
    key: 'Singapore',
    label: 'Singapore',
    currencyCode: 'SGD',
    usdToLocalRate: 1.34,
    internMonthlyUsd: [2100, 4200],
    entryLevelMonthlyUsd: [3900, 6400],
    stipendMonthlyUsd: [2000, 3300],
    relocationUsdRange: [1200, 3000],
    relocationDetailOnsite: '$1,200–$3,000 USD est. (vuelo + primer mes)',
    relocationDetailVisaBonus: '$1,500–$3,500 USD est. (Employment Pass/TEP + vuelo)',
    costOfLivingIndex: 89,
  },
  {
    key: 'Global',
    label: 'Global / Remote',
    currencyCode: 'USD',
    usdToLocalRate: 1,
    internMonthlyUsd: [1400, 2800],
    entryLevelMonthlyUsd: [2600, 5200],
    stipendMonthlyUsd: [1500, 2600],
    relocationUsdRange: [0, 600],
    relocationDetailOnsite: 'No aplica traslado físico (posible bono remoto $250–$600 USD)',
    relocationDetailVisaBonus: 'Sin reubicación física; estipendio o equipamiento remoto',
    costOfLivingIndex: 68,
  },
];

const DEFAULT_FALLBACK_PROFILE: CountryBenchmarkProfile = {
  key: 'International',
  label: 'Referencia Internacional',
  currencyCode: 'USD',
  usdToLocalRate: 1,
  internMonthlyUsd: [1200, 2500],
  entryLevelMonthlyUsd: [2400, 4400],
  stipendMonthlyUsd: [1200, 2200],
  relocationUsdRange: [600, 1800],
  relocationDetailOnsite: '$600–$1,800 USD est. (según política de la organización)',
  relocationDetailVisaBonus: '$900–$2,400 USD est. (apoyo estimado de viaje/visa)',
  costOfLivingIndex: 65,
};

const COUNTRY_ALIASES: Record<string, string> = {
  usa: 'United States',
  us: 'United States',
  'u.s.': 'United States',
  'united states of america': 'United States',
  'estados unidos': 'United States',
  suiza: 'Switzerland',
  alemania: 'Germany',
  deutschland: 'Germany',
  uk: 'United Kingdom',
  'reino unido': 'United Kingdom',
  england: 'United Kingdom',
  'países bajos': 'Netherlands',
  holanda: 'Netherlands',
  eu: 'European Union',
  europe: 'European Union',
  'unión europea': 'European Union',
  europa: 'European Union',
  canadá: 'Canada',
  españa: 'Spain',
  méxico: 'Mexico',
  singapur: 'Singapore',
  remote: 'Global',
  worldwide: 'Global',
  remoto: 'Global',
};

export function resolveCountryBenchmark(rawCountry: string): CountryBenchmarkProfile {
  const cleaned = rawCountry.trim();
  if (!cleaned) return DEFAULT_FALLBACK_PROFILE;
  const lower = cleaned.toLowerCase();

  const aliasTarget = COUNTRY_ALIASES[lower];
  if (aliasTarget) {
    const matchedAlias = COUNTRY_BENCHMARKS.find((b) => b.key === aliasTarget);
    if (matchedAlias) return matchedAlias;
  }

  const direct = COUNTRY_BENCHMARKS.find(
    (b) =>
      b.key.toLowerCase() === lower ||
      lower.includes(b.key.toLowerCase()) ||
      b.label.toLowerCase() === lower,
  );
  if (direct) return direct;

  return {
    ...DEFAULT_FALLBACK_PROFILE,
    key: cleaned,
    label: cleaned,
  };
}

export interface CountryEstimateSide {
  countryLabel: string;
  isUnpaidOrCompetition: boolean;
  salaryMonthlyUsd: [number, number] | null;
  salaryRangeLabel: string;
  localCurrencyLabel: string;
  relocationSummary: string;
  relocationRangeUsd: [number, number] | null;
  relocationTier: 'Alto' | 'Moderado' | 'Remoto / Equipo' | 'No incluido';
  costOfLivingIndex: number;
}

export interface OpportunityCompensationComparison {
  opportunitySide: CountryEstimateSide;
  comparisonSide: CountryEstimateSide;
  selectedCompareCountry: string;
  availableCountries: string[];
  salaryDeltaPercent: number | null;
  relocationDeltaUsd: number | null;
  declaredCompensation: string;
  disclaimer: string;
}

function pickSalaryBand(
  profile: CountryBenchmarkProfile,
  category: OpportunityCategory,
): [number, number] {
  if (category === 'entry-level') return profile.entryLevelMonthlyUsd;
  if (category === 'scholarship' || category === 'fellowship' || category === 'research') {
    return profile.stipendMonthlyUsd;
  }
  return profile.internMonthlyUsd;
}

function formatUsdRange(min: number, max: number): string {
  const fmt = (n: number) => `$${n.toLocaleString('en-US')}`;
  return `${fmt(min)}–${fmt(max)} USD/mes`;
}

function formatLocalRange(
  minUsd: number,
  maxUsd: number,
  profile: CountryBenchmarkProfile,
): string {
  if (profile.currencyCode === 'USD') {
    return 'Referencia directa en USD';
  }
  const minLocal = Math.round((minUsd * profile.usdToLocalRate) / 50) * 50;
  const maxLocal = Math.round((maxUsd * profile.usdToLocalRate) / 50) * 50;
  return `≈ ${minLocal.toLocaleString('en-US')}–${maxLocal.toLocaleString('en-US')} ${profile.currencyCode}/mes`;
}

function buildSideEstimate(
  profile: CountryBenchmarkProfile,
  opp: Opportunity,
  isPrimaryOpportunityCountry: boolean,
): CountryEstimateSide {
  const isUnpaidOrComp =
    opp.compensationType === 'unpaid' || opp.category === 'competition';

  if (isUnpaidOrComp && isPrimaryOpportunityCountry) {
    return {
      countryLabel: profile.label,
      isUnpaidOrCompetition: true,
      salaryMonthlyUsd: null,
      salaryRangeLabel: 'Sin salario mensual (competencia / voluntaria)',
      localCurrencyLabel: 'Premios o becas puntuales según convocatoria',
      relocationSummary:
        opp.modality === 'remote'
          ? 'No aplica (participación remota)'
          : 'Posible beca de viaje para finalistas (no garantizada)',
      relocationRangeUsd: null,
      relocationTier: 'No incluido',
      costOfLivingIndex: profile.costOfLivingIndex,
    };
  }

  const [minUsd, maxUsd] = pickSalaryBand(profile, opp.category);

  let relocationSummary: string;
  let relocationRangeUsd: [number, number] | null;
  let relocationTier: CountryEstimateSide['relocationTier'];

  if (isPrimaryOpportunityCountry && opp.modality === 'remote') {
    relocationRangeUsd = [0, 600];
    relocationSummary = 'Sin traslado físico · Bono remoto est. $0–$600 USD';
    relocationTier = 'Remoto / Equipo';
  } else if (profile.key === 'Global') {
    relocationRangeUsd = [0, 600];
    relocationSummary = profile.relocationDetailOnsite;
    relocationTier = 'Remoto / Equipo';
  } else if (isPrimaryOpportunityCountry && opp.sponsorship === 'no') {
    relocationRangeUsd = [0, Math.round(profile.relocationUsdRange[0] * 0.6)];
    relocationSummary =
      'Sin sponsorship confirmado; reubicación usualmente a cargo del candidato';
    relocationTier = 'No incluido';
  } else if (
    (isPrimaryOpportunityCountry && opp.sponsorship === 'yes') ||
    profile.relocationUsdRange[1] >= 2500
  ) {
    relocationRangeUsd = profile.relocationUsdRange;
    relocationSummary = profile.relocationDetailVisaBonus;
    relocationTier = 'Alto';
  } else {
    relocationRangeUsd = profile.relocationUsdRange;
    relocationSummary = profile.relocationDetailOnsite;
    relocationTier = 'Moderado';
  }

  return {
    countryLabel: profile.label,
    isUnpaidOrCompetition: false,
    salaryMonthlyUsd: [minUsd, maxUsd],
    salaryRangeLabel: formatUsdRange(minUsd, maxUsd),
    localCurrencyLabel: formatLocalRange(minUsd, maxUsd, profile),
    relocationSummary,
    relocationRangeUsd,
    relocationTier,
    costOfLivingIndex: profile.costOfLivingIndex,
  };
}

export function pickDefaultComparisonCountry(
  opportunityCountry: string,
  userResidenceCountry: string,
): string {
  const oppProfile = resolveCountryBenchmark(opportunityCountry);
  const resProfile = resolveCountryBenchmark(userResidenceCountry);
  if (
    userResidenceCountry.trim() &&
    resProfile.key.toLowerCase() !== oppProfile.key.toLowerCase()
  ) {
    return resProfile.key;
  }
  return oppProfile.key === 'United States' ? 'Germany' : 'United States';
}

export function compareOpportunityCompensation(
  opp: Opportunity,
  userResidenceCountry: string,
  requestedCompareCountry?: string,
): OpportunityCompensationComparison {
  const oppProfile = resolveCountryBenchmark(opp.country);
  const compareTarget =
    requestedCompareCountry?.trim() ||
    pickDefaultComparisonCountry(opp.country, userResidenceCountry);
  const compareProfile = resolveCountryBenchmark(compareTarget);

  const opportunitySide = buildSideEstimate(oppProfile, opp, true);
  const comparisonSide = buildSideEstimate(compareProfile, opp, false);

  let salaryDeltaPercent: number | null = null;
  if (opportunitySide.salaryMonthlyUsd && comparisonSide.salaryMonthlyUsd) {
    const oppMid =
      (opportunitySide.salaryMonthlyUsd[0] + opportunitySide.salaryMonthlyUsd[1]) / 2;
    const cmpMid =
      (comparisonSide.salaryMonthlyUsd[0] + comparisonSide.salaryMonthlyUsd[1]) / 2;
    if (cmpMid > 0) {
      salaryDeltaPercent = Math.round(((oppMid - cmpMid) / cmpMid) * 100);
    }
  }

  let relocationDeltaUsd: number | null = null;
  if (opportunitySide.relocationRangeUsd && comparisonSide.relocationRangeUsd) {
    const oppRelocMid =
      (opportunitySide.relocationRangeUsd[0] + opportunitySide.relocationRangeUsd[1]) / 2;
    const cmpRelocMid =
      (comparisonSide.relocationRangeUsd[0] + comparisonSide.relocationRangeUsd[1]) / 2;
    relocationDeltaUsd = Math.round(oppRelocMid - cmpRelocMid);
  }

  const availableCountries = COUNTRY_BENCHMARKS.map((b) => b.key);
  if (
    userResidenceCountry.trim() &&
    !availableCountries.some(
      (c) => c.toLowerCase() === resNameKey(userResidenceCountry).toLowerCase(),
    )
  ) {
    availableCountries.unshift(userResidenceCountry.trim());
  }

  return {
    opportunitySide,
    comparisonSide,
    selectedCompareCountry: compareProfile.key,
    availableCountries,
    salaryDeltaPercent,
    relocationDeltaUsd,
    declaredCompensation: opp.compensationText,
    disclaimer:
      'Estimación referencial según país, categoría y modalidad; no sustituye la oferta económica oficial de la organización.',
  };
}

function resNameKey(country: string): string {
  return resolveCountryBenchmark(country).key;
}

export type ChartBenchmarkRole = 'internship' | 'entry-level' | 'stipend';

export interface CountryChartDatum {
  countryKey: string;
  shortLabel: string;
  countryLabel: string;
  avgSalaryUsd: number;
  salaryMinUsd: number;
  salaryMaxUsd: number;
  avgRelocationUsd: number;
  relocationMinUsd: number;
  relocationMaxUsd: number;
  costOfLivingIndex: number;
  activeOffersCount: number;
}

const SHORT_COUNTRY_LABELS: Record<string, string> = {
  'United States': 'USA',
  'United Kingdom': 'UK',
  'European Union': 'EU',
  Switzerland: 'Suiza',
  Germany: 'Alemania',
  Netherlands: 'Países Bajos',
  Canada: 'Canadá',
  Spain: 'España',
  Mexico: 'México',
  Singapore: 'Singapur',
  Global: 'Global',
};

export function buildCountryCompensationChartData(
  roleType: ChartBenchmarkRole,
  opportunities: Opportunity[] = [],
): CountryChartDatum[] {
  const offerCountByCountry = new Map<string, number>();
  for (const opp of opportunities) {
    const key = resolveCountryBenchmark(opp.country).key;
    offerCountByCountry.set(key, (offerCountByCountry.get(key) ?? 0) + 1);
  }

  return COUNTRY_BENCHMARKS.map((profile) => {
    const band =
      roleType === 'entry-level'
        ? profile.entryLevelMonthlyUsd
        : roleType === 'stipend'
          ? profile.stipendMonthlyUsd
          : profile.internMonthlyUsd;
    const avgSalaryUsd = Math.round((band[0] + band[1]) / 2);
    const avgRelocationUsd = Math.round(
      (profile.relocationUsdRange[0] + profile.relocationUsdRange[1]) / 2,
    );

    return {
      countryKey: profile.key,
      shortLabel: SHORT_COUNTRY_LABELS[profile.key] ?? profile.label,
      countryLabel: profile.label,
      avgSalaryUsd,
      salaryMinUsd: band[0],
      salaryMaxUsd: band[1],
      avgRelocationUsd,
      relocationMinUsd: profile.relocationUsdRange[0],
      relocationMaxUsd: profile.relocationUsdRange[1],
      costOfLivingIndex: profile.costOfLivingIndex,
      activeOffersCount: offerCountByCountry.get(profile.key) ?? 0,
    };
  }).sort((a, b) => b.avgSalaryUsd - a.avgSalaryUsd);
}

