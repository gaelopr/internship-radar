import test from 'node:test';
import assert from 'node:assert/strict';
import type {
  CareerDna,
  CvVersion,
  Opportunity,
  OpportunityFilters,
  TrackedApplication,
} from '../types/radar';
import { evaluateEligibility } from './eligibilityEngine';
import {
  buildOutreachSequences,
  buildSequenceMailtoUrl,
  computeNextFollowUpDate,
  parseOutreachLogFromNotes,
  serializeOutreachLogIntoNotes,
} from './outreachSequences';
import {
  buildDailyTopMatchesDigest,
  detectNewWatchedCompanyRoles,
} from './pwaAndDigest';
import {
  computePaddleSignatureValid,
  evaluateQuotaConsumption,
  extractPaddleTimestamp,
  getPlanDefinition,
  parsePayPalCustomId,
  resolvePaddleApiBase,
  resolvePayPalApiBase,
  resolveSeoRouteMeta,
} from './commercial';
import {
  INITIAL_COMMUNITY_BENCHMARKS,
  aggregateCommunityByCompany,
} from './communityData';
import { generateChromeExtensionBundle } from './chromeExtension';
import { calculateOpportunityMatch } from './matchEngine';
import {
  analyzeLocalSkillGaps,
  filterActiveOpportunities,
  isOpportunityExpired,
} from './opportunityFilter';
import {
  buildCountryCompensationChartData,
  compareOpportunityCompensation,
  resolveCountryBenchmark,
} from './compensationComparator';
import { buildOpportunityComparisonMatrix } from './opportunityComparison';
import {
  canonicalizeCountry,
  classifyEarlyCareerPosting,
  deduplicateOpportunities,
  inferVisaAndInternationalFlags,
  normalizeLocationCountry,
} from './jobAggregator';
import {
  computePipelineAnalytics,
  getFollowUpState,
} from './pipelineAnalytics';
import {
  buildAlertInbox,
  countMatchesForAlert,
} from './alertInbox';
import { getEligibilitySummaryLabel, getStatusLabel, t } from './i18n';
import {
  buildApplicationKitFields,
  buildSuggestedAnswers,
  computeDefaultFollowUpDate,
  detectNewOpportunityIds,
  formatRelativeUpdateTime,
} from './applicationKit';
import {
  isGenericDirectoryListing,
  isInternshipOpportunity,
  mapSimplifySponsorship,
  normalizeCompanyLookupKey,
  parseGoogleCareersHtml,
  parseSimplifyLocation,
  resolveGlobal500Rank,
  transformAmazonJob,
  transformMicrosoftPosition,
  transformSimplifyListing,
} from './specificJobsFeed';
import {
  analyzeCompetencyEvidence,
  analyzeCvAtsCompatibility,
  extractVacancyKeywords,
} from './atsAnalyzer';
import {
  createSlidingWindowLimiter,
  safeJsonParse,
  sanitizeHttpUrl,
  sanitizePlainText,
  sanitizeStringArray,
} from './security';
import {
  buildDashboardAnalytics,
  computeProfileCompleteness,
  computeWeeklyActivityStats,
} from './dashboardMetrics';
import {
  ALL_CV_SECTION_KEYS,
  buildCvPdfSections,
  estimateCvPagination,
  generateCvDocxBlob,
} from './cvPdfHelper';
import {
  CV_TEMPLATES,
  compareCvVersions,
  resolveTemplateMeta,
} from './cvTemplates';
import {
  detectEmptyOrScannedExtract,
  mergeParsedResumeIntoProfile,
  parseResumePlainText,
} from './resumeParser';
import { FORTUNE_GLOBAL_500_OPPORTUNITIES } from '../data/fortuneGlobal500';
import {
  buildInterviewReportMarkdown,
  buildLocalAssessmentTask,
  buildLocalInterviewBrief,
  computeFinanceSheetTotals,
  getCompanyInterviewRubric,
  inferInterviewFormat,
  normalizeCompetencyScores,
} from './interviewEngine';
import {
  buildCalendarIcs,
  buildRecruiterNote,
  inferInternshipSector,
  inferInternshipTerm,
} from './internshipMeta';
import {
  buildApplicationsCsv,
  buildBatchCalendarIcs,
  buildMonthCalendarGrid,
} from './pipelineExports';
import {
  buildTailoredCoverLetter,
  generateCoverLetterDocxBlob,
} from './coverLetter';
import {
  createFilterPreset,
  extractPostedSalaryText,
} from './filterPresets';
import {
  buildFollowUpMailtoUrl,
  buildLinkedInRecruiterSearchUrl,
  classifyMailProviderFromMx,
  estimateContactEmails,
  extractEmailFromContactString,
  extractValidEmailsFromText,
  formatEmailByPattern,
  inferCompanyDomain,
  sanitizeDomain,
  sanitizeEmailAddress,
} from './contactLookup';
import {
  applyOnboardingSurveyToDna,
  buildOnboardingCvVersion,
  createInitialSurveyData,
  validateOnboardingStep,
} from './onboarding';
import {
  ASSESSMENT_CATALOG,
  getInterviewerPersona,
  materializeCatalogTask,
} from './assessmentCatalog';

const sampleDna: CareerDna = {
  uid: 'user_1',
  fullName: 'Valeria Mendoza',
  headline: 'Estudiante de Ingeniería de Software',
  birthYear: 2004,
  residenceCountry: 'Mexico',
  workAuthorizedCountries: ['Mexico'],
  education: [
    {
      id: 'edu1',
      institution: 'UNAM',
      degree: 'B.S. Computer Science',
      level: 'undergraduate',
      field: 'Computer Science',
      startYear: '2022',
      endYear: '2026',
      current: true,
    },
  ],
  experience: [
    {
      id: 'exp1',
      role: 'Teaching Assistant',
      organization: 'UNAM',
      durationMonths: 6,
      summary: 'Algorithms lab support',
    },
  ],
  projects: [
    {
      id: 'p1',
      name: 'Campus Transit Tracker',
      description: 'React + TypeScript web app',
      technologies: ['React', 'TypeScript'],
    },
  ],
  certifications: [],
  skills: ['TypeScript', 'React', 'Python', 'Git', 'SQL'],
  languages: [
    { language: 'Spanish', level: 'Native' },
    { language: 'English', level: 'C1' },
  ],
  interests: ['Software Engineering', 'Open Source'],
  modalities: ['remote', 'hybrid'],
  availability: 'Summer 2027 (Full-time)',
  targetAreas: ['Software Engineering', 'Backend'],
};

const baseOpp: Opportunity = {
  id: 'opp_1',
  title: 'Software Engineering Intern',
  company: 'Outreachy',
  category: 'remote-internship',
  country: 'Global',
  modality: 'remote',
  compensationType: 'stipend',
  compensationText: '$7,000 USD stipend',
  educationLevel: 'undergraduate',
  area: 'Software Engineering',
  minExperienceYears: 0,
  internationalEligible: 'yes',
  sponsorship: 'unknown',
  languages: ['English'],
  duration: '12 weeks',
  minAge: 18,
  requiredSkills: ['TypeScript', 'React', 'Git', 'Python'],
  preferredSkills: ['Docker'],
  specificRequirements: [],
  description: 'Open source remote internship.',
  source: 'Outreachy Official Portal',
  sourceUrl: 'https://www.outreachy.org/',
  publishedAt: '2026-12-01',
  verifiedAt: '2026-12-14',
  deadline: '2027-03-15',
  availabilityStatus: 'active',
};

test('Eligibility Engine never assumes eligibility when info is missing', () => {
  const unknownOpp: Opportunity = {
    ...baseOpp,
    minAge: null,
    sponsorship: 'unknown',
    internationalEligible: 'unknown',
    languages: [],
    requiredSkills: [],
  };
  const report = evaluateEligibility(sampleDna, unknownOpp, 2026);
  const ageCrit = report.criteria.find((c) => c.key === 'age');
  const authCrit = report.criteria.find((c) => c.key === 'work_auth');
  assert.equal(ageCrit?.status, 'Información no disponible');
  assert.equal(authCrit?.status, 'Información no disponible');
});

test('Eligibility Engine marks Cumple when criteria match and No cumple on restriction', () => {
  const report = evaluateEligibility(sampleDna, baseOpp, 2026);
  assert.equal(report.criteria.find((c) => c.key === 'age')?.status, 'Cumple');
  assert.equal(report.criteria.find((c) => c.key === 'education')?.status, 'Cumple');
  assert.equal(report.criteria.find((c) => c.key === 'languages')?.status, 'Cumple');
  assert.equal(report.criteria.find((c) => c.key === 'skills')?.status, 'Cumple');

  const restrictedOpp: Opportunity = {
    ...baseOpp,
    country: 'Germany',
    modality: 'onsite',
    internationalEligible: 'no',
    sponsorship: 'no',
    languages: ['German'],
  };
  const restrictedReport = evaluateEligibility(sampleDna, restrictedOpp, 2026);
  assert.equal(restrictedReport.overall, 'ineligible');
  assert.equal(restrictedReport.criteria.find((c) => c.key === 'location')?.status, 'No cumple');
  assert.equal(restrictedReport.criteria.find((c) => c.key === 'languages')?.status, 'No cumple');
});

test('Opportunity Match score is bounded 0-100 and includes transparent disclaimer', () => {
  const match = calculateOpportunityMatch(sampleDna, baseOpp);
  assert.ok(match.score >= 70 && match.score <= 100);
  assert.ok(match.factors.length === 6);
  assert.match(match.disclaimer, /no estima ni promete/i);
});

test('Filter excludes expired opportunities from active results', () => {
  const expiredOpp: Opportunity = {
    ...baseOpp,
    id: 'opp_expired',
    deadline: '2026-01-10',
  };
  const now = new Date('2026-12-14T12:00:00Z');
  assert.equal(isOpportunityExpired(expiredOpp, now), true);
  assert.equal(isOpportunityExpired(baseOpp, now), false);

  const defaultFilters: OpportunityFilters = {
    query: '',
    category: 'all',
    country: 'all',
    modality: 'all',
    compensation: 'all',
    deadlineWindow: 'all',
    educationLevel: 'all',
    area: 'all',
    maxExperience: 'all',
    internationalOnly: false,
    sponsorshipOnly: false,
    language: 'all',
    duration: 'all',
  };

  const active = filterActiveOpportunities([baseOpp, expiredOpp], defaultFilters, now);
  assert.equal(active.length, 1);
  assert.equal(active[0].id, 'opp_1');
});

test('Skill Gap Analyzer accurately identifies missing skills', () => {
  const gap = analyzeLocalSkillGaps(sampleDna, [baseOpp]);
  assert.deepEqual(
    gap.missingSkills.map((m) => m.skill),
    ['Docker'],
  );
  assert.ok(gap.coveredSkills.includes('TypeScript'));
});

