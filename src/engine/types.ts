export type Suit = 'spades' | 'hearts' | 'diamonds' | 'clubs';

export type Rank =
  | 'A'
  | '2'
  | '3'
  | '4'
  | '5'
  | '6'
  | '7'
  | '8'
  | '9'
  | '10'
  | 'J'
  | 'Q'
  | 'K';

export type DealerUpcard = '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '10' | 'A';

export interface Card {
  id: string;
  rank: Rank;
  suit: Suit;
  faceUp: boolean;
}

export type PrimaryGameMode = '2D' | '6D';

export type RulePresetId = '2D_H17_NDAS' | '2D_H17_DAS' | '6D_H17_DAS';

export interface RulePreset {
  id: RulePresetId;
  gameMode: PrimaryGameMode;
  label: string;
  shortLabel: string;
  decks: number;
  blackjackPayout: 1.5;
  dealerHitsSoft17: true;
  doubleOnAnyTwo: true;
  doubleAfterSplit: boolean;
  maxSplitHands: number;
  resplitAces: false;
  splitAcesOneCard: true;
  lateSurrender: false;
  dealerPeeks: true;
  defaultPenetration: number;
  minPenetration: number;
  maxPenetration: number;
  baseHouseEdgePct: number;
  supportsPitchMode: boolean;
  defaultTableMin: number;
  defaultTableMax: number;
  defaultSpreadCap: number;
  heatMultiplier: number;
}

export type CoachingMode = 'learn' | 'practice' | 'test';
export type DealSpeed = 'slow' | 'normal' | 'fast' | 'instant';

export type BasicStrategyCode = 'H' | 'S' | 'Dh' | 'Ds' | 'P';
export type PlayerAction = 'HIT' | 'STAND' | 'DOUBLE' | 'SPLIT';
export type InsuranceDecision = 'DECLINE' | 'TAKE';

export type StrategyCategory = 'hard' | 'soft' | 'pair';

export interface HandEvaluation {
  total: number;
  hardTotal: number;
  isSoft: boolean;
  isBust: boolean;
  isBlackjack: boolean;
  isPair: boolean;
  pairRankKey: DealerUpcard | null;
}

export interface StrategyDecisionResult {
  code: BasicStrategyCode;
  action: PlayerAction;
  category: StrategyCategory;
  rowKey: string;
  rowLabel: string;
  dealerUpcard: DealerUpcard;
  isFallback: boolean;
  explanation: string;
}

export interface DiffCellMeta {
  rowKey: string;
  rowLabel: string;
  category: StrategyCategory;
  dealerUpcard: DealerUpcard;
  codes: Record<RulePresetId, BasicStrategyCode>;
  rationale: string;
}

export interface ShoeState {
  decks: number;
  totalCards: number;
  cards: Card[];
  discardTray: Card[];
  burnCardCount: number;
  penetration: number;
  cutCardIndex: number;
  dealtCount: number;
  cutCardReached: boolean;
  shoeNumber: number;
}

export interface CountSnapshot {
  runningCount: number;
  observedCardsCount: number;
  unseenCards: number;
  estimatedRemainingDecks: number;
  exactRemainingDecks: number;
  trueCount: number;
}

export interface CountCheckpointGrade {
  submittedRC: number;
  actualRC: number;
  rcExact: boolean;
  rcError: number;
  submittedTC: number;
  actualTC: number;
  tcExact: boolean;
  tcError: number;
  tcWithinHalfDeckTolerance: boolean;
  submittedDecks?: number;
  actualRemainingDecks: number;
  decksExact?: boolean;
  breakdown: string;
}

export interface BetRampStep {
  minTrueCount: number;
  units: number;
  label: string;
}

export interface BetRampConfig {
  mode: PrimaryGameMode;
  steps: BetRampStep[];
}

export interface BetGrade {
  placedBet: number;
  suggestedBet: number;
  suggestedUnits: number;
  placedUnits: number;
  trueCountAtBet: number;
  runningCountAtBet: number;
  estimatedDecksAtBet: number;
  playerEdgePct: number;
  handEV: number;
  exactMatch: boolean;
  unitDeviation: number;
  message: string;
}

