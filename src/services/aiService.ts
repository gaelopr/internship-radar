import type {
  AssessmentDomain,
  CareerDna,
  CopilotPackage,
  HandsOnAssessmentFeedback,
  InterviewAnswerCitation,
  InterviewBrief,
  InterviewCompetencyScore,
  InterviewFormat,
  InterviewTranscriptTurn,
  Opportunity,
} from '../types/radar';
import {
  buildLocalInterviewBrief,
  normalizeCompetencyScores,
} from '../utils/interviewEngine';
import { getAuthBearerHeaders } from './commercialService';

async function postJsonAuth(url: string, body: unknown): Promise<Response> {
  const headers = await getAuthBearerHeaders();
  return fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });
}

export async function fetchDiscoveredOpportunities(forceRefresh = false): Promise<{
  opportunities: Opportunity[];
  sourcesChecked: string[];
  lastUpdatedAt?: string;
  nextRefreshAt?: string;
  stale?: boolean;
}> {
  const url = forceRefresh
    ? '/api/opportunities/discover?refresh=1'
    : '/api/opportunities/discover';
  const res = await fetch(url);
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'No se pudieron cargar las oportunidades.');
  }
  return data;
}

export async function runGroundedWebSearch(query: string, country: string): Promise<{
  summary: string;
  groundedLinks: Array<{ uri: string; title?: string }>;
  verifiedAt: string;
}> {
  const res = await postJsonAuth('/api/opportunities/web-search', { query, country });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'La búsqueda web verificada falló.');
  }
  return data;
}

export async function generateCopilotPackage(
  dna: CareerDna,
  opportunity: Opportunity,
  language: 'es' | 'en',
): Promise<CopilotPackage> {
  const res = await postJsonAuth('/api/ai/copilot', { dna, opportunity, language });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Error al generar paquete de aplicación.');
  }
  return data;
}

export async function adaptCvForRole(
  dna: CareerDna,
  targetRole: string,
  language: 'es' | 'en',
  opportunityContext?: {
    title: string;
    company: string;
    requiredSkills: string[];
    description: string;
  },
): Promise<{
  tailoredSummary: string;
  tailoredHighlights: string[];
  recommendedSkillsOrder: string[];
  atsNotes: string[];
}> {
  const res = await postJsonAuth('/api/ai/cv-adapt', { dna, targetRole, language, opportunityContext });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Error al adaptar el CV.');
  }
  return data;
}

export async function generateAiSkillPlan(
  dna: CareerDna,
  targetRole: string,
  missingSkills: string[],
  language: 'es' | 'en',
): Promise<{
  recommendedProjects: string[];
  recommendedCertifications: string[];
  tasks: Array<{ title: string; week: number }>;
}> {
  const res = await postJsonAuth('/api/ai/skill-plan', { dna, targetRole, missingSkills, language });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Error al generar plan de aprendizaje.');
  }
  return data;
}

export async function fetchInterviewQuestions(params: {
  roleTitle: string;
  company: string;
  category: 'technical' | 'behavioral' | 'mixed';
  dna: CareerDna;
  language: 'es' | 'en';
}): Promise<{
  questions: Array<{ question: string; focusArea: string; type: string }>;
}> {
  const res = await postJsonAuth('/api/ai/interview', { mode: 'questions', ...params });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Error al generar preguntas de entrevista.');
  }
  return data;
}

export async function evaluateInterviewAnswer(params: {
  roleTitle: string;
  company: string;
  category: 'technical' | 'behavioral' | 'mixed';
  question: string;
  userAnswer: string;
  language: 'es' | 'en';
}): Promise<{
  score: number;
  feedbackSummary: string;
  strengths: string[];
  improvements: string[];
}> {
  const res = await postJsonAuth('/api/ai/interview', { mode: 'evaluate', ...params });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Error al evaluar respuesta.');
  }
  return data;
}

