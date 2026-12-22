import type { PlanTier } from '../types/radar';

export interface PlanQuotaLimits {
  aiRequestsPerDay: number;
  voiceMinutesPerDay: number;
  contactLookupsPerDay: number;
  cvVersionsMax: number;
  watchedCompaniesMax: number;
  emailDigestEnabled: boolean;
  csvExportEnabled: boolean;
  prioritySupport: boolean;
  b2bCohortAnalytics: boolean;
}

export interface PlanDefinition {
  id: PlanTier;
  name: string;
  taglineEs: string;
  taglineEn: string;
  monthlyUsd: number;
  annualMonthlyUsd: number;
  audienceEs: string;
  audienceEn: string;
  highlighted?: boolean;
  limits: PlanQuotaLimits;
}

export const PLAN_DEFINITIONS: PlanDefinition[] = [
  {
    id: 'free',
    name: 'Free',
    taglineEs: 'Para empezar tu búsqueda con orden y datos reales.',
    taglineEn: 'To organize your internship search with real ATS data.',
    monthlyUsd: 0,
    annualMonthlyUsd: 0,
    audienceEs: 'Estudiantes explorando oportunidades',
    audienceEn: 'Students exploring opportunities',
    limits: {
      aiRequestsPerDay: 20,
      voiceMinutesPerDay: 10,
      contactLookupsPerDay: 10,
      cvVersionsMax: 3,
      watchedCompaniesMax: 5,
      emailDigestEnabled: false,
      csvExportEnabled: true,
      prioritySupport: false,
      b2bCohortAnalytics: false,
    },
  },
  {
    id: 'plus',
    name: 'Plus',
    taglineEs: 'Para postular con constancia cada semana y no perder deadlines.',
    taglineEn: 'For consistent weekly applications with deadline protection.',
    monthlyUsd: 9,
    annualMonthlyUsd: 7,
    audienceEs: 'Candidatos activos de temporada',
    audienceEn: 'Active recruiting season candidates',
    limits: {
      aiRequestsPerDay: 100,
      voiceMinutesPerDay: 45,
      contactLookupsPerDay: 50,
      cvVersionsMax: 20,
      watchedCompaniesMax: 25,
      emailDigestEnabled: true,
      csvExportEnabled: true,
      prioritySupport: false,
      b2bCohortAnalytics: false,
    },
  },
  {
    id: 'pro',
    name: 'Pro',
    taglineEs: 'Para competir en Big Tech, Quant, Consultoría e IA.',
    taglineEn: 'For competitive Big Tech, Quant, Consulting, and AI loops.',
    monthlyUsd: 19,
    annualMonthlyUsd: 15,
    audienceEs: 'Candidatos buscando múltiples ofertas',
    audienceEn: 'Candidates targeting multiple offers',
    highlighted: true,
    limits: {
      aiRequestsPerDay: 400,
      voiceMinutesPerDay: 180,
      contactLookupsPerDay: 200,
      cvVersionsMax: 100,
      watchedCompaniesMax: 100,
      emailDigestEnabled: true,
      csvExportEnabled: true,
      prioritySupport: true,
      b2bCohortAnalytics: false,
    },
  },
  {
    id: 'university',
    name: 'University',
    taglineEs: 'Licencias institucionales para Career Centers y facultades.',
    taglineEn: 'Institutional licensing for Career Centers and universities.',
    monthlyUsd: 0,
    annualMonthlyUsd: 0,
    audienceEs: 'Cohortes de 50 a 10,000+ estudiantes',
    audienceEn: 'Cohorts from 50 to 10,000+ students',
    limits: {
      aiRequestsPerDay: 500,
      voiceMinutesPerDay: 240,
      contactLookupsPerDay: 250,
      cvVersionsMax: 100,
      watchedCompaniesMax: 100,
      emailDigestEnabled: true,
      csvExportEnabled: true,
      prioritySupport: true,
      b2bCohortAnalytics: true,
    },
  },
];

