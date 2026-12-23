import type { Card, CountCheckpointGrade, CountSnapshot, Rank, ShoeState } from './types.ts';

/**
 * Balanced Hi-Lo card counting system:
 * 2–6 => +1, 7–9 => 0, 10/J/Q/K/A => -1.
 */
export function hiLoValue(rank: Rank): -1 | 0 | 1 {
  switch (rank) {
    case '2':
    case '3':
    case '4':
    case '5':
    case '6':
      return 1;
    case '7':
    case '8':
    case '9':
      return 0;
    case '10':
    case 'J':
    case 'Q':
    case 'K':
    case 'A':
      return -1;
  }
}

export function estimateRemainingDecksHalfStep(unseenCards: number): number {
  const exact = Math.max(0, unseenCards) / 52;
  const rounded = Math.round(exact * 2) / 2;
  return Math.max(0.5, rounded);
}

export function computeFlooredTrueCount(
  runningCount: number,
  estimatedRemainingDecks: number
): number {
  const safeDecks = Math.max(0.5, estimatedRemainingDecks);
  // Avoid -0
  const tc = Math.floor(runningCount / safeDecks);
  return tc === 0 ? 0 : tc;
}

/**
 * Observable-only count invariant:
 * Sums Hi-Lo values STRICTLY over cards with `faceUp === true` in the Discard Tray
 * and currently visible on the felt. Unflipped burn cards, dealer Hole Cards, and
 * Authentic Face-Down Pitch tablemate Hole Cards are NEVER included.
 */
export function computeObservableCountState(
  shoe: ShoeState,
  onTableCards: readonly Card[]
): CountSnapshot {
  let runningCount = 0;
  let observedCardsCount = 0;

  for (const card of shoe.discardTray) {
    if (card.faceUp) {
      runningCount += hiLoValue(card.rank);
      observedCardsCount += 1;
    }
  }

  for (const card of onTableCards) {
    if (card.faceUp) {
      runningCount += hiLoValue(card.rank);
      observedCardsCount += 1;
    }
  }

  const unseenCards = Math.max(0, shoe.totalCards - observedCardsCount);
  const exactRemainingDecks = unseenCards / 52;
  const estimatedRemainingDecks = estimateRemainingDecksHalfStep(unseenCards);
  const trueCount = computeFlooredTrueCount(runningCount, estimatedRemainingDecks);

  return {
    runningCount,
    observedCardsCount,
    unseenCards,
    estimatedRemainingDecks,
    exactRemainingDecks,
    trueCount,
  };
}

export function gradeCountCheckpoint(
  submittedRC: number,
  submittedTC: number,
  actual: CountSnapshot,
  submittedDecks?: number
): CountCheckpointGrade {
  const rcError = submittedRC - actual.runningCount;
  const tcError = submittedTC - actual.trueCount;
  const rcExact = rcError === 0;
  const tcExact = tcError === 0;

  const tcLow = computeFlooredTrueCount(
    actual.runningCount,
    Math.max(0.5, actual.estimatedRemainingDecks + 0.5)
  );
  const tcHigh = computeFlooredTrueCount(
    actual.runningCount,
    Math.max(0.5, actual.estimatedRemainingDecks - 0.5)
  );
  const minBand = Math.min(tcLow, tcHigh, actual.trueCount);
  const maxBand = Math.max(tcLow, tcHigh, actual.trueCount);
  const tcWithinHalfDeckTolerance = submittedTC >= minBand && submittedTC <= maxBand;

  const decksExact =
    submittedDecks !== undefined
      ? Math.abs(submittedDecks - actual.estimatedRemainingDecks) < 0.01
      : undefined;

  const sign = (n: number) => (n > 0 ? `+${n}` : `${n}`);
  const breakdown = `RC ${sign(actual.runningCount)} ÷ ${actual.estimatedRemainingDecks.toFixed(1)} decks left = ${(actual.runningCount / actual.estimatedRemainingDecks).toFixed(2)} → floored TC ${sign(actual.trueCount)} (${actual.observedCardsCount} observed, ${actual.unseenCards} unseen).`;

  return {
    submittedRC,
    actualRC: actual.runningCount,
    rcExact,
    rcError,
    submittedTC,
    actualTC: actual.trueCount,
    tcExact,
    tcError,
    tcWithinHalfDeckTolerance,
    submittedDecks,
    actualRemainingDecks: actual.estimatedRemainingDecks,
    decksExact,
    breakdown,
  };
}
