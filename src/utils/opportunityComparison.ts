import type {
  CareerDna,
  EligibilityReport,
  MatchScoreReport,
  Opportunity,
} from '../types/radar';
import {
  compareOpportunityCompensation,
  type OpportunityCompensationComparison,
} from './compensationComparator';
import { evaluateEligibility } from './eligibilityEngine';
import { calculateOpportunityMatch } from './matchEngine';
import { daysUntilDeadline } from './opportunityFilter';

export interface ComparedOpportunityColumn {
  opportunity: Opportunity;
  match: MatchScoreReport;
  eligibility: EligibilityReport;
  compensation: OpportunityCompensationComparison;
  matchedSkills: string[];
  missingSkills: string[];
  daysRemaining: number | null;
}

export interface OpportunityComparisonMatrix {
  columns: ComparedOpportunityColumn[];
  highestMatchId: string | null;
  bestEligibilityId: string | null;
}

export function buildOpportunityComparisonMatrix(
  dna: CareerDna,
  opportunities: Opportunity[],
  nowDate: Date = new Date(),
): OpportunityComparisonMatrix {
  const userSkills = new Set(dna.skills.map((s) => s.trim().toLowerCase()));

  const columns: ComparedOpportunityColumn[] = opportunities.slice(0, 3).map((opp) => {
    const match = calculateOpportunityMatch(dna, opp);
    const eligibility = evaluateEligibility(dna, opp, nowDate.getFullYear());
    const compensation = compareOpportunityCompensation(opp, dna.residenceCountry);
    const required = Array.from(new Set([...opp.requiredSkills, ...opp.preferredSkills]));
    const matchedSkills = required.filter((s) => userSkills.has(s.trim().toLowerCase()));
    const missingSkills = required.filter((s) => !userSkills.has(s.trim().toLowerCase()));

    return {
      opportunity: opp,
      match,
      eligibility,
      compensation,
      matchedSkills,
      missingSkills,
      daysRemaining: daysUntilDeadline(opp.deadline, nowDate),
    };
  });

  let highestMatchId: string | null = null;
  let topScore = -1;
  for (const col of columns) {
    if (col.match.score > topScore) {
      topScore = col.match.score;
      highestMatchId = col.opportunity.id;
    }
  }

  let bestEligibilityId: string | null = null;
  let bestEligRank = -1;
  for (const col of columns) {
    const rank =
      (col.eligibility.overall === 'eligible'
        ? 100
        : col.eligibility.overall === 'needs-verification'
          ? 50
          : 0) + col.eligibility.counts.cumple;
    if (rank > bestEligRank) {
      bestEligRank = rank;
      bestEligibilityId = col.opportunity.id;
    }
  }

  return {
    columns,
    highestMatchId,
    bestEligibilityId,
  };
}
