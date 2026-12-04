import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AudioManager } from '../audio/AudioManager';
import type { MatchResult, Side, Team } from '../types';
import { squadFor } from '../data/squads';
import { ratingTone, ratingsFor } from '../data/playerRatings';
import { Flag } from './Flag';
import { MatchReport } from './MatchReport';
import { PlayerPortrait } from './PlayerPortrait';
import { MatchScene, type Quality } from '../three/MatchScene';
import { switchHintScreen } from '../three/switchHint';
import type { CameraAngle } from '../save/SaveManager';
import {
  FIELD,
  MAX_SUBSTITUTIONS,
  MatchSimulation,
  type MatchHighlight,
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
  homeLineup?: number[];
  awayLineup?: number[];
  zoom?: number;
  cameraAngle?: CameraAngle;
  quality?: Quality;
  /** Touch stick and button scale, 0.85 compact to 1.25 large. */
  controlScale?: number;
  onCameraAngle?: (angle: CameraAngle) => void;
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
  homeLineup,
  awayLineup,
  zoom: initialZoom = 0.75,
  cameraAngle: initialCameraAngle = 'follow',
  quality = 'high',
  controlScale = 1,
  onCameraAngle,
  onFinish,
  onQuit
}: MatchScreenProps) {
  const [result, setResult] = useState<MatchResult | null>(null);
  const [paused, setPaused] = useState(false);
  const [intro, setIntro] = useState(true);
  const [zoom, setZoom] = useState(initialZoom);
  const [cameraAngle, setCameraAngle] = useState<CameraAngle>(initialCameraAngle);
  const [card, setCard] = useState<SimCard | null>(null);
  const [subsOpen, setSubsOpen] = useState(false);
  const [outNumber, setOutNumber] = useState<number | null>(null);
  const [inNumber, setInNumber] = useState<number | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [replayHighlight, setReplayHighlight] = useState<MatchHighlight | null>(null);
  const [replayProgress, setReplayProgress] = useState(0);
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
        homeLineup,
        awayLineup,
        onFinish: (value) => {
          AudioManager.whistle();
          setResult(value);
        }
      }),
    [home, away, userSide, halfSeconds, practice, homeSuspended, awaySuspended, homeLineup, awayLineup]
  );

  const [snapshot, setSnapshot] = useState<SimSnapshot>(() => sim.snapshot());

  const setPausedBoth = useCallback(
    (value: boolean) => {
      pausedRef.current = value;
      setPaused(value);
      sim.paused = value;
      if (!value) {
        setSubsOpen(false);
        setOutNumber(null);
        setInNumber(null);
      }
    },
    [sim]
  );

  /* Pause for the intro, then kick off. */
  useEffect(() => {
    sim.paused = true;
    setIntro(true);
    setResult(null);
    setPaused(false);
    setSubsOpen(false);
    setOutNumber(null);
    setInNumber(null);
    setToast(null);
    setReplayHighlight(null);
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

  /* A substitution notice stays up long enough to read. */
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3600);
    return () => window.clearTimeout(timer);
  }, [toast]);

  /* A phone turned to portrait pauses the match instead of losing it. */
  useEffect(() => {
    const onOrientation = (event: Event) => {
      const detail = (event as CustomEvent<{ portrait?: boolean }>).detail;
      if (detail?.portrait) setPausedBoth(true);
    };
    window.addEventListener('wc26:orientation', onOrientation);
    return () => window.removeEventListener('wc26:orientation', onOrientation);
  }, [setPausedBoth]);

  /* Keyboard, plus a reset when the window or tab loses focus. */
  useEffect(() => {
    // Track held keys instead of setting and clearing each direction: holding
    // W and releasing S must not stop the run.
    const held = new Set<string>();
    const applyMovement = () => {
      const forward =
        (held.has('w') || held.has('arrowup') ? 1 : 0) -
        (held.has('s') || held.has('arrowdown') ? 1 : 0);
      const right =
        (held.has('d') || held.has('arrowright') ? 1 : 0) -
        (held.has('a') || held.has('arrowleft') ? 1 : 0);
      sim.input.forward = forward;
      sim.input.right = right;
    };
    const reset = () => {
      held.clear();
      sim.clearInput();
    };

    const onKeyDown = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) {
        event.preventDefault();
      }
      if (pausedRef.current) {
        if (event.repeat) return;
        if (key === 'p' || key === 'escape') setPausedBoth(false);
        else if (key === '[') setZoom((value) => Math.max(0, value - 0.1));
        else if (key === ']') setZoom((value) => Math.min(1, value + 0.1));
        return;
      }
      if (
        key === 'w' ||
        key === 'arrowup' ||
        key === 's' ||
        key === 'arrowdown' ||
        key === 'a' ||
        key === 'arrowleft' ||
        key === 'd' ||
        key === 'arrowright'
      ) {
        held.add(key);
        applyMovement();
      }
      if (key === 'shift') sim.input.sprint = true;
      if (event.repeat) return;

      if (key === 'j') sim.press('shoot');
      else if (key === ' ') sim.press('pass');
      else if (key === 'k') sim.press('tackle');
      else if (key === 'q') sim.press('switch');
      else if (key === 'p' || key === 'escape') setPausedBoth(true);
      else if (key === '[') setZoom((value) => Math.max(0, value - 0.1));
      else if (key === ']') setZoom((value) => Math.min(1, value + 0.1));
    };

    const onKeyUp = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase();
      held.delete(key);
      applyMovement();
      if (key === 'shift') sim.input.sprint = false;
    };

    const onVisibility = () => {
      if (document.hidden) reset();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', reset);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', reset);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [sim, setPausedBoth]);

  const onWheel = (event: React.WheelEvent<HTMLDivElement>) => {
    if (Math.abs(event.deltaY) < 1) return;
    setZoom((value) => Math.min(1, Math.max(0, value - Math.sign(event.deltaY) * 0.05)));
  };

  const homeScore = snapshot.homeGoals;
  const awayScore = snapshot.awayGoals;

  /* In-match substitutions for the side you control. */
  const userTeam = userSide === 'home' ? home : away;
  const subsLeft = sim.subsLeft(userSide);
  const bench = sim.bench(userSide);
  const onPitch = sim.players.filter(
    (player) => player.side === userSide && !player.sentOff && !player.suspended
  );
  const userSquad = useMemo(() => squadFor(userTeam.id), [userTeam.id]);
  const controlledPlayer =
    userSquad.find((player) => player.number === snapshot.controlledNumber) ?? null;
  const controlledRatings = controlledPlayer ? ratingsFor(userTeam, controlledPlayer) : null;
  const overallOf = (number: number) => {
    const player = userSquad.find((entry) => entry.number === number);
    return player ? ratingsFor(userTeam, player).overall : null;
  };
  const outgoing =
    outNumber === null ? null : onPitch.find((player) => player.number === outNumber) ?? null;
  const incoming =
    inNumber === null ? null : bench.find((player) => player.number === inNumber) ?? null;
  const keeperClash =
    outgoing !== null && incoming !== null && outgoing.isGK !== (incoming.role === 'GK');
  const canSub = outgoing !== null && incoming !== null && !keeperClash && subsLeft > 0;
  const subsHint =
    subsLeft === 0
      ? 'All five substitutions have been used.'
      : outgoing === null && incoming === null
        ? 'Pick the player coming off, then his replacement.'
        : incoming === null
          ? 'Now pick the replacement from the bench.'
          : outgoing === null
            ? 'Now pick the player coming off.'
            : keeperClash
              ? 'A goalkeeper can only replace the goalkeeper.'
              : 'Ready to confirm.';

  const closeSubs = () => {
    setSubsOpen(false);
    setOutNumber(null);
    setInNumber(null);
  };

  const playHighlight = (highlight: MatchHighlight) => {
    if (!sim.startReplay(highlight)) return;
    setReplayProgress(0);
    setReplayHighlight(highlight);
  };

  const closeReplay = () => {
    sim.stopReplay();
    setReplayHighlight(null);
  };

  /* The replay runs itself out; keep the lower third's progress in step. */
  useEffect(() => {
    if (!replayHighlight) return;
    const timer = window.setInterval(() => {
      if (!sim.replaying) {
        setReplayHighlight(null);
        return;
      }
      const clip = replayHighlight.replay;
      if (!clip) return;
      const frames = clip.frames;
      const duration = Math.max(0.001, frames[frames.length - 1].time - frames[0].time);
      setReplayProgress(Math.min(1, sim.replayTime / duration));
    }, 90);
    return () => window.clearInterval(timer);
  }, [replayHighlight, sim]);

  /* Escape leaves the replay; it must not also reach the match's pause key. */
  useEffect(() => {
    if (!replayHighlight) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      sim.stopReplay();
      setReplayHighlight(null);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [replayHighlight, sim]);

  const makeSub = () => {
    if (outgoing === null || incoming === null) return;
    const record = sim.substitute(userSide, outgoing.number, incoming.number);
    if (!record) {
      setToast('That substitution is not allowed.');
      return;
    }
    AudioManager.click();
    setToast(`${record.inName} replaces ${record.outName}`);
    closeSubs();
  };

  const chooseCameraAngle = useCallback(
    (angle: CameraAngle) => {
      setCameraAngle(angle);
      onCameraAngle?.(angle);
    },
    [onCameraAngle]
  );

  return (
    <div
      className={`match-screen ${practice ? 'is-practice' : ''}`}
      style={{ ['--control-scale' as string]: controlScale } as React.CSSProperties}
    >
      <div className="pitch-wrap pitch-wrap-3d" onWheel={onWheel}>
        <Scene
          sim={sim}
          zoom={zoom}
          quality={quality}
          revision={sim.squadVersion}
          sideline={cameraAngle === 'sideline'}
          close={cameraAngle === 'close'}
        />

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

        {snapshot.message && !intro && !result && snapshot.phase !== 'halftime' && (
          <div className={`match-banner phase-${snapshot.phase}`}>{snapshot.message}</div>
        )}

        {!practice && !intro && !result && snapshot.phase === 'halftime' && (
          <div className="overlay match-break-overlay">
            <div className="overlay-card break-card">
              <p className="kicker">Half time</p>
              <div className="break-score">
                <span>{home.code}</span>
                <b>
                  {homeScore} <i>–</i> {awayScore}
                </b>
                <span>{away.code}</span>
              </div>
              <p className="overlay-text">
                {homeScore === awayScore
                  ? `Level at the break · ${home.name} vs ${away.name}`
                  : `${homeScore > awayScore ? home.name : away.name} lead at the break`}
              </p>
              <div className="pause-stats break-stats">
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
                  <b>{snapshot.minute}'</b>
                  <small>Minute</small>
                </span>
              </div>
              <p className="break-note">Second half kicks off in a moment.</p>
            </div>
          </div>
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

        {toast && !intro && !result && (
          <div className="match-toast" role="status">
            <span className="match-toast-tag">SUB</span>
            <span>{toast}</span>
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

        {paused && !subsOpen && !result && (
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

              <div className="pause-player">
                {controlledPlayer ? (
                  <PlayerPortrait
                    team={userTeam}
                    player={controlledPlayer}
                    size={48}
                    expression="focused"
                  />
                ) : null}
                <div className="pause-player-meta">
                  <span>Controlling</span>
                  <strong>
                    #{snapshot.controlledNumber} · {snapshot.controlledName}
                  </strong>
                  {controlledRatings ? (
                    <small>
                      {controlledPlayer ? `${controlledPlayer.role} · ` : ''}
                      <b style={{ color: ratingTone(controlledRatings.overall) }}>
                        {controlledRatings.overall} OVR
                      </b>
                    </small>
                  ) : null}
                </div>
              </div>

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

              <div className="pause-views" role="group" aria-label="Camera angle">
                <span>Angle</span>
                <button
                  type="button"
                  className={cameraAngle === 'follow' ? 'is-active' : ''}
                  aria-pressed={cameraAngle === 'follow'}
                  onClick={() => chooseCameraAngle('follow')}
                >
                  Follow
                </button>
                <button
                  type="button"
                  className={cameraAngle === 'sideline' ? 'is-active' : ''}
                  aria-pressed={cameraAngle === 'sideline'}
                  onClick={() => chooseCameraAngle('sideline')}
                >
                  Sideline
                </button>
                <button
                  type="button"
                  className={cameraAngle === 'close' ? 'is-active' : ''}
                  aria-pressed={cameraAngle === 'close'}
                  onClick={() => chooseCameraAngle('close')}
                >
                  Close
                </button>
              </div>

              <div className="overlay-actions">
                <button type="button" className="btn btn-primary" onClick={() => setPausedBoth(false)}>
                  Resume
                </button>
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => setSubsOpen(true)}
                  disabled={bench.length === 0}
                >
                  Substitutions · {subsLeft}
                </button>
                <button type="button" className="btn btn-ghost" onClick={onQuit}>
                  Quit match
                </button>
              </div>

              <p className="pause-hint">
                WASD move · Space pass · J shoot · K defend · Q switch player · Shift sprint · [ ] zoom
              </p>
            </div>
          </div>
        )}

        {paused && subsOpen && !result && (
          <div className="overlay match-pause-overlay">
            <div className="overlay-card pause-card subs-card">
              <p className="kicker">Substitutions</p>
              <h2>{userTeam.name}</h2>
              <p className="subs-count">
                <b>{subsLeft}</b> of {MAX_SUBSTITUTIONS} changes left
              </p>

              <div className="subs-columns">
                <section>
                  <h3>On the pitch</h3>
                  <ul className="subs-list">
                    {onPitch.map((player) => {
                      const rating = overallOf(player.number);
                      return (
                        <li key={player.id}>
                          <button
                            type="button"
                            className={outNumber === player.number ? 'is-selected' : ''}
                            aria-pressed={outNumber === player.number}
                            onClick={() =>
                              setOutNumber(outNumber === player.number ? null : player.number)
                            }
                          >
                            <PlayerPortrait
                              team={userTeam}
                              player={player}
                              size={28}
                              showNumber
                              expression={
                                player.number === snapshot.controlledNumber ? 'focused' : 'neutral'
                              }
                            />
                            <span className="subs-name">{player.name}</span>
                            {rating != null ? (
                              <span className="subs-rating" style={{ color: ratingTone(rating) }}>
                                {rating}
                              </span>
                            ) : null}
                            <span className="subs-role">{player.role}</span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </section>

                <section>
                  <h3>Bench</h3>
                  <ul className="subs-list">
                    {bench.map((player) => {
                      const rating = overallOf(player.number);
                      return (
                        <li key={player.number}>
                          <button
                            type="button"
                            className={inNumber === player.number ? 'is-selected' : ''}
                            aria-pressed={inNumber === player.number}
                            onClick={() =>
                              setInNumber(inNumber === player.number ? null : player.number)
                            }
                          >
                            <PlayerPortrait
                              team={userTeam}
                              player={player}
                              size={28}
                              showNumber
                              expression="neutral"
                            />
                            <span className="subs-name">{player.name}</span>
                            {rating != null ? (
                              <span className="subs-rating" style={{ color: ratingTone(rating) }}>
                                {rating}
                              </span>
                            ) : null}
                            <span className="subs-role">{player.role}</span>
                          </button>
                        </li>
                      );
                    })}
                    {bench.length === 0 && (
                      <li className="subs-empty">No players left on the bench.</li>
                    )}
                  </ul>
                </section>
              </div>

              <p className={`subs-hint ${canSub ? 'is-ready' : ''}`}>{subsHint}</p>

              <div className="overlay-actions">
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={!canSub}
                  onClick={makeSub}
                >
                  Make substitution
                </button>
                <button type="button" className="btn btn-ghost" onClick={closeSubs}>
                  Back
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
            highlights={sim.highlights}
            onReplay={playHighlight}
            hidden={replayHighlight !== null}
            onContinue={() => onFinish(result)}
          />
        )}

        {replayHighlight && (
          <ReplayOverlay
            home={home}
            away={away}
            highlight={replayHighlight}
            progress={replayProgress}
            onClose={closeReplay}
          />
        )}

        {!result && !intro && !paused && <TouchControls sim={sim} />}
        {!result && !intro && !paused && <MiniMap sim={sim} />}
        {!result && !intro && !paused && <SwitchHintMarker />}
      </div>
    </div>
  );
}

function ReplayOverlay({
  home,
  away,
  highlight,
  progress,
  onClose
}: {
  home: Team;
  away: Team;
  highlight: MatchHighlight;
  progress: number;
  onClose: () => void;
}) {
  const tag =
    highlight.kind === 'goal' ? 'Goal' : highlight.kind === 'save' ? 'Save' : 'Woodwork';

  return (
    <div
      className="replay-overlay"
      role="dialog"
      aria-label={`Replay: ${highlight.title}`}
    >
      <div className="replay-live">
        <span className="replay-dot" aria-hidden="true" />
        <span>Replay</span>
        <span className="replay-clock">{highlight.minute}'</span>
      </div>

      <div className="replay-lower-third">
        <span className={`replay-tag is-${highlight.kind}`}>{tag}</span>
        <div className="replay-copy">
          <strong>{highlight.title}</strong>
          <span>{highlight.detail}</span>
        </div>
        <span className="replay-team">
          {highlight.side === 'home' ? home.code : away.code}
        </span>
        <button
          type="button"
          className="replay-close"
          aria-label="Close replay"
          onClick={onClose}
        >
          ✕
        </button>
        <div className="replay-progress" aria-hidden="true">
          <span style={{ width: `${Math.round(progress * 100)}%` }} />
        </div>
      </div>
    </div>
  );
}

function TouchControls({ sim }: { sim: MatchSimulation }) {
  const padRef = useRef<HTMLDivElement | null>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const active = useRef(false);
  const pointerId = useRef<number | null>(null);

  // Pausing or finishing the match removes the overlay; make sure the player
  // is not left running (or sprinting) by a finger that never sent pointerup.
  useEffect(() => () => sim.clearInput(), [sim]);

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

  const release = (event?: React.PointerEvent<HTMLDivElement>) => {
    if (event && pointerId.current !== null && event.pointerId !== pointerId.current) return;
    pointerId.current = null;
    active.current = false;
    setKnob({ x: 0, y: 0 });
    sim.input.right = 0;
    sim.input.forward = 0;
  };

  return (
    <div className="touch-controls" onContextMenu={(event) => event.preventDefault()}>
      <div
        className="stick"
        ref={padRef}
        onPointerDown={(event) => {
          if (pointerId.current !== null) return;
          pointerId.current = event.pointerId;
          active.current = true;
          event.currentTarget.setPointerCapture(event.pointerId);
          move(event.clientX, event.clientY);
        }}
        onPointerMove={(event) => {
          if (active.current && event.pointerId === pointerId.current) {
            move(event.clientX, event.clientY);
          }
        }}
        onPointerUp={release}
        onPointerCancel={release}
        onLostPointerCapture={release}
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
          onPointerDown={(event) => {
            event.currentTarget.setPointerCapture(event.pointerId);
            sim.input.sprint = true;
          }}
          onPointerUp={() => {
            sim.input.sprint = false;
          }}
          onPointerCancel={() => {
            sim.input.sprint = false;
          }}
          onLostPointerCapture={() => {
            sim.input.sprint = false;
          }}
        >
          <b>»</b>
          <span>Sprint</span>
        </button>
        <button
          type="button"
          className="match-action is-switch"
          aria-label="Switch player — take the teammate nearest the ball"
          title="Switch to the teammate nearest the ball"
          onPointerDown={() => sim.press('switch')}
        >
          <b>Q</b>
          <span>Change</span>
        </button>
        <button
          type="button"
          className="match-action is-tackle"
          aria-label="Defend — close down the ball carrier and tackle"
          title="Close down the ball carrier and tackle"
          onPointerDown={() => sim.press('tackle')}
        >
          <b>C</b>
          <span>Defend</span>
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
            const selected = player.id === sim.controlledId;
            return (
              <g key={player.id}>
                {selected && (
                  <circle
                    cx={point.cx}
                    cy={point.cy}
                    r="4.4"
                    className="mini-selected"
                  />
                )}
                <circle
                  cx={point.cx}
                  cy={point.cy}
                  r={selected ? 2.8 : player.isGK ? 2.6 : 2}
                  className={player.side === user ? 'mini-user' : 'mini-opp'}
                />
              </g>
            );
          })}
        <circle cx={ball.cx} cy={ball.cy} r="2.9" className="mini-ball" />
      </svg>
      <span className={`attack-tag ${attacking ? 'is-attacking' : 'is-defending'}`}>
        {attacking ? 'ATTACKING' : 'DEFENDING'}
      </span>
    </div>
  );
}

/**
 * The switch hint ring is drawn on the grass, but the HUD — stick, buttons,
 * radar, scorebar, banner — is DOM stacked over the canvas, so a teammate who
 * stands behind any of it loses his ring. This redraws that ring in the page
 * above them, at the same spot on screen, and only while one of them is in the
 * way.
 */
function SwitchHintMarker() {
  const marker = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let frame = 0;
    let boxes: { left: number; top: number; right: number; bottom: number }[] = [];
    let measuredAt = -Infinity;

    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      const node = marker.current;
      const wrap = node?.parentElement;
      if (!node || !wrap) return;
      // The controls only move on resize or rotation, so measure them rarely.
      if (now - measuredAt > 400) {
        measuredAt = now;
        boxes = Array.from(
          document.querySelectorAll(
            '.touch-controls .stick, .touch-controls .match-action, .mini-map, .match-scorebar, .match-pause, .match-banner'
          )
        )
          .map((element) => element.getBoundingClientRect())
          .filter((rect) => rect.width > 0 && rect.height > 0);
      }
      if (!switchHintScreen.visible) {
        node.style.opacity = '0';
        return;
      }
      const bounds = wrap.getBoundingClientRect();
      const x = bounds.left + switchHintScreen.x;
      const y = bounds.top + switchHintScreen.y;
      const covered = boxes.some(
        (rect) => x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom
      );
      node.style.opacity = covered ? '1' : '0';
      node.style.transform = `translate3d(${switchHintScreen.x}px, ${switchHintScreen.y}px, 0)`;
    };

    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, []);

  return <div className="match-switch-marker" ref={marker} aria-hidden="true" />;
}
