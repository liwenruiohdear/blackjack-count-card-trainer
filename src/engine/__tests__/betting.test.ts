import { describe, expect, it } from 'vitest';
import {
  computeBankrollAnalysis,
  DEFAULT_BET_RAMP_2D,
  DEFAULT_BET_RAMP_6D,
  evaluatePitHeat,
  getPlayerEdgePct,
  getSuggestedBet,
} from '../betting.ts';
import { RULE_PRESETS } from '../rules.ts';

describe('Betting ramps, Player Edge, Bankroll, and Pit Heat', () => {
  it('maps default 2D (1–6) and 6D (1–10) Bet Ramps accurately at $15 base unit', () => {
    expect(getSuggestedBet(-2, DEFAULT_BET_RAMP_2D, 15).dollars).toBe(15);
    expect(getSuggestedBet(1, DEFAULT_BET_RAMP_2D, 15).dollars).toBe(15);
    expect(getSuggestedBet(2, DEFAULT_BET_RAMP_2D, 15).dollars).toBe(30);
    expect(getSuggestedBet(3, DEFAULT_BET_RAMP_2D, 15).dollars).toBe(60);
    expect(getSuggestedBet(4, DEFAULT_BET_RAMP_2D, 15).dollars).toBe(90);
    expect(getSuggestedBet(7, DEFAULT_BET_RAMP_2D, 15).dollars).toBe(90);

    expect(getSuggestedBet(1, DEFAULT_BET_RAMP_6D, 15).dollars).toBe(15);
    expect(getSuggestedBet(4, DEFAULT_BET_RAMP_6D, 15).dollars).toBe(105);
    expect(getSuggestedBet(5, DEFAULT_BET_RAMP_6D, 15).dollars).toBe(150);
  });

  it('computes Player Edge (%) linearly by +0.50% per True Count', () => {
    expect(getPlayerEdgePct(RULE_PRESETS['2D_H17_NDAS'], 0)).toBe(-0.54);
    expect(getPlayerEdgePct(RULE_PRESETS['2D_H17_NDAS'], 2)).toBe(0.46);
    expect(getPlayerEdgePct(RULE_PRESETS['2D_H17_DAS'], 0)).toBe(-0.4);
    expect(getPlayerEdgePct(RULE_PRESETS['6D_H17_DAS'], 0)).toBe(-0.62);
    expect(getPlayerEdgePct(RULE_PRESETS['6D_H17_DAS'], 4)).toBe(1.38);
  });

  it('calculates Bankroll analysis warnings when spread or bet exceeds safe thresholds', () => {
    const analysis = computeBankrollAnalysis(
      2000,
      15,
      DEFAULT_BET_RAMP_6D,
      RULE_PRESETS['6D_H17_DAS']
    );
    expect(analysis.maxBet).toBe(150);
    expect(analysis.maxBetPctOfBankroll).toBeCloseTo(7.5, 1);
    expect(analysis.warnings.length).toBeGreaterThan(0);
  });

  it('applies higher 1.8x Pit Heat multiplier on Double-Deck and triggers Back-Off at 100%', () => {
    const h2d = evaluatePitHeat(0, {
      rulePreset: RULE_PRESETS['2D_H17_NDAS'],
      placedBet: 90,
      previousBet: 15,
      baseUnit: 15,
      trueCount: 4,
      lastRoundLost: true,
    });
    const h6d = evaluatePitHeat(0, {
      rulePreset: RULE_PRESETS['6D_H17_DAS'],
      placedBet: 90,
      previousBet: 15,
      baseUnit: 15,
      trueCount: 4,
      lastRoundLost: true,
    });
    expect(h2d.heat).toBeGreaterThan(h6d.heat);

    const backoff = evaluatePitHeat(88, {
      rulePreset: RULE_PRESETS['2D_H17_NDAS'],
      placedBet: 150,
      previousBet: 15,
      baseUnit: 15,
      trueCount: 4,
      lastRoundLost: true,
    });
    expect(backoff.heat).toBe(100);
    expect(backoff.triggeredBackOff).toBe(true);
    expect(backoff.reasons.length).toBeGreaterThan(0);
  });
});
