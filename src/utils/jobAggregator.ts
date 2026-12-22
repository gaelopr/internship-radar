import type { EducationLevel, Opportunity, OpportunityCategory, TriState } from '../types/radar.ts';

export interface NormalizedLocation {
  country: string;
  city?: string;
  isRemote: boolean;
}

const ISO_COUNTRY_NAMES: Record<string, string> = {
  US: 'United States',
  USA: 'United States',
  CA: 'Canada',
  CAN: 'Canada',
  GB: 'United Kingdom',
  UK: 'United Kingdom',
  GBR: 'United Kingdom',
  DE: 'Germany',
  DEU: 'Germany',
  FR: 'France',
  FRA: 'France',
  ES: 'Spain',
  ESP: 'Spain',
  NL: 'Netherlands',
  NLD: 'Netherlands',
  CH: 'Switzerland',
  CHE: 'Switzerland',
  IE: 'Ireland',
  IRL: 'Ireland',
  IT: 'Italy',
  ITA: 'Italy',
  PT: 'Portugal',
  PRT: 'Portugal',
  PL: 'Poland',
  POL: 'Poland',
  SE: 'Sweden',
  SWE: 'Sweden',
  NO: 'Norway',
  NOR: 'Norway',
  DK: 'Denmark',
  DNK: 'Denmark',
  FI: 'Finland',
  FIN: 'Finland',
  AT: 'Austria',
  AUT: 'Austria',
  BE: 'Belgium',
  BEL: 'Belgium',
  LU: 'Luxembourg',
  LUX: 'Luxembourg',
  CZ: 'Czech Republic',
  RO: 'Romania',
  RS: 'Serbia',
  TR: 'Turkey',
  MX: 'Mexico',
  MEX: 'Mexico',
  BR: 'Brazil',
  BRA: 'Brazil',
  AR: 'Argentina',
  CL: 'Chile',
  CO: 'Colombia',
  SG: 'Singapore',
  SGP: 'Singapore',
  JP: 'Japan',
  JPN: 'Japan',
  KR: 'South Korea',
  CN: 'China',
  TW: 'Taiwan',
  HK: 'Hong Kong',
  IN: 'India',
  IND: 'India',
  AU: 'Australia',
  AUS: 'Australia',
  IL: 'Israel',
  AE: 'United Arab Emirates',
  SA: 'Saudi Arabia',
  QA: 'Qatar',
  EG: 'Egypt',
  ZA: 'South Africa',
  KE: 'Kenya',
  MY: 'Malaysia',
  ID: 'Indonesia',
  TH: 'Thailand',
  VN: 'Vietnam',
  PH: 'Philippines',
  IS: 'Iceland',
  EU: 'European Union',
};

const NOISE_LOCATION_RE =
  /^(in-?office|hybrid|onsite|on-?site|homeoffice|home office|multiple locations(?: available)?|various(?: locations)?|remote|worldwide|anywhere|distributed|global|n\/a|tbd|-)$/i;

