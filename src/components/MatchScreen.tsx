import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AudioManager } from '../audio/AudioManager';
import type { MatchResult, Side, Team } from '../types';
import { Flag } from './Flag';
import { MatchReport } from './MatchReport';
import { MatchScene, type Quality } from '../three/MatchScene';
import {
  MatchSimulation,
  type SimCard,
  type SimSnapshot
} from '../three/sim/MatchSimulation';

interface MatchScreenProps {
  home: Team;
  away: Team;
  userSide: Side;
  halfSeconds: number;
  practice?: boolean;
  knockout?: boolean;
  homeSuspended?: number;
  awaySuspended?: number;
  zoom?: number;
  quality?: Quality;
  onFinish: (result: MatchResult) => void;
  onQuit: () => void;
}

const Scene = memo(MatchScene);

export function MatchScreen({
  home,
  away,
  userSide,
  halfSeconds,
  practice = false,
  knockout = false,
  homeSuspended = 0,
  awaySuspended = 0,
  zoom: initialZoom = 0.55,
  quality = 'high',
  onFinish,
  onQuit
}: MatchScreenProps) {
  const [result, setResult] = useState<MatchResult | null>(null);
  const [paused, setPaused] = useState(false);
  const [intro, setIntro] = useState(true);
  const [zoom, setZoom] = useState(initialZoom);
  const [card, setCard] = useState<SimCard | null>(null);
  const pausedRef = useRef(false);

  const sim = useMemo(
    () =>
      new MatchSimulation({
        home,
        away,
        userSide,
        halfSeconds,
        practice,
        homeSuspended,
        awaySuspended,
        onFinish: (value) => {
          AudioManager.whistle();
          setResult(value);
        }
      }),
    [home, away, userSide, halfSeconds, practice, homeSuspended, awaySuspended]
  );

  const [snapshot, setSnapshot] = useState<SimSnapshot>(() => sim.snapshot());

  const setPausedBoth = useCallback(
    (value: boolean) => {
      pausedRef.current = value;
      setPaused(value);
      sim.paused = value;
    },
    [sim]
  );

  /* Pause for the intro, then kick off. */
  useEffect(() => {
    sim.paused = true;
    setIntro(true);
    setResult(null);
    setPaused(false);
    pausedRef.current = false;
    const timer = window.setTimeout(() => {
      setIntro(false);
      sim.paused = false;
    }, practice ? 1100 : 1900);
    return () => window.clearTimeout(timer);
  }, [sim, practice]);

  /* HUD polling + sound effects. */
  useEffect(() => {
    let lastMessage = '';
    const timer = window.setInterval(() => {
      for (const event of sim.drainEvents()) {
        if (event === 'goal') AudioManager.goal();
        else if (event === 'save') AudioManager.save();
        else if (event === 'whistle') AudioManager.whistle();
        else if (event === 'kick') AudioManager.kick();
        else if (event === 'pass') AudioManager.pass();
        else if (event === 'tackle') AudioManager.tackle();
      }
      const bookings = sim.drainCards();
      if (bookings.length > 0) {
        setCard(bookings[bookings.length - 1]);
        AudioManager.card();
      }
      const next = sim.snapshot();
      if (next.message !== lastMessage) {
        if (next.message === 'GOAL!') AudioManager.goal();
        lastMessage = next.message;
      }
      setSnapshot(next);
    }, 140);
    return () => window.clearInterval(timer);
  }, [sim]);

  /* A card hangs in the corner for a moment, like a broadcast graphic. */
  useEffect(() => {
    if (!card) return;
    const timer = window.setTimeout(() => setCard(null), 2600);
    return () => window.clearTimeout(timer);
  }, [card]);

  /* Keyboard. */
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) {
        event.preventDefault();
      }
      if (key === 'w' || key === 'arrowup') sim.input.forward = 1;
      if (key === 's' || key === 'arrowdown') sim.input.forward = -1;
      if (key === 'a' || key === 'arrowleft') sim.input.right = -1;
      if (key === 'd' || key === 'arrowright') sim.input.right = 1;
      if (key === 'shift') sim.input.sprint = true;
      if (event.repeat) return;

      if (key === 'j') sim.press('shoot');
      else if (key === ' ') sim.press('pass');
      else if (key === 'k') sim.press('tackle');
      else if (key === 'p' || key === 'escape') setPausedBoth(!pausedRef.current);
      else if (key === '[') setZoom((value) => Math.max(0, value - 0.1));
      else if (key === ']') setZoom((value) => Math.min(1, value + 0.1));
    };

    const onKeyUp = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase();
      if (key === 'w' || key === 'arrowup' || key === 's' || key === 'arrowdown') {
        sim.input.forward = 0;
      }
      if (key === 'a' || key === 'arrowleft' || key === 'd' || key === 'arrowright') {
        sim.input.right = 0;
      }
      if (key === 'shift') sim.input.sprint = false;
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [sim, setPausedBoth]);

  const onWheel = (event: React.WheelEvent<HTMLDivElement>) => {
    if (Math.abs(event.deltaY) < 1) return;
    setZoom((value) => Math.min(1, Math.max(0, value - Math.sign(event.deltaY) * 0.05)));
  };

  const homeScore = snapshot.homeGoals;
  const awayScore = snapshot.awayGoals;

  return (
    <div className={`match-screen ${practice ? 'is-practice' : ''}`}>
      <div className="scoreboard">
        <div className="score-team">
          <Flag team={home} size={30} />
          <span className="score-name">
            <strong>{home.name}</strong>
            <small>{userSide === 'home' ? 'You' : 'Opponent'}</small>
            {(snapshot.homeYellows > 0 || snapshot.homeReds > 0) && (
              <span className="card-chips">
                {snapshot.homeYellows > 0 && (
                  <i className="mini-card is-yellow">{snapshot.homeYellows}</i>
                )}
                {snapshot.homeReds > 0 && <i className="mini-card is-red">{snapshot.homeReds}</i>}
              </span>
            )}
          </span>
        </div>

        <div className="score-middle">
          <div className="score-line">
            <span>{homeScore}</span>
            <i>–</i>
            <span>{awayScore}</span>
          </div>
          <div className="score-clock">
            {practice ? 'Practice' : snapshot.clock}
            {!practice && <span className="half-tag">{snapshot.half === 1 ? '1st half' : '2nd half'}</span>}
          </div>
        </div>

        <div className="score-team is-right">
          <span className="score-name">
            <strong>{away.name}</strong>
            <small>{userSide === 'away' ? 'You' : 'Opponent'}</small>
            {(snapshot.awayYellows > 0 || snapshot.awayReds > 0) && (
              <span className="card-chips">
                {snapshot.awayYellows > 0 && (
                  <i className="mini-card is-yellow">{snapshot.awayYellows}</i>
                )}
                {snapshot.awayReds > 0 && <i className="mini-card is-red">{snapshot.awayReds}</i>}
              </span>
            )}
          </span>
          <Flag team={away} size={30} />
        </div>
      </div>

      <div className="match-meta">
        <span className="player-chip">
          <i className="player-dot" /> #{snapshot.controlledNumber} · {snapshot.controlledName}
        </span>
        <span>Possession {snapshot.possession}%</span>
        <span>
          Shots {snapshot.shotsHome} – {snapshot.shotsAway}
        </span>
        <span>
          Cards {snapshot.homeYellows}–{snapshot.awayYellows}
          {snapshot.homeReds + snapshot.awayReds > 0
            ? ` · Reds ${snapshot.homeReds}–${snapshot.awayReds}`
            : ''}
        </span>
        {(snapshot.homeMen < 11 || snapshot.awayMen < 11) && (
          <span className="men-short">
            {snapshot.homeMen} v {snapshot.awayMen} on the pitch
          </span>
        )}
        <span className="meta-hint">
          WASD move · Space pass · J shoot · K tackle · Shift sprint · [ ] zoom
        </span>
      </div>

      <div className="pitch-wrap pitch-wrap-3d" onWheel={onWheel}>
        <Scene sim={sim} zoom={zoom} quality={quality} />

        {snapshot.message && !intro && !result && (
          <div className={`match-banner phase-${snapshot.phase}`}>{snapshot.message}</div>
        )}

        {card && !intro && !result && (
          <div className={`card-flash is-${card.type}`}>
            <span className="card-shape" />
            <span className="card-flash-text">
              <strong>{card.type === 'red' ? 'Red card' : 'Yellow card'}</strong>
              <small>
                {card.name ?? `#${card.number}`} ·{' '}
                {card.side === 'home' ? home.code : away.code} · {card.reason}
              </small>
            </span>
          </div>
        )}

        {practice && !intro && !result && (
          <div className="practice-tip">
            Training session — dribble at the keeper, then hit <kbd>J</kbd> to shoot.
          </div>
        )}

        {intro && (
          <div className="match-intro">
            <div className="intro-teams">
              <span className="intro-team">
                <Flag team={home} size={54} />
                <strong>{home.name}</strong>
              </span>
              <span className="intro-vs">vs</span>
              <span className="intro-team">
                <Flag team={away} size={54} />
                <strong>{away.name}</strong>
              </span>
            </div>
            <p className="kicker">{practice ? 'Training session' : 'Under the lights'}</p>
          </div>
        )}

        <div className="match-controls">
          <button type="button" className="ghost-btn" onClick={() => setZoom((value) => Math.min(1, value + 0.1))}>
            Zoom +
          </button>
          <button type="button" className="ghost-btn" onClick={() => setZoom((value) => Math.max(0, value - 0.1))}>
            Zoom −
          </button>
          <button type="button" className="ghost-btn" onClick={() => setPausedBoth(!paused)}>
            {paused ? '▶ Resume' : '⏸ Pause'}
          </button>
        </div>

        {paused && !result && (
          <div className="overlay">
            <div className="overlay-card">
              <p className="kicker">Match paused</p>
              <h2>
                {home.name} vs {away.name}
              </h2>
              <p className="overlay-text">
                Camera zoom {Math.round(zoom * 100)}% · drag or use the buttons to reframe.
              </p>
              <div className="overlay-actions">
                <button type="button" className="btn btn-primary" onClick={() => setPausedBoth(false)}>
                  Resume
                </button>
                <button type="button" className="btn btn-ghost" onClick={onQuit}>
                  Quit match
                </button>
              </div>
            </div>
          </div>
        )}

        {result && (
          <MatchReport
            home={home}
            away={away}
            result={result}
            practice={practice}
            knockout={knockout}
            onContinue={() => onFinish(result)}
          />
        )}
      </div>

      {!result && !intro && !paused && (
        <TouchControls sim={sim} />
      )}
    </div>
  );
}

