import type {
  CareerDna,
  MatchFactor,
  MatchScoreReport,
  Opportunity,
} from '../types/radar';
import { evaluateEligibility } from './eligibilityEngine';

function normalize(value: string): string {
  return value.trim().toLowerCase();
}

export function calculateOpportunityMatch(
  dna: CareerDna,
  opportunity: Opportunity,
): MatchScoreReport {
  const userSkills = new Set(dna.skills.map(normalize));
  const titleLower = normalize(opportunity.title);
  const descLower = normalize(opportunity.description || '');
  const combinedText = `${titleLower} ${descLower}`;

  // 1. Skills (max 30) — also scans title/description when ATS omits requiredSkills
  const allOppSkills = [...opportunity.requiredSkills, ...opportunity.preferredSkills];
  let matchedSkills = allOppSkills.filter((s) => userSkills.has(normalize(s)));
  let skillsScore = 10;
  let skillsDetail = 'Sin lista estricta de habilidades en la oferta';

  if (allOppSkills.length > 0) {
    skillsScore = Math.round((matchedSkills.length / allOppSkills.length) * 30);
    skillsDetail = `${matchedSkills.length} de ${allOppSkills.length} habilidades coincidentes`;
  } else if (dna.skills.length > 0) {
    const inferredHits = dna.skills.filter((s) => {
      const token = normalize(s);
      if (token.length < 2) return false;
      const escaped = token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      return new RegExp(`(?:^|[^a-z0-9+#])${escaped}(?:[^a-z0-9+#]|$)`).test(combinedText);
    });
    matchedSkills = inferredHits;
    skillsScore = Math.min(28, 9 + inferredHits.length * 5);
    skillsDetail =
      inferredHits.length > 0
        ? `${inferredHits.length} habilidad(es) detectada(s) en descripción`
        : 'Sin lista estricta de habilidades en la oferta';
  }

  // 2. Education & Experience (max 20) — avoid ranking PhD-only roles above Bachelor roles
  const eligibility = evaluateEligibility(dna, opportunity);
  const eduCrit = eligibility.criteria.find((c) => c.key === 'education');
  const expCrit = eligibility.criteria.find((c) => c.key === 'experience');
  let eduExpScore = 10;
  if (eduCrit?.status === 'Cumple') eduExpScore += 5;
  else if (eduCrit?.status === 'No cumple') eduExpScore -= 6;
  if (expCrit?.status === 'Cumple') eduExpScore += 5;
  else if (expCrit?.status === 'No cumple') eduExpScore -= 5;

  const userLevels = new Set(dna.education.map((e) => e.level));
  const isUserGradOrPhd = userLevels.has('phd') || userLevels.has('graduate');
  const isPhdOnlyRole =
    /\bph\.?d\b/i.test(opportunity.title) && !/\b(bs|bachelor|undergrad|ms|master)/i.test(opportunity.title);
  if (isPhdOnlyRole && !isUserGradOrPhd) {
    eduExpScore -= 8;
  }
  eduExpScore = Math.max(0, Math.min(20, eduExpScore));

  // 3. Interests & Target Area (max 15) — reward exact role alignment over generic substrings
  const oppArea = normalize(opportunity.area);
  const userTargets = [...dna.targetAreas, ...dna.interests].map(normalize).filter(Boolean);
  const directTitleHit = userTargets.some(
    (t) =>
      titleLower.includes(t) ||
      (t.includes('software') && /\b(software|swe|sde|full[- ]?stack|backend|frontend|developer)\b/.test(titleLower)) ||
      (t.includes('data') && /\b(data|ml|machine learning|ai|analytics)\b/.test(titleLower)) ||
      (t.includes('design') && /\b(ux|ui|product design)\b/.test(titleLower)),
  );
  const areaHit =
    directTitleHit ||
    userTargets.some((t) => t.length >= 4 && (oppArea.includes(t) || t.includes(oppArea)));
  const isUnalignedNoiseRole =
    /\b(asset|warehouse|driver|nursing|mechanic|thermal|werkstudent|betrieb|pflege|azubi)\b/.test(titleLower) &&
    !userTargets.some((t) => titleLower.includes(t));
  const interestsScore = directTitleHit ? 15 : isUnalignedNoiseRole ? 3 : areaHit ? 11 : userTargets.length ? 5 : 8;

  // 4. Location & Modality (max 15) — prefer matching modality and residence country / global remote
  const locCrit = eligibility.criteria.find((c) => c.key === 'location');
  const modalityMatch = dna.modalities.includes(opportunity.modality);
  const countryMatch =
    normalize(opportunity.country) === normalize(dna.residenceCountry) ||
    normalize(opportunity.country) === 'global';
  let locationScore = 6;
  if (locCrit?.status === 'Cumple' && modalityMatch) {
    locationScore = countryMatch ? 15 : 13;
  } else if (locCrit?.status === 'Cumple' || modalityMatch) {
    locationScore = countryMatch ? 11 : 9;
  } else if (locCrit?.status === 'No cumple') {
    locationScore = 2;
  }

  // 5. Known Requirements & Languages (max 10) — detect foreign-language postings lightly
  const langCrit = eligibility.criteria.find((c) => c.key === 'languages');
  const workCrit = eligibility.criteria.find((c) => c.key === 'work_auth');
  let reqScore = 5;
  if (langCrit?.status === 'Cumple') reqScore += 3;
  else if (langCrit?.status === 'No cumple') reqScore -= 4;
  if (workCrit?.status === 'Cumple') reqScore += 2;
  else if (workCrit?.status === 'No cumple') reqScore -= 4;

  const spoken = new Set(dna.languages.map((l) => normalize(l.language)));
  const looksGerman = /\b(werkstudent|praktikum|entwickler|bereich|qualifizierung|\(w\/m\/d\)|\(m\/w\/d\)|\(w\/m\/div\))\b/i.test(
    opportunity.title,
  );
  if (looksGerman && !spoken.has('german') && !spoken.has('alemán') && !spoken.has('deutsch')) {
    reqScore -= 4;
  }
  reqScore = Math.max(0, Math.min(10, reqScore));

  // 6. Preferences (compensation & projects alignment, max 10)
  let prefScore = 4;
  if (opportunity.compensationType === 'paid' || opportunity.compensationType === 'stipend') {
    prefScore += 4;
  } else if (opportunity.compensationText && /\d/.test(opportunity.compensationText)) {
    prefScore += 2;
  }
  if (dna.projects.length > 0) {
    prefScore += 2;
  }
  prefScore = Math.min(10, prefScore);

  const factors: MatchFactor[] = [
    {
      key: 'skills',
      label: 'Habilidades',
      score: skillsScore,
      maxScore: 30,
      detail: skillsDetail,
    },
    {
      key: 'edu_exp',
      label: 'Educación y experiencia',
      score: eduExpScore,
      maxScore: 20,
      detail: `${eduCrit?.status ?? 'N/D'} en educación · ${expCrit?.status ?? 'N/D'} en experiencia`,
    },
    {
      key: 'interests',
      label: 'Intereses y área profesional',
      score: interestsScore,
      maxScore: 15,
      detail: areaHit
        ? `Alineada con tu área objetivo (${opportunity.area})`
        : `Área "${opportunity.area}" fuera de tus áreas prioritarias`,
    },
    {
      key: 'location',
      label: 'Ubicación y modalidad',
      score: locationScore,
      maxScore: 15,
      detail: `${opportunity.modality} · ${opportunity.country}`,
    },
    {
      key: 'requirements',
      label: 'Requisitos e idiomas',
      score: reqScore,
      maxScore: 10,
      detail: `Idiomas: ${langCrit?.status ?? 'N/D'} · Permisos: ${workCrit?.status ?? 'N/D'}`,
    },
    {
      key: 'preferences',
      label: 'Preferencias y proyectos',
      score: prefScore,
      maxScore: 10,
      detail: `${opportunity.compensationText || 'Compensación no detallada'} · ${dna.projects.length} proyectos en perfil`,
    },
  ];

  const totalScore = Math.max(
    0,
    Math.min(100, factors.reduce((sum, f) => sum + f.score, 0)),
  );

  return {
    score: totalScore,
    factors,
    disclaimer:
      'Esta puntuación mide únicamente la compatibilidad con los requisitos conocidos de la vacante; no estima ni promete probabilidad de entrevista o contratación.',
  };
}
