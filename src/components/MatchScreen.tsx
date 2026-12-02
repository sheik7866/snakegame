import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AudioManager } from '../audio/AudioManager';
import type { MatchResult, Side, Team } from '../types';
import { Flag } from './Flag';
import { MatchReport } from './MatchReport';
import { MatchScene, type Quality } from '../three/MatchScene';
import {
  FIELD,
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
      <div className="pitch-wrap pitch-wrap-3d" onWheel={onWheel}>
        <Scene sim={sim} zoom={zoom} quality={quality} />

        <div className="match-topbar">
          {!intro && !result && (
            <button
              type="button"
              className="match-pause"
              aria-label={paused ? 'Resume match' : 'Pause match'}
              onClick={() => setPausedBoth(!pausedRef.current)}
            >
              <span className="pause-bars" aria-hidden="true">
                ❚❚
              </span>
            </button>
          )}

          <div
            className="match-scorebar"
            aria-label={`${home.name} ${homeScore}, ${away.name} ${awayScore}`}
          >
            <span className={`match-team ${userSide === 'home' ? 'is-you' : ''}`}>
              <Flag team={home} size={20} />
              <b>{home.code}</b>
            </span>
            <span className="score-line">
              <strong>{homeScore}</strong>
              <i>–</i>
              <strong>{awayScore}</strong>
            </span>
            <span className={`match-team is-away ${userSide === 'away' ? 'is-you' : ''}`}>
              <b>{away.code}</b>
              <Flag team={away} size={20} />
            </span>
            <span className="score-clock">
              <b>{practice ? 'PRACTICE' : snapshot.clock}</b>
              {!practice && (
                <small>{snapshot.half === 1 ? '1ST HALF' : '2ND HALF'}</small>
              )}
            </span>
          </div>
        </div>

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

        {paused && !result && (
          <div className="overlay match-pause-overlay">
            <div className="overlay-card pause-card">
              <p className="kicker">Match paused</p>
              <h2>
                {home.name} <span className="pause-vs">vs</span> {away.name}
              </h2>
              <div className="pause-score">
                {homeScore} <i>–</i> {awayScore}
              </div>

              <div className="pause-stats">
                <span>
                  <b>{snapshot.possession}%</b>
                  <small>Possession</small>
                </span>
                <span>
                  <b>
                    {snapshot.shotsHome}–{snapshot.shotsAway}
                  </b>
                  <small>Shots</small>
                </span>
                <span>
                  <b>
                    {snapshot.homeYellows}–{snapshot.awayYellows}
                  </b>
                  <small>Cards</small>
                </span>
                <span>
                  <b>
                    {snapshot.homeMen}–{snapshot.awayMen}
                  </b>
                  <small>On pitch</small>
                </span>
              </div>

              <p className="pause-player">
                Controlling{' '}
                <strong>
                  #{snapshot.controlledNumber} · {snapshot.controlledName}
                </strong>
              </p>

              <div className="pause-zoom">
                <button
                  type="button"
                  onClick={() => setZoom((value) => Math.max(0, value - 0.1))}
                  aria-label="Zoom out"
                >
                  −
                </button>
                <span>Camera {Math.round(zoom * 100)}%</span>
                <button
                  type="button"
                  onClick={() => setZoom((value) => Math.min(1, value + 0.1))}
                  aria-label="Zoom in"
                >
                  +
                </button>
              </div>

              <div className="overlay-actions">
                <button type="button" className="btn btn-primary" onClick={() => setPausedBoth(false)}>
                  Resume
                </button>
                <button type="button" className="btn btn-ghost" onClick={onQuit}>
                  Quit match
                </button>
              </div>

              <p className="pause-hint">
                WASD move · Space pass · J shoot · K tackle · Shift sprint · [ ] zoom
              </p>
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

        {!result && !intro && !paused && <TouchControls sim={sim} />}
        {!result && !intro && !paused && <MiniMap sim={sim} />}
      </div>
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
        <span className="stick-mark is-up">▲</span>
        <span className="stick-mark is-right">▶</span>
        <span className="stick-mark is-down">▼</span>
        <span className="stick-mark is-left">◀</span>
        <span className="stick-knob" style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }} />
      </div>

      <div className="action-cluster">
        <button
          type="button"
          className="match-action is-sprint"
          aria-label="Sprint"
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
          <b>»</b>
          <span>Sprint</span>
        </button>
        <button
          type="button"
          className="match-action is-tackle"
          aria-label="Tackle"
          onPointerDown={() => sim.press('tackle')}
        >
          <b>C</b>
          <span>Tackle</span>
        </button>
        <button
          type="button"
          className="match-action is-shoot"
          aria-label="Shoot"
          onPointerDown={() => sim.press('shoot')}
        >
          <b>A</b>
          <span>Shoot</span>
        </button>
        <button
          type="button"
          className="match-action is-pass"
          aria-label="Pass"
          onPointerDown={() => sim.press('pass')}
        >
          <b>B</b>
          <span>Pass</span>
        </button>
      </div>
    </div>
  );
}

function MiniMap({ sim }: { sim: MatchSimulation }) {
  const user = sim.userSide;
  const attacking = user === 'home' ? sim.ball.pos.x >= 0 : sim.ball.pos.x <= 0;
  const clamp01 = (value: number) => Math.max(0, Math.min(1, value));
  const spot = (z: number, x: number) => ({
    cx: 4 + clamp01((z + FIELD.halfWidth) / (FIELD.halfWidth * 2)) * 82,
    cy: 4 + clamp01((x + FIELD.halfLength) / (FIELD.halfLength * 2)) * 120
  });
  const ball = spot(sim.ball.pos.z, sim.ball.pos.x);

  return (
    <div className="mini-map" aria-hidden="true">
      <svg viewBox="0 0 90 128">
        <rect x="3" y="3" width="84" height="122" rx="5" className="mini-frame" />
        <line x1="3" y1="64" x2="87" y2="64" className="mini-line" />
        <circle cx="45" cy="64" r="12" className="mini-line" />
        <rect x="26" y="3" width="38" height="13" className="mini-line" />
        <rect x="26" y="112" width="38" height="13" className="mini-line" />
        {sim.players
          .filter((player) => !player.sentOff && !player.suspended)
          .map((player) => {
            const point = spot(player.pos.z, player.pos.x);
            return (
              <circle
                key={player.id}
                cx={point.cx}
                cy={point.cy}
                r={player.isGK ? 2.6 : 2}
                className={player.side === user ? 'mini-user' : 'mini-opp'}
              />
            );
          })}
        <circle cx={ball.cx} cy={ball.cy} r="2.4" className="mini-ball" />
      </svg>
      <span className={`attack-tag ${attacking ? 'is-attacking' : 'is-defending'}`}>
        {attacking ? 'ATTACKING' : 'DEFENDING'}
      </span>
    </div>
  );
}
