interface ShortcutsModalProps {
  onClose: () => void;
}

const SHORTCUTS = [
  { phase: 'Betting', keys: '1 / 2 / 3 / 4', action: 'Add $5 / $15 / $25 / $100 chip' },
  { phase: 'Betting', keys: 'X or Backspace', action: 'Clear current wager' },
  { phase: 'Betting', keys: 'R', action: 'Rebet previous wager' },
  { phase: 'Betting', keys: 'Space or Enter', action: 'Deal round / Advance after settlement' },
  { phase: 'Insurance', keys: 'N', action: 'Decline Insurance / Even Money (Basic Strategy)' },
  { phase: 'Insurance', keys: 'Y or I', action: 'Take Insurance / Even Money' },
  { phase: 'Play', keys: 'H', action: 'Hit active hand' },
  { phase: 'Play', keys: 'S', action: 'Stand' },
  { phase: 'Play', keys: 'D', action: 'Double Down (if legal)' },
  { phase: 'Play', keys: 'P', action: 'Split pair (up to 4 hands)' },
  { phase: 'Tools', keys: 'C', action: 'Check / Peek Count' },
  { phase: 'Tools', keys: 'G', action: 'Toggle Basic Strategy Reference Chart' },
  { phase: 'Tools', keys: '?', action: 'Open this keyboard legend' },
];

export function ShortcutsModal({ onClose }: ShortcutsModalProps) {
  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Keyboard Shortcuts">
      <div className="modal-card">
        <div className="modal-header">
          <div>
            <h2>Keyboard Shortcuts</h2>
            <p>Shortcuts are automatically disabled while typing in numeric inputs.</p>
          </div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
            Close
          </button>
        </div>

        <table className="data-table">
          <thead>
            <tr>
              <th>Phase</th>
              <th>Key</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {SHORTCUTS.map((item) => (
              <tr key={item.keys}>
                <td>
                  <span className="badge badge-neutral">{item.phase}</span>
                </td>
                <td className="mono" style={{ color: 'var(--accent-brass-bright)', fontWeight: 700 }}>
                  {item.keys}
                </td>
                <td>{item.action}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
