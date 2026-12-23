import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  CROSS_PRESET_DIFF_CELLS,
  getCellCode,
  HARD_ROW_KEYS,
  PAIR_ROW_KEYS,
  ROW_LABELS,
  SOFT_ROW_KEYS,
  codeToAction,
} from '../engine/basicStrategy.ts';
import { getSuggestedBet } from '../engine/betting.ts';
import { computeFlooredTrueCount, hiLoValue } from '../engine/counting.ts';
import { DEALER_UPCARDS, RULE_PRESET_IDS, RULE_PRESETS } from '../engine/rules.ts';
import { buildOrderedDeck, createCard, shuffleCards } from '../engine/shoe.ts';
import type {
  Card,
  CountdownDrillRecord,
  DealerUpcard,
  EstimationDrillRecord,
  PlayerAction,
  Rank,
  RulePresetId,
  StatsEntry,
  StrategyActionLog,
  StrategyCategory,
  TableConfig,
} from '../engine/types.ts';
import { DiscardTray } from './DiscardTray.tsx';
import { PlayingCard } from './PlayingCard.tsx';
import { useKeyboardShortcuts } from '../hooks/useKeyboardShortcuts.ts';

interface DrillsViewProps {
  config: TableConfig;
  activePresetId: RulePresetId;
  statsByPreset: Record<RulePresetId, StatsEntry>;
  onRecordCountdown: (record: CountdownDrillRecord) => void;
  onRecordStrategyLog: (log: StrategyActionLog) => void;
  onRecordEstimation: (record: EstimationDrillRecord) => void;
}

type DrillTab = 'countdown' | 'strategy' | 'estimation';

export function DrillsView({
  config,
  activePresetId,
  statsByPreset,
  onRecordCountdown,
  onRecordStrategyLog,
  onRecordEstimation,
}: DrillsViewProps) {
  const [tab, setTab] = useState<DrillTab>('countdown');

  return (
    <div>
      <div className="view-header">
        <div>
          <h2>Focused Skill Drills</h2>
          <p>Isolate Hi-Lo countdown speed, rule-specific Basic Strategy, and Discard Tray True Count estimation.</p>
        </div>
        <div className="segmented">
          <button
            type="button"
            id="drill-tab-countdown"
            className={tab === 'countdown' ? 'active' : ''}
            onClick={() => setTab('countdown')}
          >
            Deck Countdown
          </button>
          <button
            type="button"
            id="drill-tab-strategy"
            className={tab === 'strategy' ? 'active' : ''}
            onClick={() => setTab('strategy')}
          >
            Basic Strategy Flashcards
          </button>
          <button
            type="button"
            id="drill-tab-estimation"
            className={tab === 'estimation' ? 'active' : ''}
            onClick={() => setTab('estimation')}
          >
            True Count &amp; Tray
          </button>
        </div>
      </div>

      {tab === 'countdown' && (
        <DeckCountdownDrill
          fourColor={config.fourColorDeck}
          onComplete={onRecordCountdown}
        />
      )}
      {tab === 'strategy' && (
        <BasicStrategyDrill
          initialPreset={activePresetId}
          statsByPreset={statsByPreset}
          fourColor={config.fourColorDeck}
          onRecordLog={onRecordStrategyLog}
        />
      )}
      {tab === 'estimation' && (
        <EstimationDrill
          config={config}
          initialPreset={activePresetId}
          onComplete={onRecordEstimation}
        />
      )}
    </div>
  );
}

