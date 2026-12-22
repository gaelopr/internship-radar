import type {
  AssessmentDomain,
  CareerDna,
  HandsOnAssessmentTask,
  InterviewBrief,
  InterviewCompetencyScore,
  InterviewFormat,
  Opportunity,
} from '../types/radar';

export const INTERVIEW_FORMAT_LABELS: Record<InterviewFormat, string> = {
  'recruiter-screen': 'Recruiter Screening',
  behavioral: 'Entrevista Conductual (STAR)',
  technical: 'Entrevista Técnica',
  'hiring-manager': 'Hiring Manager',
  case: 'Entrevista de Caso / Negocio',
  'system-design': 'Arquitectura y System Design',
  coding: 'Live Coding / Algoritmos',
  'portfolio-review': 'Revisión de Portafolio / Diseño',
  'sales-roleplay': 'Roleplay Comercial / Ventas',
  'research-discussion': 'Discusión de Investigación / Lab',
  mixed: 'Entrevista Mixta (Técnica + Conductual)',
};

export const ASSESSMENT_DOMAIN_LABELS: Record<AssessmentDomain, string> = {
  coding: 'Editor de Código + Tests en Sandbox',
  'finance-sheet': 'Modelo Financiero y Ratios (Hoja Editable)',
  'case-strategy': 'Caso de Negocio / Estrategia Estructurada',
  'design-critique': 'Crítica de Producto, UX y Flujo',
  'sales-roleplay': 'Simulación de Pitch y Manejo de Objeciones',
  'research-design': 'Diseño Experimental y Metodología',
};

interface PublicCompanyProcessNote {
  aliases: string[];
  facts: Array<{ title: string; detail: string; source: string }>;
}

const VERIFIED_COMPANY_PROCESS_NOTES: PublicCompanyProcessNote[] = [
  {
    aliases: ['amazon', 'aws'],
    facts: [
      {
        title: 'Evaluación conductual basada en Leadership Principles',
        detail:
          'Amazon publica oficialmente que sus entrevistas evalúan sus Leadership Principles (como Customer Obsession, Ownership y Dive Deep) mediante ejemplos reales en formato STAR.',
        source: 'Amazon Jobs Interviewing Guide (público)',
      },
      {
        title: 'Evaluaciones en línea para puestos técnicos y de negocio',
        detail:
          'Para internships universitarios suelen incluir una evaluación online (código/depuración o simulación de trabajo) antes de las rondas finales.',
        source: 'Amazon University Recruiting (público)',
      },
    ],
  },
  {
    aliases: ['google', 'alphabet', 'deepmind'],
    facts: [
      {
        title: 'Enfoque en General Cognitive Ability, Role Knowledge y Googleyness',
        detail:
          'Google documenta públicamente cuatro ejes de evaluación: capacidad analítica general, conocimiento técnico del puesto, liderazgo emergente y cultura colaborativa ("Googleyness").',
        source: 'Google Careers — How We Hire (público)',
      },
    ],
  },
  {
    aliases: ['microsoft'],
    facts: [
      {
        title: 'Mentalidad de crecimiento y entrevistas por competencias',
        detail:
          'Microsoft describe en su guía oficial de entrevistas un énfasis en resolución práctica de problemas, colaboración interdisciplinaria y aprendizaje continuo ("Growth Mindset").',
        source: 'Microsoft Careers Interview Tips (público)',
      },
    ],
  },
  {
    aliases: ['meta', 'facebook'],
    facts: [
      {
        title: 'Rondas estructuradas en código, producto/diseño y conducta',
        detail:
          'Meta detalla públicamente que las entrevistas técnicas separan codificación limpia/complejidad temporal, diseño de sistemas o producto (según rol) y entrevista conductual.',
        source: 'Meta Careers Preparation Guides (público)',
      },
    ],
  },
  {
    aliases: ['stripe'],
    facts: [
      {
        title: 'Ejercicios prácticos cercanos al trabajo diario',
        detail:
          'Stripe explica públicamente que prioriza depuración, integración de APIs y código legible sobre acertijos abstractos desconectados de producción.',
        source: 'Stripe Engineering / Jobs Guide (público)',
      },
    ],
  },
  {
    aliases: ['goldman sachs', 'jpmorgan', 'morgan stanley', 'citigroup', 'bank of america', 'hsbc', 'barclays'],
    facts: [
      {
        title: 'Entrevista inicial pregrabada o de screening + Superday',
        detail:
          'Las firmas de banca y finanzas globales suelen documentar públicamente un filtro inicial de motivación/competencias seguido por entrevistas tipo "Superday" con analistas y directores.',
        source: 'Guías públicas de reclutamiento universitario en banca',
      },
    ],
  },
];

