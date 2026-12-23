import {
  estimateStrategyErrorEvCost,
  getBasicStrategyDecision,
  getInsuranceRecommendation,
  INSURANCE_ERROR_EV_COST_UNITS,
} from './basicStrategy.ts';
import { computeObservableCountState, gradeCountCheckpoint } from './counting.ts';
import {
  DEFAULT_BET_RAMP_2D,
  DEFAULT_BET_RAMP_6D,
  evaluatePitHeat,
  gradePreDealBet,
} from './betting.ts';
import {
  canDoubleHand,
  canSplitHand,
  cardNumericValue,
  dealerUpcardKey,
  evaluateHand,
  formatCardsLabel,
  getRulePreset,
} from './rules.ts';
import { addCardsToDiscardTray, createShoe, drawCard } from './shoe.ts';
import type {
  BetRampConfig,
  Card,
  CountSnapshot,
  DealStep,
  FeedbackBanner,
  HandOutcome,
  InsuranceActionLog,
  InsuranceDecision,
  PlayerAction,
  PlayerHandState,
  RulePreset,
  ShoeAuditState,
  ShoeState,
  StrategyActionLog,
  TableConfig,
  TablemateSeat,
  TableState,
} from './types.ts';

export const DEFAULT_TABLE_CONFIG: TableConfig = {
  gameMode: '2D',
  dasOn2D: false,
  authenticPitchMode: false,
  penetration2D: 0.62,
  penetration6D: 0.75,
  totalSeats: 5,
  playerSeatIndex: 2,
  dealSpeed: 'normal',
  coachingMode: 'practice',
  checkpointInterval: 3,
  baseUnit: 15,
  bankroll: 5000,
  pitHeatEnabled: true,
  fourColorDeck: false,
  betRamp2D: DEFAULT_BET_RAMP_2D,
  betRamp6D: DEFAULT_BET_RAMP_6D,
};

let seqCounter = 0;
function nextId(prefix: string): string {
  seqCounter += 1;
  return `${prefix}-${Date.now()}-${seqCounter}`;
}

export function clampSeatSettings(
  totalSeats: number,
  playerSeatIndex: number
): { totalSeats: number; playerSeatIndex: number } {
  const safeTotal = Math.max(1, Math.min(7, Math.round(totalSeats)));
  const safePlayer = Math.max(0, Math.min(safeTotal - 1, Math.round(playerSeatIndex)));
  return { totalSeats: safeTotal, playerSeatIndex: safePlayer };
}

export function getActiveBetRamp(config: TableConfig): BetRampConfig {
  return config.gameMode === '6D' ? config.betRamp6D : config.betRamp2D;
}

export function getActivePenetration(config: TableConfig): number {
  return config.gameMode === '6D' ? config.penetration6D : config.penetration2D;
}

function createEmptyShoeAudit(shoeNumber: number, rulePreset: RulePreset): ShoeAuditState {
  return {
    shoeNumber,
    rulePresetId: rulePreset.id,
    roundsPlayed: 0,
    strategyCorrect: 0,
    strategyTotal: 0,
    insuranceCorrect: 0,
    insuranceTotal: 0,
    betsCorrect: 0,
    betsTotal: 0,
    totalUnitDeviation: 0,
    checkpoints: [],
    netPnL: 0,
    cumulativeEV: 0,
    evLostToMistakes: 0,
    peakHeat: 0,
    mistakes: [],
    insuranceMistakes: [],
  };
}

function buildTablemates(totalSeats: number, playerSeatIndex: number): TablemateSeat[] {
  const { totalSeats: safeTotal, playerSeatIndex: safePlayer } = clampSeatSettings(
    totalSeats,
    playerSeatIndex
  );
  const seats: TablemateSeat[] = [];
  for (let i = 0; i < safeTotal; i += 1) {
    if (i === safePlayer) continue;
    const position: 'before' | 'after' = i < safePlayer ? 'before' : 'after';
    seats.push({
      seatIndex: i,
      position,
      label: `Seat ${i + 1}`,
      hands: [],
      activeHandIndex: 0,
    });
  }
  return seats;
}

export function collectOnTableCards(state: {
  tablemates: readonly TablemateSeat[];
  playerHands: readonly PlayerHandState[];
  dealerHand: readonly Card[];
}): Card[] {
  const all: Card[] = [];
  for (const seat of state.tablemates) {
    for (const hand of seat.hands) {
      all.push(...hand.cards);
    }
  }
  for (const hand of state.playerHands) {
    all.push(...hand.cards);
  }
  all.push(...state.dealerHand);
  return all;
}

export function getLiveCountSnapshot(state: TableState): CountSnapshot {
  return computeObservableCountState(state.shoe, collectOnTableCards(state));
}

export function createTableState(
  config: TableConfig,
  options: { shoe?: ShoeState; rng?: () => number; shoeNumber?: number } = {}
): TableState {
  const rulePreset = getRulePreset(config.gameMode, config.dasOn2D);
  const penetration = getActivePenetration(config);
  const shoeNumber = options.shoeNumber ?? options.shoe?.shoeNumber ?? 1;
  const shoe =
    options.shoe ??
    createShoe(rulePreset.decks, penetration, {
      shoeNumber,
      burnCount: 1,
      rng: options.rng,
    });
  const { totalSeats, playerSeatIndex } = clampSeatSettings(
    config.totalSeats,
    config.playerSeatIndex
  );

  return {
    phase: 'BETTING',
    shoe,
    rulePreset,
    authenticPitchMode: rulePreset.supportsPitchMode && config.authenticPitchMode,
    totalSeats,
    playerSeatIndex,
    dealQueue: [],
    tablemates: buildTablemates(totalSeats, playerSeatIndex),
    playerHands: [],
    activeHandIndex: 0,
    dealerHand: [],
    dealerHoleRevealed: false,
    currentBet: config.baseUnit,
    lastBet: config.baseUnit,
    insuranceBet: 0,
    insuranceDecision: null,
    insurancePromptIsEvenMoney: false,
    playerHadNaturalBJ: false,
    roundNumberInShoe: 0,
    totalRoundsPlayed: 0,
    roundsSinceLastCheckpoint: 0,
    bankroll: config.bankroll,
    lastRoundLost: false,
    pitHeat: 0,
    lastHeatReasons: [],
    backOffModalOpen: false,
    preDealCount: null,
    currentBetGrade: null,
    pendingRoundStrategyErrors: [],
    pendingRoundInsuranceError: null,
    activeTablemateCursor: 0,
    lastRoundSummary: null,
    checkpointDue: null,
    casinoMidCheckpointTriggered: false,
    shoeAudit: createEmptyShoeAudit(shoeNumber, rulePreset),
    pendingShuffleAfterRound: false,
    lastFeedback: null,
    previousPlacedBet: config.baseUnit,
    flatBetStreak: 0,
    peekCountThisShoe: 0,
  };
}