test('Compensation & Relocation comparator estimates country benchmarks and handles country switching', () => {
  const usResearchOpp: Opportunity = {
    ...baseOpp,
    id: 'opp_us_reloc',
    category: 'research',
    country: 'United States',
    modality: 'onsite',
    sponsorship: 'yes',
  };

  const defaultCmp = compareOpportunityCompensation(usResearchOpp, 'Mexico');
  assert.equal(defaultCmp.opportunitySide.countryLabel, 'United States');
  assert.equal(defaultCmp.comparisonSide.countryLabel, 'Mexico');
  assert.equal(defaultCmp.opportunitySide.relocationTier, 'Alto');
  assert.ok((defaultCmp.salaryDeltaPercent ?? 0) > 100);

  const vsGermany = compareOpportunityCompensation(usResearchOpp, 'Mexico', 'Germany');
  assert.equal(vsGermany.comparisonSide.countryLabel, 'Germany');
  assert.equal(vsGermany.comparisonSide.localCurrencyLabel.includes('EUR/mes'), true);

  assert.equal(resolveCountryBenchmark('Estados Unidos').key, 'United States');
});

test('Compensation comparator respects unpaid/competition opportunities without inventing salary', () => {
  const unpaidComp: Opportunity = {
    ...baseOpp,
    id: 'opp_comp',
    category: 'competition',
    compensationType: 'unpaid',
    country: 'Global',
    modality: 'hybrid',
  };

  const result = compareOpportunityCompensation(unpaidComp, 'Spain');
  assert.equal(result.opportunitySide.isUnpaidOrCompetition, true);
  assert.equal(result.opportunitySide.salaryMonthlyUsd, null);
  assert.equal(result.salaryDeltaPercent, null);
});

test('Multi-opportunity comparison matrix compares up to 3 opportunities accurately', () => {
  const altOpp: Opportunity = {
    ...baseOpp,
    id: 'opp_2',
    title: 'Backend Engineering Intern',
    company: 'European Cloud',
    country: 'Germany',
    modality: 'onsite',
    internationalEligible: 'no',
    sponsorship: 'no',
    languages: ['German'],
    requiredSkills: ['Go', 'Kubernetes'],
    preferredSkills: [],
  };

  const matrix = buildOpportunityComparisonMatrix(
    sampleDna,
    [baseOpp, altOpp],
    new Date('2026-12-14T12:00:00Z'),
  );
  assert.equal(matrix.columns.length, 2);
  assert.equal(matrix.highestMatchId, 'opp_1');
  assert.equal(matrix.bestEligibilityId, 'opp_1');
  assert.ok(matrix.columns[0].matchedSkills.includes('TypeScript'));
  assert.deepEqual(matrix.columns[1].missingSkills, ['Go', 'Kubernetes']);
});

test('Country chart dataset computes sorted salary & relocation means with active offer counts', () => {
  const swissOpp: Opportunity = {
    ...baseOpp,
    id: 'opp_ch',
    country: 'Switzerland',
  };
  const data = buildCountryCompensationChartData('internship', [baseOpp, swissOpp]);
  assert.equal(data.length >= 10, true);
  assert.ok(data[0].avgSalaryUsd >= data[1].avgSalaryUsd);
  const switzerland = data.find((d) => d.countryKey === 'Switzerland');
  assert.equal(switzerland?.activeOffersCount, 1);
  assert.ok((switzerland?.avgRelocationUsd ?? 0) > 0);
});

test('Job aggregator normalizes cities to countries, classifies early-career roles, and deduplicates', () => {
  assert.equal(normalizeLocationCountry('San Francisco, CA').country, 'United States');
  assert.equal(normalizeLocationCountry('Paris, France').country, 'France');
  assert.equal(normalizeLocationCountry('Remote - Worldwide').country, 'Global');

  const intern = classifyEarlyCareerPosting('Software Engineering Intern, Summer 2027', '', false);
  assert.equal(intern.isEarlyCareer, true);
  assert.equal(intern.category, 'internship');
  assert.equal(intern.minExperienceYears, 0);

  const becario = classifyEarlyCareerPosting('Becario de Software y Datos', '', true);
  assert.equal(becario.isEarlyCareer, true);
  assert.equal(becario.category, 'remote-internship');

  const levelOne = classifyEarlyCareerPosting('Software Engineer I', '', false);
  assert.equal(levelOne.isEarlyCareer, true);
  assert.equal(levelOne.category, 'entry-level');

  const coordinator = classifyEarlyCareerPosting('University Operations Coordinator', '', false);
  assert.equal(coordinator.isEarlyCareer, true);

  const senior = classifyEarlyCareerPosting('Senior Staff Backend Engineer');
  assert.equal(senior.isEarlyCareer, false);

  const principal = classifyEarlyCareerPosting('Principal Security Architect');
  assert.equal(principal.isEarlyCareer, false);

  const deduped = deduplicateOpportunities([
    baseOpp,
    { ...baseOpp, id: 'dup_id' },
  ]);
  assert.equal(deduped.length, 1);
});

test('Discovery filters accurately match estimated salary range and relocation subsidy tiers', () => {
  const usOnsite: Opportunity = {
    ...baseOpp,
    id: 'opp_us',
    country: 'United States',
    modality: 'onsite',
    sponsorship: 'yes',
  };
  const mxOnsite: Opportunity = {
    ...baseOpp,
    id: 'opp_mx',
    country: 'Mexico',
    modality: 'onsite',
    sponsorship: 'no',
  };
  const remoteGlobal: Opportunity = {
    ...baseOpp,
    id: 'opp_remote',
    country: 'Global',
    modality: 'remote',
  };

  const baseFilters: OpportunityFilters = {
    query: '',
    category: 'all',
    country: 'all',
    modality: 'all',
    compensation: 'all',
    salaryRange: 'all',
    relocationSubsidy: 'all',
    deadlineWindow: 'all',
    educationLevel: 'all',
    area: 'all',
    maxExperience: 'all',
    internationalOnly: false,
    sponsorshipOnly: false,
    language: 'all',
    duration: 'all',
  };

  const pool = [usOnsite, mxOnsite, remoteGlobal];
  const now = new Date('2026-12-14T12:00:00Z');

  const highSalary = filterActiveOpportunities(
    pool,
    { ...baseFilters, salaryRange: '5000-plus' },
    now,
  );
  assert.deepEqual(highSalary.map((o) => o.id), ['opp_us']);

  const highReloc = filterActiveOpportunities(
    pool,
    { ...baseFilters, relocationSubsidy: 'high' },
    now,
  );
  assert.deepEqual(highReloc.map((o) => o.id), ['opp_us']);

  const remoteStipend = filterActiveOpportunities(
    pool,
    { ...baseFilters, relocationSubsidy: 'remote-stipend' },
    now,
  );
  assert.deepEqual(remoteStipend.map((o) => o.id), ['opp_remote']);
});

test('Real-time ATS analyzer classifies matched, Career DNA addable, and gap keywords and updates score dynamically', () => {
  const targetOpp: Opportunity = {
    ...baseOpp,
    title: 'Software Engineering Intern',
    requiredSkills: ['TypeScript', 'React', 'Python', 'Docker'],
    preferredSkills: ['Git'],
  };

  // Sample DNA has TypeScript, React, Python, Git, SQL (no Docker)
  // Initial CV omits Python and Git from selectedSkills/summary/highlights
  const weakCv = {
    targetRole: 'Frontend Student',
    template: 'modern-editorial' as const,
    summary: 'Estudiante apasionada por tecnología.',
    highlights: ['Participación en clase de programación'],
    selectedSkills: ['TypeScript', 'React'],
  };

  const weakReport = analyzeCvAtsCompatibility({
    dna: sampleDna,
    cv: weakCv,
    opportunity: targetOpp,
  });

  const pythonKw = weakReport.keywords.find((k) => k.term === 'Python');
  const dockerKw = weakReport.keywords.find((k) => k.term === 'Docker');
  const tsKw = weakReport.keywords.find((k) => k.term === 'TypeScript');

  assert.equal(tsKw?.status, 'matched');
  assert.equal(pythonKw?.status, 'in-dna-addable');
  assert.equal(dockerKw?.status, 'missing-gap');
  assert.ok(weakReport.suggestions.some((s) => s.actionType === 'add-skill'));

  // Optimizing CV honestly with Career DNA skills, metrics, action verbs, and ATS template improves score
  const optimizedCv = {
    targetRole: 'Software Engineering Intern',
    template: 'ats-classic' as const,
    summary:
      'Estudiante de Ciencias de la Computación con experiencia práctica en TypeScript, React, Python y Git desarrollando aplicaciones académicas.',
    highlights: [
      'Desarrollé aplicación web en React y TypeScript utilizada por 120 estudiantes para planificar materias.',
      'Asesoré a 35 alumnos en Python y algoritmos reduciendo errores de entrega en 25%.',
      'Implementé flujo de control de versiones con Git y pruebas unitarias automatizadas.',
    ],
    selectedSkills: ['TypeScript', 'React', 'Python', 'Git', 'SQL'],
  };

  const strongReport = analyzeCvAtsCompatibility({
    dna: sampleDna,
    cv: optimizedCv,
    opportunity: targetOpp,
  });

  assert.ok(strongReport.overallScore > weakReport.overallScore + 20);
  assert.equal(strongReport.keywords.find((k) => k.term === 'Python')?.status, 'matched');
  assert.equal(strongReport.stats.quantifiedBullets >= 2, true);
});

test('Real-time ATS keyword extractor parses custom job description terms', () => {
  const extracted = extractVacancyKeywords(
    null,
    'Looking for an intern familiar with Kubernetes, AWS, CI/CD, and PostgreSQL.',
    'Cloud Infrastructure Intern',
  );
  const terms = extracted.map((e) => e.term);
  assert.ok(terms.includes('Kubernetes'));
  assert.ok(terms.includes('AWS'));
  assert.ok(terms.includes('CI/CD'));
  assert.ok(terms.includes('PostgreSQL'));
});

