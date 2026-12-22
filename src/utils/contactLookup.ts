import type { AppLanguage } from './i18n.ts';

export type EmailFormatPattern =
  | 'first.last'
  | 'first'
  | 'flast'
  | 'first_last'
  | 'first.l'
  | 'firstlast';

export type ContactEmailSourceType =
  | 'public-verified'
  | 'known-inbox'
  | 'estimated-pattern'
  | 'generic-alias';

export interface ContactEmailCandidate {
  email: string;
  label: string;
  sourceType: ContactEmailSourceType;
  confidence: 'high' | 'medium' | 'low';
  pattern?: EmailFormatPattern;
  note?: string;
  sourceUrl?: string;
}

export interface ContactLookupResult {
  company: string;
  domain: string;
  domainSource: 'override' | 'known-map' | 'source-url' | 'slug-guess';
  mxValid: boolean | null;
  mailProvider: string | null;
  detectedPattern: EmailFormatPattern | null;
  patternSourceNote: string | null;
  candidates: ContactEmailCandidate[];
  groundedLinks: Array<{ uri: string; title: string }>;
  searchUsed: boolean;
  checkedAt: string;
}

/**
 * Curated corporate domains for major employers whose ATS links live on
 * third-party job boards (Greenhouse, Ashby, Lever, Workday, Simplify, etc.).
 */
const KNOWN_COMPANY_DOMAINS: Record<string, string> = {
  amazon: 'amazon.com',
  aws: 'amazon.com',
  google: 'google.com',
  alphabet: 'google.com',
  meta: 'meta.com',
  'meta platforms': 'meta.com',
  microsoft: 'microsoft.com',
  apple: 'apple.com',
  nvidia: 'nvidia.com',
  netflix: 'netflix.com',
  openai: 'openai.com',
  anthropic: 'anthropic.com',
  stripe: 'stripe.com',
  databricks: 'databricks.com',
  cloudflare: 'cloudflare.com',
  coinbase: 'coinbase.com',
  airbnb: 'airbnb.com',
  figma: 'figma.com',
  notion: 'makenotion.com',
  linear: 'linear.app',
  perplexity: 'perplexity.ai',
  cohere: 'cohere.com',
  supabase: 'supabase.io',
  replit: 'replit.com',
  ramp: 'ramp.com',
  vercel: 'vercel.com',
  pinterest: 'pinterest.com',
  lyft: 'lyft.com',
  uber: 'uber.com',
  doordash: 'doordash.com',
  instacart: 'instacart.com',
  duolingo: 'duolingo.com',
  'scale ai': 'scale.com',
  scale: 'scale.com',
  brex: 'brex.com',
  mongodb: 'mongodb.com',
  waymo: 'waymo.com',
  spacex: 'spacex.com',
  roblox: 'roblox.com',
  asana: 'asana.com',
  reddit: 'reddit.com',
  gitlab: 'gitlab.com',
  github: 'github.com',
  discord: 'discord.com',
  dropbox: 'dropbox.com',
  twitch: 'twitch.tv',
  elastic: 'elastic.co',
  robinhood: 'robinhood.com',
  datadog: 'datadoghq.com',
  sentry: 'sentry.io',
  okta: 'okta.com',
  twilio: 'twilio.com',
  mozilla: 'mozilla.org',
  'epic games': 'epicgames.com',
  'riot games': 'riotgames.com',
  coursera: 'coursera.org',
  gusto: 'gusto.com',
  carta: 'carta.com',
  plaid: 'plaid.com',
  palantir: 'palantir.com',
  snowflake: 'snowflake.com',
  salesforce: 'salesforce.com',
  oracle: 'oracle.com',
  ibm: 'ibm.com',
  intel: 'intel.com',
  amd: 'amd.com',
  qualcomm: 'qualcomm.com',
  tesla: 'tesla.com',
  rivian: 'rivian.com',
  'lucid motors': 'lucidmotors.com',
  'goldman sachs': 'gs.com',
  jpmorgan: 'jpmorgan.com',
  'jp morgan': 'jpmorgan.com',
  'jpmorgan chase': 'jpmorgan.com',
  'morgan stanley': 'morganstanley.com',
  citadel: 'citadel.com',
  'jane street': 'janestreet.com',
  'two sigma': 'twosigma.com',
  optiver: 'optiver.com',
  'jump trading': 'jumptrading.com',
  'virtu financial': 'virtu.com',
  imc: 'imc.com',
  'imc trading': 'imc.com',
  drw: 'drw.com',
  'aqr capital': 'aqr.com',
  'akuna capital': 'akunacapital.com',
  point72: 'point72.com',
  blackrock: 'blackrock.com',
  blackstone: 'blackstone.com',
  visa: 'visa.com',
  mastercard: 'mastercard.com',
  paypal: 'paypal.com',
  block: 'squareup.com',
  mckinsey: 'mckinsey.com',
  'boston consulting group': 'bcg.com',
  bcg: 'bcg.com',
  'bain & company': 'bain.com',
  deloitte: 'deloitte.com',
  pwc: 'pwc.com',
  kpmg: 'kpmg.com',
  ey: 'ey.com',
  accenture: 'accenture.com',
  disney: 'disney.com',
  'walt disney': 'disney.com',
  spotify: 'spotify.com',
  tiktok: 'tiktok.com',
  bytedance: 'bytedance.com',
  snap: 'snap.com',
  shopify: 'shopify.com',
  atlassian: 'atlassian.com',
  'crusoe energy': 'crusoe.ai',
  mercor: 'mercor.com',
  sierra: 'sierra.ai',
  'match group': 'matchgroup.com',
  corning: 'corning.com',
  bosch: 'bosch.com',
  'bosch group': 'bosch.com',
  outreachy: 'outreachy.org',
};