export function inferInterviewFormat(params: {
  roleTitle: string;
  area?: string;
  company?: string;
}): {
  recommendedFormat: InterviewFormat;
  assessmentDomain: AssessmentDomain;
  department: string;
  seniority: string;
} {
  const combined = `${params.roleTitle} ${params.area || ''} ${params.company || ''}`.toLowerCase();

  const seniority = /senior|staff|lead|principal/i.test(combined)
    ? 'Mid / Senior'
    : /graduate|junior|entry|analyst i|engineer i|associate/i.test(combined)
      ? 'Entry-Level / Graduate'
      : 'Intern / Student';

  if (/(research|scientist|lab|phd|ml research|fellow|physics|biology|clinical)/i.test(combined)) {
    return {
      recommendedFormat: 'research-discussion',
      assessmentDomain: 'research-design',
      department: params.area || 'Research & Science',
      seniority,
    };
  }

  if (/(finance|investment|banking|equity|quant|audit|accounting|risk|treasury|trading|financial)/i.test(combined)) {
    return {
      recommendedFormat: 'case',
      assessmentDomain: 'finance-sheet',
      department: params.area || 'Finance & Banking',
      seniority,
    };
  }

  if (/(sales|account executive|business development|bdr|sdr|commercial|partnerships|client)/i.test(combined)) {
    return {
      recommendedFormat: 'sales-roleplay',
      assessmentDomain: 'sales-roleplay',
      department: params.area || 'Sales & Commercial',
      seniority,
    };
  }

  if (/(design|ux|ui|product designer|visual|figma|creative|brand)/i.test(combined)) {
    return {
      recommendedFormat: 'portfolio-review',
      assessmentDomain: 'design-critique',
      department: params.area || 'Product & Design',
      seniority,
    };
  }

  if (/(product manager|product management|pm intern|marketing|growth|consulting|strategy|operations|supply chain)/i.test(combined)) {
    return {
      recommendedFormat: 'case',
      assessmentDomain: 'case-strategy',
      department: params.area || 'Product, Strategy & Marketing',
      seniority,
    };
  }

  if (/(architect|infrastructure|distributed|platform|sre|cloud|devops)/i.test(combined)) {
    return {
      recommendedFormat: 'system-design',
      assessmentDomain: 'coding',
      department: params.area || 'Engineering & Infrastructure',
      seniority,
    };
  }

  if (/(software|developer|frontend|backend|fullstack|full-stack|engineer|python|react|typescript|data|machine learning|ai)/i.test(combined)) {
    return {
      recommendedFormat: 'coding',
      assessmentDomain: 'coding',
      department: params.area || 'Software & Data Engineering',
      seniority,
    };
  }

  return {
    recommendedFormat: 'mixed',
    assessmentDomain: 'case-strategy',
    department: params.area || 'General Early-Career',
    seniority,
  };
}

