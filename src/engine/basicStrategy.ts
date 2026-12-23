import { DEALER_UPCARDS, evaluateHand } from './rules.ts';
import type {
  BasicStrategyCode,
  Card,
  DealerUpcard,
  DiffCellMeta,
  InsuranceDecision,
  PlayerAction,
  RulePreset,
  RulePresetId,
  StrategyCategory,
  StrategyDecisionResult,
} from './types.ts';

type StrategyRow = readonly [
  BasicStrategyCode,
  BasicStrategyCode,
  BasicStrategyCode,
  BasicStrategyCode,
  BasicStrategyCode,
  BasicStrategyCode,
  BasicStrategyCode,
  BasicStrategyCode,
  BasicStrategyCode,
  BasicStrategyCode,
];

export interface StrategyTable {
  hard: Record<string, StrategyRow>;
  soft: Record<string, StrategyRow>;
  pair: Record<string, StrategyRow>;
}

const H: BasicStrategyCode = 'H';
const S: BasicStrategyCode = 'S';
const Dh: BasicStrategyCode = 'Dh';
const Ds: BasicStrategyCode = 'Ds';
const P: BasicStrategyCode = 'P';

// Columns correspond to DealerUpcard: 2, 3, 4, 5, 6, 7, 8, 9, 10, A
const SHARED_HARD_BASE: Record<string, StrategyRow> = {
  H_8: [H, H, H, H, H, H, H, H, H, H],
  H_10: [Dh, Dh, Dh, Dh, Dh, Dh, Dh, Dh, H, H],
  H_11: [Dh, Dh, Dh, Dh, Dh, Dh, Dh, Dh, Dh, Dh], // H17 doubles 11 vs A
  H_12: [H, H, S, S, S, H, H, H, H, H],
  H_13: [S, S, S, S, S, H, H, H, H, H],
  H_14: [S, S, S, S, S, H, H, H, H, H],
  H_15: [S, S, S, S, S, H, H, H, H, H],
  H_16: [S, S, S, S, S, H, H, H, H, H],
  H_17: [S, S, S, S, S, S, S, S, S, S],
};

const SHARED_SOFT_BASE: Record<string, StrategyRow> = {
  S_13: [H, H, H, Dh, Dh, H, H, H, H, H], // A,2
  S_15: [H, H, Dh, Dh, Dh, H, H, H, H, H], // A,4
  S_16: [H, H, Dh, Dh, Dh, H, H, H, H, H], // A,5
  S_17: [H, Dh, Dh, Dh, Dh, H, H, H, H, H], // A,6
  S_18: [Ds, Ds, Ds, Ds, Ds, S, S, H, H, H], // A,7
  S_19: [S, S, S, S, Ds, S, S, S, S, S], // A,8 (H17 doubles vs 6)
  S_20: [S, S, S, S, S, S, S, S, S, S], // A,9
};

const TWO_DECK_HARD: Record<string, StrategyRow> = {
  ...SHARED_HARD_BASE,
  H_9: [Dh, Dh, Dh, Dh, Dh, H, H, H, H, H], // Doubles vs 2 in 2D
};

const SIX_DECK_HARD: Record<string, StrategyRow> = {
  ...SHARED_HARD_BASE,
  H_9: [H, Dh, Dh, Dh, Dh, H, H, H, H, H], // Hits vs 2 in 6D
};

const TWO_DECK_SOFT: Record<string, StrategyRow> = {
  ...SHARED_SOFT_BASE,
  S_14: [H, H, Dh, Dh, Dh, H, H, H, H, H], // A,3 doubles vs 4 in 2D
};

const SIX_DECK_SOFT: Record<string, StrategyRow> = {
  ...SHARED_SOFT_BASE,
  S_14: [H, H, H, Dh, Dh, H, H, H, H, H], // A,3 hits vs 4 in 6D
};