export function updateSeatLayout(
  state: TableState,
  totalSeats: number,
  playerSeatIndex: number
): TableState {
  if (state.phase !== 'BETTING') return state;
  const clamped = clampSeatSettings(totalSeats, playerSeatIndex);
  return {
    ...state,
    totalSeats: clamped.totalSeats,
    playerSeatIndex: clamped.playerSeatIndex,
    tablemates: buildTablemates(clamped.totalSeats, clamped.playerSeatIndex),
  };
}

export function setBet(state: TableState, amount: number, config: TableConfig): TableState {
  if (state.phase !== 'BETTING') return state;
  const minBet = Math.min(config.baseUnit, state.rulePreset.defaultTableMin);
  const maxBet = Math.max(state.rulePreset.defaultTableMax, config.baseUnit * 20);
  const clamped = Math.max(0, Math.min(maxBet, Math.round(amount)));
  // Keep 0 valid during clearing; otherwise clamp if below min isn't requested.
  return {
    ...state,
    currentBet: clamped === 0 ? 0 : Math.min(clamped, Math.max(minBet, clamped)),
  };
}

function revealAllTablemateCards(tablemates: TablemateSeat[]): TablemateSeat[] {
  return tablemates.map((seat) => ({
    ...seat,
    hands: seat.hands.map((hand) => ({
      ...hand,
      revealed: true,
      cards: hand.cards.map((c) => ({ ...c, faceUp: true })),
    })),
  }));
}

function firstTablemateIndex(
  tablemates: readonly TablemateSeat[],
  position: 'before' | 'after'
): number {
  return tablemates.findIndex((s) => s.position === position);
}

function advanceAfterPlayerTurn(state: TableState): TableState {
  const afterIdx = firstTablemateIndex(state.tablemates, 'after');
  if (afterIdx >= 0) {
    return {
      ...state,
      phase: 'TABLEMATES_AFTER',
      activeTablemateCursor: afterIdx,
    };
  }
  return {
    ...state,
    phase: 'DEALER_TURN',
    activeTablemateCursor: -1,
  };
}

function advanceAfterBeforeTablemates(state: TableState): TableState {
  // Check if player already has natural Blackjack or finished hands.
  const firstActive = state.playerHands.findIndex((h) => !h.finished);
  if (firstActive === -1) {
    return advanceAfterPlayerTurn(state);
  }
  return {
    ...state,
    phase: 'PLAYER_TURN',
    activeHandIndex: firstActive,
  };
}

export function startDealRound(
  state: TableState,
  config: TableConfig
): TableState {
  if (state.phase !== 'BETTING' || state.currentBet <= 0) return state;

  const placedBet = state.currentBet;
  const preDealCount = getLiveCountSnapshot(state);
  const ramp = getActiveBetRamp(config);
  const betGrade = gradePreDealBet(
    placedBet,
    preDealCount,
    state.rulePreset,
    ramp,
    config.baseUnit
  );

  // Pit Heat tracking
  let nextHeat = state.pitHeat;
  let lastHeatReasons: string[] = [];
  let backOffModalOpen = false;

  if (config.pitHeatEnabled) {
    const heatRes = evaluatePitHeat(state.pitHeat, {
      rulePreset: state.rulePreset,
      placedBet,
      previousBet: state.previousPlacedBet,
      baseUnit: config.baseUnit,
      trueCount: preDealCount.trueCount,
      lastRoundLost: state.lastRoundLost,
    });
    nextHeat = heatRes.heat;
    lastHeatReasons = heatRes.reasons;
    backOffModalOpen = heatRes.triggeredBackOff;
  }

  const authenticPitch = state.rulePreset.supportsPitchMode && config.authenticPitchMode;
  const { totalSeats, playerSeatIndex } = clampSeatSettings(
    config.totalSeats,
    config.playerSeatIndex
  );
  const freshSeats = buildTablemates(totalSeats, playerSeatIndex);

  const emptyTablemates: TablemateSeat[] = freshSeats.map((s) => ({
    ...s,
    hands: [
      {
        id: nextId(`tm-${s.seatIndex}`),
        cards: [],
        bet: config.baseUnit,
        doubled: false,
        isSplitHand: false,
        isSplitAce: false,
        finished: false,
        busted: false,
        revealed: !authenticPitch,
        outcome: null,
      },
    ],
    activeHandIndex: 0,
  }));

  const emptyPlayerHand: PlayerHandState = {
    id: nextId('p'),
    cards: [],
    bet: placedBet,
    doubled: false,
    isSplitHand: false,
    isSplitAce: false,
    finished: false,
    busted: false,
    outcome: null,
    payoutDelta: 0,
  };

  // Authentic two-pass live-casino deal queue:
  // Seat 1 (First Base) -> ... -> Seat N (Third Base) -> Dealer upcard (pass 0) / Hole Card (pass 1).
  const dealQueue: DealStep[] = [];
  for (let pass = 0; pass < 2; pass += 1) {
    for (let seatIdx = 0; seatIdx < totalSeats; seatIdx += 1) {
      if (seatIdx === playerSeatIndex) {
        dealQueue.push({ target: 'player', faceUp: true });
      } else {
        dealQueue.push({
          target: 'tablemate',
          seatIndex: seatIdx,
          faceUp: !authenticPitch,
        });
      }
    }
    dealQueue.push({ target: 'dealer', faceUp: pass === 0 });
  }

  let betFeedback: FeedbackBanner | null = null;
  if (config.coachingMode === 'practice' && !betGrade.exactMatch) {
    betFeedback = {
      id: nextId('fb'),
      tone: 'warning',
      title: 'Bet Ramp Notice',
      detail: betGrade.message,
    };
  }

  const updatedAudit: ShoeAuditState = {
    ...state.shoeAudit,
    betsTotal: state.shoeAudit.betsTotal + 1,
    betsCorrect: state.shoeAudit.betsCorrect + (betGrade.exactMatch ? 1 : 0),
    totalUnitDeviation: state.shoeAudit.totalUnitDeviation + betGrade.unitDeviation,
    peakHeat: Math.max(state.shoeAudit.peakHeat, nextHeat),
  };

  return {
    ...state,
    phase: 'DEALING',
    totalSeats,
    playerSeatIndex,
    dealQueue,
    authenticPitchMode: authenticPitch,
    tablemates: emptyTablemates,
    playerHands: [emptyPlayerHand],
    activeHandIndex: 0,
    dealerHand: [],
    dealerHoleRevealed: false,
    lastBet: placedBet,
    previousPlacedBet: placedBet,
    flatBetStreak: placedBet === config.baseUnit ? state.flatBetStreak + 1 : 0,
    insuranceBet: 0,
    insuranceDecision: null,
    insurancePromptIsEvenMoney: false,
    playerHadNaturalBJ: false,
    bankroll: state.bankroll - placedBet,
    preDealCount,
    currentBetGrade: betGrade,
    pendingRoundStrategyErrors: [],
    pendingRoundInsuranceError: null,
    lastRoundSummary: null,
    checkpointDue: null,
    lastFeedback: betFeedback,
    pitHeat: nextHeat,
    lastHeatReasons,
    backOffModalOpen,
    shoeAudit: updatedAudit,
    pendingShuffleAfterRound: state.shoe.cutCardReached,
  };
}

