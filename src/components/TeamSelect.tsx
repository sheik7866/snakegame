import { useEffect, useMemo, useState } from 'react';
import { findCard } from '../data/cards';
import { squadFor, startingEleven, type SquadRole } from '../data/squads';
import { GROUPS, TEAMS, getTeam } from '../data/teams';
import type { GameModeId } from './Menu';
import { Flag } from './Flag';
import { PlayerCardOverlay } from './PlayerCard';

interface TeamSelectProps {
  mode: GameModeId;
  onBack: () => void;
  onConfirm: (ids: string[]) => void;
}

const MODE_COPY: Record<GameModeId, { title: string; hint: string; needed: number }> = {
  tournament: {
    title: 'Choose your nation',
    hint: 'You will play every group match and knockout tie.',
    needed: 1
  },
  practice: {
    title: 'Who is training?',
    hint: 'Free pitch, no clock, one goalkeeper to beat.',
    needed: 1
  },
  quick: {
    title: 'Pick both sides',
    hint: 'First team is yours, second is the opponent.',
    needed: 2
  },
  penalty: {
    title: 'Pick the shootout',
    hint: 'First team is yours — you shoot first.',
    needed: 2
  },
  career: {
    title: 'Choose your nation',
    hint: 'Take charge for a seven-round international league season.',
    needed: 1
  },
  teams: {
    title: 'Team selection',
    hint: 'Browse all 48 nations, their kits and editorial ratings.',
    needed: 1
  }
};

const ROLE_ORDER: SquadRole[] = ['GK', 'DEF', 'MID', 'FWD'];
const ROLE_LABELS: Record<SquadRole, string> = {
  GK: 'Goalkeepers',
  DEF: 'Defenders',
  MID: 'Midfielders',
  FWD: 'Forwards'
};

