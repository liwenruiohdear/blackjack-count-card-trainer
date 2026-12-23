import { useEffect, useState } from 'react';
import { getBasicStrategyDecision } from '../engine/basicStrategy.ts';
import { getPlayerEdgePct, getSuggestedBet } from '../engine/betting.ts';
import { getActiveBetRamp, getLiveCountSnapshot } from '../engine/gameMachine.ts';
import {
  canDoubleHand,
  canSplitHand,
  dealerUpcardKey,
  evaluateHand,
  formatHandSummary,
} from '../engine/rules.ts';
import type {
  CoachingMode,
  DealSpeed,
  InsuranceDecision,
  PlayerAction,
  PrimaryGameMode,
  TableConfig,
  TableState,
} from '../engine/types.ts';
import { DiscardTray } from './DiscardTray.tsx';
import { PlayingCard } from './PlayingCard.tsx';
import { ShoeWidget } from './ShoeWidget.tsx';

interface CasinoTableViewProps {
  state: TableState;
  config: TableConfig;
  onUpdateConfig: (patch: Partial<TableConfig>) => void;
  onSwitchGameMode: (mode: PrimaryGameMode, dasOn2D?: boolean) => void;
  onSetBet: (amount: number) => void;
  onDeal: () => void;
  onInsurance: (decision: InsuranceDecision) => void;
  onAction: (action: PlayerAction) => void;
  onNextRound: () => void;
  onForceShuffle: () => void;
  onOpenCheckCount: () => void;
  onPeekCount: () => void;
  onOpenStrategyChart: () => void;
  onOpenSettings: () => void;
}

const CHIPS = [5, 15, 25, 100] as const;

