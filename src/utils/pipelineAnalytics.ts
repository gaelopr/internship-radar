import type { ApplicationStatus, TrackedApplication } from '../types/radar.ts';

export interface PipelineAnalytics {
  total: number;
  active: number;
  appliedOrBeyond: number;
  responseCount: number;
  interviewCount: number;
  offerCount: number;
  responseRatePct: number;
  interviewRatePct: number;
  offerRatePct: number;
  avgMatchScore: number;
  overdueFollowUps: number;
  upcomingFollowUps: number;
  stageCounts: Record<ApplicationStatus, number>;
}

const SUBMITTED_STAGES = new Set<ApplicationStatus>([
  'Applied',
  'Assessment',
  'Interview',
  'Offer',
  'Rejected',
]);

const RESPONSE_STAGES = new Set<ApplicationStatus>([
  'Assessment',
  'Interview',
  'Offer',
  'Rejected',
]);

const INTERVIEW_STAGES = new Set<ApplicationStatus>(['Interview', 'Offer']);

const CLOSED_STAGES = new Set<ApplicationStatus>(['Rejected', 'Withdrawn']);

export type FollowUpState = 'overdue' | 'due-soon' | 'scheduled' | 'auto-reminder' | 'none';

export function getFollowUpState(
  app: TrackedApplication,
  nowDate: Date = new Date(),
): { state: FollowUpState; daysDelta: number | null } {
  const todayStart = new Date(
    nowDate.getFullYear(),
    nowDate.getMonth(),
    nowDate.getDate(),
  ).getTime();

  if (CLOSED_STAGES.has(app.status) || app.status === 'Offer') {
    return { state: 'none', daysDelta: null };
  }

  if (app.followUpDate) {
    const parsed = new Date(`${app.followUpDate}T00:00:00`);
    if (!Number.isNaN(parsed.getTime())) {
      const daysDelta = Math.round((parsed.getTime() - todayStart) / 86_400_000);
      if (daysDelta < 0) return { state: 'overdue', daysDelta };
      if (daysDelta <= 3) return { state: 'due-soon', daysDelta };
      return { state: 'scheduled', daysDelta };
    }
  }

  if (app.status === 'Applied' && app.appliedDate) {
    const parsed = new Date(`${app.appliedDate}T00:00:00`);
    if (!Number.isNaN(parsed.getTime())) {
      const daysSinceApplied = Math.floor((todayStart - parsed.getTime()) / 86_400_000);
      if (daysSinceApplied >= 7) {
        return { state: 'auto-reminder', daysDelta: -daysSinceApplied };
      }
    }
  }

  return { state: 'none', daysDelta: null };
}

export function computePipelineAnalytics(
  applications: TrackedApplication[],
  nowDate: Date = new Date(),
): PipelineAnalytics {
  const stageCounts: Record<ApplicationStatus, number> = {
    Saved: 0,
    Researching: 0,
    Preparing: 0,
    'Ready to apply': 0,
    Applied: 0,
    Assessment: 0,
    Interview: 0,
    Offer: 0,
    Rejected: 0,
    Withdrawn: 0,
  };

  let active = 0;
  let appliedOrBeyond = 0;
  let responseCount = 0;
  let interviewCount = 0;
  let offerCount = 0;
  let matchSum = 0;
  let overdueFollowUps = 0;
  let upcomingFollowUps = 0;

  for (const app of applications) {
    stageCounts[app.status] = (stageCounts[app.status] ?? 0) + 1;
    if (!CLOSED_STAGES.has(app.status)) active += 1;
    if (SUBMITTED_STAGES.has(app.status)) appliedOrBeyond += 1;
    if (RESPONSE_STAGES.has(app.status)) responseCount += 1;
    if (INTERVIEW_STAGES.has(app.status)) interviewCount += 1;
    if (app.status === 'Offer') offerCount += 1;
    matchSum += Number.isFinite(app.matchScore) ? app.matchScore : 0;

    const fu = getFollowUpState(app, nowDate);
    if (fu.state === 'overdue' || fu.state === 'auto-reminder') {
      overdueFollowUps += 1;
    } else if (fu.state === 'due-soon') {
      upcomingFollowUps += 1;
    }
  }

  const total = applications.length;
  const responseRatePct =
    appliedOrBeyond > 0 ? Math.round((responseCount / appliedOrBeyond) * 100) : 0;
  const interviewRatePct =
    appliedOrBeyond > 0 ? Math.round((interviewCount / appliedOrBeyond) * 100) : 0;
  const offerRatePct =
    appliedOrBeyond > 0 ? Math.round((offerCount / appliedOrBeyond) * 100) : 0;
  const avgMatchScore = total > 0 ? Math.round(matchSum / total) : 0;

  return {
    total,
    active,
    appliedOrBeyond,
    responseCount,
    interviewCount,
    offerCount,
    responseRatePct,
    interviewRatePct,
    offerRatePct,
    avgMatchScore,
    overdueFollowUps,
    upcomingFollowUps,
    stageCounts,
  };
}
