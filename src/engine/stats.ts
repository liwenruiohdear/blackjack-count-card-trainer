import { RULE_PRESET_IDS } from './rules.ts';
import type {
  BetGrade,
  CountdownDrillRecord,
  CountCheckpointGrade,
  EstimationDrillRecord,
  PersistedTrainerData,
  RulePresetId,
  StatsEntry,
  StrategyActionLog,
  InsuranceActionLog,
} from './types.ts';
import { DEFAULT_TABLE_CONFIG } from './gameMachine.ts';

export function createEmptyStatsEntry(rulePresetId: RulePresetId): StatsEntry {
  return {
    rulePresetId,
    handsPlayed: 0,
    shoesCompleted: 0,
    strategyAttempts: 0,
    strategyCorrect: 0,
    hardAttempts: 0,
    hardCorrect: 0,
    softAttempts: 0,
    softCorrect: 0,
    pairAttempts: 0,
    pairCorrect: 0,
    insuranceAttempts: 0,
    insuranceCorrect: 0,
    currentStreak: 0,
    bestStreak: 0,
    evLostUnits: 0,
    evLostDollars: 0,
    cellStats: {},
    recentMistakes: [],
    rcCheckpoints: 0,
    rcExact: 0,
    rcTotalAbsError: 0,
    tcCheckpoints: 0,
    tcExact: 0,
    tcWithinTolerance: 0,
    betAttempts: 0,
    betExact: 0,
    betTotalUnitDeviation: 0,
    actualPnL: 0,
    theoreticalEV: 0,
  };
}

export function createInitialTrainerData(): PersistedTrainerData {
  return {
    version: 1,
    config: DEFAULT_TABLE_CONFIG,
    statsByPreset: {
      '2D_H17_NDAS': createEmptyStatsEntry('2D_H17_NDAS'),
      '2D_H17_DAS': createEmptyStatsEntry('2D_H17_DAS'),
      '6D_H17_DAS': createEmptyStatsEntry('6D_H17_DAS'),
    },
    pnlSeries: [],
    countdownRecords: [],
    estimationRecords: [],
    lastSavedAt: Date.now(),
  };
}

export function recordStrategyDecision(
  data: PersistedTrainerData,
  log: StrategyActionLog
): PersistedTrainerData {
  const prev = data.statsByPreset[log.rulePresetId] ?? createEmptyStatsEntry(log.rulePresetId);
  const cellKey = `${log.rowKey}:${log.dealerUpcard}`;
  const prevCell = prev.cellStats[cellKey] ?? {
    attempts: 0,
    correct: 0,
    mistakeCounts: {},
  };

  const nextMistakeCounts = { ...prevCell.mistakeCounts };
  if (!log.isCorrect) {
    nextMistakeCounts[log.chosenAction] = (nextMistakeCounts[log.chosenAction] ?? 0) + 1;
  }

  const nextStreak = log.isCorrect ? prev.currentStreak + 1 : 0;

  const updated: StatsEntry = {
    ...prev,
    strategyAttempts: prev.strategyAttempts + 1,
    strategyCorrect: prev.strategyCorrect + (log.isCorrect ? 1 : 0),
    hardAttempts: prev.hardAttempts + (log.category === 'hard' ? 1 : 0),
    hardCorrect: prev.hardCorrect + (log.category === 'hard' && log.isCorrect ? 1 : 0),
    softAttempts: prev.softAttempts + (log.category === 'soft' ? 1 : 0),
    softCorrect: prev.softCorrect + (log.category === 'soft' && log.isCorrect ? 1 : 0),
    pairAttempts: prev.pairAttempts + (log.category === 'pair' ? 1 : 0),
    pairCorrect: prev.pairCorrect + (log.category === 'pair' && log.isCorrect ? 1 : 0),
    currentStreak: nextStreak,
    bestStreak: Math.max(prev.bestStreak, nextStreak),
    evLostUnits: Number((prev.evLostUnits + log.evCostUnits).toFixed(4)),
    evLostDollars: Number((prev.evLostDollars + log.evCostDollars).toFixed(2)),
    cellStats: {
      ...prev.cellStats,
      [cellKey]: {
        attempts: prevCell.attempts + 1,
        correct: prevCell.correct + (log.isCorrect ? 1 : 0),
        mistakeCounts: nextMistakeCounts,
      },
    },
    recentMistakes: !log.isCorrect
      ? [log, ...prev.recentMistakes].slice(0, 120)
      : prev.recentMistakes,
  };

  return {
    ...data,
    statsByPreset: {
      ...data.statsByPreset,
      [log.rulePresetId]: updated,
    },
    lastSavedAt: Date.now(),
  };
}