export function stepDeal(
  state: TableState,
  config: TableConfig,
  rng: () => number = Math.random
): TableState {
  if (state.phase !== 'DEALING' || state.dealQueue.length === 0) return state;

  const [step, ...restQueue] = state.dealQueue;
  const drawn = drawCard(state.shoe, step.faceUp, rng);
  const nextShoe = drawn.shoe;
  const cutReached = state.pendingShuffleAfterRound || nextShoe.cutCardReached;

  let nextTablemates = state.tablemates;
  let nextPlayerHands = state.playerHands;
  let nextDealerHand = state.dealerHand;

  if (step.target === 'player') {
    nextPlayerHands = state.playerHands.map((h, idx) =>
      idx === 0 ? { ...h, cards: [...h.cards, drawn.card] } : h
    );
  } else if (step.target === 'dealer') {
    nextDealerHand = [...state.dealerHand, drawn.card];
  } else if (step.target === 'tablemate') {
    nextTablemates = state.tablemates.map((seat) =>
      seat.seatIndex !== step.seatIndex
        ? seat
        : {
            ...seat,
            hands: seat.hands.map((h, idx) =>
              idx === 0 ? { ...h, cards: [...h.cards, drawn.card] } : h
            ),
          }
    );
  }

  const intermediate: TableState = {
    ...state,
    shoe: nextShoe,
    dealQueue: restQueue,
    tablemates: nextTablemates,
    playerHands: nextPlayerHands,
    dealerHand: nextDealerHand,
    pendingShuffleAfterRound: cutReached,
  };

  if (restQueue.length > 0) {
    return intermediate;
  }

  // Initial deal complete — evaluate naturals, Insurance, and dealer peek.
  const playerEval = evaluateHand(nextPlayerHands[0].cards, { isSplitHand: false });
  const finalizedPlayerHands = nextPlayerHands.map((h, idx) =>
    idx === 0 ? { ...h, finished: playerEval.isBlackjack } : h
  );
  const afterDeal: TableState = {
    ...intermediate,
    playerHands: finalizedPlayerHands,
    playerHadNaturalBJ: playerEval.isBlackjack,
  };

  const upcard = dealerUpcardKey(nextDealerHand[0].rank);
  const dealerHasBJ = evaluateHand(nextDealerHand).isBlackjack;

  // Dealer showing Ace triggers Insurance / Even Money prompt before peek.
  if (upcard === 'A') {
    return {
      ...afterDeal,
      phase: 'INSURANCE',
      insurancePromptIsEvenMoney: playerEval.isBlackjack,
    };
  }

  // Dealer showing 10-value card peeks immediately.
  if (upcard === '10' && dealerHasBJ) {
    const revealedDealer = nextDealerHand.map((c) => ({ ...c, faceUp: true }));
    const revealedSeats = revealAllTablemateCards(afterDeal.tablemates);
    return settleRound(
      {
        ...afterDeal,
        dealerHand: revealedDealer,
        dealerHoleRevealed: true,
        tablemates: revealedSeats,
        phase: 'DEALER_TURN',
      },
      config
    );
  }

  const beforeIdx = firstTablemateIndex(afterDeal.tablemates, 'before');
  if (beforeIdx >= 0) {
    return {
      ...afterDeal,
      phase: 'TABLEMATES_BEFORE',
      activeTablemateCursor: beforeIdx,
    };
  }

  return advanceAfterBeforeTablemates(afterDeal);
}

/**
 * Convenience synchronous deal (used for 'instant' speed and deterministic tests).
 */
export function dealRound(
  state: TableState,
  config: TableConfig,
  rng: () => number = Math.random
): TableState {
  let current = startDealRound(state, config);
  while (current.phase === 'DEALING' && current.dealQueue.length > 0) {
    current = stepDeal(current, config, rng);
  }
  return current;
}

