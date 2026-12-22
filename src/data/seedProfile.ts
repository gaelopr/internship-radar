import type {
  CareerDna,
  CvVersion,
  OpportunityAlert,
  SkillLearningPlan,
  TrackedApplication,
} from '../types/radar';

export const DEFAULT_CAREER_DNA: CareerDna = {
  uid: 'demo-user',
  fullName: 'Sofía Ramírez',
  headline: 'Estudiante de Ingeniería en Computación · Full-Stack & Data',
  birthYear: 2004,
  residenceCountry: 'Mexico',
  workAuthorizedCountries: ['Mexico'],
  contact: {
    email: 'sofia.ramirez.dev@example.edu',
    phone: '+52 55 0192 4400',
    location: 'Ciudad de México, Mexico',
    linkedin: 'linkedin.com/in/sofia-ramirez-cs',
    github: 'github.com/sofiaramirez-dev',
    portfolio: '',
    website: '',
  },
  education: [
    {
      id: 'edu_1',
      institution: 'Tecnológico Nacional / Universidad Pública',
      degree: 'Ingeniería en Ciencias de la Computación',
      level: 'undergraduate',
      field: 'Computer Science',
      startYear: '2023',
      endYear: '2027',
      current: true,
    },
  ],
  experience: [
    {
      id: 'exp_1',
      role: 'Ayudante de Laboratorio de Estructuras de Datos',
      organization: 'Facultad de Ingeniería',
      durationMonths: 6,
      summary: 'Asesoría semanal a 35 estudiantes en Python, algoritmos y depuración con Git.',
    },
  ],
  projects: [
    {
      id: 'proj_1',
      name: 'Buscador de Rutas Académicas',
      description: 'Aplicación web en React y TypeScript para planificar materias y prerrequisitos de carrera.',
      technologies: ['React', 'TypeScript', 'SQL'],
      url: '',
    },
    {
      id: 'proj_2',
      name: 'Pipeline de Datos Climáticos Abiertos',
      description: 'Limpieza y análisis exploratorio en Python con datasets públicos meteorológicos.',
      technologies: ['Python', 'SQL', 'Data Analysis'],
      url: '',
    },
  ],
  certifications: [
    {
      id: 'cert_1',
      name: 'Responsive Web Design & Algorithms',
      issuer: 'freeCodeCamp',
      year: '2025',
    },
  ],
  awards: [
    {
      id: 'aw_1',
      title: 'Mención de Excelencia Académica en Programación Competitiva Universitaria',
      issuer: 'Facultad de Ingeniería',
      year: '2025',
      description: 'Top 10% de cohorte en concurso interno de algoritmos.',
    },
  ],
  publications: [],
  extracurriculars: [
    {
      id: 'ext_1',
      role: 'Mentora de Taller Python para Primer Ingreso',
      organization: 'Capítulo Estudiantil ACM / IEEE',
      period: '2024–2025',
      description: 'Organización de sesiones semanales de fundamentos de programación y Git.',
    },
  ],
  skills: [
    'TypeScript',
    'React',
    'Python',
    'Git',
    'SQL',
    'APIs',
    'Data Analysis',
    'Documentation',
  ],
  languages: [
    { language: 'Spanish', level: 'Native' },
    { language: 'English', level: 'C1' },
  ],
  interests: ['Software Engineering', 'Open Source', 'AI', 'Social Impact'],
  modalities: ['remote', 'hybrid'],
  availability: 'Verano 2027 (Tiempo completo) / Semestre remoto parcial',
  targetAreas: ['Software Engineering', 'Data & AI', 'Open Source'],
  importedResumes: [],
};

