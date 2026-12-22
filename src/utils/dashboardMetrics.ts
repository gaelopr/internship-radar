import type { ApplicationStatus, CareerDna, CvVersion, TrackedApplication } from '../types/radar';

export interface PipelineStageBucket {
  key: string;
  label: string;
  count: number;
  statuses: ApplicationStatus[];
}

export interface DashboardAnalytics {
  stageBuckets: PipelineStageBucket[];
  totalApplications: number;
  activeApplicationsCount: number;
  submittedOrBeyondCount: number;
  bestCvAtsScore: number | null;
  profileCompletenessPct: number;
}

const BUCKET_DEFINITIONS: Array<{
  key: string;
  label: string;
  statuses: ApplicationStatus[];
}> = [
  {
    key: 'prep',
    label: 'Preparación',
    statuses: ['Saved', 'Researching', 'Preparing', 'Ready to apply'],
  },
  {
    key: 'applied',
    label: 'Enviadas',
    statuses: ['Applied', 'Assessment'],
  },
  {
    key: 'interview',
    label: 'Entrevistas',
    statuses: ['Interview'],
  },
  {
    key: 'offer',
    label: 'Ofertas',
    statuses: ['Offer'],
  },
];

export function computeProfileCompleteness(dna: CareerDna): number {
  const checks = [
    Boolean(dna.fullName.trim()),
    Boolean(dna.headline.trim()),
    Boolean(dna.residenceCountry.trim()),
    dna.education.some((e) => Boolean(e.institution.trim() || e.degree.trim())),
    dna.experience.length > 0 || dna.projects.length > 0,
    dna.skills.length >= 3,
    dna.languages.length >= 1,
    dna.targetAreas.length >= 1,
  ];
  const passed = checks.filter(Boolean).length;
  return Math.round((passed / checks.length) * 100);
}

export function buildDashboardAnalytics(params: {
  dna: CareerDna;
  applications: TrackedApplication[];
  cvVersions: CvVersion[];
}): DashboardAnalytics {
  const { dna, applications, cvVersions } = params;

  const stageBuckets: PipelineStageBucket[] = BUCKET_DEFINITIONS.map((bucket) => ({
    key: bucket.key,
    label: bucket.label,
    statuses: bucket.statuses,
    count: applications.filter((a) => bucket.statuses.includes(a.status)).length,
  }));

  const activeApplicationsCount = applications.filter(
    (a) => !['Rejected', 'Withdrawn'].includes(a.status),
  ).length;

  const submittedOrBeyondCount = applications.filter((a) =>
    ['Applied', 'Assessment', 'Interview', 'Offer'].includes(a.status),
  ).length;

  const bestCvAtsScore =
    cvVersions.length > 0
      ? Math.max(...cvVersions.map((v) => Math.round(v.atsScore)))
      : null;

  return {
    stageBuckets,
    totalApplications: applications.length,
    activeApplicationsCount,
    submittedOrBeyondCount,
    bestCvAtsScore,
    profileCompletenessPct: computeProfileCompleteness(dna),
  };
}

export interface WeeklyActivityDay {
  dateIso: string;
  label: string;
  count: number;
  applications: number;
  interviews: number;
}

export interface WeeklyActivityStats {
  days: WeeklyActivityDay[];
  appliedThisWeek: number;
  interviewsThisWeek: number;
  totalThisWeek: number;
  streakDays: number;
}

function toLocalDateIso(d: Date): string {
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function extractDateIso(value: unknown): string {
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) return trimmed.slice(0, 10);
    const parsed = new Date(trimmed);
    return Number.isNaN(parsed.getTime()) ? '' : parsed.toISOString().slice(0, 10);
  }
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value.toISOString().slice(0, 10);
  }
  if (value && typeof value === 'object') {
    const maybeTs = value as { toDate?: () => Date; seconds?: number };
    if (typeof maybeTs.toDate === 'function') {
      const d = maybeTs.toDate();
      if (d instanceof Date && !Number.isNaN(d.getTime())) {
        return d.toISOString().slice(0, 10);
      }
    }
    if (typeof maybeTs.seconds === 'number' && Number.isFinite(maybeTs.seconds)) {
      const d = new Date(maybeTs.seconds * 1000);
      if (!Number.isNaN(d.getTime())) return d.toISOString().slice(0, 10);
    }
  }
  return '';
}

export function computeWeeklyActivityStats(
  applications: TrackedApplication[],
  interviews: Array<{ createdAt?: unknown; id?: string }>,
  nowDate: Date = new Date(),
  language: 'es' | 'en' = 'es',
): WeeklyActivityStats {
  const appCounts = new Map<string, number>();
  for (const app of applications) {
    const raw = extractDateIso(app.appliedDate) || extractDateIso(app.createdAt);
    if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
      appCounts.set(raw, (appCounts.get(raw) || 0) + 1);
    }
  }

  const intCounts = new Map<string, number>();
  for (const s of interviews) {
    let raw = extractDateIso(s.createdAt);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(raw) && s.id?.startsWith('int_')) {
      const ts = Number(s.id.slice(4));
      if (Number.isFinite(ts) && ts > 1_600_000_000_000) {
        raw = new Date(ts).toISOString().slice(0, 10);
      }
    }
    if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
      intCounts.set(raw, (intCounts.get(raw) || 0) + 1);
    }
  }

  const dayNames =
    language === 'en'
      ? ['S', 'M', 'T', 'W', 'T', 'F', 'S']
      : ['D', 'L', 'M', 'X', 'J', 'V', 'S'];
  const days: WeeklyActivityDay[] = [];
  let appliedThisWeek = 0;
  let interviewsThisWeek = 0;

  for (let offset = 6; offset >= 0; offset--) {
    const d = new Date(Date.UTC(nowDate.getUTCFullYear(), nowDate.getUTCMonth(), nowDate.getUTCDate() - offset));
    const dateIso = toLocalDateIso(d);
    const a = appCounts.get(dateIso) || 0;
    const i = intCounts.get(dateIso) || 0;
    appliedThisWeek += a;
    interviewsThisWeek += i;
    days.push({
      dateIso,
      label: dayNames[d.getUTCDay()],
      count: a + i,
      applications: a,
      interviews: i,
    });
  }

  let streakDays = 0;
  for (let offset = 0; offset < 30; offset++) {
    const d = new Date(Date.UTC(nowDate.getUTCFullYear(), nowDate.getUTCMonth(), nowDate.getUTCDate() - offset));
    const iso = toLocalDateIso(d);
    if ((appCounts.get(iso) || 0) + (intCounts.get(iso) || 0) > 0) {
      streakDays += 1;
    } else if (offset > 0) {
      break;
    }
  }

  return {
    days,
    appliedThisWeek,
    interviewsThisWeek,
    totalThisWeek: appliedThisWeek + interviewsThisWeek,
    streakDays,
  };
}
