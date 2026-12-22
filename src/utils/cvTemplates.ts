import type {
  CareerDna,
  CvFontPreset,
  CvSectionKey,
  CvTemplateId,
  CvVersion,
  CvWritingStyle,
} from '../types/radar';

export interface CvTemplateMetadata {
  id: CvTemplateId;
  name: string;
  category: 'ats' | 'tech' | 'executive' | 'academic' | 'design' | 'consulting';
  categoryLabel: string;
  description: string;
  columns: 1 | 2;
  atsScoreLabel: string;
  recommendedFor: string;
  defaultFontPreset: CvFontPreset;
  defaultAccentColor: string;
  headerAlignment: 'left' | 'center' | 'split';
  sectionHeaderStyle: 'rule' | 'caps-clean' | 'band' | 'left-accent';
  defaultSectionOrder: CvSectionKey[];
}

export const ALL_SECTION_ORDER: CvSectionKey[] = [
  'summary',
  'experience',
  'education',
  'projects',
  'skills',
  'certifications',
  'awards',
  'publications',
  'extracurriculars',
  'languages',
  'custom',
];

export const CV_TEMPLATES: CvTemplateMetadata[] = [
  {
    id: 'ats-classic',
    name: 'ATS Clásico',
    category: 'ats',
    categoryLabel: 'ATS Estándar',
    description: 'Una columna lineal limpia diseñada para máxima lectura en Workday, Greenhouse y Lever.',
    columns: 1,
    atsScoreLabel: '99% Parser Safe',
    recommendedFor: 'Internships de Software, Data, Negocios y corporativos Fortune 500',
    defaultFontPreset: 'sans-clean',
    defaultAccentColor: '#0f172a',
    headerAlignment: 'left',
    sectionHeaderStyle: 'rule',
    defaultSectionOrder: ['summary', 'experience', 'education', 'projects', 'skills', 'certifications', 'awards', 'languages'],
  },
  {
    id: 'harvard-executive',
    name: 'Harvard Ejecutivo',
    category: 'executive',
    categoryLabel: 'Ejecutivo / Finanzas',
    description: 'Tipografía serif clásica con encabezado centrado y líneas horizontales sobrias.',
    columns: 1,
    atsScoreLabel: '98% Parser Safe',
    recommendedFor: 'Finanzas, Banca de Inversión, Derecho y Programas de Liderazgo',
    defaultFontPreset: 'serif-executive',
    defaultAccentColor: '#1e293b',
    headerAlignment: 'center',
    sectionHeaderStyle: 'rule',
    defaultSectionOrder: ['education', 'experience', 'projects', 'extracurriculars', 'awards', 'skills', 'languages'],
  },
  {
    id: 'silicon-tech',
    name: 'Silicon Tech',
    category: 'tech',
    categoryLabel: 'Ingeniería & Tech',
    description: 'Jerarquía optimizada para stack técnico, proyectos de ingeniería y logros cuantificados.',
    columns: 1,
    atsScoreLabel: '97% Parser Safe',
    recommendedFor: 'SWE, Backend, Frontend, DevOps y Cloud Interns',
    defaultFontPreset: 'sans-clean',
    defaultAccentColor: '#1d4ed8',
    headerAlignment: 'split',
    sectionHeaderStyle: 'caps-clean',
    defaultSectionOrder: ['summary', 'skills', 'experience', 'projects', 'education', 'certifications', 'awards', 'languages'],
  },
  {
    id: 'modern-editorial',
    name: 'Moderno Editorial',
    category: 'design',
    categoryLabel: 'Editorial & Producto',
    description: 'Tipografía contrastada con acento sutil de marca y respiro visual equilibrado.',
    columns: 1,
    atsScoreLabel: '95% Parser Safe',
    recommendedFor: 'Product Management, UX, Estrategia Digital y Marketing',
    defaultFontPreset: 'editorial-mix',
    defaultAccentColor: '#0f766e',
    headerAlignment: 'left',
    sectionHeaderStyle: 'band',
    defaultSectionOrder: ['summary', 'experience', 'projects', 'education', 'skills', 'certifications', 'languages'],
  },
  {
    id: 'academic-research',
    name: 'Académico / Research',
    category: 'academic',
    categoryLabel: 'Investigación / Becas',
    description: 'Prioriza formación académica, publicaciones, proyectos de laboratorio y distinciones.',
    columns: 1,
    atsScoreLabel: '97% Parser Safe',
    recommendedFor: 'CERN, Microsoft Research, Becas Erasmus, Maestrías y Labs',
    defaultFontPreset: 'serif-executive',
    defaultAccentColor: '#1e3a8a',
    headerAlignment: 'center',
    sectionHeaderStyle: 'rule',
    defaultSectionOrder: ['summary', 'education', 'publications', 'projects', 'experience', 'awards', 'certifications', 'skills', 'languages'],
  },
  {
    id: 'swiss-minimalist',
    name: 'Suizo Minimalista',
    category: 'design',
    categoryLabel: 'Diseño / Arquitectura',
    description: 'Retícula tipográfica de alta precisión, espaciado generoso y acentos monocromos.',
    columns: 1,
    atsScoreLabel: '96% Parser Safe',
    recommendedFor: 'Design Engineering, Arquitectura, Producto y Estudios Europeos',
    defaultFontPreset: 'sans-clean',
    defaultAccentColor: '#18181b',
    headerAlignment: 'left',
    sectionHeaderStyle: 'caps-clean',
    defaultSectionOrder: ['summary', 'experience', 'projects', 'education', 'skills', 'awards', 'languages'],
  },
  {
    id: 'european-europass',
    name: 'Europeo Estructurado',
    category: 'ats',
    categoryLabel: 'Internacional / UE',
    description: 'Formato claro con énfasis explícito en idiomas MCER, movilidad y educación homologable.',
    columns: 1,
    atsScoreLabel: '98% Parser Safe',
    recommendedFor: 'Instituciones europeas, becas internacionales y organismos multilaterales',
    defaultFontPreset: 'sans-clean',
    defaultAccentColor: '#0369a1',
    headerAlignment: 'split',
    sectionHeaderStyle: 'band',
    defaultSectionOrder: ['summary', 'education', 'experience', 'languages', 'skills', 'projects', 'certifications', 'extracurriculars'],
  },
  {
    id: 'compact-one-page',
    name: 'Compacto 1 Página',
    category: 'ats',
    categoryLabel: 'Alta Densidad',
    description: 'Maximiza contenido relevante en una sola cuartilla manteniendo legibilidad nítida.',
    columns: 1,
    atsScoreLabel: '97% Parser Safe',
    recommendedFor: 'Estudiantes con múltiples proyectos, hackathons y pasantías previas',
    defaultFontPreset: 'sans-clean',
    defaultAccentColor: '#334155',
    headerAlignment: 'left',
    sectionHeaderStyle: 'rule',
    defaultSectionOrder: ['education', 'experience', 'projects', 'skills', 'extracurriculars', 'awards', 'languages'],
  },
  {
    id: 'startup-product',
    name: 'Startup & Growth',
    category: 'tech',
    categoryLabel: 'Startups / Producto',
    description: 'Destaca envíos a producción, métricas de crecimiento y proyectos de iniciativa propia.',
    columns: 1,
    atsScoreLabel: '96% Parser Safe',
    recommendedFor: 'Startups YC, Venture Fellows, Product Ops y Growth',
    defaultFontPreset: 'sans-clean',
    defaultAccentColor: '#2563eb',
    headerAlignment: 'left',
    sectionHeaderStyle: 'caps-clean',
    defaultSectionOrder: ['summary', 'projects', 'experience', 'skills', 'education', 'extracurriculars', 'languages'],
  },
  {
    id: 'finance-ib',
    name: 'Banca & Mercados',
    category: 'executive',
    categoryLabel: 'Finanzas / Analítica',
    description: 'Estética conservadora estándar de Wall Street centrada en rigor cuantitativo y liderazgo.',
    columns: 1,
    atsScoreLabel: '99% Parser Safe',
    recommendedFor: 'Investment Banking, Equity Research, Corporate Finance y Audit',
    defaultFontPreset: 'serif-executive',
    defaultAccentColor: '#0f172a',
    headerAlignment: 'center',
    sectionHeaderStyle: 'rule',
    defaultSectionOrder: ['education', 'experience', 'extracurriculars', 'awards', 'skills', 'certifications', 'languages'],
  },
  {
    id: 'consulting-mbb',
    name: 'Consultoría Estratégica',
    category: 'consulting',
    categoryLabel: 'Consultoría / Caso',
    description: 'Estructura orientada a impacto de negocio, liderazgo estudiantil y resolución de problemas.',
    columns: 1,
    atsScoreLabel: '98% Parser Safe',
    recommendedFor: 'Strategy Consulting, Business Analyst y Operations',
    defaultFontPreset: 'editorial-mix',
    defaultAccentColor: '#1e293b',
    headerAlignment: 'split',
    sectionHeaderStyle: 'rule',
    defaultSectionOrder: ['summary', 'education', 'experience', 'extracurriculars', 'awards', 'skills', 'languages'],
  },
  {
    id: 'data-science-lab',
    name: 'Data & AI Lab',
    category: 'tech',
    categoryLabel: 'Datos & ML',
    description: 'Enfatiza modelado, pipelines de datos, publicaciones aplicadas y herramientas científicas.',
    columns: 1,
    atsScoreLabel: '97% Parser Safe',
    recommendedFor: 'Data Science, Machine Learning, Quantitative Analytics y AI Labs',
    defaultFontPreset: 'mono-tech',
    defaultAccentColor: '#0284c7',
    headerAlignment: 'left',
    sectionHeaderStyle: 'caps-clean',
    defaultSectionOrder: ['summary', 'skills', 'projects', 'experience', 'publications', 'education', 'certifications', 'languages'],
  },
];

