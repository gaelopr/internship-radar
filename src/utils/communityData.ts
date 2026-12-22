export interface CommunityReport {
  id: string;
  company: string;
  roleTitle: string;
  country: string;
  cycle: string;
  compensationMonthlyUsd: number;
  currency: string;
  difficulty: 'easy' | 'medium' | 'hard';
  outcome: 'offer' | 'rejected' | 'pending' | 'interviewing';
  responseTimeDays: number;
  interviewStages: number;
  oaTopics: string[];
  notes: string;
  visibility: 'public';
  createdAt?: string;
}

export interface CommunityCompanySummary {
  company: string;
  reportsCount: number;
  avgMonthlyUsd: number;
  minMonthlyUsd: number;
  maxMonthlyUsd: number;
  avgResponseDays: number;
  avgStages: number;
  offerRatePct: number;
  topTopics: string[];
}

export const INITIAL_COMMUNITY_BENCHMARKS: CommunityReport[] = [
  {
    id: 'bench_stripe_swe',
    company: 'Stripe',
    roleTitle: 'Software Engineering Intern',
    country: 'United States',
    cycle: 'Summer 2026',
    compensationMonthlyUsd: 8800,
    currency: 'USD',
    difficulty: 'hard',
    outcome: 'offer',
    responseTimeDays: 9,
    interviewStages: 4,
    oaTopics: ['String Parsing', 'API Design', 'Bug Bash', 'Debugging'],
    notes: 'Heavy emphasis on reading existing code cleanly and writing readable tests rather than obscure DP tricks.',
    visibility: 'public',
    createdAt: '2026-09-14',
  },
  {
    id: 'bench_google_swe',
    company: 'Google',
    roleTitle: 'SWE Intern',
    country: 'United States',
    cycle: 'Summer 2026',
    compensationMonthlyUsd: 8400,
    currency: 'USD',
    difficulty: 'hard',
    outcome: 'offer',
    responseTimeDays: 14,
    interviewStages: 3,
    oaTopics: ['Graphs', 'Dynamic Programming', 'Two Pointers', 'Time Complexity'],
    notes: 'Two back-to-back 45-minute coding rounds followed by team matching questionnaires.',
    visibility: 'public',
    createdAt: '2026-09-20',
  },
  {
    id: 'bench_amazon_sde',
    company: 'Amazon',
    roleTitle: 'SDE Intern',
    country: 'United States',
    cycle: 'Summer 2026',
    compensationMonthlyUsd: 7900,
    currency: 'USD',
    difficulty: 'medium',
    outcome: 'offer',
    responseTimeDays: 11,
    interviewStages: 2,
    oaTopics: ['Sliding Window', 'Greedy', 'Leadership Principles', 'Work Simulation'],
    notes: 'OA had 2 coding problems in 70 minutes plus the work style simulation. Final round was 45 min with LP + 1 medium problem.',
    visibility: 'public',
    createdAt: '2026-10-02',
  },
  {
    id: 'bench_microsoft_pm',
    company: 'Microsoft',
    roleTitle: 'Product Management Intern',
    country: 'Mexico',
    cycle: 'Summer 2026',
    compensationMonthlyUsd: 2600,
    currency: 'USD',
    difficulty: 'medium',
    outcome: 'interviewing',
    responseTimeDays: 16,
    interviewStages: 3,
    oaTopics: ['Product Sense', 'Metrics', 'Prioritization', 'Behavioral'],
    notes: 'Focused on designing accessible features for students and justifying success metrics clearly.',
    visibility: 'public',
    createdAt: '2026-10-09',
  },
  {
    id: 'bench_openai_res',
    company: 'OpenAI',
    roleTitle: 'Applied AI Engineering Intern',
    country: 'United States',
    cycle: 'Summer 2026',
    compensationMonthlyUsd: 10500,
    currency: 'USD',
    difficulty: 'hard',
    outcome: 'rejected',
    responseTimeDays: 7,
    interviewStages: 4,
    oaTopics: ['Python', 'Concurrency', 'Evaluation Harness', 'System Design'],
    notes: 'Practical systems debugging and building reliable eval pipelines under tight time.',
    visibility: 'public',
    createdAt: '2026-10-18',
  },
  {
    id: 'bench_bosch_eng',
    company: 'Bosch Group',
    roleTitle: 'Embedded Systems Intern',
    country: 'Germany',
    cycle: 'Fall 2026',
    compensationMonthlyUsd: 2200,
    currency: 'EUR',
    difficulty: 'medium',
    outcome: 'offer',
    responseTimeDays: 19,
    interviewStages: 2,
    oaTopics: ['C++', 'Microcontrollers', 'Git', 'Testing'],
    notes: 'Conversational interview with the engineering manager about university lab projects.',
    visibility: 'public',
    createdAt: '2026-10-25',
  },
];

export function aggregateCommunityByCompany(
  reports: CommunityReport[],
): CommunityCompanySummary[] {
  const byKey = new Map<string, CommunityReport[]>();
  for (const r of reports) {
    const key = r.company.trim().toLowerCase();
    if (!key) continue;
    const list = byKey.get(key) ?? [];
    list.push(r);
    byKey.set(key, list);
  }

  const summaries: CommunityCompanySummary[] = [];
  for (const list of byKey.values()) {
    const count = list.length;
    const comps = list.map((r) => r.compensationMonthlyUsd).filter((n) => n >= 0);
    const avgMonthlyUsd = comps.length
      ? Math.round(comps.reduce((a, b) => a + b, 0) / comps.length)
      : 0;
    const minMonthlyUsd = comps.length ? Math.min(...comps) : 0;
    const maxMonthlyUsd = comps.length ? Math.max(...comps) : 0;
    const avgResponseDays = Math.round(
      list.reduce((a, r) => a + r.responseTimeDays, 0) / count,
    );
    const avgStages = Math.round((list.reduce((a, r) => a + r.interviewStages, 0) / count) * 10) / 10;
    const resolved = list.filter((r) => r.outcome === 'offer' || r.outcome === 'rejected');
    const offerRatePct = resolved.length
      ? Math.round((resolved.filter((r) => r.outcome === 'offer').length / resolved.length) * 100)
      : 0;

    const topicCounts = new Map<string, number>();
    for (const r of list) {
      for (const topic of r.oaTopics) {
        const clean = topic.trim();
        if (!clean) continue;
        topicCounts.set(clean, (topicCounts.get(clean) ?? 0) + 1);
      }
    }
    const topTopics = Array.from(topicCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([name]) => name);

    summaries.push({
      company: list[0].company,
      reportsCount: count,
      avgMonthlyUsd,
      minMonthlyUsd,
      maxMonthlyUsd,
      avgResponseDays,
      avgStages,
      offerRatePct,
      topTopics,
    });
  }

  return summaries.sort((a, b) => b.reportsCount - a.reportsCount || b.avgMonthlyUsd - a.avgMonthlyUsd);
}

const COMMUNITY_LOCAL_KEY = 'ir_community_reports_v1';

export function readLocalCommunityReports(): CommunityReport[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(COMMUNITY_LOCAL_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as CommunityReport[]) : [];
  } catch {
    return [];
  }
}

export function writeLocalCommunityReports(reports: CommunityReport[]) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(COMMUNITY_LOCAL_KEY, JSON.stringify(reports.slice(0, 60)));
  } catch {
    // ignore storage quota errors
  }
}
