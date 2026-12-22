import type {
  CareerDna,
  EducationLevel,
  EligibilityCriterion,
  EligibilityReport,
  Opportunity,
} from '../types/radar';

const EDUCATION_RANK: Record<EducationLevel, number> = {
  any: 0,
  'high-school': 1,
  undergraduate: 2,
  'recent-grad': 3,
  graduate: 4,
  phd: 5,
};

function normalize(value: string): string {
  return value.trim().toLowerCase();
}

function getUserHighestEducationRank(dna: CareerDna): number {
  if (!dna.education.length) return -1;
  return Math.max(...dna.education.map((edu) => EDUCATION_RANK[edu.level] ?? 0));
}

function getUserExperienceYears(dna: CareerDna): number {
  const totalMonths = dna.experience.reduce((acc, item) => acc + Math.max(0, item.durationMonths || 0), 0);
  return Number((totalMonths / 12).toFixed(1));
}

export function evaluateEligibility(
  dna: CareerDna,
  opportunity: Opportunity,
  referenceYear = new Date().getFullYear(),
): EligibilityReport {
  const criteria: EligibilityCriterion[] = [];

  // 1. Edad mínima
  if (opportunity.minAge === null) {
    criteria.push({
      key: 'age',
      label: 'Edad mínima',
      status: 'Información no disponible',
      reason: 'La convocatoria no especifica una edad mínima explícita.',
    });
  } else if (!dna.birthYear) {
    criteria.push({
      key: 'age',
      label: 'Edad mínima',
      status: 'Necesita verificación',
      reason: `Requiere al menos ${opportunity.minAge} años. Añade tu año de nacimiento en Career DNA para comprobarlo.`,
    });
  } else {
    const approxAge = referenceYear - dna.birthYear;
    if (approxAge >= opportunity.minAge) {
      criteria.push({
        key: 'age',
        label: 'Edad mínima',
        status: 'Cumple',
        reason: `Edad estimada (${approxAge} años) cumple el mínimo de ${opportunity.minAge} años.`,
      });
    } else {
      criteria.push({
        key: 'age',
        label: 'Edad mínima',
        status: 'No cumple',
        reason: `Requiere mínimo ${opportunity.minAge} años y tu edad estimada es ${approxAge}.`,
      });
    }
  }

  // 2. Nivel educativo
  if (opportunity.educationLevel === 'any') {
    criteria.push({
      key: 'education',
      label: 'Nivel educativo',
      status: 'Información no disponible',
      reason: 'La oferta no restringe un nivel educativo concreto o no lo detalla en la fuente.',
    });
  } else {
    const userRank = getUserHighestEducationRank(dna);
    const reqRank = EDUCATION_RANK[opportunity.educationLevel];
    if (userRank < 0) {
      criteria.push({
        key: 'education',
        label: 'Nivel educativo',
        status: 'Necesita verificación',
        reason: `Requiere nivel "${opportunity.educationLevel}". Completa tu educación en Career DNA.`,
      });
    } else if (userRank >= reqRank) {
      criteria.push({
        key: 'education',
        label: 'Nivel educativo',
        status: 'Cumple',
        reason: `Tu formación actual alcanza o supera el nivel requerido (${opportunity.educationLevel}).`,
      });
    } else {
      criteria.push({
        key: 'education',
        label: 'Nivel educativo',
        status: 'No cumple',
        reason: `La oportunidad exige nivel "${opportunity.educationLevel}", superior al registrado actualmente.`,
      });
    }
  }

  // 3. Ubicación y modalidad
  const oppCountry = normalize(opportunity.country);
  const authorizedCountries = new Set(
    [dna.residenceCountry, ...dna.workAuthorizedCountries].filter(Boolean).map(normalize),
  );
  const modalityMatch = dna.modalities.includes(opportunity.modality);

  if (opportunity.modality === 'remote' && (oppCountry === 'global' || oppCountry === 'worldwide' || oppCountry === 'remote')) {
    criteria.push({
      key: 'location',
      label: 'Ubicación y modalidad',
      status: modalityMatch ? 'Cumple' : 'Necesita verificación',
      reason: modalityMatch
        ? 'Oportunidad remota global compatible con tus preferencias de modalidad.'
        : 'Es remota global, aunque no coincide con tu preferencia principal de modalidad.',
    });
  } else if (!oppCountry || oppCountry === 'unspecified') {
    criteria.push({
      key: 'location',
      label: 'Ubicación y modalidad',
      status: 'Información no disponible',
      reason: 'La fuente no detalla restricciones geográficas exactas.',
    });
  } else if (authorizedCountries.has(oppCountry)) {
    criteria.push({
      key: 'location',
      label: 'Ubicación y modalidad',
      status: 'Cumple',
      reason: `Tienes residencia o permiso de trabajo en ${opportunity.country}.`,
    });
  } else if (opportunity.internationalEligible === 'yes') {
    criteria.push({
      key: 'location',
      label: 'Ubicación y modalidad',
      status: 'Necesita verificación',
      reason: `Ubicada en ${opportunity.country}; acepta candidatos internacionales, pero verifica visado o zona horaria.`,
    });
  } else if (opportunity.internationalEligible === 'no') {
    criteria.push({
      key: 'location',
      label: 'Ubicación y modalidad',
      status: 'No cumple',
      reason: `Restringida a ${opportunity.country} y no figura en tus países con autorización laboral.`,
    });
  } else {
    criteria.push({
      key: 'location',
      label: 'Ubicación y modalidad',
      status: 'Necesita verificación',
      reason: `Ubicada en ${opportunity.country}; la fuente no confirma elegibilidad desde ${dna.residenceCountry || 'tu país'}.`,
    });
  }

  // 4. Nacionalidad / Residencia / Sponsorship
  if (opportunity.sponsorship === 'unknown' && opportunity.internationalEligible === 'unknown') {
    criteria.push({
      key: 'work_auth',
      label: 'Permiso de trabajo y sponsorship',
      status: 'Información no disponible',
      reason: 'La publicación oficial no indica si ofrece patrocinio de visa o requisitos de nacionalidad.',
    });
  } else if (authorizedCountries.has(oppCountry) || (opportunity.modality === 'remote' && oppCountry === 'global')) {
    criteria.push({
      key: 'work_auth',
      label: 'Permiso de trabajo y sponsorship',
      status: 'Cumple',
      reason: 'No dependes de patrocinio externo según tu autorización declarada.',
    });
  } else if (opportunity.sponsorship === 'yes') {
    criteria.push({
      key: 'work_auth',
      label: 'Permiso de trabajo y sponsorship',
      status: 'Necesita verificación',
      reason: 'La organización indica disponibilidad de sponsorship; confirma elegibilidad de tu pasaporte en la convocatoria.',
    });
  } else if (opportunity.sponsorship === 'no') {
    criteria.push({
      key: 'work_auth',
      label: 'Permiso de trabajo y sponsorship',
      status: 'No cumple',
      reason: 'La vacante indica que no ofrece sponsorship de visa y el país no consta en tus permisos.',
    });
  } else {
    criteria.push({
      key: 'work_auth',
      label: 'Permiso de trabajo y sponsorship',
      status: 'Información no disponible',
      reason: 'No hay confirmación explícita de patrocinio de visa en la fuente original.',
    });
  }

  // 5. Idiomas
  if (!opportunity.languages.length) {
    criteria.push({
      key: 'languages',
      label: 'Idiomas',
      status: 'Información no disponible',
      reason: 'No se especifican idiomas obligatorios en la descripción.',
    });
  } else if (!dna.languages.length) {
    criteria.push({
      key: 'languages',
      label: 'Idiomas',
      status: 'Necesita verificación',
      reason: `Requiere ${opportunity.languages.join(', ')}. Añade tus idiomas en Career DNA.`,
    });
  } else {
    const userLangs = dna.languages.map((l) => normalize(l.language));
    const missingLangs = opportunity.languages.filter((req) => !userLangs.includes(normalize(req)));
    if (missingLangs.length === 0) {
      criteria.push({
        key: 'languages',
        label: 'Idiomas',
        status: 'Cumple',
        reason: `Dominas los idiomas requeridos (${opportunity.languages.join(', ')}).`,
      });
    } else {
      criteria.push({
        key: 'languages',
        label: 'Idiomas',
        status: 'No cumple',
        reason: `Falta acreditar idioma requerido: ${missingLangs.join(', ')}.`,
      });
    }
  }

  // 6. Experiencia
  const userExpYears = getUserExperienceYears(dna);
  if (opportunity.minExperienceYears === null) {
    criteria.push({
      key: 'experience',
      label: 'Experiencia previa',
      status: 'Información no disponible',
      reason: 'No se especifica un mínimo numérico de años de experiencia.',
    });
  } else if (opportunity.minExperienceYears === 0 || userExpYears >= opportunity.minExperienceYears) {
    criteria.push({
      key: 'experience',
      label: 'Experiencia previa',
      status: 'Cumple',
      reason:
        opportunity.minExperienceYears === 0
          ? 'No exige experiencia profesional previa.'
          : `Tu experiencia acumulada (${userExpYears} años) cubre el mínimo de ${opportunity.minExperienceYears} años.`,
    });
  } else {
    criteria.push({
      key: 'experience',
      label: 'Experiencia previa',
      status: 'Necesita verificación',
      reason: `Pide ${opportunity.minExperienceYears} años y tienes ${userExpYears} años registrados (proyectos académicos pueden contar).`,
    });
  }

  // 7. Habilidades técnicas / clave
  if (!opportunity.requiredSkills.length) {
    criteria.push({
      key: 'skills',
      label: 'Habilidades requeridas',
      status: 'Información no disponible',
      reason: 'La fuente no enumera habilidades técnicas obligatorias estructuradas.',
    });
  } else {
    const userSkills = new Set(dna.skills.map(normalize));
    const matched = opportunity.requiredSkills.filter((s) => userSkills.has(normalize(s)));
    const ratio = matched.length / opportunity.requiredSkills.length;
    if (ratio >= 0.75) {
      criteria.push({
        key: 'skills',
        label: 'Habilidades requeridas',
        status: 'Cumple',
        reason: `Cubres ${matched.length} de ${opportunity.requiredSkills.length} habilidades clave (${matched.join(', ')}).`,
      });
    } else if (ratio >= 0.35) {
      const missing = opportunity.requiredSkills.filter((s) => !userSkills.has(normalize(s)));
      criteria.push({
        key: 'skills',
        label: 'Habilidades requeridas',
        status: 'Necesita verificación',
        reason: `Cubres ${matched.length}/${opportunity.requiredSkills.length}. Te falta reforzar: ${missing.join(', ')}.`,
      });
    } else {
      const missing = opportunity.requiredSkills.filter((s) => !userSkills.has(normalize(s)));
      criteria.push({
        key: 'skills',
        label: 'Habilidades requeridas',
        status: 'No cumple',
        reason: `Faltan competencias principales: ${missing.join(', ')}.`,
      });
    }
  }

  // 8. Disponibilidad
  if (!opportunity.duration || normalize(opportunity.duration) === 'unspecified') {
    criteria.push({
      key: 'availability',
      label: 'Disponibilidad y duración',
      status: 'Información no disponible',
      reason: 'Duración o fecha exacta de incorporación no indicada en la fuente.',
    });
  } else if (!dna.availability.trim()) {
    criteria.push({
      key: 'availability',
      label: 'Disponibilidad y duración',
      status: 'Necesita verificación',
      reason: `Duración: ${opportunity.duration}. Indica tu disponibilidad en Career DNA.`,
    });
  } else {
    criteria.push({
      key: 'availability',
      label: 'Disponibilidad y duración',
      status: 'Necesita verificación',
      reason: `Duración estimada "${opportunity.duration}" vs. tu disponibilidad "${dna.availability}". Confirma fechas de cohorte.`,
    });
  }

  // 9. Requisitos específicos
  if (opportunity.specificRequirements.length > 0) {
    criteria.push({
      key: 'specific',
      label: 'Requisitos específicos de la convocatoria',
      status: 'Necesita verificación',
      reason: opportunity.specificRequirements.join(' · '),
    });
  } else {
    criteria.push({
      key: 'specific',
      label: 'Requisitos específicos de la convocatoria',
      status: 'Información no disponible',
      reason: 'Sin cláusulas adicionales detectadas; revisa siempre las bases en el enlace original.',
    });
  }

  const counts = {
    cumple: criteria.filter((c) => c.status === 'Cumple').length,
    noCumple: criteria.filter((c) => c.status === 'No cumple').length,
    verifica: criteria.filter((c) => c.status === 'Necesita verificación').length,
    noDisponible: criteria.filter((c) => c.status === 'Información no disponible').length,
  };

  let overall: EligibilityReport['overall'] = 'needs-verification';
  let summaryLabel = 'Requiere verificación en algunos requisitos';

  if (counts.noCumple > 0) {
    overall = 'ineligible';
    summaryLabel = `No cumple ${counts.noCumple} requisito(s) clave`;
  } else if (counts.cumple >= 4 && counts.verifica <= 2) {
    overall = 'eligible';
    summaryLabel = 'Compatible según los requisitos conocidos';
  }

  return {
    overall,
    summaryLabel,
    criteria,
    counts,
  };
}
