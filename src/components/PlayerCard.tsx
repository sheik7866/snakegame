import { useEffect, type CSSProperties } from 'react';
import type { PlayerCard } from '../data/cards';
import { getTeam } from '../data/teams';
import { Flag } from './Flag';

/**
 * PlayerCardView — the card art itself: overall rating, position, flag, name and
 * the six attributes. Prime cards get the gold treatment from DLS's online
 * event rewards; everything else is a dark or gold-tier card.
 */
export function PlayerCardView({ card }: { card: PlayerCard }) {
  const team = getTeam(card.teamId);
  const style = {
    '--kit': team.kit.shirt,
    '--kit-trim': team.kit.trim
  } as CSSProperties;

  return (
    <article className={`player-card tier-${card.tier}`} style={style}>
      <span className="pc-shine" aria-hidden="true" />

      <header className="pc-head">
        <span className="pc-rating">
          <strong>{card.overall}</strong>
          <em>{card.position}</em>
        </span>
        {card.tier === 'prime' && <span className="pc-prime">Prime</span>}
        <span className="pc-nation">
          <Flag team={team} size={26} />
        </span>
      </header>

      <div className="pc-body">
        <span className="pc-number" aria-hidden="true">
          {card.number}
        </span>
        <h3 className="pc-name">{card.name}</h3>
        <p className="pc-meta">
          {team.name} · #{card.number} · {card.caps} caps
        </p>
      </div>

      <ul className="pc-stats">
        {card.stats.map((stat) => (
          <li key={stat.label}>
            <span>{stat.label}</span>
            <strong>{stat.value}</strong>
          </li>
        ))}
      </ul>
    </article>
  );
}

interface PlayerCardOverlayProps {
  card: PlayerCard;
  onClose: () => void;
}

/** Modal wrapper: the card plus a note on where its ratings come from. */
export function PlayerCardOverlay({ card, onClose }: PlayerCardOverlayProps) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.stopImmediatePropagation();
      onClose();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  return (
    <div className="card-overlay" onClick={onClose}>
      <div className="card-stage" onClick={(event) => event.stopPropagation()}>
        <PlayerCardView card={card} />
        <p className="card-note">
          {card.tier === 'prime'
            ? 'Prime 99 special edition — a card rating, not official data.'
            : 'Editorial card: nation strength, position and caps. Not official data.'}
        </p>
        <button type="button" className="btn btn-ghost" onClick={onClose}>
          Back to squad
        </button>
      </div>
    </div>
  );
}
