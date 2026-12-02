import { useEffect, useRef, useState } from 'react';
import { AudioManager } from '../audio/AudioManager';
import { PenaltyEngine, type PenaltySnapshot } from '../game/PenaltyEngine';
import type { MatchResult, Side, Team } from '../types';
import { Flag } from './Flag';

interface PenaltyScreenProps {
  home: Team;
  away: Team;
  userSide: Side;
  regulation?: MatchResult;
  onFinish: (pens: MatchResult) => void;
  onQuit: () => void;
}

type Kick = 'goal' | 'save' | 'miss';

function Pips({ kicks }: { kicks: Kick[] }) {
  return (
    <span className="pen-pips">
      {Array.from({ length: Math.max(5, kicks.length) }).map((_, index) => {
        const kick = kicks[index];
        return (
          <span
            key={index}
            className={`pen-pip ${kick === 'goal' ? 'is-goal' : kick ? 'is-miss' : ''}`}
          />
        );
      })}
    </span>
  );
}

export function PenaltyScreen({
  home,
  away,
  userSide,
  regulation,
  onFinish,
  onQuit
}: PenaltyScreenProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<PenaltyEngine | null>(null);
  const [snapshot, setSnapshot] = useState<PenaltySnapshot | null>(null);
  const [result, setResult] = useState<MatchResult | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const context = canvas.getContext('2d');
    if (!context) return;

    const engine = new PenaltyEngine({
      home,
      away,
      userSide,
      onFinish: (pens) => {
        setResult(pens);
        AudioManager.whistle();
      }
    });
    engineRef.current = engine;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      canvas.width = Math.max(1, Math.round(rect.width * dpr));
      canvas.height = Math.max(1, Math.round(rect.height * dpr));
      context.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);

    let raf = 0;
    let last = performance.now();
    let previousMessage = '';

    const frame = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      engine.update(dt);
      engine.render(context, canvas.clientWidth, canvas.clientHeight);

      const snap = engine.getSnapshot();
      setSnapshot((prev) =>
        prev &&
        prev.homeScore === snap.homeScore &&
        prev.awayScore === snap.awayScore &&
        prev.phase === snap.phase &&
        prev.homeKicks.length === snap.homeKicks.length &&
        prev.awayKicks.length === snap.awayKicks.length &&
        prev.message === snap.message
          ? prev
          : { ...snap }
      );

      if (snap.message !== previousMessage) {
        previousMessage = snap.message;
        if (snap.message === 'GOAL!') AudioManager.goal();
        else if (snap.message === 'SAVED!' || snap.message === 'GREAT SAVE!') AudioManager.save();
      }

      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [home.id, away.id, userSide]);

  const click = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    const engine = engineRef.current;
    if (!canvas || !engine || result) return;
    const rect = canvas.getBoundingClientRect();
    engine.pointerDown(event.clientX - rect.left, event.clientY - rect.top);
    AudioManager.kick();
  };

  const homeKicks = (snapshot?.homeKicks ?? []) as Kick[];
  const awayKicks = (snapshot?.awayKicks ?? []) as Kick[];
  const userIsHome = userSide === 'home';

  return (
    <div className="penalty-screen">
      <div className="pen-head">
        <div className="pen-team">
          <Flag team={home} size={30} />
          <span>
            <strong>{home.name}</strong>
            <small>{userIsHome ? 'You' : 'Opponent'}</small>
          </span>
          <Pips kicks={homeKicks} />
        </div>

        <div className="pen-score">
          <span>{snapshot?.homeScore ?? 0}</span>
          <i>–</i>
          <span>{snapshot?.awayScore ?? 0}</span>
          <small>{snapshot?.message ?? 'Pick your spot'}</small>
        </div>

        <div className="pen-team is-right">
          <Pips kicks={awayKicks} />
          <span>
            <strong>{away.name}</strong>
            <small>{userIsHome ? 'Opponent' : 'You'}</small>
          </span>
          <Flag team={away} size={30} />
        </div>
      </div>

      <div className="pen-stage">
        <canvas ref={canvasRef} className="pen-canvas" onPointerDown={click} />

        {regulation && (
          <div className="pen-regulation">
            Level at {regulation.homeGoals}–{regulation.awayGoals} after 90 minutes
          </div>
        )}

        {snapshot && snapshot.phase === 'save' && (
          <div className="pen-instruction">Click a corner of the goal to dive</div>
        )}
        {snapshot && snapshot.phase === 'aim' && (
          <div className="pen-instruction">Click where you want to put the ball</div>
        )}

        <div className="match-controls">
          <button type="button" className="ghost-btn" onClick={onQuit}>
            Quit
          </button>
        </div>

        {result && (
          <div className="overlay">
            <div className="overlay-card">
              <p className="kicker">Penalty shootout</p>
              <div className="result-score">
                <Flag team={home} size={34} />
                <span>
                  {result.homePens} – {result.awayPens}
                </span>
                <Flag team={away} size={34} />
              </div>
              <h2>
                {result.winner === 'home' ? home.name : away.name} win the shootout
              </h2>
              <div className="overlay-actions">
                <button type="button" className="btn btn-primary" onClick={() => onFinish(result)}>
                  Continue
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
