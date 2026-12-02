import { TEAMS, getTeam } from '../data/teams';
import { TournamentManager } from '../tournament/TournamentManager';
import type { MatchResult } from '../types';

/**
 * CareerManager — an eight-nation international league campaign.
 *
 * You pick a nation, play one fixture per round on the pitch, and every other
 * result is simulated from the team ratings with the same model the World Cup
 * uses. Standings, results and the season number persist in localStorage.
 */

export interface CareerFixture {
  id: string;
  round: number;
  homeId: string;
  awayId: string;
  played: boolean;
  homeGoals: number;
  awayGoals: number;
}

export interface CareerRow {
  teamId: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  gf: number;
  ga: number;
  gd: number;
  points: number;
}

export interface CareerDiscipline {
  /** Yellow cards carried towards the next ban. */
  yellows: number;
  /** Matches the nation must play a player short. */
  bans: number;
  /** Red cards shown this season. */
  reds: number;
}

/** The cards a nation picked up in one played match. */
export interface CareerCards {
  yellow: number;
  red: number;
}

/** A played match kept so its full-time report can be reopened. */
export interface CareerReport {
  fixtureId: string;
  season: number;
  round: number;
  homeId: string;
  awayId: string;
  result: MatchResult;
}

export interface CareerState {
  version: 1;
  teamId: string;
  season: number;
  round: number;
  fixtures: CareerFixture[];
  championId: string | null;
  createdAt: number;
  updatedAt: number;
  /** Cards and bans per nation; older saves may not have it yet. */
  discipline?: Record<string, CareerDiscipline>;
  /** The last few full-time reports, newest first; older saves may not have it. */
  history?: CareerReport[];
}

export const CAREER_SIZE = 8;
export const CAREER_ROUNDS = CAREER_SIZE - 1;
/** Recent reports kept per career, across seasons. */
export const CAREER_HISTORY_LIMIT = 6;

/** The player's nation plus seven spread-out opponents, strongest first. */
export function careerLeague(teamId: string): string[] {
  const rivals = TEAMS.filter((team) => team.id !== teamId)
    .sort((a, b) => b.overall - a.overall)
    .filter((_, index) => index % 6 === 0)
    .slice(0, CAREER_SIZE - 1)
    .map((team) => team.id);
  return [teamId, ...rivals];
}

function buildFixtures(league: string[]): CareerFixture[] {
  const list = [...league];
  const fixtures: CareerFixture[] = [];
  for (let round = 0; round < CAREER_ROUNDS; round += 1) {
    for (let index = 0; index < CAREER_SIZE / 2; index += 1) {
      const homeIndex = index;
      const awayIndex = CAREER_SIZE - 1 - index;
      const flip = round % 2 === 1;
      fixtures.push({
        id: `c${round}-${index}`,
        round: round + 1,
        homeId: flip ? list[awayIndex] : list[homeIndex],
        awayId: flip ? list[homeIndex] : list[awayIndex],
        played: false,
        homeGoals: 0,
        awayGoals: 0
      });
    }
    list.splice(1, 0, list.pop() as string);
  }
  return fixtures;
}

export class CareerManager {
  static create(teamId: string): CareerState {
    const state: CareerState = {
      version: 1,
      teamId,
      season: 1,
      round: 1,
      fixtures: buildFixtures(careerLeague(teamId)),
      championId: null,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      discipline: {}
    };
    this.ensureDiscipline(state);
    return state;
  }

  /** Fill in card records for saves created before discipline existed. */
  static ensureDiscipline(state: CareerState): void {
    if (!state.discipline) state.discipline = {};
    for (const teamId of this.league(state)) {
      if (!state.discipline[teamId]) {
        state.discipline[teamId] = { yellows: 0, bans: 0, reds: 0 };
      }
    }
  }

  static disciplineOf(state: CareerState, teamId: string): CareerDiscipline {
    return state.discipline?.[teamId] ?? { yellows: 0, bans: 0, reds: 0 };
  }

