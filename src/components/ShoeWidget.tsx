interface ShoeWidgetProps {
  remainingCards: number;
  totalCards: number;
  cutCardIndex: number;
  cutCardReached: boolean;
  shoeNumber: number;
}

export function ShoeWidget({
  remainingCards,
  totalCards,
  cutCardIndex,
  cutCardReached,
  shoeNumber,
}: ShoeWidgetProps) {
  const remainingPct = Math.min(100, Math.max(0, (remainingCards / Math.max(1, totalCards)) * 100));
  const cardsBehindCut = Math.max(0, totalCards - cutCardIndex);
  const cutBottomPct = Math.min(95, Math.max(5, (cardsBehindCut / Math.max(1, totalCards)) * 100));

  return (
    <div className="tray-widget">
      <div className="tray-label">Shoe #{shoeNumber}</div>
      <div
        className="shoe-box"
        aria-label={`Shoe with ${remainingCards} cards remaining`}
      >
        <div className="shoe-stack" style={{ height: `${remainingPct}%` }} />
        <div
          className="shoe-cut-line"
          style={{ bottom: `${cutBottomPct}%` }}
          title="Cut Card"
        />
      </div>
      <div className="tray-sublabel">
        {cutCardReached ? (
          <span style={{ color: 'hsl(40, 92%, 66%)', fontWeight: 700 }}>Cut Card Out</span>
        ) : (
          `${remainingCards} left`
        )}
      </div>
    </div>
  );
}
