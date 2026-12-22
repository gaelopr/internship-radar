export type PlanTier = 'free' | 'plus' | 'pro' | 'university';

export type OpportunityCategory =
  | 'internship'
  | 'remote-internship'
  | 'entry-level'
  | 'research'
  | 'fellowship'
  | 'scholarship'
  | 'student-program'
  | 'competition';

export type Modality = 'remote' | 'hybrid' | 'onsite';

export type CompensationType = 'paid' | 'stipend' | 'unpaid' | 'unspecified';

export type EducationLevel =
  | 'high-school'
  | 'undergraduate'
  | 'graduate'
  | 'phd'
  | 'recent-grad'
  | 'any';

export type TriState = 'yes' | 'no' | 'unknown';

export interface Opportunity {
  id: string;
  title: string;
  company: string;
  category: OpportunityCategory;
  country: string;
  city?: string;
  modality: Modality;
  compensationType: CompensationType;
  compensationText: string;
  educationLevel: EducationLevel;
  area: string;
  minExperienceYears: number | null;
  internationalEligible: TriState;
  sponsorship: TriState;
  languages: string[];
  duration: string;
  minAge: number | null;
  requiredSkills: string[];
  preferredSkills: string[];
  specificRequirements: string[];
  description: string;
  source: string;
  sourceUrl: string;
  publishedAt: string | null;
  verifiedAt: string;
  deadline: string | null;
  availabilityStatus: 'active' | 'closing-soon' | 'expired' | 'unverified';
  globalRank?: number;
}

export interface EducationItem {
  id: string;
  institution: string;
  degree: string;
  level: EducationLevel;
  field: string;
  startYear: string;
  endYear: string;
  current: boolean;
}

export interface ExperienceItem {
  id: string;
  role: string;
  organization: string;
  durationMonths: number;
  summary: string;
}

export interface ProjectItem {
  id: string;
  name: string;
  description: string;
  technologies: string[];
  url?: string;
}

export interface CertificationItem {
  id: string;
  name: string;
  issuer: string;
  year: string;
}

export interface LanguageItem {
  language: string;
  level: 'Native' | 'C2' | 'C1' | 'B2' | 'B1' | 'A2' | 'A1';
}

export interface MasterContactInfo {
  email?: string;
  phone?: string;
  location?: string;
  linkedin?: string;
  github?: string;
  portfolio?: string;
  website?: string;
}

export interface AwardItem {
  id: string;
  title: string;
  issuer: string;
  year: string;
  description?: string;
}

export interface PublicationItem {
  id: string;
  title: string;
  venue: string;
  year: string;
  url?: string;
}

export interface ExtracurricularItem {
  id: string;
  role: string;
  organization: string;
  period: string;
  description: string;
}

export interface ImportedResumeRecord {
  id: string;
  fileName: string;
  importedAt: string;
  sourceType: 'pdf' | 'docx' | 'text';
  summaryNote: string;
}

export interface CareerDna {
  uid: string;
  fullName: string;
  headline: string;
  birthYear?: number;
  residenceCountry: string;
  workAuthorizedCountries: string[];
  contact?: MasterContactInfo;
  education: EducationItem[];
  experience: ExperienceItem[];
  projects: ProjectItem[];
  certifications: CertificationItem[];
  awards?: AwardItem[];
  publications?: PublicationItem[];
  extracurriculars?: ExtracurricularItem[];
  skills: string[];
  languages: LanguageItem[];
  interests: string[];
  modalities: Modality[];
  availability: string;
  targetAreas: string[];
  importedResumes?: ImportedResumeRecord[];
  updatedAt?: string;
}

export type EligibilityStatus =
  | 'Cumple'
  | 'No cumple'
  | 'Necesita verificación'
  | 'Información no disponible';

export interface EligibilityCriterion {
  key: string;
  label: string;
  status: EligibilityStatus;
  reason: string;
}

export interface EligibilityReport {
  overall: 'eligible' | 'ineligible' | 'needs-verification';
  summaryLabel: string;
  criteria: EligibilityCriterion[];
  counts: {
    cumple: number;
    noCumple: number;
    verifica: number;
    noDisponible: number;
  };
}

export interface MatchFactor {
  key: string;
  label: string;
  score: number;
  maxScore: number;
  detail: string;
}

export interface MatchScoreReport {
  score: number;
  factors: MatchFactor[];
  disclaimer: string;
}