export function getPlanDefinition(plan: PlanTier | string | undefined | null): PlanDefinition {
  const match = PLAN_DEFINITIONS.find((p) => p.id === plan);
  return match ?? PLAN_DEFINITIONS[0];
}

export interface DailyQuotaBucket {
  dayKey: string;
  aiRequests: number;
  contactLookups: number;
  voiceSessions: number;
}

export type QuotaMetric = 'ai' | 'contact' | 'voice';

export function getCurrentDayKey(nowMs: number = Date.now()): string {
  return new Date(nowMs).toISOString().slice(0, 10);
}

export function getMetricLimitForPlan(plan: PlanTier, metric: QuotaMetric): number {
  const limits = getPlanDefinition(plan).limits;
  if (metric === 'contact') return limits.contactLookupsPerDay;
  if (metric === 'voice') return Math.max(2, Math.floor(limits.voiceMinutesPerDay / 5));
  return limits.aiRequestsPerDay;
}

export function evaluateQuotaConsumption(params: {
  bucket: DailyQuotaBucket | null;
  plan: PlanTier;
  metric: QuotaMetric;
  nowMs?: number;
}): {
  allowed: boolean;
  nextBucket: DailyQuotaBucket;
  used: number;
  limit: number;
  remaining: number;
} {
  const dayKey = getCurrentDayKey(params.nowMs);
  const current: DailyQuotaBucket =
    params.bucket && params.bucket.dayKey === dayKey
      ? params.bucket
      : { dayKey, aiRequests: 0, contactLookups: 0, voiceSessions: 0 };
  const limit = getMetricLimitForPlan(params.plan, params.metric);
  const field =
    params.metric === 'contact'
      ? 'contactLookups'
      : params.metric === 'voice'
        ? 'voiceSessions'
        : 'aiRequests';
  const usedBefore = current[field];
  if (usedBefore >= limit) {
    return {
      allowed: false,
      nextBucket: current,
      used: usedBefore,
      limit,
      remaining: 0,
    };
  }
  const nextBucket: DailyQuotaBucket = {
    ...current,
    [field]: usedBefore + 1,
  };
  const used = nextBucket[field];
  return {
    allowed: true,
    nextBucket,
    used,
    limit,
    remaining: Math.max(0, limit - used),
  };
}

export type BillingProvider = 'paddle' | 'paypal';

export function extractPaddleTimestamp(signatureHeader: string): string | null {
  const tsPart = signatureHeader
    .split(';')
    .map((p) => p.trim())
    .find((p) => p.startsWith('ts='));
  if (!tsPart) return null;
  const val = tsPart.slice(3);
  return /^\d+$/.test(val) ? val : null;
}

export function computePaddleSignatureValid(params: {
  signatureHeader: string;
  nowEpochSec: number;
  toleranceSec?: number;
  expectedHmacHex: string;
}): boolean {
  const tolerance = params.toleranceSec ?? 300;
  if (!params.signatureHeader || !params.expectedHmacHex) return false;
  const parts = params.signatureHeader.split(';').map((p) => p.trim());
  const tsPart = parts.find((p) => p.startsWith('ts='));
  const h1Parts = parts.filter((p) => p.startsWith('h1='));
  if (!tsPart || h1Parts.length === 0) return false;
  const timestamp = Number(tsPart.slice(3));
  if (!Number.isFinite(timestamp)) return false;
  if (Math.abs(params.nowEpochSec - timestamp) > tolerance) return false;
  const expected = params.expectedHmacHex.toLowerCase();
  for (const h1 of h1Parts) {
    const provided = h1.slice(3).toLowerCase();
    if (provided.length !== expected.length) continue;
    let diff = 0;
    for (let i = 0; i < provided.length; i += 1) {
      diff |= provided.charCodeAt(i) ^ expected.charCodeAt(i);
    }
    if (diff === 0) return true;
  }
  return false;
}

export function resolvePaddleApiBase(envRaw: string | undefined): string {
  const env = (envRaw || '').trim().toLowerCase();
  return env === 'production' || env === 'live'
    ? 'https://api.paddle.com'
    : 'https://sandbox-api.paddle.com';
}

