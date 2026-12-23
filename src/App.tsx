import { useCallback, useEffect, useRef, useState } from 'react';
import { BackOffModal } from './components/BackOffModal.tsx';
import { CasinoTableView } from './components/CasinoTableView.tsx';
import { CountCheckpointModal } from './components/CountCheckpointModal.tsx';
import { DrillsView } from './components/DrillsView.tsx';
import { SettingsModal } from './components/SettingsModal.tsx';
import { ShoeDebriefModal } from './components/ShoeDebriefModal.tsx';
import { ShortcutsModal } from './components/ShortcutsModal.tsx';
import { StatsView } from './components/StatsView.tsx';
import { StrategyChartDrawer } from './components/StrategyChartDrawer.tsx';
import {
  applyPlayerAction,
  clampSeatSettings,
  createTableState,
  dealRound,
  dismissCheckpoint,
  finishRoundToNextBet,
  resolveInsurance,
  setBet,
  startDealRound,
  stepDeal,
  stepDealer,
  stepTablemate,
  submitCheckpointAnswer,
  updateSeatLayout,
} from './engine/gameMachine.ts';
import { getRulePreset } from './engine/rules.ts';
import {
  createInitialTrainerData,
  recordBetGrade,
  recordCheckpointGrade,
  recordCountdownDrill,
  recordEstimationDrill,
  recordInsuranceDecision,
  recordRoundSettlement,
  recordShoeCompleted,
  recordStrategyDecision,
} from './engine/stats.ts';
import { loadTrainerData, saveTrainerData } from './engine/storage.ts';
import type {
  CountdownDrillRecord,
  DealSpeed,
  EstimationDrillRecord,
  InsuranceDecision,
  PersistedTrainerData,
  PlayerAction,
  PrimaryGameMode,
  ShoeAuditState,
  StrategyActionLog,
  TableConfig,
  TableState,
} from './engine/types.ts';
import { useKeyboardShortcuts } from './hooks/useKeyboardShortcuts.ts';

type ActiveView = 'table' | 'drills' | 'stats';

// Live-casino card dealing cadence (ms per card dealt) and tablemate/dealer action cadence.
const DEAL_CARD_DELAY_MS: Record<DealSpeed, number> = {
  slow: 650,
  normal: 340,
  fast: 160,
  instant: 0,
};

const ACTION_DELAY_MS: Record<DealSpeed, number> = {
  slow: 950,
  normal: 580,
  fast: 280,
  instant: 20,
};

