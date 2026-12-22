import type {
  CareerDna,
  CvVersion,
  EducationLevel,
  LanguageItem,
  Modality,
} from '../types/radar.ts';
import {
  mergeParsedResumeIntoProfile,
  type ParsedResumeData,
} from './resumeParser.ts';

export const ONBOARDING_DONE_KEY = 'ir_onboarding_done_v1';
export const LOCAL_PROFILE_STORAGE_KEY = 'ir_local_profile_v1';

export type OnboardingStep = 1 | 2 | 3 | 4;

export interface OnboardingSurveyData {
  fullName: string;
  headline: string;
  email: string;
  birthYear: string;
  residenceCountry: string;
  workAuthorizedCountries: string[];
  educationLevel: EducationLevel;
  institution: string;
  degree: string;
  graduationYear: string;
  targetAreas: string[];
  modalities: Modality[];
  availability: string;
  interests: string[];
  weeklyGoalTarget: number;
  skills: string[];
  languages: LanguageItem[];
  cvFileName: string;
  cvSourceType: 'pdf' | 'docx' | 'text' | null;
  parsedResume: ParsedResumeData | null;
}

export const ONBOARDING_COUNTRIES = [
  'Mexico',
  'United States',
  'Canada',
  'Spain',
  'Colombia',
  'Argentina',
  'Chile',
  'Peru',
  'Brazil',
  'United Kingdom',
  'Germany',
  'France',
  'Netherlands',
  'Switzerland',
  'India',
  'Singapore',
  'Australia',
  'Global',
];

export const ONBOARDING_AREAS = [
  'Software Engineering',
  'Data & AI',
  'Product Management',
  'Quant & Finance',
  'Consulting',
  'Design & UX',
  'Research',
  'Hardware & Robotics',
  'Cybersecurity',
  'Marketing & Growth',
  'Open Source',
  'Operations',
];

export const ONBOARDING_INTERESTS = [
  'AI / Machine Learning',
  'Big Tech',
  'Startups',
  'FinTech',
  'Open Source',
  'Climate Tech',
  'Biotech & Health',
  'Aerospace & Robotics',
  'Social Impact',
  'Academic Research',
];

export const ONBOARDING_SUGGESTED_SKILLS = [
  'Python',
  'TypeScript',
  'JavaScript',
  'React',
  'Node.js',
  'SQL',
  'PostgreSQL',
  'Java',
  'C++',
  'Go',
  'Git',
  'Docker',
  'AWS',
  'Machine Learning',
  'PyTorch',
  'Data Analysis',
  'Excel',
  'Financial Modeling',
  'Figma',
  'Product Strategy',
  'Linux',
  'REST APIs',
  'Power BI',
  'Tableau',
  'Public Speaking',
  'Research',
];

export const ONBOARDING_AVAILABILITY_OPTIONS = [
  { value: 'Summer 2027 (Full-time)', labelEs: 'Verano 2027 (Tiempo completo)', labelEn: 'Summer 2027 (Full-time)' },
  { value: 'Fall 2027 (Full-time / Co-op)', labelEs: 'Otoño 2027 (Full-time / Co-op)', labelEn: 'Fall 2027 (Full-time / Co-op)' },
  { value: 'Winter 2027 (Full-time / Co-op)', labelEs: 'Invierno 2027 (Full-time / Co-op)', labelEn: 'Winter 2027 (Full-time / Co-op)' },
  { value: 'Off-cycle / Part-time remote', labelEs: 'Off-cycle / Remoto medio tiempo', labelEn: 'Off-cycle / Part-time remote' },
  { value: 'Immediate / Flexible', labelEs: 'Inmediata / Flexible', labelEn: 'Immediate / Flexible' },
];

export const ONBOARDING_LANGUAGE_OPTIONS = [
  'Spanish',
  'English',
  'French',
  'German',
  'Portuguese',
  'Italian',
  'Mandarin',
  'Japanese',
];

export const LANGUAGE_LEVEL_OPTIONS: LanguageItem['level'][] = [
  'Native',
  'C2',
  'C1',
  'B2',
  'B1',
  'A2',
  'A1',
];