export function buildLocalInterviewBrief(params: {
  roleTitle: string;
  company: string;
  opportunity?: Opportunity | null;
  dna?: CareerDna | null;
}): InterviewBrief {
  const { roleTitle, company, opportunity, dna } = params;
  const inferred = inferInterviewFormat({
    roleTitle,
    area: opportunity?.area,
    company,
  });

  const lowerCompany = company.toLowerCase();
  const matchedCompany = VERIFIED_COMPANY_PROCESS_NOTES.find((entry) =>
    entry.aliases.some((alias) => lowerCompany.includes(alias)),
  );

  const verifiedCompanyFacts = matchedCompany
    ? matchedCompany.facts
    : [
        {
          title: 'Sin guía oficial detallada verificada para esta empresa',
          detail: `No existen detalles públicos oficiales de entrevista verificados automáticamente para ${company}. Esta simulación se apoya en prácticas estándar de la industria para ${inferred.department} y los requisitos visibles de la vacante.`,
          source: 'Transparencia de fuentes · Internship Radar',
        },
      ];

  const industryPracticesByDomain: Record<AssessmentDomain, string[]> = {
    coding: [
      'Clarificar entradas, salidas, restricciones y casos límite antes de escribir código.',
      'Explicar complejidad temporal y espacial mientras implementas y pruebas tu solución.',
      'Conectar proyectos previos de tu perfil con decisiones técnicas concretas (debugging, testing, APIs).',
    ],
    'finance-sheet': [
      'Dominar estados financieros básicos, márgenes operativos y flujo de caja libre.',
      'Justificar supuestos cuantitativos con orden y sensibilidad ante riesgos macro o sectoriales.',
      'Comunicar tesis claras en 60–90 segundos antes de profundizar en el modelo numérico.',
    ],
    'case-strategy': [
      'Estructurar el problema en un árbol lógico (MECE) antes de proponer soluciones.',
      'Respaldar prioridades con métricas de impacto, viabilidad, riesgos y trade-offs.',
      'Usar ejemplos verificables de liderazgo o resolución de conflictos en formato STAR.',
    ],
    'design-critique': [
      'Explicar primero el problema de usuario y la restricción de negocio antes de mostrar pantallas.',
      'Defender decisiones de jerarquía visual, accesibilidad y alternativas descartadas.',
      'Definir cómo medirías el éxito de la mejora tras el lanzamiento.',
    ],
    'sales-roleplay': [
      'Diagnosticar necesidades reales del cliente con preguntas abiertas antes de presentar el producto.',
      'Validar y responder objeciones (precio, tiempo, cambio de proveedor) con valor cuantificable.',
      'Cerrar cada llamada acordando un siguiente paso concreto y fecha.',
    ],
    'research-design': [
      'Formular hipótesis falsables, variables de control y posibles sesgos experimentales.',
      'Explicar limitaciones metodológicas con rigor honesto y próximos pasos reproducibles.',
      'Sintetizar contribuciones individuales en publicaciones, datasets o experimentos.',
    ],
  };

  const stagesMap: Record<AssessmentDomain, string[]> = {
    coding: ['1. Screening e intereses', '2. Profundización técnica', '3. Caso / Resolución práctica', '4. Conductual STAR y cierre'],
    'finance-sheet': ['1. Motivación y mercado', '2. Criterio cuantitativo', '3. Análisis financiero aplicado', '4. Fit y ética'],
    'case-strategy': ['1. Framing del rol', '2. Caso estructurado', '3. Trade-offs y métricas', '4. Situacional STAR'],
    'design-critique': ['1. Recorrido de proyecto', '2. Crítica de UX/flujos', '3. Colaboración con ingeniería/PM', '4. Preguntas de cierre'],
    'sales-roleplay': ['1. Descubrimiento', '2. Pitch breve de valor', '3. Manejo de objeciones', '4. Cierre y seguimiento'],
    'research-design': ['1. Pregunta e hipótesis', '2. Metodología y datos', '3. Riesgos y reproducibilidad', '4. Impacto'],
  };

  const candidateSkills = dna?.skills?.slice(0, 4).join(', ') || 'tu perfil actual';
  const reqSkills = opportunity?.requiredSkills?.slice(0, 5).join(', ');

  return {
    company,
    roleTitle,
    department: inferred.department,
    seniority: inferred.seniority,
    country: opportunity?.country || 'Global',
    recommendedFormat: inferred.recommendedFormat,
    formatLabel: INTERVIEW_FORMAT_LABELS[inferred.recommendedFormat],
    assessmentDomain: inferred.assessmentDomain,
    stages: stagesMap[inferred.assessmentDomain],
    verifiedCompanyFacts,
    industryPractices: industryPracticesByDomain[inferred.assessmentDomain],
    simulationFocus: [
      `Adaptado a ${roleTitle} (${inferred.seniority}) en ${company}.`,
      reqSkills
        ? `Requisitos visibles evaluados: ${reqSkills}.`
        : 'Sin requisitos técnicos detallados en el feed; énfasis en fundamentos del área.',
      `Contexto de tu Career DNA integrado: ${candidateSkills}.`,
    ],
    groundingNotice:
      'Simulación práctica con IA: las preguntas generadas son ejercicios de entrenamiento adaptados al puesto y no representan preguntas filtradas ni confidenciales.',
  };
}

