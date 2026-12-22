import type {
  EducationLevel,
  Modality,
  Opportunity,
  OpportunityCategory,
  TriState,
} from '../types/radar.ts';
import {
  inferVisaAndInternationalFlags,
  normalizeLocationCountry,
} from './jobAggregator.ts';
import { sanitizeHttpUrl } from './security.ts';

export interface SimplifyRawListing {
  id?: string;
  source?: string;
  category?: string;
  company_name?: string;
  title?: string;
  active?: boolean;
  is_visible?: boolean;
  terms?: string[];
  date_updated?: number;
  date_posted?: number;
  url?: string;
  locations?: string[];
  sponsorship?: string;
  degrees?: string[];
  season?: string;
}

export interface AmazonRawJob {
  id_icims?: string;
  id?: string;
  title?: string;
  city?: string;
  state?: string;
  country_code?: string;
  location?: string;
  normalized_location?: string;
  job_path?: string;
  posted_date?: string;
  job_category?: string;
  basic_qualifications?: string;
  preferred_qualifications?: string;
  description_short?: string;
}

export interface MicrosoftRawPosition {
  id?: number | string;
  name?: string;
  location?: string;
  locations?: string[];
  positionUrl?: string;
  postedTs?: number;
  department?: string;
  workLocationOption?: string;
}

const KNOWN_SKILLS = [
  'TypeScript',
  'JavaScript',
  'React',
  'Python',
  'Java',
  'C++',
  'C#',
  'Go',
  'Rust',
  'SQL',
  'Node.js',
  'Docker',
  'Kubernetes',
  'Git',
  'Linux',
  'Machine Learning',
  'Deep Learning',
  'Data Science',
  'Data Analysis',
  'NLP',
  'Computer Vision',
  'AWS',
  'Azure',
  'GCP',
  'Terraform',
  'Figma',
  'Swift',
  'Kotlin',
  'MATLAB',
  'Verilog',
];

function stripTags(raw: string): string {
  return raw
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractSkills(text: string): string[] {
  const lower = text.toLowerCase();
  return KNOWN_SKILLS.filter((s) => lower.includes(s.toLowerCase())).slice(0, 8);
}

function sanitizeId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
}

export function isGenericDirectoryListing(opp: Opportunity): boolean {
  return opp.source === 'Fortune Global 500' || opp.id.startsWith('g500_');
}

const INTERNSHIP_TITLE_RE =
  /\b(intern|interns|internship|internships|co-?op|werkstudent|working student|student researcher|práctica|practica|prácticas|practicas|pasantía|pasantia|stagiaire|stage|summer analyst|winter analyst|off-cycle analyst|off cycle analyst|spring week|placement year|industrial placement)\b/i;

const NON_INTERN_TITLE_RE =
  /\b(new grad|full[- ]time associate|account associate|senior |staff |principal |director |vp |head of |manager,|engineering manager|resident)\b/i;

/**
 * Strictly matches real individual internship opportunities (excluding new-grad/full-time roles,
 * generic company directory cards, competitions, and residencies unless explicitly titled as internships).
 */
export function isInternshipOpportunity(opp: Opportunity): boolean {
  if (isGenericDirectoryListing(opp)) return false;
  if (opp.category === 'entry-level' || opp.category === 'competition' || opp.category === 'scholarship') {
    return false;
  }

  const title = opp.title || '';
  if (/\bresident\b/i.test(title) && !/\bintern\b/i.test(title)) {
    return false;
  }

  if (opp.category === 'internship' || opp.category === 'remote-internship') {
    if (INTERNSHIP_TITLE_RE.test(title)) return true;
    return !NON_INTERN_TITLE_RE.test(title);
  }

  return INTERNSHIP_TITLE_RE.test(title);
}

export function mapSimplifySponsorship(raw?: string): {
  sponsorship: TriState;
  internationalEligible: TriState;
} {
  const lower = (raw || '').toLowerCase();
  if (lower.includes('offers sponsorship')) {
    return { sponsorship: 'yes', internationalEligible: 'yes' };
  }
  if (
    lower.includes('does not offer sponsorship') ||
    lower.includes('citizenship is required') ||
    lower.includes('us citizen')
  ) {
    return { sponsorship: 'no', internationalEligible: 'no' };
  }
  return { sponsorship: 'unknown', internationalEligible: 'unknown' };
}