const CITY_COUNTRY_RULES: Array<{ pattern: RegExp; country: string }> = [
  // Canada BEFORE US ", CA" state rule so "Toronto, ON, CA" maps to Canada
  {
    pattern:
      /\b(toronto|vancouver|montr[eé]al|ottawa|waterloo|calgary|edmonton|winnipeg|quebec|canada|ontario|british columbia|alberta)\b|,\s*(on|bc|qc|ab|mb|sk|ns|nb|nl|pe)(\s*,\s*ca(nada)?)?\s*$/i,
    country: 'Canada',
  },
  // United Kingdom
  {
    pattern:
      /\b(london|manchester|edinburgh|cambridge|oxford|bristol|belfast|glasgow|birmingham|leeds|daresbury|united kingdom|england|scotland|wales|uk)\b/i,
    country: 'United Kingdom',
  },
  // Ireland
  { pattern: /\b(dublin|cork|galway|ireland)\b/i, country: 'Ireland' },
  // Germany
  {
    pattern:
      /\b(berlin|munich|m[uü]nchen|frankfurt|hamburg|stuttgart|cologne|k[oö]ln|d[uü]sseldorf|bochum|regensburg|parsdorf|mainz|braunschweig|kiel|karlsruhe|heilbronn|wolfsburg|hannover|leipzig|dresden|germany|deutschland)\b/i,
    country: 'Germany',
  },
  // France
  { pattern: /\b(paris|lyon|toulouse|marseille|nantes|france)\b/i, country: 'France' },
  // Spain
  { pattern: /\b(barcelona|madrid|valencia|bilbao|seville|sevilla|malaga|m[aá]laga|spain|espa[nñ]a)\b/i, country: 'Spain' },
  // Portugal
  { pattern: /\b(lisbon|lisboa|porto|ovar|aveiro|braga|coimbra|portugal)\b/i, country: 'Portugal' },
  // Netherlands
  { pattern: /\b(amsterdam|rotterdam|utrecht|eindhoven|hilversum|delft|netherlands|holland)\b/i, country: 'Netherlands' },
  // Switzerland
  {
    pattern: /\b(zurich|z[uü]rich|geneva|gen[eè]ve|lausanne|basel|bern|rotkreuz|r[uü]mlang|zug|switzerland|schweiz)\b/i,
    country: 'Switzerland',
  },
  // Italy
  { pattern: /\b(milan|milano|rome|roma|torino|turin|bologna|florence|italy|italia)\b/i, country: 'Italy' },
  // Belgium & Luxembourg
  { pattern: /\b(brussels|bruxelles|antwerp|ghent|belgium)\b/i, country: 'Belgium' },
  { pattern: /\b(luxembourg)\b/i, country: 'Luxembourg' },
  // Nordics
  { pattern: /\b(stockholm|gothenburg|malm[oö]|tran[aå]s|sweden)\b/i, country: 'Sweden' },
  { pattern: /\b(copenhagen|aarhus|denmark)\b/i, country: 'Denmark' },
  { pattern: /\b(oslo|bergen|trondheim|norway)\b/i, country: 'Norway' },
  { pattern: /\b(helsinki|espoo|finland)\b/i, country: 'Finland' },
  { pattern: /\b(reykjav[ií]k|iceland)\b/i, country: 'Iceland' },
  { pattern: /\b(vienna|wien|graz|austria)\b/i, country: 'Austria' },
  // Central & Eastern Europe
  { pattern: /\b(warsaw|krakow|krak[oó]w|wroclaw|gdansk|poland)\b/i, country: 'Poland' },
  { pattern: /\b(prague|praha|brno|czech republic|czechia)\b/i, country: 'Czech Republic' },
  { pattern: /\b(bucharest|cluj|timisoara|romania)\b/i, country: 'Romania' },
  { pattern: /\b(belgrade|beograd|[sš]imanovci|serbia)\b/i, country: 'Serbia' },
  // Turkey & Israel
  { pattern: /\b(istanbul|ankara|izmir|turkey|t[uü]rkiye)\b/i, country: 'Turkey' },
  { pattern: /\b(tel aviv|jerusalem|haifa|israel)\b/i, country: 'Israel' },
  // Middle East & Africa
  { pattern: /\b(dubai|abu dhabi|united arab emirates|uae)\b/i, country: 'United Arab Emirates' },
  { pattern: /\b(doha|qatar)\b/i, country: 'Qatar' },
  { pattern: /\b(riyadh|jeddah|saudi arabia)\b/i, country: 'Saudi Arabia' },
  { pattern: /\b(cairo|alexandria|egypt)\b/i, country: 'Egypt' },
  { pattern: /\b(johannesburg|cape town|pretoria|south africa)\b/i, country: 'South Africa' },
  { pattern: /\b(nairobi|kenya)\b/i, country: 'Kenya' },
  // Latin America
  { pattern: /\b(mexico city|ciudad de m[eé]xico|cdmx|guadalajara|monterrey|puebla|quer[eé]taro|tijuana|mexico|m[eé]xico)\b/i, country: 'Mexico' },
  { pattern: /\b(sao paulo|s[aã]o paulo|rio de janeiro|belo horizonte|curitiba|campinas|brazil|brasil)\b/i, country: 'Brazil' },
  { pattern: /\b(buenos aires|cordoba|argentina)\b/i, country: 'Argentina' },
  { pattern: /\b(santiago|chile)\b/i, country: 'Chile' },
  { pattern: /\b(bogota|bogot[aá]|medellin|medell[ií]n|colombia)\b/i, country: 'Colombia' },
  // Asia-Pacific
  { pattern: /\b(singapore)\b/i, country: 'Singapore' },
  { pattern: /\b(tokyo|osaka|kyoto|yokohama|japan)\b/i, country: 'Japan' },
  { pattern: /\b(seoul|busan|pangyo|south korea|korea)\b/i, country: 'South Korea' },
  { pattern: /\b(hong kong)\b/i, country: 'Hong Kong' },
  { pattern: /\b(taipei|hsinchu|taiwan)\b/i, country: 'Taiwan' },
  { pattern: /\b(beijing|shanghai|shenzhen|hangzhou|guangzhou|china)\b/i, country: 'China' },
  { pattern: /\b(bangalore|bengaluru|hyderabad|mumbai|pune|delhi|new delhi|gurgaon|gurugram|noida|chennai|india)\b/i, country: 'India' },
  { pattern: /\b(sydney|melbourne|brisbane|perth|australia)\b/i, country: 'Australia' },
  { pattern: /\b(kuala lumpur|petaling jaya|pasir gudang|penang|malaysia)\b/i, country: 'Malaysia' },
  { pattern: /\b(jakarta|south jakarta|bandung|indonesia)\b/i, country: 'Indonesia' },
  { pattern: /\b(bangkok|bangpa-?in|phra nakhon si ayutthaya|thailand)\b/i, country: 'Thailand' },
  { pattern: /\b(ho chi minh|th[aà]nh ph[oố] h[oồ] ch[ií] minh|hanoi|an phuoc|vietnam)\b/i, country: 'Vietnam' },
  { pattern: /\b(manila|pasig|makati|bi[nñ]an|taguig|philippines)\b/i, country: 'Philippines' },
  // United States (explicit states, cities, and trailing 2-letter state codes)
  {
    pattern:
      /\b(united states|usa|u\.s\.a?\.|d\.c\.|san francisco|south sf|south san francisco|new york|nyc|brooklyn|seattle|austin|boston|chicago|los angeles|mountain view|palo alto|menlo park|hawthorne|redmond|bellevue|sunnyvale|santa clara|san jose|san diego|atlanta|denver|miami|dallas|houston|detroit|southfield|silver spring|middle river|albuquerque|honolulu|charlotte|raleigh|phoenix|portland|philadelphia|pittsburgh|minneapolis|nashville|washington,?\s*dc|remote\s*-\s*us|us only|any spacex site|california|washington|north carolina|south carolina|texas|new jersey|ohio|michigan|utah|massachusetts|arkansas|arizona|florida|indiana|louisiana|oklahoma|pennsylvania|nebraska|alabama|georgia|virginia|colorado|oregon|illinois|minnesota|maryland|wisconsin|missouri|tennessee|connecticut|nevada|kansas|kentucky|iowa|idaho|delaware|rhode island|new hampshire|vermont|maine|hawaii|alaska|new mexico|wyoming|montana|north dakota|south dakota|west virginia|mississippi)\b|,\s*(al|ak|az|ar|ca|co|ct|de|fl|ga|hi|id|il|in|ia|ks|ky|la|me|md|ma|mi|mn|ms|mo|mt|ne|nv|nh|nj|nm|ny|nc|nd|oh|ok|or|pa|ri|sc|sd|tn|tx|ut|vt|va|wa|wv|wi|wy|dc)\b/i,
    country: 'United States',
  },
  // Broad Europe fallback
  { pattern: /\b(europe|emea|european union)\b/i, country: 'European Union' },
];

