import { DEFAULT_BET_RAMP_2D, DEFAULT_BET_RAMP_6D } from './betting.ts';
import { DEFAULT_TABLE_CONFIG } from './gameMachine.ts';
import { createEmptyStatsEntry, createInitialTrainerData } from './stats.ts';
import type { PersistedTrainerData, TableConfig } from './types.ts';

export const STORAGE_KEY = 'el-cortez-bj-trainer:v1';

export function loadTrainerData(): PersistedTrainerData {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialTrainerData();
    const parsed = JSON.parse(raw) as Partial<PersistedTrainerData>;
    return normalizeTrainerData(parsed);
  } catch {
    return createInitialTrainerData();
  }
}

export function saveTrainerData(data: PersistedTrainerData): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function normalizeTrainerData(
  parsed: Partial<PersistedTrainerData>
): PersistedTrainerData {
  const fresh = createInitialTrainerData();
  const rawCfg = (parsed.config ?? {}) as Partial<TableConfig> & {
    tablematesCount?: number;
  };
  const migratedTotalSeats =
    typeof rawCfg.totalSeats === 'number'
      ? rawCfg.totalSeats
      : typeof rawCfg.tablematesCount === 'number'
        ? rawCfg.tablematesCount + 1
        : DEFAULT_TABLE_CONFIG.totalSeats;
  const totalSeats = Math.max(1, Math.min(7, Math.round(migratedTotalSeats)));
  const rawPlayerSeat =
    typeof rawCfg.playerSeatIndex === 'number'
      ? rawCfg.playerSeatIndex
      : Math.floor(totalSeats / 2);
  const playerSeatIndex = Math.max(0, Math.min(totalSeats - 1, Math.round(rawPlayerSeat)));

  return {
    version: 1,
    config: {
      ...DEFAULT_TABLE_CONFIG,
      ...rawCfg,
      totalSeats,
      playerSeatIndex,
      betRamp2D: parsed.config?.betRamp2D ?? DEFAULT_BET_RAMP_2D,
      betRamp6D: parsed.config?.betRamp6D ?? DEFAULT_BET_RAMP_6D,
    },
    statsByPreset: {
      '2D_H17_NDAS': {
        ...createEmptyStatsEntry('2D_H17_NDAS'),
        ...(parsed.statsByPreset?.['2D_H17_NDAS'] ?? {}),
      },
      '2D_H17_DAS': {
        ...createEmptyStatsEntry('2D_H17_DAS'),
        ...(parsed.statsByPreset?.['2D_H17_DAS'] ?? {}),
      },
      '6D_H17_DAS': {
        ...createEmptyStatsEntry('6D_H17_DAS'),
        ...(parsed.statsByPreset?.['6D_H17_DAS'] ?? {}),
      },
    },
    pnlSeries: Array.isArray(parsed.pnlSeries) ? parsed.pnlSeries : fresh.pnlSeries,
    countdownRecords: Array.isArray(parsed.countdownRecords)
      ? parsed.countdownRecords
      : fresh.countdownRecords,
    estimationRecords: Array.isArray(parsed.estimationRecords)
      ? parsed.estimationRecords
      : fresh.estimationRecords,
    lastSavedAt: typeof parsed.lastSavedAt === 'number' ? parsed.lastSavedAt : Date.now(),
  };
}

export function exportTrainerDataJSON(data: PersistedTrainerData): string {
  return JSON.stringify(data, null, 2);
}

export function importTrainerDataJSON(json: string): {
  data: PersistedTrainerData | null;
  error: string | null;
} {
  try {
    const parsed = JSON.parse(json) as Partial<PersistedTrainerData>;
    if (!parsed || typeof parsed !== 'object') {
      return { data: null, error: 'Invalid JSON file format.' };
    }
    return { data: normalizeTrainerData(parsed), error: null };
  } catch (err) {
    return {
      data: null,
      error: err instanceof Error ? err.message : 'Unable to parse JSON.',
    };
  }
}
