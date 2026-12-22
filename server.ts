import express from 'express';
import http from 'http';
import fs from 'node:fs';
import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import net from 'node:net';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, type WebSocket } from 'ws';
import { extractText } from 'unpdf';
import mammoth from 'mammoth';
import {
  GoogleGenAI,
  Modality,
  Type,
  type LiveServerMessage,
} from '@google/genai';
import { VERIFIED_PROGRAMS } from './src/data/verifiedPrograms.ts';
import {
  FORTUNE_GLOBAL_500_COMPANIES,
  FORTUNE_GLOBAL_500_OPPORTUNITIES,
} from './src/data/fortuneGlobal500.ts';
import {
  classifyEarlyCareerPosting,
  deduplicateOpportunities,
  inferVisaAndInternationalFlags,
  normalizeLocationCountry,
} from './src/utils/jobAggregator.ts';
import {
  isGenericDirectoryListing,
  isInternshipOpportunity,
  normalizeCompanyLookupKey,
  parseGoogleCareersHtml,
  resolveGlobal500Rank,
  transformAmazonJob,
  transformMicrosoftPosition,
  transformSimplifyListing,
  type AmazonRawJob,
  type MicrosoftRawPosition,
  type SimplifyRawListing,
} from './src/utils/specificJobsFeed.ts';
import {
  detectEmptyOrScannedExtract,
  parseResumePlainText,
} from './src/utils/resumeParser.ts';
import { extractPostedSalaryText } from './src/utils/filterPresets.ts';
import {
  classifyMailProviderFromMx,
  estimateContactEmails,
  extractValidEmailsFromText,
  getKnownEmailPattern,
  inferCompanyDomain,
  sanitizeDomain,
  sanitizeEmailAddress,
  type ContactEmailCandidate,
  type ContactLookupResult,
  type EmailFormatPattern,
} from './src/utils/contactLookup.ts';
import {
  createSlidingWindowLimiter,
  safeJsonParse,
  sanitizeHttpUrl,
  sanitizePlainText,
  sanitizeStringArray,
} from './src/utils/security.ts';
import {
  PLAN_DEFINITIONS,
  computePaddleSignatureValid,
  evaluateQuotaConsumption,
  extractPaddleTimestamp,
  getCurrentDayKey,
  getMetricLimitForPlan,
  parsePayPalCustomId,
  resolvePaddleApiBase,
  resolvePayPalApiBase,
  resolveSeoRouteMeta,
  type DailyQuotaBucket,
  type QuotaMetric,
} from './src/utils/commercial.ts';
import type { CareerDna, Opportunity, PlanTier } from './src/types/radar.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

function hasConfiguredGeminiKey(): string | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return apiKey;
}

let cachedDefaultAi: GoogleGenAI | null = null;
let cachedV1BetaAi: GoogleGenAI | null = null;
let cachedKeyUsed: string | null = null;

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = hasConfiguredGeminiKey();
  if (!apiKey) return null;
  if (cachedDefaultAi && cachedKeyUsed === apiKey) return cachedDefaultAi;
  cachedKeyUsed = apiKey;
  cachedDefaultAi = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
  return cachedDefaultAi;
}

function getGeminiV1BetaClient(): GoogleGenAI | null {
  const apiKey = hasConfiguredGeminiKey();
  if (!apiKey) return null;
  if (cachedV1BetaAi && cachedKeyUsed === apiKey) return cachedV1BetaAi;
  cachedKeyUsed = apiKey;
  cachedV1BetaAi = new GoogleGenAI({
    apiKey,
    apiVersion: 'v1beta',
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
  return cachedV1BetaAi;
}

function stripHtml(raw: string): string {
  return raw
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

const KNOWN_TECH_SKILLS = [
  'TypeScript',
  'JavaScript',
  'React',
  'Python',
  'Java',
  'C++',
  'Go',
  'SQL',
  'Node.js',
  'Docker',
  'Kubernetes',
  'Git',
  'Linux',
  'Machine Learning',
  'Data Analysis',
  'Figma',
  'AWS',
  'GCP',
  'APIs',
  'Research',
];

function extractKnownSkills(text: string): string[] {
  const lower = text.toLowerCase();
  return KNOWN_TECH_SKILLS.filter((skill) => lower.includes(skill.toLowerCase())).slice(0, 8);
}

function sanitizeId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
}

interface CacheEntry {
  fetchedAt: number;
  items: Opportunity[];
  sourcesChecked: string[];
}

const FEED_DISK_CACHE_PATH = '/tmp/ir-feed-cache.json';
const UNIVERSITY_INQUIRIES_PATH = '/tmp/ir-university-inquiries.json';

function loadDiskFeedCache(): CacheEntry | null {
  try {
    if (!fs.existsSync(FEED_DISK_CACHE_PATH)) return null;
    const raw = fs.readFileSync(FEED_DISK_CACHE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as CacheEntry;
    if (!parsed || !Array.isArray(parsed.items) || !parsed.fetchedAt) return null;
    return parsed;
  } catch {
    return null;
  }
}

function saveDiskFeedCache(entry: CacheEntry) {
  try {
    fs.writeFileSync(FEED_DISK_CACHE_PATH, JSON.stringify(entry), 'utf8');
  } catch {
    // Non-fatal on ephemeral containers
  }
}

let liveFeedCache: CacheEntry | null = loadDiskFeedCache();
let inFlightFeedPromise: Promise<{
  opportunities: Opportunity[];
  sourcesChecked: string[];
  lastUpdatedAt: string;
  nextRefreshAt: string;
}> | null = null;
const CACHE_TTL_MS = 10 * 60 * 1000;
const AUTO_REFRESH_INTERVAL_MS = 15 * 60 * 1000;

interface FirebaseAuthIdentity {
  uid: string;
  email: string | null;
  emailVerified: boolean;
}

let firebaseProjectIdCached: string | null = null;
function getFirebaseProjectId(): string {
  if (firebaseProjectIdCached !== null) return firebaseProjectIdCached;
  try {
    const cfgPath = path.join(__dirname, 'firebase-applet-config.json');
    const parentCfgPath = path.join(__dirname, '..', 'firebase-applet-config.json');
    const target = fs.existsSync(cfgPath) ? cfgPath : parentCfgPath;
    if (fs.existsSync(target)) {
      const cfg = JSON.parse(fs.readFileSync(target, 'utf8')) as { projectId?: string };
      firebaseProjectIdCached = cfg.projectId || '';
      return firebaseProjectIdCached;
    }
  } catch {
    // Ignore config read errors
  }
  firebaseProjectIdCached = process.env.FIREBASE_PROJECT_ID || '';
  return firebaseProjectIdCached;
}

let googleJwkCache: { fetchedAt: number; keys: Map<string, crypto.KeyObject> } | null = null;
async function getGoogleCertKey(kid: string): Promise<crypto.KeyObject | null> {
  if (!googleJwkCache || Date.now() - googleJwkCache.fetchedAt > 3_600_000) {
    try {
      const resp = await fetch(
        'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com',
      );
      if (!resp.ok) return null;
      const body = (await resp.json()) as { keys?: Array<Record<string, unknown>> };
      const map = new Map<string, crypto.KeyObject>();
      for (const jwk of body.keys ?? []) {
        const keyId = typeof jwk.kid === 'string' ? jwk.kid : '';
        if (!keyId) continue;
        try {
          map.set(keyId, crypto.createPublicKey({ key: jwk as never, format: 'jwk' }));
        } catch {
          // Skip unsupported key
        }
      }
      googleJwkCache = { fetchedAt: Date.now(), keys: map };
    } catch {
      return null;
    }
  }
  return googleJwkCache.keys.get(kid) ?? null;
}

function base64UrlToBuffer(input: string): Buffer {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/');
  return Buffer.from(padded + '='.repeat((4 - (padded.length % 4)) % 4), 'base64');
}

async function verifyFirebaseIdToken(token: string): Promise<FirebaseAuthIdentity | null> {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const projectId = getFirebaseProjectId();
  if (!projectId) return null;
  try {
    const header = JSON.parse(base64UrlToBuffer(parts[0]).toString('utf8')) as {
      alg?: string;
      kid?: string;
    };
    if (header.alg !== 'RS256' || !header.kid) return null;
    const key = await getGoogleCertKey(header.kid);
    if (!key) return null;
    const signedData = Buffer.from(`${parts[0]}.${parts[1]}`, 'utf8');
    const signature = base64UrlToBuffer(parts[2]);
    const valid = crypto.verify('RSA-SHA256', signedData, key, signature);
    if (!valid) return null;
    const payload = JSON.parse(base64UrlToBuffer(parts[1]).toString('utf8')) as {
      aud?: string;
      iss?: string;
      exp?: number;
      sub?: string;
      email?: string;
      email_verified?: boolean;
    };
    const nowSec = Math.floor(Date.now() / 1000);
    if (payload.aud !== projectId) return null;
    if (payload.iss !== `https://securetoken.google.com/${projectId}`) return null;
    if (!payload.exp || payload.exp <= nowSec) return null;
    if (!payload.sub || typeof payload.sub !== 'string') return null;
    return {
      uid: payload.sub,
      email: typeof payload.email === 'string' ? payload.email : null,
      emailVerified: Boolean(payload.email_verified),
    };
  } catch {
    return null;
  }
}

const dailyQuotaStore = new Map<string, DailyQuotaBucket>();
// Verified server-only plan overrides (updated exclusively by verified Paddle and PayPal webhook events)
const serverVerifiedPlans = new Map<string, PlanTier>();

function resolveQuotaKey(identity: FirebaseAuthIdentity | null, ip: string): string {
  return identity ? `uid:${identity.uid}` : `ip:${ip}`;
}

function resolveEffectivePlan(identity: FirebaseAuthIdentity | null): PlanTier {
  if (!identity) return 'free';
  return serverVerifiedPlans.get(identity.uid) ?? 'free';
}

function consumeDailyQuota(params: {
  identity: FirebaseAuthIdentity | null;
  ip: string;
  metric: QuotaMetric;
}) {
  const key = resolveQuotaKey(params.identity, params.ip);
  const plan = resolveEffectivePlan(params.identity);
  const result = evaluateQuotaConsumption({
    bucket: dailyQuotaStore.get(key) ?? null,
    plan,
    metric: params.metric,
  });
  dailyQuotaStore.set(key, result.nextBucket);
  if (dailyQuotaStore.size > 5000) {
    const firstKey = dailyQuotaStore.keys().next().value;
    if (firstKey) dailyQuotaStore.delete(firstKey);
  }
  return { ...result, plan };
}

function readCommercialFlags() {
  const paddleEnvRaw = (process.env.PADDLE_ENV || '').trim().toLowerCase();
  const paypalEnvRaw = (process.env.PAYPAL_ENV || '').trim().toLowerCase();
  return {
    paddleConfigured: Boolean(process.env.PADDLE_API_KEY?.trim()),
    paddleWebhookConfigured: Boolean(process.env.PADDLE_WEBHOOK_SECRET?.trim()),
    paddleEnv: paddleEnvRaw === 'production' || paddleEnvRaw === 'live' ? 'production' : 'sandbox',
    paypalConfigured: Boolean(
      process.env.PAYPAL_CLIENT_ID?.trim() && process.env.PAYPAL_CLIENT_SECRET?.trim(),
    ),
    paypalWebhookConfigured: Boolean(process.env.PAYPAL_WEBHOOK_ID?.trim()),
    paypalEnv: paypalEnvRaw === 'production' || paypalEnvRaw === 'live' ? 'production' : 'sandbox',
    resendConfigured: Boolean(process.env.RESEND_API_KEY?.trim() && process.env.RESEND_FROM_EMAIL?.trim()),
    analyticsConfigured: Boolean(process.env.VITE_POSTHOG_KEY?.trim()),
    sentryConfigured: Boolean(process.env.VITE_SENTRY_DSN?.trim()),
  };
}

async function fetchPayPalAccessToken(baseUrl: string): Promise<string | null> {
  const clientId = process.env.PAYPAL_CLIENT_ID?.trim();
  const clientSecret = process.env.PAYPAL_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) return null;
  const basic = Buffer.from(`${clientId}:${clientSecret}`, 'utf8').toString('base64');
  const tokenRes = await fetch(`${baseUrl}/v1/oauth2/token`, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${basic}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: 'grant_type=client_credentials',
  });
  if (!tokenRes.ok) return null;
  const data = (await tokenRes.json()) as { access_token?: string };
  return data.access_token || null;
}

function escapeHtmlSafe(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const GREENHOUSE_COMPANIES: Array<{ slug: string; name: string }> = [
  { slug: 'stripe', name: 'Stripe' },
  { slug: 'databricks', name: 'Databricks' },
  { slug: 'anthropic', name: 'Anthropic' },
  { slug: 'cloudflare', name: 'Cloudflare' },
  { slug: 'coinbase', name: 'Coinbase' },
  { slug: 'airbnb', name: 'Airbnb' },
  { slug: 'figma', name: 'Figma' },
  { slug: 'lyft', name: 'Lyft' },
  { slug: 'duolingo', name: 'Duolingo' },
  { slug: 'scaleai', name: 'Scale AI' },
  { slug: 'pinterest', name: 'Pinterest' },
  { slug: 'brex', name: 'Brex' },
  { slug: 'mongodb', name: 'MongoDB' },
  { slug: 'waymo', name: 'Waymo' },
  { slug: 'spacex', name: 'SpaceX' },
  { slug: 'instacart', name: 'Instacart' },
  { slug: 'affirm', name: 'Affirm' },
  { slug: 'chime', name: 'Chime' },
  { slug: 'roblox', name: 'Roblox' },
  { slug: 'asana', name: 'Asana' },
  { slug: 'reddit', name: 'Reddit' },
  { slug: 'gitlab', name: 'GitLab' },
  { slug: 'discord', name: 'Discord' },
  { slug: 'dropbox', name: 'Dropbox' },
  { slug: 'twitch', name: 'Twitch' },
  { slug: 'elastic', name: 'Elastic' },
  { slug: 'vercel', name: 'Vercel' },
  { slug: 'robinhood', name: 'Robinhood' },
  { slug: 'okta', name: 'Okta' },
  { slug: 'toast', name: 'Toast' },
  { slug: 'samsara', name: 'Samsara' },
  { slug: 'twilio', name: 'Twilio' },
  { slug: 'mozilla', name: 'Mozilla' },
  { slug: 'epicgames', name: 'Epic Games' },
  { slug: 'riotgames', name: 'Riot Games' },
  { slug: 'coursera', name: 'Coursera' },
  { slug: 'mercury', name: 'Mercury' },
  { slug: 'gusto', name: 'Gusto' },
  { slug: 'carta', name: 'Carta' },
  { slug: 'nuro', name: 'Nuro' },
  { slug: 'applovin', name: 'AppLovin' },
  { slug: 'airtable', name: 'Airtable' },
  { slug: 'cockroachlabs', name: 'Cockroach Labs' },
  { slug: 'netlify', name: 'Netlify' },
  { slug: 'planetscale', name: 'PlanetScale' },
  { slug: 'canonical', name: 'Canonical' },
  { slug: 'anduril', name: 'Anduril' },
  { slug: 'sentry', name: 'Sentry' },
  { slug: 'hp', name: 'HP' },
  { slug: 'disney', name: 'Walt Disney' },
  { slug: 'coupang', name: 'Coupang' },
  { slug: 'galaxy', name: 'Galaxy Digital' },
  { slug: 'block', name: 'Block' },
  { slug: 'datadog', name: 'Datadog' },
  { slug: 'zscaler', name: 'Zscaler' },
  { slug: 'doordashusa', name: 'DoorDash' },
  { slug: 'squarespace', name: 'Squarespace' },
  { slug: 'intercom', name: 'Intercom' },
  { slug: 'flexport', name: 'Flexport' },
  { slug: 'fastly', name: 'Fastly' },
  { slug: 'pagerduty', name: 'PagerDuty' },
  { slug: 'benchling', name: 'Benchling' },
  { slug: 'lattice', name: 'Lattice' },
  { slug: 'grammarly', name: 'Grammarly' },
  { slug: 'checkr', name: 'Checkr' },
  { slug: 'amplitude', name: 'Amplitude' },
  { slug: 'digitalocean', name: 'DigitalOcean' },
  { slug: 'launchdarkly', name: 'LaunchDarkly' },
  { slug: 'newrelic', name: 'New Relic' },
  { slug: 'braze', name: 'Braze' },
  // Verified major non-tech & tech boards (Automotive, Aerospace, Finance/Quant, Media, Consumer)
  { slug: 'lucidmotors', name: 'Lucid Motors' },
  { slug: 'rocketlab', name: 'Rocket Lab' },
  { slug: 'relativity', name: 'Relativity Space' },
  { slug: 'archer', name: 'Archer Aviation' },
  { slug: 'point72', name: 'Point72' },
  { slug: 'imc', name: 'IMC Trading' },
  { slug: 'drweng', name: 'DRW' },
  { slug: 'aqr', name: 'AQR Capital' },
  { slug: 'akunacapital', name: 'Akuna Capital' },
  { slug: 'roku', name: 'Roku' },
  { slug: 'peloton', name: 'Peloton' },
  { slug: 'optiverus', name: 'Optiver' },
  { slug: 'jumptrading', name: 'Jump Trading' },
  { slug: 'virtu', name: 'Virtu Financial' },
];

const ASHBY_COMPANIES: Array<{ slug: string; name: string }> = [
  { slug: 'openai', name: 'OpenAI' },
  { slug: 'notion', name: 'Notion' },
  { slug: 'linear', name: 'Linear' },
  { slug: 'perplexity', name: 'Perplexity' },
  { slug: 'cohere', name: 'Cohere' },
  { slug: 'supabase', name: 'Supabase' },
  { slug: 'replit', name: 'Replit' },
  { slug: 'ramp', name: 'Ramp' },
  { slug: 'modal', name: 'Modal' },
  { slug: 'vanta', name: 'Vanta' },
  { slug: 'posthog', name: 'PostHog' },
  { slug: 'langchain', name: 'LangChain' },
  { slug: 'elevenlabs', name: 'ElevenLabs' },
  { slug: 'deel', name: 'Deel' },
  { slug: 'cursor', name: 'Cursor' },
  { slug: 'harvey', name: 'Harvey' },
  { slug: 'baseten', name: 'Baseten' },
  { slug: 'crusoe', name: 'Crusoe Energy' },
  { slug: 'mercor', name: 'Mercor' },
  { slug: 'decagon', name: 'Decagon' },
  { slug: 'sierra', name: 'Sierra' },
  { slug: 'cognition', name: 'Cognition' },
];

const LEVER_COMPANIES: Array<{ slug: string; name: string }> = [
  { slug: 'palantir', name: 'Palantir Technologies' },
  { slug: 'zoox', name: 'Zoox' },
  { slug: 'binance', name: 'Binance' },
  { slug: 'plaid', name: 'Plaid' },
  { slug: 'netflix', name: 'Netflix' },
  { slug: 'matchgroup', name: 'Match Group' },
];

const SMARTRECRUITERS_COMPANIES: Array<{ slug: string; name: string; query?: string }> = [
  { slug: 'BoschGroup', name: 'Bosch Group', query: 'intern' },
  { slug: 'BoschGroup', name: 'Bosch Group' },
  { slug: 'Veolia', name: 'Veolia Environnement', query: 'intern' },
  { slug: 'Veolia', name: 'Veolia Environnement' },
  { slug: 'Continental', name: 'Continental' },
  { slug: 'femsa', name: 'Fomento Económico Mexicano' },
  { slug: 'Eurofins', name: 'Eurofins', query: 'intern' },
  { slug: 'Equinox', name: 'Equinox' },
  { slug: 'Visa', name: 'Visa', query: 'intern' },
  { slug: 'Sanofi', name: 'Sanofi', query: 'intern' },
  { slug: 'WesternDigital', name: 'Western Digital', query: 'intern' },
  { slug: 'NielsenIQ', name: 'NielsenIQ', query: 'intern' },
  { slug: 'AveryDennison', name: 'Avery Dennison', query: 'intern' },
];

async function fetchWithTimeout(url: string, timeoutMs = 4500): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json', 'User-Agent': 'InternshipRadar/1.0' },
    });
  } finally {
    clearTimeout(timer);
  }
}

