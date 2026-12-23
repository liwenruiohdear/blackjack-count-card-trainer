import { describe, expect, it } from 'vitest';
import {
  CROSS_PRESET_DIFF_CELLS,
  getBasicStrategyDecision,
  getCellCode,
  getInsuranceRecommendation,
} from '../basicStrategy.ts';
import { canDoubleHand, canSplitHand, DEALER_UPCARDS, RULE_PRESETS } from '../rules.ts';
import { createCard } from '../shoe.ts';
import type { BasicStrategyCode, Rank } from '../types.ts';

function hand(...ranks: Rank[]) {
  return ranks.map((r, i) => createCard(r, i % 2 === 0 ? 'spades' : 'hearts', true));
}

function assertRow(
  presetId: '2D_H17_NDAS' | '2D_H17_DAS' | '6D_H17_DAS',
  category: 'hard' | 'soft' | 'pair',
  rowKey: string,
  expected: BasicStrategyCode[]
) {
  DEALER_UPCARDS.forEach((upcard, idx) => {
    expect(
      getCellCode(presetId, category, rowKey, upcard),
      `${presetId} ${category} ${rowKey} vs ${upcard}`
    ).toBe(expected[idx]);
  });
}

describe('Basic Strategy verified matrices', () => {
  it('verifies every hard, soft, and pair cell for 2D_H17_NDAS', () => {
    assertRow('2D_H17_NDAS', 'hard', 'H_8', ['H', 'H', 'H', 'H', 'H', 'H', 'H', 'H', 'H', 'H']);
    assertRow('2D_H17_NDAS', 'hard', 'H_9', ['Dh', 'Dh', 'Dh', 'Dh', 'Dh', 'H', 'H', 'H', 'H', 'H']);
    assertRow('2D_H17_NDAS', 'hard', 'H_10', ['Dh', 'Dh', 'Dh', 'Dh', 'Dh', 'Dh', 'Dh', 'Dh', 'H', 'H']);
    assertRow('2D_H17_NDAS', 'hard', 'H_11', ['Dh', 'Dh', 'Dh', 'Dh', 'Dh', 'Dh', 'Dh', 'Dh', 'Dh', 'Dh']);
    assertRow('2D_H17_NDAS', 'hard', 'H_12', ['H', 'H', 'S', 'S', 'S', 'H', 'H', 'H', 'H', 'H']);
    assertRow('2D_H17_NDAS', 'hard', 'H_13', ['S', 'S', 'S', 'S', 'S', 'H', 'H', 'H', 'H', 'H']);
    assertRow('2D_H17_NDAS', 'hard', 'H_14', ['S', 'S', 'S', 'S', 'S', 'H', 'H', 'H', 'H', 'H']);
    assertRow('2D_H17_NDAS', 'hard', 'H_15', ['S', 'S', 'S', 'S', 'S', 'H', 'H', 'H', 'H', 'H']);
    assertRow('2D_H17_NDAS', 'hard', 'H_16', ['S', 'S', 'S', 'S', 'S', 'H', 'H', 'H', 'H', 'H']);
    assertRow('2D_H17_NDAS', 'hard', 'H_17', ['S', 'S', 'S', 'S', 'S', 'S', 'S', 'S', 'S', 'S']);

    assertRow('2D_H17_NDAS', 'soft', 'S_13', ['H', 'H', 'H', 'Dh', 'Dh', 'H', 'H', 'H', 'H', 'H']);
    assertRow('2D_H17_NDAS', 'soft', 'S_14', ['H', 'H', 'Dh', 'Dh', 'Dh', 'H', 'H', 'H', 'H', 'H']);
    assertRow('2D_H17_NDAS', 'soft', 'S_15', ['H', 'H', 'Dh', 'Dh', 'Dh', 'H', 'H', 'H', 'H', 'H']);
    assertRow('2D_H17_NDAS', 'soft', 'S_16', ['H', 'H', 'Dh', 'Dh', 'Dh', 'H', 'H', 'H', 'H', 'H']);
    assertRow('2D_H17_NDAS', 'soft', 'S_17', ['H', 'Dh', 'Dh', 'Dh', 'Dh', 'H', 'H', 'H', 'H', 'H']);
    assertRow('2D_H17_NDAS', 'soft', 'S_18', ['Ds', 'Ds', 'Ds', 'Ds', 'Ds', 'S', 'S', 'H', 'H', 'H']);
    assertRow('2D_H17_NDAS', 'soft', 'S_19', ['S', 'S', 'S', 'S', 'Ds', 'S', 'S', 'S', 'S', 'S']);
    assertRow('2D_H17_NDAS', 'soft', 'S_20', ['S', 'S', 'S', 'S', 'S', 'S', 'S', 'S', 'S', 'S']);

    assertRow('2D_H17_NDAS', 'pair', 'P_2', ['H', 'H', 'P', 'P', 'P', 'P', 'H', 'H', 'H', 'H']);
    assertRow('2D_H17_NDAS', 'pair', 'P_3', ['H', 'H', 'P', 'P', 'P', 'P', 'H', 'H', 'H', 'H']);
    assertRow('2D_H17_NDAS', 'pair', 'P_4', ['H', 'H', 'H', 'H', 'H', 'H', 'H', 'H', 'H', 'H']);
    assertRow('2D_H17_NDAS', 'pair', 'P_5', ['Dh', 'Dh', 'Dh', 'Dh', 'Dh', 'Dh', 'Dh', 'Dh', 'H', 'H']);
    assertRow('2D_H17_NDAS', 'pair', 'P_6', ['P', 'P', 'P', 'P', 'P', 'H', 'H', 'H', 'H', 'H']);
    assertRow('2D_H17_NDAS', 'pair', 'P_7', ['P', 'P', 'P', 'P', 'P', 'P', 'H', 'H', 'H', 'H']);
    assertRow('2D_H17_NDAS', 'pair', 'P_8', ['P', 'P', 'P', 'P', 'P', 'P', 'P', 'P', 'P', 'P']);
    assertRow('2D_H17_NDAS', 'pair', 'P_9', ['P', 'P', 'P', 'P', 'P', 'S', 'P', 'P', 'S', 'S']);
    assertRow('2D_H17_NDAS', 'pair', 'P_10', ['S', 'S', 'S', 'S', 'S', 'S', 'S', 'S', 'S', 'S']);
    assertRow('2D_H17_NDAS', 'pair', 'P_A', ['P', 'P', 'P', 'P', 'P', 'P', 'P', 'P', 'P', 'P']);
  });

  it('verifies 2D_H17_DAS and 6D_H17_DAS differences', () => {
    assertRow('2D_H17_DAS', 'hard', 'H_9', ['Dh', 'Dh', 'Dh', 'Dh', 'Dh', 'H', 'H', 'H', 'H', 'H']);
    assertRow('6D_H17_DAS', 'hard', 'H_9', ['H', 'Dh', 'Dh', 'Dh', 'Dh', 'H', 'H', 'H', 'H', 'H']);

    assertRow('2D_H17_DAS', 'soft', 'S_14', ['H', 'H', 'Dh', 'Dh', 'Dh', 'H', 'H', 'H', 'H', 'H']);
    assertRow('6D_H17_DAS', 'soft', 'S_14', ['H', 'H', 'H', 'Dh', 'Dh', 'H', 'H', 'H', 'H', 'H']);

    assertRow('2D_H17_DAS', 'pair', 'P_2', ['P', 'P', 'P', 'P', 'P', 'P', 'H', 'H', 'H', 'H']);
    assertRow('2D_H17_DAS', 'pair', 'P_3', ['P', 'P', 'P', 'P', 'P', 'P', 'H', 'H', 'H', 'H']);
    assertRow('2D_H17_DAS', 'pair', 'P_4', ['H', 'H', 'H', 'P', 'P', 'H', 'H', 'H', 'H', 'H']);
    assertRow('2D_H17_DAS', 'pair', 'P_6', ['P', 'P', 'P', 'P', 'P', 'P', 'H', 'H', 'H', 'H']);
    assertRow('2D_H17_DAS', 'pair', 'P_7', ['P', 'P', 'P', 'P', 'P', 'P', 'P', 'H', 'H', 'H']);

    assertRow('6D_H17_DAS', 'pair', 'P_6', ['P', 'P', 'P', 'P', 'P', 'H', 'H', 'H', 'H', 'H']);
    assertRow('6D_H17_DAS', 'pair', 'P_7', ['P', 'P', 'P', 'P', 'P', 'P', 'H', 'H', 'H', 'H']);

    const diffKeys = CROSS_PRESET_DIFF_CELLS.map((d) => `${d.rowKey}:${d.dealerUpcard}`).sort();
    expect(diffKeys).toEqual(
      [
        'H_9:2',
        'S_14:4',
        'P_2:2',
        'P_2:3',
        'P_3:2',
        'P_3:3',
        'P_4:5',
        'P_4:6',
        'P_6:7',
        'P_7:8',
      ].sort()
    );
  });

  it('handles 3-card Dh/Ds fallbacks, NDAS post-split fallbacks, and 4-hand split cap', () => {
    const ndas = RULE_PRESETS['2D_H17_NDAS'];

    // 3-card hard 9 vs 5 -> Dh falls back to HIT
    const h9_3 = hand('2', '3', '4');
    expect(
      getBasicStrategyDecision(h9_3, '5', ndas, {
        canDouble: canDoubleHand(h9_3, ndas, { isSplitHand: false, isSplitAce: false }),
        canSplit: false,
      }).action
    ).toBe('HIT');

    // 3-card soft 17 (A-2-4) vs 4 -> Dh falls back to HIT
    const s17_3 = hand('A', '2', '4');
    expect(
      getBasicStrategyDecision(s17_3, '4', ndas, { canDouble: false, canSplit: false }).action
    ).toBe('HIT');

    // 3-card soft 18 (A-2-5) vs 6 -> Ds falls back to STAND
    const s18_3 = hand('A', '2', '5');
    expect(
      getBasicStrategyDecision(s18_3, '6', ndas, { canDouble: false, canSplit: false }).action
    ).toBe('STAND');

    // 3-card soft 19 (A-3-5) vs 6 -> Ds falls back to STAND
    const s19_3 = hand('A', '3', '5');
    expect(
      getBasicStrategyDecision(s19_3, '6', ndas, { canDouble: false, canSplit: false }).action
    ).toBe('STAND');

    // Post-split 6-5 (Hard 11) vs 6 under NDAS -> HIT
    const split11 = hand('6', '5');
    expect(
      getBasicStrategyDecision(split11, '6', ndas, {
        canDouble: canDoubleHand(split11, ndas, { isSplitHand: true, isSplitAce: false }),
        canSplit: false,
        isSplitHand: true,
      }).action
    ).toBe('HIT');

    // Post-split A-7 (Soft 18) vs 5 under NDAS -> STAND
    const splitA7 = hand('A', '7');
    expect(
      getBasicStrategyDecision(splitA7, '5', ndas, {
        canDouble: canDoubleHand(splitA7, ndas, { isSplitHand: true, isSplitAce: false }),
        canSplit: false,
        isSplitHand: true,
      }).action
    ).toBe('STAND');

    // At max 4 split hands, 8,8 vs 10 falls back to Hard 16 -> HIT
    const pair8 = hand('8', '8');
    const legalSplitAtCap = canSplitHand(pair8, ndas, {
      currentHandCount: 4,
      isSplitAce: false,
    });
    expect(legalSplitAtCap).toBe(false);
    const res = getBasicStrategyDecision(pair8, '10', ndas, {
      canDouble: false,
      canSplit: legalSplitAtCap,
      isSplitHand: true,
    });
    expect(res.category).toBe('hard');
    expect(res.rowKey).toBe('H_16');
    expect(res.action).toBe('HIT');
  });

  it('always declines Insurance under pure Basic Strategy', () => {
    expect(getInsuranceRecommendation()).toBe('DECLINE');
  });
});
