import type { CareerState } from '../career/CareerManager';
import { getTeam } from '../data/teams';
import type { Settings } from '../save/SaveManager';
import { STAGE_LABELS, type TournamentState } from '../tournament/TournamentManager';
import { Flag } from './Flag';

export type GameModeId =
  | 'quick'
  | 'tournament'
  | 'penalty'
  | 'practice'
  | 'career'
  | 'teams'
  | 'squad';

interface MenuProps {
  tournament: TournamentState | null;
  career: CareerState | null;
  settings: Settings;
  onMode: (mode: GameModeId) => void;
  onCareer: () => void;
  onResume: () => void;
  onTeams: () => void;
  onSettings: () => void;
  onToggleSound: () => void;
}

const MODES: { id: GameModeId; title: string; blurb: string; glyph: string; tone: string }[] = [
  {
    id: 'tournament',
    title: 'World Cup',
    blurb: '48 nations. 12 groups. One trophy.',
    glyph: '🏆',
    tone: 'gold'
  },
  {
    id: 'quick',
    title: 'Quick match',
    blurb: 'Any two nations under the lights.',
    glyph: '⚡',
    tone: 'green'
  },
  {
    id: 'squad',
    title: 'Squad',
    blurb: 'Pick your XI and manage the bench.',
    glyph: '🧩',
    tone: 'silver'
  },
  {
    id: 'penalty',
    title: 'Shootout',
    blurb: 'Five kicks each. Nerves of steel.',
    glyph: '🎯',
    tone: 'blue'
  },
  {
    id: 'practice',
    title: 'Training',
    blurb: 'Free pitch, no clock. Find your range.',
    glyph: '🧤',
    tone: 'violet'
  }
];

export function Menu({
  tournament,
  career,
  settings,
  onMode,
  onCareer,
  onResume,
  onTeams,
  onSettings,
  onToggleSound
}: MenuProps) {
  const saveTeam = tournament ? getTeam(tournament.playerTeamId) : null;
  const careerTeam = career ? getTeam(career.teamId) : null;

  return (
    <div className="menu">
      <div className="hero-glow" aria-hidden="true" />

      <section className="hero">
        <div className="hero-art" aria-hidden="true" />
        <div className="hero-copy">
          <p className="kicker">Three.js match engine · 48 nations</p>
          <h1>
            World Cup
            <span className="hero-year">26</span>
          </h1>
          <p className="hero-sub">3D Football Career</p>
          <p className="lede">
            A full stadium, eleven-a-side football and a season to win. Take your nation through
            a career campaign or the whole 2026 tournament — every match played in 3D.
          </p>
        </div>
      </section>

      <button type="button" className="career-cta" onClick={onCareer}>
        <span className="career-cta-badge">
          {careerTeam ? <Flag team={careerTeam} size={30} /> : '★'}
        </span>
        <span className="career-cta-text">
          <strong>{career ? 'Continue career' : 'Start career mode'}</strong>
          <small>
            {career && careerTeam
              ? `${careerTeam.name} · season ${career.season} · round ${Math.min(career.round, 7)}`
              : 'Pick a nation and play a seven-round international league'}
          </small>
        </span>
        <span className="career-cta-arrow">→</span>
      </button>

      {tournament && saveTeam && (
        <button type="button" className="resume-card" onClick={onResume}>
          <Flag team={saveTeam} size={34} />
          <span className="resume-meta">
            <strong>Resume tournament</strong>
            <small>
              {saveTeam.name} · {STAGE_LABELS[tournament.stage]}
              {tournament.stage === 'group' ? ` · matchday ${Math.min(tournament.matchday, 3)}` : ''}
            </small>
          </span>
          <span className="resume-arrow">→</span>
        </button>
      )}

      <div className="mode-grid">
        {MODES.map((mode) => (
          <button
            key={mode.id}
            type="button"
            className={`mode-card tone-${mode.tone}`}
            onClick={() => onMode(mode.id)}
          >
            <span className="mode-glyph" aria-hidden="true">
              {mode.glyph}
            </span>
            <span className="mode-text">
              <strong>{mode.title}</strong>
              <small>{mode.blurb}</small>
            </span>
            <span className="mode-arrow" aria-hidden="true">
              →
            </span>
          </button>
        ))}
      </div>

      <div className="menu-foot">
        <span className="pill">48 qualified nations</span>
        <span className="pill">Real 2026 group draw</span>
        <span className="pill">Plays offline</span>
      </div>

      <div className="settings-row">
        <button type="button" className="ghost-btn" onClick={onTeams}>
          🌍 Team selection
        </button>
        <button type="button" className="ghost-btn" onClick={onSettings}>
          ⚙ Settings
        </button>
        <button type="button" className="ghost-btn" onClick={onToggleSound}>
          Sound: <strong>{settings.sound ? 'On' : 'Off'}</strong>
        </button>
        <span className="engine-badge">Three.js · WebGL · 60 fps</span>
      </div>

      <p className="menu-note">
        Independent fan-made game. Not affiliated with FIFA. Ratings are editorial, not official.
      </p>
    </div>
  );
}