test('Security helpers allow only http/https URLs and sanitize untrusted payloads', () => {
  assert.equal(sanitizeHttpUrl('https://jobs.lever.co/stripe/123'), 'https://jobs.lever.co/stripe/123');
  assert.equal(sanitizeHttpUrl(' http://example.com/apply '), 'http://example.com/apply');
  assert.equal(sanitizeHttpUrl('javascript:alert(1)'), null);
  assert.equal(sanitizeHttpUrl('data:text/html,<script>alert(1)</script>'), null);
  assert.equal(sanitizeHttpUrl('vbscript:msgbox(1)'), null);
  assert.equal(sanitizeHttpUrl('https://example.com/\ninjected'), null);
  assert.equal(sanitizeHttpUrl('not-a-url'), null);
  assert.equal(sanitizeHttpUrl(''), null);

  assert.equal(sanitizePlainText('  Hello\u0007World  ', 20), 'Hello World');
  assert.deepEqual(sanitizeStringArray(['React', 42 as unknown as string, '  ', 'Python'], 2, 10), [
    'React',
    'Python',
  ]);
  assert.deepEqual(safeJsonParse('{"ok":true}', { ok: false }), { ok: true });
  assert.deepEqual(safeJsonParse('invalid-json', { ok: false }), { ok: false });
});

test('Sliding window rate limiter enforces request budget and recovers after window expires', () => {
  const limiter = createSlidingWindowLimiter({ windowMs: 10_000, maxRequests: 2 });
  assert.equal(limiter.check('10.0.0.1', 1000).allowed, true);
  assert.equal(limiter.check('10.0.0.1', 2000).allowed, true);
  const blocked = limiter.check('10.0.0.1', 3000);
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.retryAfterSec >= 1);

  // Separate key remains unaffected
  assert.equal(limiter.check('10.0.0.2', 3000).allowed, true);

  // Window slides past t=1000 after t=11001
  assert.equal(limiter.check('10.0.0.1', 11001).allowed, true);
});

test('Dashboard analytics computes real pipeline stage distribution, completeness, and best ATS score', () => {
  const apps: TrackedApplication[] = [
    {
      id: 'a1',
      uid: 'user_1',
      opportunityId: 'o1',
      company: 'Stripe',
      title: 'SWE Intern',
      source: 'Stripe',
      status: 'Preparing',
      sourceUrl: 'https://stripe.com/jobs',
      deadline: '2027-02-01',
      appliedDate: '',
      contact: '',
      documentsUsed: [],
      nextAction: 'Tailor CV',
      notes: '',
      copilotApproved: false,
      matchScore: 88,
      updatedAt: '2026-12-15T00:00:00Z',
    },
    {
      id: 'a2',
      uid: 'user_1',
      opportunityId: 'o2',
      company: 'Linear',
      title: 'Frontend Intern',
      source: 'Linear',
      status: 'Applied',
      sourceUrl: 'https://linear.app/careers',
      deadline: '2027-03-01',
      appliedDate: '2026-12-10',
      contact: '',
      documentsUsed: ['CV v1'],
      nextAction: 'Wait',
      notes: '',
      copilotApproved: true,
      matchScore: 91,
      updatedAt: '2026-12-15T00:00:00Z',
    },
    {
      id: 'a3',
      uid: 'user_1',
      opportunityId: 'o3',
      company: 'Vercel',
      title: 'DX Intern',
      source: 'Vercel',
      status: 'Interview',
      sourceUrl: 'https://vercel.com/careers',
      deadline: '2027-03-10',
      appliedDate: '2026-12-01',
      contact: 'recruiter@vercel.com',
      documentsUsed: ['CV v2'],
      nextAction: 'Practice STAR',
      notes: '',
      copilotApproved: true,
      matchScore: 93,
      updatedAt: '2026-12-15T00:00:00Z',
    },
    {
      id: 'a4',
      uid: 'user_1',
      opportunityId: 'o4',
      company: 'Old Co',
      title: 'Intern',
      source: 'Portal',
      status: 'Rejected',
      sourceUrl: 'https://example.com',
      deadline: '',
      appliedDate: '2026-11-01',
      contact: '',
      documentsUsed: [],
      nextAction: '',
      notes: '',
      copilotApproved: true,
      matchScore: 65,
      updatedAt: '2026-12-01T00:00:00Z',
    },
  ];

  const cvs: CvVersion[] = [
    {
      id: 'cv1',
      uid: 'user_1',
      name: 'Base',
      targetRole: 'SWE Intern',
      template: 'ats-classic',
      summary: 'Summary',
      highlights: ['Built app'],
      selectedSkills: ['TypeScript'],
      atsScore: 72.4,
      atsNotes: [],
      updatedAt: '2026-12-10T00:00:00Z',
    },
    {
      id: 'cv2',
      uid: 'user_1',
      name: 'Stripe',
      targetRole: 'SWE Intern',
      template: 'modern-editorial',
      summary: 'Summary 2',
      highlights: ['Improved latency by 30%'],
      selectedSkills: ['TypeScript', 'React'],
      atsScore: 89.6,
      atsNotes: ['Strong metrics'],
      updatedAt: '2026-12-14T00:00:00Z',
    },
  ];

  assert.equal(computeProfileCompleteness(sampleDna), 100);
  const analytics = buildDashboardAnalytics({
    dna: sampleDna,
    applications: apps,
    cvVersions: cvs,
  });

  assert.equal(analytics.totalApplications, 4);
  assert.equal(analytics.activeApplicationsCount, 3);
  assert.equal(analytics.submittedOrBeyondCount, 2);
  assert.equal(analytics.bestCvAtsScore, 90);
  assert.deepEqual(
    analytics.stageBuckets.map((b) => ({ key: b.key, count: b.count })),
    [
      { key: 'prep', count: 1 },
      { key: 'applied', count: 1 },
      { key: 'interview', count: 1 },
      { key: 'offer', count: 0 },
    ],
  );
});

test('CV PDF builder enforces academic-research section ordering and includes projects and certifications', () => {
  const dnaWithCert: CareerDna = {
    ...sampleDna,
    certifications: [
      { id: 'c1', name: 'AWS Cloud Practitioner', issuer: 'Amazon', year: '2026' },
    ],
  };

  const academicSections = buildCvPdfSections({
    dna: dnaWithCert,
    template: 'academic-research',
    summary: 'Focused on distributed systems research.',
    highlights: ['Published lab benchmark tool'],
    selectedSkills: ['Python', 'TypeScript'],
  });

  assert.deepEqual(
    academicSections.map((s) => s.title),
    [
      'RESUMEN PROFESIONAL',
      'EDUCACIÓN',
      'PROYECTOS',
      'EXPERIENCIA Y LOGROS CLAVE',
      'CERTIFICACIONES',
      'HABILIDADES',
    ],
  );

  const classicSections = buildCvPdfSections({
    dna: dnaWithCert,
    template: 'ats-classic',
    summary: 'Software engineering student.',
    highlights: ['Built TypeScript telemetry UI'],
    selectedSkills: ['TypeScript'],
  });

  assert.equal(classicSections[1].title, 'EXPERIENCIA Y LOGROS CLAVE');
  assert.equal(classicSections[2].title, 'EDUCACIÓN');
  assert.ok(classicSections.some((s) => s.title === 'CERTIFICACIONES'));

  const customOrdered = buildCvPdfSections({
    dna: dnaWithCert,
    template: 'ats-classic',
    summary: 'Software engineering student.',
    highlights: ['Built TypeScript telemetry UI'],
    selectedSkills: ['TypeScript'],
    sectionOrder: ['skills', 'projects', 'summary', 'education', 'experience', 'certifications'],
  });
  assert.equal(customOrdered[0].title, 'HABILIDADES');
  assert.equal(customOrdered[1].title, 'PROYECTOS');
  assert.equal(customOrdered[2].title, 'RESUMEN PROFESIONAL');
});

test('Fortune Global 500 dataset includes all 500 ranks with valid corporate URLs', () => {
  assert.equal(FORTUNE_GLOBAL_500_OPPORTUNITIES.length, 500);
  assert.equal(FORTUNE_GLOBAL_500_OPPORTUNITIES[0].globalRank, 1);
  assert.equal(FORTUNE_GLOBAL_500_OPPORTUNITIES[0].company, 'Amazon');
  assert.equal(FORTUNE_GLOBAL_500_OPPORTUNITIES[499].globalRank, 500);
  assert.equal(FORTUNE_GLOBAL_500_OPPORTUNITIES[499].company, 'PayPal Holdings');

  const seenRanks = new Set<number>();
  for (const opp of FORTUNE_GLOBAL_500_OPPORTUNITIES) {
    assert.ok(typeof opp.globalRank === 'number');
    seenRanks.add(opp.globalRank);
    assert.ok(sanitizeHttpUrl(opp.sourceUrl), `Invalid URL for ${opp.company}`);
  }
  assert.equal(seenRanks.size, 500);
});

test('Interview Engine infers domain-specific formats and assessments accurately', () => {
  assert.equal(inferInterviewFormat({ roleTitle: 'Software Engineering Intern' }).assessmentDomain, 'coding');
  assert.equal(inferInterviewFormat({ roleTitle: 'Investment Banking Finance Intern' }).assessmentDomain, 'finance-sheet');
  assert.equal(inferInterviewFormat({ roleTitle: 'Sales Development Intern' }).assessmentDomain, 'sales-roleplay');
  assert.equal(inferInterviewFormat({ roleTitle: 'UX Product Design Intern' }).assessmentDomain, 'design-critique');
  assert.equal(inferInterviewFormat({ roleTitle: 'ML Research Scientist Intern' }).assessmentDomain, 'research-design');
  assert.equal(inferInterviewFormat({ roleTitle: 'Product Marketing Strategy Intern' }).assessmentDomain, 'case-strategy');

  const amazonBrief = buildLocalInterviewBrief({
    roleTitle: 'Software Development Engineer Intern',
    company: 'Amazon',
    dna: sampleDna,
  });
  assert.ok(amazonBrief.verifiedCompanyFacts[0].title.includes('Leadership Principles'));
  assert.match(amazonBrief.groundingNotice, /no representan preguntas filtradas/i);

  const obscureBrief = buildLocalInterviewBrief({
    roleTitle: 'Finance Analyst Intern',
    company: 'Acme Industrial Corp',
    dna: sampleDna,
  });
  assert.match(obscureBrief.verifiedCompanyFacts[0].title, /Sin guía oficial detallada/i);

  const codingTask = buildLocalAssessmentTask({ roleTitle: 'Backend Intern', company: 'Stripe' });
  assert.equal(codingTask.domain, 'coding');
  assert.ok((codingTask.testCases?.length ?? 0) >= 3);

  const financeTask = buildLocalAssessmentTask({ roleTitle: 'Finance Intern', company: 'Goldman Sachs' });
  assert.equal(financeTask.domain, 'finance-sheet');
  const totals = computeFinanceSheetTotals(financeTask.spreadsheetRows || []);
  assert.equal(totals.year1.grossProfit, 780);
  assert.equal(totals.year1.ebitda, 100);
  assert.equal(totals.year1.fcf, -80);
  assert.equal(totals.year3.fcf, 455);

  const normalized = normalizeCompetencyScores([
    { key: 'a', label: 'A', score: 150, comment: ' ok ' },
    { key: 'b', label: 'B', score: -20, comment: ' low ' },
  ]);
  assert.equal(normalized[0].score, 100);
  assert.equal(normalized[1].score, 0);
});