export function canonicalizeCountry(rawCountry: string): string {
  const cleaned = (rawCountry || '').trim();
  if (!cleaned || NOISE_LOCATION_RE.test(cleaned)) {
    return 'Global';
  }
  const upper = cleaned.toUpperCase();
  if (ISO_COUNTRY_NAMES[upper]) {
    return ISO_COUNTRY_NAMES[upper];
  }
  const isoPrefix = /^([A-Z]{2,3})\s*[,/-]\s*/.exec(upper);
  if (isoPrefix && ISO_COUNTRY_NAMES[isoPrefix[1]]) {
    return ISO_COUNTRY_NAMES[isoPrefix[1]];
  }
  if (/^d\.?\s*c\.?$/i.test(cleaned)) {
    return 'United States';
  }
  for (const rule of CITY_COUNTRY_RULES) {
    if (rule.pattern.test(cleaned)) {
      return rule.country;
    }
  }
  if (/\b(remote|worldwide|anywhere|distributed|remoto|wfh|hybrid|in-?office|homeoffice)\b/i.test(cleaned)) {
    return 'Global';
  }
  // If string looks like "City - Country" or "City, Country", re-check the last segment
  const segments = cleaned.split(/[,-]/).map((s) => s.trim()).filter(Boolean);
  if (segments.length >= 2) {
    const tail = segments[segments.length - 1];
    const tailUpper = tail.toUpperCase();
    if (ISO_COUNTRY_NAMES[tailUpper]) return ISO_COUNTRY_NAMES[tailUpper];
    for (const rule of CITY_COUNTRY_RULES) {
      if (rule.pattern.test(tail)) return rule.country;
    }
  }
  return cleaned.length <= 32 ? cleaned : 'Global';
}