const TEMPLATE_LOOKUP = new Map<string, CvTemplateMetadata>(
  CV_TEMPLATES.map((t) => [t.id, t]),
);

export function resolveTemplateMeta(templateId?: string): CvTemplateMetadata {
  if (templateId && TEMPLATE_LOOKUP.has(templateId)) {
    return TEMPLATE_LOOKUP.get(templateId)!;
  }
  return CV_TEMPLATES[0];
}

export interface WritingStyleOption {
  id: CvWritingStyle;
  label: string;
  description: string;
}

export const WRITING_STYLE_OPTIONS: WritingStyleOption[] = [
  { id: 'quantified-impact', label: 'Impacto cuantificado', description: 'Prioriza métricas reales, alcance y resultados medibles' },
  { id: 'concise-executive', label: 'Conciso ejecutivo', description: 'Frases cortas de alto valor sin relleno verbal' },
  { id: 'technical-engineering', label: 'Técnico / Ingeniería', description: 'Enfatiza arquitectura, herramientas, rendimiento y código' },
  { id: 'academic-research', label: 'Académico / Research', description: 'Riguroso en metodología, análisis y rigor científico' },
  { id: 'leadership-initiative', label: 'Liderazgo e iniciativa', description: 'Destaca coordinación de equipos, mentoría y propiedad' },
  { id: 'product-oriented', label: 'Orientado a producto', description: 'Conecta decisiones técnicas con valor para el usuario' },
  { id: 'analytical-data', label: 'Analítico y datos', description: 'Foco en SQL, pipelines, validación e insights' },
  { id: 'star-condensed', label: 'STAR condensado', description: 'Situación, Acción y Resultado en una línea directa' },
  { id: 'early-career-potential', label: 'Primer empleo / Potencial', description: 'Convierte proyectos y docencia en evidencia laboral clara' },
];

