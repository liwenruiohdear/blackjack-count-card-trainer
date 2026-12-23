import type {
  BankrollAnalysis,
  BetGrade,
  BetRampConfig,
  CountSnapshot,
  PitHeatResult,
  RulePreset,
} from './types.ts';

export const DEFAULT_BET_RAMP_2D: BetRampConfig = {
  mode: '2D',
  steps: [
    { minTrueCount: -99, units: 1, label: 'TC ≤ +1' },
    { minTrueCount: 2, units: 2, label: 'TC +2' },
    { minTrueCount: 3, units: 4, label: 'TC +3' },
    { minTrueCount: 4, units: 6, label: 'TC ≥ +4' },
  ],
};

export const DEFAULT_BET_RAMP_6D: BetRampConfig = {
  mode: '6D',
  steps: [
    { minTrueCount: -99, units: 1, label: 'TC ≤ +1' },
    { minTrueCount: 2, units: 2, label: 'TC +2' },
    { minTrueCount: 3, units: 4, label: 'TC +3' },
    { minTrueCount: 4, units: 7, label: 'TC +4' },
    { minTrueCount: 5, units: 10, label: 'TC ≥ +5' },
  ],
};

export function getSuggestedUnits(trueCount: number, ramp: BetRampConfig): number {
  const sorted = [...ramp.steps].sort((a, b) => a.minTrueCount - b.minTrueCount);
  let chosen = sorted[0]?.units ?? 1;
  for (const step of sorted) {
    if (trueCount >= step.minTrueCount) {
      chosen = step.units;
    }
  }
  return Math.max(1, chosen);
}

export function getSuggestedBet(
  trueCount: number,
  ramp: BetRampConfig,
  baseUnit: number,
  tableMin = baseUnit,
  tableMax = 500
): { units: number; dollars: number } {
  const units = getSuggestedUnits(trueCount, ramp);
  const raw = units * baseUnit;
  const clamped = Math.max(tableMin, Math.min(tableMax, raw));
  return {
    units: clamped / baseUnit,
    dollars: clamped,
  };
}

export function getPlayerEdgePct(rulePreset: RulePreset, trueCount: number): number {
  return Number((rulePreset.baseHouseEdgePct + 0.5 * trueCount).toFixed(2));
}

export function computeHandEV(wager: number, playerEdgePct: number): number {
  return wager * (playerEdgePct / 100);
}

function formatSign(n: number): string {
  return n > 0 ? `+${n}` : `${n}`;
}

export function gradePreDealBet(
  placedBet: number,
  countSnapshot: CountSnapshot,
  rulePreset: RulePreset,
  ramp: BetRampConfig,
  baseUnit: number
): BetGrade {
  const tableMin = Math.min(baseUnit, rulePreset.defaultTableMin);
  const tableMax = Math.max(rulePreset.defaultTableMax, baseUnit * 20);
  const suggested = getSuggestedBet(
    countSnapshot.trueCount,
    ramp,
    baseUnit,
    tableMin,
    tableMax
  );
  const playerEdgePct = getPlayerEdgePct(rulePreset, countSnapshot.trueCount);
  const handEV = computeHandEV(placedBet, playerEdgePct);
  const placedUnits = placedBet / baseUnit;
  const unitDeviation = Math.abs(placedUnits - suggested.units);
  const exactMatch = Math.abs(placedBet - suggested.dollars) < 0.01;

  const message = exactMatch
    ? `Optimal bet: $${placedBet} (${suggested.units}u) at TC ${formatSign(countSnapshot.trueCount)}.`
    : `Bet $${placedBet} — Ramp suggests $${suggested.dollars} (${suggested.units}u) at TC ${formatSign(countSnapshot.trueCount)} (RC ${formatSign(countSnapshot.runningCount)} / ~${countSnapshot.estimatedRemainingDecks.toFixed(1)} decks left).`;

  return {
    placedBet,
    suggestedBet: suggested.dollars,
    suggestedUnits: suggested.units,
    placedUnits,
    trueCountAtBet: countSnapshot.trueCount,
    runningCountAtBet: countSnapshot.runningCount,
    estimatedDecksAtBet: countSnapshot.estimatedRemainingDecks,
    playerEdgePct,
    handEV,
    exactMatch,
    unitDeviation,
    message,
  };
}

/**
 * Standard approximate True Count frequency distributions for 2D (~62% pen) & 6D (~75% pen)
 * used to estimate hourly EV, average wager, and Risk of Ruin.
 */
const TC_DISTRIBUTION_2D: readonly [number, number][] = [
  [-3, 0.09],
  [-2, 0.11],
  [-1, 0.17],
  [0, 0.25],
  [1, 0.14],
  [2, 0.09],
  [3, 0.06],
  [4, 0.05],
  [5, 0.04],
];

const TC_DISTRIBUTION_6D: readonly [number, number][] = [
  [-3, 0.07],
  [-2, 0.1],
  [-1, 0.16],
  [0, 0.3],
  [1, 0.16],
  [2, 0.09],
  [3, 0.05],
  [4, 0.04],
  [5, 0.03],
];