export async function fetchInterviewBrief(params: {
  roleTitle: string;
  company: string;
  opportunity?: Opportunity | null;
  dna?: CareerDna | null;
  language: 'es' | 'en';
}): Promise<InterviewBrief> {
  const localBrief = buildLocalInterviewBrief({
    roleTitle: params.roleTitle,
    company: params.company,
    opportunity: params.opportunity,
    dna: params.dna,
  });

  try {
    const res = await postJsonAuth('/api/ai/interview-brief', {
      roleTitle: params.roleTitle,
      company: params.company,
      area: params.opportunity?.area || localBrief.department,
      country: params.opportunity?.country || 'Global',
      requiredSkills: params.opportunity?.requiredSkills ?? [],
      description: params.opportunity?.description ?? '',
      dna: params.dna,
      language: params.language,
    });
    if (!res.ok) {
      return localBrief;
    }
    const data = (await res.json()) as Partial<InterviewBrief>;
    return {
      ...localBrief,
      stages:
        Array.isArray(data.stages) && data.stages.length > 0
          ? data.stages
          : localBrief.stages,
      verifiedCompanyFacts:
        Array.isArray(data.verifiedCompanyFacts) && data.verifiedCompanyFacts.length > 0
          ? data.verifiedCompanyFacts
          : localBrief.verifiedCompanyFacts,
      industryPractices:
        Array.isArray(data.industryPractices) && data.industryPractices.length > 0
          ? data.industryPractices
          : localBrief.industryPractices,
      simulationFocus:
        Array.isArray(data.simulationFocus) && data.simulationFocus.length > 0
          ? data.simulationFocus
          : localBrief.simulationFocus,
    };
  } catch {
    return localBrief;
  }
}

export async function runInterviewTurn(params: {
  roleTitle: string;
  company: string;
  format: InterviewFormat;
  currentStage: string;
  stages: string[];
  dna?: CareerDna | null;
  userMessage: string;
  history: Array<{ speaker: 'interviewer' | 'candidate' | 'system'; text: string }>;
  language: 'es' | 'en';
  strictness?: string;
  interviewerName?: string;
  interviewerTitle?: string;
}): Promise<{
  interviewerReply: string;
  followUpReason?: string;
  shouldAdvanceStage: boolean;
  interviewComplete: boolean;
}> {
  const res = await postJsonAuth('/api/ai/interview-turn', params);
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'No se pudo procesar el turno de entrevista.');
  }
  return data;
}

export async function runVoiceInterviewTurn(params: {
  roleTitle: string;
  company: string;
  format: InterviewFormat;
  currentStage: string;
  stages: string[];
  dna?: CareerDna | null;
  audioBase64?: string;
  mimeType?: string;
  userMessage?: string;
  history: Array<{ speaker: 'interviewer' | 'candidate' | 'system'; text: string }>;
  language: 'es' | 'en';
}): Promise<{
  userTranscript: string;
  interviewerReply: string;
  followUpReason?: string;
  shouldAdvanceStage: boolean;
  interviewComplete: boolean;
  audioWavBase64: string | null;
}> {
  const res = await postJsonAuth('/api/ai/interview-voice-turn', params);
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'No se pudo procesar el turno de voz.');
  }
  return data;
}

export async function synthesizeInterviewSpeech(params: {
  text: string;
  language: 'es' | 'en';
}): Promise<{ audioWavBase64: string | null }> {
  const res = await postJsonAuth('/api/ai/interview-tts', params);
  if (!res.ok) {
    return { audioWavBase64: null };
  }
  return res.json();
}

export async function evaluateFullInterview(params: {
  roleTitle: string;
  company: string;
  format: InterviewFormat;
  durationSeconds: number;
  transcript: InterviewTranscriptTurn[];
  language: 'es' | 'en';
}): Promise<{
  score: number;
  readinessLevel: 'high' | 'moderate' | 'developing';
  feedbackSummary: string;
  strengths: string[];
  weaknesses: string[];
  improvements: string[];
  competencyScores: InterviewCompetencyScore[];
  answerCitations: InterviewAnswerCitation[];
  recommendedExercises: string[];
}> {
  const res = await postJsonAuth('/api/ai/interview-evaluate', params);
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Error al evaluar la entrevista completa.');
  }
  const score = Math.max(0, Math.min(100, Math.round(Number(data.score) || 70)));
  const readiness: 'high' | 'moderate' | 'developing' =
    data.readinessLevel === 'high' || score >= 80
      ? 'high'
      : data.readinessLevel === 'developing' || score < 60
        ? 'developing'
        : 'moderate';
  return {
    score,
    readinessLevel: readiness,
    feedbackSummary: String(data.feedbackSummary || ''),
    strengths: Array.isArray(data.strengths) ? data.strengths : [],
    weaknesses: Array.isArray(data.weaknesses) ? data.weaknesses : [],
    improvements: Array.isArray(data.improvements) ? data.improvements : [],
    competencyScores: normalizeCompetencyScores(data.competencyScores),
    answerCitations: Array.isArray(data.answerCitations) ? data.answerCitations : [],
    recommendedExercises: Array.isArray(data.recommendedExercises) ? data.recommendedExercises : [],
  };
}

