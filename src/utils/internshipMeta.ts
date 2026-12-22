import type { CareerDna, Opportunity, OpportunityAlert } from '../types/radar.ts';
import type { AppLanguage } from './i18n.ts';

export type InternshipSector =
  | 'tech-ai'
  | 'finance-quant'
  | 'auto-hardware'
  | 'consulting-business'
  | 'biotech-pharma'
  | 'aerospace-defense'
  | 'media-consumer'
  | 'other';

export type InternshipTerm =
  | 'summer-2027'
  | 'summer-2026'
  | 'fall'
  | 'winter-spring'
  | 'off-cycle'
  | 'unspecified';

export const SECTOR_LABELS: Record<AppLanguage, Record<InternshipSector, string>> = {
  es: {
    'tech-ai': 'Tech e IA',
    'finance-quant': 'Finanzas y Quant',
    'auto-hardware': 'Auto y Hardware',
    'consulting-business': 'Consultoría y Auditoría',
    'biotech-pharma': 'Biotech y Farma',
    'aerospace-defense': 'Aeroespacial y Defensa',
    'media-consumer': 'Media y Consumo',
    other: 'Otros sectores',
  },
  en: {
    'tech-ai': 'Tech & AI',
    'finance-quant': 'Finance & Quant',
    'auto-hardware': 'Auto & Hardware',
    'consulting-business': 'Consulting & Audit',
    'biotech-pharma': 'Biotech & Pharma',
    'aerospace-defense': 'Aerospace & Defense',
    'media-consumer': 'Media & Consumer',
    other: 'Other sectors',
  },
};

export const TERM_LABELS: Record<AppLanguage, Record<InternshipTerm, string>> = {
  es: {
    'summer-2027': 'Summer 2027',
    'summer-2026': 'Summer 2026',
    fall: 'Fall / Otoño',
    'winter-spring': 'Winter / Spring',
    'off-cycle': 'Off-cycle / Co-op',
    unspecified: 'Fecha flexible',
  },
  en: {
    'summer-2027': 'Summer 2027',
    'summer-2026': 'Summer 2026',
    fall: 'Fall',
    'winter-spring': 'Winter / Spring',
    'off-cycle': 'Off-cycle / Co-op',
    unspecified: 'Flexible term',
  },
};

export const ALL_SECTORS: InternshipSector[] = [
  'tech-ai',
  'finance-quant',
  'auto-hardware',
  'consulting-business',
  'aerospace-defense',
  'biotech-pharma',
  'media-consumer',
  'other',
];

export const ALL_TERMS: InternshipTerm[] = [
  'summer-2027',
  'summer-2026',
  'fall',
  'winter-spring',
  'off-cycle',
];

const AEROSPACE_RE =
  /\b(spacex|rocket lab|relativity|archer aviation|lockheed|boeing|northrop|raytheon|rtx|blue origin|anduril|honeywell aerospace|airbus|general dynamics|bae systems|l3harris|aerospace|avionics|propulsion|defense)\b/i;

const FINANCE_RE =
  /\b(goldman sachs|jpmorgan|jp morgan|morgan stanley|citigroup|citadel|jane street|two sigma|point72|imc|drw|aqr|akuna|hudson river|optiver|sig\b|susquehanna|de shaw|virtu|blackrock|blackstone|bank of america|wells fargo|barclays|ubs|deutsche bank|hsbc|royal bank of canada|rbc|visa|mastercard|stripe|brex|robinhood|coinbase|affirm|chime|capital one|fidelity|bloomberg|american express|bnp paribas|quant|trading|investment banking|asset management|private equity|capital markets|hedge fund|equity research|risk analyst)\b/i;

const BIOTECH_RE =
  /\b(pfizer|johnson & johnson|j&j|moderna|merck|novartis|roche|abbvie|astrazeneca|sanofi|gsk|lilly|eli lilly|gilead|amgen|benchling|illumina|biotech|pharma|clinical|biomedical|therapeutics|life sciences|genomics)\b/i;

const AUTO_HW_RE =
  /\b(tesla|lucid|rivian|general motors|ford motor|ford\b|toyota|bmw|mercedes|volkswagen|audi|porsche|bosch|siemens|continental|aptiv|nvidia|amd\b|intel|qualcomm|broadcom|micron|western digital|applied materials|kla\b|texas instruments|analog devices|asml|honeywell|general electric|ge vernova|ge aerospace|caterpillar|john deere|automotive|powertrain|embedded|hardware|silicon|semiconductor|fpga|verilog|pcb|robotics|mechanical engineer|electrical engineer|manufacturing)\b/i;

