import { CareerManager, type CareerState } from '../career/CareerManager';
import { TournamentManager, type TournamentState } from '../tournament/TournamentManager';
import type { Quality } from '../three/MatchScene';

const TOURNAMENT_KEY = 'wc26.tournament.v1';
const SETTINGS_KEY = 'wc26.settings.v1';
const TEAMS_KEY = 'wc26.teams.v1';
const CAREER_KEY = 'wc26.career.v1';

export interface Settings {
  sound: boolean;
  halfSeconds: number;
  /** 0 = wide broadcast camera, 1 = tight. */
  cameraZoom: number;
  quality: Quality;
}

const DEFAULT_SETTINGS: Settings = {
  sound: true,
  halfSeconds: 120,
  cameraZoom: 0.55,
  quality: 'high'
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

  static clearAll(): void {
    this.clearTournament();
    this.clearCareer();
  }

  static getSettings(): Settings {
    return { ...DEFAULT_SETTINGS, ...(this.read<Partial<Settings>>(SETTINGS_KEY) ?? {}) };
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