export function mapSimplifyArea(category?: string): string {
  const lower = (category || '').toLowerCase();
  if (lower.includes('ai') || lower.includes('ml') || lower.includes('data')) {
    return 'AI & Data Science';
  }
  if (lower.includes('hardware')) return 'Hardware Engineering';
  if (lower.includes('quant')) return 'Quantitative Finance';
  if (lower.includes('product')) return 'Product Management';
  if (lower.includes('software')) return 'Software Engineering';
  return category?.trim() || 'Software Engineering';
}

function mapDegreesToEducation(degrees?: string[]): EducationLevel {
  if (!degrees || degrees.length === 0) return 'undergraduate';
  const joined = degrees.join(' ').toLowerCase();
  if (joined.includes('bachelor')) return 'undergraduate';
  if (joined.includes('master')) return 'graduate';
  if (joined.includes('phd')) return 'phd';
  return 'any';
}

const US_STATE_CODES = new Set([
  'AL', 'AK', 'AZ', 'AR', 'CA', 'CO', 'CT', 'DE', 'FL', 'GA',
  'HI', 'ID', 'IL', 'IN', 'IA', 'KS', 'KY', 'LA', 'ME', 'MD',
  'MA', 'MI', 'MN', 'MS', 'MO', 'MT', 'NE', 'NV', 'NH', 'NJ',
  'NM', 'NY', 'NC', 'ND', 'OH', 'OK', 'OR', 'PA', 'RI', 'SC',
  'SD', 'TN', 'TX', 'UT', 'VT', 'VA', 'WA', 'WV', 'WI', 'WY',
  'DC',
]);

const CA_PROV_CODES = new Set([
  'ON', 'BC', 'QC', 'AB', 'MB', 'SK', 'NS', 'NB', 'NL', 'PE',
]);

export function parseSimplifyLocation(locations?: string[]): {
  country: string;
  city?: string;
  modality: Modality;
} {
  if (!locations || locations.length === 0) {
    return { country: 'Global', modality: 'remote' };
  }
  const first = locations[0].trim();
  const joined = locations.join(' ').toLowerCase();
  const isRemote = joined.includes('remote');
  const modality: Modality = isRemote
    ? 'remote'
    : joined.includes('hybrid')
      ? 'hybrid'
      : 'onsite';

  if (/remote in usa|united states|^usa$|^us$/i.test(first)) {
    return { country: 'United States', modality: 'remote' };
  }
  if (/remote in canada|^canada$/i.test(first)) {
    return { country: 'Canada', modality: 'remote' };
  }
  if (/^sf$|^nyc$|^la$/i.test(first)) {
    return {
      country: 'United States',
      city: first.toUpperCase(),
      modality,
    };
  }

  const parts = first.split(',').map((p) => p.trim()).filter(Boolean);
  if (parts.length >= 2) {
    const last = parts[parts.length - 1].toUpperCase();
    if (US_STATE_CODES.has(last)) {
      return { country: 'United States', city: parts[0], modality };
    }
    if (CA_PROV_CODES.has(last)) {
      return { country: 'Canada', city: parts[0], modality };
    }
    const normalized = normalizeLocationCountry(parts[parts.length - 1]);
    if (normalized.country) {
      return { country: normalized.country, city: parts[0], modality };
    }
  }

  const normalizedFull = normalizeLocationCountry(first);
  return {
    country: normalizedFull.country || (isRemote ? 'Global' : first.slice(0, 40)),
    city: parts.length > 1 ? parts[0] : normalizedFull.city,
    modality,
  };
}

export function normalizeCompanyLookupKey(name: string): string {
  return name
    .toLowerCase()
    .replace(/\b(inc|corp|corporation|llc|ltd|plc|group|holdings|technologies|co|company)\b\.?/g, '')
    .replace(/[^a-z0-9]/g, '')
    .trim();
}

export function resolveGlobal500Rank(
  companyName: string,
  rankLookup: Map<string, number>,
): number | undefined {
  const key = normalizeCompanyLookupKey(companyName);
  if (!key) return undefined;
  if (rankLookup.has(key)) return rankLookup.get(key);
  // Targeted common aliases for Fortune Global 500 companies (tech + non-tech)
  const aliases: Record<string, string> = {
    google: 'alphabet',
    deepmind: 'alphabet',
    waymo: 'alphabet',
    meta: 'metaplatforms',
    jpmorganchase: 'jpmorganchase',
    jpmorgan: 'jpmorganchase',
    jpmc: 'jpmorganchase',
    goldmansachs: 'goldmansachs',
    citi: 'citigroup',
    aws: 'amazon',
    amazonwebservices: 'amazon',
    gm: 'generalmotors',
    ford: 'fordmotor',
    toyota: 'toyotamotor',
    bmw: 'bmwgroup',
    mercedes: 'mercedesbenzgroup',
    mercedesbenz: 'mercedesbenzgroup',
    ge: 'generalelectric',
    disney: 'waltdisney',
    bosch: 'bosch',
    exxon: 'exxonmobil',
    tesla: 'tesla',
  };
  const alias = aliases[key];
  if (alias && rankLookup.has(alias)) return rankLookup.get(alias);
  return undefined;
}