export function createInitialSurveyData(params: {
  userDisplayName?: string | null;
  userEmail?: string | null;
  existingDna?: CareerDna | null;
  weeklyGoalTarget?: number;
  language?: 'es' | 'en';
}): OnboardingSurveyData {
  const dna = params.existingDna;
  const firstEdu = dna?.education?.[0];
  const isLocalDemoName =
    !params.userDisplayName && dna?.fullName === 'Sofía Ramírez' && dna?.uid === 'demo-user';

  return {
    fullName: (params.userDisplayName || (isLocalDemoName ? '' : dna?.fullName) || '').trim(),
    headline: isLocalDemoName ? '' : dna?.headline || '',
    email: params.userEmail || (isLocalDemoName ? '' : dna?.contact?.email || ''),
    birthYear: isLocalDemoName ? '' : dna?.birthYear ? String(dna.birthYear) : '',
    residenceCountry: dna?.residenceCountry || 'Mexico',
    workAuthorizedCountries:
      dna?.workAuthorizedCountries && dna.workAuthorizedCountries.length > 0
        ? [...dna.workAuthorizedCountries]
        : [dna?.residenceCountry || 'Mexico'],
    educationLevel: firstEdu?.level || 'undergraduate',
    institution: isLocalDemoName ? '' : firstEdu?.institution || '',
    degree: isLocalDemoName ? '' : firstEdu?.degree || '',
    graduationYear: firstEdu?.endYear || '2027',
    targetAreas:
      dna?.targetAreas && dna.targetAreas.length > 0
        ? [...dna.targetAreas]
        : ['Software Engineering', 'Data & AI'],
    modalities:
      dna?.modalities && dna.modalities.length > 0 ? [...dna.modalities] : ['remote', 'hybrid'],
    availability: dna?.availability || 'Summer 2027 (Full-time)',
    interests:
      dna?.interests && dna.interests.length > 0
        ? [...dna.interests]
        : ['AI / Machine Learning', 'Big Tech'],
    weeklyGoalTarget: params.weeklyGoalTarget || 5,
    skills: isLocalDemoName ? ['Python', 'SQL', 'Git'] : [...(dna?.skills ?? [])],
    languages:
      dna?.languages && dna.languages.length > 0
        ? dna.languages.map((l) => ({ ...l }))
        : params.language === 'en'
          ? [
              { language: 'English', level: 'Native' },
              { language: 'Spanish', level: 'B2' },
            ]
          : [
              { language: 'Spanish', level: 'Native' },
              { language: 'English', level: 'B2' },
            ],
    cvFileName: '',
    cvSourceType: null,
    parsedResume: null,
  };
}

export function validateOnboardingStep(
  step: OnboardingStep,
  survey: OnboardingSurveyData,
  language: 'es' | 'en',
): string | null {
  const isEn = language === 'en';
  if (step === 1) {
    if (survey.fullName.trim().length < 2) {
      return isEn
        ? 'Please enter your full name to personalize your profile.'
        : 'Por favor escribe tu nombre completo para personalizar tu perfil.';
    }
    if (!survey.residenceCountry.trim()) {
      return isEn
        ? 'Please select your country of residence.'
        : 'Por favor selecciona tu país de residencia.';
    }
    if (survey.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(survey.email.trim())) {
      return isEn
        ? 'Please enter a valid email address or leave it empty.'
        : 'Escribe un correo electrónico válido o déjalo vacío.';
    }
    if (survey.birthYear.trim()) {
      const year = Number(survey.birthYear);
      if (!Number.isInteger(year) || year < 1950 || year > 2015) {
        return isEn
          ? 'Enter a valid birth year between 1950 and 2015.'
          : 'Ingresa un año de nacimiento válido entre 1950 y 2015.';
      }
    }
  }

  if (step === 3) {
    if (survey.targetAreas.length === 0) {
      return isEn
        ? 'Select at least one internship area you are interested in.'
        : 'Selecciona al menos un área de interés para tu internship.';
    }
    if (survey.modalities.length === 0) {
      return isEn
        ? 'Choose at least one work modality.'
        : 'Elige al menos una modalidad de trabajo.';
    }
  }

  return null;
}

function clamp(val: string, max: number): string {
  return val.trim().slice(0, max);
}

