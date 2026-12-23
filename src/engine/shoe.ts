import type { Card, Rank, ShoeState, Suit } from './types.ts';

export const SUITS: readonly Suit[] = ['spades', 'hearts', 'diamonds', 'clubs'] as const;
export const RANKS: readonly Rank[] = [
  'A',
  '2',
  '3',
  '4',
  '5',
  '6',
  '7',
  '8',
  '9',
  '10',
  'J',
  'Q',
  'K',
] as const;

let cardIdCounter = 0;

export function createCard(rank: Rank, suit: Suit, faceUp = true): Card {
  cardIdCounter += 1;
  return {
    id: `c-${cardIdCounter}-${rank}-${suit}`,
    rank,
    suit,
    faceUp,
  };
}

export function buildOrderedDeck(deckIndex = 0, faceUp = false): Card[] {
  const deck: Card[] = [];
  for (const suit of SUITS) {
    for (const rank of RANKS) {
      deck.push({
        id: `d${deckIndex}-${rank}-${suit}-${Math.random().toString(36).slice(2, 6)}`,
        rank,
        suit,
        faceUp,
      });
    }
  }
  return deck;
}

export function shuffleCards<T>(
  items: readonly T[],
  rng: () => number = Math.random
): T[] {
  const arr = items.slice();
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function createShoe(
  decks: number,
  penetration: number,
  options: { shoeNumber?: number; burnCount?: number; rng?: () => number } = {}
): ShoeState {
  const { shoeNumber = 1, burnCount = 1, rng = Math.random } = options;
  const rawCards: Card[] = [];
  for (let d = 0; d < decks; d += 1) {
    rawCards.push(...buildOrderedDeck(d, false));
  }
  const shuffled = shuffleCards(rawCards, rng);
  const totalCards = shuffled.length;
  const clampedPen = Math.max(0.25, Math.min(0.9, penetration));
  const cutCardIndex = Math.floor(totalCards * clampedPen);

  // Burn cards go directly into the Discard Tray face-down (unobserved).
  const safeBurn = Math.max(0, Math.min(burnCount, totalCards - 10));
  const burnCards = shuffled.splice(0, safeBurn).map((c) => ({ ...c, faceUp: false }));

  return {
    decks,
    totalCards,
    cards: shuffled,
    discardTray: burnCards,
    burnCardCount: safeBurn,
    penetration: clampedPen,
    cutCardIndex,
    dealtCount: safeBurn,
    cutCardReached: safeBurn >= cutCardIndex,
    shoeNumber,
  };
}

/**
 * Helper used in tests to create a deterministic shoe where the next drawn cards
 * come out in the exact order specified by `nextCards`.
 */
export function createRiggedShoe(
  nextCards: readonly { rank: Rank; suit?: Suit }[],
  options: {
    decks?: number;
    penetration?: number;
    burnCard?: { rank: Rank; suit?: Suit };
    cutCardIndex?: number;
    shoeNumber?: number;
  } = {}
): ShoeState {
  const decks = options.decks ?? 2;
  const totalCards = decks * 52;
  const penetration = options.penetration ?? 0.62;
  const rigged = nextCards.map((spec, idx) => ({
    id: `rigged-${idx}-${spec.rank}-${spec.suit ?? 'spades'}`,
    rank: spec.rank,
    suit: spec.suit ?? SUITS[idx % 4],
    faceUp: false,
  }));

  const fillerCount = Math.max(0, totalCards - rigged.length - (options.burnCard ? 1 : 0));
  const filler: Card[] = Array.from({ length: fillerCount }, (_, idx) => ({
    id: `filler-${idx}`,
    rank: RANKS[idx % RANKS.length],
    suit: SUITS[idx % 4],
    faceUp: false,
  }));

  const burn = options.burnCard
    ? [
        {
          id: 'rigged-burn-0',
          rank: options.burnCard.rank,
          suit: options.burnCard.suit ?? 'clubs',
          faceUp: false,
        },
      ]
    : [];

  const cutCardIndex = options.cutCardIndex ?? Math.floor(totalCards * penetration);

  return {
    decks,
    totalCards,
    cards: [...rigged, ...filler],
    discardTray: burn,
    burnCardCount: burn.length,
    penetration,
    cutCardIndex,
    dealtCount: burn.length,
    cutCardReached: burn.length >= cutCardIndex,
    shoeNumber: options.shoeNumber ?? 1,
  };
}

export function drawCard(
  shoe: ShoeState,
  faceUp: boolean,
  rng: () => number = Math.random
): { card: Card; shoe: ShoeState } {
  let cards = shoe.cards;
  let discardTray = shoe.discardTray;

  // Failsafe in case an extreme round exhausts every single card behind the cut card.
  if (cards.length === 0) {
    const recycled = shuffleCards(
      discardTray.map((c) => ({ ...c, faceUp: false })),
      rng
    );
    cards = recycled;
    discardTray = [];
  }

  const [top, ...rest] = cards;
  const dealtCard: Card = { ...top, faceUp };
  const nextDealtCount = shoe.dealtCount + 1;

  return {
    card: dealtCard,
    shoe: {
      ...shoe,
      cards: rest,
      discardTray,
      dealtCount: nextDealtCount,
      cutCardReached: shoe.cutCardReached || nextDealtCount >= shoe.cutCardIndex,
    },
  };
}

export function addCardsToDiscardTray(
  shoe: ShoeState,
  cards: readonly Card[]
): ShoeState {
  if (cards.length === 0) return shoe;
  return {
    ...shoe,
    discardTray: [...shoe.discardTray, ...cards],
  };
}
