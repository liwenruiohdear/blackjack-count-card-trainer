import { describe, expect, it } from 'vitest';
import {
  computeFlooredTrueCount,
  computeObservableCountState,
  estimateRemainingDecksHalfStep,
  gradeCountCheckpoint,
  hiLoValue,
} from '../counting.ts';
import { buildOrderedDeck, createCard, createRiggedShoe } from '../shoe.ts';

describe('Hi-Lo observable counting engine', () => {
  it('assigns exact Hi-Lo tags and balances a full 52-card deck to 0', () => {
    const deck = buildOrderedDeck(0, true);
    const sum = deck.reduce((acc, c) => acc + hiLoValue(c.rank), 0);
    expect(sum).toBe(0);

    expect(hiLoValue('2')).toBe(1);
    expect(hiLoValue('6')).toBe(1);
    expect(hiLoValue('7')).toBe(0);
    expect(hiLoValue('9')).toBe(0);
    expect(hiLoValue('10')).toBe(-1);
    expect(hiLoValue('J')).toBe(-1);
    expect(hiLoValue('Q')).toBe(-1);
    expect(hiLoValue('K')).toBe(-1);
    expect(hiLoValue('A')).toBe(-1);
  });

  it('strictly excludes face-down burn card, dealer Hole Card, and unflipped Pitch Hole Cards', () => {
    const shoe = createRiggedShoe([], {
      decks: 2,
      burnCard: { rank: '5', suit: 'clubs' }, // faceUp: false (+1 ignored)
    });

    const onTable = [
      createCard('2', 'spades', true), // +1
      createCard('3', 'hearts', true), // +1
      createCard('4', 'diamonds', true), // +1
      createCard('K', 'spades', false), // Dealer Hole Card (-1 ignored)
      createCard('A', 'clubs', false), // Pitch Hole Card (-1 ignored)
    ];

    const snap = computeObservableCountState(shoe, onTable);
    expect(snap.runningCount).toBe(3);
    expect(snap.observedCardsCount).toBe(3);
    expect(snap.unseenCards).toBe(101);
    expect(snap.estimatedRemainingDecks).toBe(2.0);
    expect(snap.trueCount).toBe(1); // floor(3 / 2.0) = 1

    // Flipping the Hole Cards immediately updates observable RC
    const flipped = onTable.map((c) => ({ ...c, faceUp: true }));
    const snapFlipped = computeObservableCountState(shoe, flipped);
    expect(snapFlipped.runningCount).toBe(1); // 3 - 1 - 1
    expect(snapFlipped.observedCardsCount).toBe(5);
  });

  it('rounds remaining decks to 0.5 clamp 0.5 and floors True Count', () => {
    expect(estimateRemainingDecksHalfStep(104)).toBe(2);
    expect(estimateRemainingDecksHalfStep(78)).toBe(1.5);
    expect(estimateRemainingDecksHalfStep(65)).toBe(1.5);
    expect(estimateRemainingDecksHalfStep(55)).toBe(1);
    expect(estimateRemainingDecksHalfStep(12)).toBe(0.5);
    expect(estimateRemainingDecksHalfStep(0)).toBe(0.5);

    expect(computeFlooredTrueCount(5, 1.5)).toBe(3); // 3.33 -> 3
    expect(computeFlooredTrueCount(3.8, 1)).toBe(3);
    expect(computeFlooredTrueCount(-1, 2)).toBe(-1); // -0.5 -> -1
    expect(computeFlooredTrueCount(0, 1.5)).toBe(0);
  });

  it('grades Count Checkpoints with half-deck visual tolerance', () => {
    const actual = {
      runningCount: 5,
      observedCardsCount: 30,
      unseenCards: 74,
      estimatedRemainingDecks: 1.5,
      exactRemainingDecks: 74 / 52,
      trueCount: 3,
    };
    const exact = gradeCountCheckpoint(5, 3, actual, 1.5);
    expect(exact.rcExact).toBe(true);
    expect(exact.tcExact).toBe(true);
    expect(exact.decksExact).toBe(true);

    const near = gradeCountCheckpoint(5, 2, actual, 2.0);
    expect(near.rcExact).toBe(true);
    expect(near.tcExact).toBe(false);
    expect(near.tcWithinHalfDeckTolerance).toBe(true); // floor(5/2.0)=2
  });
});