export function transformSimplifyListing(
  item: SimplifyRawListing,
  options: {
    sourceName: string;
    isNewGrad: boolean;
    todayStr: string;
    rankLookup: Map<string, number>;
  },
): Opportunity | null {
  if (item.active !== true || item.is_visible === false) return null;
  const company = (item.company_name || '').trim();
  const title = (item.title || '').trim();
  const safeUrl = sanitizeHttpUrl(item.url || '');
  if (!company || !title || !safeUrl) return null;

  const { country, city, modality } = parseSimplifyLocation(item.locations);
  const spons = mapSimplifySponsorship(item.sponsorship);
  const area = mapSimplifyArea(item.category);
  const termsLabel = Array.isArray(item.terms) && item.terms.length > 0
    ? item.terms.join(' / ')
    : item.season?.trim()
      ? `${item.season.trim()} 2027`
      : options.isNewGrad
        ? 'New Grad / Full-time'
        : 'Internship';

  const publishedAt =
    typeof item.date_posted === 'number' && item.date_posted > 0
      ? new Date(item.date_posted * 1000).toISOString().slice(0, 10)
      : null;

  const category: OpportunityCategory = options.isNewGrad
    ? 'entry-level'
    : modality === 'remote'
      ? 'remote-internship'
      : 'internship';

  const locSummary =
    Array.isArray(item.locations) && item.locations.length > 0
      ? item.locations.slice(0, 3).join(' · ')
      : country;

  const skills = extractSkills(`${title} ${area}`);
  const globalRank = resolveGlobal500Rank(company, options.rankLookup);

  return {
    id: `${options.isNewGrad ? 'sng' : 'simp'}_${sanitizeId(item.id || `${company}_${title}`)}`,
    title,
    company,
    category,
    country,
    city,
    modality,
    compensationType: 'paid',
    compensationText: options.isNewGrad
      ? 'New Grad — Ver compensación en portal oficial'
      : `${termsLabel} — Ver compensación en portal oficial`,
    educationLevel: mapDegreesToEducation(item.degrees),
    area,
    minExperienceYears: 0,
    internationalEligible: spons.internationalEligible,
    sponsorship: spons.sponsorship,
    languages: ['English'],
    duration: termsLabel,
    minAge: 18,
    requiredSkills: skills,
    preferredSkills: [],
    specificRequirements: item.degrees?.length
      ? [`Grado requerido: ${item.degrees.join(', ')}`]
      : [],
    description: `${title} en ${company} (${locSummary}). Temporada: ${termsLabel}. Enlace directo a la solicitud oficial de la empresa.`,
    source: options.sourceName,
    sourceUrl: safeUrl,
    publishedAt,
    verifiedAt: options.todayStr,
    deadline: null,
    availabilityStatus: 'active',
    globalRank,
  };
}

const AMAZON_COUNTRY_MAP: Record<string, string> = {
  USA: 'United States',
  CAN: 'Canada',
  GBR: 'United Kingdom',
  DEU: 'Germany',
  FRA: 'France',
  ESP: 'Spain',
  MEX: 'Mexico',
  BRA: 'Brazil',
  IND: 'India',
  JPN: 'Japan',
  LUX: 'Luxembourg',
  IRL: 'Ireland',
  POL: 'Poland',
  ITA: 'Italy',
  NLD: 'Netherlands',
  AUS: 'Australia',
  SGP: 'Singapore',
};