export function resolveInsurance(
  state: TableState,
  decision: InsuranceDecision,
  config: TableConfig
): TableState {
  if (state.phase !== 'INSURANCE') return state;

  const optimal = getInsuranceRecommendation(); // Always DECLINE in pure Basic Strategy
  const isCorrect = decision === optimal;
  const insuranceCost = decision === 'TAKE' ? state.currentBet * 0.5 : 0;
  const tc = state.preDealCount?.trueCount ?? getLiveCountSnapshot(state).trueCount;

  let insuranceError: InsuranceActionLog | null = null;
  if (!isCorrect) {
    const evCostUnits = INSURANCE_ERROR_EV_COST_UNITS;
    insuranceError = {
      id: nextId('ins'),
      timestamp: Date.now(),
      rulePresetId: state.rulePreset.id,
      decision,
      isCorrect: false,
      isEvenMoney: state.insurancePromptIsEvenMoney,
      evCostUnits,
      evCostDollars: Number((evCostUnits * state.currentBet).toFixed(2)),
      wager: state.currentBet,
      trueCount: tc,
    };
  }

  let nextHeat = state.pitHeat;
  let lastHeatReasons = state.lastHeatReasons;
  let backOffModalOpen = state.backOffModalOpen;
  if (decision === 'TAKE' && config.pitHeatEnabled) {
    const heatRes = evaluatePitHeat(state.pitHeat, {
      rulePreset: state.rulePreset,
      placedBet: state.currentBet,
      previousBet: state.previousPlacedBet,
      baseUnit: config.baseUnit,
      trueCount: tc,
      lastRoundLost: state.lastRoundLost,
      tookInsurance: true,
    });
    nextHeat = heatRes.heat;
    lastHeatReasons = heatRes.reasons.length > 0 ? heatRes.reasons : lastHeatReasons;
    backOffModalOpen = backOffModalOpen || heatRes.triggeredBackOff;
  }

  const updatedAudit: ShoeAuditState = {
    ...state.shoeAudit,
    insuranceTotal: state.shoeAudit.insuranceTotal + 1,
    insuranceCorrect: state.shoeAudit.insuranceCorrect + (isCorrect ? 1 : 0),
    evLostToMistakes:
      state.shoeAudit.evLostToMistakes + (insuranceError?.evCostDollars ?? 0),
    insuranceMistakes: insuranceError
      ? [...state.shoeAudit.insuranceMistakes, insuranceError]
      : state.shoeAudit.insuranceMistakes,
    peakHeat: Math.max(state.shoeAudit.peakHeat, nextHeat),
  };

  let feedback = state.lastFeedback;
  if (!isCorrect && config.coachingMode !== 'test') {
    feedback = {
      id: nextId('fb'),
      tone: 'error',
      title: state.insurancePromptIsEvenMoney ? 'Even Money Declined?' : 'Basic Strategy Mistake',
      detail: state.insurancePromptIsEvenMoney
        ? 'Pure Basic Strategy always declines Even Money (it is mathematically identical to buying Insurance).'
        : 'Pure Basic Strategy always declines Insurance — no count deviations active.',
    };
  }

  const nextState: TableState = {
    ...state,
    bankroll: state.bankroll - insuranceCost,
    insuranceBet: insuranceCost,
    insuranceDecision: decision,
    pendingRoundInsuranceError: insuranceError,
    pitHeat: nextHeat,
    lastHeatReasons,
    backOffModalOpen,
    shoeAudit: updatedAudit,
    lastFeedback: feedback,
  };

  const dealerHasBJ = evaluateHand(nextState.dealerHand).isBlackjack;
  if (dealerHasBJ) {
    const revealedDealer = nextState.dealerHand.map((c) => ({ ...c, faceUp: true }));
    const revealedSeats = revealAllTablemateCards(nextState.tablemates);
    return settleRound(
      {
        ...nextState,
        dealerHand: revealedDealer,
        dealerHoleRevealed: true,
        tablemates: revealedSeats,
        phase: 'DEALER_TURN',
      },
      config
    );
  }

  const beforeIdx = firstTablemateIndex(nextState.tablemates, 'before');
  if (beforeIdx >= 0) {
    return {
      ...nextState,
      phase: 'TABLEMATES_BEFORE',
      activeTablemateCursor: beforeIdx,
    };
  }

  return advanceAfterBeforeTablemates(nextState);
}

/**
 * Executes one simulated tablemate step following pure Basic Strategy for the active Rule Preset.
 * Under Authentic Face-Down Pitch mode, hidden initial Hole Cards flip face-up immediately on
 * Bust (>21), Split, or Double Down — never earlier.
 */
