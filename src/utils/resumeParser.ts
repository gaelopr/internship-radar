import type {
  AwardItem,
  CareerDna,
  CertificationItem,
  EducationItem,
  ExperienceItem,
  ExtracurricularItem,
  LanguageItem,
  MasterContactInfo,
  ProjectItem,
  PublicationItem,
} from '../types/radar';

export interface ParsedResumeData {
  fullName: string;
  headline: string;
  contact: MasterContactInfo;
  summary: string;
  education: EducationItem[];
  experience: ExperienceItem[];
  projects: ProjectItem[];
  skills: string[];
  certifications: CertificationItem[];
  awards: AwardItem[];
  publications: PublicationItem[];
  extracurriculars: ExtracurricularItem[];
  languages: LanguageItem[];
  rawTextPreview: string;
  warnings: string[];
}

export interface ResumeImportMergeSelection {
  contact: boolean;
  headlineSummary: boolean;
  education: boolean;
  experience: boolean;
  projects: boolean;
  skills: boolean;
  certifications: boolean;
  awards: boolean;
  publications: boolean;
  extracurriculars: boolean;
  languages: boolean;
}

export function detectEmptyOrScannedExtract(
  extractedText: string,
  fileSizeBytes = 0,
): { ok: boolean; reason?: string } {
  const clean = extractedText.replace(/\s+/g, ' ').trim();
  if (!clean || clean.length < 40) {
    return {
      ok: false,
      reason:
        fileSizeBytes > 10_000
          ? 'El documento parece ser un PDF escaneado o basado en imágenes sin capa de texto seleccionable. Exporta un PDF con texto o pega el contenido directamente.'
          : 'No se encontró suficiente texto legible en el archivo (mínimo 40 caracteres). Verifica el archivo o pega el texto de tu CV.',
    };
  }
  const alphaChars = (clean.match(/[a-zA-ZáéíóúñÁÉÍÓÚÑ]/g) || []).length;
  if (alphaChars < 20) {
    return {
      ok: false,
      reason:
        'El contenido extraído no contiene texto estructurable legible. Prueba exportar desde Word/Google Docs o pega el texto plano.',
    };
  }
  return { ok: true };
}

const KNOWN_SKILLS_DICTIONARY = [
  'TypeScript', 'JavaScript', 'React', 'Next.js', 'Node.js', 'Python', 'Java', 'C++', 'C#',
  'Go', 'Rust', 'SQL', 'PostgreSQL', 'MySQL', 'MongoDB', 'GraphQL', 'REST APIs', 'APIs',
  'Git', 'Docker', 'Kubernetes', 'AWS', 'GCP', 'Azure', 'CI/CD', 'Machine Learning',
  'Data Analysis', 'Pandas', 'NumPy', 'PyTorch', 'TensorFlow', 'Linux', 'Figma',
  'Testing', 'Playwright', 'Jest', 'Tailwind CSS', 'HTML', 'CSS', 'Documentation',
  'Agile', 'Scrum', 'Excel', 'Financial Modeling', 'Power BI', 'Tableau',
];

const SECTION_PATTERNS: Array<{ key: string; regex: RegExp }> = [
  { key: 'summary', regex: /^(summary|profile|objective|about me|resumen|perfil profesional|objetivo)\b/i },
  { key: 'experience', regex: /^(experience|work experience|employment|experiencia|experiencia laboral|trayectoria)\b/i },
  { key: 'education', regex: /^(education|academic background|educación|formación académica)\b/i },
  { key: 'projects', regex: /^(projects|key projects|proyectos|proyectos destacados)\b/i },
  { key: 'skills', regex: /^(skills|technical skills|competencies|habilidades|competencias técnicas|stack)\b/i },
  { key: 'certifications', regex: /^(certifications|certificates|licenses|certificaciones|cursos)\b/i },
  { key: 'awards', regex: /^(awards|honors|scholarships|premios|reconocimientos|logros académicos)\b/i },
  { key: 'publications', regex: /^(publications|papers|research output|publicaciones)\b/i },
  { key: 'extracurriculars', regex: /^(extracurricular|leadership|volunteering|activities|liderazgo|voluntariado|actividades)\b/i },
  { key: 'languages', regex: /^(languages|idiomas)\b/i },
];