export interface BankrollAnalysis {
  bankroll: number;
  baseUnit: number;
  bankrollInUnits: number;
  minBet: number;
  maxBet: number;
  spreadRatio: number;
  averageWager: number;
  averageEdgePct: number;
  hourlyEV: number;
  roundsPerHour: number;
  maxBetPctOfBankroll: number;
  riskOfRuinPct: number;
  kellyRecommendedUnit: number;
  warnings: string[];
}

export interface PitHeatResult {
  heat: number;
  delta: number;
  reasons: string[];
  triggeredBackOff: boolean;
}

export type HandOutcome = 'WIN' | 'LOSE' | 'PUSH' | 'BLACKJACK' | 'BUST';

export interface PlayerHandState {
  id: string;
  cards: Card[];
  bet: number;
  doubled: boolean;
  isSplitHand: boolean;
  isSplitAce: boolean;
  finished: boolean;
  busted: boolean;
  outcome: HandOutcome | null;
  payoutDelta: number;
}

export interface TablemateSeat {
  seatIndex: number;
  position: 'before' | 'after';
  label: string;
  hands: {
    id: string;
    cards: Card[];
    bet: number;
    doubled: boolean;
    isSplitHand: boolean;
    isSplitAce: boolean;
    finished: boolean;
    busted: boolean;
    revealed: boolean;
    outcome: HandOutcome | null;
  }[];
  activeHandIndex: number;
}

export type TablePhase =
  | 'BETTING'
  | 'DEALING'
  | 'INSURANCE'
  | 'TABLEMATES_BEFORE'
  | 'PLAYER_TURN'
  | 'TABLEMATES_AFTER'
  | 'DEALER_TURN'
  | 'SETTLEMENT';

export interface DealStep {
  target: 'tablemate' | 'player' | 'dealer';
  seatIndex?: number;
  faceUp: boolean;
}

export interface StrategyActionLog {
  id: string;
  timestamp: number;
  rulePresetId: RulePresetId;
  category: StrategyCategory;
  rowKey: string;
  rowLabel: string;
  dealerUpcard: DealerUpcard;
  chosenAction: PlayerAction;
  correctAction: PlayerAction;
  correctCode: BasicStrategyCode;
  isCorrect: boolean;
  evCostUnits: number;
  evCostDollars: number;
  handWager: number;
  trueCount: number;
  playerCardsLabel: string;
  source: 'table' | 'drill';
}

export interface InsuranceActionLog {
  id: string;
  timestamp: number;
  rulePresetId: RulePresetId;
  decision: InsuranceDecision;
  isCorrect: boolean;
  isEvenMoney: boolean;
  evCostUnits: number;
  evCostDollars: number;
  wager: number;
  trueCount: number;
}

export interface FeedbackBanner {
  id: string;
  tone: 'info' | 'success' | 'warning' | 'error';
  title: string;
  detail: string;
}

export interface RoundSummary {
  roundNumber: number;
  netDelta: number;
  handEV: number;
  betGrade: BetGrade | null;
  strategyErrors: StrategyActionLog[];
  insuranceError: InsuranceActionLog | null;
  outcomeLabels: string[];
  dealerTotalLabel: string;
}

export interface ShoeAuditState {
  shoeNumber: number;
  rulePresetId: RulePresetId;
  roundsPlayed: number;
  strategyCorrect: number;
  strategyTotal: number;
  insuranceCorrect: number;
  insuranceTotal: number;
  betsCorrect: number;
  betsTotal: number;
  totalUnitDeviation: number;
  checkpoints: CountCheckpointGrade[];
  netPnL: number;
  cumulativeEV: number;
  evLostToMistakes: number;
  peakHeat: number;
  mistakes: StrategyActionLog[];
  insuranceMistakes: InsuranceActionLog[];
}