export function normalizeLocationCountry(rawLocation: string): NormalizedLocation {
  const cleaned = rawLocation.trim();
  const isRemote = /\b(remote|worldwide|anywhere|distributed|remoto|wfh|homeoffice)\b/i.test(cleaned);

  if (!cleaned || NOISE_LOCATION_RE.test(cleaned)) {
    return { country: 'Global', isRemote: isRemote || !cleaned };
  }

  const country = canonicalizeCountry(cleaned);
  return {
    country,
    city: cleaned.slice(0, 64),
    isRemote,
  };
}

export interface EarlyCareerClassification {
  isEarlyCareer: boolean;
  category: OpportunityCategory;
  educationLevel: EducationLevel;
  minExperienceYears: number | null;
}

const SENIOR_EXCLUSION_REGEX =
  /\b(senior|sr\.?|staff|principal|director|vp|vice president|head of|lead\b|manager\b|architect\b|distinguished|executive|chief)\b/i;

export function classifyEarlyCareerPosting(
  title: string,
  extraText = '',
  isRemote = false,
): EarlyCareerClassification {
  const t = title.trim();
  const hasIntern = /\b(intern|internship|co-op|coop|werkstudent|praktikum|working student|campus|becario|pr[aá]cticas|pasante)\b/i.test(t);
  const hasResearch = /\b(research|phd|fellow|fellowship)\b/i.test(t);
  const hasGradOrEntry =
    /\b(new grad|graduate|university|student|junior|jr\.?|entry[- ]level|apprentice|associate|early career|trainee|rotational|analyst|coordinator)\b/i.test(
      t,
    ) || /\b(software engineer|engineer|developer|designer|scientist)\s+(i|1)\b/i.test(t);
  const looksSenior = SENIOR_EXCLUSION_REGEX.test(t) && !hasIntern;

  const isEarlyCareer =
    !looksSenior &&
    (hasIntern ||
      hasGradOrEntry ||
      (hasResearch && /\b(intern|fellow|student|researcher|scientist|engineer)\b/i.test(`${t} ${extraText}`)));

  let category: OpportunityCategory = 'entry-level';
  if (hasIntern) {
    category = isRemote ? 'remote-internship' : 'internship';
  } else if (/\bfellow(ship)?\b/i.test(t)) {
    category = 'fellowship';
  } else if (/\bresearch\b/i.test(t) && !looksSenior) {
    category = 'research';
  } else if (/\b(student|apprentice|campus)\b/i.test(t)) {
    category = 'student-program';
  }

  const educationLevel: EducationLevel = hasIntern
    ? 'undergraduate'
    : /\b(phd|doctoral)\b/i.test(t)
      ? 'phd'
      : /\b(new grad|graduate)\b/i.test(t)
        ? 'recent-grad'
        : 'any';

  return {
    isEarlyCareer,
    category,
    educationLevel,
    minExperienceYears: hasIntern ? 0 : hasGradOrEntry ? 1 : null,
  };
}