async function fetchLivePublicOpportunities(forceRefresh = false): Promise<{
  opportunities: Opportunity[];
  sourcesChecked: string[];
  lastUpdatedAt: string;
  nextRefreshAt: string;
}> {
  if (!forceRefresh && liveFeedCache && Date.now() - liveFeedCache.fetchedAt < CACHE_TTL_MS) {
    return {
      opportunities: liveFeedCache.items,
      sourcesChecked: liveFeedCache.sourcesChecked,
      lastUpdatedAt: new Date(liveFeedCache.fetchedAt).toISOString(),
      nextRefreshAt: new Date(liveFeedCache.fetchedAt + AUTO_REFRESH_INTERVAL_MS).toISOString(),
    };
  }

  if (inFlightFeedPromise) {
    return inFlightFeedPromise;
  }

  inFlightFeedPromise = (async () => {
    try {
      return await runLivePublicOpportunitiesFetch();
    } finally {
      inFlightFeedPromise = null;
    }
  })();

  return inFlightFeedPromise;
}

async function runLivePublicOpportunitiesFetch(): Promise<{
  opportunities: Opportunity[];
  sourcesChecked: string[];
  lastUpdatedAt: string;
  nextRefreshAt: string;
}> {

  const todayStr = new Date().toISOString().slice(0, 10);
  const collected: Opportunity[] = [...VERIFIED_PROGRAMS];
  const sourcesSet = new Set<string>(['Official Program Portals', 'Fortune Global 500']);

  const arbeitnowPages = [1, 2, 3, 4, 5];

  const [
    remotiveRes,
    remoteOkRes,
    jobicyRes,
    himalayasRes,
    ...restResults
  ] = await Promise.allSettled([
    fetchWithTimeout('https://remotive.com/api/remote-jobs'),
    fetchWithTimeout('https://remoteok.com/api'),
    fetchWithTimeout('https://jobicy.com/api/v2/remote-jobs?count=100'),
    fetchWithTimeout('https://himalayas.app/jobs/api?limit=100'),
    ...arbeitnowPages.map((p) =>
      fetchWithTimeout(`https://www.arbeitnow.com/api/job-board-api?page=${p}`),
    ),
    ...LEVER_COMPANIES.map((c) =>
      fetchWithTimeout(`https://api.lever.co/v0/postings/${c.slug}?mode=json`),
    ),
    ...ASHBY_COMPANIES.map((c) =>
      fetchWithTimeout(`https://api.ashbyhq.com/posting-api/job-board/${c.slug}`),
    ),
    ...SMARTRECRUITERS_COMPANIES.map((c) =>
      fetchWithTimeout(
        `https://api.smartrecruiters.com/v1/companies/${c.slug}/postings?limit=100${
          c.query ? `&q=${encodeURIComponent(c.query)}` : ''
        }`,
      ),
    ),
    ...GREENHOUSE_COMPANIES.map((c) =>
      fetchWithTimeout(`https://boards-api.greenhouse.io/v1/boards/${c.slug}/jobs`),
    ),
  ]);

  const arbeitnowResults = restResults.slice(0, arbeitnowPages.length);
  const leverResults = restResults.slice(
    arbeitnowPages.length,
    arbeitnowPages.length + LEVER_COMPANIES.length,
  );
  const ashbyStart = arbeitnowPages.length + LEVER_COMPANIES.length;
  const ashbyResults = restResults.slice(ashbyStart, ashbyStart + ASHBY_COMPANIES.length);
  const srStart = ashbyStart + ASHBY_COMPANIES.length;
  const srResults = restResults.slice(srStart, srStart + SMARTRECRUITERS_COMPANIES.length);
  const greenhouseResults = restResults.slice(srStart + SMARTRECRUITERS_COMPANIES.length);

  // 1. Official Corporate Greenhouse ATS Boards (FAANG+ & Tech)
  let ghActiveBoards = 0;
  for (let i = 0; i < GREENHOUSE_COMPANIES.length; i += 1) {
    const company = GREENHOUSE_COMPANIES[i];
    const res = greenhouseResults[i];
    if (!res || res.status !== 'fulfilled' || !res.value.ok) continue;
    try {
      const json = (await res.value.json()) as {
        jobs?: Array<{
          id: number;
          title: string;
          absolute_url: string;
          updated_at?: string;
          location?: { name?: string };
          departments?: Array<{ name?: string }>;
        }>;
      };
      ghActiveBoards += 1;
      const jobs = json.jobs ?? [];
      for (const job of jobs) {
        const safeUrl = sanitizeHttpUrl(job.absolute_url);
        if (!safeUrl) continue;
        const safeTitle = sanitizePlainText(job.title, 180);
        if (!safeTitle) continue;
        const rawLoc = sanitizePlainText(job.location?.name, 120) || 'United States';
        const loc = normalizeLocationCountry(rawLoc);
        const cls = classifyEarlyCareerPosting(safeTitle, '', loc.isRemote);
        if (!cls.isEarlyCareer) continue;

        const dept = sanitizePlainText(job.departments?.[0]?.name, 100) || 'Engineering & Product';
        const extractedSkills = extractKnownSkills(`${safeTitle} ${dept}`);
        const visaFlags = inferVisaAndInternationalFlags(`${safeTitle} ${rawLoc}`, loc.country, loc.isRemote);
        const postedPay = extractPostedSalaryText(safeTitle);
        collected.push({
          id: sanitizeId(`gh_${company.slug}_${job.id}`),
          title: safeTitle,
          company: company.name,
          category: cls.category,
          country: loc.country,
          city: loc.city,
          modality: loc.isRemote ? 'remote' : 'onsite',
          compensationType: 'paid',
          compensationText: postedPay || `Compensación corporativa (${company.name} Careers)`,
          educationLevel: cls.educationLevel,
          area: dept,
          minExperienceYears: cls.minExperienceYears,
          internationalEligible: visaFlags.internationalEligible,
          sponsorship: visaFlags.sponsorship,
          languages: ['English'],
          duration: cls.category.includes('intern')
            ? '10 to 16 weeks (típico)'
            : 'Full-time / Early Career',
          minAge: 18,
          requiredSkills: extractedSkills,
          preferredSkills: [],
          specificRequirements: [],
          description: `Vacante oficial de ${company.name} (${dept}) en ${rawLoc}. Postulación directa en el portal oficial corporativo.`,
          source: `${company.name} ATS (Greenhouse)`,
          sourceUrl: safeUrl,
          publishedAt: job.updated_at ? job.updated_at.slice(0, 10) : null,
          verifiedAt: todayStr,
          deadline: null,
          availabilityStatus: 'active',
        });
      }
    } catch {
      // Ignore malformed Greenhouse payload
    }
  }
  if (ghActiveBoards > 0) {
    sourcesSet.add(`Greenhouse ATS (${ghActiveBoards} empresas)`);
  }

  // 2. Official Ashby Corporate ATS Boards (OpenAI, Notion, Linear, Perplexity, Cohere, etc.)
  let ashbyActiveBoards = 0;
  for (let i = 0; i < ASHBY_COMPANIES.length; i += 1) {
    const company = ASHBY_COMPANIES[i];
    const res = ashbyResults[i];
    if (!res || res.status !== 'fulfilled' || !res.value.ok) continue;
    try {
      const json = (await res.value.json()) as {
        jobs?: Array<{
          id: string;
          title: string;
          jobUrl?: string;
          applyUrl?: string;
          location?: string;
          department?: string;
          team?: string;
          employmentType?: string;
          isRemote?: boolean;
          publishedAt?: string;
          descriptionPlain?: string;
          compensation?: { compensationTierSummary?: string };
        }>;
      };
      ashbyActiveBoards += 1;
      for (const job of json.jobs ?? []) {
        const safeUrl = sanitizeHttpUrl(job.jobUrl || job.applyUrl);
        const safeTitle = sanitizePlainText(job.title, 180);
        if (!safeUrl || !safeTitle) continue;
        const rawLoc = sanitizePlainText(job.location, 120) || 'United States';
        const loc = normalizeLocationCountry(rawLoc);
        const isRemote = Boolean(job.isRemote || loc.isRemote);
        const empType = sanitizePlainText(job.employmentType, 60);
        const cls = classifyEarlyCareerPosting(safeTitle, empType, isRemote);
        if (!cls.isEarlyCareer && !/intern/i.test(empType)) continue;

        const dept = sanitizePlainText(job.department || job.team, 100) || 'Engineering & AI';
        const postedPay =
          extractPostedSalaryText(job.compensation?.compensationTierSummary || '') ||
          extractPostedSalaryText(job.descriptionPlain || '') ||
          extractPostedSalaryText(safeTitle);
        collected.push({
          id: sanitizeId(`ashby_${company.slug}_${job.id}`),
          title: safeTitle,
          company: company.name,
          category: /intern/i.test(`${safeTitle} ${empType}`)
            ? isRemote
              ? 'remote-internship'
              : 'internship'
            : cls.category,
          country: loc.country,
          city: loc.city,
          modality: isRemote ? 'remote' : 'onsite',
          compensationType: 'paid',
          compensationText: postedPay || `Compensación corporativa (${company.name} Careers)`,
          educationLevel: cls.educationLevel,
          area: dept,
          minExperienceYears: cls.minExperienceYears,
          internationalEligible: 'unknown',
          sponsorship: 'unknown',
          languages: ['English'],
          duration: cls.category.includes('intern') ? '12 weeks (típico)' : 'Full-time / Early Career',
          minAge: 18,
          requiredSkills: extractKnownSkills(`${safeTitle} ${dept}`),
          preferredSkills: [],
          specificRequirements: [],
          description: `Vacante oficial de ${company.name} (${dept}) en ${rawLoc}. Postulación directa en el portal oficial Ashby.`,
          source: `${company.name} ATS (Ashby)`,
          sourceUrl: safeUrl,
          publishedAt: job.publishedAt ? job.publishedAt.slice(0, 10) : null,
          verifiedAt: todayStr,
          deadline: null,
          availabilityStatus: 'active',
        });
      }
    } catch {
      // Ignore malformed Ashby payload
    }
  }
  if (ashbyActiveBoards > 0) {
    sourcesSet.add(`Ashby ATS (${ashbyActiveBoards} empresas)`);
  }

  // 3. Lever Corporate ATS (Palantir, Zoox)
  let leverActiveBoards = 0;
  for (let i = 0; i < LEVER_COMPANIES.length; i += 1) {
    const company = LEVER_COMPANIES[i];
    const res = leverResults[i];
    if (!res || res.status !== 'fulfilled' || !res.value.ok) continue;
    try {
      const postings = (await res.value.json()) as Array<{
        id: string;
        text: string;
        hostedUrl: string;
        createdAt?: number;
        descriptionPlain?: string;
        salaryRange?: { min?: number; max?: number; currency?: string; interval?: string };
        categories?: {
          commitment?: string;
          location?: string;
          team?: string;
        };
      }>;
      leverActiveBoards += 1;
      for (const post of postings) {
        const safeUrl = sanitizeHttpUrl(post.hostedUrl);
        const safeTitle = sanitizePlainText(post.text, 180);
        if (!safeUrl || !safeTitle) continue;
        const rawLoc = sanitizePlainText(post.categories?.location, 120) || 'United States';
        const loc = normalizeLocationCountry(rawLoc);
        const commitment = sanitizePlainText(post.categories?.commitment, 80);
        const cls = classifyEarlyCareerPosting(safeTitle, commitment, loc.isRemote);
        if (!cls.isEarlyCareer && !/intern/i.test(commitment)) continue;

        const sr = post.salaryRange;
        const structuredPay =
          sr && typeof sr.min === 'number' && typeof sr.max === 'number' && sr.max > 0
            ? `${sr.currency === 'EUR' ? '€' : sr.currency === 'GBP' ? '£' : '$'}${sr.min.toLocaleString('en-US')}–${sr.max.toLocaleString('en-US')}/${
                /hour/i.test(sr.interval || '') ? 'hr' : /month/i.test(sr.interval || '') ? 'mo' : 'yr'
              }`
            : null;
        const postedPay =
          structuredPay || extractPostedSalaryText(post.descriptionPlain || '') || extractPostedSalaryText(safeTitle);

        collected.push({
          id: sanitizeId(`lever_${company.slug}_${post.id}`),
          title: safeTitle,
          company: company.name,
          category: /intern/i.test(`${safeTitle} ${commitment}`)
            ? loc.isRemote
              ? 'remote-internship'
              : 'internship'
            : cls.category,
          country: loc.country,
          city: loc.city,
          modality: loc.isRemote ? 'remote' : 'onsite',
          compensationType: 'paid',
          compensationText: postedPay || `Compensación corporativa (${company.name} Careers)`,
          educationLevel: cls.educationLevel,
          area: sanitizePlainText(post.categories?.team, 100) || 'Software & Engineering',
          minExperienceYears: cls.minExperienceYears,
          internationalEligible: 'unknown',
          sponsorship: 'unknown',
          languages: ['English'],
          duration: /intern/i.test(`${safeTitle} ${commitment}`) ? '10 to 12 weeks' : 'Full-time',
          minAge: 18,
          requiredSkills: extractKnownSkills(`${safeTitle} ${post.categories?.team || ''}`),
          preferredSkills: [],
          specificRequirements: [],
          description: `Vacante oficial de ${company.name} en ${rawLoc}. Redirección directa al portal Lever.`,
          source: `${company.name} ATS (Lever)`,
          sourceUrl: safeUrl,
          publishedAt: post.createdAt
            ? new Date(post.createdAt).toISOString().slice(0, 10)
            : null,
          verifiedAt: todayStr,
          deadline: null,
          availabilityStatus: 'active',
        });
      }
    } catch {
      // Ignore malformed Lever payload
    }
  }
  if (leverActiveBoards > 0) {
    sourcesSet.add(`Lever ATS (${leverActiveBoards} empresas)`);
  }

  // 4. Remotive Public API
  if (remotiveRes.status === 'fulfilled' && remotiveRes.value.ok) {
    try {
      const json = (await remotiveRes.value.json()) as {
        jobs?: Array<{
          id: number;
          url: string;
          title: string;
          company_name: string;
          category: string;
          publication_date?: string;
          candidate_required_location?: string;
          salary?: string;
          description?: string;
          tags?: string[];
        }>;
      };
      sourcesSet.add('Remotive API');
      for (const job of json.jobs ?? []) {
        const safeUrl = sanitizeHttpUrl(job.url);
        const safeTitle = sanitizePlainText(job.title, 180);
        const safeCompany = sanitizePlainText(job.company_name, 120);
        if (!safeUrl || !safeTitle || !safeCompany) continue;
        if (/\b(senior|sr\.?|staff|principal|head|director|vp)\b/i.test(safeTitle)) continue;

        const cleanDesc = stripHtml(job.description ?? '').slice(0, 380);
        const loc = normalizeLocationCountry(
          sanitizePlainText(job.candidate_required_location, 120) || 'Global',
        );
        const cls = classifyEarlyCareerPosting(safeTitle, cleanDesc, true);
        const visaFlags = inferVisaAndInternationalFlags(
          `${safeTitle} ${job.candidate_required_location || ''} ${cleanDesc}`,
          loc.country,
          true,
        );
        collected.push({
          id: sanitizeId(`remotive_${job.id}`),
          title: safeTitle,
          company: safeCompany,
          category: cls.isEarlyCareer ? cls.category : 'entry-level',
          country: loc.country,
          city: loc.city,
          modality: 'remote',
          compensationType: job.salary ? 'paid' : 'unspecified',
          compensationText: job.salary
            ? sanitizePlainText(job.salary, 120)
            : 'Compensación no especificada en el feed',
          educationLevel: cls.educationLevel,
          area: sanitizePlainText(job.category, 80) || 'Technology',
          minExperienceYears: cls.minExperienceYears,
          internationalEligible: visaFlags.internationalEligible,
          sponsorship: visaFlags.sponsorship,
          languages: ['English'],
          duration: 'Información no disponible',
          minAge: null,
          requiredSkills: job.tags?.length
            ? sanitizeStringArray(job.tags, 6, 50)
            : extractKnownSkills(cleanDesc),
          preferredSkills: [],
          specificRequirements: [],
          description: cleanDesc || 'Oferta remota obtenida directamente de la API pública de Remotive.',
          source: 'Remotive API',
          sourceUrl: safeUrl,
          publishedAt: job.publication_date ? job.publication_date.slice(0, 10) : null,
          verifiedAt: todayStr,
          deadline: null,
          availabilityStatus: 'active',
        });
      }
    } catch {
      // Ignore malformed external payload
    }
  }

  // 5. Arbeitnow Public API (Pages 1 to 5 — includes EU, Germany, remote & early-career roles)
  let arbeitnowLoaded = false;
  for (const res of arbeitnowResults) {
    if (res.status !== 'fulfilled' || !res.value.ok) continue;
    try {
      const json = (await res.value.json()) as {
        data?: Array<{
          slug: string;
          company_name: string;
          title: string;
          description: string;
          remote: boolean;
          url: string;
          tags?: string[];
          job_types?: string[];
          location: string;
          created_at?: number;
        }>;
      };
      arbeitnowLoaded = true;
      for (const item of json.data ?? []) {
        const safeUrl = sanitizeHttpUrl(item.url);
        const safeTitle = sanitizePlainText(item.title, 180);
        const safeCompany = sanitizePlainText(item.company_name, 120);
        if (!safeUrl || !safeTitle || !safeCompany) continue;

        const extra = (item.job_types ?? []).join(' ');
        const cls = classifyEarlyCareerPosting(safeTitle, extra, item.remote);
        const isSenior = /\b(senior|sr\.?|staff|principal|head|director|lead|vp|manager|leiter|abteilungsleiter)\b/i.test(safeTitle);
        if (isSenior && !cls.isEarlyCareer) continue;

        const cleanDesc = stripHtml(item.description ?? '').slice(0, 380);
        const loc = normalizeLocationCountry(sanitizePlainText(item.location, 120) || 'Germany');
        const visaFlags = inferVisaAndInternationalFlags(
          `${safeTitle} ${item.location || ''} ${cleanDesc}`,
          loc.country,
          Boolean(item.remote),
        );
        collected.push({
          id: sanitizeId(`arbeitnow_${item.slug}`),
          title: safeTitle,
          company: safeCompany,
          category: cls.isEarlyCareer ? cls.category : 'entry-level',
          country: loc.country,
          city: loc.city,
          modality: item.remote ? 'remote' : 'onsite',
          compensationType: 'unspecified',
          compensationText: 'Consultar compensación en fuente oficial',
          educationLevel: cls.educationLevel,
          area: sanitizePlainText(item.tags?.[0], 80) || 'Engineering & Operations',
          minExperienceYears: cls.minExperienceYears,
          internationalEligible: visaFlags.internationalEligible,
          sponsorship: visaFlags.sponsorship,
          languages: ['English'],
          duration: 'Información no disponible',
          minAge: null,
          requiredSkills: item.tags?.length
            ? sanitizeStringArray(item.tags, 6, 50)
            : extractKnownSkills(cleanDesc),
          preferredSkills: [],
          specificRequirements: [],
          description: cleanDesc || 'Publicación verificada vía API pública de Arbeitnow.',
          source: 'Arbeitnow API',
          sourceUrl: safeUrl,
          publishedAt: item.created_at
            ? new Date(item.created_at * 1000).toISOString().slice(0, 10)
            : null,
          verifiedAt: todayStr,
          deadline: null,
          availabilityStatus: 'active',
        });
      }
    } catch {
      // Ignore malformed external payload
    }
  }
  if (arbeitnowLoaded) {
    sourcesSet.add('Arbeitnow API');
  }

  // 6. RemoteOK Public API
  if (remoteOkRes.status === 'fulfilled' && remoteOkRes.value.ok) {
    try {
      const raw = (await remoteOkRes.value.json()) as Array<{
        id?: string | number;
        position?: string;
        company?: string;
        location?: string;
        tags?: string[];
        url?: string;
        date?: string;
        salary_min?: number;
        salary_max?: number;
        description?: string;
      }>;
      sourcesSet.add('RemoteOK API');
      for (const item of raw.slice(1, 140)) {
        const safeUrl = sanitizeHttpUrl(item.url);
        const safeTitle = sanitizePlainText(item.position, 180);
        const safeCompany = sanitizePlainText(item.company, 120);
        if (!safeTitle || !safeUrl || !safeCompany) continue;
        if (/\b(senior|sr\.?|staff|principal|head|director|lead|vp)\b/i.test(safeTitle)) continue;
        const loc = normalizeLocationCountry(sanitizePlainText(item.location, 120) || 'Global');
        const cls = classifyEarlyCareerPosting(safeTitle, '', true);
        const hasSalary = Boolean(item.salary_min && item.salary_max);
        const rawCleanDesc = stripHtml(item.description ?? '').slice(0, 380);
        const visaFlags = inferVisaAndInternationalFlags(
          `${safeTitle} ${item.location || ''} ${rawCleanDesc}`,
          loc.country,
          true,
        );
        collected.push({
          id: sanitizeId(`remoteok_${item.id ?? safeTitle}`),
          title: safeTitle,
          company: safeCompany,
          category: cls.isEarlyCareer ? cls.category : 'entry-level',
          country: loc.country,
          city: loc.city,
          modality: 'remote',
          compensationType: hasSalary ? 'paid' : 'unspecified',
          compensationText: hasSalary
            ? `$${item.salary_min?.toLocaleString('en-US')}–$${item.salary_max?.toLocaleString('en-US')} USD/año`
            : 'Consultar compensación en fuente oficial',
          educationLevel: cls.educationLevel,
          area: sanitizePlainText(item.tags?.[0], 80) || 'Technology & Remote',
          minExperienceYears: cls.minExperienceYears,
          internationalEligible: visaFlags.internationalEligible,
          sponsorship: visaFlags.sponsorship,
          languages: ['English'],
          duration: 'Full-time / Contract',
          minAge: null,
          requiredSkills: item.tags?.length
            ? sanitizeStringArray(item.tags, 6, 50)
            : extractKnownSkills(safeTitle),
          preferredSkills: [],
          specificRequirements: [],
          description:
            stripHtml(item.description ?? '').slice(0, 380) ||
            'Vacante remota publicada en RemoteOK.',
          source: 'RemoteOK API',
          sourceUrl: safeUrl,
          publishedAt: item.date ? item.date.slice(0, 10) : null,
          verifiedAt: todayStr,
          deadline: null,
          availabilityStatus: 'active',
        });
      }
    } catch {
      // Ignore malformed RemoteOK payload
    }
  }

  // 7. Jobicy Public API
  if (jobicyRes.status === 'fulfilled' && jobicyRes.value.ok) {
    try {
      const json = (await jobicyRes.value.json()) as {
        jobs?: Array<{
          id: number;
          jobTitle: string;
          companyName: string;
          jobGeo?: string;
          jobIndustry?: string[];
          jobLevel?: string;
          url: string;
          pubDate?: string;
          annualSalaryMin?: string;
          annualSalaryMax?: string;
          salaryCurrency?: string;
          jobExcerpt?: string;
        }>;
      };
      sourcesSet.add('Jobicy API');
      for (const job of json.jobs ?? []) {
        const safeUrl = sanitizeHttpUrl(job.url);
        const safeTitle = sanitizePlainText(job.jobTitle, 180);
        const safeCompany = sanitizePlainText(job.companyName, 120);
        if (!safeTitle || !safeUrl || !safeCompany) continue;
        if (/\b(senior|sr\.?|director|vp|executive|principal|staff)\b/i.test(`${safeTitle} ${job.jobLevel || ''}`)) {
          continue;
        }
        const loc = normalizeLocationCountry(sanitizePlainText(job.jobGeo, 120) || 'Global');
        const cls = classifyEarlyCareerPosting(safeTitle, sanitizePlainText(job.jobLevel, 60), true);
        const hasSalary = Boolean(job.annualSalaryMin && job.annualSalaryMax);
        const visaFlags = inferVisaAndInternationalFlags(
          `${safeTitle} ${job.jobGeo || ''} ${stripHtml(job.jobExcerpt || '')}`,
          loc.country,
          true,
        );
        collected.push({
          id: sanitizeId(`jobicy_${job.id}`),
          title: safeTitle,
          company: safeCompany,
          category: cls.isEarlyCareer ? cls.category : 'entry-level',
          country: loc.country,
          city: loc.city,
          modality: 'remote',
          compensationType: hasSalary ? 'paid' : 'unspecified',
          compensationText: hasSalary
            ? `${sanitizePlainText(job.annualSalaryMin, 30)}–${sanitizePlainText(job.annualSalaryMax, 30)} ${sanitizePlainText(job.salaryCurrency, 10) || 'USD'}/año`
            : 'Consultar compensación en fuente oficial',
          educationLevel: cls.educationLevel,
          area: sanitizePlainText(job.jobIndustry?.[0], 80) || 'Remote Tech & Business',
          minExperienceYears: cls.minExperienceYears,
          internationalEligible: visaFlags.internationalEligible,
          sponsorship: visaFlags.sponsorship,
          languages: ['English'],
          duration: 'Full-time Remote',
          minAge: null,
          requiredSkills: extractKnownSkills(`${safeTitle} ${job.jobExcerpt || ''}`),
          preferredSkills: [],
          specificRequirements: [],
          description: stripHtml(job.jobExcerpt || '').slice(0, 380) || 'Oferta remota de Jobicy.',
          source: 'Jobicy API',
          sourceUrl: safeUrl,
          publishedAt: job.pubDate ? job.pubDate.slice(0, 10) : null,
          verifiedAt: todayStr,
          deadline: null,
          availabilityStatus: 'active',
        });
      }
    } catch {
      // Ignore malformed Jobicy payload
    }
  }

  // 8. Himalayas Public API
  if (himalayasRes.status === 'fulfilled' && himalayasRes.value.ok) {
    try {
      const json = (await himalayasRes.value.json()) as {
        jobs?: Array<{
          guid?: string;
          title?: string;
          companyName?: string;
          applicationLink?: string;
          excerpt?: string;
          locationRestrictions?: string[];
          categories?: string[];
          minSalary?: number;
          maxSalary?: number;
          currency?: string;
          pubDate?: number;
        }>;
      };
      sourcesSet.add('Himalayas API');
      for (const job of json.jobs ?? []) {
        const safeUrl = sanitizeHttpUrl(job.applicationLink);
        const safeTitle = sanitizePlainText(job.title, 180);
        const safeCompany = sanitizePlainText(job.companyName, 120);
        if (!safeUrl || !safeTitle || !safeCompany) continue;
        if (/\b(senior|sr\.?|staff|principal|director|vp|head|lead)\b/i.test(safeTitle)) continue;

        const rawLoc = job.locationRestrictions?.length
          ? sanitizePlainText(job.locationRestrictions[0], 100)
          : 'Global';
        const loc = normalizeLocationCountry(rawLoc);
        const cls = classifyEarlyCareerPosting(safeTitle, '', true);
        const hasSalary = Boolean(job.minSalary && job.maxSalary);
        const visaFlags = inferVisaAndInternationalFlags(
          `${safeTitle} ${rawLoc} ${stripHtml(job.excerpt || '')}`,
          loc.country,
          true,
        );
        collected.push({
          id: sanitizeId(`himalayas_${job.guid || safeTitle}`),
          title: safeTitle,
          company: safeCompany,
          category: cls.isEarlyCareer ? cls.category : 'entry-level',
          country: loc.country,
          city: loc.city,
          modality: 'remote',
          compensationType: hasSalary ? 'paid' : 'unspecified',
          compensationText: hasSalary
            ? `$${job.minSalary?.toLocaleString('en-US')}–$${job.maxSalary?.toLocaleString('en-US')} ${sanitizePlainText(job.currency, 8) || 'USD'}/año`
            : 'Consultar compensación en fuente oficial',
          educationLevel: cls.educationLevel,
          area: sanitizePlainText(job.categories?.[0], 80) || 'Remote Tech',
          minExperienceYears: cls.minExperienceYears,
          internationalEligible: visaFlags.internationalEligible,
          sponsorship: visaFlags.sponsorship,
          languages: ['English'],
          duration: 'Full-time Remote',
          minAge: null,
          requiredSkills: extractKnownSkills(`${safeTitle} ${job.excerpt || ''}`),
          preferredSkills: [],
          specificRequirements: [],
          description: stripHtml(job.excerpt || '').slice(0, 380) || 'Vacante remota de Himalayas.',
          source: 'Himalayas API',
          sourceUrl: safeUrl,
          publishedAt: job.pubDate
            ? new Date(job.pubDate * 1000).toISOString().slice(0, 10)
            : null,
          verifiedAt: todayStr,
          deadline: null,
          availabilityStatus: 'active',
        });
      }
    } catch {
      // Ignore malformed Himalayas payload
    }
  }

  // 9. SmartRecruiters Corporate ATS Boards (Bosch Group, Veolia, FEMSA, Continental, etc.)
  const srActiveCompanies = new Set<string>();
  for (let i = 0; i < SMARTRECRUITERS_COMPANIES.length; i += 1) {
    const company = SMARTRECRUITERS_COMPANIES[i];
    const res = srResults[i];
    if (!res || res.status !== 'fulfilled' || !res.value.ok) continue;
    try {
      const json = (await res.value.json()) as {
        content?: Array<{
          id: string;
          name: string;
          releasedDate?: string;
          location?: {
            city?: string;
            country?: string;
            remote?: boolean;
            hybrid?: boolean;
            fullLocation?: string;
          };
          experienceLevel?: { id?: string; label?: string };
          typeOfEmployment?: { label?: string };
          function?: { label?: string };
          industry?: { label?: string };
        }>;
      };
      srActiveCompanies.add(company.slug);
      for (const job of json.content ?? []) {
        const safeTitle = sanitizePlainText(job.name, 180);
        const safeId = sanitizeId(job.id);
        const safeUrl = sanitizeHttpUrl(`https://jobs.smartrecruiters.com/${company.slug}/${safeId}`);
        if (!safeTitle || !safeId || !safeUrl) continue;

        const expLabel = sanitizePlainText(job.experienceLevel?.label, 60);
        const rawLoc =
          sanitizePlainText(job.location?.fullLocation, 120) ||
          sanitizePlainText(job.location?.city, 80) ||
          'Global';
        const loc = normalizeLocationCountry(rawLoc);
        const isRemote = Boolean(job.location?.remote || loc.isRemote);
        const cls = classifyEarlyCareerPosting(safeTitle, expLabel, isRemote);
        if (!cls.isEarlyCareer && !/intern|entry|graduate|student/i.test(expLabel)) {
          continue;
        }

        const dept =
          sanitizePlainText(job.function?.label, 80) ||
          sanitizePlainText(job.industry?.label, 80) ||
          'Engineering & Business';

        collected.push({
          id: sanitizeId(`sr_${company.slug}_${job.id}`),
          title: safeTitle,
          company: company.name,
          category: cls.category,
          country: loc.country,
          city: loc.city,
          modality: job.location?.remote ? 'remote' : job.location?.hybrid ? 'hybrid' : 'onsite',
          compensationType: 'paid',
          compensationText: `Compensación corporativa (${company.name} Careers)`,
          educationLevel: cls.educationLevel,
          area: dept,
          minExperienceYears: cls.minExperienceYears,
          internationalEligible: 'unknown',
          sponsorship: 'unknown',
          languages: ['English'],
          duration: cls.category.includes('intern') ? '3 to 6 months (típico)' : 'Full-time / Early Career',
          minAge: 18,
          requiredSkills: extractKnownSkills(`${safeTitle} ${dept}`),
          preferredSkills: [],
          specificRequirements: [],
          description: `Vacante oficial de ${company.name} (${dept}) en ${rawLoc}. Postulación directa en SmartRecruiters.`,
          source: `${company.name} ATS (SmartRecruiters)`,
          sourceUrl: safeUrl,
          publishedAt: job.releasedDate ? job.releasedDate.slice(0, 10) : null,
          verifiedAt: todayStr,
          deadline: null,
          availabilityStatus: 'active',
        });
      }
    } catch {
      // Ignore malformed SmartRecruiters payload
    }
  }
  if (srActiveCompanies.size > 0) {
    sourcesSet.add(`SmartRecruiters ATS (${srActiveCompanies.size} empresas)`);
  }

  // Build Fortune Global 500 rank lookup for cross-referencing real individual postings
  const global500RankLookup = new Map<string, number>();
  for (const entry of FORTUNE_GLOBAL_500_COMPANIES) {
    global500RankLookup.set(normalizeCompanyLookupKey(entry.name), entry.rank);
  }

  // Fetch massive live individual internship feeds in parallel (InternDock/LinkedIn-style — internships only)
  const [
    simplifyInternRes,
    vanshbInternRes,
    amazonPage0Res,
    amazonPage1Res,
    amazonPage2Res,
    googlePagesRes,
    ...msftPagesRes
  ] = await Promise.allSettled([
    fetchWithTimeout(
      'https://raw.githubusercontent.com/SimplifyJobs/Summer2027-Internships/dev/.github/scripts/listings.json',
      10000,
    ),
    fetchWithTimeout(
      'https://raw.githubusercontent.com/vanshb03/Summer2027-Internships/dev/.github/scripts/listings.json',
      10000,
    ),
    fetchWithTimeout(
      'https://www.amazon.jobs/en/search.json?result_limit=100&offset=0&base_query=intern&sort=recent',
      6000,
    ),
    fetchWithTimeout(
      'https://www.amazon.jobs/en/search.json?result_limit=100&offset=100&base_query=intern&sort=recent',
      6000,
    ),
    fetchWithTimeout(
      'https://www.amazon.jobs/en/search.json?result_limit=100&offset=200&base_query=intern&sort=recent',
      6000,
    ),
    Promise.allSettled(
      [1, 2, 3].map((page) =>
        fetch(
          `https://www.google.com/about/careers/applications/jobs/results/?q=intern&page=${page}`,
          {
            headers: {
              'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36',
              Accept: 'text/html',
            },
          },
        ),
      ),
    ),
    ...[0, 10, 20, 30, 40].map((start) =>
      fetchWithTimeout(
        `https://apply.careers.microsoft.com/api/pcsx/search?domain=microsoft.com&query=intern&start=${start}`,
        6000,
      ),
    ),
  ]);

  const specificAdded: Opportunity[] = [];

  if (googlePagesRes.status === 'fulfilled') {
    let googleCount = 0;
    for (const pageRes of googlePagesRes.value) {
      if (pageRes.status !== 'fulfilled' || !pageRes.value.ok) continue;
      try {
        const html = await pageRes.value.text();
        const parsedList = parseGoogleCareersHtml(html, todayStr);
        for (const opp of parsedList) {
          specificAdded.push(opp);
          googleCount++;
        }
      } catch {
        // Ignore malformed Google Careers HTML
      }
    }
    if (googleCount > 0) sourcesSet.add(`Google Careers (${googleCount} vacantes)`);
  }

  if (simplifyInternRes.status === 'fulfilled' && simplifyInternRes.value.ok) {
    try {
      const raw = (await simplifyInternRes.value.json()) as SimplifyRawListing[];
      if (Array.isArray(raw)) {
        const activeNewest = raw
          .filter((item) => item.active === true && item.is_visible !== false)
          .sort((a, b) => (b.date_posted || 0) - (a.date_posted || 0));
        let added = 0;
        for (const item of activeNewest) {
          const parsed = transformSimplifyListing(item, {
            sourceName: 'Simplify Internships (Live)',
            isNewGrad: false,
            todayStr,
            rankLookup: global500RankLookup,
          });
          if (parsed) {
            specificAdded.push(parsed);
            added++;
          }
        }
        if (added > 0) sourcesSet.add(`Simplify Internships (${added} vacantes)`);
      }
    } catch {
      // Ignore malformed Simplify internships payload
    }
  }

  if (vanshbInternRes.status === 'fulfilled' && vanshbInternRes.value.ok) {
    try {
      const raw = (await vanshbInternRes.value.json()) as SimplifyRawListing[];
      if (Array.isArray(raw)) {
        const activeNewest = raw
          .filter((item) => item.active === true && item.is_visible !== false)
          .sort((a, b) => (b.date_posted || 0) - (a.date_posted || 0));
        let added = 0;
        for (const item of activeNewest) {
          const parsed = transformSimplifyListing(item, {
            sourceName: 'Summer 2027 Tracker (Live)',
            isNewGrad: false,
            todayStr,
            rankLookup: global500RankLookup,
          });
          if (parsed) {
            specificAdded.push(parsed);
            added++;
          }
        }
        if (added > 0) sourcesSet.add(`Summer 2027 Tracker (${added} vacantes)`);
      }
    } catch {
      // Ignore malformed vanshb03 payload
    }
  }

  let amazonCount = 0;
  for (const amzRes of [amazonPage0Res, amazonPage1Res, amazonPage2Res]) {
    if (amzRes.status !== 'fulfilled' || !amzRes.value.ok) continue;
    try {
      const payload = (await amzRes.value.json()) as { jobs?: AmazonRawJob[] };
      for (const job of payload.jobs || []) {
        const parsed = transformAmazonJob(job, todayStr);
        if (parsed) {
          specificAdded.push(parsed);
          amazonCount++;
        }
      }
    } catch {
      // Ignore malformed Amazon payload
    }
  }
  if (amazonCount > 0) {
    sourcesSet.add(`Amazon Jobs API (${amazonCount} vacantes)`);
  }

  let msftCount = 0;
  for (const msftRes of msftPagesRes) {
    if (msftRes.status !== 'fulfilled' || !msftRes.value.ok) continue;
    try {
      const payload = (await msftRes.value.json()) as {
        data?: { positions?: MicrosoftRawPosition[] };
      };
      for (const pos of payload.data?.positions || []) {
        const parsed = transformMicrosoftPosition(pos, todayStr);
        if (parsed) {
          specificAdded.push(parsed);
          msftCount++;
        }
      }
    } catch {
      // Ignore malformed Microsoft payload
    }
  }
  if (msftCount > 0) {
    sourcesSet.add(`Microsoft Careers API (${msftCount} vacantes)`);
  }

  // Enrich previously collected ATS roles with Fortune Global 500 rank when matched
  for (const opp of collected) {
    if (!opp.globalRank) {
      const matchedRank = resolveGlobal500Rank(opp.company, global500RankLookup);
      if (matchedRank) opp.globalRank = matchedRank;
    }
  }

  // Prioritize real individual internships ONLY (no new-grad/full-time roles), keeping Fortune Global 500 directory separately
  const mergedSpecific = deduplicateOpportunities([...specificAdded, ...collected]).filter(
    (opp) => !isGenericDirectoryListing(opp) && isInternshipOpportunity(opp),
  );
  const cappedSpecific = mergedSpecific.slice(0, 9500);
  const deduped = [...cappedSpecific, ...FORTUNE_GLOBAL_500_OPPORTUNITIES];
  const sourcesChecked = Array.from(sourcesSet);

  const nowMs = Date.now();
  liveFeedCache = {
    fetchedAt: nowMs,
    items: deduped,
    sourcesChecked,
  };
  saveDiskFeedCache(liveFeedCache);

  return {
    opportunities: deduped,
    sourcesChecked,
    lastUpdatedAt: new Date(nowMs).toISOString(),
    nextRefreshAt: new Date(nowMs + AUTO_REFRESH_INTERVAL_MS).toISOString(),
  };
}