function dedupeStrings(items: string[], maxItems: number, maxLen: number): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of items) {
    const clean = clamp(raw, maxLen);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
    if (out.length >= maxItems) break;
  }
  return out;
}

/**
 * Pure function that transforms the onboarding survey (plus optional parsed CV)
 * into a Firestore-safe CareerDna record respecting every blueprint limit.
 */
export function applyOnboardingSurveyToDna(
  baseDna: CareerDna,
  survey: OnboardingSurveyData,
  uidOverride?: string,
): CareerDna {
  let working: CareerDna = { ...baseDna, uid: uidOverride || baseDna.uid };

  if (survey.parsedResume) {
    working = mergeParsedResumeIntoProfile(
      working,
      survey.parsedResume,
      {
        contact: true,
        headlineSummary: true,
        education: true,
        experience: true,
        projects: true,
        skills: true,
        certifications: true,
        awards: true,
        publications: true,
        extracurriculars: true,
        languages: true,
      },
      survey.cvFileName && survey.cvSourceType
        ? { fileName: clamp(survey.cvFileName, 120), sourceType: survey.cvSourceType }
        : undefined,
    );
  }

  const fullName = clamp(survey.fullName || working.fullName || 'Student', 120);
  const autoHeadline =
    survey.degree.trim() || survey.targetAreas[0]
      ? [survey.degree.trim(), survey.targetAreas.slice(0, 2).join(' & ')]
          .filter(Boolean)
          .join(' · ')
      : working.headline;
  const headline = clamp(survey.headline.trim() || autoHeadline || '', 160);

  const residenceCountry = clamp(survey.residenceCountry || working.residenceCountry || 'Mexico', 80);
  const authCountries = dedupeStrings(
    survey.workAuthorizedCountries.length > 0
      ? survey.workAuthorizedCountries
      : [residenceCountry],
    25,
    80,
  );

  // Build or update primary education entry when user provided school/degree
  const hasEduInput = Boolean(survey.institution.trim() || survey.degree.trim());
  let nextEducation = [...working.education];
  if (hasEduInput) {
    const primaryEdu = {
      id: nextEducation[0]?.id || `edu_${Date.now()}`,
      institution: clamp(survey.institution || nextEducation[0]?.institution || 'University', 120),
      degree: clamp(survey.degree || nextEducation[0]?.degree || 'Undergraduate Degree', 120),
      level: survey.educationLevel,
      field: clamp(survey.targetAreas[0] || nextEducation[0]?.field || 'General', 80),
      startYear: nextEducation[0]?.startYear || '2023',
      endYear: clamp(survey.graduationYear || nextEducation[0]?.endYear || '2027', 10),
      current: survey.educationLevel !== 'recent-grad',
    };
    if (nextEducation.length > 0) {
      nextEducation = [primaryEdu, ...nextEducation.slice(1)];
    } else {
      nextEducation = [primaryEdu];
    }
  } else if (nextEducation.length > 0) {
    nextEducation = [
      { ...nextEducation[0], level: survey.educationLevel },
      ...nextEducation.slice(1),
    ];
  }

  const parsedBirthYear = survey.birthYear.trim() ? Number(survey.birthYear.trim()) : undefined;
  const validBirthYear =
    typeof parsedBirthYear === 'number' &&
    Number.isInteger(parsedBirthYear) &&
    parsedBirthYear >= 1950 &&
    parsedBirthYear <= 2015
      ? parsedBirthYear
      : working.birthYear;

  const mergedSkills = dedupeStrings(
    [...survey.skills, ...(survey.parsedResume?.skills ?? [])],
    50,
    80,
  );

  const mergedLanguages: LanguageItem[] = [];
  const seenLangs = new Set<string>();
  for (const lang of [...survey.languages, ...(survey.parsedResume?.languages ?? [])]) {
    const cleanName = clamp(lang.language, 40);
    if (!cleanName) continue;
    const key = cleanName.toLowerCase();
    if (seenLangs.has(key)) continue;
    seenLangs.add(key);
    mergedLanguages.push({ language: cleanName, level: lang.level });
    if (mergedLanguages.length >= 15) break;
  }

  const modalities: Modality[] =
    survey.modalities.length > 0 ? survey.modalities.slice(0, 5) : ['remote'];

  return {
    ...working,
    uid: uidOverride || working.uid,
    fullName,
    headline,
    ...(validBirthYear !== undefined ? { birthYear: validBirthYear } : {}),
    residenceCountry,
    workAuthorizedCountries: authCountries,
    contact: {
      email: clamp(survey.email || working.contact?.email || '', 160),
      phone: clamp(working.contact?.phone || '', 60),
      location: clamp(working.contact?.location || residenceCountry, 120),
      linkedin: clamp(working.contact?.linkedin || '', 200),
      github: clamp(working.contact?.github || '', 200),
      portfolio: clamp(working.contact?.portfolio || '', 200),
      website: clamp(working.contact?.website || '', 200),
    },
    education: nextEducation.slice(0, 10),
    experience: working.experience.slice(0, 15),
    projects: working.projects.slice(0, 15),
    certifications: working.certifications.slice(0, 20),
    awards: (working.awards ?? []).slice(0, 15),
    publications: (working.publications ?? []).slice(0, 20),
    extracurriculars: (working.extracurriculars ?? []).slice(0, 15),
    skills: mergedSkills,
    languages: mergedLanguages,
    interests: dedupeStrings(survey.interests, 20, 80),
    modalities,
    availability: clamp(survey.availability || working.availability, 120),
    targetAreas: dedupeStrings(survey.targetAreas, 15, 80),
    importedResumes: (working.importedResumes ?? []).slice(0, 15),
  };
}