const CONSULTING_RE =
  /\b(mckinsey|boston consulting|bcg\b|bain & company|deloitte|pwc|pricewaterhousecoopers|kpmg|ernst & young|\bey\b|accenture|capgemini|pa consulting|oliver wyman|roland berger|alixpartners|fischer|consulting|advisory|audit\b|tax intern|assurance)\b/i;

const MEDIA_CONSUMER_RE =
  /\b(disney|netflix|roku|peloton|spotify|warner|sony|universal|tiktok|bytedance|snap|pinterest|costco|walmart|target|nike|adidas|procter & gamble|p&g|unilever|coca-cola|pepsico|tapestry|l'oreal|lvmh|airbnb|uber|lyft|doordash|instacart|coupang|amazon retail|starbucks|expedia|booking)\b/i;

const TECH_RE =
  /\b(google|alphabet|openai|anthropic|meta\b|microsoft|amazon|aws|apple|databricks|cloudflare|figma|duolingo|scale ai|mongodb|waymo|roblox|asana|reddit|gitlab|discord|dropbox|twitch|elastic|vercel|okta|toast|samsara|twilio|mozilla|epic games|riot games|coursera|airtable|cockroach|netlify|planetscale|canonical|sentry|datadog|zscaler|squarespace|intercom|fastly|pagerduty|grammarly|checkr|amplitude|digitalocean|launchdarkly|new relic|braze|notion|linear|supabase|openai|software|data science|machine learning|\bai\b|cloud|devops|cybersecurity|full[- ]?stack|frontend|backend|sre|product manager|ux\b)\b/i;

export function inferInternshipSector(opp: Pick<Opportunity, 'company' | 'title' | 'area' | 'description'>): InternshipSector {
  const company = (opp.company || '').toLowerCase();
  const text = `${opp.company || ''} ${opp.title || ''} ${opp.area || ''}`.toLowerCase();

  if (AEROSPACE_RE.test(company) || /\b(aerospace|avionics|spacecraft|propulsion|rocket)\b/i.test(text)) {
    return 'aerospace-defense';
  }
  if (BIOTECH_RE.test(company) || /\b(biotech|clinical trial|pharmaceutical|genomics)\b/i.test(text)) {
    return 'biotech-pharma';
  }
  if (CONSULTING_RE.test(company) || /\b(audit intern|tax intern|management consulting)\b/i.test(text)) {
    return 'consulting-business';
  }
  if (FINANCE_RE.test(company) || /\b(quant|trading|investment banking|asset management|capital markets)\b/i.test(text)) {
    return 'finance-quant';
  }
  if (AUTO_HW_RE.test(company) || /\b(hardware engineer|silicon|semiconductor|fpga|verilog|powertrain|mechanical engineer|electrical engineer)\b/i.test(text)) {
    return 'auto-hardware';
  }
  if (MEDIA_CONSUMER_RE.test(company)) {
    return 'media-consumer';
  }
  if (TECH_RE.test(company) || TECH_RE.test(text)) {
    return 'tech-ai';
  }
  return 'other';
}

export function inferInternshipTerm(opp: Pick<Opportunity, 'title' | 'duration' | 'description'>): InternshipTerm {
  const text = `${opp.duration || ''} ${opp.title || ''} ${opp.description || ''}`.toLowerCase();
  if (/summer\s*2027|\b2027\b/.test(text) && /summer|verano/.test(text)) return 'summer-2027';
  if (/summer\s*2026|\b2026\b/.test(text) && /summer|verano/.test(text)) return 'summer-2026';
  if (/\bfall\b|autumn|otoño/.test(text)) return 'fall';
  if (/\bwinter\b|\bspring\b|invierno|primavera/.test(text)) return 'winter-spring';
  if (/off[- ]?cycle|co-?op|year[- ]?round|12 months|6 months|werkstudent|placement year|industrial placement/.test(text)) {
    return 'off-cycle';
  }
  if (/\bsummer\b|verano/.test(text)) return 'summer-2027';
  return 'unspecified';
}

export const WATCH_ALERT_PREFIX = 'alert_watch_';

export function buildWatchAlertId(company: string): string {
  const slug = company
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 60);
  return `${WATCH_ALERT_PREFIX}${slug || 'company'}`;
}

