import type {
  CareerDna,
  Opportunity,
  OpportunityFilters,
} from '../types/radar';
import { compareOpportunityCompensation } from './compensationComparator';
import { inferInternshipSector, inferInternshipTerm } from './internshipMeta';

export function isOpportunityExpired(
  opportunity: Opportunity,
  nowDate: Date = new Date(),
): boolean {
  if (opportunity.availabilityStatus === 'expired') return true;
  if (!opportunity.deadline) return false;
  const parsed = new Date(opportunity.deadline);
  if (Number.isNaN(parsed.getTime())) return false;
  const todayStart = new Date(
    nowDate.getFullYear(),
    nowDate.getMonth(),
    nowDate.getDate(),
  );
  return parsed.getTime() < todayStart.getTime();
}

export function daysUntilDeadline(
  deadline: string | null,
  nowDate: Date = new Date(),
): number | null {
  if (!deadline) return null;
  const parsed = new Date(deadline);
  if (Number.isNaN(parsed.getTime())) return null;
  const todayStart = new Date(
    nowDate.getFullYear(),
    nowDate.getMonth(),
    nowDate.getDate(),
  );
  const diffMs = parsed.getTime() - todayStart.getTime();
  return Math.ceil(diffMs / (1000 * 60 * 60 * 24));
}

export function filterActiveOpportunities(
  opportunities: Opportunity[],
  filters: OpportunityFilters,
  nowDate: Date = new Date(),
): Opportunity[] {
  const q = filters.query.trim().toLowerCase();
  const areaFilter = filters.area.trim().toLowerCase();
  const countryFilter = filters.country.trim().toLowerCase();
  const langFilter = filters.language.trim().toLowerCase();
  const durationFilter = filters.duration.trim().toLowerCase();

  return opportunities.filter((opp) => {
    if (isOpportunityExpired(opp, nowDate)) return false;

    if (q) {
      const haystack = [
        opp.title,
        opp.company,
        opp.area,
        opp.country,
        opp.description,
        ...opp.requiredSkills,
        ...opp.preferredSkills,
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(q)) return false;
    }

    if (filters.category !== 'all' && opp.category !== filters.category) {
      return false;
    }

    if (
      countryFilter &&
      countryFilter !== 'all' &&
      !opp.country.toLowerCase().includes(countryFilter)
    ) {
      return false;
    }

    if (filters.modality !== 'all' && opp.modality !== filters.modality) {
      return false;
    }

    if (
      filters.compensation !== 'all' &&
      opp.compensationType !== filters.compensation
    ) {
      return false;
    }

    if (filters.deadlineWindow !== 'all') {
      const days = daysUntilDeadline(opp.deadline, nowDate);
      if (days === null) return false;
      const maxDays =
        filters.deadlineWindow === '7d'
          ? 7
          : filters.deadlineWindow === '30d'
            ? 30
            : 90;
      if (days < 0 || days > maxDays) return false;
    }

    if (
      filters.educationLevel !== 'all' &&
      opp.educationLevel !== 'any' &&
      opp.educationLevel !== filters.educationLevel
    ) {
      return false;
    }

    if (areaFilter && areaFilter !== 'all' && !opp.area.toLowerCase().includes(areaFilter)) {
      return false;
    }

    if (filters.maxExperience !== 'all' && opp.minExperienceYears !== null) {
      const cap = Number(filters.maxExperience);
      if (opp.minExperienceYears > cap) return false;
    }

    if (filters.internationalOnly && opp.internationalEligible !== 'yes') {
      return false;
    }

    if (filters.sponsorshipOnly && opp.sponsorship !== 'yes') {
      return false;
    }

    if (
      langFilter &&
      langFilter !== 'all' &&
      !opp.languages.some((l) => l.toLowerCase().includes(langFilter))
    ) {
      return false;
    }

    if (
      durationFilter &&
      durationFilter !== 'all' &&
      !opp.duration.toLowerCase().includes(durationFilter)
    ) {
      return false;
    }

    if (filters.sector && filters.sector !== 'all') {
      if (inferInternshipSector(opp) !== filters.sector) return false;
    }

    if (filters.term && filters.term !== 'all') {
      if (inferInternshipTerm(opp) !== filters.term) return false;
    }

    const salaryRange = filters.salaryRange ?? 'all';
    const relocationFilter = filters.relocationSubsidy ?? 'all';
    if (salaryRange !== 'all' || relocationFilter !== 'all') {
      const comp = compareOpportunityCompensation(opp, 'Global');
      const band = comp.opportunitySide.salaryMonthlyUsd;
      const relocTier = comp.opportunitySide.relocationTier;
      const relocRange = comp.opportunitySide.relocationRangeUsd;

      if (salaryRange !== 'all') {
        if (!band) return false;
        const [minUsd, maxUsd] = band;
        if (salaryRange === 'up-to-1500' && minUsd > 1500) return false;
        if (salaryRange === '1500-3000' && (maxUsd < 1500 || minUsd > 3000)) return false;
        if (salaryRange === '3000-5000' && (maxUsd < 3000 || minUsd > 5000)) return false;
        if (salaryRange === '5000-plus' && maxUsd < 5000) return false;
      }

      if (relocationFilter !== 'all') {
        if (
          relocationFilter === 'any-physical' &&
          !((relocTier === 'Alto' || relocTier === 'Moderado') && (relocRange?.[1] ?? 0) >= 300)
        ) {
          return false;
        }
        if (relocationFilter === 'high' && relocTier !== 'Alto') {
          return false;
        }
        if (relocationFilter === 'remote-stipend' && relocTier !== 'Remoto / Equipo') {
          return false;
        }
      }
    }

    return true;
  });
}