export function transformAmazonJob(
  job: AmazonRawJob,
  todayStr: string,
): Opportunity | null {
  const title = (job.title || '').trim();
  const jobPath = (job.job_path || '').trim();
  if (!title || !jobPath.startsWith('/')) return null;
  const safeUrl = sanitizeHttpUrl(`https://www.amazon.jobs${jobPath}`);
  if (!safeUrl) return null;

  const countryCode = (job.country_code || '').toUpperCase();
  const country =
    AMAZON_COUNTRY_MAP[countryCode] ||
    normalizeLocationCountry(job.location || '').country ||
    'Global';
  const city = job.city?.trim() || undefined;
  const isRemote = /remote|virtual/i.test(`${title} ${job.location || ''}`);
  const modality: Modality = isRemote ? 'remote' : 'onsite';

  const qualText = stripTags(
    `${job.basic_qualifications || ''} ${job.preferred_qualifications || ''} ${job.description_short || ''}`,
  );
  const visaFlags = inferVisaAndInternationalFlags(qualText, country, isRemote);
  const skills = extractSkills(`${title} ${job.job_category || ''} ${qualText}`);

  let publishedAt: string | null = null;
  if (job.posted_date) {
    const parsed = Date.parse(job.posted_date);
    if (!Number.isNaN(parsed)) {
      publishedAt = new Date(parsed).toISOString().slice(0, 10);
    }
  }

  return {
    id: `amz_${sanitizeId(job.id_icims || job.id || jobPath)}`,
    title,
    company: 'Amazon',
    category: /intern|co-?op|student/i.test(title)
      ? isRemote
        ? 'remote-internship'
        : 'internship'
      : 'entry-level',
    country,
    city,
    modality,
    compensationType: 'paid',
    compensationText: 'Amazon — Ver compensación en portal oficial',
    educationLevel: /master|phd/i.test(`${title} ${qualText}`) ? 'graduate' : 'undergraduate',
    area: (job.job_category || 'Software Engineering').trim(),
    minExperienceYears: 0,
    internationalEligible: visaFlags.internationalEligible,
    sponsorship: visaFlags.sponsorship,
    languages: ['English'],
    duration: 'Internship / Student Program',
    minAge: 18,
    requiredSkills: skills,
    preferredSkills: [],
    specificRequirements: qualText
      ? [qualText.slice(0, 220)]
      : ['Consulta requisitos completos en Amazon Jobs'],
    description: `${title} en Amazon (${job.normalized_location || job.location || country}). Postulación individual directa en Amazon Jobs.`,
    source: 'Amazon Jobs (Official API)',
    sourceUrl: safeUrl,
    publishedAt,
    verifiedAt: todayStr,
    deadline: null,
    availabilityStatus: 'active',
    globalRank: 1,
  };
}

export function transformMicrosoftPosition(
  pos: MicrosoftRawPosition,
  todayStr: string,
): Opportunity | null {
  const title = (pos.name || '').trim();
  const relPath = (pos.positionUrl || '').trim();
  if (!title || !relPath.startsWith('/')) return null;
  const safeUrl = sanitizeHttpUrl(`https://apply.careers.microsoft.com${relPath}`);
  if (!safeUrl) return null;

  const locStr =
    (Array.isArray(pos.locations) && pos.locations[0]) || pos.location || 'Global';
  const locParts = locStr.split(',').map((p) => p.trim()).filter(Boolean);
  const country = normalizeLocationCountry(locParts[0] || locStr).country || locParts[0] || 'Global';
  const city = locParts.length >= 3 ? locParts[2] : locParts.length === 2 ? locParts[1] : undefined;
  const isRemote = /remote/i.test(`${title} ${locStr} ${pos.workLocationOption || ''}`);
  const modality: Modality = isRemote
    ? 'remote'
    : /hybrid/i.test(pos.workLocationOption || '')
      ? 'hybrid'
      : 'onsite';

  const publishedAt =
    typeof pos.postedTs === 'number' && pos.postedTs > 0
      ? new Date(pos.postedTs * 1000).toISOString().slice(0, 10)
      : null;

  return {
    id: `msft_${sanitizeId(String(pos.id ?? relPath))}`,
    title,
    company: 'Microsoft',
    category: /intern|co-?op/i.test(title)
      ? isRemote
        ? 'remote-internship'
        : 'internship'
      : 'entry-level',
    country,
    city,
    modality,
    compensationType: 'paid',
    compensationText: 'Microsoft — Ver compensación en portal oficial',
    educationLevel: /phd/i.test(title) ? 'phd' : 'undergraduate',
    area: (pos.department || 'Software Engineering').trim(),
    minExperienceYears: 0,
    internationalEligible: 'unknown',
    sponsorship: 'unknown',
    languages: ['English'],
    duration: 'Internship',
    minAge: 18,
    requiredSkills: extractSkills(`${title} ${pos.department || ''}`),
    preferredSkills: [],
    specificRequirements: [],
    description: `${title} en Microsoft (${locStr}). Postulación individual directa en Microsoft Careers.`,
    source: 'Microsoft Careers (Official API)',
    sourceUrl: safeUrl,
    publishedAt,
    verifiedAt: todayStr,
    deadline: null,
    availabilityStatus: 'active',
    globalRank: 18,
  };
}