export function stepTablemate(
  state: TableState,
  rng: () => number = Math.random
): TableState {
  if (state.phase !== 'TABLEMATES_BEFORE' && state.phase !== 'TABLEMATES_AFTER') {
    return state;
  }

  const side: 'before' | 'after' =
    state.phase === 'TABLEMATES_BEFORE' ? 'before' : 'after';
  const cursor = state.activeTablemateCursor;
  const seat = state.tablemates[cursor];

  const moveToNextSeatOrPhase = (nextState: TableState): TableState => {
    const nextIdx = nextState.tablemates.findIndex(
      (s, idx) => idx > cursor && s.position === side
    );
    if (nextIdx >= 0) {
      return { ...nextState, activeTablemateCursor: nextIdx };
    }
    if (side === 'before') {
      return advanceAfterBeforeTablemates(nextState);
    }
    return { ...nextState, phase: 'DEALER_TURN', activeTablemateCursor: -1 };
  };

  if (!seat || seat.position !== side) {
    return moveToNextSeatOrPhase(state);
  }

  let handIdx = seat.activeHandIndex;
  while (handIdx < seat.hands.length && seat.hands[handIdx].finished) {
    handIdx += 1;
  }

  if (handIdx >= seat.hands.length) {
    return moveToNextSeatOrPhase(state);
  }

  const currentHand = seat.hands[handIdx];
  const ev = evaluateHand(currentHand.cards, { isSplitHand: currentHand.isSplitHand });

  // Natural BJ or split Ace 1-card or 21 finishes immediately without revealing tucked pitch cards.
  if (ev.isBlackjack || ev.total >= 21 || (currentHand.isSplitAce && currentHand.cards.length >= 2)) {
    const nextSeats = state.tablemates.map((s, si) =>
      si !== cursor
        ? s
        : {
            ...s,
            activeHandIndex: handIdx + 1,
            hands: s.hands.map((h, hi) =>
              hi !== handIdx ? h : { ...h, finished: true, busted: ev.isBust }
            ),
          }
    );
    return { ...state, tablemates: nextSeats };
  }

  const upcard = dealerUpcardKey(state.dealerHand[0].rank);
  const canDouble = canDoubleHand(currentHand.cards, state.rulePreset, {
    isSplitHand: currentHand.isSplitHand,
    isSplitAce: currentHand.isSplitAce,
  });
  const canSplit = canSplitHand(currentHand.cards, state.rulePreset, {
    currentHandCount: seat.hands.length,
    isSplitAce: currentHand.isSplitAce,
  });

  const decision = getBasicStrategyDecision(
    currentHand.cards,
    upcard,
    state.rulePreset,
    { canDouble, canSplit, isSplitHand: currentHand.isSplitHand }
  );

  let shoe = state.shoe;
  let updatedHands = seat.hands.slice();
  let nextActiveHandIndex = handIdx;

  if (decision.action === 'STAND') {
    updatedHands[handIdx] = { ...currentHand, finished: true };
    nextActiveHandIndex = handIdx + 1;
  } else if (decision.action === 'HIT') {
    // Hit cards are drawn face-up even in Pitch mode.
    const drawn = drawCard(shoe, true, rng);
    shoe = drawn.shoe;
    const nextCards = [...currentHand.cards, drawn.card];
    const nextEv = evaluateHand(nextCards, { isSplitHand: currentHand.isSplitHand });
    const revealed = nextEv.isBust ? true : currentHand.revealed;
    updatedHands[handIdx] = {
      ...currentHand,
      cards: nextEv.isBust ? nextCards.map((c) => ({ ...c, faceUp: true })) : nextCards,
      revealed,
      busted: nextEv.isBust,
      finished: nextEv.isBust || nextEv.total >= 21,
    };
    if (updatedHands[handIdx].finished) nextActiveHandIndex = handIdx + 1;
  } else if (decision.action === 'DOUBLE') {
    // Double Down reveals tucked pitch Hole Cards immediately.
    const drawn = drawCard(shoe, true, rng);
    shoe = drawn.shoe;
    const revealedInitial = currentHand.cards.map((c) => ({ ...c, faceUp: true }));
    const nextCards = [...revealedInitial, drawn.card];
    const nextEv = evaluateHand(nextCards, { isSplitHand: currentHand.isSplitHand });
    updatedHands[handIdx] = {
      ...currentHand,
      cards: nextCards,
      bet: currentHand.bet * 2,
      doubled: true,
      revealed: true,
      busted: nextEv.isBust,
      finished: true,
    };
    nextActiveHandIndex = handIdx + 1;
  } else if (decision.action === 'SPLIT') {
    // Splitting reveals tucked pitch Hole Cards immediately.
    const revealedInitial = currentHand.cards.map((c) => ({ ...c, faceUp: true }));
    const isAceSplit = revealedInitial[0].rank === 'A';
    const d1 = drawCard(shoe, true, rng);
    shoe = d1.shoe;
    const d2 = drawCard(shoe, true, rng);
    shoe = d2.shoe;

    const handA = {
      id: nextId(`tm-${seat.seatIndex}`),
      cards: [revealedInitial[0], d1.card],
      bet: currentHand.bet,
      doubled: false,
      isSplitHand: true,
      isSplitAce: isAceSplit,
      finished: isAceSplit,
      busted: false,
      revealed: true,
      outcome: null,
    };
    const handB = {
      id: nextId(`tm-${seat.seatIndex}`),
      cards: [revealedInitial[1], d2.card],
      bet: currentHand.bet,
      doubled: false,
      isSplitHand: true,
      isSplitAce: isAceSplit,
      finished: isAceSplit,
      busted: false,
      revealed: true,
      outcome: null,
    };

    updatedHands.splice(handIdx, 1, handA, handB);
    nextActiveHandIndex = isAceSplit ? handIdx + 2 : handIdx;
  }

  const nextSeats = state.tablemates.map((s, si) =>
    si !== cursor
      ? s
      : {
          ...s,
          hands: updatedHands,
          activeHandIndex: nextActiveHandIndex,
        }
  );

  const updatedState: TableState = {
    ...state,
    shoe,
    tablemates: nextSeats,
  };

  const hasRemainingHand = updatedHands.some(
    (h, idx) => idx >= nextActiveHandIndex && !h.finished
  );
  if (!hasRemainingHand) {
    return moveToNextSeatOrPhase(updatedState);
  }

  return updatedState;
}

