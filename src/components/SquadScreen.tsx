import { useMemo, useState } from 'react';
import { lineupFromNumbers, squadFor, startingEleven, type SquadRole } from '../data/squads';
import { TEAMS, getTeam } from '../data/teams';
import { overallFor, ratingTone, ratingsFor } from '../data/playerRatings';
import { Flag } from './Flag';
import { PlayerPortrait } from './PlayerPortrait';

interface SquadScreenProps {
  teamId: string;
  /** Saved XI shirt numbers, keyed by team code. */
  lineups: Record<string, number[]>;
  onSave: (teamId: string, numbers: number[] | null) => void;
  onBack: () => void;
}

const ROLE_LABEL: Record<SquadRole, string> = {
  GK: 'Goalkeeper',
  DEF: 'Defender',
  MID: 'Midfielder',
  FWD: 'Forward'
};

const ROLE_RANK: Record<SquadRole, number> = { GK: 0, DEF: 1, MID: 2, FWD: 3 };

/** The engine's 4-3-3, split into rows for the pitch board. */
const ROWS: { role: SquadRole; from: number; to: number; label: string }[] = [
  { role: 'FWD', from: 8, to: 11, label: 'Forwards' },
  { role: 'MID', from: 5, to: 8, label: 'Midfield' },
  { role: 'DEF', from: 1, to: 5, label: 'Defence' },
  { role: 'GK', from: 0, to: 1, label: 'Goalkeeper' }
];

const TEAM_CHOICES = [...TEAMS].sort((a, b) => a.name.localeCompare(b.name));

function surname(name: string): string {
  const parts = name.trim().split(' ');
  return parts[parts.length - 1] ?? name;
}

function defaultNumbers(teamId: string): number[] {
  return startingEleven(teamId).map((player) => player.number);
}

