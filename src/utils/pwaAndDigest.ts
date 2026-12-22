import type { CareerDna, Opportunity } from '../types/radar.ts';
import { calculateOpportunityMatch } from './matchEngine.ts';
import { isInternshipOpportunity } from './specificJobsFeed.ts';

export const SEEN_WATCHED_ROLES_KEY = 'ir_seen_watched_roles_v1';
export const CLEAN_MODE_STORAGE_KEY = 'ir_clean_start_v1';

export interface DailyDigestItem {
  opportunity: Opportunity;
  matchScore: number;
  isWatchedCompany: boolean;
  isNewSinceLastVisit: boolean;
  reason: string;
}

export function readSeenWatchedRoleIds(): Set<string> {
  if (typeof window === 'undefined') return new Set();
  try {
    const raw = window.localStorage.getItem(SEEN_WATCHED_ROLES_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? new Set(parsed.map(String)) : new Set();
  } catch {
    return new Set();
  }
}

export function writeSeenWatchedRoleIds(ids: string[]) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      SEEN_WATCHED_ROLES_KEY,
      JSON.stringify(Array.from(new Set(ids)).slice(-600)),
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function readLocalCleanStartFlag(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(CLEAN_MODE_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function writeLocalCleanStartFlag(enabled: boolean) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(CLEAN_MODE_STORAGE_KEY, enabled ? 'true' : 'false');
  } catch {
    // Ignore storage quota errors
  }
}

export function detectNewWatchedCompanyRoles(params: {
  opportunities: Opportunity[];
  watchedCompanies: string[];
  seenIds: Set<string>;
}): Opportunity[] {
  const normalizedWatches = params.watchedCompanies
    .map((c) => c.trim().toLowerCase())
    .filter(Boolean);
  if (normalizedWatches.length === 0) return [];
  return params.opportunities.filter((opp) => {
    if (!isInternshipOpportunity(opp)) return false;
    if (params.seenIds.has(opp.id)) return false;
    const comp = opp.company.toLowerCase();
    return normalizedWatches.some((w) => comp.includes(w));
  });
}

/**
 * Computes a concise Daily Top Matches digest (3-5 highest-signal roles),
 * prioritizing watched companies, new roles, and profile compatibility.
 */
export function buildDailyTopMatchesDigest(params: {
  dna: CareerDna;
  opportunities: Opportunity[];
  watchedCompanies: string[];
  savedOpportunityIds: Set<string>;
  seenWatchedIds: Set<string>;
  limit?: number;
  language?: 'es' | 'en';
}): DailyDigestItem[] {
  const maxItems = params.limit ?? 3;
  const isEn = params.language === 'en';
  const normalizedWatches = params.watchedCompanies
    .map((c) => c.trim().toLowerCase())
    .filter(Boolean);

  const candidates = params.opportunities
    .filter(
      (opp) =>
        isInternshipOpportunity(opp) && !params.savedOpportunityIds.has(opp.id),
    )
    .map((opp) => {
      const match = calculateOpportunityMatch(params.dna, opp);
      const compLower = opp.company.toLowerCase();
      const isWatched = normalizedWatches.some((w) => compLower.includes(w));
      const isNew = isWatched && !params.seenWatchedIds.has(opp.id);
      const hasPostedPay = Boolean(
        opp.compensationText && /\$|€|£|CA\$|\/hr|\/mo|\/yr/i.test(opp.compensationText),
      );
      const priorityScore =
        match.score + (isWatched ? 14 : 0) + (isNew ? 10 : 0) + (hasPostedPay ? 4 : 0);

      const locationHint = [opp.country, opp.modality].filter(Boolean).join(' · ');
      let reason = locationHint || (isEn ? 'Strong profile fit' : 'Alta afinidad con tu perfil');
      if (isNew) {
        reason = isEn ? 'New at watched company' : 'Nueva en empresa seguida';
      } else if (isWatched) {
        reason = isEn ? 'Watched company' : 'Empresa seguida';
      } else if (hasPostedPay) {
        reason = isEn ? 'Posted pay available' : 'Sueldo publicado';
      }

      return {
        opportunity: opp,
        matchScore: match.score,
        isWatchedCompany: isWatched,
        isNewSinceLastVisit: isNew,
        reason,
        priorityScore,
      };
    })
    .sort((a, b) => {
      if (b.priorityScore !== a.priorityScore) return b.priorityScore - a.priorityScore;
      return (b.opportunity.publishedAt || '').localeCompare(
        a.opportunity.publishedAt || '',
      );
    });

  // Deduplicate companies so the daily digest feels curated and diverse
  const seenCompanies = new Set<string>();
  const picks: DailyDigestItem[] = [];
  for (const item of candidates) {
    const key = item.opportunity.company.trim().toLowerCase();
    if (seenCompanies.has(key)) continue;
    seenCompanies.add(key);
    picks.push({
      opportunity: item.opportunity,
      matchScore: item.matchScore,
      isWatchedCompany: item.isWatchedCompany,
      isNewSinceLastVisit: item.isNewSinceLastVisit,
      reason: item.reason,
    });
    if (picks.length >= maxItems) break;
  }
  return picks;
}
