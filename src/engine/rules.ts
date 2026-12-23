import type {
  Card,
  DealerUpcard,
  HandEvaluation,
  PrimaryGameMode,
  Rank,
  RulePreset,
  RulePresetId,
} from './types.ts';

export const DEALER_UPCARDS: readonly DealerUpcard[] = [
  '2',
  '3',
  '4',
  '5',
  '6',
  '7',
  '8',
  '9',
  '10',
  'A',
] as const;

export const RULE_PRESETS: Record<RulePresetId, RulePreset> = {
  '2D_H17_NDAS': {
    id: '2D_H17_NDAS',
    gameMode: '2D',
    label: 'El Cortez Double-Deck (NDAS · <$50)',
    shortLabel: '2D H17 NDAS',
    decks: 2,
    blackjackPayout: 1.5,
    dealerHitsSoft17: true,
    doubleOnAnyTwo: true,
    doubleAfterSplit: false,
    maxSplitHands: 4,
    resplitAces: false,
    splitAcesOneCard: true,
    lateSurrender: false,
    dealerPeeks: true,
    defaultPenetration: 0.62,
    minPenetration: 0.5,
    maxPenetration: 0.75,
    baseHouseEdgePct: -0.54,
    supportsPitchMode: true,
    defaultTableMin: 15,
    defaultTableMax: 500,
    defaultSpreadCap: 6,
    heatMultiplier: 1.8,
  },
  '2D_H17_DAS': {
    id: '2D_H17_DAS',
    gameMode: '2D',
    label: 'El Cortez Double-Deck (DAS · $50+)',
    shortLabel: '2D H17 DAS',
    decks: 2,
    blackjackPayout: 1.5,
    dealerHitsSoft17: true,
    doubleOnAnyTwo: true,
    doubleAfterSplit: true,
    maxSplitHands: 4,
    resplitAces: false,
    splitAcesOneCard: true,
    lateSurrender: false,
    dealerPeeks: true,
    defaultPenetration: 0.62,
    minPenetration: 0.5,
    maxPenetration: 0.75,
    baseHouseEdgePct: -0.4,
    supportsPitchMode: true,
    defaultTableMin: 50,
    defaultTableMax: 1000,
    defaultSpreadCap: 6,
    heatMultiplier: 1.8,
  },
  '6D_H17_DAS': {
    id: '6D_H17_DAS',
    gameMode: '6D',
    label: 'El Cortez 6-Deck Shoe (DAS)',
    shortLabel: '6D H17 DAS',
    decks: 6,
    blackjackPayout: 1.5,
    dealerHitsSoft17: true,
    doubleOnAnyTwo: true,
    doubleAfterSplit: true,
    maxSplitHands: 4,
    resplitAces: false,
    splitAcesOneCard: true,
    lateSurrender: false,
    dealerPeeks: true,
    defaultPenetration: 0.75,
    minPenetration: 0.6,
    maxPenetration: 0.85,
    baseHouseEdgePct: -0.62,
    supportsPitchMode: false,
    defaultTableMin: 15,
    defaultTableMax: 500,
    defaultSpreadCap: 10,
    heatMultiplier: 1.0,
  },
};

export const RULE_PRESET_IDS: readonly RulePresetId[] = [
  '2D_H17_NDAS',
  '2D_H17_DAS',
  '6D_H17_DAS',
] as const;

export function getRulePreset(gameMode: PrimaryGameMode, dasOn2D: boolean): RulePreset {
  if (gameMode === '6D') return RULE_PRESETS['6D_H17_DAS'];
  return dasOn2D ? RULE_PRESETS['2D_H17_DAS'] : RULE_PRESETS['2D_H17_NDAS'];
}

export function cardNumericValue(rank: Rank): number {
  if (rank === 'A') return 11;
  if (rank === 'K' || rank === 'Q' || rank === 'J' || rank === '10') return 10;
  return Number(rank);
}

export function dealerUpcardKey(rank: Rank): DealerUpcard {
  if (rank === 'K' || rank === 'Q' || rank === 'J' || rank === '10') return '10';
  return rank;
}

export function evaluateHand(
  cards: readonly Card[],
  options: { isSplitHand?: boolean } = {}
): HandEvaluation {
  let sum = 0;
  let aces = 0;

  for (const card of cards) {
    if (card.rank === 'A') {
      aces += 1;
      sum += 11;
    } else {
      sum += cardNumericValue(card.rank);
    }
  }

  let softAces = aces;
  while (sum > 21 && softAces > 0) {
    sum -= 10;
    softAces -= 1;
  }

  const hardTotal = cards.reduce(
    (acc, card) => acc + (card.rank === 'A' ? 1 : cardNumericValue(card.rank)),
    0
  );

  const isPair =
    cards.length === 2 &&
    cardNumericValue(cards[0].rank) === cardNumericValue(cards[1].rank);

  const pairRankKey = isPair ? dealerUpcardKey(cards[0].rank) : null;
  const isBlackjack =
    cards.length === 2 && sum === 21 && !options.isSplitHand;

  return {
    total: sum,
    hardTotal,
    isSoft: softAces > 0 && sum <= 21,
    isBust: sum > 21,
    isBlackjack,
    isPair,
    pairRankKey,
  };
}

export function canDoubleHand(
  cards: readonly Card[],
  rulePreset: RulePreset,
  options: { isSplitHand: boolean; isSplitAce: boolean }
): boolean {
  if (options.isSplitAce) return false;
  if (cards.length !== 2) return false;
  if (options.isSplitHand && !rulePreset.doubleAfterSplit) return false;
  return true;
}

export function canSplitHand(
  cards: readonly Card[],
  rulePreset: RulePreset,
  options: { currentHandCount: number; isSplitAce: boolean }
): boolean {
  if (cards.length !== 2) return false;
  if (options.currentHandCount >= rulePreset.maxSplitHands) return false;
  if (options.isSplitAce && !rulePreset.resplitAces) return false;
  const v0 = cardNumericValue(cards[0].rank);
  const v1 = cardNumericValue(cards[1].rank);
  return v0 === v1;
}

export function formatHandSummary(
  cards: readonly Card[],
  options: { isSplitHand?: boolean } = {}
): string {
  const ev = evaluateHand(cards, options);
  if (ev.isBlackjack) return 'Blackjack';
  if (ev.isBust) return `${ev.total} (Bust)`;
  if (ev.isSoft) return `Soft ${ev.total}`;
  return `${ev.total}`;
}

export function formatCardsLabel(cards: readonly Card[]): string {
  return cards.map((c) => c.rank).join('-');
}