export interface SkillCategoryGroup {
  id: string;
  label: string;
  keywords: RegExp;
}

export const SKILL_CATEGORIES: SkillCategoryGroup[] = [
  { id: 'languages', label: 'Lenguajes de programación', keywords: /\b(typescript|javascript|python|java|c\+\+|c#|go|golang|rust|ruby|php|swift|kotlin|r|scala)\b/i },
  { id: 'frontend', label: 'Frameworks & Frontend', keywords: /\b(react|next\.?js|vue|angular|svelte|tailwind|html|css|redux|vite)\b/i },
  { id: 'backend', label: 'Backend & APIs', keywords: /\b(node\.?js|express|django|flask|fastapi|spring|graphql|rest|apis?|microservices)\b/i },
  { id: 'data', label: 'Datos, ML & IA', keywords: /\b(machine learning|data analysis|pandas|numpy|pytorch|tensorflow|scikit|spark|nlp|llm|ai|statistics|tableau|power bi|excel)\b/i },
  { id: 'cloud', label: 'Cloud, DevOps & Control', keywords: /\b(git|docker|kubernetes|aws|gcp|azure|ci\/cd|linux|terraform|github actions)\b/i },
  { id: 'databases', label: 'Bases de datos', keywords: /\b(sql|postgres|postgresql|mysql|mongodb|redis|firestore|sqlite|bigquery)\b/i },
  { id: 'product', label: 'Producto & Diseño', keywords: /\b(figma|ux|ui|product|wirefram|prototyp|research|accessibility|design systems)\b/i },
  { id: 'quality', label: 'Testing & Calidad', keywords: /\b(testing|jest|playwright|cypress|vitest|unit test|qa|debugging|documentation)\b/i },
  { id: 'business', label: 'Finanzas & Estrategia', keywords: /\b(valuation|financial|accounting|modeling|strategy|consulting|forecasting|crm|salesforce)\b/i },
  { id: 'soft', label: 'Colaboración & Liderazgo', keywords: /\b(leadership|communication|mentoring|agile|scrum|presentation|teamwork|project management)\b/i },
];

export function categorizeSkills(skills: string[]): Array<{ id: string; label: string; items: string[] }> {
  const buckets = new Map<string, string[]>();
  const uncategorized: string[] = [];

  for (const raw of skills) {
    const skill = raw.trim();
    if (!skill) continue;
    const match = SKILL_CATEGORIES.find((cat) => cat.keywords.test(skill));
    if (match) {
      const list = buckets.get(match.id) ?? [];
      if (!list.includes(skill)) list.push(skill);
      buckets.set(match.id, list);
    } else if (!uncategorized.includes(skill)) {
      uncategorized.push(skill);
    }
  }

  const result = SKILL_CATEGORIES.map((cat) => ({
    id: cat.id,
    label: cat.label,
    items: buckets.get(cat.id) ?? [],
  })).filter((g) => g.items.length > 0);

  if (uncategorized.length > 0) {
    result.push({
      id: 'other',
      label: 'Competencias adicionales',
      items: uncategorized,
    });
  }

  return result;
}

export interface CvVersionComparison {
  atsDelta: number;
  wordCountA: number;
  wordCountB: number;
  onlyInASkills: string[];
  onlyInBSkills: string[];
  sharedSkills: string[];
  onlyInABullets: string[];
  onlyInBBullets: string[];
  summaryChanged: boolean;
  templateA: string;
  templateB: string;
}

export function compareCvVersions(
  a: CvVersion,
  b: CvVersion,
  dna?: CareerDna,
): CvVersionComparison {
  const skillsA = new Set(a.selectedSkills.map((s) => s.trim()).filter(Boolean));
  const skillsB = new Set(b.selectedSkills.map((s) => s.trim()).filter(Boolean));

  const sharedSkills = Array.from(skillsA).filter((s) => skillsB.has(s));
  const onlyInASkills = Array.from(skillsA).filter((s) => !skillsB.has(s));
  const onlyInBSkills = Array.from(skillsB).filter((s) => !skillsA.has(s));

  const bulletsA = a.highlights.map((h) => h.trim()).filter(Boolean);
  const bulletsB = b.highlights.map((h) => h.trim()).filter(Boolean);
  const setBulletsA = new Set(bulletsA);
  const setBulletsB = new Set(bulletsB);

  const countWords = (v: CvVersion) =>
    [v.targetRole, v.summary, ...v.highlights, ...v.selectedSkills, dna?.fullName || '']
      .join(' ')
      .trim()
      .split(/\s+/)
      .filter(Boolean).length;

  return {
    atsDelta: Math.round(b.atsScore - a.atsScore),
    wordCountA: countWords(a),
    wordCountB: countWords(b),
    onlyInASkills,
    onlyInBSkills,
    sharedSkills,
    onlyInABullets: bulletsA.filter((h) => !setBulletsB.has(h)),
    onlyInBBullets: bulletsB.filter((h) => !setBulletsA.has(h)),
    summaryChanged: a.summary.trim() !== b.summary.trim(),
    templateA: resolveTemplateMeta(a.template).name,
    templateB: resolveTemplateMeta(b.template).name,
  };
}