function classifySectionHeading(line: string): string | null {
  const clean = line.replace(/[:|\-–—]/g, ' ').trim();
  if (!clean || clean.length > 48) return null;
  for (const entry of SECTION_PATTERNS) {
    if (entry.regex.test(clean)) return entry.key;
  }
  return null;
}

export function parseResumePlainText(rawText: string): ParsedResumeData {
  const text = rawText.replace(/\r\n?/g, '\n').trim();
  const lines = text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  const emailMatch = text.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
  const phoneMatch = text.match(/(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{2,4}\)?[\s.-]?)\d{3,4}[\s.-]?\d{3,4}/);
  const linkedinMatch = text.match(/(?:https?:\/\/)?(?:www\.)?linkedin\.com\/in\/[a-zA-Z0-9_-]+/i);
  const githubMatch = text.match(/(?:https?:\/\/)?(?:www\.)?github\.com\/[a-zA-Z0-9_-]+/i);
  const portfolioMatch = text.match(/https?:\/\/(?!(?:www\.)?(?:linkedin|github)\.com)[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}(?:\/[^\s,;]*)?/i);

  let fullName = '';
  for (const line of lines.slice(0, 4)) {
    if (
      !classifySectionHeading(line) &&
      !line.includes('@') &&
      !/linkedin\.com|github\.com|http/i.test(line) &&
      line.split(/\s+/).length >= 2 &&
      line.split(/\s+/).length <= 5 &&
      !/\d{4}/.test(line)
    ) {
      fullName = line.replace(/[|•·].*$/, '').trim().slice(0, 80);
      break;
    }
  }

  let headline = '';
  const nameIdx = fullName ? lines.findIndex((l) => l.includes(fullName)) : 0;
  if (nameIdx >= 0 && lines[nameIdx + 1]) {
    const candidate = lines[nameIdx + 1];
    if (
      !classifySectionHeading(candidate) &&
      !candidate.includes('@') &&
      candidate.length >= 8 &&
      candidate.length <= 130
    ) {
      headline = candidate;
    }
  }

  const buckets: Record<string, string[]> = {
    summary: [],
    experience: [],
    education: [],
    projects: [],
    skills: [],
    certifications: [],
    awards: [],
    publications: [],
    extracurriculars: [],
    languages: [],
  };

  let activeSection: string | null = null;
  for (const line of lines) {
    const heading = classifySectionHeading(line);
    if (heading) {
      activeSection = heading;
      continue;
    }
    if (activeSection && buckets[activeSection]) {
      buckets[activeSection].push(line);
    }
  }

  const cleanBullet = (line: string) => line.replace(/^[-•*·▪◦]+\s*/, '').trim();

  const summary = buckets.summary.map(cleanBullet).join(' ').slice(0, 1200);

  const experience: ExperienceItem[] = [];
  const expBullets = buckets.experience.map(cleanBullet).filter((l) => l.length > 6);
  for (let i = 0; i < expBullets.length && experience.length < 10; i++) {
    const line = expBullets[i];
    const parts = line.split(/\s+[—–|-]\s+|\s+at\s+|\s+en\s+/i);
    if (parts.length >= 2 && line.length < 120 && i + 1 < expBullets.length && expBullets[i + 1].length > 20) {
      experience.push({
        id: `imp_exp_${experience.length + 1}`,
        role: parts[0].trim().slice(0, 100),
        organization: parts[1].replace(/\(.*\)/, '').trim().slice(0, 100),
        durationMonths: 6,
        summary: expBullets[i + 1].slice(0, 350),
      });
      i += 1;
    } else {
      experience.push({
        id: `imp_exp_${experience.length + 1}`,
        role: headline || 'Experiencia profesional / académica',
        organization: 'Importado de CV',
        durationMonths: 6,
        summary: line.slice(0, 350),
      });
    }
  }

  const education: EducationItem[] = buckets.education
    .map(cleanBullet)
    .filter((l) => l.length > 6)
    .slice(0, 5)
    .map((line, idx) => {
      const years = line.match(/(20\d{2}|19\d{2})/g) ?? [];
      const parts = line.split(/\s+[—–|-]\s+|\s+,\s+/);
      return {
        id: `imp_edu_${idx + 1}`,
        degree: (parts[0] || line).slice(0, 120),
        institution: (parts[1] || 'Institución educativa').slice(0, 120),
        level: /master|m\.s\.|maestr/i.test(line)
          ? 'graduate'
          : /phd|doctor/i.test(line)
            ? 'phd'
            : 'undergraduate',
        field: '',
        startYear: years[0] || '2022',
        endYear: years[1] || '2026',
        current: /present|actual|current/i.test(line),
      };
    });

  const projects: ProjectItem[] = buckets.projects
    .map(cleanBullet)
    .filter((l) => l.length > 6)
    .slice(0, 8)
    .map((line, idx) => {
      const colonIdx = line.indexOf(':');
      const name = colonIdx > 2 && colonIdx < 65 ? line.slice(0, colonIdx).trim() : `Proyecto ${idx + 1}`;
      const description = colonIdx > 2 && colonIdx < 65 ? line.slice(colonIdx + 1).trim() : line;
      const techs = KNOWN_SKILLS_DICTIONARY.filter((sk) =>
        new RegExp(`\\b${sk.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(line),
      ).slice(0, 5);
      return {
        id: `imp_proj_${idx + 1}`,
        name: name.slice(0, 100),
        description: description.slice(0, 320),
        technologies: techs,
        url: '',
      };
    });

  const skillSet = new Set<string>();
  for (const line of buckets.skills) {
    for (const token of cleanBullet(line).split(/[,;|·•/]+/)) {
      const t = token.trim();
      if (t.length >= 2 && t.length <= 36 && !classifySectionHeading(t)) {
        skillSet.add(t);
      }
    }
  }
  for (const dictSkill of KNOWN_SKILLS_DICTIONARY) {
    const escaped = dictSkill.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (new RegExp(`\\b${escaped}\\b`, 'i').test(text)) {
      skillSet.add(dictSkill);
    }
  }

  const certifications: CertificationItem[] = buckets.certifications
    .map(cleanBullet)
    .filter((l) => l.length > 4)
    .slice(0, 10)
    .map((line, idx) => {
      const yearMatch = line.match(/(20\d{2}|19\d{2})/);
      const parts = line.split(/\s+[—–|-]\s+/);
      return {
        id: `imp_cert_${idx + 1}`,
        name: (parts[0] || line).slice(0, 120),
        issuer: (parts[1] || 'Certificación verificada').replace(/\(.*\)/, '').trim().slice(0, 100),
        year: yearMatch?.[1] || '',
      };
    });

  const awards: AwardItem[] = buckets.awards
    .map(cleanBullet)
    .filter((l) => l.length > 4)
    .slice(0, 8)
    .map((line, idx) => {
      const yearMatch = line.match(/(20\d{2}|19\d{2})/);
      const parts = line.split(/\s+[—–|-]\s+/);
      return {
        id: `imp_aw_${idx + 1}`,
        title: (parts[0] || line).slice(0, 120),
        issuer: (parts[1] || '').slice(0, 100),
        year: yearMatch?.[1] || '',
      };
    });

  const publications: PublicationItem[] = buckets.publications
    .map(cleanBullet)
    .filter((l) => l.length > 6)
    .slice(0, 8)
    .map((line, idx) => {
      const yearMatch = line.match(/(20\d{2}|19\d{2})/);
      return {
        id: `imp_pub_${idx + 1}`,
        title: line.slice(0, 160),
        venue: '',
        year: yearMatch?.[1] || '',
      };
    });

  const extracurriculars: ExtracurricularItem[] = buckets.extracurriculars
    .map(cleanBullet)
    .filter((l) => l.length > 6)
    .slice(0, 8)
    .map((line, idx) => ({
      id: `imp_ext_${idx + 1}`,
      role: line.split(/[:—–-]/)[0].trim().slice(0, 100),
      organization: 'Actividad extracurricular',
      period: '',
      description: line.slice(0, 260),
    }));

  const languages: LanguageItem[] = [];
  for (const line of buckets.languages.map(cleanBullet)) {
    for (const part of line.split(/[,;|·]+/)) {
      const trimmed = part.trim();
      if (!trimmed) continue;
      const lvlMatch = trimmed.match(/\b(Native|Nativo|C2|C1|B2|B1|A2|A1|Fluent|Advanced|Intermediate)\b/i);
      const rawLang = trimmed.replace(/\(.*\)/, '').replace(/\b(Native|Nativo|C2|C1|B2|B1|A2|A1|Fluent|Advanced|Intermediate)\b/gi, '').trim();
      if (rawLang.length >= 2 && rawLang.length <= 30) {
        const normLvl: LanguageItem['level'] = /native|nativo/i.test(lvlMatch?.[1] || '')
          ? 'Native'
          : /c2|fluent/i.test(lvlMatch?.[1] || '')
            ? 'C2'
            : /c1|advanced/i.test(lvlMatch?.[1] || '')
              ? 'C1'
              : /b2/i.test(lvlMatch?.[1] || '')
                ? 'B2'
                : /b1|intermediate/i.test(lvlMatch?.[1] || '')
                  ? 'B1'
                  : 'B2';
        if (!languages.some((l) => l.language.toLowerCase() === rawLang.toLowerCase())) {
          languages.push({ language: rawLang, level: normLvl });
        }
      }
    }
  }

  const warnings: string[] = [];
  if (!fullName) warnings.push('No se detectó el nombre completo en el encabezado; verifica antes de guardar.');
  if (!experience.length && !projects.length) {
    warnings.push('No se identificaron secciones claras de Experiencia o Proyectos; revisa el texto importado.');
  }

  return {
    fullName,
    headline,
    contact: {
      email: emailMatch?.[0] || '',
      phone: phoneMatch?.[0]?.trim() || '',
      location: '',
      linkedin: linkedinMatch?.[0] || '',
      github: githubMatch?.[0] || '',
      portfolio: portfolioMatch?.[0] || '',
      website: '',
    },
    summary,
    education,
    experience,
    projects,
    skills: Array.from(skillSet).slice(0, 40),
    certifications,
    awards,
    publications,
    extracurriculars,
    languages,
    rawTextPreview: text.slice(0, 1400),
    warnings,
  };
}

export function mergeParsedResumeIntoProfile(
  dna: CareerDna,
  parsed: ParsedResumeData,
  selection: ResumeImportMergeSelection,
  importMeta?: { fileName: string; sourceType: 'pdf' | 'docx' | 'text' },
): CareerDna {
  const next: CareerDna = { ...dna };

  if (selection.contact) {
    next.contact = {
      email: parsed.contact.email || dna.contact?.email || '',
      phone: parsed.contact.phone || dna.contact?.phone || '',
      location: parsed.contact.location || dna.contact?.location || '',
      linkedin: parsed.contact.linkedin || dna.contact?.linkedin || '',
      github: parsed.contact.github || dna.contact?.github || '',
      portfolio: parsed.contact.portfolio || dna.contact?.portfolio || '',
      website: parsed.contact.website || dna.contact?.website || '',
    };
    if (parsed.fullName && !dna.fullName.trim()) {
      next.fullName = parsed.fullName;
    }
  }

  if (selection.headlineSummary && parsed.headline) {
    next.headline = parsed.headline.slice(0, 160);
  }

  if (selection.education && parsed.education.length) {
    const existingKeys = new Set(
      dna.education.map((e) => `${e.degree.toLowerCase()}|${e.institution.toLowerCase()}`),
    );
    const additions = parsed.education.filter(
      (e) => !existingKeys.has(`${e.degree.toLowerCase()}|${e.institution.toLowerCase()}`),
    );
    next.education = [...dna.education, ...additions].slice(0, 10);
  }

  if (selection.experience && parsed.experience.length) {
    const existingSummaries = new Set(dna.experience.map((e) => e.summary.trim().toLowerCase()));
    const additions = parsed.experience.filter(
      (e) => !existingSummaries.has(e.summary.trim().toLowerCase()),
    );
    next.experience = [...dna.experience, ...additions].slice(0, 15);
  }

  if (selection.projects && parsed.projects.length) {
    const existingNames = new Set(dna.projects.map((p) => p.name.trim().toLowerCase()));
    const additions = parsed.projects.filter(
      (p) => !existingNames.has(p.name.trim().toLowerCase()),
    );
    next.projects = [...dna.projects, ...additions].slice(0, 15);
  }

  if (selection.skills && parsed.skills.length) {
    const seen = new Set(dna.skills.map((s) => s.trim().toLowerCase()));
    const merged = [...dna.skills];
    for (const sk of parsed.skills) {
      const clean = sk.trim();
      if (clean && !seen.has(clean.toLowerCase())) {
        seen.add(clean.toLowerCase());
        merged.push(clean);
      }
    }
    next.skills = merged.slice(0, 50);
  }

  if (selection.certifications && parsed.certifications.length) {
    const existing = new Set(dna.certifications.map((c) => c.name.trim().toLowerCase()));
    const additions = parsed.certifications.filter(
      (c) => !existing.has(c.name.trim().toLowerCase()),
    );
    next.certifications = [...dna.certifications, ...additions].slice(0, 20);
  }

  if (selection.awards && parsed.awards.length) {
    const baseAwards = dna.awards ?? [];
    const existing = new Set(baseAwards.map((a) => a.title.trim().toLowerCase()));
    const additions = parsed.awards.filter((a) => !existing.has(a.title.trim().toLowerCase()));
    next.awards = [...baseAwards, ...additions].slice(0, 15);
  }

  if (selection.publications && parsed.publications.length) {
    const basePubs = dna.publications ?? [];
    const existing = new Set(basePubs.map((p) => p.title.trim().toLowerCase()));
    const additions = parsed.publications.filter(
      (p) => !existing.has(p.title.trim().toLowerCase()),
    );
    next.publications = [...basePubs, ...additions].slice(0, 20);
  }

  if (selection.extracurriculars && parsed.extracurriculars.length) {
    const baseExt = dna.extracurriculars ?? [];
    const existing = new Set(baseExt.map((e) => e.description.trim().toLowerCase()));
    const additions = parsed.extracurriculars.filter(
      (e) => !existing.has(e.description.trim().toLowerCase()),
    );
    next.extracurriculars = [...baseExt, ...additions].slice(0, 15);
  }

  if (selection.languages && parsed.languages.length) {
    const existing = new Set(dna.languages.map((l) => l.language.trim().toLowerCase()));
    const additions = parsed.languages.filter(
      (l) => !existing.has(l.language.trim().toLowerCase()),
    );
    next.languages = [...dna.languages, ...additions].slice(0, 15);
  }

  if (importMeta) {
    const prevLogs = dna.importedResumes ?? [];
    next.importedResumes = [
      {
        id: `imp_log_${Date.now()}`,
        fileName: importMeta.fileName,
        importedAt: new Date().toISOString(),
        sourceType: importMeta.sourceType,
        summaryNote: `${parsed.skills.length} skills · ${parsed.experience.length} experiencias · ${parsed.education.length} estudios`,
      },
      ...prevLogs,
    ].slice(0, 15);
  }

  return next;
}