test('CV Intelligence 3.0 templates catalog and version comparison diff accurately', () => {
  assert.equal(CV_TEMPLATES.length, 12);
  assert.equal(resolveTemplateMeta('harvard-executive').headerAlignment, 'center');
  assert.equal(resolveTemplateMeta('unknown-id').id, 'ats-classic');

  const vA: CvVersion = {
    id: 'a',
    uid: 'u1',
    name: 'Base',
    targetRole: 'Software Intern',
    template: 'ats-classic',
    summary: 'Estudiante CS con TypeScript.',
    highlights: ['Construí API REST'],
    selectedSkills: ['TypeScript', 'React'],
    atsScore: 72,
    atsNotes: [],
  };
  const vB: CvVersion = {
    ...vA,
    id: 'b',
    name: 'Stripe SWE',
    template: 'silicon-tech',
    summary: 'Estudiante CS especializado en pagos con TypeScript y Python.',
    highlights: ['Construí API REST', 'Optimicé queries SQL en 35%'],
    selectedSkills: ['TypeScript', 'Python', 'SQL'],
    atsScore: 86,
  };
  const diff = compareCvVersions(vA, vB, sampleDna);
  assert.equal(diff.atsDelta, 14);
  assert.deepEqual(diff.sharedSkills, ['TypeScript']);
  assert.deepEqual(diff.onlyInASkills, ['React']);
  assert.deepEqual(diff.onlyInBSkills, ['Python', 'SQL']);
  assert.equal(diff.onlyInBBullets.length, 1);
  assert.equal(diff.summaryChanged, true);
});

