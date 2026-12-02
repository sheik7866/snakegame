import { GROUPS, getTeam } from '../data/teams';
import {
  STAGE_LABELS,
  TournamentManager,
  type BracketMatch,
  type Stage,
  type TableRow,
  type TournamentState
} from '../tournament/TournamentManager';
import { Flag } from './Flag';

interface TournamentScreenProps {
  state: TournamentState;
  onPlay: () => void;
  onSimulate: () => void;
  onExit: () => void;
  onRestart: () => void;
}

const PROGRESS: Stage[] = ['group', 'r32', 'r16', 'qf', 'sf', 'final'];

function Table({ rows, group, playerId }: { rows: TableRow[]; group: string; playerId: string }) {
  return (
    <div className={`group-card ${rows.some((r) => r.teamId === playerId) ? 'is-mine' : ''}`}>
      <div className="group-title">
        <span>Group {group}</span>
      </div>
      <table className="group-table">
        <thead>
          <tr>
            <th>#</th>
            <th className="th-team">Team</th>
            <th>W</th>
            <th>D</th>
            <th>L</th>
            <th>GD</th>
            <th>Pts</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => {
            const team = getTeam(row.teamId);
            const isPlayer = row.teamId === playerId;
            const qualifier = index < 2 ? 'is-qualify' : index === 2 ? 'is-third' : '';
            return (
              <tr key={row.teamId} className={`${isPlayer ? 'is-player' : ''} ${qualifier}`}>
                <td className="td-pos">{index + 1}</td>
                <td className="td-team">
                  <Flag team={team} size={16} />
                  <span>{team.code}</span>
                </td>
                <td>{row.won}</td>
                <td>{row.drawn}</td>
                <td>{row.lost}</td>
                <td>{row.gd > 0 ? `+${row.gd}` : row.gd}</td>
                <td className="td-pts">{row.points}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function KnockoutCard({
  match,
  playerId,
  label
}: {
  match: BracketMatch;
  playerId: string;
  label?: string;
}) {
  const home = match.homeId ? getTeam(match.homeId) : null;
  const away = match.awayId ? getTeam(match.awayId) : null;
  const isMine = match.homeId === playerId || match.awayId === playerId;

  const row = (team: typeof home, score: number | null, pens: number | null) => (
    <div className={`ko-row ${team && match.winnerId === team.id ? 'is-winner' : ''}`}>
      {team ? (
        <>
          <Flag team={team} size={16} />
          <span className="ko-name">{team.name}</span>
          <span className="ko-score">
            {score ?? '–'}
            {pens !== null && <small>({pens})</small>}
          </span>
        </>
      ) : (
        <>
          <span className="ko-placeholder-flag" />
          <span className="ko-name muted">To be decided</span>
          <span className="ko-score">–</span>
        </>
      )}
    </div>
  );

  return (
    <div className={`ko-match ${isMine ? 'is-mine' : ''} ${match.played ? 'is-played' : ''}`}>
      {label && <div className="ko-stage">{label}</div>}
      {row(home, match.homeGoals, match.homePens)}
      {row(away, match.awayGoals, match.awayPens)}
    </div>
  );
}

export function TournamentScreen({
  state,
  onPlay,
  onSimulate,
  onExit,
  onRestart
}: TournamentScreenProps) {
  const player = getTeam(state.playerTeamId);
  const next = TournamentManager.nextPlayerMatch(state);
  const stageIndex = PROGRESS.indexOf(state.stage === 'third' ? 'final' : state.stage);
  const champion = state.championId ? getTeam(state.championId) : null;
  const finished = state.stage === 'done';

  const nextLabel = (() => {
    if (!next) return null;
    if (next.kind === 'group') {
      return {
        title: `Matchday ${next.fixture.matchday}`,
        opponentId: next.fixture.homeId === state.playerTeamId ? next.fixture.awayId : next.fixture.homeId
      };
    }
    return {
      title: STAGE_LABELS[next.match.stage],
      opponentId:
        next.match.homeId === state.playerTeamId ? next.match.awayId : next.match.homeId
    };
  })();

  const opponent = nextLabel?.opponentId ? getTeam(nextLabel.opponentId) : null;

  return (
    <div className="tournament-screen">
      <div className="tour-head">
        <button type="button" className="ghost-btn" onClick={onExit}>
          ← Menu
        </button>
        <div className="tour-title">
          <p className="kicker">World Cup 2026</p>
          <h2>
            <Flag team={player} size={30} /> {player.name}
          </h2>
        </div>
        <div className="tour-stage">{STAGE_LABELS[state.stage]}</div>
      </div>

      <div className="progress-track">
        {PROGRESS.map((stage, index) => (
          <span
            key={stage}
            className={`progress-step ${
              stageIndex >= index ? 'is-done' : ''
            } ${state.stage === stage ? 'is-current' : ''}`}
          >
            {stage === 'group' ? 'Groups' : STAGE_LABELS[stage].replace('Round of ', 'R')}
          </span>
        ))}
      </div>

      {finished && champion && (
        <div className={`champion-card ${state.championId === player.id ? 'is-yours' : ''}`}>
          <div className="confetti" aria-hidden="true">
            {Array.from({ length: 14 }).map((_, index) => (
              <span key={index} style={{ left: `${index * 7}%`, animationDelay: `${index * 0.12}s` }} />
            ))}
          </div>
          <p className="kicker">
            {state.championId === player.id ? 'You lifted the trophy' : 'Tournament complete'}
          </p>
          <div className="champion-flag">
            <Flag team={champion} size={64} />
          </div>
          <h2>{champion.name}</h2>
          <p className="overlay-text">
            {state.championId === player.id
              ? 'World champions. Every shootout, every result, earned on the pitch.'
              : `${champion.name} take the trophy. Your run ended in the ${STAGE_LABELS[state.stage]}.`}
          </p>
          <div className="overlay-actions">
            <button type="button" className="btn btn-primary" onClick={onRestart}>
              New tournament
            </button>
            <button type="button" className="btn btn-ghost" onClick={onExit}>
              Main menu
            </button>
          </div>
        </div>
      )}

      {!finished && nextLabel && opponent && (
        <div className="next-match">
          <div className="next-info">
            <p className="kicker">{nextLabel.title}</p>
            <div className="next-teams">
              <span className="next-team">
                <Flag team={player} size={34} />
                <strong>{player.name}</strong>
              </span>
              <span className="next-vs">vs</span>
              <span className="next-team">
                <Flag team={opponent} size={34} />
                <strong>{opponent.name}</strong>
              </span>
            </div>
          </div>
          <div className="next-actions">
            <button type="button" className="btn btn-primary" onClick={onPlay}>
              Play match
            </button>
            <button type="button" className="btn btn-ghost" onClick={onSimulate}>
              Simulate
            </button>
          </div>
        </div>
      )}

      {!finished && !nextLabel && (
        <div className="next-match">
          <div className="next-info">
            <p className="kicker">Waiting on other results</p>
            <p className="overlay-text">Advance the tournament to find your next opponent.</p>
          </div>
          <button type="button" className="btn btn-primary" onClick={onSimulate}>
            Advance
          </button>
        </div>
      )}

      {state.stage === 'group' && (
        <section className="section">
          <div className="section-head">
            <h3>Group stage</h3>
            <p>Top two of each group advance, plus the eight best third-placed teams.</p>
          </div>
          <div className="group-grid">
            {GROUPS.map((group) => (
              <Table
                key={group}
                group={group}
                rows={TournamentManager.table(state, group)}
                playerId={state.playerTeamId}
              />
            ))}
          </div>
        </section>
      )}

      {state.bracket.length > 0 && (
        <section className="section">
          <div className="section-head">
            <h3>Knockout bracket</h3>
            <p>Round of 32 through to the final in New Jersey.</p>
          </div>
          <div className="bracket-scroll">
            <div className="bracket-grid">
              {(['r32', 'r16', 'qf', 'sf', 'final'] as Stage[]).map((stage) => {
                const matches =
                  stage === 'final'
                    ? TournamentManager.stageMatches(state, 'final')
                    : TournamentManager.stageMatches(state, stage);
                const third = stage === 'final' ? TournamentManager.stageMatches(state, 'third') : [];
                if (matches.length === 0 && third.length === 0) return null;
                return (
                  <div className="bracket-col" key={stage}>
                    <div className={`bracket-col-title ${state.stage === stage ? 'is-current' : ''}`}>
                      {STAGE_LABELS[stage]}
                    </div>
                    {matches.map((match) => (
                      <KnockoutCard key={match.id} match={match} playerId={state.playerTeamId} />
                    ))}
                    {third.map((match) => (
                      <KnockoutCard
                        key={match.id}
                        match={match}
                        playerId={state.playerTeamId}
                        label="Third place"
                      />
                    ))}
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