export const STRATEGY_TABLES: Record<RulePresetId, StrategyTable> = {
  '2D_H17_NDAS': {
    hard: TWO_DECK_HARD,
    soft: TWO_DECK_SOFT,
    pair: {
      P_2: [H, H, P, P, P, P, H, H, H, H],
      P_3: [H, H, P, P, P, P, H, H, H, H],
      P_4: [H, H, H, H, H, H, H, H, H, H],
      P_5: [Dh, Dh, Dh, Dh, Dh, Dh, Dh, Dh, H, H],
      P_6: [P, P, P, P, P, H, H, H, H, H],
      P_7: [P, P, P, P, P, P, H, H, H, H],
      P_8: [P, P, P, P, P, P, P, P, P, P],
      P_9: [P, P, P, P, P, S, P, P, S, S],
      P_10: [S, S, S, S, S, S, S, S, S, S],
      P_A: [P, P, P, P, P, P, P, P, P, P],
    },
  },
  '2D_H17_DAS': {
    hard: TWO_DECK_HARD,
    soft: TWO_DECK_SOFT,
    pair: {
      P_2: [P, P, P, P, P, P, H, H, H, H],
      P_3: [P, P, P, P, P, P, H, H, H, H],
      P_4: [H, H, H, P, P, H, H, H, H, H],
      P_5: [Dh, Dh, Dh, Dh, Dh, Dh, Dh, Dh, H, H],
      P_6: [P, P, P, P, P, P, H, H, H, H],
      P_7: [P, P, P, P, P, P, P, H, H, H],
      P_8: [P, P, P, P, P, P, P, P, P, P],
      P_9: [P, P, P, P, P, S, P, P, S, S],
      P_10: [S, S, S, S, S, S, S, S, S, S],
      P_A: [P, P, P, P, P, P, P, P, P, P],
    },
  },
  '6D_H17_DAS': {
    hard: SIX_DECK_HARD,
    soft: SIX_DECK_SOFT,
    pair: {
      P_2: [P, P, P, P, P, P, H, H, H, H],
      P_3: [P, P, P, P, P, P, H, H, H, H],
      P_4: [H, H, H, P, P, H, H, H, H, H],
      P_5: [Dh, Dh, Dh, Dh, Dh, Dh, Dh, Dh, H, H],
      P_6: [P, P, P, P, P, H, H, H, H, H],
      P_7: [P, P, P, P, P, P, H, H, H, H],
      P_8: [P, P, P, P, P, P, P, P, P, P],
      P_9: [P, P, P, P, P, S, P, P, S, S],
      P_10: [S, S, S, S, S, S, S, S, S, S],
      P_A: [P, P, P, P, P, P, P, P, P, P],
    },
  },
};

export const HARD_ROW_KEYS = [
  'H_8',
  'H_9',
  'H_10',
  'H_11',
  'H_12',
  'H_13',
  'H_14',
  'H_15',
  'H_16',
  'H_17',
] as const;

export const SOFT_ROW_KEYS = [
  'S_13',
  'S_14',
  'S_15',
  'S_16',
  'S_17',
  'S_18',
  'S_19',
  'S_20',
] as const;

export const PAIR_ROW_KEYS = [
  'P_2',
  'P_3',
  'P_4',
  'P_5',
  'P_6',
  'P_7',
  'P_8',
  'P_9',
  'P_10',
  'P_A',
] as const;

export const ROW_LABELS: Record<string, string> = {
  H_8: '4–8',
  H_9: '9',
  H_10: '10',
  H_11: '11',
  H_12: '12',
  H_13: '13',
  H_14: '14',
  H_15: '15',
  H_16: '16',
  H_17: '17+',
  S_13: 'A,2 (S13)',
  S_14: 'A,3 (S14)',
  S_15: 'A,4 (S15)',
  S_16: 'A,5 (S16)',
  S_17: 'A,6 (S17)',
  S_18: 'A,7 (S18)',
  S_19: 'A,8 (S19)',
  S_20: 'A,9 (S20)',
  P_2: '2,2',
  P_3: '3,3',
  P_4: '4,4',
  P_5: '5,5',
  P_6: '6,6',
  P_7: '7,7',
  P_8: '8,8',
  P_9: '9,9',
  P_10: '10,10',
  P_A: 'A,A',
};

function dealerIndex(upcard: DealerUpcard): number {
  return DEALER_UPCARDS.indexOf(upcard);
}

export function getCellCode(
  presetId: RulePresetId,
  category: StrategyCategory,
  rowKey: string,
  dealerUpcard: DealerUpcard
): BasicStrategyCode {
  const table = STRATEGY_TABLES[presetId];
  const idx = dealerIndex(dealerUpcard);
  const section =
    category === 'pair' ? table.pair : category === 'soft' ? table.soft : table.hard;
  return section[rowKey][idx];
}