function sanitizeDnaPayload(raw: unknown): CareerDna | null {
  if (!raw || typeof raw !== 'object') return null;
  const d = raw as Partial<CareerDna>;
  const fullName = sanitizePlainText(d.fullName, 120);
  if (!fullName) return null;

  return {
    uid: sanitizeId(String(d.uid || 'local_user')),
    fullName,
    headline: sanitizePlainText(d.headline, 160),
    residenceCountry: sanitizePlainText(d.residenceCountry, 80),
    workAuthorizedCountries: sanitizeStringArray(d.workAuthorizedCountries, 25, 80),
    education: Array.isArray(d.education) ? d.education.slice(0, 10) : [],
    experience: Array.isArray(d.experience) ? d.experience.slice(0, 15) : [],
    projects: Array.isArray(d.projects) ? d.projects.slice(0, 15) : [],
    certifications: Array.isArray(d.certifications) ? d.certifications.slice(0, 20) : [],
    skills: sanitizeStringArray(d.skills, 50, 80),
    languages: Array.isArray(d.languages) ? d.languages.slice(0, 15) : [],
    interests: sanitizeStringArray(d.interests, 20, 80),
    modalities: Array.isArray(d.modalities) ? d.modalities.slice(0, 5) : ['remote'],
    availability: sanitizePlainText(d.availability, 120),
    targetAreas: sanitizeStringArray(d.targetAreas, 15, 80),
  };
}