export function SquadScreen({ teamId: initialTeamId, lineups, onSave, onBack }: SquadScreenProps) {
  const [teamId, setTeamId] = useState(initialTeamId);
  const [numbers, setNumbers] = useState<number[]>(
    () => lineups[initialTeamId] ?? defaultNumbers(initialTeamId)
  );
  const [selection, setSelection] = useState<{ zone: 'xi' | 'bench'; number: number } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const team = getTeam(teamId);
  const squad = useMemo(() => squadFor(teamId), [teamId]);
  const xi = useMemo(() => lineupFromNumbers(teamId, numbers), [teamId, numbers]);
  const bench = useMemo(
    () =>
      squad
        .filter((player) => !numbers.includes(player.number))
        .sort(
          (a, b) =>
            ROLE_RANK[a.role] - ROLE_RANK[b.role] || b.caps - a.caps || a.number - b.number
        ),
    [squad, numbers]
  );
  const customised = Boolean(lineups[teamId]);
  const focus = selection ? squad.find((player) => player.number === selection.number) ?? null : null;
  const focusRatings = focus ? ratingsFor(team, focus) : null;

  function changeTeam(nextTeamId: string) {
    setTeamId(nextTeamId);
    setNumbers(lineups[nextTeamId] ?? defaultNumbers(nextTeamId));
    setSelection(null);
    setNotice(null);
  }

  function applySwap(starterNumber: number, benchNumber: number) {
    const starter = squad.find((player) => player.number === starterNumber);
    const replacement = squad.find((player) => player.number === benchNumber);
    if (!starter || !replacement) return;

    if ((starter.role === 'GK') !== (replacement.role === 'GK')) {
      setNotice('Goalkeepers can only be replaced by a goalkeeper.');
      setSelection(null);
      return;
    }

    const next = numbers.map((number) => (number === starterNumber ? benchNumber : number));
    setNumbers(next);
    onSave(teamId, next);
    setNotice(`${surname(replacement.name)} replaces ${surname(starter.name)}.`);
    setSelection(null);
  }

  function pick(zone: 'xi' | 'bench', number: number) {
    if (selection) {
      if (selection.zone === 'xi' && zone === 'bench') {
        applySwap(selection.number, number);
        return;
      }
      if (selection.zone === 'bench' && zone === 'xi') {
        applySwap(number, selection.number);
        return;
      }
      if (selection.zone === zone && selection.number === number) {
        setSelection(null);
        return;
      }
    }
    setSelection({ zone, number });
    setNotice(null);
  }

  function autoPick() {
    const next = defaultNumbers(teamId);
    setNumbers(next);
    onSave(teamId, null);
    setSelection(null);
    setNotice('Default starting eleven restored.');
  }

  return (
    <div className="squad-manager">
      <div className="sm-head">
        <button type="button" className="ghost-btn" onClick={onBack}>
          ← Back
        </button>
        <div className="sm-title">
          <p className="kicker">Squad management · 4-3-3</p>
          <h2>Pick your eleven</h2>
        </div>
        <label className="sm-team-pick">
          <span>Nation</span>
          <select value={teamId} onChange={(event) => changeTeam(event.target.value)}>
            {TEAM_CHOICES.map((choice) => (
              <option key={choice.id} value={choice.id}>
                {choice.name}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="sm-team-bar">
        <Flag team={team} size={34} />
        <div className="sm-team-meta">
          <strong>{team.name}</strong>
          <small>
            Group {team.group} · {squad.length}-man squad ·{' '}
            {customised ? 'custom XI' : 'default XI'}
          </small>
        </div>
        <button type="button" className="ghost-btn" onClick={autoPick}>
          Auto pick
        </button>
      </div>

      <div className="sm-board">
        <section className="sm-pitch-panel">
          <div className="sm-pitch">
            {ROWS.map((row) => {
              const players = xi.slice(row.from, row.to);
              return (
                <div
                  className={`sm-row is-${row.role.toLowerCase()}`}
                  key={row.role}
                  aria-label={row.label}
                >
                  {players.map((player) => {
                    const selected =
                      selection?.zone === 'xi' && selection.number === player.number;
                    return (
                      <button
                        key={player.number}
                        type="button"
                        className={`sm-slot ${selected ? 'is-selected' : ''}`}
                        onClick={() => pick('xi', player.number)}
                        aria-pressed={selected}
                        title={`${player.name} · ${ROLE_LABEL[player.role]}`}
                      >
                        <span className="sm-slot-rating">{overallFor(team, player)}</span>
                        <span className="sm-slot-num">{player.number}</span>
                        <span className="sm-slot-name">{surname(player.name)}</span>
                      </button>
                    );
                  })}
                </div>
              );
            })}
          </div>
          <p className="sm-hint">
            Tap a starter, then a replacement from the bench. Goalkeepers only swap with
            goalkeepers.
          </p>

          <div className={`sm-focus ${focus ? 'has-player' : ''}`}>
            {focus && focusRatings ? (
              <>
                <PlayerPortrait
                  team={team}
                  player={focus}
                  size={88}
                  expression="focused"
                  rating={focusRatings.overall}
                />
                <div className="sm-focus-body">
                  <div className="sm-focus-head">
                    <div>
                      <span className="sm-focus-kicker">
                        {selection?.zone === 'xi' ? 'Starting XI' : 'Bench'} · #{focus.number}
                      </span>
                      <h3>{focus.name}</h3>
                      <small>
                        {ROLE_LABEL[focus.role]} · {focus.caps} caps
                      </small>
                    </div>
                    <span
                      className="sm-focus-ovr"
                      style={{ color: ratingTone(focusRatings.overall) }}
                    >
                      {focusRatings.overall}
                      <small>OVR</small>
                    </span>
                  </div>
                  <div className="sm-attrs">
                    {focusRatings.attributes.map((attribute) => (
                      <div className="sm-attr" key={attribute.key} title={attribute.label}>
                        <span>{attribute.key}</span>
                        <b>{attribute.value}</b>
                        <i>
                          <span
                            style={{
                              width: `${attribute.value}%`,
                              background: ratingTone(attribute.value)
                            }}
                          />
                        </i>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            ) : (
              <p className="sm-focus-empty">
                Tap a player to open his rating card and generated portrait.
              </p>
            )}
          </div>
        </section>

        <section className="sm-bench">
          <div className="sm-bench-head">
            <h3>Bench</h3>
            <span>{bench.length} available</span>
          </div>
          <ul className="sm-bench-list">
            {bench.map((player) => {
              const selected =
                selection?.zone === 'bench' && selection.number === player.number;
              const rating = overallFor(team, player);
              return (
                <li key={player.number}>
                  <button
                    type="button"
                    className={`sm-player ${selected ? 'is-selected' : ''}`}
                    onClick={() => pick('bench', player.number)}
                    aria-pressed={selected}
                  >
                    <PlayerPortrait team={team} player={player} size={36} showNumber expression="neutral" />
                    <span className="sm-player-name">
                      <strong>{player.name}</strong>
                      <small>
                        {ROLE_LABEL[player.role]} · {player.caps} caps
                      </small>
                    </span>
                    <span className="sm-player-rating" style={{ color: ratingTone(rating) }}>
                      {rating}
                    </span>
                    <span className={`sm-player-role is-${player.role.toLowerCase()}`}>
                      {player.role}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          <p className="sm-save-note">
            {notice ?? 'Your XI is saved automatically and used in every match for this nation.'}
          </p>
        </section>
      </div>
    </div>
  );
}