function TouchControls({ sim }: { sim: MatchSimulation }) {
  const padRef = useRef<HTMLDivElement | null>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const active = useRef(false);

  const move = (clientX: number, clientY: number) => {
    const pad = padRef.current;
    if (!pad) return;
    const rect = pad.getBoundingClientRect();
    const centreX = rect.left + rect.width / 2;
    const centreY = rect.top + rect.height / 2;
    const max = rect.width / 2 - 14;
    let dx = clientX - centreX;
    let dy = clientY - centreY;
    const length = Math.hypot(dx, dy);
    if (length > max) {
      dx = (dx / length) * max;
      dy = (dy / length) * max;
    }
    setKnob({ x: dx, y: dy });
    sim.input.right = Math.abs(dx) > max * 0.22 ? dx / max : 0;
    sim.input.forward = Math.abs(dy) > max * 0.22 ? -dy / max : 0;
  };

  const release = () => {
    active.current = false;
    setKnob({ x: 0, y: 0 });
    sim.input.right = 0;
    sim.input.forward = 0;
  };

  return (
    <div className="touch-controls">
      <div
        className="stick"
        ref={padRef}
        onPointerDown={(event) => {
          active.current = true;
          event.currentTarget.setPointerCapture(event.pointerId);
          move(event.clientX, event.clientY);
        }}
        onPointerMove={(event) => {
          if (active.current) move(event.clientX, event.clientY);
        }}
        onPointerUp={release}
        onPointerCancel={release}
      >
        <span className="stick-knob" style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }} />
      </div>

      <div className="action-pad">
        <button type="button" className="ctrl ctrl-pass" onPointerDown={() => sim.press('pass')}>
          Pass
        </button>
        <button type="button" className="ctrl ctrl-shoot" onPointerDown={() => sim.press('shoot')}>
          Shoot
        </button>
        <button type="button" className="ctrl ctrl-tackle" onPointerDown={() => sim.press('tackle')}>
          Tackle
        </button>
        <button
          type="button"
          className="ctrl ctrl-sprint"
          onPointerDown={() => {
            sim.input.sprint = true;
          }}
          onPointerUp={() => {
            sim.input.sprint = false;
          }}
          onPointerLeave={() => {
            sim.input.sprint = false;
          }}
          onPointerCancel={() => {
            sim.input.sprint = false;
          }}
        >
          Sprint
        </button>
      </div>
    </div>
  );
}
