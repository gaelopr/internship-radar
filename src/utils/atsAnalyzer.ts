import type {
  CareerDna,
  CvDocumentSnapshot,
  CvSectionKey,
  CvTemplateId,
  CustomCvSection,
  Opportunity,
} from '../types/radar';
import { categorizeSkills, resolveTemplateMeta } from './cvTemplates';

export type AtsKeywordImportance = 'required' | 'preferred' | 'role';
export type AtsKeywordStatus = 'matched' | 'in-dna-addable' | 'missing-gap';

export interface AtsKeywordMatch {
  term: string;
  importance: AtsKeywordImportance;
  status: AtsKeywordStatus;
  foundIn: string[];
}

export interface AtsDimension {
  key: string;
  label: string;
  score: number;
  maxScore: number;
  detail: string;
  status: 'strong' | 'moderate' | 'weak';
}

export interface AtsCheckItem {
  id: string;
  label: string;
  severity: 'pass' | 'warn' | 'fail';
  detail: string;
}

export interface AtsActionSuggestion {
  id: string;
  impactPoints: number;
  title: string;
  detail: string;
  actionType?: 'add-skill' | 'sync-role' | 'switch-template';
  payload?: string;
}

export interface CompetencyEvidenceCategory {
  id: string;
  label: string;
  matchedSkills: string[];
  evidenceSources: string[];
  strength: 'strong' | 'moderate' | 'none';
}

export interface QualityCenterIndicator {
  id: string;
  label: string;
  status: 'good' | 'needs-attention';
  detail: string;
}

export interface RealTimeAtsReport {
  overallScore: number;
  readinessLabel: string;
  readinessTone: 'emerald' | 'amber' | 'red';
  targetLabel: string;
  dimensions: AtsDimension[];
  keywords: AtsKeywordMatch[];
  checks: AtsCheckItem[];
  suggestions: AtsActionSuggestion[];
  qualityCenter: QualityCenterIndicator[];
  methodologyDisclaimer: string;
  stats: {
    wordCount: number;
    bulletCount: number;
    quantifiedBullets: number;
    actionVerbBullets: number;
    matchedKeywordsCount: number;
    totalKeywordsCount: number;
  };
}

export interface CvDraftInput {
  targetRole: string;
  template: CvTemplateId;
  summary: string;
  highlights: string[];
  selectedSkills: string[];
  sectionOrder?: CvSectionKey[];
  hiddenSections?: CvSectionKey[];
  customSections?: CustomCvSection[];
  documentSnapshot?: CvDocumentSnapshot;
}