  static league(state: CareerState): string[] {
    const ids = new Set<string>([state.teamId]);
    for (const fixture of state.fixtures) {
      ids.add(fixture.homeId);
      ids.add(fixture.awayId);
    }
    return [...ids];
  }

  static table(state: CareerState): CareerRow[] {
    const rows = new Map<string, CareerRow>();
    for (const teamId of this.league(state)) {
      rows.set(teamId, {
        teamId,
        played: 0,
        won: 0,
        drawn: 0,
        lost: 0,
        gf: 0,
        ga: 0,
        gd: 0,
        points: 0
      });
    }

    for (const fixture of state.fixtures) {
      if (!fixture.played) continue;
      const home = rows.get(fixture.homeId);
      const away = rows.get(fixture.awayId);
      if (!home || !away) continue;

      home.played += 1;
      away.played += 1;
      home.gf += fixture.homeGoals;
      home.ga += fixture.awayGoals;
      away.gf += fixture.awayGoals;
      away.ga += fixture.homeGoals;

      if (fixture.homeGoals > fixture.awayGoals) {
        home.won += 1;
        home.points += 3;
        away.lost += 1;
      } else if (fixture.homeGoals < fixture.awayGoals) {
        away.won += 1;
        away.points += 3;
        home.lost += 1;
      } else {
        home.drawn += 1;
        away.drawn += 1;
        home.points += 1;
        away.points += 1;
      }
    }

    const table = [...rows.values()];
    for (const row of table) row.gd = row.gf - row.ga;
    return table.sort((a, b) => {
      if (b.points !== a.points) return b.points - a.points;
      if (b.gd !== a.gd) return b.gd - a.gd;
      if (b.gf !== a.gf) return b.gf - a.gf;
      return a.teamId.localeCompare(b.teamId);
    });
  }

  static roundFixtures(state: CareerState, round: number): CareerFixture[] {
    return state.fixtures.filter((fixture) => fixture.round === round);
  }

  static playerFixture(state: CareerState): CareerFixture | null {
    if (state.championId) return null;
    return (
      this.roundFixtures(state, state.round).find(
        (fixture) =>
          !fixture.played && (fixture.homeId === state.teamId || fixture.awayId === state.teamId)
      ) ?? null
    );
  }

  private static simulateRoundRest(state: CareerState, round: number): void {
    this.ensureDiscipline(state);
    for (const fixture of this.roundFixtures(state, round)) {
      if (fixture.played) continue;
      const { home, away } = TournamentManager.simulateScore(
        fixture.homeId,
        fixture.awayId,
        true
      );
      fixture.homeGoals = home;
      fixture.awayGoals = away;
      fixture.played = true;
      this.simulateCards(state, fixture.homeId, fixture.awayId);
      this.serveBans(state, fixture.homeId);
      this.serveBans(state, fixture.awayId);
    }
  }

  /**
   * Cards in a simulated fixture: roughly a booking every third match, with a
   * red card now and then, so the rest of the league picks up bans too.
   */
  private static simulateCards(state: CareerState, homeId: string, awayId: string): void {
    const roll = (): CareerCards => ({
      yellow: Math.random() < 0.34 ? (Math.random() < 0.22 ? 2 : 1) : 0,
      red: Math.random() < 0.035 ? 1 : 0
    });
    this.applyCards(state, homeId, roll());
    this.applyCards(state, awayId, roll());
  }

  private static applyCards(state: CareerState, teamId: string, cards?: CareerCards): void {
    this.ensureDiscipline(state);
    const row = state.discipline?.[teamId];
    if (!row || !cards) return;
    row.yellows += Math.max(0, cards.yellow);
    row.reds += Math.max(0, cards.red);
    // Two bookings in a season earn a one-match ban and reset the count.
    while (row.yellows >= 2) {
      row.yellows -= 2;
      row.bans += 1;
    }
    row.bans = Math.min(3, row.bans + Math.max(0, cards.red));
  }