export function getWatchedCompanies(alerts: OpportunityAlert[]): string[] {
  const set = new Set<string>();
  for (const a of alerts) {
    if (!a.active) continue;
    if (a.id.startsWith(WATCH_ALERT_PREFIX) || a.companies.length > 0) {
      for (const c of a.companies) {
        const cleaned = c.trim();
        if (cleaned) set.add(cleaned);
      }
    }
  }
  return Array.from(set).sort((a, b) => a.localeCompare(b));
}

export function isCompanyWatched(alerts: OpportunityAlert[], company: string): boolean {
  const target = company.trim().toLowerCase();
  if (!target) return false;
  return alerts.some(
    (a) =>
      a.active &&
      a.id.startsWith(WATCH_ALERT_PREFIX) &&
      a.companies.some((c) => c.trim().toLowerCase() === target),
  );
}

/**
 * Generates an RFC 5545 compliant .ics calendar reminder for Google, Apple, and Outlook calendars.
 */
export function buildCalendarIcs(params: {
  title: string;
  company: string;
  dateIso: string;
  description: string;
  url?: string;
}): string {
  const cleanDate = params.dateIso.replace(/-/g, '').slice(0, 8);
  const validDate = /^\d{8}$/.test(cleanDate)
    ? cleanDate
    : new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const dObj = new Date(
    Date.UTC(
      Number(validDate.slice(0, 4)),
      Number(validDate.slice(4, 6)) - 1,
      Number(validDate.slice(6, 8)) + 1,
    ),
  );
  const nextDate = dObj.toISOString().slice(0, 10).replace(/-/g, '');
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
  const esc = (s: string) =>
    s
      .replace(/\\/g, '\\\\')
      .replace(/\r?\n/g, '\\n')
      .replace(/,/g, '\\,')
      .replace(/;/g, '\\;');

  const uid = `ir-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@internship-radar`;
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Internship Radar//Career Reminders//EN',
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTAMP:${stamp}`,
    `DTSTART;VALUE=DATE:${validDate}`,
    `DTEND;VALUE=DATE:${nextDate}`,
    `SUMMARY:${esc(`${params.company} — ${params.title}`)}`,
    `DESCRIPTION:${esc(params.description)}`,
  ];
  if (params.url && /^https?:\/\//i.test(params.url)) {
    lines.push(`URL:${params.url.trim()}`);
  }
  lines.push('END:VEVENT', 'END:VCALENDAR');
  return lines.join('\r\n');
}

/**
 * Generates a concise recruiter/hiring-manager outreach note (LinkedIn / email DM)
 * grounded strictly in the user's real Career DNA and the selected internship.
 */
export function buildRecruiterNote(
  dna: CareerDna,
  opportunity: Opportunity,
  language: AppLanguage,
): string {
  const isEn = language === 'en';
  const overlap = opportunity.requiredSkills.filter((req) =>
    dna.skills.some((s) => s.toLowerCase() === req.toLowerCase()),
  );
  const skills = (overlap.length > 0 ? overlap : dna.skills).slice(0, 3).join(', ');
  const edu = dna.education[0];
  const eduPhrase = edu
    ? [edu.degree, edu.institution].filter(Boolean).join(isEn ? ' at ' : ' en ')
    : dna.headline || (isEn ? 'a student' : 'estudiante');
  const firstName = dna.fullName.trim() || (isEn ? 'Candidate' : 'Candidato');

  if (isEn) {
    return [
      `Hi [Recruiter Name],`,
      '',
      `I just applied for the ${opportunity.title} internship at ${opportunity.company} and wanted to briefly introduce myself. I'm studying ${eduPhrase}${skills ? ` with hands-on experience in ${skills}` : ''}.`,
      '',
      `I'd love to connect or hear any tips as your team reviews candidates. Thanks for your time!`,
      '',
      `Best,`,
      firstName,
      dna.contact?.linkedin || dna.contact?.email || '',
    ]
      .filter((line, idx, arr) => !(line === '' && arr[idx - 1] === ''))
      .join('\n')
      .trim();
  }

  return [
    `Hola [Nombre del reclutador/a],`,
    '',
    `Acabo de postularme al internship de ${opportunity.title} en ${opportunity.company} y quería presentarme brevemente. Estudio ${eduPhrase}${skills ? ` y tengo experiencia práctica en ${skills}` : ''}.`,
    '',
    `Me encantaría conectar o recibir cualquier recomendación mientras revisan perfiles. ¡Muchas gracias por tu tiempo!`,
    '',
    `Saludos,`,
    firstName,
    dna.contact?.linkedin || dna.contact?.email || '',
  ]
    .filter((line, idx, arr) => !(line === '' && arr[idx - 1] === ''))
    .join('\n')
    .trim();
}