export function resolvePayPalApiBase(envRaw: string | undefined): string {
  const env = (envRaw || '').trim().toLowerCase();
  return env === 'production' || env === 'live'
    ? 'https://api-m.paypal.com'
    : 'https://api-m.sandbox.paypal.com';
}

export function parsePayPalCustomId(
  customId: string | undefined | null,
): { uid: string; plan: PlanTier } | null {
  if (!customId || typeof customId !== 'string') return null;
  const trimmed = customId.trim();
  const [rawUid, rawPlan] = trimmed.split('|');
  const uid = (rawUid || '').trim().slice(0, 128);
  const plan = (rawPlan || '').trim().toLowerCase();
  if (!uid) return null;
  if (plan === 'plus' || plan === 'pro' || plan === 'university') {
    return { uid, plan };
  }
  return null;
}

export interface SeoRouteMeta {
  title: string;
  description: string;
  canonicalPath: string;
}

const CATEGORY_SEO: Record<string, { label: string; desc: string }> = {
  'software-engineering': {
    label: 'Software Engineering Internships',
    desc: 'Browse verified live software engineering internships directly from official ATS portals including Greenhouse, Ashby, Lever, Amazon, Google, and Microsoft.',
  },
  'data-science': {
    label: 'Data Science & ML Internships',
    desc: 'Discover verified data science, analytics, and machine learning internships with transparent eligibility checks and tailored CV tools.',
  },
  remote: {
    label: 'Remote Internships Worldwide',
    desc: 'Find paid remote internships open to global students with instant eligibility matching and deadline alerts.',
  },
  'product-management': {
    label: 'Product Management Internships',
    desc: 'Explore verified product management internships, compare compensation, and prepare for case interviews.',
  },
  finance: {
    label: 'Finance & Quant Internships',
    desc: 'Track verified finance, investment banking, and quantitative trading internships from top global institutions.',
  },
};

export function resolveSeoRouteMeta(pathname: string): SeoRouteMeta {
  const clean = pathname.split('?')[0].replace(/\/+$/, '') || '/';
  if (clean === '/pricing') {
    return {
      title: 'Pricing & Plans — Internship Radar',
      description: 'Compare Free, Plus, Pro, and University plans for Internship Radar. Start free with live ATS job discovery and upgrade when you need higher AI limits.',
      canonicalPath: '/pricing',
    };
  }
  if (clean === '/privacy') {
    return {
      title: 'Privacy Policy — Internship Radar',
      description: 'Learn how Internship Radar protects your Career DNA, uploaded CVs, and account data with export and deletion controls.',
      canonicalPath: '/privacy',
    };
  }
  if (clean === '/terms') {
    return {
      title: 'Terms of Service — Internship Radar',
      description: 'Terms of Service, billing policy, and responsible use guidelines for Internship Radar.',
      canonicalPath: '/terms',
    };
  }
  if (clean.startsWith('/internships/')) {
    const slug = clean.slice('/internships/'.length).toLowerCase();
    const hit = CATEGORY_SEO[slug];
    if (hit) {
      return {
        title: `${hit.label} — Internship Radar`,
        description: hit.desc,
        canonicalPath: `/internships/${slug}`,
      };
    }
  }
  if (clean.startsWith('/companies/')) {
    const rawSlug = clean.slice('/companies/'.length).replace(/[^a-zA-Z0-9-]/g, '');
    if (rawSlug) {
      const display = rawSlug
        .split('-')
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
        .join(' ');
      return {
        title: `${display} Internships & Interview Prep — Internship Radar`,
        description: `View active ${display} internship roles, recruiter contact patterns, interview prep rubrics, and application tracking inside Internship Radar.`,
        canonicalPath: `/companies/${rawSlug.toLowerCase()}`,
      };
    }
  }
  return {
    title: 'Internship Radar — Find verified internships & land offers',
    description: 'Discover live internships from official ATS portals, check eligibility, tailor ATS-ready CVs, practice mock interviews, and track every application in one place.',
    canonicalPath: '/',
  };
}