export function buildLocalAssessmentTask(params: {
  roleTitle: string;
  company: string;
  opportunity?: Opportunity | null;
  domainOverride?: AssessmentDomain;
}): HandsOnAssessmentTask {
  const { roleTitle, company, opportunity, domainOverride } = params;
  const inferred = inferInterviewFormat({
    roleTitle,
    area: opportunity?.area,
    company,
  });
  const targetDomain = domainOverride ?? inferred.assessmentDomain;

  if (targetDomain === 'coding') {
    return {
      id: `assess_${Date.now()}`,
      domain: 'coding',
      title: `Evaluación Técnica Práctica: Priorización de Solicitudes (${company})`,
      company,
      roleTitle,
      timeLimitMinutes: 20,
      scenario: `Construye una función limpia y determinista en JavaScript para filtrar y ordenar vacantes o tareas internas para ${roleTitle} en ${company}.`,
      instructions: [
        'Implementa `rankCandidates(items, requiredSkill)` sin mutar el arreglo original.',
        'Incluye únicamente elementos con `score >= 60` y que contengan `requiredSkill` (insensible a mayúsculas).',
        'Ordena de mayor a menor `score`; en empate, ordena alfabéticamente por `name`.',
        'Ejecuta las pruebas unitarias en el sandbox antes de enviar.',
      ],
      evaluationCriteria: [
        'Exactitud funcional en todos los casos de prueba (incluyendo empates y listas vacías).',
        'Inmutabilidad de los datos de entrada y manejo seguro de valores faltantes.',
        'Claridad, legibilidad y complejidad O(n log n).',
      ],
      starterCode: `function rankCandidates(items, requiredSkill) {
  if (!Array.isArray(items)) return [];
  const target = String(requiredSkill || '').trim().toLowerCase();
  return items
    .filter((item) => {
      if (!item || typeof item.score !== 'number' || item.score < 60) return false;
      if (!target) return true;
      const skills = Array.isArray(item.skills) ? item.skills : [];
      return skills.some((s) => String(s).toLowerCase() === target);
    })
    .slice()
    .sort((a, b) => b.score - a.score || String(a.name).localeCompare(String(b.name)));
}`,
      testCases: [
        {
          id: 'tc1',
          label: 'Filtra score >= 60 y skill requerida',
          expression: `rankCandidates([{name:'Ana',score:88,skills:['SQL','Python']},{name:'Luis',score:55,skills:['Python']},{name:'Mia',score:92,skills:['Go']}],'python').map(x=>x.name)`,
          expectedJson: JSON.stringify(['Ana']),
        },
        {
          id: 'tc2',
          label: 'Desempata alfabéticamente por nombre',
          expression: `rankCandidates([{name:'Zoe',score:80,skills:['TS']},{name:'Axel',score:80,skills:['ts']}],'TS').map(x=>x.name)`,
          expectedJson: JSON.stringify(['Axel', 'Zoe']),
        },
        {
          id: 'tc3',
          label: 'Maneja arreglo vacío sin lanzar errores',
          expression: `rankCandidates([], 'Python')`,
          expectedJson: JSON.stringify([]),
        },
      ],
    };
  }

  if (targetDomain === 'finance-sheet') {
    return {
      id: `assess_${Date.now()}`,
      domain: 'finance-sheet',
      title: `Mini Caso Financiero y Unit Economics (${company})`,
      company,
      roleTitle,
      timeLimitMinutes: 20,
      scenario: `Analiza la proyección a 3 años de una división SaaS B2B evaluada por el equipo de ${roleTitle} en ${company}. Ajusta las variables editables para alcanzar flujo de caja positivo antes del Año 3 manteniendo crecimiento sostenible.`,
      instructions: [
        'Revisa ingresos, costos variables y gastos operativos en la hoja editable.',
        'Ajusta las proyecciones de Año 2 y Año 3 si detectas compresión de margen EBITDA o alto CapEx.',
        'Redacta tu recomendación ejecutiva explicando margen operativo, sensibilidad al riesgo y decisión final.',
      ],
      evaluationCriteria: [
        'Coherencia numérica entre crecimiento, margen EBITDA y flujo de caja libre (FCF).',
        'Identificación de riesgos de liquidez, CAC/LTV o estructura de costos.',
        'Síntesis ejecutiva clara y accionable.',
      ],
      spreadsheetRows: [
        { id: 'rev', metric: 'Ingresos Netos', year1: 1200, year2: 1680, year3: 2350, unit: 'K USD', editable: true },
        { id: 'cogs', metric: 'Costo de Ventas (COGS)', year1: 420, year2: 540, year3: 705, unit: 'K USD', editable: true },
        { id: 'opex', metric: 'Gastos Operativos (OpEx)', year1: 680, year2: 820, year3: 980, unit: 'K USD', editable: true },
        { id: 'capex', metric: 'CapEx / Inversión', year1: 180, year2: 200, year3: 210, unit: 'K USD', editable: true },
      ],
      structuredPrompts: [
        {
          id: 'thesis',
          label: 'Tesis y recomendación financiera (¿aprobar o ajustar inversión?)',
          placeholder: 'Resume tu recomendación basada en los márgenes EBITDA y flujo de caja libre calculados...',
        },
        {
          id: 'risks',
          label: 'Principales riesgos financieros y métrica clave a monitorear',
          placeholder: 'Indica supuestos sensibles (retención, margen bruto, capital de trabajo)...',
        },
      ],
    };
  }

  if (targetDomain === 'sales-roleplay') {
    return {
      id: `assess_${Date.now()}`,
      domain: 'sales-roleplay',
      title: `Simulación de Objeciones Comerciales (${company})`,
      company,
      roleTitle,
      timeLimitMinutes: 15,
      scenario: `Una directora de operaciones mediana responde a tu llamada para ${company}: "Ya tenemos un proveedor actual, nuestro presupuesto está congelado este trimestre y migrar tomaría demasiado tiempo al equipo."`,
      instructions: [
        'Formula 2 preguntas de descubrimiento para entender el costo de no cambiar.',
        'Responde directamente a las tres objeciones (proveedor, presupuesto y fricción de migración).',
        'Propón un cierre concreto de bajo compromiso (piloto o revisión con equipo técnico).',
      ],
      evaluationCriteria: [
        'Escucha activa y preguntas de diagnóstico antes de lanzar características.',
        'Reencuadre de valor y ROI frente a la objeción de presupuesto.',
        'Llamado a la acción claro y realista.',
      ],
      structuredPrompts: [
        {
          id: 'discovery',
          label: 'Preguntas de diagnóstico',
          placeholder: 'Ej. ¿Cuánto tiempo dedica hoy su equipo cada semana a resolver incidencias con el flujo actual?',
        },
        {
          id: 'objection',
          label: 'Respuesta a objeción de presupuesto y migración',
          placeholder: 'Reconoce la preocupación, cuantifica ahorro/riesgo y explica el plan de transición...',
        },
        {
          id: 'closing',
          label: 'Propuesta de siguiente paso (cierre)',
          placeholder: 'Define fecha, participantes y objetivo específico de la siguiente reunión...',
        },
      ],
    };
  }

  if (targetDomain === 'design-critique') {
    return {
      id: `assess_${Date.now()}`,
      domain: 'design-critique',
      title: `Crítica y Rediseño de Flujo UX/Producto (${company})`,
      company,
      roleTitle,
      timeLimitMinutes: 20,
      scenario: `El onboarding móvil de una herramienta para estudiantes similar a ${company} tiene un 42% de abandono en el paso 2 (carga de historial y selección de preferencias).`,
      instructions: [
        'Identifica 3 causas probables de fricción cognitiva o técnica en móvil.',
        'Propón un nuevo flujo simplificado manteniendo la calidad de datos requerida.',
        'Especifica estándares de accesibilidad y métricas para validar el rediseño.',
      ],
      evaluationCriteria: [
        'Claridad del diagnóstico centrado en el usuario y restricciones móviles.',
        'Priorización práctica y balance entre velocidad y captura de datos.',
        'Criterio de accesibilidad y experimentación (A/B o usabilidad).',
      ],
      structuredPrompts: [
        {
          id: 'diagnosis',
          label: 'Diagnóstico del problema y causas de abandono',
          placeholder: 'Analiza carga cognitiva, fricción de formularios y expectativas del usuario...',
        },
        {
          id: 'solution',
          label: 'Arquitectura del nuevo flujo (paso a paso)',
          placeholder: 'Describe divulgación progresiva, valores sugeridos y feedback visual...',
        },
        {
          id: 'metrics',
          label: 'Accesibilidad (WCAG) y métricas de éxito',
          placeholder: 'Tasa de finalización, tiempo al primer valor, contraste y navegación por teclado...',
        },
      ],
    };
  }

  if (targetDomain === 'research-design') {
    return {
      id: `assess_${Date.now()}`,
      domain: 'research-design',
      title: `Diseño Experimental y Validación (${company})`,
      company,
      roleTitle,
      timeLimitMinutes: 20,
      scenario: `El equipo de ${roleTitle} en ${company} quiere validar si un nuevo protocolo o modelo reduce falsos positivos sin degradar sensibilidad en datos reales con ruido.`,
      instructions: [
        'Define la hipótesis nula y alternativa junto con las métricas principales.',
        'Describe la estrategia de control, partición de datos o grupos experimentales.',
        'Anticipa dos sesgos o amenazas a la validez externa y cómo mitigarlas.',
      ],
      evaluationCriteria: [
        'Rigor metodológico y falsabilidad de la hipótesis.',
        'Prevención de fugas de datos (data leakage) o sesgos de muestreo.',
        'Interpretación honesta de limitaciones.',
      ],
      structuredPrompts: [
        {
          id: 'hypothesis',
          label: 'Hipótesis y métricas primarias / secundarias',
          placeholder: 'Formula la hipótesis medible y qué umbrales consideran mejora estadísticamente significativa...',
        },
        {
          id: 'protocol',
          label: 'Protocolo experimental y controles',
          placeholder: 'Explica grupo control, aleatorización, validación cruzada o ablaciones...',
        },
        {
          id: 'pitfalls',
          label: 'Amenazas a la validez y mitigación',
          placeholder: 'Sesgos de selección, variables confusoras o reproducibilidad...',
        },
      ],
    };
  }

  return {
    id: `assess_${Date.now()}`,
    domain: 'case-strategy',
    title: `Caso Estructurado de Producto y Operaciones (${company})`,
    company,
    roleTitle,
    timeLimitMinutes: 20,
    scenario: `Como ${roleTitle} en ${company}, debes proponer cómo expandir la adopción de una iniciativa clave en un nuevo mercado universitario con presupuesto limitado durante 90 días.`,
    instructions: [
      'Estructura el diagnóstico en 3 pilares claros (demanda, entrega/operación y economía).',
      'Propón un plan priorizado por impacto y esfuerzo para los primeros 90 días.',
      'Define KPIs semanales y qué trade-offs aceptarías para cumplir la fecha límite.',
    ],
    evaluationCriteria: [
      'Estructura lógica MECE y claridad ejecutiva.',
      'Realismo operativo en recursos, tiempos y dependencias.',
      'Definición de KPIs accionables y análisis de riesgos.',
    ],
    structuredPrompts: [
      {
        id: 'framing',
        label: '1. Diagnóstico y estructuración del caso',
        placeholder: 'Define el objetivo numérico, segmento prioritario y principales cuellos de botella...',
      },
      {
        id: 'plan',
        label: '2. Plan de acción (Días 1–30, 31–60, 61–90)',
        placeholder: 'Detalla iniciativas concretas, responsables y trade-offs...',
      },
      {
        id: 'kpis',
        label: '3. Métricas de seguimiento y mitigación de riesgos',
        placeholder: 'North Star metric, indicadores tempranos y plan de contingencia...',
      },
    ],
  };
}