test('Resume parser detects empty/scanned PDFs, extracts structured data, and merges cleanly', () => {
  assert.equal(detectEmptyOrScannedExtract('', 50000).ok, false);
  assert.equal(detectEmptyOrScannedExtract('   ', 1200).ok, false);

  const rawResume = `
Carlos Mendoza
Computer Science Undergraduate | Backend & Cloud
carlos.mendoza@example.edu · +52 55 9876 5432 · linkedin.com/in/carlosmendoza · github.com/carlosm

SUMMARY
CS student building reliable REST APIs and automated data pipelines in Python and TypeScript.

EXPERIENCE
- Backend Intern — FinTech Lab (2025)
- Built Node.js and PostgreSQL ingestion services serving 1,200 daily requests.

EDUCATION
- B.S. Computer Science — UNAM (2022–2026)

PROJECTS
- LedgerFlow: Built TypeScript accounting service with Docker and Jest tests.

SKILLS
TypeScript, Python, PostgreSQL, Docker, Git

LANGUAGES
Spanish (Native), English (C1)
`;

  assert.equal(detectEmptyOrScannedExtract(rawResume, 4500).ok, true);
  const parsed = parseResumePlainText(rawResume);
  assert.equal(parsed.fullName, 'Carlos Mendoza');
  assert.equal(parsed.contact.email, 'carlos.mendoza@example.edu');
  assert.ok(parsed.skills.includes('Docker'));
  assert.ok(parsed.experience.length >= 1);
  assert.ok(parsed.education.length >= 1);
  assert.ok(parsed.languages.some((l) => l.language === 'English'));

  const merged = mergeParsedResumeIntoProfile(
    sampleDna,
    parsed,
    {
      contact: true,
      headlineSummary: false,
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
    { fileName: 'carlos.pdf', sourceType: 'pdf' },
  );

  assert.ok(merged.skills.includes('Docker'));
  assert.equal(merged.importedResumes?.[0]?.fileName, 'carlos.pdf');
});

test('CV Intelligence 3.0 supports 11 sections, pagination estimation, DOCX export, and competency evidence', async () => {
  assert.equal(ALL_CV_SECTION_KEYS.length, 11);
  const sections = buildCvPdfSections({
    dna: {
      ...sampleDna,
      awards: [{ id: 'a1', title: 'Hackathon Winner', issuer: 'MLH', year: '2025' }],
      publications: [{ id: 'p1', title: 'Distributed Caching Study', venue: 'Workshop', year: '2025' }],
      extracurriculars: [{ id: 'e1', role: 'President', organization: 'CS Club', period: '2025', description: 'Led 40 students' }],
    },
    template: 'academic-research',
    summary: 'Research-focused software engineer.',
    highlights: ['Built React TypeScript app with 40% faster queries'],
    selectedSkills: ['TypeScript', 'React', 'Python'],
    sectionOrder: ALL_CV_SECTION_KEYS,
    customSections: [{ id: 'c1', title: 'Open Source', items: ['Maintainer of CLI tool'] }],
  });
  assert.equal(sections.length, 10); // certifications empty in sampleDna
  const pageEst = estimateCvPagination({ sections, pageSize: 'letter', targetPages: 1 });
  assert.ok(pageEst.pageCount >= 1);

  const cvForExport: CvVersion = {
    id: 'cv_exp',
    uid: 'u1',
    name: 'Export Test',
    targetRole: 'Software Engineering Intern',
    template: 'ats-classic',
    summary: 'CS student building reliable React and Python systems.',
    highlights: ['Implemented automated pipeline reducing runtime by 25%.'],
    selectedSkills: ['TypeScript', 'React', 'Python'],
    atsScore: 84,
    atsNotes: [],
    sectionOrder: ALL_CV_SECTION_KEYS,
  };
  const blob = await generateCvDocxBlob(cvForExport, sampleDna);
  assert.ok(blob.size > 1000);

  const evidence = analyzeCompetencyEvidence(sampleDna, cvForExport);
  assert.ok(evidence.length > 0);
  const report = analyzeCvAtsCompatibility({ dna: sampleDna, cv: cvForExport, opportunity: null });
  assert.equal(report.dimensions.length, 5);
  assert.ok(report.qualityCenter.length >= 4);
  assert.ok(report.methodologyDisclaimer.length > 20);
});

test('Pipeline analytics computes funnel rates, avg match score, and follow-up reminders', () => {
  const now = new Date('2026-12-20T00:00:00');
  const apps: TrackedApplication[] = [
    {
      id: 'p1',
      uid: 'u1',
      opportunityId: 'o1',
      title: 'SWE Intern',
      company: 'Stripe',
      source: 'Stripe',
      sourceUrl: 'https://stripe.com/jobs',
      status: 'Applied',
      appliedDate: '2026-12-10',
      documentsUsed: [],
      copilotApproved: true,
      matchScore: 90,
    },
    {
      id: 'p2',
      uid: 'u1',
      opportunityId: 'o2',
      title: 'Frontend Intern',
      company: 'Linear',
      source: 'Linear',
      sourceUrl: 'https://linear.app/careers',
      status: 'Interview',
      appliedDate: '2026-12-01',
      followUpDate: '2026-12-18',
      documentsUsed: [],
      copilotApproved: true,
      matchScore: 80,
    },
    {
      id: 'p3',
      uid: 'u1',
      opportunityId: 'o3',
      title: 'Data Intern',
      company: 'Datadog',
      source: 'Datadog',
      sourceUrl: 'https://datadoghq.com',
      status: 'Offer',
      appliedDate: '2026-11-20',
      documentsUsed: [],
      copilotApproved: true,
      matchScore: 94,
    },
    {
      id: 'p4',
      uid: 'u1',
      opportunityId: 'o4',
      title: 'Old Role',
      company: 'Acme',
      source: 'Portal',
      sourceUrl: 'https://example.com',
      status: 'Rejected',
      appliedDate: '2026-11-01',
      documentsUsed: [],
      copilotApproved: false,
      matchScore: 60,
    },
  ];

  const stats = computePipelineAnalytics(apps, now);
  assert.equal(stats.total, 4);
  assert.equal(stats.active, 3);
  assert.equal(stats.appliedOrBeyond, 4);
  assert.equal(stats.responseCount, 3);
  assert.equal(stats.responseRatePct, 75);
  assert.equal(stats.interviewCount, 2);
  assert.equal(stats.interviewRatePct, 50);
  assert.equal(stats.offerCount, 1);
  assert.equal(stats.overdueFollowUps, 2);
  assert.equal(stats.avgMatchScore, 81);
  assert.equal(getFollowUpState(apps[0], now).state, 'auto-reminder');
  assert.equal(getFollowUpState(apps[1], now).state, 'overdue');
  assert.equal(getFollowUpState(apps[2], now).state, 'none');
});

test('Alert inbox prioritizes unread deadlines, follow-ups, and matching opportunities', () => {
  const now = new Date('2026-12-20T00:00:00');
  const opps: Opportunity[] = [
    {
      id: 'opp_match_1',
      title: 'Remote Software Engineering Intern',
      company: 'Acme Global',
      category: 'internship',
      country: 'Global',
      modality: 'remote',
      compensationType: 'paid',
      compensationText: '$3,000/month',
      educationLevel: 'undergraduate',
      area: 'Software Engineering',
      minExperienceYears: 0,
      internationalEligible: 'yes',
      sponsorship: 'unknown',
      languages: ['English'],
      duration: '12 weeks',
      minAge: 18,
      requiredSkills: ['TypeScript', 'React'],
      preferredSkills: [],
      specificRequirements: [],
      description: 'Remote engineering internship',
      source: 'Remotive API',
      sourceUrl: 'https://example.com/intern',
      publishedAt: '2026-12-01',
      verifiedAt: '2026-12-15',
      deadline: '2026-12-28',
      availabilityStatus: 'active',
    },
  ];
  const apps: TrackedApplication[] = [
    {
      id: 'app_dl_1',
      uid: 'u1',
      opportunityId: 'opp_other',
      title: 'ML Intern',
      company: 'OpenAI',
      source: 'Ashby',
      sourceUrl: 'https://openai.com/careers',
      status: 'Preparing',
      deadline: '2026-12-22',
      followUpDate: '2026-12-19',
      documentsUsed: [],
      copilotApproved: false,
      matchScore: 92,
    },
  ];
  const alerts = [
    {
      id: 'al_1',
      uid: 'u1',
      name: 'Remote SWE',
      countries: ['Global'],
      industries: ['Software'],
      companies: [],
      roleTypes: ['internship' as const],
      modalities: ['remote' as const],
      paidOnly: true,
      deadlineWithinDays: 30,
      active: true,
    },
  ];

  assert.equal(countMatchesForAlert(opps, alerts[0], now), 1);
  const inbox = buildAlertInbox({
    alerts,
    opportunities: opps,
    applications: apps,
    readIds: new Set(['match_al_1_opp_match_1']),
    nowDate: now,
  });
  assert.equal(inbox.length, 3);
  assert.equal(inbox[0].read, false);
  assert.equal(inbox[2].read, true);
  assert.ok(inbox.some((i) => i.kind === 'deadline'));
  assert.ok(inbox.some((i) => i.kind === 'followup'));
});

test('Visa and international eligibility inference stays conservative', () => {
  const sponsored = inferVisaAndInternationalFlags(
    'We offer H-1B visa sponsorship and relocation assistance.',
    'United States',
    false,
  );
  assert.equal(sponsored.sponsorship, 'yes');
  assert.equal(sponsored.internationalEligible, 'yes');

  const restricted = inferVisaAndInternationalFlags(
    'No visa sponsorship available. US citizens only.',
    'United States',
    false,
  );
  assert.equal(restricted.sponsorship, 'no');
  assert.equal(restricted.internationalEligible, 'no');

  const ambiguous = inferVisaAndInternationalFlags(
    'Great engineering internship building web apps in Berlin.',
    'Germany',
    false,
  );
  assert.equal(ambiguous.sponsorship, 'unknown');
  assert.equal(ambiguous.internationalEligible, 'unknown');

  const worldwide = inferVisaAndInternationalFlags(
    'Work from anywhere worldwide remote internship.',
    'Global',
    true,
  );
  assert.equal(worldwide.internationalEligible, 'yes');
  assert.equal(worldwide.sponsorship, 'unknown');
});

test('Bilingual i18n helper translates UI keys and application statuses', () => {
  assert.equal(t('es', 'navDiscovery'), 'Empleos');
  assert.equal(t('en', 'navDiscovery'), 'Jobs');
  assert.equal(getStatusLabel('es', 'Interview'), 'Entrevista');
  assert.equal(getStatusLabel('en', 'Interview'), 'Interview');
});

test('Guided Apply kit builds copy fields, grounded drafts, follow-up date, and new job detection', () => {
  const dna: CareerDna = {
    uid: 'u_kit',
    fullName: 'Sofía Ramírez',
    headline: 'CS Student',
    residenceCountry: 'Mexico',
    workAuthorizedCountries: ['Mexico'],
    contact: { email: 'sofia@example.com', phone: '+52 55 0000 0000' },
    education: [
      {
        id: 'e1',
        institution: 'UNAM',
        degree: 'B.Sc. Computer Science',
        level: 'undergraduate',
        field: 'CS',
        startYear: '2023',
        endYear: '2027',
        current: true,
      },
    ],
    experience: [],
    projects: [
      {
        id: 'p1',
        name: 'Radar Web',
        description: 'Built an internship tracker in React.',
        technologies: ['TypeScript', 'React'],
      },
    ],
    certifications: [],
    skills: ['TypeScript', 'React', 'Python'],
    languages: [{ language: 'English', level: 'C1' }],
    interests: [],
    modalities: ['remote'],
    availability: 'Summer 2027',
    targetAreas: ['Software Engineering'],
  };
  const opp: Opportunity = {
    id: 'opp_kit_1',
    title: 'Software Engineering Intern',
    company: 'Stripe',
    category: 'internship',
    country: 'United States',
    modality: 'remote',
    compensationType: 'paid',
    compensationText: '$7,000/mo',
    educationLevel: 'undergraduate',
    area: 'Software Engineering',
    minExperienceYears: 0,
    internationalEligible: 'yes',
    sponsorship: 'yes',
    languages: ['English'],
    duration: '12 weeks',
    minAge: 18,
    requiredSkills: ['TypeScript', 'React'],
    preferredSkills: [],
    specificRequirements: [],
    description: 'Build reliable payment UIs.',
    source: 'Stripe ATS (Greenhouse)',
    sourceUrl: 'https://stripe.com/jobs',
    publishedAt: '2026-12-10',
    verifiedAt: '2026-12-19',
    deadline: null,
    availabilityStatus: 'active',
  };

  const fields = buildApplicationKitFields(dna, 'es');
  assert.ok(fields.some((f) => f.key === 'email' && f.value === 'sofia@example.com'));
  assert.ok(fields.some((f) => f.key === 'skills' && f.value.includes('TypeScript')));

  const drafts = buildSuggestedAnswers(dna, opp, 'en');
  assert.equal(drafts.length, 3);
  assert.ok(drafts[0].value.includes('Stripe'));
  assert.ok(drafts[0].value.includes('TypeScript'));

  assert.equal(computeDefaultFollowUpDate('2026-12-19', 7), '2026-12-26');
  assert.deepEqual(detectNewOpportunityIds(new Set(), [opp]), []);
  assert.deepEqual(detectNewOpportunityIds(new Set(['other']), [opp]), ['opp_kit_1']);
  assert.equal(
    formatRelativeUpdateTime('2026-12-19T12:00:00Z', 'en', Date.parse('2026-12-19T12:03:00Z')),
    'Updated 3m ago',
  );
  assert.equal(
    formatRelativeUpdateTime('2026-12-19T12:00:00Z', 'es', Date.parse('2026-12-19T12:00:10Z')),
    'Actualizado recién',
  );
});

test('Specific internship feed parsers map Amazon, Microsoft, and Simplify postings accurately', () => {
  const rankLookup = new Map<string, number>([
    [normalizeCompanyLookupKey('Amazon'), 1],
    [normalizeCompanyLookupKey('Alphabet'), 8],
    [normalizeCompanyLookupKey('Microsoft'), 18],
    [normalizeCompanyLookupKey('Meta Platforms'), 30],
  ]);

  assert.equal(resolveGlobal500Rank('Google', rankLookup), 8);
  assert.equal(resolveGlobal500Rank('Meta', rankLookup), 30);
  assert.deepEqual(mapSimplifySponsorship('Offers Sponsorship'), {
    sponsorship: 'yes',
    internationalEligible: 'yes',
  });
  assert.deepEqual(mapSimplifySponsorship('Does Not Offer Sponsorship'), {
    sponsorship: 'no',
    internationalEligible: 'no',
  });
  assert.deepEqual(mapSimplifySponsorship('Other'), {
    sponsorship: 'unknown',
    internationalEligible: 'unknown',
  });
  assert.deepEqual(parseSimplifyLocation(['San Jose, CA']), {
    country: 'United States',
    city: 'San Jose',
    modality: 'onsite',
  });

  const simpOpp = transformSimplifyListing(
    {
      id: 'abc-123',
      company_name: 'Meta',
      title: 'Software Engineer Intern, Production',
      active: true,
      is_visible: true,
      category: 'Software',
      terms: ['Summer 2027'],
      date_posted: 1797675202,
      url: 'https://www.metacareers.com/jobs/12345',
      locations: ['Menlo Park, CA'],
      sponsorship: 'Other',
      degrees: ["Bachelor's"],
    },
    {
      sourceName: 'Simplify Internships (Live)',
      isNewGrad: false,
      todayStr: '2026-12-19',
      rankLookup,
    },
  );
  assert.ok(simpOpp);
  assert.equal(simpOpp.globalRank, 30);
  assert.equal(simpOpp.country, 'United States');
  assert.equal(simpOpp.city, 'Menlo Park');
  assert.equal(isGenericDirectoryListing(simpOpp), false);

  const amzOpp = transformAmazonJob(
    {
      id_icims: '10517567',
      title: 'Software Development Engineer Intern - Annapurna Labs',
      city: 'Austin',
      country_code: 'USA',
      location: 'US, TX, Austin',
      job_path: '/en/jobs/10517567/sde-intern',
      posted_date: 'December 18, 2026',
      job_category: 'Software Development',
      basic_qualifications: 'Currently enrolled in a CS Bachelor degree program.',
    },
    '2026-12-19',
  );
  assert.ok(amzOpp);
  assert.equal(amzOpp.company, 'Amazon');
  assert.equal(amzOpp.globalRank, 1);
  assert.equal(amzOpp.sourceUrl, 'https://www.amazon.jobs/en/jobs/10517567/sde-intern');
  assert.equal(isGenericDirectoryListing(amzOpp), false);

  const msftOpp = transformMicrosoftPosition(
    {
      id: 1970393557139312,
      name: 'Research Intern - Efficient AI',
      locations: ['United States, Washington, Redmond'],
      positionUrl: '/careers/job/1970393557139312',
      postedTs: 1797438114,
      department: 'Research Sciences',
    },
    '2026-12-19',
  );
  assert.ok(msftOpp);
  assert.equal(msftOpp.company, 'Microsoft');
  assert.equal(msftOpp.globalRank, 18);
  assert.equal(msftOpp.city, 'Redmond');
  assert.equal(isGenericDirectoryListing(FORTUNE_GLOBAL_500_OPPORTUNITIES[0]), true);

  const mockGoogleHtml = `
    <a href="jobs/results/91436104816698054-software-engineering-intern-phd-summer-2027">Job</a>
    <script>AF_initDataCallback({key: 'ds:1', hash: 'abc', data:[[["91436104816698054","Software Engineering Intern, PhD, Summer 2027","https://example.com",null,null,null,null,"Google",null,[["Mountain View, CA, USA"]]]]], sideChannel: {}});</script>
  `;
  const googleJobs = parseGoogleCareersHtml(mockGoogleHtml, '2026-12-19');
  assert.equal(googleJobs.length, 1);
  assert.equal(googleJobs[0].company, 'Google');
  assert.equal(googleJobs[0].globalRank, 8);
  assert.equal(googleJobs[0].country, 'United States');
  assert.equal(googleJobs[0].city, 'Mountain View');
  assert.equal(
    googleJobs[0].sourceUrl,
    'https://www.google.com/about/careers/applications/jobs/results/91436104816698054-software-engineering-intern-phd-summer-2027',
  );
  assert.deepEqual(parseGoogleCareersHtml('<html>no data</html>', '2026-12-19'), []);

  // Strict internship-only filter assertions
  assert.equal(isInternshipOpportunity(simpOpp), true);
  assert.equal(isInternshipOpportunity(amzOpp), true);
  assert.equal(isInternshipOpportunity(googleJobs[0]), true);
  assert.equal(isInternshipOpportunity(FORTUNE_GLOBAL_500_OPPORTUNITIES[0]), false);
  assert.equal(
    isInternshipOpportunity({ ...simpOpp, id: 'ng_1', category: 'entry-level', title: 'Software Engineer' }),
    false,
  );
  assert.equal(
    isInternshipOpportunity({ ...simpOpp, id: 'res_1', title: 'AI/ML Resident - Multimodal' }),
    false,
  );
  assert.equal(
    isInternshipOpportunity({ ...simpOpp, id: 'sr_1', category: 'research', title: 'Student Researcher, BS/MS, Summer 2027' }),
    true,
  );
});

test('Country canonicalization and cross-source deduplication merge richest metadata cleanly', () => {
  assert.equal(canonicalizeCountry('Toronto, ON, CA'), 'Canada');
  assert.equal(canonicalizeCountry('South SF'), 'United States');
  assert.equal(canonicalizeCountry('CN'), 'China');
  assert.equal(canonicalizeCountry('In-Office'), 'Global');
  assert.equal(canonicalizeCountry('Dubai - United Arab Emirates'), 'United Arab Emirates');
  assert.equal(canonicalizeCountry('Ho Chi Minh City'), 'Vietnam');
  assert.equal(normalizeLocationCountry('Vancouver, BC, CA').country, 'Canada');

  const oppA: Opportunity = {
    ...baseOpp,
    id: 'dup_a',
    company: 'KLA',
    title: 'Software Intern - HVP/Certification',
    country: 'South SF',
    sponsorship: 'unknown',
    internationalEligible: 'unknown',
    sourceUrl: 'https://kla.wd1.myworkdayjobs.com/en-US/Search/job/123?utm_source=simplify',
    requiredSkills: ['Python'],
    deadline: null,
    globalRank: undefined,
  };
  const oppB: Opportunity = {
    ...baseOpp,
    id: 'dup_b',
    company: 'KLA Corporation',
    title: 'Software Intern, HVP Certification',
    country: 'United States',
    sponsorship: 'yes',
    internationalEligible: 'yes',
    sourceUrl: 'https://kla.wd1.myworkdayjobs.com/en-US/Search/job/123',
    requiredSkills: ['C++', 'Python'],
    deadline: '2027-02-28',
    globalRank: 412,
  };

  const merged = deduplicateOpportunities([oppA, oppB]);
  assert.equal(merged.length, 1);
  assert.equal(merged[0].country, 'United States');
  assert.equal(merged[0].sponsorship, 'yes');
  assert.equal(merged[0].internationalEligible, 'yes');
  assert.equal(merged[0].deadline, '2027-02-28');
  assert.equal(merged[0].globalRank, 412);
  assert.deepEqual(merged[0].requiredSkills.sort(), ['C++', 'Python']);
});

test('Internship metadata infers sectors, terms, recruiter notes, and valid RFC 5545 ICS reminders', () => {
  assert.equal(inferInternshipSector({ ...baseOpp, company: 'Goldman Sachs', title: 'Investment Banking Summer Analyst Intern' }), 'finance-quant');
  assert.equal(inferInternshipSector({ ...baseOpp, company: 'Tesla', title: 'Mechanical Engineering Intern' }), 'auto-hardware');
  assert.equal(inferInternshipSector({ ...baseOpp, company: 'Google', title: 'Software Engineering Intern' }), 'tech-ai');

  assert.equal(inferInternshipTerm({ ...baseOpp, title: 'SWE Intern, Summer 2027', duration: '12 weeks' }), 'summer-2027');
  assert.equal(inferInternshipTerm({ ...baseOpp, title: 'ML Intern, Fall 2027', duration: '16 weeks' }), 'fall');

  const noteEs = buildRecruiterNote(sampleDna, baseOpp, 'es');
  assert.ok(noteEs.includes('Outreachy'));
  assert.ok(noteEs.includes('Valeria'));

  const ics = buildCalendarIcs({
    title: 'Seguimiento',
    company: 'Outreachy',
    description: 'Revisar estado de aplicación.',
    dateIso: '2027-01-15',
    url: 'https://www.outreachy.org/',
  });
  assert.ok(ics.includes('BEGIN:VCALENDAR'));
  assert.ok(ics.includes('BEGIN:VEVENT'));
  assert.ok(ics.includes('DTSTART;VALUE=DATE:20270115'));
  assert.ok(ics.includes('END:VCALENDAR'));
});

test('Interview rubrics, markdown export, and weekly activity analytics work accurately', () => {
  const amazonRubric = getCompanyInterviewRubric('Amazon', 'Software Development Engineer Intern', 'coding');
  assert.ok(amazonRubric.length >= 3);
  assert.equal(
    amazonRubric.reduce((acc, r) => acc + r.weightPct, 0),
    100,
  );
  assert.ok(amazonRubric.some((r) => /Leadership/i.test(r.label)));

  const md = buildInterviewReportMarkdown({
    company: 'Amazon',
    roleTitle: 'SDE Intern',
    score: 86,
    readinessLevel: 'Listo',
    durationSeconds: 900,
    feedbackSummary: 'Strong structured responses.',
    competencyScores: [{ key: 'lp', label: 'Leadership Principles', score: 88, comment: 'Clear STAR.' }],
    strengths: ['Quantified impact'],
    improvements: ['Discuss edge cases earlier'],
    recommendedExercises: ['Practice system tradeoffs'],
  });
  assert.ok(md.includes('Amazon'));
  assert.ok(md.includes('86/100'));
  assert.ok(md.includes('Leadership Principles'));

  const weekly = computeWeeklyActivityStats(
    [
      {
        id: 'app_w1',
        uid: 'user_1',
        opportunityId: 'o1',
        company: 'Google',
        title: 'SWE Intern',
        source: 'Google Careers',
        sourceUrl: 'https://careers.google.com',
        status: 'Applied',
        appliedDate: '2026-12-19',
        documentsUsed: [],
        copilotApproved: true,
        matchScore: 90,
      },
      {
        id: 'app_w2',
        uid: 'user_1',
        opportunityId: 'o2',
        company: 'Meta',
        title: 'SWE Intern',
        source: 'Meta',
        sourceUrl: 'https://metacareers.com',
        status: 'Applied',
        appliedDate: '2026-12-18',
        documentsUsed: [],
        copilotApproved: true,
        matchScore: 85,
      },
    ],
    [
      {
        id: 'int_w1',
        createdAt: '2026-12-19T10:00:00Z',
      },
    ],
    new Date('2026-12-19T12:00:00Z'),
  );
  assert.equal(weekly.days.length, 7);
  assert.equal(weekly.appliedThisWeek, 2);
  assert.equal(weekly.interviewsThisWeek, 1);
  assert.equal(weekly.streakDays, 2);

  // Regression: Firestore Timestamp objects returned in createdAt must not crash .slice()
  const weeklyWithTimestamps = computeWeeklyActivityStats(
    [
      {
        id: 'app_ts_1',
        uid: 'user_1',
        opportunityId: 'o3',
        company: 'Stripe',
        title: 'SWE Intern',
        source: 'Greenhouse',
        sourceUrl: 'https://stripe.com',
        status: 'Saved',
        documentsUsed: [],
        copilotApproved: true,
        matchScore: 92,
        createdAt: { toDate: () => new Date('2026-12-19T08:00:00Z') } as unknown as string,
      },
      {
        id: 'app_ts_2',
        uid: 'user_1',
        opportunityId: 'o4',
        company: 'OpenAI',
        title: 'SWE Intern',
        source: 'Ashby',
        sourceUrl: 'https://openai.com',
        status: 'Saved',
        documentsUsed: [],
        copilotApproved: true,
        matchScore: 95,
        createdAt: { seconds: Math.floor(Date.parse('2026-12-18T12:00:00Z') / 1000) } as unknown as string,
      },
    ],
    [{ id: 'int_ts_1', createdAt: { toDate: () => new Date('2026-12-19T09:00:00Z') } }],
    new Date('2026-12-19T12:00:00Z'),
  );
  assert.equal(weeklyWithTimestamps.appliedThisWeek, 2);
  assert.equal(weeklyWithTimestamps.interviewsThisWeek, 1);
  assert.equal(weeklyWithTimestamps.streakDays, 2);
});

test('Pipeline exports generate RFC 4180 CSV with BOM, batch .ics skipping rejected roles, and Monday-first calendar grid', () => {
  const apps: TrackedApplication[] = [
    {
      id: 'exp_1',
      uid: 'u1',
      opportunityId: 'o1',
      company: 'Optiver, Inc.',
      title: 'Quant "Trading" Intern',
      source: 'Greenhouse',
      sourceUrl: 'https://boards.greenhouse.io/optiverus/jobs/1',
      status: 'Applied',
      deadline: '2027-01-20',
      followUpDate: '2027-01-27',
      documentsUsed: ['CV_Optiver.pdf'],
      notes: 'Note line 1\nline 2',
      copilotApproved: true,
      matchScore: 91,
    },
    {
      id: 'exp_2',
      uid: 'u1',
      opportunityId: 'o2',
      company: 'Closed Co',
      title: 'SWE Intern',
      source: 'Direct',
      sourceUrl: 'https://example.com',
      status: 'Rejected',
      deadline: '2027-01-25',
      documentsUsed: [],
      copilotApproved: true,
      matchScore: 70,
    },
  ];

  const csv = buildApplicationsCsv(apps, 'en');
  assert.equal(csv.startsWith('\uFEFF'), true);
  assert.ok(csv.includes('Company,Role,Status'));
  assert.ok(csv.includes('"Optiver, Inc."'));
  assert.ok(csv.includes('"Quant ""Trading"" Intern"'));
  assert.ok(csv.includes('Note line 1 line 2'));

  const batch = buildBatchCalendarIcs(apps, 'en');
  assert.equal(batch.eventCount, 2);
  assert.ok(batch.ics.includes('BEGIN:VCALENDAR'));
  assert.ok(batch.ics.includes('DTSTART;VALUE=DATE:20270120'));
  assert.ok(batch.ics.includes('DTSTART;VALUE=DATE:20270127'));
  assert.equal(batch.ics.includes('Closed Co'), false);

  const grid = buildMonthCalendarGrid(2027, 0, '2027-01-15');
  assert.ok(grid.length === 35 || grid.length === 42);
  assert.equal(grid.filter((c) => c.inCurrentMonth).length, 31);
  assert.equal(grid.find((c) => c.dateIso === '2027-01-15')?.isToday, true);
});

test('Cover letter builder grounds content in Career DNA and exports valid DOCX blob', async () => {
  const letterEn = buildTailoredCoverLetter(sampleDna, baseOpp, 'en');
  assert.ok(letterEn.includes('Valeria Mendoza'));
  assert.ok(letterEn.includes('Outreachy'));
  assert.ok(letterEn.includes('TypeScript'));
  assert.ok(letterEn.includes('Campus Transit Tracker'));

  const letterEs = buildTailoredCoverLetter(sampleDna, baseOpp, 'es');
  assert.ok(letterEs.includes('Estimado equipo de Outreachy'));

  const docxBlob = await generateCoverLetterDocxBlob(letterEn, sampleDna, baseOpp);
  assert.ok(docxBlob.size > 1000);
});

test('Filter presets and conservative posted salary extractor handle real ATS strings', () => {
  const preset = createFilterPreset(
    '  Remote AI Internships  ',
    {
      query: 'AI',
      category: 'internship',
      country: 'Global',
      modality: 'remote',
      compensation: 'paid',
      deadlineWindow: 'all',
      educationLevel: 'all',
      area: 'all',
      maxExperience: 'all',
      internationalOnly: false,
      sponsorshipOnly: false,
      language: 'all',
      duration: 'all',
    },
    'tech-ats',
  );
  assert.equal(preset.name, 'Remote AI Internships');
  assert.equal(preset.scopeTab, 'tech-ats');
  assert.equal(preset.filters.country, 'Global');

  assert.equal(extractPostedSalaryText('Hourly pay range: $45 - $58/hr plus housing.'), '$45–58/hr');
  assert.equal(extractPostedSalaryText('Compensation: CA$30 - CA$40/hour'), 'CA$30–40/hr');
  assert.equal(extractPostedSalaryText('Base salary $110,000 - $135,000/yr.'), '$110,000–135,000/yr');
  assert.equal(extractPostedSalaryText('Stipend of $52/hr'), '$52/hr');
  assert.equal(extractPostedSalaryText('Monthly stipend: $7,500/month'), '$7,500/mo');
  assert.equal(extractPostedSalaryText('Competitive compensation and benefits.'), null);
});

test('Contact lookup sanitizes domains/emails and rejects internal or unsafe values', () => {
  assert.equal(sanitizeDomain('https://www.Stripe.com/careers?x=1'), 'stripe.com');
  assert.equal(sanitizeDomain('127.0.0.1'), null);
  assert.equal(sanitizeDomain('localhost'), null);
  assert.equal(sanitizeDomain('internal.service.local'), null);
  assert.equal(sanitizeDomain('metadata.internal'), null);
  assert.equal(sanitizeDomain('10.0.0.1:8080'), null);

  assert.equal(sanitizeEmailAddress('  Sarah.Chen@Stripe.com '), 'sarah.chen@stripe.com');
  assert.equal(sanitizeEmailAddress('bad email@stripe.com'), null);
  assert.equal(sanitizeEmailAddress('user\n@stripe.com'), null);
  assert.equal(sanitizeEmailAddress('admin@127.0.0.1'), null);
  assert.equal(sanitizeEmailAddress('foo<bar>@stripe.com'), null);
});

test('Contact lookup infers corporate domains and skips ATS hosting domains', () => {
  assert.deepEqual(
    inferCompanyDomain('Stripe', 'https://boards.greenhouse.io/stripe/jobs/123'),
    { domain: 'stripe.com', source: 'known-map' },
  );
  assert.deepEqual(
    inferCompanyDomain('Acme Robotics', 'https://careers.acmerobotics.io/internships/42'),
    { domain: 'acmerobotics.io', source: 'source-url' },
  );
  assert.deepEqual(
    inferCompanyDomain('Stripe', 'https://boards.greenhouse.io/stripe/jobs/123', 'custom.stripe.dev'),
    { domain: 'custom.stripe.dev', source: 'override' },
  );
  // Unsafe override must be ignored rather than returned
  assert.deepEqual(
    inferCompanyDomain('Stripe', 'https://boards.greenhouse.io/stripe/jobs/123', '127.0.0.1'),
    { domain: 'stripe.com', source: 'known-map' },
  );
});

test('Contact lookup formats patterns, prioritizes known company formats, and filters placeholders', () => {
  assert.equal(formatEmailByPattern('José', 'Nuñez', 'stripe.com', 'first.last'), 'jose.nunez@stripe.com');
  assert.equal(formatEmailByPattern('Sarah', 'Chen', 'stripe.com', 'first'), 'sarah@stripe.com');
  assert.equal(formatEmailByPattern('Sarah', 'Chen', 'nvidia.com', 'flast'), 'schen@nvidia.com');

  const stripeCandidates = estimateContactEmails({
    company: 'Stripe',
    domain: 'stripe.com',
    contactName: 'Sarah Chen',
    language: 'en',
  });
  assert.equal(stripeCandidates[0].email, 'sarah@stripe.com');
  assert.equal(stripeCandidates[0].sourceType, 'estimated-pattern');
  assert.equal(stripeCandidates[0].confidence, 'medium');
  assert.ok(stripeCandidates.some((c) => c.email === 'university@stripe.com' && c.sourceType === 'generic-alias'));

  const outreachyCandidates = estimateContactEmails({
    company: 'Outreachy',
    domain: 'outreachy.org',
    language: 'en',
  });
  assert.equal(outreachyCandidates[0].email, 'organizers@outreachy.org');
  assert.equal(outreachyCandidates[0].sourceType, 'known-inbox');

  const extracted = extractValidEmailsFromText(
    'Reach us at talent@example.com or recruiter@company.com or real.team@notion.so.',
  );
  assert.deepEqual(extracted, ['real.team@notion.so']);
});

test('MX provider classifier and follow-up mailto/LinkedIn builders work safely', () => {
  assert.equal(classifyMailProviderFromMx(['aspmx.l.google.com', 'alt1.aspmx.l.google.com']), 'Google Workspace');
  assert.equal(classifyMailProviderFromMx(['stripe-com.mail.protection.outlook.com']), 'Microsoft 365');
  assert.equal(classifyMailProviderFromMx(['mxa-001234.gslb.pphosted.com']), 'Proofpoint');
  assert.equal(classifyMailProviderFromMx([]), null);

  const mailto = buildFollowUpMailtoUrl({
    email: 'sarah@stripe.com',
    company: 'Stripe',
    roleTitle: 'SWE Intern',
    candidateName: 'Valeria Mendoza',
    contactName: 'Sarah Chen',
    language: 'en',
  });
  assert.ok(mailto && mailto.startsWith('mailto:sarah%40stripe.com?subject='));
  assert.ok(mailto.includes('SWE%20Intern'));
  assert.equal(
    buildFollowUpMailtoUrl({
      email: 'not-an-email',
      company: 'Stripe',
      roleTitle: 'SWE Intern',
      language: 'en',
    }),
    null,
  );

  assert.equal(
    extractEmailFromContactString('Sarah Chen <sarah@stripe.com>'),
    'sarah@stripe.com',
  );
  assert.ok(
    buildLinkedInRecruiterSearchUrl('Stripe', 'Software Engineering Intern').startsWith(
      'https://www.linkedin.com/search/results/people/?keywords=',
    ),
  );
});

test('Onboarding survey validates required steps, merges parsed CV into CareerDna, and builds initial CV version', () => {
  const initial = createInitialSurveyData({
    language: 'es',
    weeklyGoalTarget: 8,
  });
  assert.equal(initial.weeklyGoalTarget, 8);
  assert.ok(validateOnboardingStep(1, initial, 'es'));

  const parsed = parseResumePlainText(
    'Gael Martínez\nComputer Science Student\ngael@unam.mx\n\nSkills\nPython, TypeScript, Docker\n\nEducation\nB.S. Computer Science - UNAM 2023-2027\n\nProjects\nTransitApp: Built a React dashboard using TypeScript and SQL.',
  );

  const completed = {
    ...initial,
    fullName: 'Gael Martínez',
    email: 'gael@unam.mx',
    residenceCountry: 'Mexico',
    institution: 'UNAM',
    degree: 'B.S. Computer Science',
    graduationYear: '2027',
    targetAreas: ['Software Engineering', 'Data & AI'],
    modalities: ['remote' as const],
    skills: ['Python', 'SQL'],
    cvFileName: 'gael_cv.pdf',
    cvSourceType: 'pdf' as const,
    parsedResume: parsed,
  };

  assert.equal(validateOnboardingStep(1, completed, 'es'), null);
  assert.equal(validateOnboardingStep(3, completed, 'es'), null);

  const mergedDna = applyOnboardingSurveyToDna(sampleDna, completed, 'uid_gael');
  assert.equal(mergedDna.uid, 'uid_gael');
  assert.equal(mergedDna.fullName, 'Gael Martínez');
  assert.equal(mergedDna.education[0].institution, 'UNAM');
  assert.ok(mergedDna.skills.includes('TypeScript'));
  assert.ok(mergedDna.skills.includes('Docker'));
  assert.equal(
    mergedDna.skills.filter((s) => s.toLowerCase() === 'python').length,
    1,
  );
  assert.deepEqual(mergedDna.modalities, ['remote']);

  const starterCv = buildOnboardingCvVersion(mergedDna, completed, 'uid_gael');
  assert.ok(starterCv);
  assert.equal(starterCv.uid, 'uid_gael');
  assert.ok(starterCv.name.includes('gael_cv'));
  assert.ok(starterCv.selectedSkills.includes('Python'));
  assert.equal(
    buildOnboardingCvVersion(mergedDna, { ...completed, parsedResume: null, cvFileName: '' }, 'uid_gael'),
    null,
  );
});

test('Outreach email sequences build 3 bilingual steps and round-trip activity logs safely', () => {
  const seqEn = buildOutreachSequences({
    company: 'Stripe',
    roleTitle: 'SWE Intern',
    candidateName: 'Gael Martínez',
    contactName: 'Sarah Chen',
    headline: 'CS Student',
    topSkills: ['TypeScript', 'React', 'SQL'],
    language: 'en',
  });
  assert.equal(seqEn.length, 3);
  assert.ok(seqEn[0].body.includes('Hi Sarah'));
  assert.ok(seqEn[1].subject.includes('Following up'));
  assert.equal(seqEn[2].dayOffset, 12);

  const mailto = buildSequenceMailtoUrl('sarah@stripe.com', seqEn[0].subject, seqEn[0].body);
  assert.ok(mailto && mailto.startsWith('mailto:sarah@stripe.com?'));
  assert.equal(buildSequenceMailtoUrl('bad-email', 'hi', 'body'), null);

  assert.equal(computeNextFollowUpDate('2026-12-20', 5), '2026-12-25');

  const packed = serializeOutreachLogIntoNotes('Applied via portal', [
    {
      id: 'l1',
      date: '2026-12-20',
      stepId: 'initial',
      recipient: 'sarah@stripe.com',
      note: '1. Initial outreach',
    },
  ]);
  const unpacked = parseOutreachLogFromNotes(packed);
  assert.equal(unpacked.cleanNotes, 'Applied via portal');
  assert.equal(unpacked.entries.length, 1);
  assert.equal(unpacked.entries[0].recipient, 'sarah@stripe.com');
});

test('Daily Top Matches digest prioritizes watched companies and detects new roles', () => {
  const watchedOpp: Opportunity = {
    ...baseOpp,
    id: 'opp_openai_1',
    company: 'OpenAI',
    title: 'Software Engineering Intern',
    publishedAt: '2026-12-20',
  };
  const regularOpp: Opportunity = {
    ...baseOpp,
    id: 'opp_other_1',
    company: 'Acme Corp',
    title: 'Data Intern',
    publishedAt: '2026-12-19',
  };

  const newOnes = detectNewWatchedCompanyRoles({
    opportunities: [watchedOpp, regularOpp],
    watchedCompanies: ['OpenAI'],
    seenIds: new Set(['opp_other_1']),
  });
  assert.equal(newOnes.length, 1);
  assert.equal(newOnes[0].id, 'opp_openai_1');

  const digest = buildDailyTopMatchesDigest({
    dna: sampleDna,
    opportunities: [regularOpp, watchedOpp],
    watchedCompanies: ['OpenAI'],
    savedOpportunityIds: new Set(),
    seenWatchedIds: new Set(),
    limit: 2,
    language: 'en',
  });
  assert.equal(digest.length, 2);
  assert.equal(digest[0].opportunity.company, 'OpenAI');
  assert.equal(digest[0].isNewSinceLastVisit, true);
});

test('Assessment catalog reference solutions pass all coding test cases and materialize in ES/EN', () => {
  const codingItems = ASSESSMENT_CATALOG.filter((item) => item.domain === 'coding');
  assert.equal(codingItems.length, 6);
  assert.equal(ASSESSMENT_CATALOG.length, 11);

  for (const item of codingItems) {
    assert.ok(item.referenceSolution, `Missing referenceSolution for ${item.id}`);
    assert.ok((item.testCases?.length ?? 0) >= 3, `Expected >=3 testCases for ${item.id}`);

    for (const tc of item.testCases || []) {
      const runner = new Function(`
        "use strict";
        ${item.referenceSolution}
        return (${tc.expression});
      `) as () => unknown;
      const actual: unknown = runner();
      assert.deepEqual(
        actual,
        JSON.parse(tc.expectedJson),
        `${item.id} failed test case "${tc.label}"`,
      );
    }
  }

  const twoSumEs = materializeCatalogTask(codingItems[0], {
    company: 'Google',
    roleTitle: 'SWE Intern',
    language: 'es',
  });
  const twoSumEn = materializeCatalogTask(codingItems[0], {
    company: 'Google',
    roleTitle: 'SWE Intern',
    language: 'en',
  });
  assert.equal(twoSumEs.company, 'Google');
  assert.equal(twoSumEs.title, codingItems[0].titleEs);
  assert.equal(twoSumEn.title, codingItems[0].titleEn);
  assert.ok((twoSumEs.hints?.length ?? 0) >= 1);
  assert.ok((twoSumEs.examples?.length ?? 0) >= 1);
});

test('getInterviewerPersona maps major employers and fallback hiring managers accurately', () => {
  assert.equal(getInterviewerPersona('Amazon', 'behavioral').name, 'David Morales');
  assert.equal(getInterviewerPersona('Google', 'technical').name, 'Hannah Chen');
  assert.equal(getInterviewerPersona('Stripe', 'technical').name, 'Daniel Brooks');
  assert.equal(getInterviewerPersona('OpenAI', 'technical').name, 'Elena Park');
  assert.equal(getInterviewerPersona('Goldman Sachs', 'case').name, 'Laura Álvarez');
  assert.equal(getInterviewerPersona('McKinsey & Company', 'case').name, 'Tomás Navarro');
  assert.equal(getInterviewerPersona('Local Startup', 'mixed').name, 'Sofía Herrera');
});

test('Match scoring differentiates aligned SWE roles above PhD-only, German Werkstudent, and asset noise roles', () => {
  const alignedSwe: Opportunity = {
    ...baseOpp,
    id: 'swe_fit',
    title: 'Software Engineering Intern',
    company: 'Stripe',
    country: 'Mexico',
    modality: 'remote',
    requiredSkills: [],
    preferredSkills: [],
    description: 'Build reliable UIs using TypeScript, React, Python, and SQL.',
  };
  const phdOnly: Opportunity = {
    ...alignedSwe,
    id: 'phd_role',
    title: 'Research Intern, PhD, Summer 2027',
    description: 'Doctoral research in hardware simulation.',
  };
  const germanWerkstudent: Opportunity = {
    ...alignedSwe,
    id: 'de_role',
    title: 'Werkstudent im Bereich Digital Learning (w/m/div.)',
    country: 'Germany',
    modality: 'onsite',
    description: 'Unterstützung im operativen Betrieb.',
  };

  const sweScore = calculateOpportunityMatch(sampleDna, alignedSwe).score;
  const phdScore = calculateOpportunityMatch(sampleDna, phdOnly).score;
  const deScore = calculateOpportunityMatch(sampleDna, germanWerkstudent).score;
  assert.ok(sweScore > phdScore + 10, `Expected SWE (${sweScore}) > PhD (${phdScore}) + 10`);
  assert.ok(sweScore > deScore + 20, `Expected SWE (${sweScore}) > DE (${deScore}) + 20`);
});

test('Eligibility summary labels and weekly activity weekday letters localize cleanly in ES and EN', () => {
  assert.equal(
    getEligibilitySummaryLabel('en', { overall: 'eligible', counts: { noCumple: 0 } }),
    'Eligible based on known criteria',
  );
  assert.equal(
    getEligibilitySummaryLabel('en', { overall: 'ineligible', counts: { noCumple: 2 } }),
    'Missing 2 key requirements',
  );
  assert.equal(
    getEligibilitySummaryLabel('es', { overall: 'eligible', counts: { noCumple: 0 } }),
    'Compatible según los requisitos conocidos',
  );

  const now = new Date('2026-12-20T12:00:00Z');
  const esDays = computeWeeklyActivityStats([], [], now, 'es').days.map((d) => d.label);
  const enDays = computeWeeklyActivityStats([], [], now, 'en').days.map((d) => d.label);
  assert.ok(esDays.includes('X') && esDays.includes('J') && esDays.includes('D'));
  assert.ok(enDays.includes('W') && enDays.includes('F') && !enDays.includes('X') && !enDays.includes('D'));
});

test('Commercial plan limits, daily quota resets, Paddle signature check, PayPal helpers, and SEO route meta', () => {
  assert.equal(getPlanDefinition('free').limits.aiRequestsPerDay, 20);
  assert.equal(getPlanDefinition('pro').limits.aiRequestsPerDay, 400);
  assert.equal(getPlanDefinition('unknown-tier').id, 'free');

  const day1 = Date.parse('2026-12-20T12:00:00Z');
  const day2 = Date.parse('2026-12-21T12:00:00Z');
  let bucket = null;
  for (let i = 0; i < 20; i += 1) {
    const res = evaluateQuotaConsumption({ bucket, plan: 'free', metric: 'ai', nowMs: day1 });
    assert.equal(res.allowed, true);
    bucket = res.nextBucket;
  }
  const blocked = evaluateQuotaConsumption({ bucket, plan: 'free', metric: 'ai', nowMs: day1 });
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.remaining, 0);

  // Next UTC day resets counter cleanly
  const reset = evaluateQuotaConsumption({ bucket, plan: 'free', metric: 'ai', nowMs: day2 });
  assert.equal(reset.allowed, true);
  assert.equal(reset.used, 1);

  // Paddle Billing v2 signature timing/HMAC validation (ts=...;h1=...)
  const nowSec = 1766232000;
  const expectedHex = 'abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789';
  assert.equal(extractPaddleTimestamp(`ts=${nowSec - 10};h1=${expectedHex}`), String(nowSec - 10));
  assert.equal(
    computePaddleSignatureValid({
      signatureHeader: `ts=${nowSec - 10};h1=${expectedHex}`,
      nowEpochSec: nowSec,
      expectedHmacHex: expectedHex,
    }),
    true,
  );
  assert.equal(
    computePaddleSignatureValid({
      signatureHeader: `ts=${nowSec - 10};h1=${'0'.repeat(64)}`,
      nowEpochSec: nowSec,
      expectedHmacHex: expectedHex,
    }),
    false,
  );
  assert.equal(
    computePaddleSignatureValid({
      signatureHeader: `ts=${nowSec - 900};h1=${expectedHex}`,
      nowEpochSec: nowSec,
      expectedHmacHex: expectedHex,
    }),
    false,
  );

  // Paddle & PayPal environment API base & custom_id parsing
  assert.equal(resolvePaddleApiBase('sandbox'), 'https://sandbox-api.paddle.com');
  assert.equal(resolvePaddleApiBase('production'), 'https://api.paddle.com');
  assert.equal(resolvePayPalApiBase('sandbox'), 'https://api-m.sandbox.paypal.com');
  assert.equal(resolvePayPalApiBase('live'), 'https://api-m.paypal.com');
  assert.deepEqual(parsePayPalCustomId('uid_123|pro'), { uid: 'uid_123', plan: 'pro' });
  assert.equal(parsePayPalCustomId('uid_123|enterprise'), null);

  // SEO route metadata
  assert.equal(resolveSeoRouteMeta('/pricing').canonicalPath, '/pricing');
  assert.ok(resolveSeoRouteMeta('/companies/stripe').title.includes('Stripe'));
  assert.equal(resolveSeoRouteMeta('/internships/remote').canonicalPath, '/internships/remote');
});