export async function evaluateHandsOnAssessment(params: {
  roleTitle: string;
  company: string;
  domain: AssessmentDomain;
  title: string;
  scenario: string;
  submissionText: string;
  testSummary?: string;
  language: 'es' | 'en';
}): Promise<HandsOnAssessmentFeedback> {
  const res = await postJsonAuth('/api/ai/assessment-evaluate', params);
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Error al evaluar la práctica aplicada.');
  }
  return {
    score: Math.max(0, Math.min(100, Math.round(Number(data.score) || 72))),
    summary: String(data.summary || ''),
    strengths: Array.isArray(data.strengths) ? data.strengths : [],
    improvements: Array.isArray(data.improvements) ? data.improvements : [],
    rubricBreakdown: normalizeCompetencyScores(data.rubricBreakdown),
    betterApproach: String(data.betterApproach || ''),
  };
}

export async function importParseResumeFile(params: {
  fileName: string;
  mimeType: string;
  fileBase64?: string;
  rawText?: string;
}): Promise<{
  parsed: import('../utils/resumeParser').ParsedResumeData;
  sourceType: 'pdf' | 'docx' | 'text';
  extractionSource: string;
}> {
  const res = await postJsonAuth('/api/cv/import-parse', params);
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'No se pudo procesar el archivo de CV.');
  }
  return data;
}

export async function parseExternalJobUrl(url: string): Promise<{
  title: string;
  company: string;
  description: string;
  extractedSkills: string[];
}> {
  const res = await postJsonAuth('/api/jobs/parse-url', { url });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'No se pudo leer la descripción desde la URL.');
  }
  return data;
}

export async function optimizeCvBulletWithAi(params: {
  bullet: string;
  style: string;
  targetRole: string;
  userMetricContext?: string;
  dna: CareerDna;
  language: 'es' | 'en';
}): Promise<{
  improvedBullet: string;
  rationale: string;
  needsMetricClarification: boolean;
  clarificationPrompt: string;
}> {
  const res = await postJsonAuth('/api/ai/cv-bullet-optimize', params);
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Error al optimizar el logro.');
  }
  return data;
}

export async function generateCvSummariesWithAi(params: {
  dna: CareerDna;
  targetRole: string;
  language: 'es' | 'en';
}): Promise<{ variations: Array<{ label: string; text: string }> }> {
  const res = await postJsonAuth('/api/ai/cv-summary-generate', params);
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'No se pudieron generar variantes de resumen.');
  }
  return data;
}

export async function tailorCvWithAi(params: {
  dna: CareerDna;
  targetRole: string;
  jobDescription: string;
  requiredSkills: string[];
  language: 'es' | 'en';
}): Promise<{
  tailoredSummary: string;
  tailoredHighlights: string[];
  recommendedSkillsOrder: string[];
  atsNotes: string[];
}> {
  const res = await postJsonAuth('/api/ai/cv-tailor', params);
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Error al adaptar el CV para la vacante.');
  }
  return data;
}

export async function lookupRecruiterContacts(params: {
  company: string;
  roleTitle?: string;
  sourceUrl?: string;
  domain?: string;
  contactName?: string;
  useWebSearch?: boolean;
  language: 'es' | 'en';
}): Promise<import('../utils/contactLookup').ContactLookupResult> {
  const res = await postJsonAuth('/api/contacts/lookup', params);
  const data = await res.json();
  if (!res.ok) {
    throw new Error(
      data.error ||
        (params.language === 'en'
          ? 'Could not look up recruiter contacts.'
          : 'No se pudieron buscar contactos de reclutamiento.'),
    );
  }
  return data;
}