export function CasinoTableView({
  state,
  config,
  onUpdateConfig,
  onSwitchGameMode,
  onSetBet,
  onDeal,
  onInsurance,
  onAction,
  onNextRound,
  onForceShuffle,
  onOpenCheckCount,
  onPeekCount,
  onOpenStrategyChart,
  onOpenSettings,
}: CasinoTableViewProps) {
  const [peekVisible, setPeekVisible] = useState(false);

  const countSnap = getLiveCountSnapshot(state);
  const activeRamp = getActiveBetRamp(config);
  const suggested = getSuggestedBet(
    countSnap.trueCount,
    activeRamp,
    config.baseUnit,
    Math.min(config.baseUnit, state.rulePreset.defaultTableMin),
    Math.max(state.rulePreset.defaultTableMax, config.baseUnit * 20)
  );
  const playerEdge = getPlayerEdgePct(state.rulePreset, countSnap.trueCount);

  useEffect(() => {
    if (!peekVisible) return;
    const t = window.setTimeout(() => setPeekVisible(false), 2600);
    return () => window.clearTimeout(t);
  }, [peekVisible]);

  const handlePeek = () => {
    onPeekCount();
    setPeekVisible(true);
  };

  const activeHand = state.playerHands[state.activeHandIndex];
  const dealerUpcard =
    state.dealerHand.length > 0 ? dealerUpcardKey(state.dealerHand[0].rank) : null;

  const legalDouble =
    state.phase === 'PLAYER_TURN' && activeHand
      ? canDoubleHand(activeHand.cards, state.rulePreset, {
          isSplitHand: activeHand.isSplitHand,
          isSplitAce: activeHand.isSplitAce,
        })
      : false;

  const legalSplit =
    state.phase === 'PLAYER_TURN' && activeHand
      ? canSplitHand(activeHand.cards, state.rulePreset, {
          currentHandCount: state.playerHands.length,
          isSplitAce: activeHand.isSplitAce,
        })
      : false;

  const learnHint =
    config.coachingMode === 'learn' &&
    state.phase === 'PLAYER_TURN' &&
    activeHand &&
    dealerUpcard
      ? getBasicStrategyDecision(activeHand.cards, dealerUpcard, state.rulePreset, {
          canDouble: legalDouble,
          canSplit: legalSplit,
          isSplitHand: activeHand.isSplitHand,
        })
      : null;

  const dealerVisibleCards = state.dealerHand.filter((c) => c.faceUp);
  const dealerEval = evaluateHand(
    state.dealerHoleRevealed ? state.dealerHand : dealerVisibleCards
  );

  const heatColor =
    state.pitHeat >= 75
      ? 'var(--status-error)'
      : state.pitHeat >= 45
        ? 'var(--status-warning)'
        : 'var(--status-success)';

  const sign = (n: number) => (n > 0 ? `+${n}` : `${n}`);

  const totalDiscardedInTray = state.shoe.discardTray.length;

  return (
    <div>
      {/* Control Strip */}
      <div className="table-toolbar">
        <div className="toolbar-group">
          <div className="segmented" aria-label="Rule Preset">
            <button
              type="button"
              id="preset-2d-ndas"
              className={
                config.gameMode === '2D' && !config.dasOn2D ? 'active' : ''
              }
              onClick={() => onSwitchGameMode('2D', false)}
            >
              2D NDAS
            </button>
            <button
              type="button"
              id="preset-2d-das"
              className={
                config.gameMode === '2D' && config.dasOn2D ? 'active' : ''
              }
              onClick={() => onSwitchGameMode('2D', true)}
            >
              2D DAS ($50+)
            </button>
            <button
              type="button"
              id="preset-6d-das"
              className={config.gameMode === '6D' ? 'active' : ''}
              onClick={() => onSwitchGameMode('6D', true)}
            >
              6D Shoe
            </button>
          </div>

          <div className="segmented" aria-label="Coaching Mode">
            {(['learn', 'practice', 'test'] as CoachingMode[]).map((m) => (
              <button
                key={m}
                type="button"
                id={`mode-${m}`}
                className={config.coachingMode === m ? 'active' : ''}
                onClick={() => onUpdateConfig({ coachingMode: m })}
              >
                {m === 'learn' ? 'Learn' : m === 'practice' ? 'Practice' : 'Casino Test'}
              </button>
            ))}
          </div>
        </div>

        <div className="toolbar-group">
          <div className="metric-chip" title="Current Bankroll">
            Bankroll <strong>${state.bankroll.toLocaleString()}</strong>
          </div>

          {config.pitHeatEnabled && (
            <div className="heat-meter" title="El Cortez Pit Heat">
              <span style={{ color: 'var(--text-secondary)' }}>Pit Heat</span>
              <div className="heat-track">
                <div
                  className="heat-fill"
                  style={{ width: `${state.pitHeat}%`, backgroundColor: heatColor }}
                />
              </div>
              <strong className="mono" style={{ fontSize: 12 }}>
                {Math.round(state.pitHeat)}%
              </strong>
            </div>
          )}

          {config.coachingMode === 'practice' && (
            <>
              <button
                type="button"
                className="btn btn-sm"
                id="btn-peek-count"
                onClick={handlePeek}
              >
                Peek Count
              </button>
              <button
                type="button"
                className="btn btn-sm btn-primary"
                id="btn-check-count"
                onClick={onOpenCheckCount}
              >
                Check Count <span className="kbd-hint">C</span>
              </button>
            </>
          )}

          <button
            type="button"
            className="btn btn-sm"
            id="btn-shuffle-shoe"
            onClick={onForceShuffle}
            title="Shuffle a fresh Shoe"
          >
            Shuffle
          </button>
        </div>
      </div>

      {/* Peek Count Flash Strip (Practice Mode) */}
      {config.coachingMode === 'practice' && peekVisible && (
        <div className="feedback-banner info" id="peek-banner">
          <span className="mono" style={{ fontWeight: 700 }}>
            Peek → RC {sign(countSnap.runningCount)} · ~
            {countSnap.estimatedRemainingDecks.toFixed(1)} decks left · TC{' '}
            {sign(countSnap.trueCount)} · Edge {sign(playerEdge)}% · Suggested ${suggested.dollars}
          </span>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => setPeekVisible(false)}
          >
            Hide
          </button>
        </div>
      )}

      {/* Live HUD (Learn Mode) */}
      {config.coachingMode === 'learn' && (
        <div className="learn-hud" id="learn-hud">
          <div className="hud-stats">
            <div className="hud-item">
              <span className="hud-label">Running Count</span>
              <span
                className={`hud-value ${
                  countSnap.runningCount > 0
                    ? 'pos'
                    : countSnap.runningCount < 0
                      ? 'neg'
                      : ''
                }`}
              >
                {sign(countSnap.runningCount)}
              </span>
            </div>
            <div className="hud-item">
              <span className="hud-label">Decks Left</span>
              <span className="hud-value">
                ~{countSnap.estimatedRemainingDecks.toFixed(1)}
              </span>
            </div>
            <div className="hud-item">
              <span className="hud-label">True Count</span>
              <span
                className={`hud-value ${
                  countSnap.trueCount >= 2
                    ? 'pos'
                    : countSnap.trueCount < 0
                      ? 'neg'
                      : ''
                }`}
              >
                {sign(countSnap.trueCount)}
              </span>
            </div>
            <div className="hud-item">
              <span className="hud-label">Player Edge</span>
              <span
                className={`hud-value ${playerEdge >= 0 ? 'pos' : 'neg'}`}
              >
                {playerEdge >= 0 ? '+' : ''}
                {playerEdge.toFixed(2)}%
              </span>
            </div>
            <div className="hud-item">
              <span className="hud-label">Bet Ramp Target</span>
              <span className="hud-value gold">
                ${suggested.dollars} ({suggested.units}u)
              </span>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            {state.phase === 'BETTING' && (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                id="btn-bet-suggested"
                onClick={() => onSetBet(suggested.dollars)}
              >
                Bet Suggested (${suggested.dollars})
              </button>
            )}
            <button
              type="button"
              className="btn btn-sm"
              onClick={onOpenStrategyChart}
            >
              Chart <span className="kbd-hint">G</span>
            </button>
          </div>
        </div>
      )}

      {/* Non-blocking feedback banner (Learn & Practice) */}
      {config.coachingMode !== 'test' && state.lastFeedback && (
        <div
          className={`feedback-banner ${state.lastFeedback.tone}`}
          id="table-feedback-banner"
        >
          <span>
            <strong>{state.lastFeedback.title}:</strong> {state.lastFeedback.detail}
          </span>
        </div>
      )}

      {/* Casino Felt Table */}
      <div className="casino-table-rail">
        <div className="casino-felt">
          {/* Top Row: Discard Tray · Watermark/Dealer · Shoe */}
          <div className="felt-top-row">
            <DiscardTray
              discardedCards={totalDiscardedInTray}
              totalCards={state.shoe.totalCards}
              decks={state.shoe.decks}
              showTicks={config.coachingMode === 'learn'}
              showLabelCount={config.coachingMode === 'learn'}
            />

            <div className="dealer-zone">
              <div className="felt-watermark">
                <div className="felt-watermark-title">El Cortez · Las Vegas</div>
                <div className="felt-watermark-rules">
                  {state.rulePreset.shortLabel} · BJ Pays 3:2 · Dealer Hits Soft 17 ·{' '}
                  {state.authenticPitchMode ? 'Face-Down Pitch' : 'Face-Up'}
                </div>
              </div>

              <div className="zone-header" style={{ marginTop: 4 }}>
                <span>Dealer</span>
                {state.dealerHand.length > 0 && (
                  <span
                    className={`total-pill ${
                      dealerEval.isBust
                        ? 'bust'
                        : dealerEval.isBlackjack && state.dealerHoleRevealed
                          ? 'bj'
                          : ''
                    }`}
                  >
                    {state.dealerHoleRevealed
                      ? dealerEval.isBlackjack
                        ? 'Blackjack'
                        : dealerEval.isBust
                          ? `${dealerEval.total} Bust`
                          : dealerEval.isSoft
                            ? `Soft ${dealerEval.total}`
                            : dealerEval.total
                      : `${dealerEval.total}+?`}
                  </span>
                )}
              </div>

              <div className="card-row">
                {state.dealerHand.map((card) => (
                  <PlayingCard
                    key={card.id}
                    card={card}
                    fourColor={config.fourColorDeck}
                  />
                ))}
              </div>
            </div>

            <ShoeWidget
              remainingCards={state.shoe.cards.length}
              totalCards={state.shoe.totalCards}
              cutCardIndex={state.shoe.cutCardIndex}
              cutCardReached={state.shoe.cutCardReached}
              shoeNumber={state.shoe.shoeNumber}
            />
          </div>

          <div className="felt-rule-arc">
            <span>No Surrender</span>
            <span>·</span>
            <span>Resplit to 4 (NRSA)</span>
            <span>·</span>
            <span>Insurance Pays 2:1</span>
          </div>

          {/* Unified Casino Seats Arc (Seat 1 / 1st Base → Seat N / 3rd Base) */}
          <div className="seats-arc" aria-label="Blackjack Table Seats">
            {Array.from({ length: state.totalSeats }, (_, seatIdx) => {
              const isPlayerSeat = seatIdx === state.playerSeatIndex;
              const baseTag =
                state.totalSeats > 1
                  ? seatIdx === 0
                    ? '1st Base'
                    : seatIdx === state.totalSeats - 1
                      ? '3rd Base'
                      : null
                  : null;

              if (isPlayerSeat) {
                return (
                  <div
                    key={seatIdx}
                    id={`seat-${seatIdx + 1}`}
                    className={`player-seat-slot ${
                      state.phase === 'PLAYER_TURN' ? 'is-turn' : ''
                    }`}
                  >
                    <div className="seat-meta-row">
                      <span className="seat-title">Seat {seatIdx + 1}</span>
                      <span className="seat-you-tag">You</span>
                      {baseTag && <span className="seat-base-tag">{baseTag}</span>}
                    </div>

                    {state.phase === 'BETTING' ? (
                      <div className="player-bet-spot">
                        <div className={`bet-circle ${state.currentBet > 0 ? 'has-bet' : ''}`}>
                          <span>${state.currentBet}</span>
                        </div>
                        <span className="bet-spot-caption">
                          Unit ${config.baseUnit}
                        </span>
                      </div>
                    ) : (
                      <div className="player-hands-wrap">
                        {state.playerHands.map((hand, idx) => {
                          const isActive =
                            state.phase === 'PLAYER_TURN' && state.activeHandIndex === idx;
                          const ev = evaluateHand(hand.cards, { isSplitHand: hand.isSplitHand });
                          return (
                            <div
                              key={hand.id}
                              className={`player-hand-box ${isActive ? 'active' : ''}`}
                            >
                              <div className="zone-header">
                                <span>
                                  {state.playerHands.length > 1 ? `Hand ${idx + 1}` : 'Your Hand'}
                                </span>
                                {hand.cards.length > 0 && (
                                  <span
                                    className={`total-pill ${
                                      ev.isBust ? 'bust' : ev.isBlackjack ? 'bj' : ''
                                    }`}
                                  >
                                    {formatHandSummary(hand.cards, {
                                      isSplitHand: hand.isSplitHand,
                                    })}
                                  </span>
                                )}
                              </div>
                              <div className="card-row">
                                {hand.cards.map((card, ci) => (
                                  <PlayingCard
                                    key={card.id}
                                    card={card}
                                    compact={state.totalSeats >= 6}
                                    doubled={hand.doubled && ci === 2}
                                    fourColor={config.fourColorDeck}
                                  />
                                ))}
                              </div>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                <span
                                  className="mono"
                                  style={{
                                    fontSize: 12,
                                    color: 'var(--accent-brass-bright)',
                                    fontWeight: 700,
                                  }}
                                >
                                  ${hand.bet}
                                </span>
                                {hand.outcome && (
                                  <span className={`outcome-chip ${hand.outcome}`}>
                                    {hand.outcome}
                                  </span>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              }

              const tmIdx = state.tablemates.findIndex((t) => t.seatIndex === seatIdx);
              const seat = tmIdx >= 0 ? state.tablemates[tmIdx] : null;
              const isActiveTm =
                tmIdx >= 0 &&
                (state.phase === 'TABLEMATES_BEFORE' ||
                  state.phase === 'TABLEMATES_AFTER') &&
                state.activeTablemateCursor === tmIdx;
              const canSitHere = state.phase === 'BETTING';

              return (
                <div
                  key={seatIdx}
                  id={`seat-${seatIdx + 1}`}
                  role={canSitHere ? 'button' : undefined}
                  tabIndex={canSitHere ? 0 : undefined}
                  title={canSitHere ? `Click to sit in Seat ${seatIdx + 1}` : undefined}
                  onClick={
                    canSitHere
                      ? () => onUpdateConfig({ playerSeatIndex: seatIdx })
                      : undefined
                  }
                  onKeyDown={
                    canSitHere
                      ? (e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            onUpdateConfig({ playerSeatIndex: seatIdx });
                          }
                        }
                      : undefined
                  }
                  className={`tablemate-pod ${isActiveTm ? 'active' : ''} ${
                    canSitHere ? 'clickable' : ''
                  }`}
                >
                  <div className="seat-meta-row">
                    <span className="seat-title">Seat {seatIdx + 1}</span>
                    {baseTag && <span className="seat-base-tag">{baseTag}</span>}
                    {seat &&
                      seat.hands.length > 0 &&
                      seat.hands.some((h) => h.cards.length > 0) &&
                      seat.hands.every((h) => h.cards.every((c) => c.faceUp)) && (
                        <span className="total-pill" style={{ fontSize: 10 }}>
                          {seat.hands.map((h) => evaluateHand(h.cards).total).join(' / ')}
                        </span>
                      )}
                  </div>

                  {state.phase === 'BETTING' ? (
                    <div className="empty-seat-circle">
                      <span className="sit-cta">Sit Here</span>
                    </div>
                  ) : (
                    <div style={{ display: 'flex', gap: 8 }}>
                      {(seat?.hands ?? []).map((h) => (
                        <div key={h.id} className="card-row compact" style={{ minHeight: 78 }}>
                          {h.cards.map((c, ci) => (
                            <PlayingCard
                              key={c.id}
                              card={c}
                              compact
                              doubled={h.doubled && ci === 2}
                              fourColor={config.fourColorDeck}
                            />
                          ))}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {learnHint && (
            <div style={{ display: 'flex', justifyContent: 'center' }}>
              <div className="hint-badge" id="learn-strategy-hint">
                Basic Strategy Hint: {learnHint.explanation}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Betting & Action Dock */}
      <div className="table-dock">
        {state.phase === 'BETTING' && (
          <>
            <div className="chip-rack">
              {CHIPS.map((amt, i) => (
                <button
                  key={amt}
                  type="button"
                  id={`chip-${amt}`}
                  className={`casino-chip c${amt}`}
                  onClick={() => onSetBet(state.currentBet + amt)}
                  title={`Add $${amt} (${i + 1})`}
                >
                  ${amt}
                  <span className="chip-key">{i + 1}</span>
                </button>
              ))}
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => onSetBet(0)}
              >
                Clear <span className="kbd-hint">X</span>
              </button>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => onSetBet(state.lastBet || config.baseUnit)}
              >
                Rebet <span className="kbd-hint">R</span>
              </button>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => onSetBet((state.currentBet || config.baseUnit) * 2)}
              >
                2×
              </button>
            </div>

            <div className="action-bar">
              <button
                type="button"
                id="btn-deal"
                className="btn btn-primary"
                disabled={state.currentBet <= 0}
                onClick={onDeal}
              >
                Deal Hand <span className="kbd-hint">Space</span>
              </button>
            </div>
          </>
        )}

        {state.phase === 'INSURANCE' && (
          <>
            <div style={{ fontSize: 14 }}>
              <strong style={{ color: 'var(--accent-brass-bright)' }}>
                {state.insurancePromptIsEvenMoney ? 'Even Money?' : 'Dealer Shows Ace — Insurance?'}
              </strong>{' '}
              <span style={{ color: 'var(--text-secondary)' }}>
                {state.insurancePromptIsEvenMoney
                  ? 'Accept 1:1 guaranteed payout or play out for 3:2?'
                  : `Costs $${(state.currentBet * 0.5).toFixed(2)}, pays 2:1 if dealer has Blackjack.`}
              </span>
            </div>
            <div className="action-bar">
              <button
                type="button"
                id="btn-decline-insurance"
                className="btn btn-primary"
                onClick={() => onInsurance('DECLINE')}
              >
                {state.insurancePromptIsEvenMoney ? 'No Even Money' : 'No Insurance'}{' '}
                <span className="kbd-hint">N</span>
              </button>
              <button
                type="button"
                id="btn-take-insurance"
                className="btn btn-burgundy"
                onClick={() => onInsurance('TAKE')}
              >
                {state.insurancePromptIsEvenMoney ? 'Take Even Money' : 'Take Insurance'}{' '}
                <span className="kbd-hint">I</span>
              </button>
            </div>
          </>
        )}

        {(state.phase === 'DEALING' ||
          state.phase === 'TABLEMATES_BEFORE' ||
          state.phase === 'TABLEMATES_AFTER' ||
          state.phase === 'DEALER_TURN') && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, color: 'var(--text-secondary)', fontSize: 13 }}>
            <span className="badge badge-brass">
              {state.phase === 'DEALING'
                ? 'Dealing Cards'
                : state.phase === 'DEALER_TURN'
                  ? 'Dealer Playing'
                  : 'Tablemates Acting'}
            </span>
            <span>
              {state.phase === 'DEALING'
                ? 'Follow each card clockwise around the table to track the Running Count…'
                : 'Watch the exposed cards to keep your Running Count accurate…'}
            </span>
          </div>
        )}

        {state.phase === 'PLAYER_TURN' && (
          <>
            <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
              Active:{' '}
              <strong className="mono" style={{ color: 'var(--text-primary)' }}>
                {activeHand ? formatHandSummary(activeHand.cards, { isSplitHand: activeHand.isSplitHand }) : ''}
              </strong>{' '}
              vs Dealer{' '}
              <strong className="mono" style={{ color: 'var(--accent-brass-bright)' }}>
                {dealerUpcard}
              </strong>
            </div>
            <div className="action-bar">
              <button
                type="button"
                id="btn-hit"
                className="btn btn-primary"
                onClick={() => onAction('HIT')}
              >
                Hit <span className="kbd-hint">H</span>
              </button>
              <button
                type="button"
                id="btn-stand"
                className="btn btn-burgundy"
                onClick={() => onAction('STAND')}
              >
                Stand <span className="kbd-hint">S</span>
              </button>
              <button
                type="button"
                id="btn-double"
                className="btn"
                disabled={!legalDouble}
                onClick={() => onAction('DOUBLE')}
              >
                Double <span className="kbd-hint">D</span>
              </button>
              <button
                type="button"
                id="btn-split"
                className="btn"
                disabled={!legalSplit}
                onClick={() => onAction('SPLIT')}
              >
                Split <span className="kbd-hint">P</span>
              </button>
            </div>
          </>
        )}

        {state.phase === 'SETTLEMENT' && state.lastRoundSummary && (
          <>
            <div className="settlement-strip">
              <span
                className={`round-delta ${
                  state.lastRoundSummary.netDelta > 0
                    ? 'pos'
                    : state.lastRoundSummary.netDelta < 0
                      ? 'neg'
                      : ''
                }`}
              >
                {state.lastRoundSummary.netDelta > 0
                  ? `+$${state.lastRoundSummary.netDelta}`
                  : state.lastRoundSummary.netDelta < 0
                    ? `-$${Math.abs(state.lastRoundSummary.netDelta)}`
                    : 'Push ($0)'}
              </span>
              <span style={{ color: 'var(--text-secondary)' }}>
                Dealer: <strong className="mono">{state.lastRoundSummary.dealerTotalLabel}</strong>
              </span>
              {config.coachingMode !== 'test' && (
                <span className="mono" style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                  Hand EV: {state.lastRoundSummary.handEV >= 0 ? '+' : ''}$
                  {state.lastRoundSummary.handEV.toFixed(2)}
                </span>
              )}
              {state.pendingShuffleAfterRound && (
                <span className="badge badge-warning">Cut Card Reached — Shuffle Next</span>
              )}
            </div>
            <div className="action-bar">
              <button
                type="button"
                id="btn-next-round"
                className="btn btn-primary"
                onClick={onNextRound}
              >
                {state.pendingShuffleAfterRound ? 'Shuffle & Continue' : 'Next Round'}{' '}
                <span className="kbd-hint">Space</span>
              </button>
            </div>
          </>
        )}
      </div>

      {/* Compact Quick Table Settings Footer */}
      <div
        style={{
          marginTop: 8,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
          flexWrap: 'wrap',
          fontSize: 12,
          color: 'var(--text-muted)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            Seats
            <select
              id="select-total-seats"
              className="field-input"
              style={{ width: 'auto', padding: '3px 8px', fontSize: 12 }}
              value={config.totalSeats}
              onChange={(e) => onUpdateConfig({ totalSeats: Number(e.target.value) })}
            >
              {[1, 2, 3, 4, 5, 6, 7].map((n) => (
                <option key={n} value={n}>
                  {n} {n === 1 ? 'seat (Heads-Up)' : 'seats'}
                </option>
              ))}
            </select>
          </label>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            Your Seat
            <select
              id="select-player-seat"
              className="field-input"
              style={{ width: 'auto', padding: '3px 8px', fontSize: 12 }}
              value={config.playerSeatIndex}
              onChange={(e) => onUpdateConfig({ playerSeatIndex: Number(e.target.value) })}
            >
              {Array.from({ length: config.totalSeats }, (_, idx) => (
                <option key={idx} value={idx}>
                  Seat {idx + 1}
                  {config.totalSeats > 1 && idx === 0
                    ? ' (1st Base)'
                    : config.totalSeats > 1 && idx === config.totalSeats - 1
                      ? ' (3rd Base)'
                      : ''}
                </option>
              ))}
            </select>
          </label>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            Deal Speed
            <select
              id="select-deal-speed"
              className="field-input"
              style={{ width: 'auto', padding: '3px 8px', fontSize: 12 }}
              value={config.dealSpeed}
              onChange={(e) => onUpdateConfig({ dealSpeed: e.target.value as DealSpeed })}
            >
              <option value="slow">Slow (Practice)</option>
              <option value="normal">Live Casino</option>
              <option value="fast">Fast Dealer</option>
              <option value="instant">Instant</option>
            </select>
          </label>
          {config.gameMode === '2D' && (
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={config.authenticPitchMode}
                onChange={(e) => onUpdateConfig({ authenticPitchMode: e.target.checked })}
              />
              Authentic Face-Down Pitch
            </label>
          )}
        </div>

        <button type="button" className="btn btn-ghost btn-sm" onClick={onOpenSettings}>
          Bet Ramp, Bankroll &amp; Rules →
        </button>
      </div>
    </div>
  );
}