export function applyPlayerAction(
  state: TableState,
  action: PlayerAction,
  config: TableConfig,
  rng: () => number = Math.random
): TableState {
  if (state.phase !== 'PLAYER_TURN') return state;

  const handIndex = state.activeHandIndex;
  const hand = state.playerHands[handIndex];
  if (!hand || hand.finished) return state;

  const legalDouble = canDoubleHand(hand.cards, state.rulePreset, {
    isSplitHand: hand.isSplitHand,
    isSplitAce: hand.isSplitAce,
  });
  const legalSplit = canSplitHand(hand.cards, state.rulePreset, {
    currentHandCount: state.playerHands.length,
    isSplitAce: hand.isSplitAce,
  });

  if (action === 'DOUBLE' && !legalDouble) return state;
  if (action === 'SPLIT' && !legalSplit) return state;

  const upcard = dealerUpcardKey(state.dealerHand[0].rank);
  const optimal = getBasicStrategyDecision(hand.cards, upcard, state.rulePreset, {
    canDouble: legalDouble,
    canSplit: legalSplit,
    isSplitHand: hand.isSplitHand,
  });

  const isCorrect = action === optimal.action;
  const evCostUnits = isCorrect
    ? 0
    : estimateStrategyErrorEvCost(
        optimal.category,
        optimal.rowKey,
        action,
        optimal.action
      );
  const evCostDollars = Number((evCostUnits * hand.bet).toFixed(2));
  const tc = state.preDealCount?.trueCount ?? getLiveCountSnapshot(state).trueCount;

  const logEntry: StrategyActionLog = {
    id: nextId('sa'),
    timestamp: Date.now(),
    rulePresetId: state.rulePreset.id,
    category: optimal.category,
    rowKey: optimal.rowKey,
    rowLabel: optimal.rowLabel,
    dealerUpcard: upcard,
    chosenAction: action,
    correctAction: optimal.action,
    correctCode: optimal.code,
    isCorrect,
    evCostUnits,
    evCostDollars,
    handWager: hand.bet,
    trueCount: tc,
    playerCardsLabel: formatCardsLabel(hand.cards),
    source: 'table',
  };

  let shoe = state.shoe;
  let bankroll = state.bankroll;
  const nextHands = state.playerHands.slice();

  if (action === 'STAND') {
    nextHands[handIndex] = { ...hand, finished: true };
  } else if (action === 'HIT') {
    const res = drawCard(shoe, true, rng);
    shoe = res.shoe;
    const nextCards = [...hand.cards, res.card];
    const ev = evaluateHand(nextCards, { isSplitHand: hand.isSplitHand });
    nextHands[handIndex] = {
      ...hand,
      cards: nextCards,
      busted: ev.isBust,
      finished: ev.isBust || ev.total === 21,
    };
  } else if (action === 'DOUBLE') {
    bankroll -= hand.bet;
    const res = drawCard(shoe, true, rng);
    shoe = res.shoe;
    const nextCards = [...hand.cards, res.card];
    const ev = evaluateHand(nextCards, { isSplitHand: hand.isSplitHand });
    nextHands[handIndex] = {
      ...hand,
      cards: nextCards,
      bet: hand.bet * 2,
      doubled: true,
      busted: ev.isBust,
      finished: true,
    };
  } else if (action === 'SPLIT') {
    bankroll -= hand.bet;
    const isAceSplit = cardNumericValue(hand.cards[0].rank) === 11;
    const d1 = drawCard(shoe, true, rng);
    shoe = d1.shoe;
    const d2 = drawCard(shoe, true, rng);
    shoe = d2.shoe;

    const hand1: PlayerHandState = {
      id: nextId('p'),
      cards: [hand.cards[0], d1.card],
      bet: hand.bet,
      doubled: false,
      isSplitHand: true,
      isSplitAce: isAceSplit,
      finished: isAceSplit, // Split Aces get exactly 1 card each
      busted: false,
      outcome: null,
      payoutDelta: 0,
    };
    const hand2: PlayerHandState = {
      id: nextId('p'),
      cards: [hand.cards[1], d2.card],
      bet: hand.bet,
      doubled: false,
      isSplitHand: true,
      isSplitAce: isAceSplit,
      finished: isAceSplit, // Split Aces get exactly 1 card each
      busted: false,
      outcome: null,
      payoutDelta: 0,
    };
    nextHands.splice(handIndex, 1, hand1, hand2);
  }

  let nextFeedback = state.lastFeedback;
  if (!isCorrect && config.coachingMode !== 'test') {
    nextFeedback = {
      id: nextId('fb'),
      tone: 'error',
      title: 'Basic Strategy Mistake',
      detail: `You chose ${action} on ${optimal.rowLabel} (${formatCardsLabel(hand.cards)}) vs ${upcard}; Basic Strategy is ${optimal.action} (${optimal.code}).`,
    };
  } else if (isCorrect && config.coachingMode === 'learn') {
    nextFeedback = {
      id: nextId('fb'),
      tone: 'success',
      title: 'Optimal Play',
      detail: `${optimal.rowLabel} vs ${upcard} → ${optimal.action} (${optimal.code}).`,
    };
  }

  const pendingErrors = [...state.pendingRoundStrategyErrors, logEntry];
  const updatedAudit: ShoeAuditState = {
    ...state.shoeAudit,
    strategyTotal: state.shoeAudit.strategyTotal + 1,
    strategyCorrect: state.shoeAudit.strategyCorrect + (isCorrect ? 1 : 0),
    evLostToMistakes: state.shoeAudit.evLostToMistakes + evCostDollars,
    mistakes: !isCorrect ? [...state.shoeAudit.mistakes, logEntry] : state.shoeAudit.mistakes,
  };

  const nextActiveIdx = nextHands.findIndex((h, idx) => idx >= handIndex && !h.finished);
  const fallbackIdx = nextHands.findIndex((h) => !h.finished);
  const resolvedIdx = nextActiveIdx >= 0 ? nextActiveIdx : fallbackIdx;

  const updatedState: TableState = {
    ...state,
    shoe,
    bankroll,
    playerHands: nextHands,
    pendingRoundStrategyErrors: pendingErrors,
    lastFeedback: nextFeedback,
    shoeAudit: updatedAudit,
    pendingShuffleAfterRound: state.pendingShuffleAfterRound || shoe.cutCardReached,
  };

  if (resolvedIdx === -1) {
    return advanceAfterPlayerTurn(updatedState);
  }

  return {
    ...updatedState,
    activeHandIndex: resolvedIdx,
  };
}