export default function App() {
  const [data, setData] = useState<PersistedTrainerData>(() => loadTrainerData());
  const [tableState, setTableState] = useState<TableState>(() =>
    createTableState(loadTrainerData().config)
  );
  const tableStateRef = useRef<TableState>(tableState);
  tableStateRef.current = tableState;

  const [activeView, setActiveView] = useState<ActiveView>('table');
  const [chartOpen, setChartOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [manualCheckpointOpen, setManualCheckpointOpen] = useState(false);
  const [debriefAudit, setDebriefAudit] = useState<ShoeAuditState | null>(null);

  const config = data.config;
  const activePreset = getRulePreset(config.gameMode, config.dasOn2D);

  useEffect(() => {
    saveTrainerData(data);
  }, [data]);

  const commitTableState = useCallback((next: TableState) => {
    tableStateRef.current = next;
    setTableState(next);
  }, []);

  const updateConfig = useCallback(
    (patch: Partial<TableConfig>, resetBankroll = false) => {
      const merged = { ...config, ...patch };
      const clampedSeats = clampSeatSettings(merged.totalSeats, merged.playerSeatIndex);
      const nextConfig: TableConfig = {
        ...merged,
        totalSeats: clampedSeats.totalSeats,
        playerSeatIndex: clampedSeats.playerSeatIndex,
      };
      setData((prev) => ({ ...prev, config: nextConfig, lastSavedAt: Date.now() }));
      const nextPreset = getRulePreset(nextConfig.gameMode, nextConfig.dasOn2D);
      let nextTable: TableState = {
        ...tableStateRef.current,
        rulePreset: nextPreset,
        authenticPitchMode: nextPreset.supportsPitchMode && nextConfig.authenticPitchMode,
        bankroll: resetBankroll ? nextConfig.bankroll : tableStateRef.current.bankroll,
        pitHeat: patch.pitHeatEnabled === false ? 0 : tableStateRef.current.pitHeat,
      };
      if (
        nextTable.phase === 'BETTING' &&
        (patch.totalSeats !== undefined || patch.playerSeatIndex !== undefined)
      ) {
        nextTable = updateSeatLayout(
          nextTable,
          nextConfig.totalSeats,
          nextConfig.playerSeatIndex
        );
      }
      commitTableState(nextTable);
    },
    [config, commitTableState]
  );

  const handleSwitchGameMode = useCallback(
    (mode: PrimaryGameMode, dasOn2D?: boolean) => {
      const nextDas = dasOn2D !== undefined ? dasOn2D : config.dasOn2D;
      const nextConfig: TableConfig = { ...config, gameMode: mode, dasOn2D: nextDas };
      setData((prev) => ({ ...prev, config: nextConfig, lastSavedAt: Date.now() }));
      const prev = tableStateRef.current;
      const fresh = createTableState(nextConfig, {
        shoeNumber: prev.shoe.shoeNumber + 1,
      });
      commitTableState({
        ...fresh,
        bankroll: prev.bankroll,
        totalRoundsPlayed: prev.totalRoundsPlayed,
      });
    },
    [config, commitTableState]
  );

  const handleSetBet = useCallback(
    (amount: number) => {
      commitTableState(setBet(tableStateRef.current, amount, config));
    },
    [config, commitTableState]
  );

  const handleDeal = useCallback(() => {
    const prev = tableStateRef.current;
    const next =
      config.dealSpeed === 'instant'
        ? dealRound(prev, config)
        : startDealRound(prev, config);
    if (next === prev) return;
    commitTableState(next);
    setData((d) => {
      let updated = next.currentBetGrade
        ? recordBetGrade(d, next.rulePreset.id, next.currentBetGrade)
        : d;
      if (next.phase === 'SETTLEMENT' && next.lastRoundSummary) {
        const s = next.lastRoundSummary;
        updated = recordRoundSettlement(updated, next.rulePreset.id, s.netDelta, s.handEV);
      }
      return updated;
    });
  }, [config, commitTableState]);

  const handleInsurance = useCallback(
    (decision: InsuranceDecision) => {
      const prev = tableStateRef.current;
      const next = resolveInsurance(prev, decision, config);
      if (next === prev) return;
      commitTableState(next);
      setData((d) => {
        let updated = recordInsuranceDecision(
          d,
          next.rulePreset.id,
          decision === 'DECLINE',
          next.pendingRoundInsuranceError
        );
        if (next.phase === 'SETTLEMENT' && next.lastRoundSummary) {
          updated = recordRoundSettlement(
            updated,
            next.rulePreset.id,
            next.lastRoundSummary.netDelta,
            next.lastRoundSummary.handEV
          );
        }
        return updated;
      });
    },
    [config, commitTableState]
  );

  const handlePlayerAction = useCallback(
    (action: PlayerAction) => {
      const prev = tableStateRef.current;
      const next = applyPlayerAction(prev, action, config);
      if (next === prev) return;
      commitTableState(next);
      const newestLog =
        next.pendingRoundStrategyErrors[next.pendingRoundStrategyErrors.length - 1];
      if (newestLog) {
        setData((d) => recordStrategyDecision(d, newestLog));
      }
    },
    [config, commitTableState]
  );

  // Automatic live-casino paced steps for dealing, tablemates, and dealer turns
  useEffect(() => {
    if (
      tableState.phase !== 'DEALING' &&
      tableState.phase !== 'TABLEMATES_BEFORE' &&
      tableState.phase !== 'TABLEMATES_AFTER' &&
      tableState.phase !== 'DEALER_TURN'
    ) {
      return;
    }

    const delay =
      tableState.phase === 'DEALING'
        ? DEAL_CARD_DELAY_MS[config.dealSpeed]
        : ACTION_DELAY_MS[config.dealSpeed];

    const timer = window.setTimeout(() => {
      const prev = tableStateRef.current;
      if (prev.phase === 'DEALING') {
        const next = stepDeal(prev, config);
        commitTableState(next);
        if (next.phase === 'SETTLEMENT' && next.lastRoundSummary) {
          const s = next.lastRoundSummary;
          setData((d) =>
            recordRoundSettlement(d, next.rulePreset.id, s.netDelta, s.handEV)
          );
        }
      } else if (prev.phase === 'TABLEMATES_BEFORE' || prev.phase === 'TABLEMATES_AFTER') {
        commitTableState(stepTablemate(prev));
      } else if (prev.phase === 'DEALER_TURN') {
        const next = stepDealer(prev, config);
        commitTableState(next);
        if (next.phase === 'SETTLEMENT' && next.lastRoundSummary) {
          const s = next.lastRoundSummary;
          setData((d) =>
            recordRoundSettlement(d, next.rulePreset.id, s.netDelta, s.handEV)
          );
        }
      }
    }, delay);

    return () => window.clearTimeout(timer);
  }, [tableState, config, commitTableState]);

  const handleNextRound = useCallback(() => {
    const prev = tableStateRef.current;
    if (prev.phase !== 'SETTLEMENT') return;

    const auditSnapshot = prev.shoeAudit;
    const wasCutCard = prev.pendingShuffleAfterRound || prev.shoe.cutCardReached;
    const { state: next, shuffled } = finishRoundToNextBet(prev, config);
    commitTableState(next);

    if (shuffled) {
      setData((d) => recordShoeCompleted(d, prev.rulePreset.id));
      if (config.coachingMode === 'test' && wasCutCard) {
        setDebriefAudit(auditSnapshot);
      }
    }
  }, [config, commitTableState]);

  const handleForceShuffle = useCallback(() => {
    const { state: next } = finishRoundToNextBet(tableStateRef.current, config, {
      forceShuffle: true,
    });
    commitTableState(next);
  }, [config, commitTableState]);

  const handleCheckpointSubmit = useCallback(
    (rc: number, tc: number, decks?: number) => {
      const prev = tableStateRef.current;
      const { state: next, grade } = submitCheckpointAnswer(prev, rc, tc, decks);
      commitTableState(next);
      setData((d) => recordCheckpointGrade(d, prev.rulePreset.id, grade));
      return grade;
    },
    [commitTableState]
  );

  const handleCheckpointClose = useCallback(() => {
    setManualCheckpointOpen(false);
    commitTableState(dismissCheckpoint(tableStateRef.current));
  }, [commitTableState]);

  const handleRecordCountdown = useCallback((record: CountdownDrillRecord) => {
    setData((d) => recordCountdownDrill(d, record));
  }, []);

  const handleRecordStrategyDrill = useCallback((log: StrategyActionLog) => {
    setData((d) => recordStrategyDecision(d, log));
  }, []);

  const handleRecordEstimation = useCallback((record: EstimationDrillRecord) => {
    setData((d) => recordEstimationDrill(d, record));
  }, []);

  const handleResetStats = useCallback(
    (scope: 'stats' | 'all') => {
      if (scope === 'all') {
        const fresh = createInitialTrainerData();
        setData(fresh);
        commitTableState(createTableState(fresh.config));
      } else {
        setData((prev) => {
          const fresh = createInitialTrainerData();
          return { ...fresh, config: prev.config };
        });
      }
    },
    [commitTableState]
  );

  const modalBlocking =
    chartOpen ||
    settingsOpen ||
    shortcutsOpen ||
    manualCheckpointOpen ||
    tableState.backOffModalOpen ||
    debriefAudit !== null ||
    tableState.checkpointDue !== null;

  useKeyboardShortcuts({
    onKey: (key, e) => {
      const k = key.toLowerCase();
      if (k === 'g') {
        e.preventDefault();
        setChartOpen((v) => !v);
        return;
      }
      if (key === '?') {
        e.preventDefault();
        setShortcutsOpen((v) => !v);
        return;
      }
      if (key === 'Escape') {
        setChartOpen(false);
        setSettingsOpen(false);
        setShortcutsOpen(false);
        return;
      }

      if (activeView !== 'table' || modalBlocking) return;

      if (k === 'c' && config.coachingMode === 'practice') {
        e.preventDefault();
        setManualCheckpointOpen(true);
        return;
      }

      const t = tableStateRef.current;
      if (t.phase === 'BETTING') {
        if (key === '1') handleSetBet(t.currentBet + 5);
        else if (key === '2') handleSetBet(t.currentBet + 15);
        else if (key === '3') handleSetBet(t.currentBet + 25);
        else if (key === '4') handleSetBet(t.currentBet + 100);
        else if (k === 'x' || key === 'Backspace') {
          e.preventDefault();
          handleSetBet(0);
        } else if (k === 'r') handleSetBet(t.lastBet || config.baseUnit);
        else if (key === ' ' || key === 'Enter') {
          e.preventDefault();
          handleDeal();
        }
      } else if (t.phase === 'INSURANCE') {
        if (k === 'n') handleInsurance('DECLINE');
        else if (k === 'y' || k === 'i') handleInsurance('TAKE');
      } else if (t.phase === 'PLAYER_TURN') {
        if (k === 'h') handlePlayerAction('HIT');
        else if (k === 's') handlePlayerAction('STAND');
        else if (k === 'd') handlePlayerAction('DOUBLE');
        else if (k === 'p') handlePlayerAction('SPLIT');
      } else if (t.phase === 'SETTLEMENT') {
        if (key === ' ' || key === 'Enter') {
          e.preventDefault();
          handleNextRound();
        }
      }
    },
  });

  const activeCheckpointReason =
    manualCheckpointOpen ? 'manual' : tableState.checkpointDue;

  return (
    <div className="app-shell">
      <header className="top-nav">
        <div className="brand">
          <div className="brand-mark" aria-hidden="true">
            EC
          </div>
          <div className="brand-text">
            <h1>El Cortez Blackjack Trainer</h1>
            <div className="brand-sub">Hi-Lo Counting · Pure Basic Strategy</div>
          </div>
        </div>

        <nav className="nav-tabs" aria-label="Primary Views">
          <button
            type="button"
            id="nav-table"
            className={`nav-tab ${activeView === 'table' ? 'active' : ''}`}
            onClick={() => setActiveView('table')}
          >
            Table
          </button>
          <button
            type="button"
            id="nav-drills"
            className={`nav-tab ${activeView === 'drills' ? 'active' : ''}`}
            onClick={() => setActiveView('drills')}
          >
            Drills
          </button>
          <button
            type="button"
            id="nav-stats"
            className={`nav-tab ${activeView === 'stats' ? 'active' : ''}`}
            onClick={() => setActiveView('stats')}
          >
            Statistics
          </button>
        </nav>

        <div className="top-actions">
          <button
            type="button"
            id="btn-open-chart"
            className="btn btn-sm"
            onClick={() => setChartOpen(true)}
          >
            Strategy Chart <span className="kbd-hint">G</span>
          </button>
          <button
            type="button"
            id="btn-open-settings"
            className="btn btn-sm"
            onClick={() => setSettingsOpen(true)}
          >
            Betting &amp; Rules
          </button>
          <button
            type="button"
            id="btn-open-shortcuts"
            className="btn btn-ghost btn-sm"
            onClick={() => setShortcutsOpen(true)}
            aria-label="Keyboard shortcuts"
          >
            ?
          </button>
        </div>
      </header>

      <main className="main-container">
        {activeView === 'table' && (
          <CasinoTableView
            state={tableState}
            config={config}
            onUpdateConfig={(patch) => updateConfig(patch)}
            onSwitchGameMode={handleSwitchGameMode}
            onSetBet={handleSetBet}
            onDeal={handleDeal}
            onInsurance={handleInsurance}
            onAction={handlePlayerAction}
            onNextRound={handleNextRound}
            onForceShuffle={handleForceShuffle}
            onOpenCheckCount={() => setManualCheckpointOpen(true)}
            onPeekCount={() =>
              commitTableState({
                ...tableStateRef.current,
                peekCountThisShoe: tableStateRef.current.peekCountThisShoe + 1,
              })
            }
            onOpenStrategyChart={() => setChartOpen(true)}
            onOpenSettings={() => setSettingsOpen(true)}
          />
        )}

        {activeView === 'drills' && (
          <DrillsView
            config={config}
            activePresetId={activePreset.id}
            statsByPreset={data.statsByPreset}
            onRecordCountdown={handleRecordCountdown}
            onRecordStrategyLog={handleRecordStrategyDrill}
            onRecordEstimation={handleRecordEstimation}
          />
        )}

        {activeView === 'stats' && (
          <StatsView
            data={data}
            onImportData={(imported) => {
              setData(imported);
              commitTableState(createTableState(imported.config));
            }}
            onResetStats={handleResetStats}
          />
        )}
      </main>

      {/* Modals & Drawers */}
      {chartOpen && (
        <StrategyChartDrawer
          activePresetId={activePreset.id}
          onClose={() => setChartOpen(false)}
        />
      )}

      {settingsOpen && (
        <SettingsModal
          config={config}
          currentBankroll={tableState.bankroll}
          onUpdateConfig={updateConfig}
          onClose={() => setSettingsOpen(false)}
        />
      )}

      {shortcutsOpen && <ShortcutsModal onClose={() => setShortcutsOpen(false)} />}

      {activeCheckpointReason && (
        <CountCheckpointModal
          reason={activeCheckpointReason}
          onSubmit={handleCheckpointSubmit}
          onClose={handleCheckpointClose}
        />
      )}

      {tableState.backOffModalOpen && (
        <BackOffModal
          reasons={tableState.lastHeatReasons}
          ruleShortLabel={tableState.rulePreset.shortLabel}
          onDismissContinue={() =>
            commitTableState({
              ...tableStateRef.current,
              pitHeat: 60,
              backOffModalOpen: false,
            })
          }
          onFreshTable={() => handleForceShuffle()}
        />
      )}

      {debriefAudit && (
        <ShoeDebriefModal
          audit={debriefAudit}
          onStartNextShoe={() => setDebriefAudit(null)}
        />
      )}
    </div>
  );
}
