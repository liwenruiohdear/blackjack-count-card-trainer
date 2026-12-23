import type { Card, Suit } from '../engine/types.ts';

interface PlayingCardProps {
  card: Card;
  compact?: boolean;
  large?: boolean;
  doubled?: boolean;
  fourColor?: boolean;
}

const SUIT_GLYPH: Record<Suit, string> = {
  spades: '♠',
  hearts: '♥',
  diamonds: '♦',
  clubs: '♣',
};

function suitColorClass(suit: Suit, fourColor: boolean): string {
  if (fourColor) {
    if (suit === 'hearts') return 'red';
    if (suit === 'diamonds') return 'blue';
    if (suit === 'clubs') return 'green';
    return 'black';
  }
  return suit === 'hearts' || suit === 'diamonds' ? 'red' : 'black';
}

export function PlayingCard({
  card,
  compact = false,
  large = false,
  doubled = false,
  fourColor = false,
}: PlayingCardProps) {
  const sizeClass = large ? 'large' : compact ? 'compact' : '';
  const dblClass = doubled ? 'doubled' : '';

  if (!card.faceUp) {
    return (
      <div
        className={`playing-card card-back ${sizeClass} ${dblClass}`}
        aria-label="Face-down Hole Card"
      >
        <div className="card-back-inner">EC</div>
      </div>
    );
  }

  const glyph = SUIT_GLYPH[card.suit];
  const color = suitColorClass(card.suit, fourColor);

  return (
    <div
      className={`playing-card ${color} ${sizeClass} ${dblClass}`}
      aria-label={`${card.rank} of ${card.suit}`}
    >
      <div className="card-corner">
        <span className="card-rank">{card.rank}</span>
        <span className="card-suit-sm">{glyph}</span>
      </div>
      <div className="card-center">{glyph}</div>
      <div className="card-corner bottom">
        <span className="card-rank">{card.rank}</span>
        <span className="card-suit-sm">{glyph}</span>
      </div>
    </div>
  );
}