export function stepDealer(
  state: TableState,
  config: TableConfig,
  rng: () => number = Math.random
): TableState {
  if (state.phase !== 'DEALER_TURN') return state;

  // Step 1: Flip Dealer Hole Card face-up (enters observable Running Count NOW).
  if (!state.dealerHoleRevealed) {
    return {
      ...state,
      dealerHoleRevealed: true,
      dealerHand: state.dealerHand.map((c) => ({ ...c, faceUp: true })),
    };
  }

  // Check if any player or tablemate hand is still alive (not busted and not natural BJ).
  const playerHasLiveHand = state.playerHands.some((h) => {
    const ev = evaluateHand(h.cards, { isSplitHand: h.isSplitHand });
    return !ev.isBust && !ev.isBlackjack;
  });
  const tablemateHasLiveHand = state.tablemates.some((s) =>
    s.hands.some((h) => {
      const ev = evaluateHand(h.cards, { isSplitHand: h.isSplitHand });
      return !ev.isBust && !ev.isBlackjack;
    })
  );

  if (!playerHasLiveHand && !tablemateHasLiveHand) {
    return settleRound(state, config);
  }

  const dealerEv = evaluateHand(state.dealerHand);
  // El Cortez rule: H17 (hits all < 17 AND soft 17; stands hard 17+ and soft 18+).
  const mustHit = dealerEv.total < 17 || (dealerEv.total === 17 && dealerEv.isSoft);
  if (mustHit) {
    const res = drawCard(state.shoe, true, rng);
    return {
      ...state,
      shoe: res.shoe,
      dealerHand: [...state.dealerHand, res.card],
      pendingShuffleAfterRound: state.pendingShuffleAfterRound || res.shoe.cutCardReached,
    };
  }

  return settleRound(state, config);
}

export function settleRound(state: TableState, config: TableConfig): TableState {
  // Reveal dealer Hole Card and any remaining tucked Pitch Game tablemate Hole Cards.
  const dealerHand = state.dealerHand.map((c) => ({ ...c, faceUp: true }));
  const dealerEv = evaluateHand(dealerHand);
  const revealedTablemates = revealAllTablemateCards(state.tablemates).map((seat) => ({
    ...seat,
    hands: seat.hands.map((h) => {
      const hEv = evaluateHand(h.cards, { isSplitHand: h.isSplitHand });
      let outcome: HandOutcome;
      if (hEv.isBust) outcome = 'BUST';
      else if (hEv.isBlackjack && !dealerEv.isBlackjack) outcome = 'BLACKJACK';
      else if (dealerEv.isBlackjack && !hEv.isBlackjack) outcome = 'LOSE';
      else if (dealerEv.isBust || hEv.total > dealerEv.total) outcome = 'WIN';
      else if (hEv.total < dealerEv.total) outcome = 'LOSE';
      else outcome = 'PUSH';
      return { ...h, outcome };
    }),
  }));

  let returnedToBankroll = 0;
  let totalStaked = state.insuranceBet;
  const outcomeLabels: string[] = [];

  if (state.insuranceBet > 0 && dealerEv.isBlackjack) {
    // Insurance pays 2:1 (return stake + 2x stake profit).
    returnedToBankroll += state.insuranceBet * 3;
  }

  const settledPlayerHands: PlayerHandState[] = state.playerHands.map((hand) => {
    totalStaked += hand.bet;
    const hEv = evaluateHand(hand.cards, { isSplitHand: hand.isSplitHand });
    let outcome: HandOutcome;
    let returnAmount = 0;
    let payoutDelta = 0;

    if (hEv.isBust) {
      outcome = 'BUST';
      returnAmount = 0;
      payoutDelta = -hand.bet;
    } else if (hEv.isBlackjack) {
      if (dealerEv.isBlackjack) {
        outcome = 'PUSH';
        returnAmount = hand.bet;
        payoutDelta = 0;
      } else {
        outcome = 'BLACKJACK';
        const profit = hand.bet * state.rulePreset.blackjackPayout;
        returnAmount = hand.bet + profit;
        payoutDelta = profit;
      }
    } else if (dealerEv.isBlackjack) {
      outcome = 'LOSE';
      returnAmount = 0;
      payoutDelta = -hand.bet;
    } else if (dealerEv.isBust || hEv.total > dealerEv.total) {
      outcome = 'WIN';
      returnAmount = hand.bet * 2;
      payoutDelta = hand.bet;
    } else if (hEv.total < dealerEv.total) {
      outcome = 'LOSE';
      returnAmount = 0;
      payoutDelta = -hand.bet;
    } else {
      outcome = 'PUSH';
      returnAmount = hand.bet;
      payoutDelta = 0;
    }

    returnedToBankroll += returnAmount;
    outcomeLabels.push(outcome);

    return {
      ...hand,
      finished: true,
      busted: hEv.isBust,
      outcome,
      payoutDelta,
    };
  });

  const netDelta = Number((returnedToBankroll - totalStaked).toFixed(2));
  const roundEV = Number((state.currentBetGrade?.handEV ?? 0).toFixed(2));
  const nextRoundInShoe = state.roundNumberInShoe + 1;
  const nextSinceCheckpoint = state.roundsSinceLastCheckpoint + 1;
  const cutCardReached = state.pendingShuffleAfterRound || state.shoe.cutCardReached;

  // Determine whether a Count Checkpoint should prompt between rounds.
  let checkpointDue: 'interval' | 'end_of_shoe' | 'casino_mid' | null = null;
  let casinoMidTriggered = state.casinoMidCheckpointTriggered;

  if (config.coachingMode === 'practice') {
    if (cutCardReached) {
      checkpointDue = 'end_of_shoe';
    } else if (nextSinceCheckpoint >= config.checkpointInterval) {
      checkpointDue = 'interval';
    }
  } else if (config.coachingMode === 'test') {
    const penRatio = state.shoe.dealtCount / Math.max(1, state.shoe.cutCardIndex);
    if (cutCardReached) {
      checkpointDue = 'end_of_shoe';
    } else if (!casinoMidTriggered && penRatio >= 0.48) {
      checkpointDue = 'casino_mid';
      casinoMidTriggered = true;
    }
  }

  const dealerTotalLabel = dealerEv.isBlackjack
    ? 'BJ'
    : dealerEv.isBust
      ? `${dealerEv.total} Bust`
      : dealerEv.isSoft
        ? `Soft ${dealerEv.total}`
        : `${dealerEv.total}`;

  const updatedAudit: ShoeAuditState = {
    ...state.shoeAudit,
    roundsPlayed: nextRoundInShoe,
    netPnL: Number((state.shoeAudit.netPnL + netDelta).toFixed(2)),
    cumulativeEV: Number((state.shoeAudit.cumulativeEV + roundEV).toFixed(2)),
  };

  return {
    ...state,
    phase: 'SETTLEMENT',
    dealerHand,
    dealerHoleRevealed: true,
    tablemates: revealedTablemates,
    playerHands: settledPlayerHands,
    bankroll: Number((state.bankroll + returnedToBankroll).toFixed(2)),
    lastRoundLost: netDelta < 0,
    roundNumberInShoe: nextRoundInShoe,
    totalRoundsPlayed: state.totalRoundsPlayed + 1,
    roundsSinceLastCheckpoint: nextSinceCheckpoint,
    checkpointDue,
    casinoMidCheckpointTriggered: casinoMidTriggered,
    pendingShuffleAfterRound: cutCardReached,
    shoeAudit: updatedAudit,
    lastRoundSummary: {
      roundNumber: nextRoundInShoe,
      netDelta,
      handEV: roundEV,
      betGrade: state.currentBetGrade,
      strategyErrors: state.pendingRoundStrategyErrors.filter((e) => !e.isCorrect),
      insuranceError: state.pendingRoundInsuranceError,
      outcomeLabels,
      dealerTotalLabel,
    },
  };
}