test('Community benchmark aggregation and Manifest V3 Chrome Extension bundle generation', () => {
  const summaries = aggregateCommunityByCompany([
    ...INITIAL_COMMUNITY_BENCHMARKS,
    {
      ...INITIAL_COMMUNITY_BENCHMARKS[0],
      id: 'stripe_2',
      compensationMonthlyUsd: 9200,
      outcome: 'rejected',
      responseTimeDays: 11,
      oaTopics: ['API Design', 'Rate Limiter'],
    },
  ]);
  const stripe = summaries.find((s) => s.company === 'Stripe');
  assert.ok(stripe);
  assert.equal(stripe.reportsCount, 2);
  assert.equal(stripe.avgMonthlyUsd, 9000);
  assert.equal(stripe.avgResponseDays, 10);
  assert.equal(stripe.offerRatePct, 50);
  assert.equal(stripe.topTopics[0], 'API Design');

  const bundle = generateChromeExtensionBundle(sampleDna);
  const manifest = JSON.parse(bundle.manifestJson) as {
    manifest_version: number;
    content_scripts: Array<{ matches: string[] }>;
  };
  assert.equal(manifest.manifest_version, 3);
  assert.ok(manifest.content_scripts[0].matches.some((m) => m.includes('greenhouse.io')));
  assert.ok(manifest.content_scripts[0].matches.some((m) => m.includes('myworkdayjobs.com')));
  assert.ok(bundle.contentJs.includes(sampleDna.fullName));
  assert.ok(bundle.popupHtml.includes('popup.js'));
});