export function analyzeLocalSkillGaps(
  dna: CareerDna,
  targetOpportunities: Opportunity[],
): {
  missingSkills: Array<{ skill: string; frequency: number }>;
  coveredSkills: string[];
  coveragePercent: number;
} {
  const userSkills = new Set(dna.skills.map((s) => s.trim().toLowerCase()));
  const freqMap = new Map<string, { label: string; count: number }>();
  const coveredSet = new Set<string>();

  for (const opp of targetOpportunities) {
    const combined = [...opp.requiredSkills, ...opp.preferredSkills];
    for (const rawSkill of combined) {
      const key = rawSkill.trim().toLowerCase();
      if (!key) continue;
      if (userSkills.has(key)) {
        coveredSet.add(rawSkill.trim());
      } else {
        const current = freqMap.get(key);
        if (current) {
          current.count += 1;
        } else {
          freqMap.set(key, { label: rawSkill.trim(), count: 1 });
        }
      }
    }
  }

  const missingSkills = Array.from(freqMap.values())
    .sort((a, b) => b.count - a.count)
    .map((entry) => ({ skill: entry.label, frequency: entry.count }));

  const totalUnique = coveredSet.size + missingSkills.length;
  const coveragePercent =
    totalUnique > 0 ? Math.round((coveredSet.size / totalUnique) * 100) : 100;

  return {
    missingSkills,
    coveredSkills: Array.from(coveredSet),
    coveragePercent,
  };
}

export function computeAtsScore(
  summary: string,
  highlights: string[],
  selectedSkills: string[],
  targetKeywords: string[],
): { score: number; notes: string[] } {
  const notes: string[] = [];
  let score = 40;

  if (summary.trim().length >= 80) {
    score += 15;
  } else {
    notes.push('Amplía tu resumen profesional a 2-3 líneas concretas orientadas al puesto.');
  }

  if (highlights.length >= 3) {
    score += 15;
  } else {
    notes.push('Incluye al menos 3 logros o proyectos verificables con acciones concretas.');
  }

  const hasMetrics = highlights.some((h) => /\d+/.test(h));
  if (hasMetrics) {
    score += 10;
  } else {
    notes.push('Cuantifica resultados existentes (ej. usuarios, tiempo ahorrado, notas o tamaño de equipo) sin inventar cifras.');
  }

  if (selectedSkills.length >= 5) {
    score += 10;
  } else {
    notes.push('Selecciona al menos 5 habilidades clave de tu Career DNA relevantes para ATS.');
  }

  const normalizedContent = [summary, ...highlights, ...selectedSkills]
    .join(' ')
    .toLowerCase();
  if (targetKeywords.length > 0) {
    const hits = targetKeywords.filter((k) =>
      normalizedContent.includes(k.trim().toLowerCase()),
    );
    const ratio = hits.length / targetKeywords.length;
    score += Math.round(ratio * 10);
    if (ratio < 0.6) {
      const missing = targetKeywords.filter(
        (k) => !normalizedContent.includes(k.trim().toLowerCase()),
      );
      notes.push(`Palabras clave de la vacante aún ausentes (añádelas solo si ya las dominas): ${missing.slice(0, 5).join(', ')}`);
    }
  } else {
    score += 10;
  }

  if (notes.length === 0) {
    notes.push('Estructura compatible con sistemas ATS: secciones claras, sin tablas complejas ni relleno.');
  }

  return {
    score: Math.min(100, score),
    notes,
  };
}
