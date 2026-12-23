import { useState, type ChangeEvent } from 'react';
import {
  getCellCode,
  HARD_ROW_KEYS,
  PAIR_ROW_KEYS,
  ROW_LABELS,
  SOFT_ROW_KEYS,
} from '../engine/basicStrategy.ts';
import { DEALER_UPCARDS, RULE_PRESET_IDS, RULE_PRESETS } from '../engine/rules.ts';
import { aggregateStats, pct } from '../engine/stats.ts';
import { exportTrainerDataJSON, importTrainerDataJSON } from '../engine/storage.ts';
import type { PersistedTrainerData, RulePresetId, StrategyCategory } from '../engine/types.ts';

interface StatsViewProps {
  data: PersistedTrainerData;
  onImportData: (data: PersistedTrainerData) => void;
  onResetStats: (scope: 'stats' | 'all') => void;
}

export function StatsView({ data, onImportData, onResetStats }: StatsViewProps) {
  const [filter, setFilter] = useState<RulePresetId | 'ALL'>('ALL');
  const [selectedCell, setSelectedCell] = useState<{
    category: StrategyCategory;
    rowKey: string;
    upcard: string;
  } | null>(null);
  const [importStatus, setImportStatus] = useState<string | null>(null);

  const stats = aggregateStats(data, filter);
  const overallPct = pct(stats.strategyCorrect, stats.strategyAttempts);
  const hardPct = pct(stats.hardCorrect, stats.hardAttempts);
  const softPct = pct(stats.softCorrect, stats.softAttempts);
  const pairPct = pct(stats.pairCorrect, stats.pairAttempts);
  const insPct = pct(stats.insuranceCorrect, stats.insuranceAttempts);

  const rcPct = pct(stats.rcExact, stats.rcCheckpoints);
  const rcMae =
    stats.rcCheckpoints > 0
      ? (stats.rcTotalAbsError / stats.rcCheckpoints).toFixed(2)
      : '—';
  const tcPct = pct(stats.tcExact, stats.tcCheckpoints);
  const betPct = pct(stats.betExact, stats.betAttempts);
  const betAvgDev =
    stats.betAttempts > 0
      ? (stats.betTotalUnitDeviation / stats.betAttempts).toFixed(2)
      : '—';

  const countdowns = data.countdownRecords;
  const bestSpeed =
    countdowns.length > 0
      ? Math.min(...countdowns.map((r) => r.secondsPerDeck))
      : null;
  const avgSpeed =
    countdowns.length > 0
      ? countdowns.slice(0, 10).reduce((a, r) => a + r.secondsPerDeck, 0) /
        Math.min(10, countdowns.length)
      : null;

  const estRecords =
    filter === 'ALL'
      ? data.estimationRecords
      : data.estimationRecords.filter((r) => r.rulePresetId === filter);
  const estTcPct = pct(estRecords.filter((r) => r.tcExact).length, estRecords.length);

  const series =
    filter === 'ALL'
      ? data.pnlSeries
      : data.pnlSeries.filter((p) => p.rulePresetId === filter);

  const handleExport = () => {
    const json = exportTrainerDataJSON(data);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `el-cortez-bj-stats-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const res = importTrainerDataJSON(String(reader.result ?? ''));
      if (res.data) {
        onImportData(res.data);
        setImportStatus('Imported stats successfully.');
      } else {
        setImportStatus(`Import failed: ${res.error}`);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const renderHeatmapSection = (
    title: string,
    category: StrategyCategory,
    rows: readonly string[]
  ) => (
    <div style={{ marginBottom: 14 }}>
      <div className="field-label" style={{ marginBottom: 6 }}>
        {title}
      </div>
      <div className="strategy-table-wrap" style={{ marginBottom: 0 }}>
        <table className="strategy-table">
          <thead>
            <tr>
              <th style={{ textAlign: 'left' }}>Hand</th>
              {DEALER_UPCARDS.map((u) => (
                <th key={u}>{u}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((rk) => (
              <tr key={rk}>
                <td className="row-head">{ROW_LABELS[rk]}</td>
                {DEALER_UPCARDS.map((u) => {
                  const cell = stats.cellStats[`${rk}:${u}`];
                  const acc = cell ? pct(cell.correct, cell.attempts) : null;
                  const heatClass =
                    acc === null
                      ? 'heat-empty'
                      : acc >= 92
                        ? 'heat-good'
                        : acc >= 75
                          ? 'heat-warn'
                          : 'heat-bad';
                  const isSelected =
                    selectedCell?.rowKey === rk && selectedCell?.upcard === u;
                  return (
                    <td
                      key={u}
                      className={`strategy-cell clickable ${heatClass} ${
                        isSelected ? 'selected-cell-ring' : ''
                      }`}
                      onClick={() =>
                        setSelectedCell({ category, rowKey: rk, upcard: u })
                      }
                    >
                      {acc === null ? '·' : `${Math.round(acc)}%`}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );

  const selectedStat = selectedCell
    ? stats.cellStats[`${selectedCell.rowKey}:${selectedCell.upcard}`]
    : null;
  const chartPresetId: RulePresetId = filter === 'ALL' ? '2D_H17_NDAS' : filter;

  return (
    <div>
      <div className="view-header">
        <div>
          <h2>Statistics &amp; Skill Check</h2>
          <p>Audit pure Basic Strategy precision, Hi-Lo count accuracy, Bet Ramp discipline, and P&amp;L vs. Expected Value.</p>
        </div>
        <div className="toolbar-group">
          <div className="segmented">
            <button
              type="button"
              className={filter === 'ALL' ? 'active' : ''}
              onClick={() => setFilter('ALL')}
            >
              All
            </button>
            {RULE_PRESET_IDS.map((id) => (
              <button
                key={id}
                type="button"
                className={filter === id ? 'active' : ''}
                onClick={() => setFilter(id)}
              >
                {RULE_PRESETS[id].shortLabel}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Primary KPIs */}
      <div className="kpi-grid">
        <div className="kpi-tile">
          <div className="kpi-label">Basic Strategy</div>
          <div className={`kpi-value ${(overallPct ?? 100) >= 95 ? 'pos' : 'gold'}`}>
            {overallPct === null ? '—' : `${overallPct}%`}
          </div>
          <div className="kpi-sub">
            {stats.strategyCorrect}/{stats.strategyAttempts} · Streak {stats.currentStreak} (Best {stats.bestStreak})
          </div>
        </div>
        <div className="kpi-tile">
          <div className="kpi-label">EV Lost to Errors</div>
          <div className={`kpi-value ${stats.evLostDollars > 0 ? 'neg' : 'pos'}`}>
            ${stats.evLostDollars.toFixed(2)}
          </div>
          <div className="kpi-sub">{stats.evLostUnits.toFixed(2)} base units</div>
        </div>
        <div className="kpi-tile">
          <div className="kpi-label">Running Count Acc.</div>
          <div className={`kpi-value ${(rcPct ?? 100) >= 90 ? 'pos' : 'gold'}`}>
            {rcPct === null ? '—' : `${rcPct}%`}
          </div>
          <div className="kpi-sub">
            {stats.rcCheckpoints} checks · MAE {rcMae}
          </div>
        </div>
        <div className="kpi-tile">
          <div className="kpi-label">True Count Acc.</div>
          <div className={`kpi-value ${(tcPct ?? 100) >= 85 ? 'pos' : 'gold'}`}>
            {tcPct === null ? '—' : `${tcPct}%`}
          </div>
          <div className="kpi-sub">
            Tray drill TC: {estTcPct === null ? '—' : `${estTcPct}%`}
          </div>
        </div>
        <div className="kpi-tile">
          <div className="kpi-label">Bet-Sizing Acc.</div>
          <div className={`kpi-value ${(betPct ?? 100) >= 85 ? 'pos' : 'gold'}`}>
            {betPct === null ? '—' : `${betPct}%`}
          </div>
          <div className="kpi-sub">
            {stats.betAttempts} hands · Avg Δ {betAvgDev}u
          </div>
        </div>
        <div className="kpi-tile">
          <div className="kpi-label">Deck Countdown Speed</div>
          <div className="kpi-value gold">
            {bestSpeed === null ? '—' : `${bestSpeed.toFixed(1)}s`}
          </div>
          <div className="kpi-sub">
            {avgSpeed === null ? (
              'No drills yet'
            ) : (
              <>
                Avg {avgSpeed.toFixed(1)}s/d{' '}
                {avgSpeed < 25 && <span className="badge badge-success">Casino Ready</span>}
              </>
            )}
          </div>
        </div>
      </div>

      {/* Category Breakdown */}
      <div className="panel" style={{ marginBottom: 16 }}>
        <div className="panel-header">
          <h3 className="panel-title">Strategy Breakdown &amp; Hand Volume</h3>
          <span className="mono" style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
            {stats.handsPlayed} rounds · {stats.shoesCompleted} shoes completed
          </span>
        </div>
        <div className="kpi-grid" style={{ marginBottom: 0 }}>
          <div className="kpi-tile">
            <div className="kpi-label">Hard Totals</div>
            <div className="kpi-value" style={{ fontSize: 20 }}>
              {hardPct === null ? '—' : `${hardPct}%`}
            </div>
            <div className="kpi-sub">
              {stats.hardCorrect}/{stats.hardAttempts}
            </div>
          </div>
          <div className="kpi-tile">
            <div className="kpi-label">Soft Totals</div>
            <div className="kpi-value" style={{ fontSize: 20 }}>
              {softPct === null ? '—' : `${softPct}%`}
            </div>
            <div className="kpi-sub">
              {stats.softCorrect}/{stats.softAttempts}
            </div>
          </div>
          <div className="kpi-tile">
            <div className="kpi-label">Pairs</div>
            <div className="kpi-value" style={{ fontSize: 20 }}>
              {pairPct === null ? '—' : `${pairPct}%`}
            </div>
            <div className="kpi-sub">
              {stats.pairCorrect}/{stats.pairAttempts}
            </div>
          </div>
          <div className="kpi-tile">
            <div className="kpi-label">Insurance Discipline</div>
            <div className="kpi-value" style={{ fontSize: 20 }}>
              {insPct === null ? '—' : `${insPct}%`}
            </div>
            <div className="kpi-sub">
              {stats.insuranceCorrect}/{stats.insuranceAttempts} declined
            </div>
          </div>
        </div>
      </div>

      {/* P&L vs EV Chart */}
      <div className="panel" style={{ marginBottom: 16 }}>
        <div className="panel-header">
          <h3 className="panel-title">Actual Net P&amp;L vs. Theoretical Expected Value</h3>
          <div style={{ display: 'flex', gap: 14, fontSize: 12 }} className="mono">
            <span style={{ color: 'var(--accent-brass-bright)' }}>
              Actual: {stats.actualPnL >= 0 ? `+$${stats.actualPnL.toFixed(0)}` : `-$${Math.abs(stats.actualPnL).toFixed(0)}`}
            </span>
            <span style={{ color: 'hsl(146, 62%, 58%)' }}>
              EV: {stats.theoreticalEV >= 0 ? `+$${stats.theoreticalEV.toFixed(2)}` : `-$${Math.abs(stats.theoreticalEV).toFixed(2)}`}
            </span>
          </div>
        </div>
        <PnLEvChart series={series} />
      </div>

      {/* Interactive Hand Heatmap Matrix */}
      <div className="panel" style={{ marginBottom: 16 }}>
        <div className="panel-header">
          <h3 className="panel-title">Interactive Hand Accuracy Heatmap</h3>
          <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
            Click any cell to inspect mistakes
          </span>
        </div>

        {selectedCell && (
          <div className="feedback-banner info" style={{ marginBottom: 14 }}>
            <span>
              <strong>
                {ROW_LABELS[selectedCell.rowKey]} vs {selectedCell.upcard}
              </strong>{' '}
              ({RULE_PRESETS[chartPresetId].shortLabel} play:{' '}
              <code>
                {getCellCode(
                  chartPresetId,
                  selectedCell.category,
                  selectedCell.rowKey,
                  selectedCell.upcard as typeof DEALER_UPCARDS[number]
                )}
              </code>
              ) —{' '}
              {selectedStat
                ? `${selectedStat.correct}/${selectedStat.attempts} (${pct(selectedStat.correct, selectedStat.attempts)}%)`
                : 'No attempts recorded yet.'}
            </span>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setSelectedCell(null)}
            >
              Clear
            </button>
          </div>
        )}

        {renderHeatmapSection('Hard Totals', 'hard', HARD_ROW_KEYS)}
        {renderHeatmapSection('Soft Totals', 'soft', SOFT_ROW_KEYS)}
        {renderHeatmapSection('Pairs', 'pair', PAIR_ROW_KEYS)}
      </div>

      {/* Mistake Log & Data Controls */}
      <div className="two-col">
        <div className="panel">
          <div className="panel-header">
            <h3 className="panel-title">Recent Strategy Mistakes</h3>
          </div>
          {stats.recentMistakes.length === 0 ? (
            <p style={{ fontSize: 13, color: 'var(--text-muted)', margin: 0 }}>
              No Basic Strategy mistakes logged for this filter yet.
            </p>
          ) : (
            <div style={{ maxHeight: 280, overflowY: 'auto' }}>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Hand</th>
                    <th>vs</th>
                    <th>Chose</th>
                    <th>Optimal</th>
                    <th>Source</th>
                  </tr>
                </thead>
                <tbody>
                  {stats.recentMistakes.slice(0, 25).map((m) => (
                    <tr key={m.id}>
                      <td className="mono">{m.rowLabel}</td>
                      <td className="mono">{m.dealerUpcard}</td>
                      <td>
                        <span className="badge badge-error">{m.chosenAction}</span>
                      </td>
                      <td>
                        <span className="badge badge-success">
                          {m.correctAction} ({m.correctCode})
                        </span>
                      </td>
                      <td style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                        {m.source}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="panel">
          <div className="panel-header">
            <h3 className="panel-title">Data Backup &amp; Reset</h3>
          </div>
          <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 0 }}>
            All progress is stored locally in your browser via <code>localStorage</code>. Export a
            JSON backup anytime or restore on another device.
          </p>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 12 }}>
            <button type="button" className="btn btn-primary" onClick={handleExport}>
              Export JSON
            </button>
            <label className="btn" style={{ cursor: 'pointer' }}>
              Import JSON
              <input
                type="file"
                accept="application/json"
                onChange={handleImportFile}
                style={{ display: 'none' }}
              />
            </label>
          </div>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => {
                if (window.confirm('Clear all statistics while keeping your Bet Ramps and settings?')) {
                  onResetStats('stats');
                }
              }}
            >
              Reset Stats Only
            </button>
            <button
              type="button"
              className="btn btn-burgundy btn-sm"
              onClick={() => {
                if (window.confirm('Reset ALL stats, settings, and Bet Ramps to defaults?')) {
                  onResetStats('all');
                }
              }}
            >
              Full Factory Reset
            </button>
          </div>
          {importStatus && (
            <div className="feedback-banner info" style={{ marginTop: 12, marginBottom: 0 }}>
              <span>{importStatus}</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function PnLEvChart({
  series,
}: {
  series: PersistedTrainerData['pnlSeries'];
}) {
  if (series.length < 2) {
    return (
      <div style={{ padding: '24px 0', textAlign: 'center', fontSize: 13, color: 'var(--text-muted)' }}>
        Play at least 2 rounds at the Table to plot Actual Net P&amp;L vs. Expected Value.
      </div>
    );
  }

  const width = 760;
  const height = 190;
  const pad = 28;
  const values = series.flatMap((p) => [p.actualPnL, p.theoreticalEV, 0]);
  const minVal = Math.min(...values);
  const maxVal = Math.max(...values);
  const span = Math.max(10, maxVal - minVal);

  const toX = (idx: number) =>
    pad + (idx / Math.max(1, series.length - 1)) * (width - pad * 2);
  const toY = (val: number) =>
    height - pad - ((val - minVal) / span) * (height - pad * 2);

  const pnlPath = series
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${toX(i).toFixed(1)} ${toY(p.actualPnL).toFixed(1)}`)
    .join(' ');
  const evPath = series
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${toX(i).toFixed(1)} ${toY(p.theoreticalEV).toFixed(1)}`)
    .join(' ');
  const zeroY = toY(0);

  return (
    <div className="chart-svg-wrap">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        style={{ width: '100%', maxHeight: 210, display: 'block' }}
        role="img"
        aria-label="Actual Net Profit and Loss versus Theoretical Expected Value"
      >
        <line
          x1={pad}
          y1={zeroY}
          x2={width - pad}
          y2={zeroY}
          stroke="rgba(255,255,255,0.18)"
          strokeDasharray="4 4"
        />
        <text x={4} y={toY(maxVal) + 4} fill="rgba(255,255,255,0.5)" fontSize="10" fontFamily="monospace">
          ${Math.round(maxVal)}
        </text>
        <text x={4} y={toY(minVal) + 4} fill="rgba(255,255,255,0.5)" fontSize="10" fontFamily="monospace">
          ${Math.round(minVal)}
        </text>
        <path
          d={evPath}
          fill="none"
          stroke="hsl(146, 62%, 52%)"
          strokeWidth="2.2"
          strokeDasharray="5 3"
        />
        <path
          d={pnlPath}
          fill="none"
          stroke="hsl(44, 78%, 62%)"
          strokeWidth="2.5"
        />
      </svg>
    </div>
  );
}
