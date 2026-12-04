import { CareerManager, type CareerState } from '../career/CareerManager';
import { TournamentManager, type TournamentState } from '../tournament/TournamentManager';
import type { Quality } from '../three/MatchScene';

const TOURNAMENT_KEY = 'wc26.tournament.v1';
const SETTINGS_KEY = 'wc26.settings.v1';
const TEAMS_KEY = 'wc26.teams.v1';
const CAREER_KEY = 'wc26.career.v1';
const LINEUPS_KEY = 'wc26.lineups.v1';

export type CameraAngle = 'follow' | 'sideline' | 'close';

const CAMERA_ANGLES: CameraAngle[] = ['follow', 'sideline', 'close'];
const isCameraAngle = (value: unknown): value is CameraAngle =>
  CAMERA_ANGLES.includes(value as CameraAngle);

export interface Settings {
  sound: boolean;
  halfSeconds: number;
  /** 0 = wide broadcast camera, 1 = tight. */
  cameraZoom: number;
  /** True once the player moves the zoom slider, so a changed default still reaches them. */
  cameraZoomChosen: boolean;
  /** Broadcast camera the match opens with. */
  cameraAngle: CameraAngle;
  /** True once the player picks an angle, so a changed default still reaches them. */
  cameraAngleChosen: boolean;
  quality: Quality;
  /** Touch control scale: 0.85 compact, 1 standard, 1.25 large. */
  controlScale: number;
}

const DEFAULT_SETTINGS: Settings = {
  sound: true,
  halfSeconds: 120,
  cameraZoom: 0.75,
  cameraZoomChosen: false,
  cameraAngle: 'sideline',
  cameraAngleChosen: false,
  quality: 'high',
  controlScale: 1
};

const CONTROL_SCALE_MIN = 0.85;
const CONTROL_SCALE_MAX = 1.25;

export const clampControlScale = (value: unknown): number => {
  const scale = typeof value === 'number' && Number.isFinite(value) ? value : 1;
  return Math.min(CONTROL_SCALE_MAX, Math.max(CONTROL_SCALE_MIN, scale));
};

export class SaveManager {
  private static read<T>(key: string): T | null {
    try {
      const raw = window.localStorage.getItem(key);
      if (!raw) return null;
      return JSON.parse(raw) as T;
    } catch {
      return null;
    }
  }

  private static write(key: string, value: unknown): void {
    try {
      window.localStorage.setItem(key, JSON.stringify(value));
    } catch {
      /* storage may be full or blocked — the game still runs in memory */
    }
  }

  static getTournament(): TournamentState | null {
    const state = this.read<unknown>(TOURNAMENT_KEY);
    if (!state || !TournamentManager.isValid(state)) return null;
    return state;
  }

  static saveTournament(state: TournamentState): void {
    this.write(TOURNAMENT_KEY, state);
  }

  static clearTournament(): void {
    try {
      window.localStorage.removeItem(TOURNAMENT_KEY);
    } catch {
      /* ignore */
    }
  }

  static getCareer(): CareerState | null {
    const state = this.read<unknown>(CAREER_KEY);
    if (!state || !CareerManager.isValid(state)) return null;
    return state;
  }

  static saveCareer(state: CareerState): void {
    this.write(CAREER_KEY, state);
  }

  static clearCareer(): void {
    try {
      window.localStorage.removeItem(CAREER_KEY);
    } catch {
      /* ignore */
    }
  }

  /** Saved starting elevens, keyed by team code. */
  static getLineups(): Record<string, number[]> {
    const raw = this.read<Record<string, unknown>>(LINEUPS_KEY);
    if (!raw || typeof raw !== 'object') return {};
    const lineups: Record<string, number[]> = {};
    for (const [teamId, numbers] of Object.entries(raw)) {
      if (
        Array.isArray(numbers) &&
        numbers.length === 11 &&
        numbers.every((number) => typeof number === 'number')
      ) {
        lineups[teamId] = numbers.slice();
      }
    }
    return lineups;
  }

  /** Pass null to drop the custom XI and go back to the default selection. */
  static saveLineup(teamId: string, numbers: number[] | null): void {
    const lineups = this.getLineups();
    if (numbers) lineups[teamId] = numbers;
    else delete lineups[teamId];
    this.write(LINEUPS_KEY, lineups);
  }

  static clearLineups(): void {
    try {
      window.localStorage.removeItem(LINEUPS_KEY);
    } catch {
      /* ignore */
    }
  }

  static clearAll(): void {
    this.clearTournament();
    this.clearCareer();
    this.clearLineups();
  }

  static getSettings(): Settings {
    const stored = this.read<Partial<Settings>>(SETTINGS_KEY) ?? {};
    return {
      ...DEFAULT_SETTINGS,
      ...stored,
      // Until the player picks a zoom or an angle, follow the current default
      // instead of the value an older build auto-saved on load.
      cameraZoom: stored.cameraZoomChosen
        ? stored.cameraZoom ?? DEFAULT_SETTINGS.cameraZoom
        : DEFAULT_SETTINGS.cameraZoom,
      cameraAngle:
        stored.cameraAngleChosen && isCameraAngle(stored.cameraAngle)
          ? stored.cameraAngle
          : DEFAULT_SETTINGS.cameraAngle,
      // An old save may predate the control-size setting, or hold junk.
      controlScale: clampControlScale(stored.controlScale)
    };
  }

  static saveSettings(settings: Settings): void {
    this.write(SETTINGS_KEY, settings);
  }

  static getLastTeams(): string[] | null {
    const ids = this.read<string[]>(TEAMS_KEY);
    return Array.isArray(ids) && ids.length > 0 ? ids : null;
  }

  static saveLastTeams(ids: string[]): void {
    this.write(TEAMS_KEY, ids);
  }
}