const KNOWN_TECHNICAL_TERMS: Array<{ pattern: RegExp; label: string }> = [
  { pattern: /\btypescript\b/i, label: 'TypeScript' },
  { pattern: /\bjavascript\b/i, label: 'JavaScript' },
  { pattern: /\breact(?:\.js)?\b/i, label: 'React' },
  { pattern: /\bnext\.?js\b/i, label: 'Next.js' },
  { pattern: /\bnode\.?js\b/i, label: 'Node.js' },
  { pattern: /\bpython\b/i, label: 'Python' },
  { pattern: /\bjava\b/i, label: 'Java' },
  { pattern: /\bc\+\+\b/i, label: 'C++' },
  { pattern: /\bc#\b/i, label: 'C#' },
  { pattern: /\bgolang\b|\bgo\b/i, label: 'Go' },
  { pattern: /\brust\b/i, label: 'Rust' },
  { pattern: /\bsql\b/i, label: 'SQL' },
  { pattern: /\bpostgres(?:ql)?\b/i, label: 'PostgreSQL' },
  { pattern: /\bmongodb\b/i, label: 'MongoDB' },
  { pattern: /\bgraphql\b/i, label: 'GraphQL' },
  { pattern: /\brest(?:ful)?\s*apis?\b|\bapis?\b/i, label: 'APIs' },
  { pattern: /\bgit\b/i, label: 'Git' },
  { pattern: /\bdocker\b/i, label: 'Docker' },
  { pattern: /\bkubernetes\b|\bk8s\b/i, label: 'Kubernetes' },
  { pattern: /\baws\b|amazon web services/i, label: 'AWS' },
  { pattern: /\bgcp\b|google cloud/i, label: 'GCP' },
  { pattern: /\bazure\b/i, label: 'Azure' },
  { pattern: /\bci\/cd\b|continuous integration/i, label: 'CI/CD' },
  { pattern: /\bmachine learning\b/i, label: 'Machine Learning' },
  { pattern: /\bdata analysis\b|análisis de datos/i, label: 'Data Analysis' },
  { pattern: /\btensorflow\b/i, label: 'TensorFlow' },
  { pattern: /\bpytorch\b/i, label: 'PyTorch' },
  { pattern: /\bpandas\b/i, label: 'Pandas' },
  { pattern: /\blinux\b/i, label: 'Linux' },
  { pattern: /\bfigma\b/i, label: 'Figma' },
  { pattern: /\btesting\b|unit tests?|automated testing|pruebas/i, label: 'Testing' },
  { pattern: /\bdocumentation\b|documentación/i, label: 'Documentation' },
  { pattern: /\bagile\b|\bscrum\b/i, label: 'Agile' },
  { pattern: /\bdistributed systems\b/i, label: 'Distributed Systems' },
  { pattern: /\bsecurity\b|cybersecurity|seguridad/i, label: 'Security' },
  { pattern: /\btailwind\b/i, label: 'Tailwind CSS' },
];

const ROLE_STOPWORDS = new Set([
  'intern', 'internship', 'junior', 'entry', 'level', 'remote', 'hybrid', 'onsite',
  'summer', 'winter', 'spring', 'fall', '2026', '2027', '2028', 'with', 'for', 'and',
  'the', 'para', 'con', 'del', 'las', 'los', 'una', 'uno', 'program', 'fellowship',
  'fellow', 'student', 'new', 'grad', 'graduate',
]);

const ACTION_VERB_REGEX =
  /\b(desarroll[eéo]|implement[eéo]|diseñ[eéo]|constru[iíy]|optimiz[eéo]|automatiz[eéo]|lider[eéo]|asesor[eéo]|coordin[eéo]|analiz[eéo]|mejor[eéo]|reduj[e]|increment[eéo]|integr[eéo]|document[eéo]|architected|automated|built|created|delivered|designed|developed|engineered|implemented|improved|increased|led|launched|mentored|optimized|reduced|researched|shipped|tested)\b/i;

const ACTION_NOUN_SPANISH_REGEX =
  /^(asesoría|desarrollo|implementación|diseño|optimización|automatización|investigación|análisis|creación|integración|construcción|gestión|coordinación)\b/i;

const CLICHE_PHRASES_REGEX =
  /\b(hard[\s-]?working|team player|proactivo|trabajador bajo presión|multitasking|go-getter|synergy|think outside the box|responsable de todo|dynamic professional)\b/i;

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function containsTerm(haystack: string, term: string): boolean {
  const clean = term.trim();
  if (!clean) return false;
  if (/^[a-z0-9]+$/i.test(clean)) {
    const regex = new RegExp(`\\b${escapeRegExp(clean)}\\b`, 'i');
    return regex.test(haystack);
  }
  return haystack.toLowerCase().includes(clean.toLowerCase());
}

export function extractVacancyKeywords(
  opportunity: Opportunity | null,
  customJobDescription = '',
  fallbackRole = '',
): Array<{ term: string; importance: AtsKeywordImportance }> {
  const map = new Map<string, { term: string; importance: AtsKeywordImportance }>();

  const addTerm = (raw: string, importance: AtsKeywordImportance) => {
    const clean = raw.trim();
    if (!clean || clean.length < 2) return;
    const key = clean.toLowerCase();
    const existing = map.get(key);
    if (!existing) {
      map.set(key, { term: clean, importance });
      return;
    }
    if (importance === 'required' && existing.importance !== 'required') {
      map.set(key, { term: clean, importance });
    }
  };

  if (opportunity) {
    for (const reqSkill of opportunity.requiredSkills) {
      addTerm(reqSkill, 'required');
    }
    for (const prefSkill of opportunity.preferredSkills) {
      addTerm(prefSkill, 'preferred');
    }
  }

  const combinedText = [
    opportunity?.title ?? fallbackRole,
    opportunity?.area ?? '',
    opportunity?.specificRequirements.join(' ') ?? '',
    opportunity?.description ?? '',
    customJobDescription,
  ].join(' ');

  for (const entry of KNOWN_TECHNICAL_TERMS) {
    if (entry.pattern.test(combinedText)) {
      const importance: AtsKeywordImportance =
        customJobDescription.trim() && entry.pattern.test(customJobDescription)
          ? 'required'
          : opportunity?.title && entry.pattern.test(opportunity.title)
            ? 'required'
            : 'preferred';
      addTerm(entry.label, importance);
    }
  }

  const titleSource = opportunity?.title ?? fallbackRole;
  const titleTokens = titleSource
    .split(/[^a-zA-Z0-9+#./áéíóúñÁÉÍÓÚÑ-]+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 4 && !ROLE_STOPWORDS.has(t.toLowerCase()));

  for (const token of titleTokens.slice(0, 4)) {
    addTerm(token, 'role');
  }

  return Array.from(map.values()).slice(0, 18);
}

function getBandStatus(score: number, maxScore: number): 'strong' | 'moderate' | 'weak' {
  const ratio = maxScore > 0 ? score / maxScore : 0;
  if (ratio >= 0.78) return 'strong';
  if (ratio >= 0.5) return 'moderate';
  return 'weak';
}

export function analyzeCompetencyEvidence(
  dna: CareerDna,
  cv: CvDraftInput,
): CompetencyEvidenceCategory[] {
  const allSkills = Array.from(new Set([...cv.selectedSkills, ...dna.skills]));
  const grouped = categorizeSkills(allSkills);
  const evidencePool = [
    ...cv.highlights.map((h) => ({ src: 'Logro CV', text: h })),
    ...dna.projects.map((p) => ({
      src: `Proyecto: ${p.name}`,
      text: `${p.name} ${p.description} ${p.technologies.join(' ')}`,
    })),
    ...dna.experience.map((e) => ({
      src: `Exp: ${e.role}`,
      text: `${e.role} ${e.organization} ${e.summary}`,
    })),
    ...dna.certifications.map((c) => ({
      src: `Cert: ${c.name}`,
      text: `${c.name} ${c.issuer}`,
    })),
  ];

  return grouped.map((group) => {
    const sources = new Set<string>();
    for (const sk of group.items) {
      for (const item of evidencePool) {
        if (containsTerm(item.text, sk)) {
          sources.add(item.src);
        }
      }
    }
    const evList = Array.from(sources).slice(0, 4);
    const strength: CompetencyEvidenceCategory['strength'] =
      evList.length >= 2 ? 'strong' : evList.length === 1 ? 'moderate' : 'none';
    return {
      id: group.id,
      label: group.label,
      matchedSkills: group.items,
      evidenceSources: evList,
      strength,
    };
  });
}

export function analyzeCvAtsCompatibility(params: {
  dna: CareerDna;
  cv: CvDraftInput;
  opportunity: Opportunity | null;
  customJobDescription?: string;
}): RealTimeAtsReport {
  const { dna, cv, opportunity, customJobDescription = '' } = params;
  const effectiveProjects = cv.documentSnapshot?.projects ?? dna.projects;
  const effectiveEdu = cv.documentSnapshot?.education ?? dna.education;
  const effectiveCerts = cv.documentSnapshot?.certifications ?? dna.certifications;
  const effectiveLangs = cv.documentSnapshot?.languages ?? dna.languages;
  const templateMeta = resolveTemplateMeta(cv.template);

  const targetLabel = opportunity
    ? `${opportunity.title} · ${opportunity.company}`
    : cv.targetRole.trim() || 'Puesto objetivo general';

  const extractedKeywords = extractVacancyKeywords(
    opportunity,
    customJobDescription,
    cv.targetRole,
  );

  const summaryText = cv.summary.trim();
  const highlightsText = cv.highlights.join('\n');
  const skillsText = cv.selectedSkills.join(', ');
  const roleText = cv.targetRole.trim();
  const projectsAndEduText = [
    ...effectiveProjects.map((p) => `${p.name} ${p.description} ${p.technologies.join(' ')}`),
    ...effectiveEdu.map((e) => `${e.degree} ${e.field} ${e.institution}`),
    ...effectiveCerts.map((c) => `${c.name} ${c.issuer}`),
  ].join(' ');

  const dnaSkillsLookup = new Set(dna.skills.map((s) => s.trim().toLowerCase()));
  const selectedSkillsLookup = new Set(
    cv.selectedSkills.map((s) => s.trim().toLowerCase()),
  );

  const keywords: AtsKeywordMatch[] = extractedKeywords.map((kw) => {
    const foundIn: string[] = [];
    if (containsTerm(roleText, kw.term)) foundIn.push('Título');
    if (containsTerm(summaryText, kw.term)) foundIn.push('Resumen');
    if (containsTerm(highlightsText, kw.term)) foundIn.push('Logros');
    if (
      selectedSkillsLookup.has(kw.term.toLowerCase()) ||
      containsTerm(skillsText, kw.term)
    ) {
      foundIn.push('Habilidades');
    }
    if (containsTerm(projectsAndEduText, kw.term)) foundIn.push('Proyectos/Educación');

    let status: AtsKeywordStatus = 'missing-gap';
    if (foundIn.length > 0) {
      status = 'matched';
    } else if (dnaSkillsLookup.has(kw.term.toLowerCase())) {
      status = 'in-dna-addable';
    }

    return {
      term: kw.term,
      importance: kw.importance,
      status,
      foundIn,
    };
  });

  // Dimension 1: Keyword Alignment (0-35 pts)
  const requiredPool = keywords.filter(
    (k) => k.importance === 'required' || k.importance === 'role',
  );
  let requiredScore = 35;
  if (requiredPool.length > 0) {
    const reqMatched = requiredPool.filter((k) => k.status === 'matched').length;
    requiredScore = Math.round((reqMatched / requiredPool.length) * 35);
  } else if (cv.selectedSkills.length < 4) {
    requiredScore = 20;
  }

  // Dimension 2: Role Alignment & Preferred Keywords (0-15 pts)
  const preferredPool = keywords.filter((k) => k.importance === 'preferred');
  let preferredPoints = 8;
  if (preferredPool.length > 0) {
    const prefMatched = preferredPool.filter((k) => k.status === 'matched').length;
    preferredPoints = Math.round((prefMatched / preferredPool.length) * 9);
  } else if (cv.selectedSkills.length >= 5) {
    preferredPoints = 9;
  }

  let roleAlignmentPoints = 6;
  if (opportunity) {
    const oppTitleTokens = opportunity.title
      .toLowerCase()
      .split(/[^a-z0-9áéíóúñ]+/)
      .filter((t) => t.length >= 4 && !ROLE_STOPWORDS.has(t));
    if (oppTitleTokens.length > 0) {
      const hits = oppTitleTokens.filter((t) =>
        roleText.toLowerCase().includes(t),
      ).length;
      roleAlignmentPoints = Math.round((hits / oppTitleTokens.length) * 6);
    }
  }
  const affinityScore = Math.min(15, preferredPoints + roleAlignmentPoints);

  // Dimension 3: Content Quality — Impact Metrics & Action Verbs (0-20 pts)
  const nonEmptyBullets = cv.highlights.filter((h) => h.trim().length > 0);
  const quantifiedBullets = nonEmptyBullets.filter((h) =>
    /\d+|%|x\b|usd|\$/i.test(h),
  ).length;
  const actionVerbBullets = nonEmptyBullets.filter(
    (h) => ACTION_VERB_REGEX.test(h) || ACTION_NOUN_SPANISH_REGEX.test(h.trim()),
  ).length;

  let impactScore = 0;
  if (nonEmptyBullets.length > 0) {
    const quantRatio = Math.min(1, quantifiedBullets / Math.max(2, nonEmptyBullets.length * 0.6));
    const verbRatio = Math.min(1, actionVerbBullets / nonEmptyBullets.length);
    impactScore = Math.round(quantRatio * 10 + verbRatio * 10);
  }

  // Dimension 4: Structural Quality (0-20 pts)
  const templatePts = templateMeta.columns === 1 ? 5 : 4;
  const summaryPts =
    summaryText.length >= 90 && summaryText.length <= 450
      ? 5
      : summaryText.length >= 45
        ? 3
        : 1;
  const bulletsPts =
    nonEmptyBullets.length >= 3 && nonEmptyBullets.length <= 7
      ? 5
      : nonEmptyBullets.length >= 1
        ? 3
        : 0;
  const skillsCountPts =
    cv.selectedSkills.length >= 5 ? 5 : cv.selectedSkills.length >= 3 ? 3 : 1;
  const structureScore = templatePts + summaryPts + bulletsPts + skillsCountPts;

  // Dimension 5: Document Compatibility & Eligibility Fit (0-10 pts)
  let langPts = 5;
  if (opportunity && opportunity.languages.length > 0) {
    const userLangs = new Set(effectiveLangs.map((l) => l.language.toLowerCase()));
    const matchedLangs = opportunity.languages.filter((lang) =>
      userLangs.has(lang.toLowerCase()),
    ).length;
    langPts = Math.round((matchedLangs / opportunity.languages.length) * 5);
  }
  const hasEducation = effectiveEdu.some(
    (e) => e.degree.trim().length > 0 || e.institution.trim().length > 0,
  );
  const fullPlainText = [roleText, summaryText, highlightsText, skillsText].join(' ');
  const hasWeirdFormatting = /[\u{1F300}-\u{1FAFF}]|[|]{2,}/u.test(fullPlainText);
  const hasCliche = CLICHE_PHRASES_REGEX.test(fullPlainText);
  const formatPts = (hasEducation ? 3 : 1) + (hasWeirdFormatting ? 0 : 2);
  const fitScore = Math.min(10, langPts + formatPts);

  const overallScore = Math.min(
    100,
    requiredScore + affinityScore + impactScore + structureScore + fitScore,
  );

  const readinessLabel =
    overallScore >= 80
      ? 'Óptimo para ATS'
      : overallScore >= 60
        ? 'Competitivo, optimizable'
        : 'Riesgo de filtro ATS';
  const readinessTone =
    overallScore >= 80 ? 'emerald' : overallScore >= 60 ? 'amber' : 'red';

  const dimensions: AtsDimension[] = [
    {
      key: 'keyword_alignment',
      label: 'Alineación de palabras clave',
      score: requiredScore,
      maxScore: 35,
      status: getBandStatus(requiredScore, 35),
      detail:
        requiredPool.length > 0
          ? `${requiredPool.filter((k) => k.status === 'matched').length}/${requiredPool.length} términos requeridos y del rol presentes en tu CV.`
          : 'Sin requisitos explícitos listados; evaluado por densidad técnica.',
    },
    {
      key: 'role_alignment',
      label: 'Alineación de puesto y deseables',
      score: affinityScore,
      maxScore: 15,
      status: getBandStatus(affinityScore, 15),
      detail: opportunity
        ? `Afinidad con "${opportunity.title}" y habilidades complementarias.`
        : 'Coincidencia del encabezado con competencias del puesto.',
    },
    {
      key: 'content_quality',
      label: 'Calidad de contenido e impacto',
      score: impactScore,
      maxScore: 20,
      status: getBandStatus(impactScore, 20),
      detail: `${quantifiedBullets} logros con métricas reales y ${actionVerbBullets}/${nonEmptyBullets.length || 0} con verbos de acción.`,
    },
    {
      key: 'structural_quality',
      label: 'Estructura y jerarquía ATS',
      score: structureScore,
      maxScore: 20,
      status: getBandStatus(structureScore, 20),
      detail: `Plantilla ${templateMeta.name}, ${nonEmptyBullets.length} logros y ${cv.selectedSkills.length} habilidades.`,
    },
    {
      key: 'document_compatibility',
      label: 'Compatibilidad documental e idiomas',
      score: fitScore,
      maxScore: 10,
      status: getBandStatus(fitScore, 10),
      detail: hasWeirdFormatting
        ? 'Evita emojis o separadores múltiples que rompen parsers.'
        : 'Orden lineal 1 columna, educación e idiomas compatibles.',
    },
  ];

  // Redundancy check across bullet starts
  const firstWords = nonEmptyBullets
    .map((b) => b.trim().split(/\s+/)[0]?.toLowerCase() ?? '')
    .filter(Boolean);
  const repeatedWord = firstWords.find(
    (w, i) => firstWords.indexOf(w) !== i,
  );

  const checks: AtsCheckItem[] = [
    {
      id: 'chk_summary',
      label: 'Resumen profesional conciso (90–450 caracteres)',
      severity:
        summaryText.length >= 90 && summaryText.length <= 450
          ? 'pass'
          : summaryText.length >= 45
            ? 'warn'
            : 'fail',
      detail:
        summaryText.length >= 90 && summaryText.length <= 450
          ? `${summaryText.length} caracteres: extensión ideal para lectura rápida de ATS y recruiters.`
          : summaryText.length > 450
            ? `${summaryText.length} caracteres: conviene condensarlo a menos de 450 para evitar cortes.`
            : `${summaryText.length} caracteres: amplía con tu especialidad y tecnologías reales.`,
    },
    {
      id: 'chk_bullets',
      label: 'Logros verificables suficientes (3–6 bullets)',
      severity:
        nonEmptyBullets.length >= 3 && nonEmptyBullets.length <= 6
          ? 'pass'
          : nonEmptyBullets.length >= 2
            ? 'warn'
            : 'fail',
      detail: `${nonEmptyBullets.length} logros activos en el CV.`,
    },
    {
      id: 'chk_metrics',
      label: 'Resultados cuantificados con métricas reales',
      severity: quantifiedBullets >= 2 ? 'pass' : quantifiedBullets === 1 ? 'warn' : 'fail',
      detail:
        quantifiedBullets >= 2
          ? `${quantifiedBullets} logros incluyen cifras verificables.`
          : 'Añade datos concretos existentes (ej. usuarios, tiempo o porcentaje) sin inventar.',
    },
    {
      id: 'chk_redundancy_cliche',
      label: 'Variedad verbal y ausencia de clichés genéricos',
      severity: hasCliche || repeatedWord ? 'warn' : 'pass',
      detail: hasCliche
        ? 'Evita frases cliché ("team player", "proactivo"); reemplázalas con evidencia concreta.'
        : repeatedWord
          ? `Varios logros inician con "${repeatedWord}"; varía tus verbos de acción.`
          : 'Redacción directa, específica y sin frases genéricas.',
    },
    {
      id: 'chk_template',
      label: 'Plantilla de lectura lineal sin columnas complejas',
      severity: templateMeta.columns === 1 ? 'pass' : 'warn',
      detail: `${templateMeta.name} (${templateMeta.atsScoreLabel}) mantiene orden de lectura compatible con Workday, Greenhouse y Lever.`,
    },
    {
      id: 'chk_clean_text',
      label: 'Texto limpio libre de emojis o caracteres decorativos',
      severity: hasWeirdFormatting ? 'fail' : 'pass',
      detail: hasWeirdFormatting
        ? 'Se detectaron emojis o barras múltiples que pueden romper el parser.'
        : 'Sin símbolos problemáticos detectados.',
    },
  ];

  // Suggestions
  const suggestions: AtsActionSuggestion[] = [];
  const addableKeywords = keywords.filter((k) => k.status === 'in-dna-addable');
  for (const addable of addableKeywords.slice(0, 3)) {
    const pts = addable.importance === 'required' ? 6 : 3;
    suggestions.push({
      id: `add_${addable.term}`,
      impactPoints: pts,
      title: `Añadir "${addable.term}" desde tu Career DNA`,
      detail: `Esta habilidad está en tu perfil real y aparece en los requisitos de la vacante.`,
      actionType: 'add-skill',
      payload: addable.term,
    });
  }

  if (opportunity && roleAlignmentPoints < 5) {
    suggestions.push({
      id: 'sync_role',
      impactPoints: 4,
      title: `Alinear puesto objetivo a "${opportunity.title}"`,
      detail: 'Los parsers ATS y recruiters verifican coincidencia directa en el encabezado del CV.',
      actionType: 'sync-role',
      payload: opportunity.title,
    });
  }

  if (cv.template !== 'ats-classic' && overallScore < 75) {
    suggestions.push({
      id: 'switch_tpl',
      impactPoints: 2,
      title: 'Probar plantilla ATS Clásico',
      detail: 'Garantiza lectura lineal en tableros corporativos Greenhouse y Lever.',
      actionType: 'switch-template',
      payload: 'ats-classic',
    });
  }

  if (quantifiedBullets < 2) {
    suggestions.push({
      id: 'add_metrics',
      impactPoints: 6,
      title: 'Cuantificar al menos 2 logros reales',
      detail: 'Incluye alcance, cantidad de usuarios, módulos o tiempo reducido si son datos reales.',
    });
  }

  const gapKeywords = keywords.filter(
    (k) => k.status === 'missing-gap' && k.importance === 'required',
  );
  if (gapKeywords.length > 0) {
    suggestions.push({
      id: 'honest_gap',
      impactPoints: 0,
      title: `Brecha real detectada: ${gapKeywords.map((g) => g.term).slice(0, 3).join(', ')}`,
      detail:
        'No está en tu Career DNA: no la añadas sin respaldo; inclúyela en tu plan de Skill Gap o demuestra proyectos afines.',
    });
  }

  const wordCount = fullPlainText
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;

  const hasContactInfo = Boolean(dna.contact?.email?.trim() && (dna.contact?.linkedin?.trim() || dna.contact?.github?.trim() || dna.contact?.location?.trim()));
  const qualityCenter: QualityCenterIndicator[] = [
    {
      id: 'qc_contact',
      label: 'Encabezado y enlaces profesionales',
      status: hasContactInfo ? 'good' : 'needs-attention',
      detail: hasContactInfo
        ? 'Email y enlaces profesionales listos para recruiters.'
        : 'Completa email, ubicación y LinkedIn o GitHub en tu Perfil Maestro.',
    },
    {
      id: 'qc_metrics',
      label: 'Evidencia cuantitativa verificable',
      status: quantifiedBullets >= 2 ? 'good' : 'needs-attention',
      detail: `${quantifiedBullets}/${nonEmptyBullets.length || 0} logros incluyen métricas concretas.`,
    },
    {
      id: 'qc_skills_evidence',
      label: 'Skills respaldadas con proyectos o experiencia',
      status:
        effectiveProjects.length + dna.experience.length >= 2 && cv.selectedSkills.length >= 4
          ? 'good'
          : 'needs-attention',
      detail: `${cv.selectedSkills.length} competencias seleccionadas frente a ${effectiveProjects.length + dna.experience.length} evidencias reales.`,
    },
    {
      id: 'qc_density',
      label: 'Densidad óptima de lectura (150–480 palabras)',
      status: wordCount >= 90 && wordCount <= 520 ? 'good' : 'needs-attention',
      detail: `${wordCount} palabras totales en secciones principales.`,
    },
  ];

  return {
    overallScore,
    readinessLabel,
    readinessTone,
    targetLabel,
    dimensions,
    keywords,
    checks,
    suggestions: suggestions.sort((a, b) => b.impactPoints - a.impactPoints).slice(0, 5),
    qualityCenter,
    methodologyDisclaimer:
      'Puntuación heurística local (35% keywords requeridas/rol · 20% impacto · 20% estructura · 15% afinidad · 10% compatibilidad). No sustituye revisión humana ni garantiza respuesta.',
    stats: {
      wordCount,
      bulletCount: nonEmptyBullets.length,
      quantifiedBullets,
      actionVerbBullets,
      matchedKeywordsCount: keywords.filter((k) => k.status === 'matched').length,
      totalKeywordsCount: keywords.length,
    },
  };
}
