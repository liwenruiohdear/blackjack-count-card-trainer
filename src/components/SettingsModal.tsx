import { computeBankrollAnalysis, DEFAULT_BET_RAMP_2D, DEFAULT_BET_RAMP_6D } from '../engine/betting.ts';
import { getRulePreset } from '../engine/rules.ts';
import type { BetRampConfig, DealSpeed, PrimaryGameMode, TableConfig } from '../engine/types.ts';

interface SettingsModalProps {
  config: TableConfig;
  currentBankroll: number;
  onUpdateConfig: (patch: Partial<TableConfig>, resetBankroll?: boolean) => void;
  onClose: () => void;
}

export function SettingsModal({
  config,
  currentBankroll,
  onUpdateConfig,
  onClose,
}: SettingsModalProps) {
  const activePreset = getRulePreset(config.gameMode, config.dasOn2D);
  const activeRamp = config.gameMode === '6D' ? config.betRamp6D : config.betRamp2D;
  const analysis = computeBankrollAnalysis(
    currentBankroll,
    config.baseUnit,
    activeRamp,
    activePreset
  );

  const updateRampStep = (mode: PrimaryGameMode, idx: number, units: number) => {
    const safeUnits = Math.max(1, Math.min(25, Math.round(units)));
    const source: BetRampConfig = mode === '6D' ? config.betRamp6D : config.betRamp2D;
    const nextRamp: BetRampConfig = {
      ...source,
      steps: source.steps.map((s, i) => (i === idx ? { ...s, units: safeUnits } : s)),
    };
    if (mode === '6D') onUpdateConfig({ betRamp6D: nextRamp });
    else onUpdateConfig({ betRamp2D: nextRamp });
  };

  const renderRampEditor = (mode: PrimaryGameMode, ramp: BetRampConfig) => (
    <div style={{ marginTop: 10 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
        <span className="field-label">
          {mode === '2D' ? 'Double-Deck Bet Ramp (default 1–6)' : '6-Deck Shoe Bet Ramp (default 1–10)'}
        </span>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          onClick={() =>
            mode === '2D'
              ? onUpdateConfig({ betRamp2D: DEFAULT_BET_RAMP_2D })
              : onUpdateConfig({ betRamp6D: DEFAULT_BET_RAMP_6D })
          }
        >
          Reset Default
        </button>
      </div>
      <div className="ramp-editor-grid">
        <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>True Count Bucket</span>
        <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>Units</span>
        <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>Wager ($)</span>
        {ramp.steps.map((step, idx) => (
          <div key={step.label} style={{ display: 'contents' }}>
            <span className="mono" style={{ fontSize: 13 }}>
              {step.label}
            </span>
            <input
              type="number"
              min={1}
              max={25}
              className="field-input mono"
              style={{ padding: '5px 8px', fontSize: 13 }}
              value={step.units}
              onChange={(e) => updateRampStep(mode, idx, Number(e.target.value))}
            />
            <span className="mono" style={{ fontSize: 13, color: 'var(--accent-brass-bright)' }}>
              ${step.units * config.baseUnit}
            </span>
          </div>
        ))}
      </div>
    </div>
  );

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Settings, Bet Ramp, and Bankroll Lab">
      <div className="modal-card wide">
        <div className="modal-header">
          <div>
            <h2>Rules, Bet Ramp &amp; Bankroll Lab</h2>
            <p>Configure El Cortez table conditions, editable True Count Bet Ramps, and Risk of Ruin.</p>
          </div>
          <button type="button" className="btn btn-primary btn-sm" onClick={onClose}>
            Done
          </button>
        </div>

        {/* Table Rules */}
        <div className="settings-section">
          <div className="field-label" style={{ marginBottom: 8 }}>
            El Cortez Table Rules &amp; Accessibility
          </div>
          <div className="two-col" style={{ gap: 16 }}>
            <div className="field-group">
              <label className="field-label" htmlFor="set-pen-2d">
                2D Penetration ({Math.round(config.penetration2D * 100)}%)
              </label>
              <input
                id="set-pen-2d"
                type="range"
                min={0.5}
                max={0.75}
                step={0.01}
                value={config.penetration2D}
                onChange={(e) => onUpdateConfig({ penetration2D: Number(e.target.value) })}
              />
            </div>
            <div className="field-group">
              <label className="field-label" htmlFor="set-pen-6d">
                6D Penetration ({Math.round(config.penetration6D * 100)}%)
              </label>
              <input
                id="set-pen-6d"
                type="range"
                min={0.6}
                max={0.85}
                step={0.01}
                value={config.penetration6D}
                onChange={(e) => onUpdateConfig({ penetration6D: Number(e.target.value) })}
              />
            </div>
          </div>

          <div className="two-col" style={{ gap: 14, marginTop: 14 }}>
            <div className="field-group">
              <label className="field-label" htmlFor="set-total-seats">
                Number of Table Seats (1–7)
              </label>
              <select
                id="set-total-seats"
                className="field-input"
                value={config.totalSeats}
                onChange={(e) => onUpdateConfig({ totalSeats: Number(e.target.value) })}
              >
                {[1, 2, 3, 4, 5, 6, 7].map((n) => (
                  <option key={n} value={n}>
                    {n} {n === 1 ? 'Seat (Heads-Up)' : 'Seats'}
                  </option>
                ))}
              </select>
            </div>
            <div className="field-group">
              <label className="field-label" htmlFor="set-player-seat">
                Your Seat Position
              </label>
              <select
                id="set-player-seat"
                className="field-input"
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
            </div>
          </div>

          <div className="settings-row" style={{ marginTop: 8 }}>
            <div className="settings-row-text">
              <span className="settings-row-title">Dealing Speed</span>
              <span className="settings-row-desc">
                Live Casino deals cards one-by-one clockwise (~340ms/card) like a real dealer.
              </span>
            </div>
            <select
              id="set-deal-speed"
              className="field-input"
              style={{ width: 170 }}
              value={config.dealSpeed}
              onChange={(e) => onUpdateConfig({ dealSpeed: e.target.value as DealSpeed })}
            >
              <option value="slow">Slow (Practice)</option>
              <option value="normal">Live Casino</option>
              <option value="fast">Fast Dealer</option>
              <option value="instant">Instant</option>
            </select>
          </div>

          <div className="settings-row">
            <div className="settings-row-text">
              <span className="settings-row-title">Count Checkpoint Interval (Practice Mode)</span>
              <span className="settings-row-desc">Pause every N settled rounds to quiz RC &amp; TC.</span>
            </div>
            <input
              type="number"
              min={1}
              max={10}
              className="field-input mono"
              style={{ width: 76 }}
              value={config.checkpointInterval}
              onChange={(e) =>
                onUpdateConfig({
                  checkpointInterval: Math.max(1, Math.min(10, Number(e.target.value) || 3)),
                })
              }
            />
          </div>

          <div className="settings-row">
            <div className="settings-row-text">
              <span className="settings-row-title">El Cortez Pit Heat Meter</span>
              <span className="settings-row-desc">Simulate 1.8× scrutiny on Double-Deck bet jumps &amp; Back-Off alerts.</span>
            </div>
            <button
              type="button"
              className={`toggle-switch ${config.pitHeatEnabled ? 'on' : ''}`}
              aria-pressed={config.pitHeatEnabled}
              onClick={() => onUpdateConfig({ pitHeatEnabled: !config.pitHeatEnabled })}
            >
              <div className="toggle-thumb" />
            </button>
          </div>

          <div className="settings-row">
            <div className="settings-row-text">
              <span className="settings-row-title">4-Color Accessible Deck</span>
              <span className="settings-row-desc">Diamonds in blue, Clubs in green for instant suit scanning.</span>
            </div>
            <button
              type="button"
              className={`toggle-switch ${config.fourColorDeck ? 'on' : ''}`}
              aria-pressed={config.fourColorDeck}
              onClick={() => onUpdateConfig({ fourColorDeck: !config.fourColorDeck })}
            >
              <div className="toggle-thumb" />
            </button>
          </div>
        </div>

        {/* Bankroll & Base Unit */}
        <div className="settings-section">
          <div className="two-col" style={{ gap: 14, marginBottom: 14 }}>
            <div className="field-group">
              <label className="field-label" htmlFor="set-bankroll">
                Starting Bankroll ($)
              </label>
              <input
                id="set-bankroll"
                type="number"
                min={100}
                step={100}
                className="field-input mono"
                value={config.bankroll}
                onChange={(e) =>
                  onUpdateConfig({ bankroll: Math.max(100, Number(e.target.value) || 5000) }, true)
                }
              />
            </div>
            <div className="field-group">
              <label className="field-label" htmlFor="set-unit">
                Base Betting Unit ($5–$500)
              </label>
              <input
                id="set-unit"
                type="number"
                min={5}
                max={500}
                step={5}
                className="field-input mono"
                value={config.baseUnit}
                onChange={(e) =>
                  onUpdateConfig({
                    baseUnit: Math.max(5, Math.min(500, Number(e.target.value) || 15)),
                  })
                }
              />
            </div>
          </div>

          <div className="kpi-grid" style={{ marginBottom: 10 }}>
            <div className="kpi-tile">
              <div className="kpi-label">Active Spread</div>
              <div className="kpi-value gold" style={{ fontSize: 19 }}>
                1–{analysis.spreadRatio}
              </div>
              <div className="kpi-sub">
                ${analysis.minBet} – ${analysis.maxBet}
              </div>
            </div>
            <div className="kpi-tile">
              <div className="kpi-label">Hourly EV (~85 rds)</div>
              <div className={`kpi-value ${analysis.hourlyEV >= 0 ? 'pos' : 'neg'}`} style={{ fontSize: 19 }}>
                {analysis.hourlyEV >= 0 ? '+' : ''}${analysis.hourlyEV.toFixed(2)}
              </div>
              <div className="kpi-sub">
                Avg Edge {analysis.averageEdgePct.toFixed(2)}%
              </div>
            </div>
            <div className="kpi-tile">
              <div className="kpi-label">Est. Risk of Ruin</div>
              <div
                className={`kpi-value ${analysis.riskOfRuinPct <= 5 ? 'pos' : 'neg'}`}
                style={{ fontSize: 19 }}
              >
                {analysis.riskOfRuinPct.toFixed(1)}%
              </div>
              <div className="kpi-sub">
                {Math.round(analysis.bankrollInUnits)} units bankroll
              </div>
            </div>
            <div className="kpi-tile">
              <div className="kpi-label">Kelly Check Unit</div>
              <div className="kpi-value" style={{ fontSize: 19 }}>
                ${analysis.kellyRecommendedUnit}
              </div>
              <div className="kpi-sub">Max bet {analysis.maxBetPctOfBankroll.toFixed(1)}% BR</div>
            </div>
          </div>

          {analysis.warnings.map((w, i) => (
            <div key={i} className="feedback-banner warning" style={{ marginBottom: 6 }}>
              <span>{w}</span>
            </div>
          ))}
        </div>

        {/* Ramp Editors */}
        <div className="settings-section">
          <div className="two-col" style={{ gap: 20 }}>
            {renderRampEditor('2D', config.betRamp2D)}
            {renderRampEditor('6D', config.betRamp6D)}
          </div>
        </div>
      </div>
    </div>
  );
}