export function computeFinanceSheetTotals(
  rows: Array<{ id: string; metric: string; year1: number; year2: number; year3: number; unit: string }>,
) {
  const get = (id: string) => rows.find((r) => r.id === id) ?? { year1: 0, year2: 0, year3: 0 };
  const rev = get('rev');
  const cogs = get('cogs');
  const opex = get('opex');
  const capex = get('capex');

  const calcYear = (y: 'year1' | 'year2' | 'year3') => {
    const r = Number(rev[y]) || 0;
    const c = Number(cogs[y]) || 0;
    const o = Number(opex[y]) || 0;
    const k = Number(capex[y]) || 0;
    const grossProfit = r - c;
    const ebitda = grossProfit - o;
    const fcf = ebitda - k;
    const ebitdaMarginPct = r > 0 ? Math.round((ebitda / r) * 1000) / 10 : 0;
    return { revenue: r, grossProfit, ebitda, fcf, ebitdaMarginPct };
  };

  return {
    year1: calcYear('year1'),
    year2: calcYear('year2'),
    year3: calcYear('year3'),
  };
}

export function normalizeCompetencyScores(
  raw: InterviewCompetencyScore[] | undefined,
): InterviewCompetencyScore[] {
  if (!Array.isArray(raw) || raw.length === 0) return [];
  return raw.slice(0, 6).map((item, idx) => ({
    key: item.key || `comp_${idx}`,
    label: item.label || `Competencia ${idx + 1}`,
    score: Math.max(0, Math.min(100, Math.round(Number(item.score) || 0))),
    comment: String(item.comment || '').trim(),
  }));
}

