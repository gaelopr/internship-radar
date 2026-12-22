import type { CareerDna, Opportunity } from '../types/radar.ts';
import type { AppLanguage } from './i18n.ts';

export interface ApplicationCopyField {
  key: string;
  label: string;
  value: string;
}

export interface ApplicationDraftAnswer {
  key: string;
  label: string;
  value: string;
}

export function computeDefaultFollowUpDate(
  appliedDateIso: string = new Date().toISOString().slice(0, 10),
  daysAhead = 7,
): string {
  const base = new Date(`${appliedDateIso}T12:00:00Z`);
  if (Number.isNaN(base.getTime())) {
    const fallback = new Date();
    fallback.setUTCDate(fallback.getUTCDate() + daysAhead);
    return fallback.toISOString().slice(0, 10);
  }
  base.setUTCDate(base.getUTCDate() + daysAhead);
  return base.toISOString().slice(0, 10);
}

export function detectNewOpportunityIds(
  previousIds: Set<string>,
  nextOpportunities: Opportunity[],
): string[] {
  if (previousIds.size === 0) return [];
  const added: string[] = [];
  for (const opp of nextOpportunities) {
    if (!previousIds.has(opp.id)) {
      added.push(opp.id);
    }
  }
  return added;
}

export function buildApplicationKitFields(
  dna: CareerDna,
  language: AppLanguage,
): ApplicationCopyField[] {
  const isEn = language === 'en';
  const contact = dna.contact ?? {};
  const fields: ApplicationCopyField[] = [];

  const push = (key: string, label: string, value: string | undefined) => {
    const cleaned = value?.trim();
    if (cleaned) {
      fields.push({ key, label, value: cleaned });
    }
  };

  push('fullName', isEn ? 'Full name' : 'Nombre completo', dna.fullName);
  push('headline', isEn ? 'Headline' : 'Titular profesional', dna.headline);
  push('email', 'Email', contact.email);
  push('phone', isEn ? 'Phone' : 'Teléfono', contact.phone);
  push(
    'location',
    isEn ? 'Location' : 'Ubicación',
    contact.location || dna.residenceCountry,
  );
  push('linkedin', 'LinkedIn', contact.linkedin);
  push('github', 'GitHub', contact.github);
  push('portfolio', isEn ? 'Portfolio / Website' : 'Portafolio / Sitio web', contact.portfolio || contact.website);

  if (dna.workAuthorizedCountries.length > 0) {
    push(
      'workAuth',
      isEn ? 'Work authorization' : 'Autorización laboral',
      dna.workAuthorizedCountries.join(', '),
    );
  }

  const primaryEdu = dna.education.find((e) => e.degree.trim() || e.institution.trim());
  if (primaryEdu) {
    const parts = [primaryEdu.degree, primaryEdu.institution].filter(Boolean).join(' — ');
    const years = [primaryEdu.startYear, primaryEdu.endYear].filter(Boolean).join('–');
    push(
      'education',
      isEn ? 'Education' : 'Educación',
      years ? `${parts} (${years})` : parts,
    );
  }

  if (dna.skills.length > 0) {
    push(
      'skills',
      isEn ? 'Key skills' : 'Habilidades clave',
      dna.skills.slice(0, 12).join(', '),
    );
  }

  if (dna.languages.length > 0) {
    push(
      'languages',
      isEn ? 'Languages' : 'Idiomas',
      dna.languages.map((l) => `${l.language} (${l.level})`).join(', '),
    );
  }

  push('availability', isEn ? 'Availability' : 'Disponibilidad', dna.availability);

  return fields;
}

