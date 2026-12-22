import type {
  Opportunity,
  OpportunityAlert,
  TrackedApplication,
} from '../types/radar.ts';
import { daysUntilDeadline } from './opportunityFilter.ts';
import { getFollowUpState } from './pipelineAnalytics.ts';

export type AlertInboxKind = 'match' | 'deadline' | 'followup';

export interface AlertInboxItem {
  id: string;
  kind: AlertInboxKind;
  title: string;
  company: string;
  subtitle: string;
  daysUntil: number | null;
  priority: 'high' | 'medium' | 'normal';
  opportunityId?: string;
  applicationId?: string;
  ruleName?: string;
  read: boolean;
}

export function doesOpportunityMatchAlert(
  opp: Opportunity,
  alert: OpportunityAlert,
  nowDate: Date = new Date(),
): boolean {
  if (!alert.active) return false;

  const countryMatch =
    alert.countries.length === 0 ||
    alert.countries.some((c) => {
      const target = c.trim().toLowerCase();
      return (
        target === 'global' ||
        target === 'all' ||
        opp.country.toLowerCase().includes(target)
      );
    });
  if (!countryMatch) return false;

  const industryMatch =
    alert.industries.length === 0 ||
    alert.industries.some((ind) => {
      const target = ind.trim().toLowerCase();
      const hay = `${opp.area} ${opp.title} ${opp.description}`.toLowerCase();
      return hay.includes(target);
    });
  if (!industryMatch) return false;

  const companyMatch =
    alert.companies.length === 0 ||
    alert.companies.some((comp) =>
      opp.company.toLowerCase().includes(comp.trim().toLowerCase()),
    );
  if (!companyMatch) return false;

  const roleMatch =
    alert.roleTypes.length === 0 || alert.roleTypes.includes(opp.category);
  if (!roleMatch) return false;

  const modMatch =
    alert.modalities.length === 0 || alert.modalities.includes(opp.modality);
  if (!modMatch) return false;

  const paidMatch =
    !alert.paidOnly ||
    opp.compensationType === 'paid' ||
    opp.compensationType === 'stipend';
  if (!paidMatch) return false;

  if (opp.deadline) {
    const days = daysUntilDeadline(opp.deadline, nowDate);
    if (days !== null && (days < 0 || days > alert.deadlineWithinDays)) {
      return false;
    }
  }

  return true;
}

export function buildAlertInbox(params: {
  alerts: OpportunityAlert[];
  opportunities: Opportunity[];
  applications: TrackedApplication[];
  readIds: Set<string>;
  nowDate?: Date;
  maxMatchesPerRule?: number;
}): AlertInboxItem[] {
  const nowDate = params.nowDate ?? new Date();
  const maxMatchesPerRule = params.maxMatchesPerRule ?? 6;
  const items: AlertInboxItem[] = [];
  const seenMatchOpps = new Set<string>();

  // 1. Follow-up reminders from Pipeline
  for (const app of params.applications) {
    const fu = getFollowUpState(app, nowDate);
    if (fu.state === 'overdue' || fu.state === 'auto-reminder' || fu.state === 'due-soon') {
      const id = `followup_${app.id}_${app.followUpDate || app.appliedDate || 'auto'}`;
      items.push({
        id,
        kind: 'followup',
        title: app.title,
        company: app.company,
        subtitle:
          fu.state === 'overdue'
            ? `Seguimiento vencido (${app.followUpDate})`
            : fu.state === 'auto-reminder'
              ? `Aplicada hace ${Math.abs(fu.daysDelta ?? 7)} días — recomienda seguimiento`
              : `Seguimiento programado (${app.followUpDate})`,
        daysUntil: fu.daysDelta,
        priority: fu.state === 'overdue' ? 'high' : 'medium',
        applicationId: app.id,
        opportunityId: app.opportunityId,
        read: params.readIds.has(id),
      });
    }
  }

  // 2. Closing deadlines from Pipeline (<= 14 days)
  for (const app of params.applications) {
    if (!app.deadline || ['Rejected', 'Withdrawn', 'Offer'].includes(app.status)) continue;
    const days = daysUntilDeadline(app.deadline, nowDate);
    if (days !== null && days >= 0 && days <= 14) {
      const id = `deadline_app_${app.id}_${app.deadline}`;
      items.push({
        id,
        kind: 'deadline',
        title: app.title,
        company: app.company,
        subtitle: `Fecha límite: ${app.deadline}`,
        daysUntil: days,
        priority: days <= 3 ? 'high' : 'medium',
        applicationId: app.id,
        opportunityId: app.opportunityId,
        read: params.readIds.has(id),
      });
    }
  }

  // 3. Active OpportunityAlert matches
  for (const alert of params.alerts) {
    if (!alert.active) continue;
    let count = 0;
    for (const opp of params.opportunities) {
      if (count >= maxMatchesPerRule) break;
      if (seenMatchOpps.has(opp.id)) continue;
      if (!doesOpportunityMatchAlert(opp, alert, nowDate)) continue;
      seenMatchOpps.add(opp.id);
      count += 1;
      const id = `match_${alert.id}_${opp.id}`;
      const days = daysUntilDeadline(opp.deadline, nowDate);
      items.push({
        id,
        kind: 'match',
        title: opp.title,
        company: opp.company,
        subtitle: `${alert.name} · ${opp.country} · ${opp.modality}`,
        daysUntil: days,
        priority: days !== null && days >= 0 && days <= 7 ? 'high' : 'normal',
        opportunityId: opp.id,
        ruleName: alert.name,
        read: params.readIds.has(id),
      });
    }
  }

  const priorityRank: Record<AlertInboxItem['priority'], number> = {
    high: 0,
    medium: 1,
    normal: 2,
  };

  return items.sort((a, b) => {
    if (a.read !== b.read) return a.read ? 1 : -1;
    if (priorityRank[a.priority] !== priorityRank[b.priority]) {
      return priorityRank[a.priority] - priorityRank[b.priority];
    }
    return (a.daysUntil ?? 999) - (b.daysUntil ?? 999);
  });
}

export function countMatchesForAlert(
  opportunities: Opportunity[],
  alert: OpportunityAlert,
  nowDate: Date = new Date(),
): number {
  return opportunities.filter((opp) => doesOpportunityMatchAlert(opp, alert, nowDate)).length;
}