/**
 * Common known corporate email formats (publicly documented patterns).
 */
const KNOWN_EMAIL_PATTERNS: Record<string, EmailFormatPattern> = {
  'google.com': 'firstlast',
  'amazon.com': 'first.last',
  'meta.com': 'first.last',
  'microsoft.com': 'first.last',
  'apple.com': 'first.last',
  'stripe.com': 'first',
  'openai.com': 'first',
  'anthropic.com': 'first',
  'notion.com': 'first',
  'makenotion.com': 'first',
  'figma.com': 'first',
  'linear.app': 'first',
  'vercel.com': 'first.last',
  'airbnb.com': 'first.last',
  'databricks.com': 'first.last',
  'cloudflare.com': 'flast',
  'nvidia.com': 'flast',
  'gs.com': 'first.last',
  'jpmorgan.com': 'first.last',
  'morganstanley.com': 'first.last',
  'mckinsey.com': 'first_last',
  'deloitte.com': 'flast',
  'pwc.com': 'first.last',
  'ey.com': 'first.last',
  'accenture.com': 'first.last',
  'shopify.com': 'first.last',
  'netflix.com': 'flast',
  'uber.com': 'first.last',
  'lyft.com': 'first',
  'optiver.com': 'firstlast',
  'janestreet.com': 'flast',
  'citadel.com': 'first.last',
  'twosigma.com': 'first.last',
};

// Keep pattern lookup clean and strictly typed
const VALID_PATTERNS: ReadonlySet<EmailFormatPattern> = new Set([
  'first.last',
  'first',
  'flast',
  'first_last',
  'first.l',
  'firstlast',
]);

/**
 * Publicly known official recruiting/early-career email addresses (not personal emails).
 */
const KNOWN_PUBLIC_INBOXES: Record<
  string,
  Array<{ email: string; labelEs: string; labelEn: string }>
> = {
  'outreachy.org': [
    {
      email: 'organizers@outreachy.org',
      labelEs: 'Equipo organizador (público)',
      labelEn: 'Organizers inbox (public)',
    },
  ],
};

const ATS_HOSTS = [
  'greenhouse.io',
  'ashbyhq.com',
  'lever.co',
  'myworkdayjobs.com',
  'smartrecruiters.com',
  'workable.com',
  'icims.com',
  'taleo.net',
  'successfactors.com',
  'jobvite.com',
  'breezy.hr',
  'bamboohr.com',
  'rippling.com',
  'simplify.jobs',
  'linkedin.com',
  'indeed.com',
  'glassdoor.com',
  'handshake.com',
  'joinhandshake.com',
  'amazon.jobs',
  'wellfound.com',
  'remotive.com',
  'jobicy.com',
  'ycombinator.com',
  'workatastartup.com',
  'example.com',
];