export interface CompanyRubricCriterion {
  key: string;
  label: string;
  weightPct: number;
  focus: string;
}

export function getCompanyInterviewRubric(
  company: string,
  roleTitle: string,
  format: InterviewFormat,
): CompanyRubricCriterion[] {
  const c = (company || '').toLowerCase();
  if (/(amazon|aws)/.test(c)) {
    return [
      { key: 'lp', label: 'Leadership Principles (STAR)', weightPct: 35, focus: 'Ejemplos concretos con ownership, datos y resultado medible.' },
      { key: 'problem', label: 'Profundidad técnica / analítica', weightPct: 35, focus: 'Claridad de trade-offs, casos límite y complejidad.' },
      { key: 'customer', label: 'Enfoque al cliente', weightPct: 15, focus: 'Decisiones guiadas por impacto real para el usuario final.' },
      { key: 'comm', label: 'Comunicación concisa', weightPct: 15, focus: 'Estructura clara en 60–120 segundos por respuesta.' },
    ];
  }
  if (/(google|alphabet|deepmind)/.test(c)) {
    return [
      { key: 'gca', label: 'General Cognitive Ability', weightPct: 30, focus: 'Descomposición estructurada ante problemas ambiguos.' },
      { key: 'rrk', label: 'Role-Related Knowledge', weightPct: 35, focus: 'Fundamentos sólidos aplicados a ' + (roleTitle || 'el puesto') + '.' },
      { key: 'lead', label: 'Liderazgo emergente', weightPct: 15, focus: 'Capacidad de tomar iniciativa y guiar sin autoridad formal.' },
      { key: 'googleyness', label: 'Colaboración (Googleyness)', weightPct: 20, focus: 'Apertura al feedback, humildad y trabajo inclusivo.' },
    ];
  }
  if (/(meta|facebook)/.test(c)) {
    return [
      { key: 'execution', label: 'Ejecución y velocidad', weightPct: 35, focus: 'Código limpio/solución viable primero, luego optimización.' },
      { key: 'complexity', label: 'Complejidad y verificación', weightPct: 30, focus: 'Prueba manual de casos límite y análisis Big-O.' },
      { key: 'impact', label: 'Impacto y priorización', weightPct: 20, focus: 'Cómo eliges qué resuelve mayor valor de usuario.' },
      { key: 'collab', label: 'Colaboración abierta', weightPct: 15, focus: 'Escucha activa ante pistas del entrevistador.' },
    ];
  }
  if (/(goldman|jpmorgan|jp morgan|morgan stanley|citigroup|barclays|point72|citadel|imc|drw|aqr|jane street)/.test(c)) {
    return [
      { key: 'quant', label: 'Rigor cuantitativo', weightPct: 35, focus: 'Exactitud numérica, supuestos explícitos y sensibilidad.' },
      { key: 'market', label: 'Criterio comercial / mercado', weightPct: 30, focus: 'Tesis clara conectada a riesgos y catalizadores reales.' },
      { key: 'pressure', label: 'Claridad bajo presión', weightPct: 20, focus: 'Respuestas directas sin rodeos y defensa lógica.' },
      { key: 'fit', label: 'Ética y trabajo en equipo', weightPct: 15, focus: 'Atención al detalle, integridad y comunicación ejecutiva.' },
    ];
  }
  if (/(mckinsey|bcg|boston consulting|bain|deloitte|pwc|kpmg|\bey\b|accenture)/.test(c) || format === 'case') {
    return [
      { key: 'mece', label: 'Estructuración MECE', weightPct: 35, focus: 'Hipótesis inicial clara y árbol lógico sin solapamientos.' },
      { key: 'quant', label: 'Matemática de negocio', weightPct: 25, focus: 'Estimaciones rápidas, porcentajes y verificación de orden de magnitud.' },
      { key: 'judgment', label: 'Juicio ejecutivo y trade-offs', weightPct: 25, focus: 'Priorización práctica considerando recursos y riesgos.' },
      { key: 'synthesis', label: 'Síntesis final', weightPct: 15, focus: 'Recomendación accionable en 30 segundos al cierre.' },
    ];
  }
  return [
    { key: 'structure', label: 'Estructura y claridad', weightPct: 30, focus: 'Contexto breve, acción propia y resultado cuantificable (STAR).' },
    { key: 'depth', label: 'Dominio del puesto', weightPct: 35, focus: 'Aplicación práctica de tus habilidades a ' + (roleTitle || 'el rol') + '.' },
    { key: 'problem', label: 'Resolución de problemas', weightPct: 20, focus: 'Preguntas aclaratorias, supuestos y evaluación de riesgos.' },
    { key: 'motivation', label: 'Motivación y aprendizaje', weightPct: 15, focus: 'Interés genuino en el equipo y disposición a iterar.' },
  ];
}