export function inferVisaAndInternationalFlags(
  rawText: string,
  country: string,
  isRemote: boolean,
): { sponsorship: TriState; internationalEligible: TriState } {
  const text = rawText.toLowerCase();

  const noSponsorship =
    /\b(no (visa )?sponsorship|unable to sponsor|cannot sponsor|will not sponsor|does not sponsor|without (the need for )?(visa )?sponsorship|must be authorized to work .* without|no relocation)\b/i.test(
      text,
    );
  const hasSponsorship =
    !noSponsorship &&
    /\b(visa sponsorship( available| provided| offered)?|sponsorship available|we sponsor visas|will sponsor|h-?1b|blue card|eu blue card|relocation assistance|relocation package|work permit sponsorship)\b/i.test(
      text,
    );

  const restrictedCountryOnly =
    /\b(us citizens? only|u\.s\. citizens? only|green card only|security clearance required|uk right to work required|must reside in the (us|united states|uk|eu)|no international applicants)\b/i.test(
      text,
    );
  const explicitlyGlobal =
    !restrictedCountryOnly &&
    ((isRemote && country === 'Global') ||
      /\b(work from anywhere|worldwide remote|global remote|hire globally|open to international|international candidates? welcome|anywhere in the world)\b/i.test(
        text,
      ));

  const sponsorship: TriState = hasSponsorship
    ? 'yes'
    : noSponsorship
      ? 'no'
      : 'unknown';

  const internationalEligible: TriState =
    explicitlyGlobal || hasSponsorship
      ? 'yes'
      : restrictedCountryOnly
        ? 'no'
        : 'unknown';

  return { sponsorship, internationalEligible };
}

function canonicalUrlKey(url: string): string {
  try {
    const parsed = new URL(url.trim());
    parsed.hash = '';
    const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
    const path = parsed.pathname.replace(/\/+$/, '').toLowerCase();
    return `${host}${path}`;
  } catch {
    return url.trim().toLowerCase().replace(/\/+$/, '');
  }
}

function canonicalCompanyKey(name: string): string {
  return name
    .toLowerCase()
    .replace(/\b(inc|incorporated|corp|corporation|llc|ltd|limited|plc|group|holdings|technologies|technology|co|company)\b\.?/g, '')
    .replace(/[^a-z0-9]+/g, '')
    .trim();
}

function canonicalTitleKey(title: string): string {
  return title
    .toLowerCase()
    .replace(/&/g, ' ')
    .replace(/\band\b/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function mergeOpportunityMetadata(primary: Opportunity, duplicate: Opportunity): Opportunity {
  const mergedSkills = Array.from(
    new Set([...primary.requiredSkills, ...duplicate.requiredSkills]),
  ).slice(0, 8);
  const genericDuration = (d: string) =>
    !d || /^(internship|n\/a|none|unknown|-|internship \/ student program)$/i.test(d.trim());

  return {
    ...primary,
    country: primary.country === 'Global' && duplicate.country !== 'Global'
      ? duplicate.country
      : primary.country,
    city: primary.city || duplicate.city,
    globalRank: primary.globalRank ?? duplicate.globalRank,
    publishedAt: primary.publishedAt || duplicate.publishedAt,
    deadline: primary.deadline || duplicate.deadline,
    sponsorship:
      primary.sponsorship !== 'unknown' ? primary.sponsorship : duplicate.sponsorship,
    internationalEligible:
      primary.internationalEligible !== 'unknown'
        ? primary.internationalEligible
        : duplicate.internationalEligible,
    duration: !genericDuration(primary.duration) ? primary.duration : duplicate.duration || primary.duration,
    requiredSkills: mergedSkills,
  };
}

export function deduplicateOpportunities(items: Opportunity[]): Opportunity[] {
  const byUrl = new Map<string, number>();
  const byCompanyTitleCountry = new Map<string, number>();
  const result: Opportunity[] = [];

  for (const rawItem of items) {
    const item: Opportunity = {
      ...rawItem,
      country: canonicalizeCountry(rawItem.country || rawItem.city || 'Global'),
    };
    const urlKey = canonicalUrlKey(item.sourceUrl);
    const ctcKey = `${canonicalCompanyKey(item.company)}::${canonicalTitleKey(item.title)}::${item.country.toLowerCase()}`;

    const existingIdx = byUrl.has(urlKey)
      ? byUrl.get(urlKey)!
      : byCompanyTitleCountry.has(ctcKey)
        ? byCompanyTitleCountry.get(ctcKey)!
        : -1;

    if (existingIdx >= 0) {
      result[existingIdx] = mergeOpportunityMetadata(result[existingIdx], item);
      if (!byUrl.has(urlKey)) byUrl.set(urlKey, existingIdx);
      if (!byCompanyTitleCountry.has(ctcKey)) byCompanyTitleCountry.set(ctcKey, existingIdx);
      continue;
    }

    const idx = result.length;
    result.push(item);
    byUrl.set(urlKey, idx);
    byCompanyTitleCountry.set(ctcKey, idx);
  }

  return result;
}