export function buildSuggestedAnswers(
  dna: CareerDna,
  opportunity: Opportunity,
  language: AppLanguage,
): ApplicationDraftAnswer[] {
  const isEn = language === 'en';
  const overlapSkills = opportunity.requiredSkills.filter((req) =>
    dna.skills.some((s) => s.toLowerCase() === req.toLowerCase()),
  );
  const topSkills = (overlapSkills.length > 0 ? overlapSkills : dna.skills).slice(0, 4);
  const skillText = topSkills.length > 0 ? topSkills.join(', ') : '';

  const primaryEdu = dna.education[0];
  const eduPhrase = primaryEdu
    ? [primaryEdu.degree, primaryEdu.institution].filter(Boolean).join(isEn ? ' at ' : ' en ')
    : dna.headline;

  const primaryProject = dna.projects[0];
  const primaryExp = dna.experience[0];

  const highlightText = primaryExp
    ? isEn
      ? `Most recently, as ${primaryExp.role} at ${primaryExp.organization} (${primaryExp.durationMonths} months), I worked on: ${primaryExp.summary}`
      : `Recientemente, como ${primaryExp.role} en ${primaryExp.organization} (${primaryExp.durationMonths} meses), trabajé en: ${primaryExp.summary}`
    : primaryProject
      ? isEn
        ? `In my project "${primaryProject.name}", I applied ${primaryProject.technologies.slice(0, 4).join(', ') || 'my core technical skills'}: ${primaryProject.description}`
        : `En mi proyecto "${primaryProject.name}", apliqué ${primaryProject.technologies.slice(0, 4).join(', ') || 'mis habilidades técnicas'}: ${primaryProject.description}`
      : isEn
        ? `I am building practical experience through ${eduPhrase}${skillText ? ` with focus on ${skillText}` : ''}.`
        : `Estoy desarrollando experiencia práctica a través de ${eduPhrase}${skillText ? ` con enfoque en ${skillText}` : ''}.`;

  const whyRole = isEn
    ? `I am excited to apply for the ${opportunity.title} role at ${opportunity.company} because it aligns directly with my background in ${eduPhrase}${skillText ? ` and my hands-on skills in ${skillText}` : ''}. I want to contribute quickly to your team while continuing to grow in a high-impact environment.`
    : `Me entusiasma postularme al puesto de ${opportunity.title} en ${opportunity.company} porque coincide directamente con mi formación (${eduPhrase})${skillText ? ` y mi experiencia práctica en ${skillText}` : ''}. Busco aportar valor desde el inicio y seguir creciendo en un equipo de alto impacto.`;

  const coverLetter = isEn
    ? [
        `Dear ${opportunity.company} Hiring Team,`,
        '',
        `I am writing to express my interest in the ${opportunity.title} position (${opportunity.modality}, ${opportunity.country}). With a background in ${eduPhrase}${skillText ? ` and experience with ${skillText}` : ''}, I am eager to contribute to your team.`,
        '',
        highlightText,
        '',
        `My availability is ${dna.availability || 'flexible'}, and I would welcome the opportunity to discuss how my skills can support ${opportunity.company}.`,
        '',
        `Best regards,`,
        dna.fullName,
        dna.contact?.email || '',
      ]
        .filter((line, idx, arr) => !(line === '' && arr[idx - 1] === ''))
        .join('\n')
        .trim()
    : [
        `Hola, equipo de selección de ${opportunity.company}:`,
        '',
        `Me dirijo a ustedes para postularme a la vacante ${opportunity.title} (${opportunity.modality}, ${opportunity.country}). Con mi formación en ${eduPhrase}${skillText ? ` y habilidades en ${skillText}` : ''}, me motiva contribuir a los proyectos de su equipo.`,
        '',
        highlightText,
        '',
        `Mi disponibilidad es ${dna.availability || 'inmediata / flexible'} y estaré encantado de conversar sobre cómo puedo aportar a ${opportunity.company}.`,
        '',
        `Saludos cordiales,`,
        dna.fullName,
        dna.contact?.email || '',
      ]
        .filter((line, idx, arr) => !(line === '' && arr[idx - 1] === ''))
        .join('\n')
        .trim();

  return [
    {
      key: 'coverLetter',
      label: isEn ? 'Tailored cover letter' : 'Carta de presentación adaptada',
      value: coverLetter,
    },
    {
      key: 'whyCompany',
      label: isEn
        ? `Why ${opportunity.company}?`
        : `¿Por qué ${opportunity.company}?`,
      value: whyRole,
    },
    {
      key: 'experienceHighlight',
      label: isEn ? 'Relevant project / experience' : 'Proyecto o experiencia relevante',
      value: highlightText,
    },
  ];
}

export function formatRelativeUpdateTime(
  isoTimestamp: string | null | undefined,
  language: AppLanguage,
  nowMs: number = Date.now(),
): string {
  if (!isoTimestamp) {
    return language === 'en' ? 'Waiting for live sync' : 'Sincronizando vacantes';
  }
  const parsed = Date.parse(isoTimestamp);
  if (Number.isNaN(parsed)) {
    return language === 'en' ? 'Live sync active' : 'Sincronización activa';
  }
  const diffSec = Math.max(0, Math.floor((nowMs - parsed) / 1000));
  if (diffSec < 45) {
    return language === 'en' ? 'Updated just now' : 'Actualizado recién';
  }
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) {
    return language === 'en' ? `Updated ${diffMin}m ago` : `Actualizado hace ${diffMin}m`;
  }
  const diffHours = Math.floor(diffMin / 60);
  return language === 'en' ? `Updated ${diffHours}h ago` : `Actualizado hace ${diffHours}h`;
}
