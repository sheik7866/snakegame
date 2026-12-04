import { useState } from 'react';
import type { MatchCardRecord, MatchGoal, MatchResult, Team } from '../types';
import type { MatchHighlight } from '../three/sim/MatchSimulation';
import { Flag } from './Flag';

interface MatchReportProps {
  home: Team;
  away: Team;
  result: MatchResult;
  practice?: boolean;
  knockout?: boolean;
  /** Button label; defaults to Continue (or Finish session in practice). */
  actionLabel?: string;
  /** The played match's highlights, newest last. */
  highlights?: MatchHighlight[];
  /** Watch a recorded moment again from the goal camera. */
  onReplay?: (highlight: MatchHighlight) => void;
  /** Hidden while a replay is playing over the pitch. */
  hidden?: boolean;
  onContinue: () => void;
}

function GoalList({ goals, code }: { goals: MatchGoal[]; code: string }) {
  if (goals.length === 0) return <p className="report-empty">No goals</p>;
  return (
    <ul className="report-list">
      {goals.map((goal, index) => (
        <li className="report-goal" key={`${goal.minute}-${goal.number}-${index}`}>
          <span className="report-minute">{goal.minute}'</span>
          <span className="report-player">
            {goal.name ?? (goal.number > 0 ? `#${goal.number}` : code)}
            {goal.ownGoal && <em className="report-og">OG</em>}
          </span>
        </li>
      ))}
    </ul>
  );
}

function CardList({ cards }: { cards: MatchCardRecord[] }) {
  if (cards.length === 0) return <p className="report-empty">No cards</p>;
  return (
    <ul className="report-list">
      {cards.map((card, index) => (
        <li className="report-card-line" key={`${card.minute}-${card.number}-${index}`}>
          <i className={`mini-card is-${card.type}`} />
          <span className="report-minute">{card.minute}'</span>
          <span className="report-player">{card.name ?? `#${card.number}`}</span>
          <span className="report-reason">{card.reason}</span>
        </li>
      ))}
    </ul>
  );
}

export function MatchReport({
  home,
  away,
  result,
  practice = false,
  knockout = false,
  actionLabel,
  highlights = [],
  onReplay,
  hidden = false,
  onContinue
}: MatchReportProps) {
  const [view, setView] = useState<'report' | 'highlights'>('report');
  const goals = result.goals ?? [];
  const cards = result.cards ?? [];
  const homePossession = result.homePossession ?? 50;
  const awayPossession = 100 - homePossession;
  const homeYellows = result.homeYellows ?? 0;
  const awayYellows = result.awayYellows ?? 0;
  const homeReds = result.homeReds ?? 0;
  const awayReds = result.awayReds ?? 0;
  const homeMen = result.homeMen ?? 11;
  const awayMen = result.awayMen ?? 11;
  const shortHanded = homeMen < 11 || awayMen < 11;

  const headline =
    result.winner === 'draw'
      ? 'Honours even'
      : `${result.winner === 'home' ? home.name : away.name} win`;

  return (
    <div className={`overlay${hidden ? ' is-hidden' : ''}`}>
      <div className="overlay-card match-report">
        <p className="kicker">{practice ? 'Session over' : 'Full time'}</p>
        <div className="result-score">
          <Flag team={home} size={34} />
          <span>
            {result.homeGoals} – {result.awayGoals}
          </span>
          <Flag team={away} size={34} />
        </div>
        <h2>{headline}</h2>
        <p className="overlay-text">
          {home.name} vs {away.name}
          {result.winner === 'draw' && knockout ? ' · a shootout decides this tie' : ''}
        </p>

        <div className="report-tabs" role="tablist" aria-label="Match report view">
          <button
            type="button"
            role="tab"
            aria-selected={view === 'report'}
            className={view === 'report' ? 'is-active' : ''}
            onClick={() => setView('report')}
          >
            Report
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={view === 'highlights'}
            className={view === 'highlights' ? 'is-active' : ''}
            onClick={() => setView('highlights')}
          >
            Highlights <b>{highlights.length}</b>
          </button>
        </div>

        {view === 'highlights' ? (
          highlights.length === 0 ? (
            <p className="report-empty highlight-empty">No highlights in this match.</p>
          ) : (
            <>
              <ul className="highlight-list">
                {highlights.map((highlight, index) => {
                  const tag =
                    highlight.kind === 'goal'
                      ? 'Goal'
                      : highlight.kind === 'save'
                        ? 'Save'
                        : 'Woodwork';
                  const replayable = Boolean(onReplay && highlight.replay);
                  return (
                    <li key={`${highlight.kind}-${highlight.minute}-${index}`}>
                      <button
                        type="button"
                        className={`highlight is-${highlight.kind}`}
                        disabled={!replayable}
                        aria-label={
                          replayable
                            ? `Replay ${tag.toLowerCase()}, ${highlight.minute}': ${highlight.title}`
                            : undefined
                        }
                        onClick={() => onReplay?.(highlight)}
                      >
                        <span className="highlight-minute">{highlight.minute}'</span>
                        <span className="highlight-tag">{tag}</span>
                        <span className="highlight-team">
                          {highlight.side === 'home' ? home.code : away.code}
                        </span>
                        <span className="highlight-title">{highlight.title}</span>
                        <span className="highlight-play" aria-hidden="true">
                          ▶
                        </span>
                        <span className="highlight-detail">{highlight.detail}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
              {highlights.some((highlight) => highlight.replay) && (
                <p className="highlight-hint">
                  Pick a moment to watch it again from the goal camera.
                </p>
              )}
            </>
          )
        ) : (
          <div className="report-columns">
            {(['home', 'away'] as const).map((side) => {
            const team = side === 'home' ? home : away;
            const teamGoals = goals.filter((goal) => goal.side === side);
            const teamCards = cards.filter((card) => card.side === side);
            return (
              <section className="report-team" key={side}>
                <header className="report-team-head">
                  <Flag team={team} size={20} />
                  <strong>{team.name}</strong>
                </header>
                <div className="report-block">
                  <span className="report-label">Goals</span>
                  <GoalList goals={teamGoals} code={team.code} />
                </div>
                <div className="report-block">
                  <span className="report-label">Cards</span>
                  <CardList cards={teamCards} />
                </div>
              </section>
            );
          })}
          </div>
        )}

        <div className="report-stats">
          <div className="report-stat">
            <span>{homePossession}%</span>
            <b>Possession</b>
            <span>{awayPossession}%</span>
          </div>
          <div className="report-stat">
            <span>{result.homeShots ?? 0}</span>
            <b>Shots</b>
            <span>{result.awayShots ?? 0}</span>
          </div>
          <div className="report-stat">
            <span>
              {homeYellows}Y {homeReds}R
            </span>
            <b>Cards</b>
            <span>
              {awayYellows}Y {awayReds}R
            </span>
          </div>
          {shortHanded && (
            <div className="report-stat">
              <span>{homeMen}</span>
              <b>On the pitch</b>
              <span>{awayMen}</span>
            </div>
          )}
        </div>

        <div className="overlay-actions">
          <button type="button" className="btn btn-primary" onClick={onContinue}>
            {actionLabel ?? (practice ? 'Finish session' : 'Continue')}
          </button>
        </div>
      </div>
    </div>
  );
}
