import { useState } from 'react';
import { getTeam } from '../data/teams';
import {
  CAREER_HISTORY_LIMIT,
  CAREER_ROUNDS,
  CareerManager,
  type CareerReport,
  type CareerState
} from '../career/CareerManager';
import { Flag } from './Flag';
import { MatchReport } from './MatchReport';

interface CareerScreenProps {
  state: CareerState;
  onPlay: () => void;
  onSimulateRound: () => void;
  onManageSquad: () => void;
  onNextSeason: () => void;
  onAbandon: () => void;
  onExit: () => void;
}

export function CareerScreen({
  state,
  onPlay,
  onSimulateRound,
  onManageSquad,
  onNextSeason,
  onAbandon,
  onExit
}: CareerScreenProps) {
  const [openReport, setOpenReport] = useState<CareerReport | null>(null);
  const team = getTeam(state.teamId);
  const history = state.history ?? [];
  const table = CareerManager.table(state);
  const fixture = CareerManager.playerFixture(state);
  const roundFixtures = CareerManager.roundFixtures(state, Math.min(state.round, CAREER_ROUNDS));
  const record = CareerManager.playerRecord(state);
  const champion = state.championId ? getTeam(state.championId) : null;
  const position = table.findIndex((row) => row.teamId === state.teamId) + 1;
  const discipline = CareerManager.disciplineOf(state, state.teamId);

  return (
    <div className="career-screen">
      <div className="career-head">
        <button type="button" className="ghost-btn" onClick={onExit}>
          ← Menu
        </button>
        <div className="career-title">
          <Flag team={team} size={38} />
          <div>
            <p className="kicker">Career · season {state.season}</p>
            <h2>{team.name}</h2>
          </div>
        </div>
        <span className="career-rank">
          <strong>P{position}</strong>
          <small>{record.won}W {record.drawn}D {record.lost}L</small>
        </span>
      </div>

      <div className="career-grid">
        <section className="career-main">
          {champion ? (
            <div className={`next-fixture ${champion.id === team.id ? 'is-champion' : ''}`}>
              <p className="kicker">Season {state.season} complete</p>
              <div className="next-teams">
                <Flag team={champion} size={44} />
                <div>
                  <strong>{champion.name}</strong>
                  <small>{champion.id === team.id ? 'Champions — your nation tops the table' : 'League champions'}</small>
                </div>
              </div>
              <button type="button" className="btn btn-primary" onClick={onNextSeason}>
                Start season {state.season + 1}
              </button>
            </div>
          ) : fixture ? (
            <div className="next-fixture">
              <p className="kicker">
                Round {fixture.round} of {CAREER_ROUNDS} · {fixture.homeId === team.id ? 'Home' : 'Away'}
              </p>
              {discipline.bans > 0 && (
                <p className="suspension-note">
                  {discipline.bans} player{discipline.bans === 1 ? '' : 's'} suspended — you start
                  with {11 - discipline.bans} on the pitch.
                </p>
              )}
              <div className="next-teams">
                <span className="next-team">
                  <Flag team={getTeam(fixture.homeId)} size={44} />
                  <strong>{getTeam(fixture.homeId).name}</strong>
                </span>
                <span className="next-vs">vs</span>
                <span className="next-team is-right">
                  <strong>{getTeam(fixture.awayId).name}</strong>
                  <Flag team={getTeam(fixture.awayId)} size={44} />
                </span>
              </div>
              <div className="next-actions">
                <button type="button" className="btn btn-primary" onClick={onPlay}>
                  Play match
                </button>
                <button type="button" className="btn btn-ghost" onClick={onSimulateRound}>
                  Simulate round
                </button>
                <button type="button" className="btn btn-ghost" onClick={onManageSquad}>
                  Manage squad
                </button>
              </div>
            </div>
          ) : null}

          <div className="career-card">
            <div className="career-card-head">
              <h3>Recent matches</h3>
              <span className="muted">Last {CAREER_HISTORY_LIMIT} reports</span>
            </div>
            {history.length === 0 ? (
              <p className="muted discipline-hint">
                Play a career match and its full-time report is kept here.
              </p>
            ) : (
              <ul className="report-history">
                {history.map((entry, index) => {
                  const home = getTeam(entry.homeId);
                  const away = getTeam(entry.awayId);
                  return (
                    <li key={`${entry.season}-${entry.round}-${entry.fixtureId}-${index}`}>
                      <button
                        type="button"
                        className="history-row"
                        onClick={() => setOpenReport(entry)}
                      >
                        <span className="history-meta">
                          S{entry.season} · R{entry.round}
                        </span>
                        <span className="history-team">
                          <Flag team={home} size={16} /> {home.code}
                        </span>
                        <span className="history-score">
                          {entry.result.homeGoals}–{entry.result.awayGoals}
                        </span>
                        <span className="history-team is-right">
                          {away.code} <Flag team={away} size={16} />
                        </span>
                        <span className="history-view">View</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <div className="career-card">
            <div className="career-card-head">
              <h3>Round {Math.min(state.round, CAREER_ROUNDS)} fixtures</h3>
              <span className="muted">Simulated results count in the table</span>
            </div>
            <ul className="fixture-list">
              {roundFixtures.map((item) => {
                const home = getTeam(item.homeId);
                const away = getTeam(item.awayId);
                const mine = item.homeId === team.id || item.awayId === team.id;
                return (
                  <li key={item.id} className={mine ? 'is-mine' : ''}>
                    <span className="fixture-team">
                      <Flag team={home} size={18} /> {home.code}
                    </span>
                    <span className={`fixture-score ${item.played ? '' : 'is-pending'}`}>
                      {item.played ? `${item.homeGoals} – ${item.awayGoals}` : 'v'}
                    </span>
                    <span className="fixture-team is-right">
                      {away.code} <Flag team={away} size={18} />
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        </section>

        <aside className="career-card career-table-card">
          <div className="career-card-head">
            <h3>League table</h3>
          </div>
          <table className="career-table">
            <thead>
              <tr>
                <th>#</th>
                <th>Nation</th>
                <th>P</th>
                <th>GD</th>
                <th>Pts</th>
              </tr>
            </thead>
            <tbody>
              {table.map((row, index) => {
                const rowTeam = getTeam(row.teamId);
                return (
                  <tr key={row.teamId} className={row.teamId === team.id ? 'is-mine' : ''}>
                    <td>{index + 1}</td>
                    <td>
                      <span className="table-team">
                        <Flag team={rowTeam} size={16} /> {rowTeam.name}
                      </span>
                    </td>
                    <td>{row.played}</td>
                    <td>{row.gd > 0 ? `+${row.gd}` : row.gd}</td>
                    <td>
                      <strong>{row.points}</strong>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <div className="discipline-block">
            <div className="career-card-head">
              <h3>Discipline</h3>
              <span className="muted">season {state.season}</span>
            </div>
            <div className="discipline-stats">
              <span className="discipline-stat">
                <i className="mini-card is-yellow" aria-hidden="true" />
                <strong>{discipline.yellows}</strong>
                <small>towards ban</small>
              </span>
              <span className="discipline-stat">
                <i className="mini-card is-red" aria-hidden="true" />
                <strong>{discipline.reds}</strong>
                <small>red cards</small>
              </span>
              <span className="discipline-stat">
                <strong>{discipline.bans}</strong>
                <small>match bans</small>
              </span>
            </div>
            <p className="muted discipline-hint">
              Two yellow cards in a season or a red card means a one-match ban, played a player
              short.
            </p>
          </div>
          <button type="button" className="ghost-btn career-abandon" onClick={onAbandon}>
            Abandon career
          </button>
        </aside>
      </div>

      {openReport && (
        <div className="report-modal">
          <MatchReport
            home={getTeam(openReport.homeId)}
            away={getTeam(openReport.awayId)}
            result={openReport.result}
            actionLabel="Close"
            onContinue={() => setOpenReport(null)}
          />
        </div>
      )}
    </div>
  );
}
