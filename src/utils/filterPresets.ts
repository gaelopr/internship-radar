import type { OpportunityFilters } from '../types/radar.ts';

export type DiscoveryScopePreset = 'all' | 'global-500' | 'tech-ats' | 'remote-feeds' | 'programs';

export interface SavedFilterPreset {
  id: string;
  name: string;
  filters: OpportunityFilters;
  scopeTab: DiscoveryScopePreset;
  createdAt: string;
}

export const FILTER_PRESETS_KEY = 'ir_filter_presets_v1';

export function loadFilterPresets(): SavedFilterPreset[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(FILTER_PRESETS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (p): p is SavedFilterPreset =>
        Boolean(p && typeof p.id === 'string' && typeof p.name === 'string' && p.filters),
    );
  } catch {
    return [];
  }
}

export function saveFilterPresets(presets: SavedFilterPreset[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(FILTER_PRESETS_KEY, JSON.stringify(presets.slice(0, 12)));
  } catch {
    // ignore quota errors
  }
}

export function createFilterPreset(
  name: string,
  filters: OpportunityFilters,
  scopeTab: DiscoveryScopePreset,
): SavedFilterPreset {
  return {
    id: `preset_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    name: name.trim().slice(0, 40),
    filters: { ...filters },
    scopeTab,
    createdAt: new Date().toISOString(),
  };
}

/**
 * Conservatively extracts a real posted compensation/pay range from ATS job text.
 * Returns null when no explicit compensation string is present (never invents salary).
 */
export function extractPostedSalaryText(rawText: string): string | null {
  if (!rawText) return null;
  const text = rawText.replace(/\s+/g, ' ');

  // Hourly range e.g. "$45 - $58/hr", "$45.00 to $60.00 per hour", "CA$30 - CA$40/hour"
  const hourly =
    /(?:^|[^\w$£€])((?:CA|US|AU)?\$|£|€)\s*(\d{2,3}(?:\.\d{1,2})?)\s*(?:[-–—]|to)\s*(?:(?:CA|US|AU)?\$|£|€)?\s*(\d{2,3}(?:\.\d{1,2})?)\s*(?:\/\s*(?:hr|hour)|per\s+hour)\b/i.exec(
      text,
    );
  if (hourly) {
    return `${hourly[1]}${hourly[2]}–${hourly[3]}/hr`;
  }

  // Annual / monthly range e.g. "$110,000 - $135,000/yr", "$6,500 - $8,000/month", "$85k-$105k"
  const range =
    /(?:^|[^\w$£€])((?:CA|US|AU)?\$|£|€)\s*(\d{1,3}(?:,\d{3})+|\d{2,3}k|\d{3,5})\s*(?:[-–—]|to)\s*(?:(?:CA|US|AU)?\$|£|€)?\s*(\d{1,3}(?:,\d{3})+|\d{2,3}k|\d{3,5})\s*(?:\/\s*(yr|year|mo|month|mon)|per\s+(year|month|annum)|annually|a\s+year)?\b/i.exec(
      text,
    );
  if (range) {
    const unitRaw = (range[4] || range[5] || '').toLowerCase();
    const numericLow = Number(range[2].replace(/,/g, '').replace(/k/i, '000'));
    if (!Number.isFinite(numericLow) || numericLow < 500) return null;
    const unit =
      unitRaw.startsWith('mo') ? '/mo' : unitRaw.startsWith('y') || unitRaw.startsWith('an') ? '/yr' : numericLow >= 20000 ? '/yr' : '/mo';
    return `${range[1]}${range[2]}–${range[3]}${unit}`;
  }

  // Single explicit hourly rate e.g. "$52/hr"
  const singleHourly = /(?:^|[^\w$£€])((?:CA|US|AU)?\$|£|€)\s*(\d{2,3}(?:\.\d{1,2})?)\s*(?:\/\s*(?:hr|hour)|per\s+hour)\b/i.exec(
    text,
  );
  if (singleHourly) {
    const rate = Number(singleHourly[2]);
    if (rate >= 10 && rate <= 250) {
      return `${singleHourly[1]}${singleHourly[2]}/hr`;
    }
  }

  // Single explicit monthly stipend e.g. "$7,500/month"
  const singleMonthly = /(?:^|[^\w$£€])((?:CA|US|AU)?\$|£|€)\s*(\d{1,2},\d{3}|\d{3,4})\s*(?:\/\s*(?:mo|month)|per\s+month)\b/i.exec(
    text,
  );
  if (singleMonthly) {
    return `${singleMonthly[1]}${singleMonthly[2]}/mo`;
  }

  return null;
}