/**
 * Builds an initial CV version when the user uploads a CV during onboarding
 * so it appears immediately inside CV & ATS and Guided Apply.
 */
export function buildOnboardingCvVersion(
  dna: CareerDna,
  survey: OnboardingSurveyData,
  uid: string,
): CvVersion | null {
  if (!survey.parsedResume && !survey.cvFileName) return null;
  const parsed = survey.parsedResume;
  const targetRole = clamp(survey.targetAreas[0] ? `${survey.targetAreas[0]} Intern` : 'Software Engineering Intern', 140);
  const name = clamp(
    survey.cvFileName
      ? `Imported: ${survey.cvFileName.replace(/\.(pdf|docx|txt)$/i, '')}`
      : 'CV Inicial (Onboarding)',
    120,
  );
  const summary = clamp(
    parsed?.summary ||
      dna.headline ||
      `${dna.fullName} — ${targetRole}`,
    1500,
  );
  const highlights = (
    parsed?.experience?.map((e) => `${e.role} at ${e.organization}: ${e.summary}`) ||
    parsed?.projects?.map((p) => `${p.name}: ${p.description}`) ||
    []
  )
    .map((h) => clamp(h, 400))
    .filter(Boolean)
    .slice(0, 12);

  return {
    id: `cv_onboard_${Date.now()}`,
    uid,
    name,
    targetRole,
    template: 'ats-classic',
    summary,
    highlights,
    selectedSkills: dna.skills.slice(0, 20),
    atsScore: Math.min(92, 60 + Math.min(20, dna.skills.length * 2) + (highlights.length > 0 ? 10 : 0)),
    atsNotes: [],
  };
}

export function readLocalOnboardingDone(): boolean {
  if (typeof window === 'undefined') return false;
  if (new URLSearchParams(window.location.search).get('autostart') === '1') {
    return true;
  }
  return window.localStorage.getItem(ONBOARDING_DONE_KEY) === '1';
}

export function writeLocalOnboardingDone(done: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    if (done) {
      window.localStorage.setItem(ONBOARDING_DONE_KEY, '1');
    } else {
      window.localStorage.removeItem(ONBOARDING_DONE_KEY);
    }
  } catch {
    // ignore storage quota errors
  }
}

export function readLocalSavedProfile(): { dna?: CareerDna; weeklyGoalTarget?: number } | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(LOCAL_PROFILE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === 'object'
      ? (parsed as { dna?: CareerDna; weeklyGoalTarget?: number })
      : null;
  } catch {
    return null;
  }
}

export function writeLocalSavedProfile(dna: CareerDna, weeklyGoalTarget: number): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      LOCAL_PROFILE_STORAGE_KEY,
      JSON.stringify({ dna, weeklyGoalTarget }),
    );
  } catch {
    // ignore storage quota errors
  }
}