/* ---------------- Drill 1: Deck Countdown Speed Drill ---------------- */
function DeckCountdownDrill({
  fourColor,
  onComplete,
}: {
  fourColor: boolean;
  onComplete: (record: CountdownDrillRecord) => void;
}) {
  const [decks, setDecks] = useState<1 | 2>(1);
  const [cardsPerFlip, setCardsPerFlip] = useState<1 | 2>(1);
  const [burnCount, setBurnCount] = useState(1);
  const [autoMode, setAutoMode] = useState(false);
  const [autoIntervalMs, setAutoIntervalMs] = useState(800);

  const [status, setStatus] = useState<'idle' | 'running' | 'answer' | 'done'>('idle');
  const [remaining, setRemaining] = useState<Card[]>([]);
  const [burnCards, setBurnCards] = useState<Card[]>([]);
  const [currentFlip, setCurrentFlip] = useState<Card[]>([]);
  const [startedAt, setStartedAt] = useState<number>(0);
  const [elapsedMs, setElapsedMs] = useState<number>(0);
  const [submittedRC, setSubmittedRC] = useState('0');
  const [result, setResult] = useState<CountdownDrillRecord | null>(null);

  const startDrill = () => {
    const raw: Card[] = [];
    for (let i = 0; i < decks; i += 1) {
      raw.push(...buildOrderedDeck(i, true));
    }
    const shuffled = shuffleCards(raw);
    const burned = shuffled.splice(0, burnCount).map((c) => ({ ...c, faceUp: false }));
    setBurnCards(burned);
    setRemaining(shuffled);
    setCurrentFlip([]);
    setResult(null);
    setSubmittedRC('0');
    setStartedAt(Date.now());
    setElapsedMs(0);
    setStatus('running');
  };

  const flipNext = useCallback(() => {
    if (status !== 'running') return;
    if (remaining.length === 0) {
      setElapsedMs(Date.now() - startedAt);
      setStatus('answer');
      return;
    }
    const batch = remaining.slice(0, cardsPerFlip).map((c) => ({ ...c, faceUp: true }));
    const nextRem = remaining.slice(cardsPerFlip);
    setCurrentFlip(batch);
    setRemaining(nextRem);
    if (nextRem.length === 0) {
      setElapsedMs(Date.now() - startedAt);
      // Allow brief glance on last card in manual mode
    }
  }, [status, remaining, cardsPerFlip, startedAt]);

  useEffect(() => {
    if (status !== 'running' || !autoMode) return;
    const t = window.setInterval(() => {
      if (remaining.length === 0) {
        setElapsedMs(Date.now() - startedAt);
        setStatus('answer');
      } else {
        flipNext();
      }
    }, autoIntervalMs);
    return () => window.clearInterval(t);
  }, [status, autoMode, autoIntervalMs, flipNext, remaining.length, startedAt]);

  useEffect(() => {
    if (status !== 'running') return;
    const t = window.setInterval(() => setElapsedMs(Date.now() - startedAt), 100);
    return () => window.clearInterval(t);
  }, [status, startedAt]);

  useKeyboardShortcuts({
    disabled: status !== 'running',
    onKey: (key, e) => {
      if (key === ' ' || key === 'Enter') {
        e.preventDefault();
        flipNext();
      }
    },
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const guess = Number.parseInt(submittedRC, 10);
    if (Number.isNaN(guess)) return;
    // Balanced deck sums to 0, so observed RC + hidden burn sum = 0 => observed RC = -sum(burnCards).
    const burnSum = burnCards.reduce((acc, c) => acc + hiLoValue(c.rank), 0);
    const actualRC = -burnSum;
    const elapsedSeconds = Number((elapsedMs / 1000).toFixed(2));
    const record: CountdownDrillRecord = {
      id: `cd-${Date.now()}`,
      timestamp: Date.now(),
      decks,
      cardsPerFlip,
      burnCards: burnCount,
      elapsedSeconds,
      secondsPerDeck: Number((elapsedSeconds / decks).toFixed(2)),
      submittedRC: guess,
      actualRC,
      correct: guess === actualRC,
    };
    setBurnCards((prev) => prev.map((c) => ({ ...c, faceUp: true })));
    setResult(record);
    setStatus('done');
    onComplete(record);
  };

  const sign = (n: number) => (n > 0 ? `+${n}` : `${n}`);

  return (
    <div className="drill-stage">
      <div className="panel" style={{ padding: 14 }}>
        <div className="controls-row">
          <div className="segmented">
            <button type="button" className={decks === 1 ? 'active' : ''} onClick={() => setDecks(1)}>
              1 Deck (52)
            </button>
            <button type="button" className={decks === 2 ? 'active' : ''} onClick={() => setDecks(2)}>
              2 Decks (104)
            </button>
          </div>
          <div className="segmented">
            <button
              type="button"
              className={cardsPerFlip === 1 ? 'active' : ''}
              onClick={() => setCardsPerFlip(1)}
            >
              1 Card / Flip
            </button>
            <button
              type="button"
              className={cardsPerFlip === 2 ? 'active' : ''}
              onClick={() => setCardsPerFlip(2)}
            >
              2 Cards / Flip
            </button>
          </div>
          <label style={{ fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            Burn Cards
            <select
              className="field-input"
              style={{ width: 'auto', padding: '4px 8px', fontSize: 12 }}
              value={burnCount}
              onChange={(e) => setBurnCount(Number(e.target.value))}
            >
              {[1, 2, 3].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
          <label style={{ fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <input
              type="checkbox"
              checked={autoMode}
              onChange={(e) => setAutoMode(e.target.checked)}
            />
            Auto-Timer
          </label>
          {autoMode && (
            <label style={{ fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              {(autoIntervalMs / 1000).toFixed(1)}s
              <input
                type="range"
                min={300}
                max={2000}
                step={100}
                value={autoIntervalMs}
                onChange={(e) => setAutoIntervalMs(Number(e.target.value))}
              />
            </label>
          )}
        </div>
      </div>

      <div className="drill-felt">
        {status === 'idle' && (
          <div style={{ textAlign: 'center', maxWidth: 460 }}>
            <h3 style={{ fontFamily: 'var(--font-display)', fontSize: 22, margin: '0 0 8px' }}>
              Burn &amp; Countdown Verification
            </h3>
            <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 18 }}>
              {burnCount} card{burnCount > 1 ? 's' : ''} will be hidden face-down before you begin.
              Count through the deck, submit your final Running Count, and verify it cancels the
              hidden burn cards to 0. Benchmark: &lt; 25s / deck.
            </p>
            <button type="button" className="btn btn-primary" id="cd-start-btn" onClick={startDrill}>
              Start Countdown Drill
            </button>
          </div>
        )}

        {status === 'running' && (
          <>
            <div style={{ display: 'flex', gap: 18, fontSize: 13 }} className="mono">
              <span>Cards left: <strong>{remaining.length}</strong></span>
              <span>Time: <strong>{(elapsedMs / 1000).toFixed(1)}s</strong></span>
            </div>

            <div
              style={{ display: 'flex', alignItems: 'center', gap: 16, minHeight: 150, cursor: 'pointer' }}
              onClick={flipNext}
            >
              {currentFlip.length === 0 ? (
                <div className="playing-card card-back large">
                  <div className="card-back-inner">TAP</div>
                </div>
              ) : (
                currentFlip.map((c) => (
                  <PlayingCard key={c.id} card={c} large fourColor={fourColor} />
                ))
              )}
            </div>

            <button type="button" className="btn btn-primary" onClick={flipNext}>
              {remaining.length === 0 ? 'Finish & Enter Count' : 'Next Card'}{' '}
              <span className="kbd-hint">Space</span>
            </button>
          </>
        )}

        {status === 'answer' && (
          <form
            onSubmit={handleSubmit}
            style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14, width: 'min(340px, 100%)' }}
          >
            <div className="mono" style={{ fontSize: 14, color: 'var(--accent-brass-bright)' }}>
              Finished in {(elapsedMs / 1000).toFixed(2)}s ({(elapsedMs / 1000 / decks).toFixed(2)}s / deck)
            </div>
            <div className="field-group" style={{ width: '100%' }}>
              <label className="field-label" htmlFor="cd-guess">
                Final Observed Running Count
              </label>
              <input
                id="cd-guess"
                type="number"
                autoFocus
                className="field-input mono"
                value={submittedRC}
                onChange={(e) => setSubmittedRC(e.target.value)}
              />
            </div>
            <button type="submit" className="btn btn-primary">
              Verify Against Hidden Burn Cards
            </button>
          </form>
        )}

        {status === 'done' && result && (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14 }}>
            <span className={`badge ${result.correct ? 'badge-success' : 'badge-error'}`}>
              {result.correct ? 'Balanced to 0 — Exact!' : 'Count Mismatch'}
            </span>
            <div className="mono" style={{ fontSize: 20, fontWeight: 700 }}>
              You: {sign(result.submittedRC)} · Actual RC: {sign(result.actualRC)} · Speed:{' '}
              {result.secondsPerDeck}s/deck
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Hidden burn cards:</span>
              {burnCards.map((c) => (
                <PlayingCard key={c.id} card={c} compact fourColor={fourColor} />
              ))}
            </div>
            <button type="button" className="btn btn-primary" onClick={startDrill}>
              Run Again
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

/* ---------------- Drill 2: Basic Strategy Flashcards ---------------- */
type StrategyFilter = 'all' | 'hard' | 'soft' | 'pair' | 'diffs' | 'weak';

function buildCardsForRow(category: StrategyCategory, rowKey: string): Card[] {
  if (category === 'pair') {
    const r = rowKey.replace('P_', '') as Rank;
    return [createCard(r, 'spades', true), createCard(r, 'hearts', true)];
  }
  if (category === 'soft') {
    const total = Number(rowKey.replace('S_', ''));
    const other = String(total - 11) as Rank;
    return [createCard('A', 'spades', true), createCard(other, 'hearts', true)];
  }
  const total = rowKey === 'H_8' ? 8 : rowKey === 'H_17' ? 17 : Number(rowKey.replace('H_', ''));
  if (total <= 11) {
    const a = Math.max(2, Math.floor(total / 2));
    const b = total - a;
    if (a === b) {
      return [createCard(String(a - 1) as Rank, 'spades', true), createCard(String(b + 1) as Rank, 'hearts', true)];
    }
    return [createCard(String(a) as Rank, 'spades', true), createCard(String(b) as Rank, 'hearts', true)];
  }
  const b = total - 10;
  return [createCard('10', 'spades', true), createCard(String(b) as Rank, 'hearts', true)];
}

function BasicStrategyDrill({
  initialPreset,
  statsByPreset,
  fourColor,
  onRecordLog,
}: {
  initialPreset: RulePresetId;
  statsByPreset: Record<RulePresetId, StatsEntry>;
  fourColor: boolean;
  onRecordLog: (log: StrategyActionLog) => void;
}) {
  const [presetId, setPresetId] = useState<RulePresetId>(initialPreset);
  const [filter, setFilter] = useState<StrategyFilter>('all');
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [streak, setStreak] = useState(0);

  const pickScenario = useCallback(
    (f: StrategyFilter, pId: RulePresetId) => {
      const presetStats = statsByPreset[pId];
      let pool: { category: StrategyCategory; rowKey: string; upcard: DealerUpcard }[] = [];

      if (f === 'diffs') {
        pool = CROSS_PRESET_DIFF_CELLS.map((d) => ({
          category: d.category,
          rowKey: d.rowKey,
          upcard: d.dealerUpcard,
        }));
      } else {
        const categories: StrategyCategory[] =
          f === 'hard' ? ['hard'] : f === 'soft' ? ['soft'] : f === 'pair' ? ['pair'] : ['hard', 'soft', 'pair'];
        for (const cat of categories) {
          const rows = cat === 'hard' ? HARD_ROW_KEYS : cat === 'soft' ? SOFT_ROW_KEYS : PAIR_ROW_KEYS;
          for (const rk of rows) {
            if (cat === 'hard' && (rk === 'H_8' || rk === 'H_17')) continue;
            for (const u of DEALER_UPCARDS) {
              pool.push({ category: cat, rowKey: rk, upcard: u });
            }
          }
        }
        if (f === 'weak' && presetStats) {
          const weak = pool.filter((item) => {
            const st = presetStats.cellStats[`${item.rowKey}:${item.upcard}`];
            return st && st.attempts > 0 && st.correct / st.attempts < 0.9;
          });
          if (weak.length > 0) pool = weak;
        }
      }

      const pick = pool[Math.floor(Math.random() * pool.length)];
      return {
        ...pick,
        playerCards: buildCardsForRow(pick.category, pick.rowKey),
        dealerCard: createCard(pick.upcard as Rank, 'diamonds', true),
      };
    },
    [statsByPreset]
  );

  const [scenario, setScenario] = useState(() => pickScenario(filter, presetId));

  const nextCard = (f = filter, pId = presetId) => {
    setScenario(pickScenario(f, pId));
  };

  const answer = useCallback(
    (chosen: PlayerAction) => {
      const code = getCellCode(presetId, scenario.category, scenario.rowKey, scenario.upcard);
      const { action: correctAction } = codeToAction(code, true);
      const isCorrect = chosen === correctAction;

      setStreak((s) => (isCorrect ? s + 1 : 0));
      setFeedback({
        ok: isCorrect,
        text: isCorrect
          ? `✓ Correct! ${ROW_LABELS[scenario.rowKey]} vs ${scenario.upcard} → ${correctAction} (${code})`
          : `✗ You picked ${chosen}. ${RULE_PRESETS[presetId].shortLabel}: ${ROW_LABELS[scenario.rowKey]} vs ${scenario.upcard} is ${correctAction} (${code}).`,
      });

      onRecordLog({
        id: `dr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        timestamp: Date.now(),
        rulePresetId: presetId,
        category: scenario.category,
        rowKey: scenario.rowKey,
        rowLabel: ROW_LABELS[scenario.rowKey],
        dealerUpcard: scenario.upcard,
        chosenAction: chosen,
        correctAction,
        correctCode: code,
        isCorrect,
        evCostUnits: isCorrect ? 0 : 0.07,
        evCostDollars: isCorrect ? 0 : 1.05,
        handWager: 15,
        trueCount: 0,
        playerCardsLabel: scenario.playerCards.map((c) => c.rank).join('-'),
        source: 'drill',
      });

      setScenario(pickScenario(filter, presetId));
    },
    [presetId, scenario, onRecordLog, pickScenario, filter]
  );

  useKeyboardShortcuts({
    onKey: (key) => {
      const k = key.toLowerCase();
      if (k === 'h') answer('HIT');
      else if (k === 's') answer('STAND');
      else if (k === 'd') answer('DOUBLE');
      else if (k === 'p') answer('SPLIT');
    },
  });

  return (
    <div className="drill-stage">
      <div className="panel" style={{ padding: 14 }}>
        <div className="controls-row" style={{ justifyContent: 'space-between' }}>
          <div className="segmented">
            {RULE_PRESET_IDS.map((id) => (
              <button
                key={id}
                type="button"
                className={presetId === id ? 'active' : ''}
                onClick={() => {
                  setPresetId(id);
                  nextCard(filter, id);
                }}
              >
                {RULE_PRESETS[id].shortLabel}
              </button>
            ))}
          </div>

          <div className="segmented" style={{ flexWrap: 'wrap' }}>
            {(
              [
                ['all', 'All'],
                ['hard', 'Hard'],
                ['soft', 'Soft'],
                ['pair', 'Pairs'],
                ['diffs', '10 Diffs'],
                ['weak', 'Weak Spots'],
              ] as [StrategyFilter, string][]
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                className={filter === k ? 'active' : ''}
                onClick={() => {
                  setFilter(k);
                  nextCard(k, presetId);
                }}
              >
                {label}
              </button>
            ))}
          </div>

          <span className="badge badge-brass">Streak: {streak}</span>
        </div>
      </div>

      {feedback && (
        <div className={`feedback-banner ${feedback.ok ? 'success' : 'error'}`}>
          <span>{feedback.text}</span>
        </div>
      )}

      <div className="drill-felt">
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
          <span className="tray-label">Dealer Upcard</span>
          <PlayingCard card={scenario.dealerCard} fourColor={fourColor} />
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
          <span className="tray-label">
            Your Hand — {ROW_LABELS[scenario.rowKey]}
          </span>
          <div style={{ display: 'flex', gap: 10 }}>
            {scenario.playerCards.map((c) => (
              <PlayingCard key={c.id} card={c} large fourColor={fourColor} />
            ))}
          </div>
        </div>

        <div className="action-bar">
          <button type="button" className="btn btn-primary" onClick={() => answer('HIT')}>
            Hit <span className="kbd-hint">H</span>
          </button>
          <button type="button" className="btn btn-burgundy" onClick={() => answer('STAND')}>
            Stand <span className="kbd-hint">S</span>
          </button>
          <button type="button" className="btn" onClick={() => answer('DOUBLE')}>
            Double <span className="kbd-hint">D</span>
          </button>
          <button
            type="button"
            className="btn"
            disabled={scenario.category !== 'pair'}
            onClick={() => answer('SPLIT')}
          >
            Split <span className="kbd-hint">P</span>
          </button>
        </div>
      </div>
    </div>
  );
}

/* ---------------- Drill 3: True Count & Discard Tray Estimation ---------------- */
function EstimationDrill({
  config,
  initialPreset,
  onComplete,
}: {
  config: TableConfig;
  initialPreset: RulePresetId;
  onComplete: (record: EstimationDrillRecord) => void;
}) {
  const [presetId, setPresetId] = useState<RulePresetId>(initialPreset);

  const generateScenario = (pId: RulePresetId) => {
    const preset = RULE_PRESETS[pId];
    const total = preset.decks * 52;
    const minDisc = Math.floor(total * 0.15);
    const maxDisc = Math.floor(total * 0.78);
    const discarded = minDisc + Math.floor(Math.random() * (maxDisc - minDisc));
    const unseen = total - discarded;
    const actualDecks = Math.max(0.5, Math.round((unseen / 52) * 2) / 2);
    const rc = Math.floor(Math.random() * 19) - 6; // -6 to +12
    const actualTC = computeFlooredTrueCount(rc, actualDecks);
    const ramp = preset.gameMode === '6D' ? config.betRamp6D : config.betRamp2D;
    const suggested = getSuggestedBet(actualTC, ramp, config.baseUnit, config.baseUnit, 500);
    return {
      total,
      decks: preset.decks,
      discarded,
      rc,
      actualDecks,
      actualTC,
      suggestedBet: suggested.dollars,
    };
  };

  const [scenario, setScenario] = useState(() => generateScenario(presetId));
  const [decksGuess, setDecksGuess] = useState('1.5');
  const [tcGuess, setTcGuess] = useState('0');
  const [betGuess, setBetGuess] = useState(String(config.baseUnit));
  const [feedback, setFeedback] = useState<{
    decksExact: boolean;
    tcExact: boolean;
    betExact: boolean;
    text: string;
  } | null>(null);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const dG = Number.parseFloat(decksGuess);
    const tG = Number.parseInt(tcGuess, 10);
    const bG = Number.parseInt(betGuess, 10);
    const decksExact = Math.abs(dG - scenario.actualDecks) < 0.01;
    const tcExact = tG === scenario.actualTC;
    const betExact = bG === scenario.suggestedBet;
    const sign = (n: number) => (n > 0 ? `+${n}` : `${n}`);

    setFeedback({
      decksExact,
      tcExact,
      betExact,
      text: `Actual: ${scenario.actualDecks.toFixed(1)} decks left · RC ${sign(scenario.rc)} ÷ ${scenario.actualDecks.toFixed(1)} → floored TC ${sign(scenario.actualTC)} · Ramp target $${scenario.suggestedBet}.`,
    });

    onComplete({
      id: `est-${Date.now()}`,
      timestamp: Date.now(),
      rulePresetId: presetId,
      decksExact,
      tcExact,
      betExact,
    });
  };

  const next = (pId = presetId) => {
    setFeedback(null);
    setScenario(generateScenario(pId));
  };

  const sign = (n: number) => (n > 0 ? `+${n}` : `${n}`);

  return (
    <div className="drill-stage">
      <div className="panel" style={{ padding: 14 }}>
        <div className="controls-row">
          <div className="segmented">
            {RULE_PRESET_IDS.map((id) => (
              <button
                key={id}
                type="button"
                className={presetId === id ? 'active' : ''}
                onClick={() => {
                  setPresetId(id);
                  next(id);
                }}
              >
                {RULE_PRESETS[id].shortLabel}
              </button>
            ))}
          </div>
          <span className="badge badge-neutral">Unmarked acrylic — judge by eye</span>
        </div>
      </div>

      <div className="drill-felt">
        <div style={{ display: 'flex', alignItems: 'center', gap: 36, flexWrap: 'wrap', justifyContent: 'center' }}>
          <DiscardTray
            discardedCards={scenario.discarded}
            totalCards={scenario.total}
            decks={scenario.decks}
            showTicks={feedback !== null}
            showLabelCount={feedback !== null}
            large
          />

          <div style={{ display: 'flex', flexDirection: 'column', gap: 14, width: 290 }}>
            <div className="kpi-tile" style={{ textAlign: 'center' }}>
              <div className="kpi-label">Current Running Count</div>
              <div
                className={`kpi-value ${
                  scenario.rc > 0 ? 'pos' : scenario.rc < 0 ? 'neg' : ''
                }`}
                style={{ fontSize: 36 }}
              >
                {sign(scenario.rc)}
              </div>
              <div className="kpi-sub">
                {scenario.decks}-Deck Shoe · Base unit ${config.baseUnit}
              </div>
            </div>

            <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div className="two-col" style={{ gap: 10 }}>
                <div className="field-group">
                  <label className="field-label" htmlFor="est-decks">
                    Decks Left (0.5)
                  </label>
                  <input
                    id="est-decks"
                    type="number"
                    step={0.5}
                    min={0.5}
                    max={scenario.decks}
                    className="field-input mono"
                    value={decksGuess}
                    onChange={(e) => setDecksGuess(e.target.value)}
                  />
                </div>
                <div className="field-group">
                  <label className="field-label" htmlFor="est-tc">
                    True Count
                  </label>
                  <input
                    id="est-tc"
                    type="number"
                    step={1}
                    className="field-input mono"
                    value={tcGuess}
                    onChange={(e) => setTcGuess(e.target.value)}
                  />
                </div>
              </div>
              <div className="field-group">
                <label className="field-label" htmlFor="est-bet">
                  Target Bet Ramp Wager ($)
                </label>
                <input
                  id="est-bet"
                  type="number"
                  step={5}
                  className="field-input mono"
                  value={betGuess}
                  onChange={(e) => setBetGuess(e.target.value)}
                />
              </div>

              {!feedback ? (
                <button type="submit" className="btn btn-primary">
                  Grade Estimate
                </button>
              ) : (
                <button type="button" className="btn btn-primary" onClick={() => next()}>
                  Next Tray Scenario
                </button>
              )}
            </form>
          </div>
        </div>

        {feedback && (
          <div
            className={`feedback-banner ${
              feedback.decksExact && feedback.tcExact && feedback.betExact ? 'success' : 'warning'
            }`}
            style={{ width: 'min(620px, 100%)', marginBottom: 0 }}
          >
            <span>
              <strong>
                Decks {feedback.decksExact ? '✓' : '✗'} · TC {feedback.tcExact ? '✓' : '✗'} · Bet{' '}
                {feedback.betExact ? '✓' : '✗'}:
              </strong>{' '}
              {feedback.text}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