function SquadView({
  teamId,
  onClose,
  onOpenCard
}: {
  teamId: string;
  onClose: () => void;
  onOpenCard: (number: number) => void;
}) {
  const team = getTeam(teamId);
  const players = squadFor(teamId);
  const starters = new Set(startingEleven(teamId).map((player) => player.number));

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="overlay squad-overlay" onClick={onClose}>
      <div className="overlay-card squad-card" onClick={(event) => event.stopPropagation()}>
        <div className="squad-head">
          <Flag team={team} size={40} />
          <div className="squad-title">
            <p className="kicker">
              Group {team.group} · {players.length}-man squad
            </p>
            <h2>{team.name}</h2>
          </div>
          <button type="button" className="ghost-btn" onClick={onClose}>
            Close
          </button>
        </div>

        <div className="squad-groups">
          {ROLE_ORDER.map((role) => {
            const group = players.filter((player) => player.role === role);
            return (
              <section className="squad-block" key={role}>
                <h3>
                  {ROLE_LABELS[role]} <span>{group.length}</span>
                </h3>
                <ul className="squad-list">
                  {group.map((player) => (
                    <li
                      key={player.number}
                      className={starters.has(player.number) ? 'is-starter' : ''}
                    >
                      <button
                        type="button"
                        className="squad-row"
                        onClick={() => onOpenCard(player.number)}
                        aria-label={`${player.name} card`}
                      >
                        <span className="squad-number">{player.number}</span>
                        <span className="squad-name">{player.name}</span>
                        <span className="squad-caps">{player.caps} caps</span>
                        {starters.has(player.number) && <span className="squad-xi">XI</span>}
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>

        <p className="squad-note">
          Tap a player for his card. XI marks the starting eleven the match engine picks, and caps
          are from the published pre-tournament squad list. World stars also come as Prime 99
          special editions.
        </p>
      </div>
    </div>
  );
}

function RatingBars({ team }: { team: (typeof TEAMS)[number] }) {
  const rows: [string, number][] = [
    ['ATT', team.ratings.attack],
    ['MID', team.ratings.midfield],
    ['DEF', team.ratings.defence],
    ['GK', team.ratings.goalkeeper]
  ];
  return (
    <span className="rating-bars">
      {rows.map(([label, value]) => (
        <span className="rating-row" key={label}>
          <span className="rating-label">{label}</span>
          <span className="rating-track">
            <span className="rating-fill" style={{ width: `${Math.max(6, value - 45)}%` }} />
          </span>
          <span className="rating-value">{value}</span>
        </span>
      ))}
    </span>
  );
}

export function TeamSelect({ mode, onBack, onConfirm }: TeamSelectProps) {
  const copy = MODE_COPY[mode];
  const [selected, setSelected] = useState<string[]>([]);
  const [group, setGroup] = useState<string>('All');
  const [query, setQuery] = useState('');
  const [squadTeamId, setSquadTeamId] = useState<string | null>(null);
  const [cardOpen, setCardOpen] = useState<{ teamId: string; number: number } | null>(null);

  const openCard = cardOpen ? findCard(cardOpen.teamId, cardOpen.number) : null;

  const teams = useMemo(() => {
    const term = query.trim().toLowerCase();
    return TEAMS.filter((team) => {
      const matchesGroup = group === 'All' || team.group === group;
      const matchesTerm =
        term.length === 0 ||
        team.name.toLowerCase().includes(term) ||
        team.code.toLowerCase().includes(term);
      return matchesGroup && matchesTerm;
    }).sort((a, b) => b.overall - a.overall);
  }, [group, query]);

  function toggle(id: string) {
    setSelected((current) => {
      if (copy.needed === 1) return [id];
      if (current.includes(id)) return current.filter((item) => item !== id);
      if (current.length >= copy.needed) return [current[1], id];
      return [...current, id];
    });
  }

  const ready = selected.length === copy.needed;
  const first = selected[0] ? getTeam(selected[0]) : null;
  const second = selected[1] ? getTeam(selected[1]) : null;

  return (
    <div className="select-screen">
      <div className="select-head">
        <button type="button" className="ghost-btn" onClick={onBack}>
          ← Back
        </button>
        <div>
          <p className="kicker">{copy.hint}</p>
          <h2>{copy.title}</h2>
        </div>
        <div className="select-count">
          {selected.length}
          <span>/{copy.needed}</span>
        </div>
      </div>

      <div className="filters">
        <div className="group-chips">
          <button
            type="button"
            className={`chip ${group === 'All' ? 'is-active' : ''}`}
            onClick={() => setGroup('All')}
          >
            All
          </button>
          {GROUPS.map((letter) => (
            <button
              key={letter}
              type="button"
              className={`chip ${group === letter ? 'is-active' : ''}`}
              onClick={() => setGroup(letter)}
            >
              {letter}
            </button>
          ))}
        </div>
        <input
          className="search"
          type="search"
          placeholder="Search nation"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      </div>

      <div className="team-grid">
        {teams.map((team) => {
          const order = selected.indexOf(team.id);
          return (
            <div
              key={team.id}
              className={`team-tile ${order >= 0 ? 'is-selected' : ''}`}
            >
              <button
                type="button"
                className="tile-select"
                onClick={() => toggle(team.id)}
              >
                <span className="tile-top">
                  <Flag team={team} size={26} />
                  <span className="tile-name">
                    <strong>{team.name}</strong>
                    <small>
                      Group {team.group} · {team.confederation}
                    </small>
                  </span>
                  {order >= 0 && <span className="tile-pick">{order === 0 ? '1' : '2'}</span>}
                </span>
                <RatingBars team={team} />
              </button>
              <button
                type="button"
                className="tile-squad"
                aria-label={`View ${team.name} squad`}
                onClick={() => setSquadTeamId(team.id)}
              >
                Squad
              </button>
            </div>
          );
        })}
      </div>

      {teams.length === 0 && <p className="empty">No nation matches that search.</p>}

      {squadTeamId && (
        <SquadView
          teamId={squadTeamId}
          onClose={() => setSquadTeamId(null)}
          onOpenCard={(number) => setCardOpen({ teamId: squadTeamId, number })}
        />
      )}

      {openCard && <PlayerCardOverlay card={openCard} onClose={() => setCardOpen(null)} />}

      <div className="select-bar">
        <div className="select-summary">
          {first ? (
            <span className="summary-team">
              <Flag team={first} size={22} /> {first.name}
            </span>
          ) : (
            <span className="summary-empty">Pick your team</span>
          )}
          {copy.needed === 2 && (
            <>
              <span className="summary-vs">vs</span>
              {second ? (
                <span className="summary-team">
                  <Flag team={second} size={22} /> {second.name}
                </span>
              ) : (
                <span className="summary-empty">Pick the opponent</span>
              )}
            </>
          )}
        </div>
        <button
          type="button"
          className="btn btn-primary"
          disabled={!ready}
          onClick={() => onConfirm(selected)}
        >
          Continue
        </button>
      </div>
    </div>
  );
}