export const DEMO_SEED_APPLICATIONS: TrackedApplication[] = [
  {
    id: 'app_gsoc_demo',
    uid: 'demo-user',
    opportunityId: 'prog_gsoc',
    title: 'Google Summer of Code (GSoC) — Open Source Contributor',
    company: 'Google Open Source',
    source: 'Google Summer of Code Portal',
    sourceUrl: 'https://summerofcode.withgoogle.com/',
    status: 'Preparing',
    deadline: '2027-04-01',
    contact: 'Mentoring Org Mailing List',
    documentsUsed: ['CV Técnico ATS v1', 'Propuesta de proyecto GSoC'],
    nextAction: 'Enviar primer pull request de prueba a la organización elegida',
    notes: 'Revisar guía de contribuciones y elegir 2 organizaciones prioritarias.',
    copilotApproved: true,
    matchScore: 89,
  },
  {
    id: 'app_outreachy_demo',
    uid: 'demo-user',
    opportunityId: 'prog_outreachy',
    title: 'Outreachy Remote Internship — Open Source & Open Science',
    company: 'Outreachy (Software Freedom Conservancy)',
    source: 'Outreachy Official Portal',
    sourceUrl: 'https://www.outreachy.org/',
    status: 'Researching',
    deadline: '2027-02-28',
    contact: 'Outreachy Coordinators',
    documentsUsed: ['CV General v1'],
    nextAction: 'Completar ensayo inicial de elegibilidad y disponibilidad',
    notes: 'Requiere 30h/semana durante 12 semanas.',
    copilotApproved: false,
    matchScore: 86,
  },
];

export const DEMO_SEED_CV_VERSIONS: CvVersion[] = [
  {
    id: 'cv_ats_base',
    uid: 'demo-user',
    name: 'CV Técnico Software Intern (Base)',
    targetRole: 'Software Engineering Intern',
    template: 'ats-classic',
    summary:
      'Estudiante de Ingeniería en Ciencias de la Computación con experiencia práctica en React, TypeScript, Python y SQL, y ayudantía docente en estructuras de datos.',
    highlights: [
      'Asesoría técnica a 35 estudiantes en Python, algoritmos y control de versiones con Git durante 6 meses.',
      'Desarrollo de aplicación web en React y TypeScript para planificación de prerrequisitos académicos.',
      'Implementación de pipeline en Python y SQL para limpieza y análisis de datos climáticos abiertos.',
    ],
    selectedSkills: ['TypeScript', 'React', 'Python', 'Git', 'SQL', 'APIs'],
    atsScore: 88,
    atsNotes: [
      'Estructura compatible con sistemas ATS: secciones claras y sin gráficos complejos.',
      'Cuantifica métricas adicionales en proyectos personales si están verificadas (ej. cobertura de pruebas).',
    ],
  },
];

export const DEMO_SEED_ALERTS: OpportunityAlert[] = [
  {
    id: 'alert_remote_swe',
    uid: 'demo-user',
    name: 'Internships Remotos en Software & Open Source',
    countries: ['Global', 'Mexico', 'United States'],
    industries: ['Software Engineering', 'Open Source'],
    companies: [],
    roleTypes: ['internship', 'remote-internship', 'fellowship'],
    modalities: ['remote', 'hybrid'],
    paidOnly: true,
    deadlineWithinDays: 120,
    active: true,
  },
];

export const DEMO_SEED_SKILL_PLANS: SkillLearningPlan[] = [
  {
    id: 'plan_swe_2027',
    uid: 'demo-user',
    targetRole: 'Remote Software Engineering Intern / Fellowship',
    missingSkills: ['Docker', 'Automated Testing', 'CI/CD'],
    recommendedProjects: [
      'Contenerizar el Buscador de Rutas Académicas con Docker y pruebas automatizadas en GitHub Actions',
    ],
    recommendedCertifications: ['Linux Foundation Open Source Fundamentals'],
    tasks: [
      { id: 't1', title: 'Añadir suite de pruebas unitarias a proyecto en TypeScript', week: 1, completed: true },
      { id: 't2', title: 'Configurar Dockerfile y flujo básico de CI en GitHub Actions', week: 2, completed: false },
      { id: 't3', title: 'Realizar primera contribución documentada en un repositorio open source', week: 3, completed: false },
    ],
  },
];