export type ApplicationStatus =
  | 'Saved'
  | 'Researching'
  | 'Preparing'
  | 'Ready to apply'
  | 'Applied'
  | 'Assessment'
  | 'Interview'
  | 'Offer'
  | 'Rejected'
  | 'Withdrawn';

export const APPLICATION_STATUSES: ApplicationStatus[] = [
  'Saved',
  'Researching',
  'Preparing',
  'Ready to apply',
  'Applied',
  'Assessment',
  'Interview',
  'Offer',
  'Rejected',
  'Withdrawn',
];

export interface TrackedApplication {
  id: string;
  uid: string;
  opportunityId: string;
  title: string;
  company: string;
  source: string;
  sourceUrl: string;
  status: ApplicationStatus;
  appliedDate?: string;
  deadline?: string;
  contact?: string;
  documentsUsed: string[];
  nextAction?: string;
  notes?: string;
  linkedCvVersionId?: string;
  followUpDate?: string;
  copilotApproved: boolean;
  matchScore: number;
  createdAt?: string;
  updatedAt?: string;
}

export type CvTemplateId =
  | 'ats-classic'
  | 'modern-editorial'
  | 'academic-research'
  | 'harvard-executive'
  | 'silicon-tech'
  | 'swiss-minimalist'
  | 'european-europass'
  | 'compact-one-page'
  | 'startup-product'
  | 'finance-ib'
  | 'consulting-mbb'
  | 'data-science-lab';

export type CvSectionKey =
  | 'summary'
  | 'experience'
  | 'education'
  | 'projects'
  | 'skills'
  | 'certifications'
  | 'awards'
  | 'publications'
  | 'extracurriculars'
  | 'languages'
  | 'custom';

export type CvPageSize = 'letter' | 'a4';
export type CvFontPreset = 'sans-clean' | 'serif-executive' | 'mono-tech' | 'editorial-mix';
export type CvMarginSize = 'compact' | 'standard' | 'spacious';
export type CvLineSpacing = 'tight' | 'balanced' | 'relaxed';

export type CvWritingStyle =
  | 'quantified-impact'
  | 'concise-executive'
  | 'technical-engineering'
  | 'academic-research'
  | 'leadership-initiative'
  | 'product-oriented'
  | 'analytical-data'
  | 'star-condensed'
  | 'early-career-potential';

export interface CustomCvSection {
  id: string;
  title: string;
  items: string[];
}

export interface CvDocumentSnapshot {
  fullName?: string;
  headline?: string;
  contact?: MasterContactInfo;
  education?: EducationItem[];
  projects?: ProjectItem[];
  certifications?: CertificationItem[];
  awards?: AwardItem[];
  publications?: PublicationItem[];
  extracurriculars?: ExtracurricularItem[];
  languages?: LanguageItem[];
}

export interface CvVersion {
  id: string;
  uid: string;
  name: string;
  targetRole: string;
  template: CvTemplateId;
  summary: string;
  highlights: string[];
  selectedSkills: string[];
  atsScore: number;
  atsNotes: string[];
  sectionOrder?: CvSectionKey[];
  hiddenSections?: CvSectionKey[];
  customSections?: CustomCvSection[];
  archived?: boolean;
  pageSize?: CvPageSize;
  targetPages?: 1 | 2;
  fontPreset?: CvFontPreset;
  marginSize?: CvMarginSize;
  lineSpacing?: CvLineSpacing;
  accentColor?: string;
  targetOpportunityId?: string;
  targetCompany?: string;
  customJobDescription?: string;
  lastTailoredAt?: string;
  documentSnapshot?: CvDocumentSnapshot;
  createdAt?: string;
  updatedAt?: string;
}