function makeDiffRationales(): Record<string, string> {
  return {
    'H_9:2': 'Smaller 2-deck pack favors doubling 9 vs 2; 6-deck hits.',
    'S_14:4': '2-deck slightly favors doubling Soft 14 (A,3) vs 4; 6-deck hits.',
    'P_2:2': 'Split 2,2 vs 2 only when Double After Split (DAS) is allowed.',
    'P_2:3': 'Split 2,2 vs 3 only when Double After Split (DAS) is allowed.',
    'P_3:2': 'Split 3,3 vs 2 only when Double After Split (DAS) is allowed.',
    'P_3:3': 'Split 3,3 vs 3 only when Double After Split (DAS) is allowed.',
    'P_4:5': 'Split 4,4 vs 5 only with DAS; under 2D NDAS always hit 4,4.',
    'P_4:6': 'Split 4,4 vs 6 only with DAS; under 2D NDAS always hit 4,4.',
    'P_6:7': '2D DAS splits 6,6 vs 7; both 2D NDAS and 6D DAS hit.',
    'P_7:8': '2D DAS splits 7,7 vs 8; both 2D NDAS and 6D DAS hit.',
  };
}

const DIFF_RATIONALES = makeDiffRationales();

function computeCrossPresetDiffCells(): DiffCellMeta[] {
  const diffs: DiffCellMeta[] = [];
  const sections: { category: StrategyCategory; keys: readonly string[] }[] = [
    { category: 'hard', keys: HARD_ROW_KEYS },
    { category: 'soft', keys: SOFT_ROW_KEYS },
    { category: 'pair', keys: PAIR_ROW_KEYS },
  ];

  for (const { category, keys } of sections) {
    for (const rowKey of keys) {
      for (const upcard of DEALER_UPCARDS) {
        const c2Ndas = getCellCode('2D_H17_NDAS', category, rowKey, upcard);
        const c2Das = getCellCode('2D_H17_DAS', category, rowKey, upcard);
        const c6Das = getCellCode('6D_H17_DAS', category, rowKey, upcard);
        if (c2Ndas !== c2Das || c2Das !== c6Das || c2Ndas !== c6Das) {
          diffs.push({
            rowKey,
            rowLabel: ROW_LABELS[rowKey],
            category,
            dealerUpcard: upcard,
            codes: {
              '2D_H17_NDAS': c2Ndas,
              '2D_H17_DAS': c2Das,
              '6D_H17_DAS': c6Das,
            },
            rationale:
              DIFF_RATIONALES[`${rowKey}:${upcard}`] ??
              'Differs between El Cortez 2D NDAS, 2D DAS, and 6D DAS.',
          });
        }
      }
    }
  }
  return diffs;
}

export const CROSS_PRESET_DIFF_CELLS: readonly DiffCellMeta[] =
  computeCrossPresetDiffCells();

export const DIFF_CELL_KEY_SET: ReadonlySet<string> = new Set(
  CROSS_PRESET_DIFF_CELLS.map((d) => `${d.rowKey}:${d.dealerUpcard}`)
);

export function getRowKeyForEvaluation(
  category: StrategyCategory,
  total: number,
  pairRankKey: DealerUpcard | null
): string {
  if (category === 'pair' && pairRankKey) {
    return `P_${pairRankKey}`;
  }
  if (category === 'soft') {
    const clamped = Math.max(13, Math.min(20, total));
    return `S_${clamped}`;
  }
  if (total <= 8) return 'H_8';
  if (total >= 17) return 'H_17';
  return `H_${total}`;
}

export function codeToAction(
  code: BasicStrategyCode,
  canDouble: boolean
): { action: PlayerAction; isFallback: boolean } {
  switch (code) {
    case 'H':
      return { action: 'HIT', isFallback: false };
    case 'S':
      return { action: 'STAND', isFallback: false };
    case 'P':
      return { action: 'SPLIT', isFallback: false };
    case 'Dh':
      return canDouble
        ? { action: 'DOUBLE', isFallback: false }
        : { action: 'HIT', isFallback: true };
    case 'Ds':
      return canDouble
        ? { action: 'DOUBLE', isFallback: false }
        : { action: 'STAND', isFallback: true };
  }
}