function buildDnaContextText(dna: CareerDna): string {
  return JSON.stringify(
    {
      fullName: dna.fullName,
      headline: dna.headline,
      residenceCountry: dna.residenceCountry,
      workAuthorizedCountries: dna.workAuthorizedCountries,
      education: dna.education,
      experience: dna.experience,
      projects: dna.projects,
      certifications: dna.certifications,
      skills: dna.skills,
      languages: dna.languages,
      interests: dna.interests,
      modalities: dna.modalities,
      availability: dna.availability,
      targetAreas: dna.targetAreas,
    },
    null,
    2,
  );
}

const ALLOWED_INTERVIEW_CATEGORIES = new Set(['technical', 'behavioral', 'mixed']);

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  const isProd = process.env.NODE_ENV === 'production';

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(self), geolocation=()');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
    const scriptPolicy = isProd
      ? "script-src 'self' https://apis.google.com https://accounts.google.com"
      : "script-src 'self' 'unsafe-inline' https://apis.google.com https://accounts.google.com";
    const connectPolicy = isProd
      ? "connect-src 'self' wss: ws: https://*.googleapis.com https://*.firebaseio.com https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://accounts.google.com https://*.posthog.com https://*.i.posthog.com https://*.sentry.io https://*.ingest.sentry.io https://*.ingest.us.sentry.io https://*.ingest.de.sentry.io"
      : "connect-src 'self' ws: wss: ws://localhost:* ws://127.0.0.1:* https://*.googleapis.com https://*.firebaseio.com https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://accounts.google.com https://*.posthog.com https://*.i.posthog.com https://*.sentry.io https://*.ingest.sentry.io https://*.ingest.us.sentry.io https://*.ingest.de.sentry.io";
    res.setHeader(
      'Content-Security-Policy',
      [
        "default-src 'self'",
        scriptPolicy,
        "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
        "font-src 'self' https://fonts.gstatic.com data:",
        "img-src 'self' data: blob: https:",
        "media-src 'self' blob: data:",
        "worker-src 'self' blob:",
        connectPolicy,
        "frame-src 'self' https://accounts.google.com https://*.firebaseapp.com",
        "object-src 'none'",
        "base-uri 'self'",
        "form-action 'self'",
      ].join('; '),
    );
    next();
  });

  // Paddle Billing v2 Webhook requires raw body for HMAC-SHA256 verification (ts:rawBody)
  app.post('/api/billing/paddle/webhook', express.raw({ type: 'application/json', limit: '256kb' }), (req, res) => {
    const webhookSecret = process.env.PADDLE_WEBHOOK_SECRET?.trim();
    if (!webhookSecret) {
      res.status(503).json({ error: 'Paddle webhook secret is not configured.' });
      return;
    }
    const sigHeader = String(req.headers['paddle-signature'] || '');
    const rawBuf = Buffer.isBuffer(req.body) ? req.body : Buffer.from(String(req.body || ''), 'utf8');
    const rawPayload = rawBuf.toString('utf8');
    const ts = extractPaddleTimestamp(sigHeader);
    if (!ts) {
      res.status(400).json({ error: 'Missing Paddle signature timestamp.' });
      return;
    }
    const expectedHmacHex = crypto
      .createHmac('sha256', webhookSecret)
      .update(`${ts}:${rawPayload}`, 'utf8')
      .digest('hex');
    const valid = computePaddleSignatureValid({
      signatureHeader: sigHeader,
      nowEpochSec: Math.floor(Date.now() / 1000),
      expectedHmacHex,
    });
    if (!valid) {
      res.status(400).json({ error: 'Invalid Paddle webhook signature.' });
      return;
    }
    const event = safeJsonParse<{
      event_type?: string;
      data?: {
        custom_data?: { uid?: string; plan?: string };
      };
    } | null>(rawPayload, null);
    if (!event?.event_type) {
      res.status(400).json({ error: 'Malformed Paddle webhook event.' });
      return;
    }
    const uid = sanitizePlainText(event.data?.custom_data?.uid, 128);
    const planRaw = event.data?.custom_data?.plan;
    if (
      uid &&
      (event.event_type === 'subscription.activated' ||
        event.event_type === 'subscription.updated' ||
        event.event_type === 'subscription.created' ||
        event.event_type === 'transaction.completed') &&
      (planRaw === 'plus' || planRaw === 'pro' || planRaw === 'university')
    ) {
      serverVerifiedPlans.set(uid, planRaw);
    } else if (uid && event.event_type === 'subscription.canceled') {
      serverVerifiedPlans.set(uid, 'free');
    }
    res.json({ received: true });
  });

  app.use('/api/cv/import-parse', express.json({ limit: '8mb' }));
  app.use('/api/ai/interview-voice-turn', express.json({ limit: '4mb' }));
  app.use('/api/ai/interview-transcribe', express.json({ limit: '4mb' }));
  app.use(express.json({ limit: '512kb' }));

  const aiRateLimiter = createSlidingWindowLimiter({ windowMs: 60_000, maxRequests: 30 });
  const refreshRateLimiter = createSlidingWindowLimiter({ windowMs: 60_000, maxRequests: 10 });
  const contactRateLimiter = createSlidingWindowLimiter({ windowMs: 60_000, maxRequests: 20 });

  function enforceRateLimit(
    limiter: ReturnType<typeof createSlidingWindowLimiter>,
    req: express.Request,
    res: express.Response,
  ): boolean {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    const result = limiter.check(clientIp);
    if (!result.allowed) {
      res.setHeader('Retry-After', String(result.retryAfterSec));
      res.status(429).json({
        error: 'Has realizado demasiadas solicitudes en poco tiempo. Espera unos segundos e inténtalo de nuevo.',
      });
      return false;
    }
    return true;
  }

  // Attach verified Firebase identity (when Bearer token is present) to incoming API requests
  app.use('/api', async (req, _res, next) => {
    const authHeader = String(req.headers.authorization || '');
    if (authHeader.startsWith('Bearer ')) {
      const token = authHeader.slice(7).trim();
      if (token) {
        const identity = await verifyFirebaseIdToken(token);
        if (identity) {
          (req as express.Request & { authUser?: FirebaseAuthIdentity }).authUser = identity;
        }
      }
    }
    next();
  });

  // Enforce server-side daily quotas per authenticated UID (or client IP in local preview mode)
  function createQuotaMiddleware(metric: QuotaMetric) {
    return (req: express.Request, res: express.Response, next: express.NextFunction) => {
      const identity = (req as express.Request & { authUser?: FirebaseAuthIdentity }).authUser ?? null;
      const ip = req.ip || req.socket.remoteAddress || 'unknown';
      const outcome = consumeDailyQuota({ identity, ip, metric });
      res.setHeader('X-Quota-Limit', String(outcome.limit));
      res.setHeader('X-Quota-Remaining', String(outcome.remaining));
      if (!outcome.allowed) {
        res.status(429).json({
          error:
            metric === 'contact'
              ? 'Alcanzaste el límite diario de búsquedas de contactos para tu plan. Vuelve mañana o actualiza tu plan.'
              : 'Alcanzaste tu cuota diaria de IA para tu plan actual. Vuelve mañana o revisa Planes y Facturación.',
          code: 'QUOTA_EXCEEDED',
          limit: outcome.limit,
          used: outcome.used,
          plan: outcome.plan,
        });
        return;
      }
      next();
    };
  }

  app.use('/api/ai', createQuotaMiddleware('ai'));
  app.use('/api/opportunities/web-search', createQuotaMiddleware('ai'));
  app.use('/api/contacts/lookup', createQuotaMiddleware('contact'));

  app.get('/api/config/commercial', (_req, res) => {
    res.json({
      features: readCommercialFlags(),
      plans: PLAN_DEFINITIONS,
    });
  });

  app.get('/api/usage/me', (req, res) => {
    const identity = (req as express.Request & { authUser?: FirebaseAuthIdentity }).authUser ?? null;
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const key = resolveQuotaKey(identity, ip);
    const plan = resolveEffectivePlan(identity);
    const dayKey = getCurrentDayKey();
    const raw = dailyQuotaStore.get(key);
    const bucket =
      raw && raw.dayKey === dayKey
        ? raw
        : { dayKey, aiRequests: 0, contactLookups: 0, voiceSessions: 0 };
    res.json({
      authenticated: Boolean(identity),
      plan,
      dayKey,
      usage: {
        ai: { used: bucket.aiRequests, limit: getMetricLimitForPlan(plan, 'ai') },
        contact: { used: bucket.contactLookups, limit: getMetricLimitForPlan(plan, 'contact') },
        voice: { used: bucket.voiceSessions, limit: getMetricLimitForPlan(plan, 'voice') },
      },
    });
  });

  // PayPal Subscriptions Webhook verified via PayPal's official verify-webhook-signature API
  app.post('/api/billing/paypal/webhook', async (req, res) => {
    const webhookId = process.env.PAYPAL_WEBHOOK_ID?.trim();
    if (!webhookId) {
      res.status(503).json({ error: 'PayPal webhook ID is not configured.' });
      return;
    }
    const paypalBase = resolvePayPalApiBase(process.env.PAYPAL_ENV);
    const accessToken = await fetchPayPalAccessToken(paypalBase);
    if (!accessToken) {
      res.status(503).json({ error: 'PayPal credentials are not configured.' });
      return;
    }
    const authAlgo = String(req.headers['paypal-auth-algo'] || '');
    const certUrl = String(req.headers['paypal-cert-url'] || '');
    const transmissionId = String(req.headers['paypal-transmission-id'] || '');
    const transmissionSig = String(req.headers['paypal-transmission-sig'] || '');
    const transmissionTime = String(req.headers['paypal-transmission-time'] || '');
    if (!authAlgo || !certUrl || !transmissionId || !transmissionSig || !transmissionTime) {
      res.status(400).json({ error: 'Missing PayPal webhook verification headers.' });
      return;
    }
    try {
      const verifyRes = await fetch(`${paypalBase}/v1/notifications/verify-webhook-signature`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          auth_algo: authAlgo,
          cert_url: certUrl,
          transmission_id: transmissionId,
          transmission_sig: transmissionSig,
          transmission_time: transmissionTime,
          webhook_id: webhookId,
          webhook_event: req.body,
        }),
      });
      const verifyData = (await verifyRes.json()) as { verification_status?: string };
      if (!verifyRes.ok || verifyData.verification_status !== 'SUCCESS') {
        res.status(400).json({ error: 'Invalid PayPal webhook signature.' });
        return;
      }
      const eventType = String(req.body?.event_type || '');
      const parsedCustom = parsePayPalCustomId(req.body?.resource?.custom_id);
      if (parsedCustom) {
        if (
          eventType === 'BILLING.SUBSCRIPTION.ACTIVATED' ||
          eventType === 'BILLING.SUBSCRIPTION.UPDATED' ||
          eventType === 'BILLING.SUBSCRIPTION.RE-ACTIVATED'
        ) {
          serverVerifiedPlans.set(parsedCustom.uid, parsedCustom.plan);
        } else if (
          eventType === 'BILLING.SUBSCRIPTION.CANCELLED' ||
          eventType === 'BILLING.SUBSCRIPTION.EXPIRED' ||
          eventType === 'BILLING.SUBSCRIPTION.SUSPENDED'
        ) {
          serverVerifiedPlans.set(parsedCustom.uid, 'free');
        }
      }
      res.json({ received: true });
    } catch {
      res.status(502).json({ error: 'Could not verify PayPal webhook signature.' });
    }
  });

  app.post('/api/billing/create-checkout-session', async (req, res) => {
    const identity = (req as express.Request & { authUser?: FirebaseAuthIdentity }).authUser ?? null;
    if (!identity) {
      res.status(401).json({ error: 'Inicia sesión con tu cuenta de Google para gestionar un plan.' });
      return;
    }
    const provider = req.body?.provider === 'paypal' ? 'paypal' : 'paddle';
    const plan = req.body?.plan === 'pro' ? 'pro' : req.body?.plan === 'plus' ? 'plus' : null;
    const billingCycle = req.body?.billingCycle === 'annual' ? 'annual' : 'monthly';
    if (!plan) {
      res.status(400).json({ error: 'Plan inválido para checkout.' });
      return;
    }
    const baseUrl = (sanitizeHttpUrl(process.env.APP_URL) || `${req.protocol}://${req.get('host')}`).replace(/\/+$/, '');

    if (provider === 'paypal') {
      const paypalBase = resolvePayPalApiBase(process.env.PAYPAL_ENV);
      const accessToken = await fetchPayPalAccessToken(paypalBase);
      if (!accessToken) {
        res.status(503).json({
          error:
            'Los pagos con PayPal aún no están conectados. Configura PAYPAL_CLIENT_ID y PAYPAL_CLIENT_SECRET en las variables de entorno del servidor.',
          code: 'PAYPAL_NOT_CONFIGURED',
        });
        return;
      }
      const planEnvMap: Record<string, string | undefined> = {
        plus_monthly: process.env.PAYPAL_PLAN_PLUS_MONTHLY,
        plus_annual: process.env.PAYPAL_PLAN_PLUS_ANNUAL,
        pro_monthly: process.env.PAYPAL_PLAN_PRO_MONTHLY,
        pro_annual: process.env.PAYPAL_PLAN_PRO_ANNUAL,
      };
      const paypalPlanId = planEnvMap[`${plan}_${billingCycle}`]?.trim();
      if (!paypalPlanId) {
        res.status(503).json({
          error: `Falta configurar el plan de PayPal para ${plan} (${billingCycle}).`,
          code: 'PAYPAL_PLAN_MISSING',
        });
        return;
      }
      try {
        const subRes = await fetch(`${paypalBase}/v1/billing/subscriptions`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            plan_id: paypalPlanId,
            custom_id: `${identity.uid}|${plan}`,
            subscriber: identity.email ? { email_address: identity.email } : undefined,
            application_context: {
              brand_name: 'Internship Radar',
              user_action: 'SUBSCRIBE_NOW',
              return_url: `${baseUrl}/pricing?checkout=success&provider=paypal`,
              cancel_url: `${baseUrl}/pricing?checkout=canceled&provider=paypal`,
            },
          }),
        });
        const data = (await subRes.json()) as {
          links?: Array<{ rel?: string; href?: string }>;
          message?: string;
        };
        const approveUrl = data.links?.find((l) => l.rel === 'approve')?.href;
        if (!subRes.ok || !approveUrl) {
          res.status(502).json({ error: data.message || 'PayPal no pudo crear la suscripción.' });
          return;
        }
        res.json({ checkoutUrl: approveUrl });
      } catch {
        res.status(502).json({ error: 'No se pudo conectar con PayPal.' });
      }
      return;
    }

    // Paddle Billing v2 Transaction Checkout
    const paddleKey = process.env.PADDLE_API_KEY?.trim();
    if (!paddleKey) {
      res.status(503).json({
        error:
          'Los pagos con Paddle aún no están conectados. Configura PADDLE_API_KEY y los IDs de precio en las variables de entorno del servidor.',
        code: 'PADDLE_NOT_CONFIGURED',
      });
      return;
    }
    const priceEnvMap: Record<string, string | undefined> = {
      plus_monthly: process.env.PADDLE_PRICE_PLUS_MONTHLY,
      plus_annual: process.env.PADDLE_PRICE_PLUS_ANNUAL,
      pro_monthly: process.env.PADDLE_PRICE_PRO_MONTHLY,
      pro_annual: process.env.PADDLE_PRICE_PRO_ANNUAL,
    };
    const priceId = priceEnvMap[`${plan}_${billingCycle}`]?.trim();
    if (!priceId) {
      res.status(503).json({
        error: `Falta configurar el precio de Paddle para ${plan} (${billingCycle}).`,
        code: 'PADDLE_PRICE_MISSING',
      });
      return;
    }
    const paddleBase = resolvePaddleApiBase(process.env.PADDLE_ENV);
    try {
      const paddleRes = await fetch(`${paddleBase}/transactions`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${paddleKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          items: [{ price_id: priceId, quantity: 1 }],
          custom_data: { uid: identity.uid, plan },
          checkout: { url: `${baseUrl}/pricing?checkout=success&provider=paddle` },
        }),
      });
      const data = (await paddleRes.json()) as {
        data?: { checkout?: { url?: string } };
        error?: { detail?: string };
      };
      const checkoutUrl = data.data?.checkout?.url;
      if (!paddleRes.ok || !checkoutUrl) {
        res.status(502).json({ error: data.error?.detail || 'Paddle no pudo crear la transacción.' });
        return;
      }
      res.json({ checkoutUrl });
    } catch {
      res.status(502).json({ error: 'No se pudo conectar con Paddle.' });
    }
  });

  app.post('/api/billing/customer-portal', async (req, res) => {
    const identity = (req as express.Request & { authUser?: FirebaseAuthIdentity }).authUser ?? null;
    if (!identity) {
      res.status(401).json({ error: 'Inicia sesión para gestionar tu suscripción.' });
      return;
    }
    const flags = readCommercialFlags();
    if (!flags.paddleConfigured && !flags.paypalConfigured) {
      res.status(503).json({
        error: 'El portal de gestión requiere configurar Paddle o PayPal en el servidor.',
        code: 'BILLING_NOT_CONFIGURED',
      });
      return;
    }
    res.status(501).json({
      error:
        'Para cancelar o cambiar tu suscripción ahora, usa el enlace de tu recibo de Paddle o tu sección de Suscripciones en PayPal.',
    });
  });

  app.post('/api/notifications/send-digest', async (req, res) => {
    if (!enforceRateLimit(refreshRateLimiter, req, res)) return;
    const resendKey = process.env.RESEND_API_KEY?.trim();
    const fromEmail = process.env.RESEND_FROM_EMAIL?.trim();
    const toEmail = sanitizePlainText(req.body?.email, 254);
    const items = Array.isArray(req.body?.items) ? req.body.items.slice(0, 8) : [];
    const language = req.body?.language === 'en' ? 'en' : 'es';
    if (!toEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(toEmail)) {
      res.status(400).json({ error: language === 'en' ? 'Valid email required.' : 'Correo electrónico inválido.' });
      return;
    }
    if (!resendKey || !fromEmail) {
      res.status(503).json({
        error:
          language === 'en'
            ? 'Email sending requires RESEND_API_KEY and RESEND_FROM_EMAIL on the server.'
            : 'El envío de correos requiere configurar RESEND_API_KEY y RESEND_FROM_EMAIL en el servidor.',
        code: 'RESEND_NOT_CONFIGURED',
      });
      return;
    }
    const safeRows = items
      .map((item: { title?: unknown; company?: unknown; deadline?: unknown; sourceUrl?: unknown }) => {
        const title = escapeHtmlSafe(sanitizePlainText(item?.title, 120) || 'Role');
        const company = escapeHtmlSafe(sanitizePlainText(item?.company, 80) || 'Company');
        const dl = item?.deadline ? ` · ${escapeHtmlSafe(sanitizePlainText(item.deadline, 40))}` : '';
        const url = sanitizeHttpUrl(typeof item?.sourceUrl === 'string' ? item.sourceUrl : '');
        return `<li style="margin:8px 0;"><strong>${company}</strong> — ${title}${dl}${
          url ? ` (<a href="${escapeHtmlSafe(url)}">${language === 'en' ? 'Apply' : 'Ver vacante'}</a>)` : ''
        }</li>`;
      })
      .join('');
    try {
      const mailRes = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: fromEmail,
          to: [toEmail],
          subject:
            language === 'en'
              ? 'Internship Radar — Your Daily Top Matches & Deadlines'
              : 'Internship Radar — Tus Top Matches y Cierres de Hoy',
          html: `<div style="font-family:sans-serif;color:#0f172a;max-width:600px;"><h2>Internship Radar</h2><ul>${safeRows || '<li>No urgent items today.</li>'}</ul></div>`,
        }),
      });
      if (!mailRes.ok) {
        res.status(502).json({ error: 'El proveedor de correo rechazó el envío.' });
        return;
      }
      res.json({ sent: true });
    } catch {
      res.status(502).json({ error: 'Error conectando con Resend.' });
    }
  });

  app.post('/api/university/inquiry', (req, res) => {
    if (!enforceRateLimit(refreshRateLimiter, req, res)) return;
    const institution = sanitizePlainText(req.body?.institution, 160);
    const contactName = sanitizePlainText(req.body?.contactName, 120);
    const workEmail = sanitizePlainText(req.body?.workEmail, 254);
    const country = sanitizePlainText(req.body?.country, 80);
    const cohortSize = Math.max(10, Math.min(100000, Math.round(Number(req.body?.cohortSize) || 100)));
    const notes = sanitizePlainText(req.body?.notes, 1000);
    if (!institution || !contactName || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(workEmail)) {
      res.status(400).json({ error: 'Completa institución, nombre y correo institucional válido.' });
      return;
    }
    try {
      let existing: Array<Record<string, unknown>> = [];
      if (fs.existsSync(UNIVERSITY_INQUIRIES_PATH)) {
        const parsed = JSON.parse(fs.readFileSync(UNIVERSITY_INQUIRIES_PATH, 'utf8'));
        if (Array.isArray(parsed)) existing = parsed.slice(-200);
      }
      existing.push({
        id: `uni_${Date.now()}`,
        institution,
        contactName,
        workEmail,
        country,
        cohortSize,
        notes,
        createdAt: new Date().toISOString(),
      });
      fs.writeFileSync(UNIVERSITY_INQUIRIES_PATH, JSON.stringify(existing, null, 2), 'utf8');
    } catch {
      // ignore local disk write error
    }
    res.json({ ok: true, receivedAt: new Date().toISOString() });
  });

  app.post('/api/jobs/check-links', async (req, res) => {
    if (!enforceRateLimit(refreshRateLimiter, req, res)) return;
    const rawUrls = Array.isArray(req.body?.urls) ? req.body.urls.slice(0, 8) : [];
    const results: Array<{ url: string; status: 'live' | 'closed' | 'unknown'; httpCode?: number }> = [];
    await Promise.all(
      rawUrls.map(async (raw: unknown) => {
        const clean = sanitizeHttpUrl(typeof raw === 'string' ? raw : '');
        if (!clean) return;
        try {
          const safeUrl = await assertSafeExternalUrl(clean);
          const resp = await fetch(safeUrl.toString(), {
            method: 'HEAD',
            redirect: 'manual',
            signal: AbortSignal.timeout(3500),
            headers: { 'User-Agent': 'InternshipRadarLinkCheck/1.0' },
          });
          if (resp.status === 404 || resp.status === 410) {
            results.push({ url: clean, status: 'closed', httpCode: resp.status });
          } else if (resp.status >= 200 && resp.status < 400) {
            results.push({ url: clean, status: 'live', httpCode: resp.status });
          } else {
            results.push({ url: clean, status: 'unknown', httpCode: resp.status });
          }
        } catch {
          results.push({ url: clean, status: 'unknown' });
        }
      }),
    );
    res.json({ results, checkedAt: new Date().toISOString() });
  });

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      geminiConfigured: Boolean(getGeminiClient()),
      timestamp: new Date().toISOString(),
    });
  });

  // Legitimate public opportunities discovery endpoint
  app.get('/api/opportunities/discover', async (req, res) => {
    const forceRefresh = req.query.refresh === '1';
    if (forceRefresh && !enforceRateLimit(refreshRateLimiter, req, res)) {
      return;
    }
    try {
      const data = await fetchLivePublicOpportunities(forceRefresh);
      res.json(data);
    } catch (error) {
      console.error('Failed to fetch public opportunities:', error);
      if (liveFeedCache) {
        res.json({
          opportunities: liveFeedCache.items,
          sourcesChecked: liveFeedCache.sourcesChecked,
          lastUpdatedAt: new Date(liveFeedCache.fetchedAt).toISOString(),
          nextRefreshAt: new Date(Date.now() + 5 * 60 * 1000).toISOString(),
          stale: true,
        });
        return;
      }
      res.status(500).json({
        error: 'No se pudieron actualizar todas las fuentes públicas en este momento.',
        opportunities: [...VERIFIED_PROGRAMS, ...FORTUNE_GLOBAL_500_OPPORTUNITIES],
        sourcesChecked: ['Official Program Portals', 'Fortune Global 500'],
      });
    }
  });

  // Live grounded web search via Gemini Search Grounding (returns real groundingChunks URLs)
  app.post('/api/opportunities/web-search', async (req, res) => {
    if (!enforceRateLimit(aiRateLimiter, req, res)) return;
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'La búsqueda web con IA no está configurada en el entorno.',
      });
      return;
    }

    const queryText = sanitizePlainText(req.body?.query, 160);
    const country = sanitizePlainText(req.body?.country, 80) || 'Global';
    if (!queryText) {
      res.status(400).json({ error: 'Ingresa una consulta de búsqueda válida.' });
      return;
    }

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Find real, currently active official student internships, fellowships, scholarships, or early-career programs matching: "${queryText}" in "${country}". List only real programs found via Google Search with official organization names, eligibility notes, and deadlines if publicly stated. Do not invent openings.`,
        config: {
          tools: [{ googleSearch: {} }],
        },
      });

      const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
      const groundedLinks = chunks
        .map((c) => {
          const safeUri = sanitizeHttpUrl(c.web?.uri);
          if (!safeUri) return null;
          return {
            uri: safeUri,
            title: sanitizePlainText(c.web?.title, 160) || safeUri,
          };
        })
        .filter((w): w is { uri: string; title: string } => Boolean(w))
        .slice(0, 8);

      res.json({
        summary: response.text ?? '',
        groundedLinks,
        verifiedAt: new Date().toISOString().slice(0, 10),
      });
    } catch (error) {
      console.error('Grounded web search error:', error);
      res.status(502).json({
        error: 'No se pudo completar la búsqueda web verificada.',
      });
    }
  });

  // Application Copilot
  app.post('/api/ai/copilot', async (req, res) => {
    if (!enforceRateLimit(aiRateLimiter, req, res)) return;
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'El asistente de IA no está configurado en el entorno.',
      });
      return;
    }

    const dna = sanitizeDnaPayload(req.body?.dna);
    const rawOpp = req.body?.opportunity as Partial<Opportunity> | undefined;
    const oppTitle = sanitizePlainText(rawOpp?.title, 180);
    const oppCompany = sanitizePlainText(rawOpp?.company, 120);
    const oppCategory = sanitizePlainText(rawOpp?.category, 60);
    const oppCountry = sanitizePlainText(rawOpp?.country, 80);
    const oppModality = sanitizePlainText(rawOpp?.modality, 40);
    const oppRequiredSkills = sanitizeStringArray(rawOpp?.requiredSkills, 25, 60);
    const oppSpecificReq = sanitizeStringArray(rawOpp?.specificRequirements, 15, 240);
    const oppDescription = sanitizePlainText(rawOpp?.description, 1200);
    const lang = req.body?.language === 'en' ? 'English' : 'Spanish';

    if (!dna || !oppTitle) {
      res.status(400).json({ error: 'Se requieren datos válidos de Career DNA y de la oportunidad.' });
      return;
    }

    try {
      const prompt = `You are Application Copilot for Internship Radar.