export interface OpportunityAlert {
  id: string;
  uid: string;
  name: string;
  countries: string[];
  industries: string[];
  companies: string[];
  roleTypes: OpportunityCategory[];
  modalities: Modality[];
  paidOnly: boolean;
  deadlineWithinDays: number;
  active: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface LearningTask {
  id: string;
  title: string;
  week: number;
  completed: boolean;
}

export interface SkillLearningPlan {
  id: string;
  uid: string;
  targetRole: string;
  opportunityId?: string;
  missingSkills: string[];
  recommendedProjects: string[];
  recommendedCertifications: string[];
  tasks: LearningTask[];
  createdAt?: string;
  updatedAt?: string;
}

export type InterviewFormat =
  | 'recruiter-screen'
  | 'behavioral'
  | 'technical'
  | 'hiring-manager'
  | 'case'
  | 'system-design'
  | 'coding'
  | 'portfolio-review'
  | 'sales-roleplay'
  | 'research-discussion'
  | 'mixed';

export type AssessmentDomain =
  | 'coding'
  | 'finance-sheet'
  | 'case-strategy'
  | 'design-critique'
  | 'sales-roleplay'
  | 'research-design';

export interface InterviewTranscriptTurn {
  id: string;
  speaker: 'interviewer' | 'candidate' | 'system';
  text: string;
  timestampSec: number;
  stage?: string;
}

export interface InterviewCompetencyScore {
  key: string;
  label: string;
  score: number;
  comment: string;
}

export interface InterviewAnswerCitation {
  quote: string;
  assessment: string;
  betterApproach: string;
}

export interface InterviewBrief {
  company: string;
  roleTitle: string;
  department: string;
  seniority: string;
  country: string;
  recommendedFormat: InterviewFormat;
  formatLabel: string;
  assessmentDomain: AssessmentDomain;
  stages: string[];
  verifiedCompanyFacts: Array<{ title: string; detail: string; source?: string }>;
  industryPractices: string[];
  simulationFocus: string[];
  groundingNotice: string;
}

export interface HandsOnAssessmentTask {
  id: string;
  domain: AssessmentDomain;
  title: string;
  company: string;
  roleTitle: string;
  timeLimitMinutes: number;
  difficulty?: 'easy' | 'medium' | 'hard';
  companyStyles?: string[];
  categoryLabel?: string;
  expectedComplexity?: string;
  constraints?: string[];
  examples?: Array<{
    input: string;
    output: string;
    explanation?: string;
  }>;
  hints?: string[];
  referenceSolution?: string;
  scenario: string;
  instructions: string[];
  evaluationCriteria: string[];
  starterCode?: string;
  testCases?: Array<{
    id: string;
    label: string;
    expression: string;
    expectedJson: string;
  }>;
  spreadsheetRows?: Array<{
    id: string;
    metric: string;
    year1: number;
    year2: number;
    year3: number;
    unit: string;
    editable?: boolean;
  }>;
  structuredPrompts?: Array<{
    id: string;
    label: string;
    placeholder: string;
  }>;
}

export interface HandsOnAssessmentFeedback {
  score: number;
  summary: string;
  strengths: string[];
  improvements: string[];
  rubricBreakdown: InterviewCompetencyScore[];
  betterApproach: string;
}

export interface InterviewPracticeSession {
  id: string;
  uid: string;
  roleTitle: string;
  company: string;
  category: 'technical' | 'behavioral' | 'mixed';
  question: string;
  userAnswer: string;
  feedbackSummary: string;
  strengths: string[];
  improvements: string[];
  score: number;
  createdAt?: string;
  mode?: 'live-voice' | 'turn-voice' | 'text' | 'assessment';
  format?: InterviewFormat;
  durationSeconds?: number;
  competencyScores?: InterviewCompetencyScore[];
  weaknesses?: string[];
  answerCitations?: InterviewAnswerCitation[];
  recommendedExercises?: string[];
  readinessLevel?: 'high' | 'moderate' | 'developing';
  transcript?: InterviewTranscriptTurn[];
  assessmentDomain?: AssessmentDomain;
}

export interface CopilotPackage {
  requirementsAnalysis: Array<{ requirement: string; status: string; note: string }>;
  improvementRecommendations: string[];
  tailoredSummary: string;
  tailoredHighlights: string[];
  coverLetter: string;
  initialAnswers: Array<{ question: string; draftAnswer: string }>;
  requiredDocuments: string[];
  companyResearchChecklist: string[];
}

export type SalaryRangeFilter =
  | 'all'
  | 'up-to-1500'
  | '1500-3000'
  | '3000-5000'
  | '5000-plus';

export type RelocationSubsidyFilter =
  | 'all'
  | 'any-physical'
  | 'high'
  | 'remote-stipend';

export interface OpportunityFilters {
  query: string;
  category: OpportunityCategory | 'all';
  country: string;
  modality: Modality | 'all';
  compensation: CompensationType | 'all';
  salaryRange?: SalaryRangeFilter;
  relocationSubsidy?: RelocationSubsidyFilter;
  deadlineWindow: 'all' | '7d' | '30d' | '90d';
  educationLevel: EducationLevel | 'all';
  area: string;
  maxExperience: 'all' | '0' | '1' | '2';
  internationalOnly: boolean;
  sponsorshipOnly: boolean;
  language: string;
  duration: string;
  sector?: string;
  term?: string;
  watchedOnly?: boolean;
}