export function actionLabel(action: PlayerAction): string {
  switch (action) {
    case 'HIT':
      return 'Hit';
    case 'STAND':
      return 'Stand';
    case 'DOUBLE':
      return 'Double Down';
    case 'SPLIT':
      return 'Split';
  }
}

export function codeLabel(code: BasicStrategyCode): string {
  switch (code) {
    case 'H':
      return 'Hit';
    case 'S':
      return 'Stand';
    case 'Dh':
      return 'Double (else Hit)';
    case 'Ds':
      return 'Double (else Stand)';
    case 'P':
      return 'Split';
  }
}

/**
 * Pure Basic Strategy decision lookup — strictly independent of Running/True Count.
 */
export function getBasicStrategyDecision(
  cards: readonly Card[],
  dealerUpcard: DealerUpcard,
  rulePreset: RulePreset,
  options: { canDouble: boolean; canSplit: boolean; isSplitHand?: boolean }
): StrategyDecisionResult {
  const ev = evaluateHand(cards, { isSplitHand: options.isSplitHand });

  let category: StrategyCategory;
  let rowKey: string;

  if (ev.isPair && ev.pairRankKey && options.canSplit) {
    category = 'pair';
    rowKey = `P_${ev.pairRankKey}`;
  } else if (ev.isSoft) {
    category = 'soft';
    rowKey = getRowKeyForEvaluation('soft', ev.total, null);
  } else {
    category = 'hard';
    rowKey = getRowKeyForEvaluation('hard', ev.total, null);
  }

  const code = getCellCode(rulePreset.id, category, rowKey, dealerUpcard);
  const { action, isFallback } = codeToAction(code, options.canDouble);
  const rowLabel = ROW_LABELS[rowKey] ?? String(ev.total);

  let explanation = `${rulePreset.shortLabel}: ${rowLabel} vs ${dealerUpcard} → ${codeLabel(code)}.`;
  if (isFallback) {
    explanation = `${rulePreset.shortLabel}: ${rowLabel} vs ${dealerUpcard} is ${codeLabel(code)}, and doubling isn't available here — ${actionLabel(action)}.`;
  } else if (ev.isPair && !options.canSplit) {
    explanation = `${rulePreset.shortLabel}: Splitting unavailable (4-hand cap) — play ${rowLabel} vs ${dealerUpcard} as ${actionLabel(action)}.`;
  }

  return {
    code,
    action,
    category,
    rowKey,
    rowLabel,
    dealerUpcard,
    isFallback,
    explanation,
  };
}

/**
 * Under pure Basic Strategy (zero deviations), Insurance / Even Money is ALWAYS declined.
 */
export function getInsuranceRecommendation(): InsuranceDecision {
  return 'DECLINE';
}

/**
 * Approximate EV cost (in units of original hand wager) for a Basic Strategy error.
 */
export function estimateStrategyErrorEvCost(
  category: StrategyCategory,
  rowKey: string,
  chosenAction: PlayerAction,
  correctAction: PlayerAction
): number {
  if (chosenAction === correctAction) return 0;

  if (rowKey === 'P_A' || rowKey === 'P_8') {
    return 0.35;
  }
  if (rowKey === 'P_10' && chosenAction === 'SPLIT') {
    return 0.4;
  }
  if (rowKey === 'H_11' && correctAction === 'DOUBLE') {
    return 0.16;
  }
  if (rowKey === 'H_10' && correctAction === 'DOUBLE') {
    return 0.14;
  }
  if (rowKey === 'H_17' && chosenAction === 'HIT') {
    return 0.38;
  }
  if (rowKey === 'H_8' && chosenAction === 'STAND') {
    return 0.3;
  }
  if (rowKey === 'S_20' && chosenAction === 'HIT') {
    return 0.32;
  }
  if (category === 'pair' && (chosenAction === 'SPLIT' || correctAction === 'SPLIT')) {
    return 0.08;
  }
  if (chosenAction === 'DOUBLE' || correctAction === 'DOUBLE') {
    return 0.07;
  }
  if (rowKey === 'H_12' || rowKey === 'H_13' || rowKey === 'H_14' || rowKey === 'H_15' || rowKey === 'H_16') {
    return 0.06;
  }
  if (category === 'soft') {
    return 0.05;
  }
  return 0.05;
}

export const INSURANCE_ERROR_EV_COST_UNITS = 0.037;
