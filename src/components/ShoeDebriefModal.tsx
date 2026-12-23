import type { ShoeAuditState } from '../engine/types.ts';
import { pct } from '../engine/stats.ts';

interface ShoeDebriefModalProps {
  audit: ShoeAuditState;
  onStartNextShoe: () => void;
}

export function ShoeDebriefModal({ audit, onStartNextShoe }: ShoeDebriefModalProps) {
  const stratPct = pct(audit.strategyCorrect, audit.strategyTotal);
  const betPct = pct(audit.betsCorrect, audit.betsTotal);
  const avgUnitDev =
    audit.betsTotal > 0 ? (audit.totalUnitDeviation / audit.betsTotal).toFixed(2) : '0.00';
  const rcCorrect = audit.checkpoints.filter((c) => c.rcExact).length;
  const tcCorrect = audit.checkpoints.filter((c) => c.tcExact).length;

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Shoe Debrief Scorecard">
      <div className="modal-card wide">
        <div className="modal-header">
          <div>
            <h2>Shoe #{audit.shoeNumber} Debrief Scorecard</h2>
            <p>
              {audit.roundsPlayed} rounds completed · Casino Test audit under {audit.rulePresetId}
            </p>
          </div>
          <span className="badge badge-brass">Audit Complete</span>
        </div>

        <div className="kpi-grid">
          <div className="kpi-tile">
            <div className="kpi-label">Basic Strategy</div>
            <div className={`kpi-value ${(stratPct ?? 100) >= 95 ? 'pos' : 'gold'}`}>
              {stratPct === null ? '—' : `${stratPct}%`}
            </div>
            <div className="kpi-sub">
              {audit.strategyCorrect}/{audit.strategyTotal} optimal decisions
            </div>
          </div>
          <div className="kpi-tile">
            <div className="kpi-label">Bet-Sizing Accuracy</div>
            <div className={`kpi-value ${(betPct ?? 100) >= 85 ? 'pos' : 'gold'}`}>
              {betPct === null ? '—' : `${betPct}%`}
            </div>
            <div className="kpi-sub">Avg diff: {avgUnitDev}u</div>
          </div>
          <div className="kpi-tile">
            <div className="kpi-label">Count Audits</div>
            <div className="kpi-value">
              {rcCorrect}/{audit.checkpoints.length} RC · {tcCorrect}/{audit.checkpoints.length} TC
            </div>
            <div className="kpi-sub">Mid-shoe &amp; end-of-shoe</div>
          </div>
          <div className="kpi-tile">
            <div className="kpi-label">Net P&amp;L vs EV</div>
            <div className={`kpi-value ${audit.netPnL >= 0 ? 'pos' : 'neg'}`}>
              {audit.netPnL >= 0 ? `+$${audit.netPnL.toFixed(0)}` : `-$${Math.abs(audit.netPnL).toFixed(0)}`}
            </div>
            <div className="kpi-sub">
              EV: {audit.cumulativeEV >= 0 ? `+$${audit.cumulativeEV.toFixed(2)}` : `-$${Math.abs(audit.cumulativeEV).toFixed(2)}`}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', marginBottom: 14, fontSize: 13 }}>
          <span className="badge badge-neutral">Peak Pit Heat: {audit.peakHeat.toFixed(0)}%</span>
          <span className="badge badge-neutral">
            Insurance: {audit.insuranceCorrect}/{audit.insuranceTotal}
          </span>
          <span className="badge badge-error">
            EV Lost to Errors: ${audit.evLostToMistakes.toFixed(2)}
          </span>
        </div>

        {audit.mistakes.length > 0 && (
          <div className="panel" style={{ marginBottom: 16, padding: 12 }}>
            <div className="field-label" style={{ marginBottom: 8 }}>
              Strategy Mistakes ({audit.mistakes.length})
            </div>
            <div style={{ maxHeight: 190, overflowY: 'auto' }}>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Hand</th>
                    <th>vs</th>
                    <th>You</th>
                    <th>Optimal</th>
                    <th>EV Cost</th>
                  </tr>
                </thead>
                <tbody>
                  {audit.mistakes.map((m) => (
                    <tr key={m.id}>
                      <td className="mono">
                        {m.rowLabel} ({m.playerCardsLabel})
                      </td>
                      <td className="mono">{m.dealerUpcard}</td>
                      <td>
                        <span className="badge badge-error">{m.chosenAction}</span>
                      </td>
                      <td>
                        <span className="badge badge-success">
                          {m.correctAction} ({m.correctCode})
                        </span>
                      </td>
                      <td className="mono">-${m.evCostDollars.toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button type="button" className="btn btn-primary" onClick={onStartNextShoe}>
            Deal Fresh Shoe
          </button>
        </div>
      </div>
    </div>
  );
}