export function buildInterviewReportMarkdown(session: {
  company: string;
  roleTitle: string;
  score: number;
  readinessLevel?: string;
  durationSeconds?: number;
  feedbackSummary: string;
  competencyScores?: InterviewCompetencyScore[];
  strengths: string[];
  weaknesses?: string[];
  improvements: string[];
  recommendedExercises?: string[];
  answerCitations?: Array<{ quote: string; assessment: string; betterApproach: string }>;
}): string {
  const lines: string[] = [
    `# Reporte de Entrevista — ${session.company}`,
    `**Puesto:** ${session.roleTitle}`,
    `**Puntuación global:** ${session.score}/100`,
  ];
  if (typeof session.durationSeconds === 'number') {
    lines.push(
      `**Duración:** ${Math.floor(session.durationSeconds / 60)}m ${session.durationSeconds % 60}s`,
    );
  }
  lines.push('', '## Resumen', session.feedbackSummary);

  if (session.competencyScores?.length) {
    lines.push('', '## Competencias');
    for (const c of session.competencyScores) {
      lines.push(`- **${c.label} (${c.score}/100):** ${c.comment}`);
    }
  }
  if (session.strengths.length) {
    lines.push('', '## Fortalezas');
    for (const s of session.strengths) lines.push(`- ${s}`);
  }
  const gaps = session.weaknesses?.length ? session.weaknesses : session.improvements;
  if (gaps.length) {
    lines.push('', '## Áreas de mejora');
    for (const g of gaps) lines.push(`- ${g}`);
  }
  if (session.answerCitations?.length) {
    lines.push('', '## Análisis de respuestas');
    for (const cit of session.answerCitations) {
      lines.push(`> "${cit.quote}"`, `- **Diagnóstico:** ${cit.assessment}`, `- **Enfoque más sólido:** ${cit.betterApproach}`, '');
    }
  }
  if (session.recommendedExercises?.length) {
    lines.push('', '## Ejercicios recomendados');
    for (const ex of session.recommendedExercises) lines.push(`- ${ex}`);
  }
  return lines.join('\n').trim() + '\n';
}