export function submitCheckpointAnswer(
  state: TableState,
  submittedRC: number,
  submittedTC: number,
  submittedDecks?: number
): { state: TableState; grade: ReturnType<typeof gradeCountCheckpoint> } {
  const actual = getLiveCountSnapshot(state);
  const grade = gradeCountCheckpoint(submittedRC, submittedTC, actual, submittedDecks);

  return {
    grade,
    state: {
      ...state,
      roundsSinceLastCheckpoint: 0,
      checkpointDue: null,
      shoeAudit: {
        ...state.shoeAudit,
        checkpoints: [...state.shoeAudit.checkpoints, grade],
      },
    },
  };
}

export function dismissCheckpoint(state: TableState): TableState {
  return {
    ...state,
    roundsSinceLastCheckpoint: 0,
    checkpointDue: null,
  };
}

/**
 * Sweeps all settled felt cards into the Discard Tray (preserving faceUp: true),
 * or reshuffles a brand-new Shoe if the Cut Card was reached during the round.
 */
export function finishRoundToNextBet(
  state: TableState,
  config: TableConfig,
  options: { forceShuffle?: boolean; rng?: () => number } = {}
): { state: TableState; shuffled: boolean } {
  const shouldShuffle = options.forceShuffle || state.pendingShuffleAfterRound || state.shoe.cutCardReached;
  const rulePreset = getRulePreset(config.gameMode, config.dasOn2D);
  const { totalSeats, playerSeatIndex } = clampSeatSettings(
    config.totalSeats,
    config.playerSeatIndex
  );

  if (shouldShuffle) {
    const nextShoeNum = state.shoe.shoeNumber + 1;
    const freshShoe = createShoe(rulePreset.decks, getActivePenetration(config), {
      shoeNumber: nextShoeNum,
      burnCount: 1,
      rng: options.rng,
    });
    return {
      shuffled: true,
      state: {
        ...state,
        phase: 'BETTING',
        shoe: freshShoe,
        rulePreset,
        authenticPitchMode: rulePreset.supportsPitchMode && config.authenticPitchMode,
        totalSeats,
        playerSeatIndex,
        dealQueue: [],
        tablemates: buildTablemates(totalSeats, playerSeatIndex),
        playerHands: [],
        activeHandIndex: 0,
        dealerHand: [],
        dealerHoleRevealed: false,
        currentBet: Math.min(state.lastBet || config.baseUnit, rulePreset.defaultTableMax),
        insuranceBet: 0,
        insuranceDecision: null,
        insurancePromptIsEvenMoney: false,
        playerHadNaturalBJ: false,
        roundNumberInShoe: 0,
        roundsSinceLastCheckpoint: 0,
        preDealCount: null,
        currentBetGrade: null,
        pendingRoundStrategyErrors: [],
        pendingRoundInsuranceError: null,
        checkpointDue: null,
        casinoMidCheckpointTriggered: false,
        pendingShuffleAfterRound: false,
        pitHeat: options.forceShuffle ? 0 : state.pitHeat,
        lastHeatReasons: options.forceShuffle ? [] : state.lastHeatReasons,
        backOffModalOpen: false,
        peekCountThisShoe: 0,
        shoeAudit: createEmptyShoeAudit(nextShoeNum, rulePreset),
        lastFeedback: {
          id: nextId('fb'),
          tone: 'info',
          title: 'Fresh Shoe Shuffled',
          detail: `${rulePreset.shortLabel} shuffled with 1 burn card face-down. Running Count resets to 0.`,
        },
      },
    };
  }

  // Sweep all felt cards face-up into the Discard Tray.
  const allFeltCards = collectOnTableCards(state).map((c) => ({ ...c, faceUp: true }));
  const nextShoe = addCardsToDiscardTray(state.shoe, allFeltCards);

  return {
    shuffled: false,
    state: {
      ...state,
      phase: 'BETTING',
      shoe: nextShoe,
      totalSeats,
      playerSeatIndex,
      dealQueue: [],
      tablemates: buildTablemates(totalSeats, playerSeatIndex),
      playerHands: [],
      activeHandIndex: 0,
      dealerHand: [],
      dealerHoleRevealed: false,
      currentBet: state.lastBet || config.baseUnit,
      insuranceBet: 0,
      insuranceDecision: null,
      insurancePromptIsEvenMoney: false,
      playerHadNaturalBJ: false,
      preDealCount: null,
      currentBetGrade: null,
      pendingRoundStrategyErrors: [],
      pendingRoundInsuranceError: null,
      checkpointDue: null,
    },
  };
}