  private static serveBans(state: CareerState, teamId: string): void {
    const row = state.discipline?.[teamId];
    if (row && row.bans > 0) row.bans -= 1;
  }

  static recordResult(
    state: CareerState,
    fixtureId: string,
    homeGoals: number,
    awayGoals: number,
    cards?: { home?: CareerCards; away?: CareerCards },
    report?: MatchResult
  ): void {
    const fixture = state.fixtures.find((item) => item.id === fixtureId);
    if (!fixture) return;
    this.ensureDiscipline(state);
    fixture.homeGoals = homeGoals;
    fixture.awayGoals = awayGoals;
    fixture.played = true;
    this.rememberResult(
      state,
      fixture,
      report ?? {
        homeGoals,
        awayGoals,
        winner: homeGoals > awayGoals ? 'home' : awayGoals > homeGoals ? 'away' : 'draw',
        homeYellows: cards?.home?.yellow ?? 0,
        awayYellows: cards?.away?.yellow ?? 0,
        homeReds: cards?.home?.red ?? 0,
        awayReds: cards?.away?.red ?? 0
      }
    );

    // A nation carrying a ban played this fixture a player short, so serve it
    // first; the cards from this match only take effect next time out.
    this.serveBans(state, fixture.homeId);
    this.serveBans(state, fixture.awayId);
    this.applyCards(state, fixture.homeId, cards?.home);
    this.applyCards(state, fixture.awayId, cards?.away);

    this.simulateRoundRest(state, fixture.round);
    state.round = Math.min(CAREER_ROUNDS + 1, fixture.round + 1);
    this.refreshChampion(state);
    state.updatedAt = Date.now();
  }

  /** Keep the newest full-time report, dropping the oldest beyond the limit. */
  private static rememberResult(
    state: CareerState,
    fixture: CareerFixture,
    result: MatchResult
  ): void {
    const entry: CareerReport = {
      fixtureId: fixture.id,
      season: state.season,
      round: fixture.round,
      homeId: fixture.homeId,
      awayId: fixture.awayId,
      result: {
        ...result,
        goals: result.goals?.map((goal) => ({ ...goal })),
        cards: result.cards?.map((card) => ({ ...card }))
      }
    };
    const history = state.history ? [...state.history] : [];
    history.unshift(entry);
    state.history = history.slice(0, CAREER_HISTORY_LIMIT);
  }

  /** Skip the round: the player's fixture is simulated too. */
  static simulateRound(state: CareerState): void {
    if (state.championId) return;
    this.simulateRoundRest(state, state.round);
    state.round = Math.min(CAREER_ROUNDS + 1, state.round + 1);
    this.refreshChampion(state);
    state.updatedAt = Date.now();
  }

  private static refreshChampion(state: CareerState): void {
    const complete = state.fixtures.every((fixture) => fixture.played);
    if (!complete) return;
    state.championId = this.table(state)[0]?.teamId ?? null;
    state.round = CAREER_ROUNDS + 1;
  }

  static nextSeason(state: CareerState): CareerState {
    const next: CareerState = {
      ...state,
      season: state.season + 1,
      round: 1,
      fixtures: buildFixtures(careerLeague(state.teamId)),
      championId: null,
      updatedAt: Date.now(),
      discipline: {}
    };
    this.ensureDiscipline(next);
    return next;
  }

  static playerRecord(state: CareerState): { won: number; drawn: number; lost: number } {
    const table = this.table(state);
    const row = table.find((item) => item.teamId === state.teamId);
    return { won: row?.won ?? 0, drawn: row?.drawn ?? 0, lost: row?.lost ?? 0 };
  }

  static isValid(value: unknown): value is CareerState {
    if (!value || typeof value !== 'object') return false;
    const candidate = value as CareerState;
    return (
      candidate.version === 1 &&
      typeof candidate.teamId === 'string' &&
      Boolean(getTeam(candidate.teamId)) &&
      Array.isArray(candidate.fixtures) &&
      typeof candidate.round === 'number'
    );
  }
}