export function recordInsuranceDecision(
  data: PersistedTrainerData,
  rulePresetId: RulePresetId,
  isCorrect: boolean,
  errorLog: InsuranceActionLog | null
): PersistedTrainerData {
  const prev = data.statsByPreset[rulePresetId] ?? createEmptyStatsEntry(rulePresetId);
  const updated: StatsEntry = {
    ...prev,
    insuranceAttempts: prev.insuranceAttempts + 1,
    insuranceCorrect: prev.insuranceCorrect + (isCorrect ? 1 : 0),
    evLostUnits: Number((prev.evLostUnits + (errorLog?.evCostUnits ?? 0)).toFixed(4)),
    evLostDollars: Number((prev.evLostDollars + (errorLog?.evCostDollars ?? 0)).toFixed(2)),
  };
  return {
    ...data,
    statsByPreset: {
      ...data.statsByPreset,
      [rulePresetId]: updated,
    },
    lastSavedAt: Date.now(),
  };
}

export function recordBetGrade(
  data: PersistedTrainerData,
  rulePresetId: RulePresetId,
  betGrade: BetGrade
): PersistedTrainerData {
  const prev = data.statsByPreset[rulePresetId] ?? createEmptyStatsEntry(rulePresetId);
  const updated: StatsEntry = {
    ...prev,
    betAttempts: prev.betAttempts + 1,
    betExact: prev.betExact + (betGrade.exactMatch ? 1 : 0),
    betTotalUnitDeviation: Number(
      (prev.betTotalUnitDeviation + betGrade.unitDeviation).toFixed(3)
    ),
  };
  return {
    ...data,
    statsByPreset: {
      ...data.statsByPreset,
      [rulePresetId]: updated,
    },
    lastSavedAt: Date.now(),
  };
}

export function recordCheckpointGrade(
  data: PersistedTrainerData,
  rulePresetId: RulePresetId,
  grade: CountCheckpointGrade
): PersistedTrainerData {
  const prev = data.statsByPreset[rulePresetId] ?? createEmptyStatsEntry(rulePresetId);
  const updated: StatsEntry = {
    ...prev,
    rcCheckpoints: prev.rcCheckpoints + 1,
    rcExact: prev.rcExact + (grade.rcExact ? 1 : 0),
    rcTotalAbsError: prev.rcTotalAbsError + Math.abs(grade.rcError),
    tcCheckpoints: prev.tcCheckpoints + 1,
    tcExact: prev.tcExact + (grade.tcExact ? 1 : 0),
    tcWithinTolerance: prev.tcWithinTolerance + (grade.tcWithinHalfDeckTolerance ? 1 : 0),
  };
  return {
    ...data,
    statsByPreset: {
      ...data.statsByPreset,
      [rulePresetId]: updated,
    },
    lastSavedAt: Date.now(),
  };
}

export function recordRoundSettlement(
  data: PersistedTrainerData,
  rulePresetId: RulePresetId,
  netDelta: number,
  handEV: number
): PersistedTrainerData {
  const prev = data.statsByPreset[rulePresetId] ?? createEmptyStatsEntry(rulePresetId);
  const updated: StatsEntry = {
    ...prev,
    handsPlayed: prev.handsPlayed + 1,
    actualPnL: Number((prev.actualPnL + netDelta).toFixed(2)),
    theoreticalEV: Number((prev.theoreticalEV + handEV).toFixed(2)),
  };

  const lastPoint = data.pnlSeries[data.pnlSeries.length - 1];
  const nextPoint = {
    index: (lastPoint?.index ?? 0) + 1,
    timestamp: Date.now(),
    rulePresetId,
    actualPnL: Number(((lastPoint?.actualPnL ?? 0) + netDelta).toFixed(2)),
    theoreticalEV: Number(((lastPoint?.theoreticalEV ?? 0) + handEV).toFixed(2)),
  };

  return {
    ...data,
    statsByPreset: {
      ...data.statsByPreset,
      [rulePresetId]: updated,
    },
    pnlSeries: [...data.pnlSeries, nextPoint].slice(-500),
    lastSavedAt: Date.now(),
  };
}