export interface TableConfig {
  gameMode: PrimaryGameMode;
  dasOn2D: boolean;
  authenticPitchMode: boolean;
  penetration2D: number;
  penetration6D: number;
  totalSeats: number;
  playerSeatIndex: number;
  dealSpeed: DealSpeed;
  coachingMode: CoachingMode;
  checkpointInterval: number;
  baseUnit: number;
  bankroll: number;
  pitHeatEnabled: boolean;
  fourColorDeck: boolean;
  betRamp2D: BetRampConfig;
  betRamp6D: BetRampConfig;
}

export interface TableState {
  phase: TablePhase;
  shoe: ShoeState;
  rulePreset: RulePreset;
  authenticPitchMode: boolean;
  totalSeats: number;
  playerSeatIndex: number;
  dealQueue: DealStep[];
  tablemates: TablemateSeat[];
  playerHands: PlayerHandState[];
  activeHandIndex: number;
  dealerHand: Card[];
  dealerHoleRevealed: boolean;
  currentBet: number;
  lastBet: number;
  insuranceBet: number;
  insuranceDecision: InsuranceDecision | null;
  insurancePromptIsEvenMoney: boolean;
  playerHadNaturalBJ: boolean;
  roundNumberInShoe: number;
  totalRoundsPlayed: number;
  roundsSinceLastCheckpoint: number;
  bankroll: number;
  lastRoundLost: boolean;
  pitHeat: number;
  lastHeatReasons: string[];
  backOffModalOpen: boolean;
  preDealCount: CountSnapshot | null;
  currentBetGrade: BetGrade | null;
  pendingRoundStrategyErrors: StrategyActionLog[];
  pendingRoundInsuranceError: InsuranceActionLog | null;
  activeTablemateCursor: number;
  lastRoundSummary: RoundSummary | null;
  checkpointDue: 'interval' | 'end_of_shoe' | 'casino_mid' | null;
  casinoMidCheckpointTriggered: boolean;
  shoeAudit: ShoeAuditState;
  pendingShuffleAfterRound: boolean;
  lastFeedback: FeedbackBanner | null;
  previousPlacedBet: number;
  flatBetStreak: number;
  peekCountThisShoe: number;
}

export interface CellStat {
  attempts: number;
  correct: number;
  mistakeCounts: Partial<Record<PlayerAction, number>>;
}

export interface CountdownDrillRecord {
  id: string;
  timestamp: number;
  decks: number;
  cardsPerFlip: 1 | 2;
  burnCards: number;
  elapsedSeconds: number;
  secondsPerDeck: number;
  submittedRC: number;
  actualRC: number;
  correct: boolean;
}

export interface EstimationDrillRecord {
  id: string;
  timestamp: number;
  rulePresetId: RulePresetId;
  decksExact: boolean;
  tcExact: boolean;
  betExact: boolean;
}

export interface PnLPoint {
  index: number;
  timestamp: number;
  rulePresetId: RulePresetId;
  actualPnL: number;
  theoreticalEV: number;
}

export interface StatsEntry {
  rulePresetId: RulePresetId;
  handsPlayed: number;
  shoesCompleted: number;
  strategyAttempts: number;
  strategyCorrect: number;
  hardAttempts: number;
  hardCorrect: number;
  softAttempts: number;
  softCorrect: number;
  pairAttempts: number;
  pairCorrect: number;
  insuranceAttempts: number;
  insuranceCorrect: number;
  currentStreak: number;
  bestStreak: number;
  evLostUnits: number;
  evLostDollars: number;
  cellStats: Record<string, CellStat>;
  recentMistakes: StrategyActionLog[];
  rcCheckpoints: number;
  rcExact: number;
  rcTotalAbsError: number;
  tcCheckpoints: number;
  tcExact: number;
  tcWithinTolerance: number;
  betAttempts: number;
  betExact: number;
  betTotalUnitDeviation: number;
  actualPnL: number;
  theoreticalEV: number;
}

export interface PersistedTrainerData {
  version: 1;
  config: TableConfig;
  statsByPreset: Record<RulePresetId, StatsEntry>;
  pnlSeries: PnLPoint[];
  countdownRecords: CountdownDrillRecord[];
  estimationRecords: EstimationDrillRecord[];
  lastSavedAt: number;
}