/**
 * Safely extracts individual Google Careers internship listings from the SSR AF_initDataCallback ds:1 payload.
 * Never fabricates fields; returns [] if Google alters its page markup.
 */
export function parseGoogleCareersHtml(html: string, todayStr: string): Opportunity[] {
  const match = html.match(
    /AF_initDataCallback\(\{key:\s*'ds:1',\s*hash:\s*'[^']*',\s*data:([\s\S]*?),\s*sideChannel:/,
  );
  if (!match) return [];

  let parsed: unknown;
  try {
    parsed = JSON.parse(match[1]);
  } catch {
    return [];
  }

  const root = Array.isArray(parsed) ? parsed[0] : null;
  if (!Array.isArray(root)) return [];

  const slugById = new Map<string, string>();
  for (const m of html.matchAll(/jobs\/results\/(\d{10,}-[a-z0-9-]+)/gi)) {
    const slug = m[1];
    const id = slug.split('-')[0];
    if (id && !slugById.has(id)) {
      slugById.set(id, slug);
    }
  }

  const results: Opportunity[] = [];
  for (const entry of root) {
    if (!Array.isArray(entry)) continue;
    const id = typeof entry[0] === 'string' ? entry[0].trim() : '';
    const title = typeof entry[1] === 'string' ? entry[1].trim() : '';
    if (!id || !title) continue;

    const company =
      typeof entry[7] === 'string' && entry[7].trim() ? entry[7].trim() : 'Google';
    const rawLocs = Array.isArray(entry[9])
      ? entry[9]
          .map((loc) => (Array.isArray(loc) && typeof loc[0] === 'string' ? loc[0].trim() : ''))
          .filter(Boolean)
      : [];
    const primaryLoc = rawLocs[0] || 'Global';
    const locParts = primaryLoc.split(',').map((p) => p.trim()).filter(Boolean);
    const countryRaw = locParts[locParts.length - 1] || primaryLoc;
    const country = normalizeLocationCountry(countryRaw).country || countryRaw;
    const city = locParts.length >= 2 ? locParts[0] : undefined;
    const isRemote = /remote/i.test(`${title} ${primaryLoc}`);

    const slug = slugById.get(id);
    const rawUrl = slug
      ? `https://www.google.com/about/careers/applications/jobs/results/${slug}`
      : `https://www.google.com/about/careers/applications/jobs/results/${id}`;
    const safeUrl = sanitizeHttpUrl(rawUrl);
    if (!safeUrl) continue;

    const isPhd = /\bphd\b/i.test(title);
    const isMba = /\bmba\b/i.test(title);
    const isIntern = /\b(intern|internship|apprentice|student|co-?op)\b/i.test(title);

    results.push({
      id: `goog_${sanitizeId(id)}`,
      title,
      company,
      category: isIntern
        ? isRemote
          ? 'remote-internship'
          : 'internship'
        : 'entry-level',
      country,
      city,
      modality: isRemote ? 'remote' : 'onsite',
      compensationType: 'paid',
      compensationText: `${company} — Ver compensación en portal oficial`,
      educationLevel: isPhd ? 'phd' : isMba ? 'graduate' : 'undergraduate',
      area: /mba|business|finance|sales|marketing/i.test(title)
        ? 'Business & Operations'
        : /research/i.test(title)
          ? 'AI & Research'
          : 'Software Engineering',
      minExperienceYears: 0,
      internationalEligible: 'unknown',
      sponsorship: 'unknown',
      languages: ['English'],
      duration: 'Internship',
      minAge: 18,
      requiredSkills: extractSkills(title),
      preferredSkills: [],
      specificRequirements:
        rawLocs.length > 1 ? [`Ubicaciones: ${rawLocs.slice(0, 5).join(' · ')}`] : [],
      description: `${title} en ${company} (${rawLocs.slice(0, 3).join(' · ') || country}). Postulación individual directa en Google Careers.`,
      source: 'Google Careers (Official Live)',
      sourceUrl: safeUrl,
      publishedAt: todayStr,
      verifiedAt: todayStr,
      deadline: null,
      availabilityStatus: 'active',
      globalRank: 8,
    });
  }

  return results;
}