export function recordShoeCompleted(
  data: PersistedTrainerData,
  rulePresetId: RulePresetId
): PersistedTrainerData {
  const prev = data.statsByPreset[rulePresetId] ?? createEmptyStatsEntry(rulePresetId);
  return {
    ...data,
    statsByPreset: {
      ...data.statsByPreset,
      [rulePresetId]: {
        ...prev,
        shoesCompleted: prev.shoesCompleted + 1,
      },
    },
    lastSavedAt: Date.now(),
  };
}

export function recordCountdownDrill(
  data: PersistedTrainerData,
  record: CountdownDrillRecord
): PersistedTrainerData {
  return {
    ...data,
    countdownRecords: [record, ...data.countdownRecords].slice(0, 100),
    lastSavedAt: Date.now(),
  };
}

export function recordEstimationDrill(
  data: PersistedTrainerData,
  record: EstimationDrillRecord
): PersistedTrainerData {
  return {
    ...data,
    estimationRecords: [record, ...data.estimationRecords].slice(0, 200),
    lastSavedAt: Date.now(),
  };
}

export function aggregateStats(
  data: PersistedTrainerData,
  filter: RulePresetId | 'ALL'
): StatsEntry {
  if (filter !== 'ALL') {
    return data.statsByPreset[filter] ?? createEmptyStatsEntry(filter);
  }
  const merged = createEmptyStatsEntry('2D_H17_NDAS');
  for (const id of RULE_PRESET_IDS) {
    const e = data.statsByPreset[id];
    if (!e) continue;
    merged.handsPlayed += e.handsPlayed;
    merged.shoesCompleted += e.shoesCompleted;
    merged.strategyAttempts += e.strategyAttempts;
    merged.strategyCorrect += e.strategyCorrect;
    merged.hardAttempts += e.hardAttempts;
    merged.hardCorrect += e.hardCorrect;
    merged.softAttempts += e.softAttempts;
    merged.softCorrect += e.softCorrect;
    merged.pairAttempts += e.pairAttempts;
    merged.pairCorrect += e.pairCorrect;
    merged.insuranceAttempts += e.insuranceAttempts;
    merged.insuranceCorrect += e.insuranceCorrect;
    merged.currentStreak = Math.max(merged.currentStreak, e.currentStreak);
    merged.bestStreak = Math.max(merged.bestStreak, e.bestStreak);
    merged.evLostUnits = Number((merged.evLostUnits + e.evLostUnits).toFixed(4));
    merged.evLostDollars = Number((merged.evLostDollars + e.evLostDollars).toFixed(2));
    merged.rcCheckpoints += e.rcCheckpoints;
    merged.rcExact += e.rcExact;
    merged.rcTotalAbsError += e.rcTotalAbsError;
    merged.tcCheckpoints += e.tcCheckpoints;
    merged.tcExact += e.tcExact;
    merged.tcWithinTolerance += e.tcWithinTolerance;
    merged.betAttempts += e.betAttempts;
    merged.betExact += e.betExact;
    merged.betTotalUnitDeviation = Number(
      (merged.betTotalUnitDeviation + e.betTotalUnitDeviation).toFixed(3)
    );
    merged.actualPnL = Number((merged.actualPnL + e.actualPnL).toFixed(2));
    merged.theoreticalEV = Number((merged.theoreticalEV + e.theoreticalEV).toFixed(2));
    merged.recentMistakes = [...merged.recentMistakes, ...e.recentMistakes]
      .sort((a, b) => b.timestamp - a.timestamp)
      .slice(0, 120);

    for (const [key, cell] of Object.entries(e.cellStats)) {
      const target = merged.cellStats[key] ?? {
        attempts: 0,
        correct: 0,
        mistakeCounts: {},
      };
      target.attempts += cell.attempts;
      target.correct += cell.correct;
      for (const [act, cnt] of Object.entries(cell.mistakeCounts)) {
        const k = act as keyof typeof target.mistakeCounts;
        target.mistakeCounts[k] = (target.mistakeCounts[k] ?? 0) + (cnt ?? 0);
      }
      merged.cellStats[key] = target;
    }
  }
  return merged;
}

export function pct(correct: number, attempts: number): number | null {
  if (attempts === 0) return null;
  return Number(((correct / attempts) * 100).toFixed(1));
}