Language for prose output: ${lang}.
STRICT TRUTH & INTEGRITY RULES:
1. NEVER invent, exaggerate, or fabricate experience, job titles, companies, degrees, certifications, skills, projects, or metrics not present in the user's Career DNA below.
2. You may adapt framing and phrasing to align truthfully with the target opportunity.
3. Explicitly note when information from the opportunity is unknown instead of guessing.
4. Never promise interviews or hiring outcomes.

USER CAREER DNA (SOURCE OF TRUTH):
${buildDnaContextText(dna)}

TARGET OPPORTUNITY:
Title: ${oppTitle}
Organization: ${oppCompany || 'N/A'}
Category: ${oppCategory || 'N/A'}
Location / Modality: ${oppCountry || 'Global'} (${oppModality || 'unspecified'})
Required Skills: ${oppRequiredSkills.join(', ') || 'Not specified'}
Specific Requirements: ${oppSpecificReq.join('; ') || 'None listed'}
Description: ${oppDescription}`;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          systemInstruction:
            'Generate a grounded, practical application preparation package based strictly on the provided Career DNA.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              requirementsAnalysis: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    requirement: { type: Type.STRING },
                    status: { type: Type.STRING },
                    note: { type: Type.STRING },
                  },
                },
              },
              improvementRecommendations: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              tailoredSummary: { type: Type.STRING },
              tailoredHighlights: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              coverLetter: { type: Type.STRING },
              initialAnswers: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    question: { type: Type.STRING },
                    draftAnswer: { type: Type.STRING },
                  },
                },
              },
              requiredDocuments: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              companyResearchChecklist: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
          },
        },
      });

      const parsed = safeJsonParse<Record<string, unknown> | null>(response.text, null);
      if (!parsed) {
        res.status(502).json({ error: 'La respuesta generada no tuvo un formato válido. Intenta de nuevo.' });
        return;
      }
      res.json(parsed);
    } catch (error) {
      console.error('Copilot generation error:', error);
      res.status(502).json({
        error: 'No se pudo generar el paquete con Application Copilot.',
      });
    }
  });

  // Smart CV Builder AI Adapter (strictly truth-locked)
  app.post('/api/ai/cv-adapt', async (req, res) => {
    if (!enforceRateLimit(aiRateLimiter, req, res)) return;
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'El asistente de IA no está configurado en el entorno.',
      });
      return;
    }

    const dna = sanitizeDnaPayload(req.body?.dna);
    const targetRole = sanitizePlainText(req.body?.targetRole, 140);
    const lang = req.body?.language === 'en' ? 'English' : 'Spanish';
    const rawCtx = req.body?.opportunityContext as
      | { title?: unknown; company?: unknown; requiredSkills?: unknown; description?: unknown }
      | undefined;

    if (!dna || !targetRole) {
      res.status(400).json({ error: 'Se requieren Career DNA y puesto objetivo válidos.' });
      return;
    }

    const ctxTitle = sanitizePlainText(rawCtx?.title, 180);
    const ctxCompany = sanitizePlainText(rawCtx?.company, 120);
    const ctxSkills = sanitizeStringArray(rawCtx?.requiredSkills, 20, 60);
    const ctxDesc = sanitizePlainText(rawCtx?.description, 400);

    const vacancyContextBlock = ctxTitle
      ? `\nTARGET VACANCY CONTEXT:\nTitle: ${ctxTitle}\nCompany: ${ctxCompany || 'N/A'}\nRequired Skills: ${ctxSkills.join(', ') || 'Not specified'}\nSummary: ${ctxDesc}`
      : '';

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Adapt the user's CV summary and 3-5 achievement highlights for the target role "${targetRole}" in ${lang}.
STRICT RULE: Use ONLY facts, projects, skills, and experiences already in Career DNA. Never invent companies, numbers, skills, or roles.${vacancyContextBlock}

CAREER DNA:
${buildDnaContextText(dna)}`,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              tailoredSummary: { type: Type.STRING },
              tailoredHighlights: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              recommendedSkillsOrder: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              atsNotes: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
          },
        },
      });

      const parsed = safeJsonParse<Record<string, unknown> | null>(response.text, null);
      if (!parsed) {
        res.status(502).json({ error: 'La adaptación del CV devolvió un formato inesperado.' });
        return;
      }
      res.json(parsed);
    } catch (error) {
      console.error('CV adapt error:', error);
      res.status(502).json({
        error: 'No se pudo completar la adaptación del CV.',
      });
    }
  });

  // Skill Gap Analyzer AI Plan
  app.post('/api/ai/skill-plan', async (req, res) => {
    if (!enforceRateLimit(aiRateLimiter, req, res)) return;
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'El asistente de IA no está configurado en el entorno.',
      });
      return;
    }

    const dna = sanitizeDnaPayload(req.body?.dna);
    const targetRole = sanitizePlainText(req.body?.targetRole, 140);
    const missingSkills = sanitizeStringArray(req.body?.missingSkills, 20, 60);
    const lang = req.body?.language === 'en' ? 'English' : 'Spanish';

    if (!dna || !targetRole) {
      res.status(400).json({ error: 'Se requieren Career DNA y meta profesional válidos.' });
      return;
    }

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Create a realistic 4-week skill gap learning plan in ${lang} for target role "${targetRole}".
Current user skills: ${dna.skills.join(', ')}.
Identified missing skills from real target opportunities: ${missingSkills.join(', ') || 'General strengthening'}.
Suggest concrete portfolio projects, useful certifications, and weekly tasks without promising job outcomes.`,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              recommendedProjects: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              recommendedCertifications: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              tasks: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    title: { type: Type.STRING },
                    week: { type: Type.INTEGER },
                  },
                },
              },
            },
          },
        },
      });

      const parsed = safeJsonParse<Record<string, unknown> | null>(response.text, null);
      if (!parsed) {
        res.status(502).json({ error: 'El plan generado devolvió un formato inesperado.' });
        return;
      }
      res.json(parsed);
    } catch (error) {
      console.error('Skill plan generation error:', error);
      res.status(502).json({
        error: 'No se pudo generar el plan de aprendizaje.',
      });
    }
  });

  // Interview Preparation (Questions & Evaluation)
  app.post('/api/ai/interview', async (req, res) => {
    if (!enforceRateLimit(aiRateLimiter, req, res)) return;
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'El asistente de IA no está configurado en el entorno.',
      });
      return;
    }

    const mode = req.body?.mode === 'evaluate' ? 'evaluate' : 'questions';
    const roleTitle = sanitizePlainText(req.body?.roleTitle, 160);
    const company = sanitizePlainText(req.body?.company, 120) || 'General';
    const rawCategory = typeof req.body?.category === 'string' ? req.body.category : 'mixed';
    const category = ALLOWED_INTERVIEW_CATEGORIES.has(rawCategory) ? rawCategory : 'mixed';
    const dna = req.body?.dna ? sanitizeDnaPayload(req.body.dna) : null;
    const lang = req.body?.language === 'en' ? 'English' : 'Spanish';

    if (!roleTitle) {
      res.status(400).json({ error: 'El puesto objetivo es obligatorio.' });
      return;
    }

    try {
      if (mode === 'questions') {
        const response = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: `Generate 5 realistic ${category} interview questions in ${lang} for "${roleTitle}" at "${company}", tailored to an early-career candidate with skills: ${dna?.skills.join(', ') || 'general'}.`,
          config: {
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                questions: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      question: { type: Type.STRING },
                      focusArea: { type: Type.STRING },
                      type: { type: Type.STRING },
                    },
                  },
                },
              },
            },
          },
        });
        const parsed = safeJsonParse<Record<string, unknown> | null>(response.text, null);
        if (!parsed) {
          res.status(502).json({ error: 'No se pudieron procesar las preguntas generadas.' });
          return;
        }
        res.json(parsed);
        return;
      }

      const question = sanitizePlainText(req.body?.question, 1000);
      const userAnswer = sanitizePlainText(req.body?.userAnswer, 5000);
      if (!question || !userAnswer) {
        res.status(400).json({ error: 'Se requieren la pregunta y tu respuesta para evaluar.' });
        return;
      }

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Evaluate this practice interview answer in ${lang} for "${roleTitle}" (${company}).
Question: ${question}
Candidate Answer: ${userAnswer}
Provide constructive, honest rubric feedback (0-100 clarity/structure/relevance score), strengths, and concrete improvements.`,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              score: { type: Type.INTEGER },
              feedbackSummary: { type: Type.STRING },
              strengths: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              improvements: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
          },
        },
      });
      const parsed = safeJsonParse<Record<string, unknown> | null>(response.text, null);
      if (!parsed) {
        res.status(502).json({ error: 'No se pudo procesar la evaluación generada.' });
        return;
      }
      res.json(parsed);
    } catch (error) {
      console.error('Interview prep error:', error);
      res.status(502).json({
        error: 'No se pudo completar la solicitud de preparación de entrevista.',
      });
    }
  });

  // Interview 2.0: Company & Role Intelligence Brief
  app.post('/api/ai/interview-brief', async (req, res) => {
    if (!enforceRateLimit(aiRateLimiter, req, res)) return;
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'La IA del servidor no está configurada en el entorno.',
      });
      return;
    }

    const roleTitle = sanitizePlainText(req.body?.roleTitle, 160);
    const company = sanitizePlainText(req.body?.company, 120) || 'Global Employer';
    const area = sanitizePlainText(req.body?.area, 80);
    const country = sanitizePlainText(req.body?.country, 80) || 'Global';
    const description = sanitizePlainText(req.body?.description, 1000);
    const requiredSkills = sanitizeStringArray(req.body?.requiredSkills, 20, 60);
    const dna = req.body?.dna ? sanitizeDnaPayload(req.body.dna) : null;
    const lang = req.body?.language === 'en' ? 'English' : 'Spanish';

    if (!roleTitle) {
      res.status(400).json({ error: 'El puesto objetivo es obligatorio.' });
      return;
    }

    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        store: false,
        generation_config: { thinking_level: 'low' },
        system_instruction:
          'Prepare an honest, structured interview intelligence brief in ' +
          lang +
          '. STRICT INTEGRITY RULES: Never invent proprietary interview procedures or claim questions are leaked. Explicitly separate verified widely-known public hiring facts from general industry practices and AI practice topics.',
        input: `Target role: ${roleTitle}
Company: ${company}
Department/Area: ${area || 'General'}
Country: ${country}
Required Skills: ${requiredSkills.join(', ') || 'Not specified'}
Opportunity Description: ${description || 'Not provided'}
Candidate Profile: ${dna ? `${dna.headline} | Skills: ${dna.skills.join(', ')}` : 'Early career student'}`,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              stages: { type: 'array', items: { type: 'string' } },
              verifiedCompanyFacts: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    title: { type: 'string' },
                    detail: { type: 'string' },
                    source: { type: 'string' },
                  },
                  required: ['title', 'detail'],
                },
              },
              industryPractices: { type: 'array', items: { type: 'string' } },
              simulationFocus: { type: 'array', items: { type: 'string' } },
            },
            required: ['stages', 'industryPractices', 'simulationFocus'],
          },
        },
      });

      const parsed = safeJsonParse<Record<string, unknown> | null>(interaction.output_text, null);
      if (!parsed) {
        res.status(502).json({ error: 'Formato inválido al generar brief de entrevista.' });
        return;
      }
      res.json(parsed);
    } catch (error) {
      console.error('Interview brief error:', error);
      res.status(502).json({ error: 'No se pudo generar el brief de entrevista.' });
    }
  });

  // Interview 2.0: Adaptive Conversational Turn (Text or Voice-Transcribed)
  app.post('/api/ai/interview-turn', async (req, res) => {
    if (!enforceRateLimit(aiRateLimiter, req, res)) return;
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({ error: 'La IA conversacional no está configurada en el entorno.' });
      return;
    }

    const roleTitle = sanitizePlainText(req.body?.roleTitle, 160);
    const company = sanitizePlainText(req.body?.company, 120) || 'Company';
    const format = sanitizePlainText(req.body?.format, 40) || 'mixed';
    const currentStage = sanitizePlainText(req.body?.currentStage, 80) || '1. Introducción';
    const stages = sanitizeStringArray(req.body?.stages, 6, 80);
    const dna = req.body?.dna ? sanitizeDnaPayload(req.body.dna) : null;
    const userMessage = sanitizePlainText(req.body?.userMessage, 4000);
    const lang = req.body?.language === 'en' ? 'English' : 'Spanish';
    const strictness = sanitizePlainText(req.body?.strictness, 24) || 'realistic';
    const interviewerName = sanitizePlainText(req.body?.interviewerName, 80);
    const interviewerTitle = sanitizePlainText(req.body?.interviewerTitle, 120);
    const rawHistory = Array.isArray(req.body?.history) ? req.body.history.slice(-14) : [];
    const historyLines = rawHistory
      .map((item: { speaker?: unknown; text?: unknown }) => {
        const sp = item?.speaker === 'candidate' ? 'Candidate' : 'Interviewer';
        const txt = sanitizePlainText(item?.text, 1000);
        return txt ? `${sp}: ${txt}` : '';
      })
      .filter(Boolean)
      .join('\n');

    if (!roleTitle) {
      res.status(400).json({ error: 'Puesto requerido.' });
      return;
    }

    const strictnessRule =
      strictness === 'bar-raiser'
        ? 'Be demanding like a real Amazon Bar Raiser or Google Hiring Committee interviewer: challenge unquantified claims, ask about rejected alternatives, edge cases, and failure modes.'
        : strictness === 'standard'
          ? 'Keep a warm, supportive pace while gently guiding toward concrete examples and clear structure.'
          : 'Act like a seasoned corporate interviewer: attentive and fair, always probing vague answers with one sharp follow-up before advancing.';

    try {
      const turnPrompt = `You are ${interviewerName ? `${interviewerName}${interviewerTitle ? ` (${interviewerTitle})` : ''}` : `a realistic human interviewer`} at "${company}" interviewing a candidate for "${roleTitle}" (format: ${format}, language: ${lang}).
Stages in this interview: ${stages.join(' -> ') || 'Intro -> Technical -> Behavioral -> Closing'}.
Current stage: ${currentStage}.
Candidate Career DNA summary: ${dna ? `${dna.fullName}, ${dna.headline}, Skills: ${dna.skills.join(', ')}` : 'Early career candidate'}.

Conversation so far:
${historyLines || '(No previous turns yet — introduce yourself naturally in 1 sentence and ask the very first focused question.)'}

Latest candidate response: ${userMessage || '(Start interview now)'}

STRICT INTERVIEWER BEHAVIOR:
- Ask ONE focused question or follow-up per turn (2–4 concise spoken sentences max).
- Sound natural, direct, and realistic—like a real hiring call, NOT a chatbot listing bullet points or giving premature praise.
- ${strictnessRule}
- Never repeat a question already asked. Reference the candidate's actual projects or skills when relevant.
- Signal when ready to advance to the next stage or wrap up cleanly.`;

      const interaction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        store: false,
        generation_config: { thinking_level: 'low' },
        input: turnPrompt,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              interviewerReply: { type: 'string' },
              followUpReason: { type: 'string' },
              shouldAdvanceStage: { type: 'boolean' },
              interviewComplete: { type: 'boolean' },
            },
            required: ['interviewerReply', 'shouldAdvanceStage', 'interviewComplete'],
          },
        },
      });

      const parsed = safeJsonParse<Record<string, unknown> | null>(interaction.output_text, null);
      if (!parsed || typeof parsed.interviewerReply !== 'string') {
        res.status(502).json({ error: 'Respuesta inválida del entrevistador IA.' });
        return;
      }
      res.json(parsed);
    } catch (error) {
      console.error('Interview turn error:', error);
      res.status(502).json({ error: 'Error procesando el turno de entrevista.' });
    }
  });

  // Interview 2.0: Turn-Based Voice Turn (Transcribe Audio + AI Turn + Gemini TTS WAV)
  app.post('/api/ai/interview-voice-turn', async (req, res) => {
    if (!enforceRateLimit(aiRateLimiter, req, res)) return;
    const ai = getGeminiClient();
    const audioAi = getGeminiV1BetaClient();
    if (!ai || !audioAi) {
      res.status(503).json({
        error: 'El servicio de voz con Gemini no está configurado en el servidor.',
      });
      return;
    }

    const roleTitle = sanitizePlainText(req.body?.roleTitle, 160);
    const company = sanitizePlainText(req.body?.company, 120) || 'Company';
    const format = sanitizePlainText(req.body?.format, 40) || 'mixed';
    const currentStage = sanitizePlainText(req.body?.currentStage, 80) || '1. Introducción';
    const stages = sanitizeStringArray(req.body?.stages, 6, 80);
    const dna = req.body?.dna ? sanitizeDnaPayload(req.body.dna) : null;
    const lang = req.body?.language === 'en' ? 'English' : 'Spanish';
    const langCode = req.body?.language === 'en' ? 'en-US' : 'es-ES';
    const audioBase64 = typeof req.body?.audioBase64 === 'string' ? req.body.audioBase64.trim() : '';
    const rawMime = sanitizePlainText(req.body?.mimeType, 40) || 'audio/webm';
    const safeMime = /^audio\/(webm|wav|mp3|ogg|mp4|mpeg|aac)/.test(rawMime) ? rawMime : 'audio/webm';
    let userMessage = sanitizePlainText(req.body?.userMessage, 4000);
    const rawHistory = Array.isArray(req.body?.history) ? req.body.history.slice(-14) : [];

    if (!roleTitle) {
      res.status(400).json({ error: 'Puesto requerido.' });
      return;
    }

    try {
      if (audioBase64) {
        if (audioBase64.length > 3_500_000) {
          res.status(413).json({ error: 'El clip de audio es demasiado largo (máx. ~2.5 MB).' });
          return;
        }
        const tx = await audioAi.interactions.create({
          model: 'gemini-3.5-transcribe',
          store: false,
          input: [
            { type: 'audio', data: audioBase64, mime_type: safeMime },
            { type: 'text', text: 'Transcribe this candidate interview answer verbatim.' },
          ],
        });
        userMessage = sanitizePlainText(tx.output_text || '', 4000) || userMessage;
      }

      const historyLines = rawHistory
        .map((item: { speaker?: unknown; text?: unknown }) => {
          const sp = item?.speaker === 'candidate' ? 'Candidate' : 'Interviewer';
          const txt = sanitizePlainText(item?.text, 1000);
          return txt ? `${sp}: ${txt}` : '';
        })
        .filter(Boolean)
        .join('\n');

      const turnInteraction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        store: false,
        generation_config: { thinking_level: 'low' },
        input: `You are a realistic human interviewer at "${company}" for "${roleTitle}" (${format}, ${lang}).
Stages: ${stages.join(' -> ') || 'Intro -> Core -> Closing'}. Current stage: ${currentStage}.
Candidate Career DNA: ${dna ? `${dna.fullName}, ${dna.headline}, Skills: ${dna.skills.join(', ')}` : 'Student'}.
History:\n${historyLines || '(Opening turn)'}\nCandidate just said: ${userMessage || '(Start interview)'}
Ask ONE natural spoken question or probing follow-up in 2-3 sentences max.`,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              interviewerReply: { type: 'string' },
              followUpReason: { type: 'string' },
              shouldAdvanceStage: { type: 'boolean' },
              interviewComplete: { type: 'boolean' },
            },
            required: ['interviewerReply', 'shouldAdvanceStage', 'interviewComplete'],
          },
        },
      });

      const parsed = safeJsonParse<{
        interviewerReply?: string;
        followUpReason?: string;
        shouldAdvanceStage?: boolean;
        interviewComplete?: boolean;
      } | null>(turnInteraction.output_text, null);

      const replyText = parsed?.interviewerReply?.trim();
      if (!replyText) {
        res.status(502).json({ error: 'No se pudo generar respuesta hablada.' });
        return;
      }

      let audioWavBase64: string | null = null;
      try {
        const tts = await audioAi.interactions.create({
          model: 'gemini-3.8-flash-lite-tts',
          store: false,
          input: [
            {
              type: 'text',
              text: replyText,
              annotations: [
                {
                  type: 'speech_metadata',
                  style: 'Natural, attentive corporate interviewer',
                },
              ],
            },
          ],
          response_format: { type: 'audio' },
          generation_config: {
            speech_config: [{ language: langCode, voice: 'Zephyr' }],
          },
        });
        audioWavBase64 = tts.output_audio?.data || null;
      } catch (ttsErr) {
        console.warn('TTS generation skipped:', ttsErr);
      }

      res.json({
        userTranscript: userMessage,
        interviewerReply: replyText,
        followUpReason: parsed?.followUpReason || '',
        shouldAdvanceStage: Boolean(parsed?.shouldAdvanceStage),
        interviewComplete: Boolean(parsed?.interviewComplete),
        audioWavBase64,
      });
    } catch (error) {
      console.error('Voice turn error:', error);
      res.status(502).json({ error: 'Error procesando turno de voz.' });
    }
  });

  // Interview 2.0: TTS helper for single line playback
  app.post('/api/ai/interview-tts', async (req, res) => {
    if (!enforceRateLimit(aiRateLimiter, req, res)) return;
    const audioAi = getGeminiV1BetaClient();
    if (!audioAi) {
      res.status(503).json({ error: 'TTS no configurado en el servidor.' });
      return;
    }
    const text = sanitizePlainText(req.body?.text, 1200);
    const langCode = req.body?.language === 'en' ? 'en-US' : 'es-ES';
    if (!text) {
      res.status(400).json({ error: 'Texto requerido para TTS.' });
      return;
    }
    try {
      const tts = await audioAi.interactions.create({
        model: 'gemini-3.8-flash-lite-tts',
        store: false,
        input: [{ type: 'text', text }],
        response_format: { type: 'audio' },
        generation_config: {
          speech_config: [{ language: langCode, voice: 'Zephyr' }],
        },
      });
      res.json({ audioWavBase64: tts.output_audio?.data || null });
    } catch (error) {
      console.error('TTS error:', error);
      res.status(502).json({ error: 'No se pudo sintetizar audio.' });
    }
  });

  // Interview 2.0: Detailed Post-Interview Evaluation
  app.post('/api/ai/interview-evaluate', async (req, res) => {
    if (!enforceRateLimit(aiRateLimiter, req, res)) return;
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({ error: 'Evaluación con IA no configurada en el entorno.' });
      return;
    }

    const roleTitle = sanitizePlainText(req.body?.roleTitle, 160);
    const company = sanitizePlainText(req.body?.company, 120) || 'General';
    const format = sanitizePlainText(req.body?.format, 40) || 'mixed';
    const durationSeconds = Math.max(0, Number(req.body?.durationSeconds) || 0);
    const lang = req.body?.language === 'en' ? 'English' : 'Spanish';
    const transcript = Array.isArray(req.body?.transcript) ? req.body.transcript.slice(0, 40) : [];

    const transcriptText = transcript
      .map((t: { speaker?: unknown; text?: unknown }) => {
        const sp = t?.speaker === 'candidate' ? 'Candidate' : 'Interviewer';
        const txt = sanitizePlainText(t?.text, 1500);
        return txt ? `${sp}: ${txt}` : '';
      })
      .filter(Boolean)
      .join('\n');

    if (!roleTitle || !transcriptText) {
      res.status(400).json({ error: 'Se requiere puesto y transcripción para evaluar la entrevista.' });
      return;
    }

    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        store: false,
        generation_config: { thinking_level: 'low' },
        input: `Evaluate this completed practice interview in ${lang} for "${roleTitle}" at "${company}" (format: ${format}, duration: ${durationSeconds}s).
TRANSCRIPT:
${transcriptText}

Provide an honest, evidence-backed rubric evaluation quoting specific candidate answers, highlighting concrete weaknesses, better approaches, competency breakdown (0-100), readinessLevel ("high", "moderate", or "developing"), and targeted practice exercises.`,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              score: { type: 'integer' },
              readinessLevel: { type: 'string' },
              feedbackSummary: { type: 'string' },
              strengths: { type: 'array', items: { type: 'string' } },
              weaknesses: { type: 'array', items: { type: 'string' } },
              improvements: { type: 'array', items: { type: 'string' } },
              competencyScores: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    key: { type: 'string' },
                    label: { type: 'string' },
                    score: { type: 'integer' },
                    comment: { type: 'string' },
                  },
                  required: ['label', 'score', 'comment'],
                },
              },
              answerCitations: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    quote: { type: 'string' },
                    assessment: { type: 'string' },
                    betterApproach: { type: 'string' },
                  },
                  required: ['quote', 'assessment', 'betterApproach'],
                },
              },
              recommendedExercises: { type: 'array', items: { type: 'string' } },
            },
            required: [
              'score',
              'feedbackSummary',
              'strengths',
              'improvements',
              'competencyScores',
            ],
          },
        },
      });

      const parsed = safeJsonParse<Record<string, unknown> | null>(interaction.output_text, null);
      if (!parsed) {
        res.status(502).json({ error: 'Formato inválido en evaluación final.' });
        return;
      }
      res.json(parsed);
    } catch (error) {
      console.error('Interview evaluation error:', error);
      res.status(502).json({ error: 'Error evaluando entrevista completa.' });
    }
  });

  // Hands-On Assessment Evaluation (AI rubric scoring without executing user code on server)
  app.post('/api/ai/assessment-evaluate', async (req, res) => {
    if (!enforceRateLimit(aiRateLimiter, req, res)) return;
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({ error: 'Evaluación con IA no configurada en el entorno.' });
      return;
    }

    const roleTitle = sanitizePlainText(req.body?.roleTitle, 160);
    const company = sanitizePlainText(req.body?.company, 120) || 'General';
    const domain = sanitizePlainText(req.body?.domain, 40) || 'case-strategy';
    const title = sanitizePlainText(req.body?.title, 180);
    const scenario = sanitizePlainText(req.body?.scenario, 1000);
    const submissionText = sanitizePlainText(req.body?.submissionText, 6000);
    const testSummary = sanitizePlainText(req.body?.testSummary, 800);
    const lang = req.body?.language === 'en' ? 'English' : 'Spanish';

    if (!roleTitle || !submissionText) {
      res.status(400).json({ error: 'Se requiere puesto y solución para evaluar el ejercicio.' });
      return;
    }

    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        store: false,
        generation_config: { thinking_level: 'low' },
        input: `Evaluate a candidate's hands-on assessment submission in ${lang}.
Role: ${roleTitle} at ${company}
Domain: ${domain}
Assessment: ${title}
Scenario: ${scenario}
Client-side automated checks (if coding/sheet): ${testSummary || 'N/A'}
Candidate Work:\n${submissionText}

Score honestly 0-100 across 3-4 domain competencies, cite specific strengths, gaps, and provide a concise stronger model approach.`,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              score: { type: 'integer' },
              summary: { type: 'string' },
              strengths: { type: 'array', items: { type: 'string' } },
              improvements: { type: 'array', items: { type: 'string' } },
              betterApproach: { type: 'string' },
              rubricBreakdown: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    key: { type: 'string' },
                    label: { type: 'string' },
                    score: { type: 'integer' },
                    comment: { type: 'string' },
                  },
                  required: ['label', 'score', 'comment'],
                },
              },
            },
            required: ['score', 'summary', 'strengths', 'improvements', 'rubricBreakdown'],
          },
        },
      });

      const parsed = safeJsonParse<Record<string, unknown> | null>(interaction.output_text, null);
      if (!parsed) {
        res.status(502).json({ error: 'No se pudo procesar la evaluación de la práctica.' });
        return;
      }
      res.json(parsed);
    } catch (error) {
      console.error('Assessment evaluate error:', error);
      res.status(502).json({ error: 'Error al evaluar la evaluación práctica.' });
    }
  });

  // SSRF Guard for user-supplied external URL fetching
  function isPrivateOrBlockedIp(ip: string): boolean {
    if (net.isIPv4(ip)) {
      const parts = ip.split('.').map(Number);
      if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return true;
      const [a, b] = parts;
      if (a === 10 || a === 127 || a === 0) return true;
      if (a === 169 && b === 254) return true;
      if (a === 172 && b >= 16 && b <= 31) return true;
      if (a === 192 && b === 168) return true;
      if (a === 100 && b >= 64 && b <= 127) return true;
      if (a >= 224) return true;
      return false;
    }
    if (net.isIPv6(ip)) {
      const norm = ip.toLowerCase();
      if (norm === '::1' || norm === '::') return true;
      if (norm.startsWith('fc') || norm.startsWith('fd') || norm.startsWith('fe80')) return true;
      if (norm.startsWith('::ffff:')) {
        return isPrivateOrBlockedIp(norm.slice(7));
      }
      return false;
    }
    return true;
  }

  async function assertSafeExternalUrl(rawUrl: string): Promise<URL> {
    const clean = sanitizeHttpUrl(rawUrl);
    if (!clean) {
      throw new Error('URL inválida: solo se permiten enlaces http/https públicos.');
    }
    const parsed = new URL(clean);
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      host === 'metadata.google.internal'
    ) {
      throw new Error('Dominio interno o local no permitido.');
    }
    if (net.isIP(host)) {
      if (isPrivateOrBlockedIp(host)) {
        throw new Error('Dirección IP privada o reservada no permitida.');
      }
      return parsed;
    }
    const records = await dns.lookup(host, { all: true });
    if (!records.length || records.some((r) => isPrivateOrBlockedIp(r.address))) {
      throw new Error('El destino resuelve a una red privada no permitida.');
    }
    return parsed;
  }

  function runWithTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('AI_TIMEOUT')), ms);
      promise
        .then((val) => {
          clearTimeout(timer);
          resolve(val);
        })
        .catch((err) => {
          clearTimeout(timer);
          reject(err);
        });
    });
  }

  // CV Intelligence 3.0: Resume Import & Structured Parser (PDF / DOCX / Plain Text)
  app.post('/api/cv/import-parse', async (req, res) => {
    if (!enforceRateLimit(aiRateLimiter, req, res)) return;
    const fileName = sanitizePlainText(req.body?.fileName, 160) || 'curriculum.txt';
    const mimeType = sanitizePlainText(req.body?.mimeType, 100).toLowerCase();
    const fileBase64 = typeof req.body?.fileBase64 === 'string' ? req.body.fileBase64.trim() : '';
    const rawTextInput = typeof req.body?.rawText === 'string' ? req.body.rawText : '';

    let extractedText = '';
    let sourceType: 'pdf' | 'docx' | 'text' = 'text';
    let fileSizeBytes = Buffer.byteLength(rawTextInput, 'utf8');

    try {
      if (fileBase64) {
        const cleanB64 = fileBase64.replace(/^data:[^;]+;base64,/, '');
        const buffer = Buffer.from(cleanB64, 'base64');
        fileSizeBytes = buffer.length;
        if (fileSizeBytes > 5 * 1024 * 1024) {
          res.status(413).json({ error: 'El archivo excede el límite máximo de 5 MB.' });
          return;
        }
        const isPdf =
          mimeType.includes('pdf') ||
          fileName.toLowerCase().endsWith('.pdf') ||
          buffer.subarray(0, 5).toString('ascii') === '%PDF-';
        const isDocx =
          mimeType.includes('wordprocessingml') ||
          fileName.toLowerCase().endsWith('.docx');

        if (isPdf) {
          if (buffer.subarray(0, 5).toString('ascii') !== '%PDF-') {
            res.status(400).json({ error: 'El archivo no tiene encabezado PDF válido.' });
            return;
          }
          sourceType = 'pdf';
          const extracted = await extractText(new Uint8Array(buffer), { mergePages: true });
          const rawExtracted = (extracted as { text?: unknown }).text;
          extractedText = Array.isArray(rawExtracted)
            ? rawExtracted.map(String).join('\n')
            : String(rawExtracted ?? '');
        } else if (isDocx) {
          const sig = buffer.subarray(0, 2).toString('ascii');
          if (sig !== 'PK') {
            res.status(400).json({ error: 'El archivo DOCX debe ser un documento Word válido (.docx).' });
            return;
          }
          sourceType = 'docx';
          const docxResult = await mammoth.extractRawText({ buffer });
          extractedText = docxResult.value || '';
        } else {
          sourceType = 'text';
          extractedText = buffer.toString('utf8');
        }
      } else {
        extractedText = rawTextInput;
      }

      const check = detectEmptyOrScannedExtract(extractedText, fileSizeBytes);
      if (!check.ok) {
        res.status(422).json({ error: check.reason });
        return;
      }

      const deterministicParsed = parseResumePlainText(extractedText);
      const ai = getGeminiClient();
      if (!ai) {
        res.json({ parsed: deterministicParsed, sourceType, extractionSource: 'local' });
        return;
      }

      try {
        const aiResult = await runWithTimeout(
          ai.interactions.create({
            model: 'gemini-4-hydrogen',
            store: false,
            generation_config: { thinking_level: 'low' },
            system_instruction:
              'Extract structured resume entities strictly from the provided resume text. NEVER invent, extrapolate, or add metrics, companies, or skills not explicitly stated.',
            input: `Extract candidate profile JSON from this resume text:\n\n${extractedText.slice(0, 9000)}`,
            response_format: {
              type: 'text',
              mime_type: 'application/json',
              schema: {
                type: 'object',
                properties: {
                  fullName: { type: 'string' },
                  headline: { type: 'string' },
                  summary: { type: 'string' },
                  email: { type: 'string' },
                  phone: { type: 'string' },
                  location: { type: 'string' },
                  linkedin: { type: 'string' },
                  github: { type: 'string' },
                  skills: { type: 'array', items: { type: 'string' } },
                },
              },
            },
          }),
          9000,
        );

        const aiJson = safeJsonParse<Record<string, unknown> | null>(aiResult.output_text, null);
        if (aiJson) {
          const mergedSkills = Array.from(
            new Set([
              ...deterministicParsed.skills,
              ...(Array.isArray(aiJson.skills)
                ? aiJson.skills.filter((s): s is string => typeof s === 'string')
                : []),
            ]),
          ).slice(0, 40);

          res.json({
            parsed: {
              ...deterministicParsed,
              fullName: sanitizePlainText(aiJson.fullName, 100) || deterministicParsed.fullName,
              headline: sanitizePlainText(aiJson.headline, 160) || deterministicParsed.headline,
              summary: sanitizePlainText(aiJson.summary, 1200) || deterministicParsed.summary,
              contact: {
                ...deterministicParsed.contact,
                email: sanitizePlainText(aiJson.email, 140) || deterministicParsed.contact.email,
                phone: sanitizePlainText(aiJson.phone, 50) || deterministicParsed.contact.phone,
                location: sanitizePlainText(aiJson.location, 100) || deterministicParsed.contact.location,
                linkedin: sanitizePlainText(aiJson.linkedin, 180) || deterministicParsed.contact.linkedin,
                github: sanitizePlainText(aiJson.github, 180) || deterministicParsed.contact.github,
              },
              skills: mergedSkills,
            },
            sourceType,
            extractionSource: 'ai-assisted',
          });
          return;
        }
      } catch (aiErr) {
        console.warn('CV import AI enrichment skipped/timeout, using deterministic parser:', aiErr);
      }

      res.json({ parsed: deterministicParsed, sourceType, extractionSource: 'local' });
    } catch (error) {
      console.error('CV import parse error:', error);
      res.status(500).json({ error: 'No se pudo procesar el documento subido.' });
    }
  });

  // CV Intelligence 3.0: Parse External Job Posting URL safely (SSRF-guarded)
  app.post('/api/jobs/parse-url', async (req, res) => {
    if (!enforceRateLimit(aiRateLimiter, req, res)) return;
    const rawUrl = typeof req.body?.url === 'string' ? req.body.url.trim() : '';
    try {
      const targetUrl = await assertSafeExternalUrl(rawUrl);
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 8000);
      const response = await fetch(targetUrl.toString(), {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; InternshipRadar/3.0)',
          Accept: 'text/html,application/xhtml+xml',
        },
      });
      clearTimeout(timeout);

      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get('location');
        if (!location) {
          res.status(400).json({ error: 'La URL redirigió sin destino válido.' });
          return;
        }
        const resolvedRedirect = new URL(location, targetUrl).toString();
        await assertSafeExternalUrl(resolvedRedirect);
        const followRes = await fetchWithTimeout(resolvedRedirect, 7000);
        if (!followRes.ok) {
          res.status(502).json({ error: `El portal externo devolvió HTTP ${followRes.status}.` });
          return;
        }
        const html = await followRes.text();
        const titleMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i);
        const plain = stripHtml(html).slice(0, 6000);
        res.json({
          title: sanitizePlainText(titleMatch?.[1] || '', 140) || 'Vacante importada',
          company: targetUrl.hostname.replace(/^www\./, '').split('.')[0] || 'Empresa',
          description: plain,
          extractedSkills: extractKnownSkills(plain),
        });
        return;
      }

      if (!response.ok) {
        res.status(502).json({ error: `El portal externo respondió HTTP ${response.status}.` });
        return;
      }

      const html = await response.text();
      const titleMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i);
      const plain = stripHtml(html).slice(0, 6000);
      res.json({
        title: sanitizePlainText(titleMatch?.[1] || '', 140) || 'Vacante importada',
        company: targetUrl.hostname.replace(/^www\./, '').split('.')[0] || 'Empresa',
        description: plain,
        extractedSkills: extractKnownSkills(plain),
      });
    } catch (error) {
      res.status(400).json({
        error:
          error instanceof Error
            ? error.message
            : 'No se pudo leer la vacante desde ese enlace; pega el texto directamente.',
      });
    }
  });

  // CV Intelligence 3.0: Bullet Optimizer (strict factual honesty, asks user when metrics missing)
  app.post('/api/ai/cv-bullet-optimize', async (req, res) => {
    if (!enforceRateLimit(aiRateLimiter, req, res)) return;
    const bullet = sanitizePlainText(req.body?.bullet, 500);
    const style = sanitizePlainText(req.body?.style, 50) || 'quantified-impact';
    const targetRole = sanitizePlainText(req.body?.targetRole, 140) || 'Intern';
    const userMetricContext = sanitizePlainText(req.body?.userMetricContext, 200);
    const dna = req.body?.dna ? sanitizeDnaPayload(req.body.dna) : null;
    const lang = req.body?.language === 'en' ? 'English' : 'Spanish';

    if (!bullet) {
      res.status(400).json({ error: 'Selecciona o escribe un logro para optimizar.' });
      return;
    }

    const hasNumericMetric = /\d+|%|x\b|\$|usd/i.test(`${bullet} ${userMetricContext}`);

    const buildDeterministicFallback = () => {
      const cleaned = bullet.replace(/^[-•*\s]+/, '').trim();
      const suffix = userMetricContext ? ` (${userMetricContext})` : '';
      let improved = cleaned;
      if (style === 'concise-executive') {
        improved = cleaned.replace(/\s+/g, ' ').slice(0, 150) + suffix;
      } else if (style === 'technical-engineering') {
        improved = /^desarroll|implement|constru|optimiz|built|designed|implemented/i.test(cleaned)
          ? `${cleaned}${suffix}`
          : `Implementé ${cleaned.charAt(0).toLowerCase()}${cleaned.slice(1)}${suffix}`;
      } else if (!/^(asesor|desarroll|implement|constru|optimiz|diseñ|lider|coordin|analiz|built|developed|implemented|led|designed)/i.test(cleaned)) {
        improved = `Desarrollé ${cleaned.charAt(0).toLowerCase()}${cleaned.slice(1)}${suffix}`;
      } else {
        improved = `${cleaned}${suffix}`;
      }

      return {
        improvedBullet: improved,
        rationale:
          lang === 'English'
            ? 'Strengthened action-verb opening while preserving only verified facts.'
            : 'Se reforzó el verbo de acción manteniendo estrictamente tus hechos reales sin inventar métricas.',
        needsMetricClarification: !hasNumericMetric,
        clarificationPrompt: !hasNumericMetric
          ? lang === 'English'
            ? 'Do you have a real scope or number for this achievement (e.g., users served, hours saved, modules built)?'
            : '¿Tienes un dato real de alcance para este logro (ej. usuarios atendidos, módulos creados o tiempo ahorrado)?'
          : '',
      };
    };

    const ai = getGeminiClient();
    if (!ai) {
      res.json(buildDeterministicFallback());
      return;
    }

    try {
      const interaction = await runWithTimeout(
        ai.interactions.create({
          model: 'gemini-4-hydrogen',
          store: false,
          generation_config: { thinking_level: 'low' },
          system_instruction: `Rewrite ONE resume achievement bullet in ${lang} for role "${targetRole}" using style "${style}".
STRICT HONESTY: NEVER invent numbers, percentages, team sizes, or technologies not present in the bullet, userMetricContext, or Career DNA. If no metric exists yet, set needsMetricClarification=true and ask a concise question in clarificationPrompt.`,
          input: `Original bullet: ${bullet}
Verified user metric clarification (if provided): ${userMetricContext || 'None'}
Career DNA skills: ${dna?.skills.join(', ') || 'General'}`,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                improvedBullet: { type: 'string' },
                rationale: { type: 'string' },
                needsMetricClarification: { type: 'boolean' },
                clarificationPrompt: { type: 'string' },
              },
              required: ['improvedBullet', 'rationale', 'needsMetricClarification'],
            },
          },
        }),
        9000,
      );
      const parsed = safeJsonParse<Record<string, unknown> | null>(interaction.output_text, null);
      if (parsed && typeof parsed.improvedBullet === 'string') {
        res.json({
          improvedBullet: parsed.improvedBullet,
          rationale: String(parsed.rationale || ''),
          needsMetricClarification: !hasNumericMetric && Boolean(parsed.needsMetricClarification ?? true),
          clarificationPrompt: !hasNumericMetric ? String(parsed.clarificationPrompt || buildDeterministicFallback().clarificationPrompt) : '',
        });
        return;
      }
    } catch (err) {
      console.warn('Bullet optimizer fallback used:', err);
    }

    res.json(buildDeterministicFallback());
  });

  // CV Intelligence 3.0: Generate 3 Professional Summary Variations
  app.post('/api/ai/cv-summary-generate', async (req, res) => {
    if (!enforceRateLimit(aiRateLimiter, req, res)) return;
    const dna = sanitizeDnaPayload(req.body?.dna);
    const targetRole = sanitizePlainText(req.body?.targetRole, 140) || 'Software Engineering Intern';
    const lang = req.body?.language === 'en' ? 'English' : 'Spanish';

    if (!dna) {
      res.status(400).json({ error: 'Se requiere Career DNA válido.' });
      return;
    }

    const topSkills = dna.skills.slice(0, 5).join(', ');
    const edu = dna.education[0]?.degree || 'Ingeniería / Ciencias';
    const deterministicVariations = [
      {
        label: 'Conciso Técnico',
        text: `${edu} con experiencia práctica en ${topSkills}. Enfoque en ${targetRole} entregando código limpio, pruebas y soluciones verificables.`,
      },
      {
        label: 'Enfocado en Proyectos',
        text: `Candidato a ${targetRole} (${edu}) con proyectos reales aplicados en ${dna.projects.slice(0, 2).map((p) => p.name).join(' y ') || topSkills}.`,
      },
      {
        label: 'Liderazgo y Aprendizaje',
        text: `${dna.headline || edu}. Dominio comprobado en ${topSkills}, mentoría técnica y disponibilidad para ${dna.availability || 'prácticas internacionales'}.`,
      },
    ];

    const ai = getGeminiClient();
    if (!ai) {
      res.json({ variations: deterministicVariations });
      return;
    }

    try {
      const interaction = await runWithTimeout(
        ai.interactions.create({
          model: 'gemini-4-hydrogen',
          store: false,
          generation_config: { thinking_level: 'low' },
          system_instruction: `Write 3 distinct concise resume summary variations (max 45 words each) in ${lang} for "${targetRole}". Use ONLY verified Career DNA facts.`,
          input: buildDnaContextText(dna),
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                variations: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      label: { type: 'string' },
                      text: { type: 'string' },
                    },
                    required: ['label', 'text'],
                  },
                },
              },
              required: ['variations'],
            },
          },
        }),
        9000,
      );
      const parsed = safeJsonParse<{ variations?: Array<{ label: string; text: string }> } | null>(
        interaction.output_text,
        null,
      );
      if (parsed?.variations && parsed.variations.length > 0) {
        res.json({ variations: parsed.variations.slice(0, 3) });
        return;
      }
    } catch (err) {
      console.warn('Summary variations fallback used:', err);
    }

    res.json({ variations: deterministicVariations });
  });

  // CV Intelligence 3.0: Full Tailored CV Generator (with fast truthful fallback)
  app.post('/api/ai/cv-tailor', async (req, res) => {
    if (!enforceRateLimit(aiRateLimiter, req, res)) return;
    const dna = sanitizeDnaPayload(req.body?.dna);
    const targetRole = sanitizePlainText(req.body?.targetRole, 140);
    const jobDescription = sanitizePlainText(req.body?.jobDescription, 3500);
    const requiredSkills = sanitizeStringArray(req.body?.requiredSkills, 25, 60);
    const lang = req.body?.language === 'en' ? 'English' : 'Spanish';

    if (!dna || !targetRole) {
      res.status(400).json({ error: 'Se requiere Career DNA y puesto objetivo.' });
      return;
    }

    const reqSet = new Set(requiredSkills.map((s) => s.toLowerCase()));
    const prioritizedSkills = [
      ...dna.skills.filter((s) => reqSet.has(s.toLowerCase()) || jobDescription.toLowerCase().includes(s.toLowerCase())),
      ...dna.skills.filter((s) => !reqSet.has(s.toLowerCase()) && !jobDescription.toLowerCase().includes(s.toLowerCase())),
    ].slice(0, 12);

    const deterministicTailored = {
      tailoredSummary: `${dna.education[0]?.degree || dna.headline} orientado a ${targetRole}. Experiencia práctica comprobada en ${prioritizedSkills.slice(0, 5).join(', ')} y proyectos documentados.`,
      tailoredHighlights: [
        ...dna.experience.map((e) => `${e.role} (${e.organization}): ${e.summary}`),
        ...dna.projects.map((p) => `${p.name}: ${p.description} [${p.technologies.join(', ')}]`),
      ].slice(0, 5),
      recommendedSkillsOrder: prioritizedSkills,
      atsNotes: [
        `Se priorizaron ${prioritizedSkills.slice(0, 4).join(', ')} presentes en tu Career DNA para alinear con ${targetRole}.`,
      ],
    };

    const ai = getGeminiClient();
    if (!ai) {
      res.json(deterministicTailored);
      return;
    }

    try {
      const interaction = await runWithTimeout(
        ai.interactions.create({
          model: 'gemini-4-hydrogen',
          store: false,
          generation_config: { thinking_level: 'low' },
          system_instruction: `Tailor the candidate's resume in ${lang} for "${targetRole}". STRICT RULE: NEVER invent companies, metrics, dates, or skills absent from Career DNA.`,
          input: `JOB DESCRIPTION:\n${jobDescription || 'Target role: ' + targetRole}\nREQUIRED SKILLS: ${requiredSkills.join(', ')}\n\nCAREER DNA:\n${buildDnaContextText(dna)}`,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                tailoredSummary: { type: 'string' },
                tailoredHighlights: { type: 'array', items: { type: 'string' } },
                recommendedSkillsOrder: { type: 'array', items: { type: 'string' } },
                atsNotes: { type: 'array', items: { type: 'string' } },
              },
              required: ['tailoredSummary', 'tailoredHighlights', 'recommendedSkillsOrder'],
            },
          },
        }),
        11000,
      );

      const parsed = safeJsonParse<Record<string, unknown> | null>(interaction.output_text, null);
      if (parsed && typeof parsed.tailoredSummary === 'string') {
        res.json(parsed);
        return;
      }
    } catch (err) {
      console.warn('CV tailor fallback used:', err);
    }

    res.json(deterministicTailored);
  });

  // Recruiter & hiring manager contact email lookup (DNS MX verification + public web search + honest pattern estimation)
  const mxCache = new Map<string, { at: number; mxValid: boolean | null; mailProvider: string | null }>();
  const MX_CACHE_TTL_MS = 15 * 60 * 1000;

  async function resolveDomainMxSafe(
    domain: string,
  ): Promise<{ mxValid: boolean | null; mailProvider: string | null }> {
    const clean = sanitizeDomain(domain);
    if (!clean) return { mxValid: false, mailProvider: null };

    const cached = mxCache.get(clean);
    if (cached && Date.now() - cached.at < MX_CACHE_TTL_MS) {
      return { mxValid: cached.mxValid, mailProvider: cached.mailProvider };
    }

    try {
      const records = await Promise.race([
        dns.resolveMx(clean),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error('mx_timeout')), 2500),
        ),
      ]);
      const sortedHosts = records
        .sort((a, b) => a.priority - b.priority)
        .map((r) => r.exchange.replace(/\.+$/, ''))
        .filter(Boolean);
      const result = {
        mxValid: sortedHosts.length > 0,
        mailProvider: classifyMailProviderFromMx(sortedHosts),
      };
      if (mxCache.size > 500) {
        const firstKey = mxCache.keys().next().value;
        if (firstKey) mxCache.delete(firstKey);
      }
      mxCache.set(clean, { at: Date.now(), ...result });
      return result;
    } catch (err) {
      const code = (err as { code?: string } | null)?.code;
      // ENODATA / ENOTFOUND means domain explicitly lacks MX records; timeouts/network errors stay null (unknown)
      const mxValid = code === 'ENODATA' || code === 'ENOTFOUND' ? false : null;
      const result = { mxValid, mailProvider: null };
      if (mxValid === false) {
        mxCache.set(clean, { at: Date.now(), ...result });
      }
      return result;
    }
  }

  app.post('/api/contacts/lookup', async (req, res) => {
    if (!enforceRateLimit(contactRateLimiter, req, res)) return;

    const company = sanitizePlainText(req.body?.company, 120);
    const roleTitle = sanitizePlainText(req.body?.roleTitle, 160);
    const sourceUrl = sanitizeHttpUrl(req.body?.sourceUrl);
    const overrideDomain = sanitizePlainText(req.body?.domain, 160);
    const contactName = sanitizePlainText(req.body?.contactName, 100);
    const useWebSearch = req.body?.useWebSearch !== false;
    const language: 'es' | 'en' = req.body?.language === 'en' ? 'en' : 'es';

    if (!company && !overrideDomain) {
      res.status(400).json({
        error:
          language === 'en'
            ? 'Provide a company name or domain to look up contacts.'
            : 'Indica el nombre de la empresa o dominio para buscar contactos.',
      });
      return;
    }

    const inferred = inferCompanyDomain(company || overrideDomain, sourceUrl, overrideDomain);
    const domain = inferred.domain;

    const mxPromise = resolveDomainMxSafe(domain);

    let detectedPattern: EmailFormatPattern | null = getKnownEmailPattern(domain);
    let patternSourceNote: string | null = detectedPattern
      ? language === 'en'
        ? `Known corporate format (${detectedPattern}@${domain})`
        : `Formato corporativo habitual (${detectedPattern}@${domain})`
      : null;

    const publicCandidates: ContactEmailCandidate[] = [];
    const groundedLinks: Array<{ uri: string; title: string }> = [];
    let searchUsed = false;

    const ai = useWebSearch ? getGeminiClient() : null;
    if (ai && company) {
      try {
        const searchPrompt = [
          `Look up ONLY publicly published recruiting, university recruiting, campus hiring, or careers contact email addresses for "${company}" (domain: ${domain})${roleTitle ? ` related to "${roleTitle}"` : ''}.`,
          contactName
            ? `Also check if "${company}" has a publicly known employee email address format (for example first.last@${domain}, first@${domain}, flast@${domain}, first_last@${domain}). Do NOT invent or guess a private personal email for "${contactName}".`
            : `Also identify if "${company}" has a publicly documented email format pattern (first.last, first, flast, first_last, first.l, or firstlast).`,
          `Respond strictly in JSON matching:`,
          `{"publicEmails":[{"email":"...","label":"...","note":"..."}],"emailPattern":"first.last|first|flast|first_last|first.l|firstlast|null","patternNote":"..."}`,
          `Only include email addresses literally found on public pages via Google Search. If none are found, return an empty publicEmails array.`,
        ].join('\n');

        const response = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: searchPrompt,
          config: {
            tools: [{ googleSearch: {} }],
          },
        });
        searchUsed = true;

        const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
        for (const c of chunks) {
          const safeUri = sanitizeHttpUrl(c.web?.uri);
          if (!safeUri) continue;
          groundedLinks.push({
            uri: safeUri,
            title: sanitizePlainText(c.web?.title, 140) || safeUri,
          });
          if (groundedLinks.length >= 6) break;
        }

        const rawText = response.text ?? '';
        const jsonMatch = /\{[\s\S]*\}/.exec(rawText);
        const parsed = jsonMatch
          ? safeJsonParse<{
              publicEmails?: Array<{ email?: string; label?: string; note?: string }>;
              emailPattern?: string | null;
              patternNote?: string | null;
            } | null>(jsonMatch[0], null)
          : null;

        const primarySourceUri = groundedLinks[0]?.uri;

        if (parsed?.publicEmails && Array.isArray(parsed.publicEmails)) {
          for (const item of parsed.publicEmails.slice(0, 6)) {
            const validEmail = sanitizeEmailAddress(item?.email);
            if (!validEmail) continue;
            // Only keep emails that belong to the target domain or explicitly match company/public recruiting
            const emailDomain = validEmail.split('@')[1] || '';
            const companyToken = company.toLowerCase().replace(/[^a-z0-9]/g, '');
            const matchesTarget =
              emailDomain === domain ||
              emailDomain.endsWith(`.${domain}`) ||
              (companyToken.length >= 4 && emailDomain.includes(companyToken));
            if (!matchesTarget) continue;

            publicCandidates.push({
              email: validEmail,
              label:
                sanitizePlainText(item?.label, 80) ||
                (language === 'en' ? 'Public recruiting email' : 'Correo público de reclutamiento'),
              sourceType: 'public-verified',
              confidence: primarySourceUri ? 'high' : 'medium',
              note:
                sanitizePlainText(item?.note, 140) ||
                (language === 'en'
                  ? 'Found in public search results'
                  : 'Encontrado en fuentes públicas'),
              sourceUrl: primarySourceUri,
            });
          }
        }

        // Also catch any valid on-domain emails mentioned directly in the grounded response text
        if (publicCandidates.length === 0 && rawText) {
          for (const email of extractValidEmailsFromText(rawText, 4)) {
            const emailDomain = email.split('@')[1] || '';
            if (emailDomain !== domain && !emailDomain.endsWith(`.${domain}`)) continue;
            publicCandidates.push({
              email,
              label: language === 'en' ? 'Public email (web)' : 'Correo público (web)',
              sourceType: 'public-verified',
              confidence: primarySourceUri ? 'medium' : 'low',
              note:
                language === 'en'
                  ? 'Mentioned in public web results — verify before sending'
                  : 'Mencionado en resultados públicos — verifica antes de enviar',
              sourceUrl: primarySourceUri,
            });
          }
        }

        const validPatterns: EmailFormatPattern[] = [
          'first.last',
          'first',
          'flast',
          'first_last',
          'first.l',
          'firstlast',
        ];
        if (
          parsed?.emailPattern &&
          validPatterns.includes(parsed.emailPattern as EmailFormatPattern)
        ) {
          detectedPattern = parsed.emailPattern as EmailFormatPattern;
          patternSourceNote =
            sanitizePlainText(parsed.patternNote, 140) ||
            (language === 'en'
              ? `Detected format: ${detectedPattern}@${domain}`
              : `Formato detectado: ${detectedPattern}@${domain}`);
        }
      } catch (err) {
        console.warn('Contact web lookup fallback used:', err);
      }
    }

    const { mxValid, mailProvider } = await mxPromise;

    const estimatedCandidates = estimateContactEmails({
      company: company || domain,
      domain,
      contactName,
      preferredPattern: detectedPattern,
      language,
    });

    const seenEmails = new Set<string>();
    const candidates: ContactEmailCandidate[] = [];
    for (const c of [...publicCandidates, ...estimatedCandidates]) {
      if (seenEmails.has(c.email)) continue;
      seenEmails.add(c.email);
      candidates.push(c);
    }

    const payload: ContactLookupResult = {
      company: company || domain,
      domain,
      domainSource: inferred.source,
      mxValid,
      mailProvider,
      detectedPattern,
      patternSourceNote,
      candidates: candidates.slice(0, 12),
      groundedLinks,
      searchUsed,
      checkedAt: new Date().toISOString(),
    };

    res.json(payload);
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    // Vite 8 injects /@vite/client with hmrPort=24678 in middlewareMode even when
    // server.hmr and server.ws are false, which triggers "WebSocket closed without opened."
    // Neutralize the HMR WS transport while keeping all exports (updateStyle, etc.).
    app.get('/@vite/client', async (_req, res, next) => {
      try {
        const result = await vite.transformRequest('/@vite/client');
        if (!result?.code) return next();
        const patched = result.code.replace(
          'const createWebSocketModuleRunnerTransport = (options) => {',
          'const createWebSocketModuleRunnerTransport = () => ({ async connect() {}, async disconnect() {}, send() {} }); const _unusedViteWsTransport = (options) => {',
        );
        res.setHeader('Cache-Control', 'no-store');
        res.type('application/javascript').send(patched);
      } catch (err) {
        next(err);
      }
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(__dirname, 'dist');
    const resolvedDist = fs.existsSync(distPath) ? distPath : __dirname;
    app.use(express.static(resolvedDist));
    app.get('*', (req, res) => {
      const indexFile = path.join(resolvedDist, 'index.html');
      try {
        let html = fs.readFileSync(indexFile, 'utf8');
        const meta = resolveSeoRouteMeta(req.path || '/');
        const baseUrl = sanitizeHttpUrl(process.env.APP_URL) || '';
        const canonical = baseUrl ? `${baseUrl.replace(/\/+$/, '')}${meta.canonicalPath}` : meta.canonicalPath;
        html = html
          .replace(/<title>[\s\S]*?<\/title>/, `<title>${escapeHtmlSafe(meta.title)}</title>`)
          .replace(
            /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/,
            `<meta name="description" content="${escapeHtmlSafe(meta.description)}" />`,
          )
          .replace(
            /<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>/,
            `<link rel="canonical" href="${escapeHtmlSafe(canonical)}" />`,
          );
        res.type('text/html').send(html);
      } catch {
        res.sendFile(indexFile);
      }
    });
  }

  const server = http.createServer(app);

  // Real-time Gemini Live API WebSocket Bridge (/ws/interview-live) with quota guard
  const wss = new WebSocketServer({ server, path: '/ws/interview-live' });
  wss.on('connection', (clientWs: WebSocket, req) => {
    const clientIp = req.socket.remoteAddress || 'unknown';
    const quota = consumeDailyQuota({ identity: null, ip: clientIp, metric: 'voice' });
    if (!quota.allowed) {
      clientWs.send(
        JSON.stringify({
          type: 'error',
          code: 'QUOTA_EXCEEDED',
          message: 'Alcanzaste el límite diario de sesiones de voz para tu plan.',
        }),
      );
      clientWs.close(1008, 'Voice quota exceeded');
      return;
    }
    const liveAi = getGeminiV1BetaClient();
    if (!liveAi) {
      clientWs.send(
        JSON.stringify({
          type: 'error',
          code: 'NO_API_KEY',
          message: 'GEMINI_API_KEY no configurada en el servidor.',
        }),
      );
      clientWs.close(1008, 'Gemini API key unavailable');
      return;
    }

    let liveSession: Awaited<ReturnType<typeof liveAi.live.connect>> | null = null;
    let closed = false;

    const cleanup = () => {
      closed = true;
      try {
        liveSession?.close();
      } catch {
        // Ignore close cleanup errors
      }
      liveSession = null;
    };

    clientWs.on('close', cleanup);
    clientWs.on('error', cleanup);

    clientWs.on('message', async (rawData) => {
      if (closed) return;
      let msg: Record<string, unknown> | null = null;
      try {
        msg = JSON.parse(rawData.toString()) as Record<string, unknown>;
      } catch {
        return;
      }

      if (msg.type === 'init' && !liveSession) {
        const roleTitle = sanitizePlainText(msg.roleTitle, 160) || 'Intern';
        const company = sanitizePlainText(msg.company, 120) || 'Company';
        const format = sanitizePlainText(msg.format, 40) || 'mixed';
        const langLabel = msg.language === 'en' ? 'English' : 'Spanish';
        const candidateSummary = sanitizePlainText(msg.candidateSummary, 600);
        const oppSummary = sanitizePlainText(msg.opportunitySummary, 600);

        const sysPrompt = `You are a realistic human interviewer at ${company} conducting a live voice phone interview for "${roleTitle}" (format: ${format}) in ${langLabel}.
${oppSummary ? `Role context: ${oppSummary}` : ''}
${candidateSummary ? `Candidate profile: ${candidateSummary}` : ''}
RULES:
- Greet briefly and ask ONLY ONE clear opening question.
- Keep responses concise and natural for spoken dialogue (2-3 short sentences).
- Listen attentively, ask follow-up questions if answers lack concrete details, and adapt difficulty.`;

        try {
          liveSession = await liveAi.live.connect({
            model: 'gemini-4-live',
            config: {
              responseModalities: [Modality.AUDIO],
              speechConfig: {
                voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Zephyr' } },
              },
              inputAudioTranscription: {},
              outputAudioTranscription: {},
              systemInstruction: sysPrompt,
            },
            callbacks: {
              onmessage: (liveMsg: LiveServerMessage) => {
                if (closed || clientWs.readyState !== 1) return;
                const sc = liveMsg.serverContent;
                if (sc?.inputTranscription?.text) {
                  clientWs.send(
                    JSON.stringify({
                      type: 'inputTranscript',
                      text: sc.inputTranscription.text,
                    }),
                  );
                }
                if (sc?.outputTranscription?.text) {
                  clientWs.send(
                    JSON.stringify({
                      type: 'outputTranscript',
                      text: sc.outputTranscription.text,
                    }),
                  );
                }
                for (const part of sc?.modelTurn?.parts ?? []) {
                  if (part.inlineData?.data) {
                    clientWs.send(
                      JSON.stringify({
                        type: 'audio',
                        data: part.inlineData.data,
                      }),
                    );
                  }
                }
                if (sc?.interrupted) {
                  clientWs.send(JSON.stringify({ type: 'interrupted' }));
                }
                if (sc?.turnComplete) {
                  clientWs.send(JSON.stringify({ type: 'turnComplete' }));
                }
              },
              onerror: () => {
                if (!closed && clientWs.readyState === 1) {
                  clientWs.send(
                    JSON.stringify({
                      type: 'error',
                      code: 'LIVE_STREAM_ERROR',
                      message: 'La sesión de audio en tiempo real se desconectó.',
                    }),
                  );
                }
              },
            },
          });

          if (!closed && clientWs.readyState === 1) {
            clientWs.send(JSON.stringify({ type: 'ready' }));
            liveSession.sendRealtimeInput({
              text:
                langLabel === 'Spanish'
                  ? 'Inicia la entrevista presentándote brevemente y haciendo la primera pregunta.'
                  : 'Begin the interview by briefly introducing yourself and asking the first question.',
            });
          }
        } catch (err) {
          console.error('Live API connection error:', err);
          if (!closed && clientWs.readyState === 1) {
            clientWs.send(
              JSON.stringify({
                type: 'error',
                code: 'LIVE_CONNECT_FAILED',
                message: 'No se pudo iniciar Gemini Live Audio; puedes usar voz por turnos.',
              }),
            );
          }
        }
        return;
      }

      if (!liveSession) return;

      if (msg.type === 'audio' && typeof msg.data === 'string') {
        liveSession.sendRealtimeInput({
          audio: { data: msg.data, mimeType: 'audio/pcm;rate=16000' },
        });
      } else if (msg.type === 'text' && typeof msg.text === 'string') {
        const cleanText = sanitizePlainText(msg.text, 2000);
        if (cleanText) {
          liveSession.sendRealtimeInput({ text: cleanText });
        }
      } else if (msg.type === 'stage' && typeof msg.stage === 'string') {
        const cleanStage = sanitizePlainText(msg.stage, 100);
        if (cleanStage) {
          liveSession.sendContextUpdate({
            systemInstruction: `Transition naturally to interview stage: ${cleanStage}. Ask one focused question.`,
          });
        }
      }
    });
  });

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Internship Radar server running on http://0.0.0.0:${PORT}`);
    // Warm the live feed on startup and keep it continuously updated in the background
    void fetchLivePublicOpportunities(false).catch((err) => {
      console.warn('Initial background feed warm-up failed:', err);
    });
    const refreshTimer = setInterval(() => {
      void fetchLivePublicOpportunities(true).catch((err) => {
        console.warn('Scheduled background feed refresh failed:', err);
      });
    }, AUTO_REFRESH_INTERVAL_MS);
    refreshTimer.unref();
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