export function computeBankrollAnalysis(
  bankroll: number,
  baseUnit: number,
  ramp: BetRampConfig,
  rulePreset: RulePreset,
  roundsPerHour = 85
): BankrollAnalysis {
  const dist = rulePreset.decks === 2 ? TC_DISTRIBUTION_2D : TC_DISTRIBUTION_6D;
  const unitsList = ramp.steps.map((s) => s.units);
  const minUnits = Math.min(...unitsList);
  const maxUnits = Math.max(...unitsList);
  const minBet = minUnits * baseUnit;
  const maxBet = maxUnits * baseUnit;
  const spreadRatio = maxUnits / Math.max(1, minUnits);

  let avgBet = 0;
  let avgEvPerHand = 0;
  let varPerHand = 0;
  // Standard blackjack variance per hand is ~1.33 * wager^2
  const bjVarianceFactor = 1.33;

  for (const [tc, freq] of dist) {
    const units = getSuggestedUnits(tc, ramp);
    const wager = units * baseUnit;
    const edge = getPlayerEdgePct(rulePreset, tc) / 100;
    avgBet += wager * freq;
    avgEvPerHand += wager * edge * freq;
    varPerHand += bjVarianceFactor * wager * wager * freq;
  }

  const averageEdgePct = avgBet > 0 ? (avgEvPerHand / avgBet) * 100 : rulePreset.baseHouseEdgePct;
  const hourlyEV = avgEvPerHand * roundsPerHour;
  const maxBetPctOfBankroll = bankroll > 0 ? (maxBet / bankroll) * 100 : 100;

  let riskOfRuinPct: number;
  if (avgEvPerHand <= 0 || bankroll <= 0) {
    riskOfRuinPct = 100;
  } else {
    // Classic continuous-approximation Risk of Ruin: exp(-2 * EV * Bankroll / Variance)
    const exponent = (-2 * avgEvPerHand * bankroll) / varPerHand;
    riskOfRuinPct = Math.min(100, Math.max(0.01, Math.exp(exponent) * 100));
  }

  // Rough full-Kelly unit suggestion using 1% edge at TC +2/+3
  const kellyRecommendedUnit = Math.max(
    5,
    Math.floor((bankroll * 0.0075) / (Math.max(1, spreadRatio) / 2) / 5) * 5
  );

  const warnings: string[] = [];
  if (maxBetPctOfBankroll > 2) {
    warnings.push(
      `Max bet ($${maxBet}) is ${maxBetPctOfBankroll.toFixed(1)}% of your bankroll — consider keeping it at or below 2%.`
    );
  }
  if (riskOfRuinPct > 5) {
    warnings.push(
      avgEvPerHand <= 0
        ? `Current spread yields negative EV (${averageEdgePct.toFixed(2)}%) — Risk of Ruin is 100% long-term.`
        : `Estimated Risk of Ruin (${riskOfRuinPct.toFixed(1)}%) exceeds the recommended 5% threshold.`
    );
  }
  if (spreadRatio > rulePreset.defaultSpreadCap) {
    warnings.push(
      `Spread 1–${spreadRatio} exceeds El Cortez's typical ${rulePreset.decks}D heat cap (1–${rulePreset.defaultSpreadCap}).`
    );
  }

  return {
    bankroll,
    baseUnit,
    bankrollInUnits: baseUnit > 0 ? bankroll / baseUnit : 0,
    minBet,
    maxBet,
    spreadRatio,
    averageWager: avgBet,
    averageEdgePct,
    hourlyEV,
    roundsPerHour,
    maxBetPctOfBankroll,
    riskOfRuinPct,
    kellyRecommendedUnit,
    warnings,
  };
}

export function evaluatePitHeat(
  currentHeat: number,
  params: {
    rulePreset: RulePreset;
    placedBet: number;
    previousBet: number;
    baseUnit: number;
    trueCount: number;
    lastRoundLost: boolean;
    tookInsurance?: boolean;
  }
): PitHeatResult {
  const {
    rulePreset,
    placedBet,
    previousBet,
    baseUnit,
    trueCount,
    lastRoundLost,
    tookInsurance = false,
  } = params;

  const mult = rulePreset.heatMultiplier;
  let delta = 0;
  const reasons: string[] = [];

  const spreadUnits = placedBet / Math.max(1, baseUnit);
  const jumpRatio = previousBet > 0 ? placedBet / previousBet : 1;

  if (jumpRatio >= 4 && placedBet > baseUnit) {
    delta += 14 * mult;
    reasons.push(
      `Jumped wager from $${previousBet} to $${placedBet} (${jumpRatio.toFixed(1)}x) on ${rulePreset.shortLabel}`
    );
  } else if (jumpRatio >= 2 && placedBet >= baseUnit * 3) {
    delta += 5 * mult;
    reasons.push(`Rapid bet ramp increase ($${previousBet} → $${placedBet})`);
  }

  if (spreadUnits > rulePreset.defaultSpreadCap) {
    delta += 12 * mult;
    reasons.push(
      `Spreading 1–${spreadUnits.toFixed(0)} exceeds ${rulePreset.decks}D El Cortez limit (1–${rulePreset.defaultSpreadCap})`
    );
  }

  if (lastRoundLost && placedBet > previousBet && trueCount >= 2) {
    delta += 7 * mult;
    reasons.push(
      `Raised bet after a loss into TC +${trueCount} (classic counter tell)`
    );
  }

  if (tookInsurance) {
    delta += 8 * mult;
    reasons.push(
      trueCount >= 3
        ? `Bought Insurance at TC +${trueCount} (high pit scrutiny trigger)`
        : 'Bought Insurance while ramping wagers'
    );
  }

  if (reasons.length === 0) {
    if (spreadUnits <= 1.05) {
      delta = -4;
    } else if (spreadUnits <= 2.1) {
      delta = -1.5;
    }
  }

  const nextHeat = Math.max(0, Math.min(100, Number((currentHeat + delta).toFixed(1))));
  const triggeredBackOff = nextHeat >= 100 && currentHeat < 100;

  return {
    heat: nextHeat,
    delta,
    reasons,
    triggeredBackOff,
  };
}