const PUBLIC_HOSTNAME_RE = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/;
const STRICT_EMAIL_RE = /^[a-z0-9](?:[a-z0-9._%+-]{0,62}[a-z0-9])?@[a-z0-9.-]+\.[a-z]{2,24}$/;
const BLOCKED_SUFFIXES = ['.local', '.internal', '.localhost', '.arpa', '.home', '.lan'];

export function sanitizeDomain(raw: string | null | undefined): string | null {
  if (typeof raw !== 'string') return null;
  let cleaned = raw.trim().toLowerCase();
  if (!cleaned) return null;
  cleaned = cleaned.replace(/^https?:\/\//i, '');
  cleaned = cleaned.split('/')[0] || '';
  cleaned = cleaned.split('?')[0] || '';
  cleaned = cleaned.split('#')[0] || '';
  cleaned = cleaned.split(':')[0] || '';
  cleaned = cleaned.replace(/^www\./, '');
  cleaned = cleaned.replace(/\.+$/, '');
  if (!cleaned || cleaned.length > 180) return null;
  if (!PUBLIC_HOSTNAME_RE.test(cleaned)) return null;
  if (BLOCKED_SUFFIXES.some((suf) => cleaned.endsWith(suf))) return null;
  if (/^\d+\.\d+\.\d+\.\d+$/.test(cleaned)) return null;
  return cleaned;
}

export function sanitizeEmailAddress(raw: string | null | undefined): string | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw.trim().toLowerCase();
  if (!cleaned || cleaned.length > 120) return null;
  if (/[\u0000-\u001F\u007F\s<>",;]/.test(cleaned)) return null;
  if (!STRICT_EMAIL_RE.test(cleaned)) return null;
  const domainPart = cleaned.split('@')[1];
  if (!sanitizeDomain(domainPart)) return null;
  return cleaned;
}

function normalizeCompanyKey(company: string): string {
  return company
    .toLowerCase()
    .replace(/\([^)]*\)/g, '')
    .replace(/\b(inc|corp|corporation|llc|ltd|limited|plc|gmbh|sa|ag|holdings|co)\.?$/gi, '')
    .replace(/[^a-z0-9& ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function extractBaseDomainFromUrl(sourceUrl: string | null | undefined): string | null {
  if (!sourceUrl) return null;
  try {
    const parsed = new URL(sourceUrl.trim());
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    const host = sanitizeDomain(parsed.hostname);
    if (!host) return null;
    if (ATS_HOSTS.some((ats) => host === ats || host.endsWith(`.${ats}`))) {
      return null;
    }
    const parts = host.split('.');
    // Strip common careers subdomains (careers.foo.com -> foo.com, jobs.foo.co.uk -> foo.co.uk)
    const strippedPrefix = /^(careers|jobs|apply|talent|university|students|recruiting|campus|hr|join|www\d*)$/;
    while (parts.length > 2 && strippedPrefix.test(parts[0])) {
      parts.shift();
    }
    return sanitizeDomain(parts.join('.'));
  } catch {
    return null;
  }
}

export function inferCompanyDomain(
  company: string,
  sourceUrl?: string | null,
  overrideDomain?: string | null,
): { domain: string; source: ContactLookupResult['domainSource'] } {
  const cleanOverride = sanitizeDomain(overrideDomain);
  if (cleanOverride) {
    return { domain: cleanOverride, source: 'override' };
  }

  const key = normalizeCompanyKey(company);
  if (key && KNOWN_COMPANY_DOMAINS[key]) {
    return { domain: KNOWN_COMPANY_DOMAINS[key], source: 'known-map' };
  }

  // Partial key match for names like "Amazon Web Services" or "Google Cloud"
  for (const [knownKey, domain] of Object.entries(KNOWN_COMPANY_DOMAINS)) {
    if (knownKey.length >= 4 && (key === knownKey || key.startsWith(`${knownKey} `))) {
      return { domain, source: 'known-map' };
    }
  }

  const fromUrl = extractBaseDomainFromUrl(sourceUrl);
  if (fromUrl) {
    return { domain: fromUrl, source: 'source-url' };
  }

  const slug = key.replace(/[^a-z0-9]+/g, '') || 'company';
  return { domain: `${slug}.com`, source: 'slug-guess' };
}

export function getKnownEmailPattern(domain: string): EmailFormatPattern | null {
  const clean = sanitizeDomain(domain);
  if (!clean) return null;
  const raw = KNOWN_EMAIL_PATTERNS[clean];
  return raw && VALID_PATTERNS.has(raw) ? raw : null;
}

function normalizeNameToken(token: string): string {
  return token
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

export function splitPersonName(fullName: string): { first: string; last: string } | null {
  const parts = fullName
    .trim()
    .split(/\s+/)
    .map(normalizeNameToken)
    .filter(Boolean);
  if (parts.length === 0) return null;
  if (parts.length === 1) return { first: parts[0], last: '' };
  return { first: parts[0], last: parts[parts.length - 1] };
}

export function formatEmailByPattern(
  first: string,
  last: string,
  domain: string,
  pattern: EmailFormatPattern,
): string | null {
  const f = normalizeNameToken(first);
  const l = normalizeNameToken(last);
  const d = sanitizeDomain(domain);
  if (!f || !d) return null;

  let local = '';
  switch (pattern) {
    case 'first':
      local = f;
      break;
    case 'first.last':
      if (!l) return null;
      local = `${f}.${l}`;
      break;
    case 'flast':
      if (!l) return null;
      local = `${f[0]}${l}`;
      break;
    case 'first_last':
      if (!l) return null;
      local = `${f}_${l}`;
      break;
    case 'first.l':
      if (!l) return null;
      local = `${f}.${l[0]}`;
      break;
    case 'firstlast':
      if (!l) return null;
      local = `${f}${l}`;
      break;
    default:
      return null;
  }
  return sanitizeEmailAddress(`${local}@${d}`);
}

export function estimateContactEmails(params: {
  company: string;
  domain: string;
  contactName?: string;
  preferredPattern?: EmailFormatPattern | null;
  language?: AppLanguage;
}): ContactEmailCandidate[] {
  const isEn = params.language === 'en';
  const cleanDomain = sanitizeDomain(params.domain);
  if (!cleanDomain) return [];

  const seen = new Set<string>();
  const out: ContactEmailCandidate[] = [];
  const push = (item: ContactEmailCandidate) => {
    const valid = sanitizeEmailAddress(item.email);
    if (!valid || seen.has(valid)) return;
    seen.add(valid);
    out.push({ ...item, email: valid });
  };

  // 1. Known publicly published recruiting/program inbox
  const knownInboxes = KNOWN_PUBLIC_INBOXES[cleanDomain] ?? [];
  for (const inbox of knownInboxes) {
    push({
      email: inbox.email,
      label: isEn ? inbox.labelEn : inbox.labelEs,
      sourceType: 'known-inbox',
      confidence: 'high',
      note: isEn ? 'Published official inbox' : 'Buzón oficial publicado',
    });
  }

  // 2. Named recruiter / hiring manager permutations
  const nameParts = params.contactName ? splitPersonName(params.contactName) : null;
  const effectivePattern =
    (params.preferredPattern && VALID_PATTERNS.has(params.preferredPattern)
      ? params.preferredPattern
      : null) ?? getKnownEmailPattern(cleanDomain);

  if (nameParts && nameParts.first) {
    const orderedPatterns: EmailFormatPattern[] = nameParts.last
      ? ['first.last', 'flast', 'first', 'first_last', 'first.l', 'firstlast']
      : ['first'];
    if (effectivePattern && orderedPatterns.includes(effectivePattern)) {
      const idx = orderedPatterns.indexOf(effectivePattern);
      orderedPatterns.splice(idx, 1);
      orderedPatterns.unshift(effectivePattern);
    }

    for (let i = 0; i < orderedPatterns.length; i += 1) {
      const pattern = orderedPatterns[i];
      const email = formatEmailByPattern(nameParts.first, nameParts.last, cleanDomain, pattern);
      if (!email) continue;
      const isPrimaryPattern = effectivePattern ? pattern === effectivePattern : i === 0;
      push({
        email,
        label: isEn ? `Estimated (${pattern})` : `Estimado (${pattern})`,
        sourceType: 'estimated-pattern',
        confidence: isPrimaryPattern && effectivePattern ? 'medium' : 'low',
        pattern,
        note:
          isPrimaryPattern && effectivePattern
            ? isEn
              ? 'Matches common company email format — verify before relying on delivery'
              : 'Coincide con el formato habitual de la empresa — verifica antes de enviar'
            : isEn
              ? 'Alternate pattern guess'
              : 'Alternativa estimada',
      });
    }
  }

  // 3. Generic university / recruiting team aliases
  const aliases: Array<{ prefix: string; labelEs: string; labelEn: string }> = [
    { prefix: 'university', labelEs: 'Alias reclutamiento universitario', labelEn: 'University recruiting alias' },
    { prefix: 'recruiting', labelEs: 'Alias general de reclutamiento', labelEn: 'General recruiting alias' },
    { prefix: 'campus', labelEs: 'Alias campus / internships', labelEn: 'Campus / internships alias' },
    { prefix: 'careers', labelEs: 'Alias carreras / talento', labelEn: 'Careers / talent alias' },
  ];

  for (const alias of aliases) {
    push({
      email: `${alias.prefix}@${cleanDomain}`,
      label: isEn ? alias.labelEn : alias.labelEs,
      sourceType: 'generic-alias',
      confidence: 'low',
      note: isEn
        ? 'Common generic alias — not guaranteed active'
        : 'Alias genérico común — no garantiza entrega',
    });
  }

  return out;
}

export function extractValidEmailsFromText(text: string, limit = 8): string[] {
  if (!text) return [];
  const matches = text.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,24}/g) ?? [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const m of matches) {
    const valid = sanitizeEmailAddress(m);
    if (!valid || seen.has(valid)) continue;
    // Skip obvious placeholder / example domains
    if (/(example\.com|domain\.com|email\.com|company\.com|test\.com)$/i.test(valid)) continue;
    seen.add(valid);
    out.push(valid);
    if (out.length >= limit) break;
  }
  return out;
}

export function classifyMailProviderFromMx(mxHosts: string[]): string | null {
  if (!mxHosts.length) return null;
  const joined = mxHosts.join(' ').toLowerCase();
  if (/google\.com|googlemail\.com|aspmx\.l/.test(joined)) return 'Google Workspace';
  if (/outlook\.com|protection\.outlook|office365/.test(joined)) return 'Microsoft 365';
  if (/pphosted\.com|proofpoint/.test(joined)) return 'Proofpoint';
  if (/mimecast/.test(joined)) return 'Mimecast';
  if (/protonmail|proton\.ch/.test(joined)) return 'Proton Mail';
  if (/zoho\.com/.test(joined)) return 'Zoho Mail';
  if (/messagingengine\.com|fastmail/.test(joined)) return 'Fastmail';
  return mxHosts[0];
}

export function buildFollowUpMailtoUrl(params: {
  email: string;
  company: string;
  roleTitle: string;
  candidateName?: string;
  contactName?: string;
  language: AppLanguage;
}): string | null {
  const validEmail = sanitizeEmailAddress(params.email);
  if (!validEmail) return null;
  const isEn = params.language === 'en';
  const greetingName = params.contactName?.trim()
    ? params.contactName.trim().split(/\s+/)[0]
    : isEn
      ? `${params.company} Recruiting Team`
      : `equipo de ${params.company}`;
  const sender = params.candidateName?.trim() || (isEn ? 'Candidate' : 'Candidato/a');

  const subject = isEn
    ? `Follow-up: ${params.roleTitle} application — ${sender}`
    : `Seguimiento: postulación a ${params.roleTitle} — ${sender}`;

  const body = isEn
    ? `Hi ${greetingName},\n\nI recently submitted my application for the ${params.roleTitle} role at ${params.company} and wanted to briefly reiterate my strong interest. I'd be happy to share any additional details about my background or projects.\n\nThank you for your time and consideration!\n\nBest regards,\n${sender}`
    : `Hola ${greetingName},\n\nHace poco envié mi postulación para el puesto de ${params.roleTitle} en ${params.company} y quería reiterar brevemente mi interés. Con gusto puedo compartir más detalles sobre mi formación o proyectos.\n\n¡Muchas gracias por tu tiempo y consideración!\n\nSaludos,\n${sender}`;

  return `mailto:${encodeURIComponent(validEmail)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export function buildLinkedInRecruiterSearchUrl(company: string, roleTitle?: string): string {
  const q = [company.trim(), 'university recruiter', 'talent acquisition']
    .filter(Boolean)
    .join(' ');
  const suffix = roleTitle && /intern/i.test(roleTitle) ? ' intern' : '';
  return `https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent(q + suffix)}`;
}

export function extractEmailFromContactString(contact: string | undefined | null): string | null {
  if (!contact) return null;
  const found = extractValidEmailsFromText(contact, 1);
  return found[0] ?? null;
}
