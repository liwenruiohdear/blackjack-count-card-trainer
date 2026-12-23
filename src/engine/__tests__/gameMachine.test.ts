import { describe, expect, it } from 'vitest';
import {
  applyPlayerAction,
  createTableState,
  dealRound,
  DEFAULT_TABLE_CONFIG,
  finishRoundToNextBet,
  getLiveCountSnapshot,
  resolveInsurance,
  startDealRound,
  stepDeal,
  stepDealer,
  stepTablemate,
  updateSeatLayout,
} from '../gameMachine.ts';
import { createRiggedShoe } from '../shoe.ts';
import type { TableConfig } from '../types.ts';

function baseConfig(overrides: Partial<TableConfig> = {}): TableConfig {
  return {
    ...DEFAULT_TABLE_CONFIG,
    totalSeats: 1,
    playerSeatIndex: 0,
    pitHeatEnabled: false,
    ...overrides,
  };
}

describe('Blackjack game state machine', () => {
  it('pays 3:2 on natural Blackjack when dealer does not have Blackjack', () => {
    const cfg = baseConfig({ baseUnit: 20 });
    const shoe = createRiggedShoe([
      { rank: 'A' }, // Player 1
      { rank: '9' }, // Dealer up
      { rank: 'K' }, // Player 2 -> Natural BJ
      { rank: '8' }, // Dealer hole -> 17
    ]);
    let state = createTableState(cfg, { shoe });
    state = { ...state, currentBet: 20 };
    state = dealRound(state, cfg);
    expect(state.phase).toBe('DEALER_TURN'); // Player BJ auto-finished
    state = stepDealer(state, cfg); // Reveal hole card
    state = stepDealer(state, cfg); // Settle
    expect(state.phase).toBe('SETTLEMENT');
    expect(state.playerHands[0].outcome).toBe('BLACKJACK');
    expect(state.playerHands[0].payoutDelta).toBe(30); // 3:2 of 20
    expect(state.bankroll).toBe(cfg.bankroll + 30);
  });

  it('prompts Insurance on dealer Ace, grades TAKE as mistake, and pays 2:1 on dealer BJ', () => {
    const cfg = baseConfig({ baseUnit: 20 });
    const shoe = createRiggedShoe([
      { rank: '10' }, // Player 1
      { rank: 'A' }, // Dealer up
      { rank: '8' }, // Player 2 (18)
      { rank: 'K' }, // Dealer hole (BJ)
    ]);
    let state = createTableState(cfg, { shoe });
    state = { ...state, currentBet: 20 };
    state = dealRound(state, cfg);
    expect(state.phase).toBe('INSURANCE');
    state = resolveInsurance(state, 'TAKE', cfg);
    expect(state.pendingRoundInsuranceError?.isCorrect).toBe(false);
    expect(state.phase).toBe('SETTLEMENT');
    // Hand lost (-20), insurance won (+20 net profit on $10 insurance bet) => break even!
    expect(state.lastRoundSummary?.netDelta).toBe(0);
    expect(state.bankroll).toBe(cfg.bankroll);
  });

  it('enforces NRSA 1-card split Aces and pays split-Ace 21 as 1:1 (not 3:2)', () => {
    const cfg = baseConfig({ baseUnit: 20 });
    const shoe = createRiggedShoe([
      { rank: 'A' }, // Player 1
      { rank: '7' }, // Dealer up
      { rank: 'A' }, // Player 2 -> Pair of Aces
      { rank: '10' }, // Dealer hole -> 17
      { rank: 'K' }, // Split hand 1 draws K -> 21 (NOT BJ, 1:1)
      { rank: '9' }, // Split hand 2 draws 9 -> 20
    ]);
    let state = createTableState(cfg, { shoe });
    state = { ...state, currentBet: 20 };
    state = dealRound(state, cfg);
    expect(state.phase).toBe('PLAYER_TURN');
    state = applyPlayerAction(state, 'SPLIT', cfg);
    // Split Aces get exactly 1 card each and immediately advance to dealer!
    expect(state.playerHands).toHaveLength(2);
    expect(state.playerHands[0].isSplitAce).toBe(true);
    expect(state.playerHands[0].finished).toBe(true);
    expect(state.playerHands[1].finished).toBe(true);
    expect(state.phase).toBe('DEALER_TURN');
    state = stepDealer(state, cfg); // Reveal hole
    state = stepDealer(state, cfg); // Settle (17 stands)
    expect(state.playerHands[0].outcome).toBe('WIN');
    expect(state.playerHands[0].payoutDelta).toBe(20); // 1:1, NOT 30
    expect(state.playerHands[1].outcome).toBe('WIN');
    expect(state.playerHands[1].payoutDelta).toBe(20);
  });

  it('enforces H17: dealer hits soft 17 (A-6) and stands on hard 17', () => {
    const cfg = baseConfig({ baseUnit: 20 });
    const shoe = createRiggedShoe([
      { rank: '10' }, // Player 1
      { rank: 'A' }, // Dealer up (non-BJ peek check passes)
      { rank: '10' }, // Player 2 -> 20
      { rank: '6' }, // Dealer hole -> Soft 17!
      { rank: '5' }, // Dealer hits A-6 -> 12
      { rank: '5' }, // Dealer hits -> hard 17 (stands)
    ]);
    let state = createTableState(cfg, { shoe });
    state = { ...state, currentBet: 20 };
    state = dealRound(state, cfg);
    state = resolveInsurance(state, 'DECLINE', cfg);
    state = applyPlayerAction(state, 'STAND', cfg);
    state = stepDealer(state, cfg); // Flip hole -> A,6
    state = stepDealer(state, cfg); // Must hit soft 17 -> +5 (12)
    expect(state.dealerHand).toHaveLength(3);
    state = stepDealer(state, cfg); // Hit -> +5 (hard 17)
    expect(state.dealerHand).toHaveLength(4);
    state = stepDealer(state, cfg); // Stands hard 17 -> settle
    expect(state.phase).toBe('SETTLEMENT');
    expect(state.playerHands[0].outcome).toBe('WIN');
  });

  it('supports resplitting up to 4 hands total and blocks a 5th split', () => {
    const cfg = baseConfig({ baseUnit: 15 });
    const shoe = createRiggedShoe([
      { rank: '8' }, // Player 1
      { rank: '6' }, // Dealer up
      { rank: '8' }, // Player 2
      { rank: '10' }, // Dealer hole
      { rank: '8' }, // Split 1 draw (8,8) -> resplit #2
      { rank: '8' }, // Split 2 draw
      { rank: '8' }, // Resplit draw A (8,8) -> resplit #3 (4 hands total!)
      { rank: '10' }, // Resplit draw B
      { rank: '8' }, // Draw to hand 1 -> 8,8 but at 4-hand cap!
      { rank: '10' },
    ]);
    let state = createTableState(cfg, { shoe });
    state = { ...state, currentBet: 15 };
    state = dealRound(state, cfg);
    state = applyPlayerAction(state, 'SPLIT', cfg); // 2 hands
    state = applyPlayerAction(state, 'SPLIT', cfg); // 3 hands
    state = applyPlayerAction(state, 'SPLIT', cfg); // 4 hands
    expect(state.playerHands).toHaveLength(4);
    const before = state.playerHands.length;
    state = applyPlayerAction(state, 'SPLIT', cfg); // Should be rejected at cap
    expect(state.playerHands).toHaveLength(before);
  });

  it('hides Pitch Game tablemate Hole Cards from Running Count until flipped', () => {
    const cfg = baseConfig({
      gameMode: '2D',
      dasOn2D: false,
      authenticPitchMode: true,
      totalSeats: 2,
      playerSeatIndex: 1,
    });
    const shoe = createRiggedShoe([
      { rank: '10' }, // Seat 1 c1 (faceDown -> ignored!)
      { rank: '2' }, // Player c1 (+1)
      { rank: '7' }, // Dealer up (0)
      { rank: '10' }, // Seat 1 c2 (faceDown -> ignored! Seat 1 has 20)
      { rank: '3' }, // Player c2 (+1)
      { rank: '10' }, // Dealer hole (faceDown -> ignored! Dealer has 17)
    ]);
    let state = createTableState(cfg, { shoe });
    state = { ...state, currentBet: 15 };
    state = dealRound(state, cfg);
    // Visible cards only: Player (2,3) = +2, Dealer up (7) = 0 => RC +2
    expect(getLiveCountSnapshot(state).runningCount).toBe(2);
    expect(state.tablemates[0].hands[0].cards.every((c) => !c.faceUp)).toBe(true);

    // Seat 1 stands on 20 — cards stay tucked face-down!
    state = stepTablemate(state);
    expect(getLiveCountSnapshot(state).runningCount).toBe(2);
    expect(state.phase).toBe('PLAYER_TURN');

    // Player stands, dealer reveals 10 (-1 -> RC +1) and settles, flipping Seat 1 (10,10 -> -2 => RC -1)
    state = applyPlayerAction(state, 'STAND', cfg);
    state = stepDealer(state, cfg); // Reveal dealer hole 10
    expect(getLiveCountSnapshot(state).runningCount).toBe(1);
    state = stepDealer(state, cfg); // Settle & flip tucked Seat 1 10,10
    expect(state.phase).toBe('SETTLEMENT');
    expect(getLiveCountSnapshot(state).runningCount).toBe(-1);
  });

  it('deals cards one-by-one in clockwise casino order and updates Running Count incrementally', () => {
    const cfg = baseConfig({
      totalSeats: 3,
      playerSeatIndex: 1, // Middle seat
    });
    const shoe = createRiggedShoe([
      { rank: '2' }, // Pass 1: Seat 1 (+1)
      { rank: '5' }, // Pass 1: Player (+1 -> +2)
      { rank: 'K' }, // Pass 1: Seat 3 (-1 -> +1)
      { rank: '6' }, // Pass 1: Dealer up (+1 -> +2)
      { rank: '3' }, // Pass 2: Seat 1 (+1 -> +3)
      { rank: '10' }, // Pass 2: Player (-1 -> +2)
      { rank: '9' }, // Pass 2: Seat 3 (0 -> +2)
      { rank: 'A' }, // Pass 2: Dealer Hole Card (face-down -> stays +2!)
    ]);

    let state = createTableState(cfg, { shoe });
    state = { ...state, currentBet: 15 };
    state = startDealRound(state, cfg);
    expect(state.phase).toBe('DEALING');
    expect(state.dealQueue).toHaveLength(8);
    expect(getLiveCountSnapshot(state).runningCount).toBe(0);

    const observedRCs: number[] = [];
    while (state.phase === 'DEALING') {
      state = stepDeal(state, cfg);
      observedRCs.push(getLiveCountSnapshot(state).runningCount);
    }

    expect(observedRCs).toEqual([1, 2, 1, 2, 3, 2, 2, 2]);
    expect(state.phase).toBe('TABLEMATES_BEFORE');
    expect(state.tablemates[0].seatIndex).toBe(0);
    expect(state.tablemates[1].seatIndex).toBe(2);
  });

  it('allows configuring total seats (1–7) and sitting at First Base or Third Base', () => {
    const cfgFirst = baseConfig({ totalSeats: 4, playerSeatIndex: 0 });
    const shoeFirst = createRiggedShoe([
      { rank: '10' }, // Player (Seat 1)
      { rank: '10' }, // Seat 2
      { rank: '10' }, // Seat 3
      { rank: '10' }, // Seat 4
      { rank: '7' }, // Dealer up
      { rank: '9' }, // Player 19
      { rank: '10' }, // Seat 2 20
      { rank: '10' }, // Seat 3 20
      { rank: '10' }, // Seat 4 20
      { rank: '10' }, // Dealer 17
    ]);
    let s1 = createTableState(cfgFirst, { shoe: shoeFirst });
    s1 = { ...s1, currentBet: 15 };
    s1 = dealRound(s1, cfgFirst);
    // Sitting at Seat 1 (First Base) skips TABLEMATES_BEFORE and goes straight to PLAYER_TURN
    expect(s1.phase).toBe('PLAYER_TURN');
    expect(s1.tablemates.every((t) => t.position === 'after')).toBe(true);

    // Move to Third Base (Seat 4) via updateSeatLayout during BETTING
    let s2 = createTableState(cfgFirst);
    s2 = updateSeatLayout(s2, 6, 5);
    expect(s2.totalSeats).toBe(6);
    expect(s2.playerSeatIndex).toBe(5);
    expect(s2.tablemates).toHaveLength(5);
    expect(s2.tablemates.every((t) => t.position === 'before')).toBe(true);
  });

  it('finishes the current round when Cut Card is reached before shuffling on next round', () => {
    const cfg = baseConfig({ baseUnit: 15 });
    const shoe = createRiggedShoe(
      [
        { rank: '10' },
        { rank: '7' },
        { rank: '10' },
        { rank: '10' },
      ],
      { cutCardIndex: 2 } // Cut card hit right during deal
    );
    let state = createTableState(cfg, { shoe });
    state = { ...state, currentBet: 15 };
    state = dealRound(state, cfg);
    expect(state.phase).toBe('PLAYER_TURN');
    expect(state.shoe.cutCardReached).toBe(true);
    state = applyPlayerAction(state, 'STAND', cfg);
    state = stepDealer(state, cfg);
    state = stepDealer(state, cfg);
    expect(state.phase).toBe('SETTLEMENT');
    const res = finishRoundToNextBet(state, cfg);
    expect(res.shuffled).toBe(true);
    expect(res.state.shoe.shoeNumber).toBe(2);
    expect(getLiveCountSnapshot(res.state).runningCount).toBe(0);
  });
});
