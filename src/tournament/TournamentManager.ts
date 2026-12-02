import { GROUPS, TEAMS, TEAMS_BY_GROUP, getTeam } from '../data/teams';
import { clamp } from '../game/constants';

export type Stage = 'group' | 'r32' | 'r16' | 'qf' | 'sf' | 'third' | 'final' | 'done';

export interface Fixture {
  id: string;
  group: string;
  matchday: number;
  homeId: string;
  awayId: string;
  played: boolean;
  homeGoals: number;
  awayGoals: number;
}

export interface TableRow {
  teamId: string;
  group: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  gf: number;
  ga: number;
  gd: number;
  points: number;
}

export interface BracketMatch {
  id: string;
  stage: Stage;
  slot: number;
  homeId: string | null;
  awayId: string | null;
  homeGoals: number | null;
  awayGoals: number | null;
  homePens: number | null;
  awayPens: number | null;
  played: boolean;
  winnerId: string | null;
}

export interface TournamentState {
  version: 1;
  playerTeamId: string;
  stage: Stage;
  matchday: number;
  fixtures: Fixture[];
  bracket: BracketMatch[];
  championId: string | null;
  playerEliminated: boolean;
  createdAt: number;
  updatedAt: number;
}

export const GROUP_MATCHDAYS = 3;

export const STAGE_LABELS: Record<Stage, string> = {
  group: 'Group stage',
  r32: 'Round of 32',
  r16: 'Round of 16',
  qf: 'Quarter-final',
  sf: 'Semi-final',
  third: 'Third-place match',
  final: 'Final',
  done: 'Tournament complete'
};

export const KNOCKOUT_ORDER: Stage[] = ['r32', 'r16', 'qf', 'sf', 'third', 'final'];

function poisson(lambda: number): number {
  const limit = Math.exp(-lambda);
  let k = 0;
  let product = 1;
  do {
    k += 1;
    product *= Math.random();
  } while (product > limit);
  return k - 1;
}

function penaltyShootout(homeId: string, awayId: string): { home: number; away: number } {
  const home = getTeam(homeId);
  const away = getTeam(awayId);
  const homeEdge = (home.ratings.attack - away.ratings.goalkeeper) / 100;
  const awayEdge = (away.ratings.attack - home.ratings.goalkeeper) / 100;
  let h = 0;
  let a = 0;

  for (let i = 0; i < 5; i++) {
    if (Math.random() < clamp(0.74 + homeEdge * 0.6, 0.45, 0.92)) h += 1;
    if (Math.random() < clamp(0.74 + awayEdge * 0.6, 0.45, 0.92)) a += 1;
  }
  let guard = 0;
  while (h === a && guard < 20) {
    if (Math.random() < 0.72) h += 1;
    if (Math.random() < 0.72) a += 1;
    guard += 1;
  }
  if (h === a) h += 1;
  return { home: h, away: a };
}

/**
 * TournamentManager — owns the tournament state machine and the simulation of
 * every match the user does not play.
 */
export class TournamentManager {
  static create(playerTeamId: string): TournamentState {
    const fixtures: Fixture[] = [];
    let counter = 0;

    for (const group of GROUPS) {
      const [t0, t1, t2, t3] = TEAMS_BY_GROUP[group].map((t) => t.id);
      const pairings: [string, string, number][] = [
        [t0, t1, 1],
        [t2, t3, 1],
        [t0, t2, 2],
        [t3, t1, 2],
        [t0, t3, 3],
        [t1, t2, 3]
      ];
      for (const [homeId, awayId, matchday] of pairings) {
        fixtures.push({
          id: `g${group}-${counter++}`,
          group,
          matchday,
          homeId,
          awayId,
          played: false,
          homeGoals: 0,
          awayGoals: 0
        });
      }
    }

    return {
      version: 1,
      playerTeamId,
      stage: 'group',
      matchday: 1,
      fixtures,
      bracket: [],
      championId: null,
      playerEliminated: false,
      createdAt: Date.now(),
      updatedAt: Date.now()
    };
  }

  /* ───────────── standings ───────────── */

  static table(state: TournamentState, group: string): TableRow[] {
    const rows = new Map<string, TableRow>();
    for (const team of TEAMS_BY_GROUP[group]) {
      rows.set(team.id, {
        teamId: team.id,
        group,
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
      if (fixture.group !== group || !fixture.played) continue;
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

    const list = [...rows.values()];
    for (const row of list) row.gd = row.gf - row.ga;
    return list.sort(compareRows);
  }

  static thirdPlaceTable(state: TournamentState): TableRow[] {
    const rows = GROUPS.map((group) => this.table(state, group)[2]);
    return rows.sort(compareRows);
  }

  static groupComplete(state: TournamentState, group: string): boolean {
    return state.fixtures.filter((f) => f.group === group).every((f) => f.played);
  }

  /* ───────────── group stage ───────────── */

  static playerFixture(state: TournamentState): Fixture | null {
    return (
      state.fixtures.find(
        (f) =>
          !f.played &&
          f.matchday === state.matchday &&
          (f.homeId === state.playerTeamId || f.awayId === state.playerTeamId)
      ) ?? null
    );
  }

  static simulateMatchday(state: TournamentState, matchday: number): void {
    for (const fixture of state.fixtures) {
      if (fixture.played || fixture.matchday !== matchday) continue;
      const { home, away } = this.simulateScore(fixture.homeId, fixture.awayId, true);
      fixture.homeGoals = home;
      fixture.awayGoals = away;
      fixture.played = true;
    }
  }

  static recordGroupResult(
    state: TournamentState,
    fixtureId: string,
    homeGoals: number,
    awayGoals: number
  ): void {
    const fixture = state.fixtures.find((f) => f.id === fixtureId);
    if (!fixture) return;
    fixture.homeGoals = homeGoals;
    fixture.awayGoals = awayGoals;
    fixture.played = true;

    this.simulateMatchday(state, state.matchday);
    state.matchday += 1;
    state.updatedAt = Date.now();

    if (state.matchday > GROUP_MATCHDAYS) {
      this.simulateMatchday(state, GROUP_MATCHDAYS);
      this.buildKnockout(state);
    }
  }

  /* ───────────── knockout ───────────── */

  private static buildKnockout(state: TournamentState): void {
    const winners: Record<string, string> = {};
    const runners: Record<string, string> = {};
    for (const group of GROUPS) {
      const table = this.table(state, group);
      winners[group] = table[0].teamId;
      runners[group] = table[1].teamId;
    }

    const bestThirds = this.thirdPlaceTable(state).slice(0, 8).map((r) => r.teamId);
    const matches: BracketMatch[] = [];
    let slot = 0;

    const add = (homeId: string, awayId: string) => {
      matches.push({
        id: `k${slot}`,
        stage: 'r32',
        slot: slot++,
        homeId,
        awayId,
        homeGoals: null,
        awayGoals: null,
        homePens: null,
        awayPens: null,
        played: false,
        winnerId: null
      });
    };

    // Group winners A–H face the eight best third-placed teams
    for (let i = 0; i < 8; i++) add(winners[GROUPS[i]], bestThirds[i]);
    // Remaining winners meet the runners-up of the opposite group
    add(winners.I, runners.J);
    add(winners.J, runners.I);
    add(winners.K, runners.L);
    add(winners.L, runners.K);
    // The remaining runners-up pair off
    add(runners.A, runners.B);
    add(runners.C, runners.D);
    add(runners.E, runners.F);
    add(runners.G, runners.H);

    state.bracket = matches;
    state.stage = 'r32';
    state.updatedAt = Date.now();
  }

  static stageMatches(state: TournamentState, stage: Stage): BracketMatch[] {
    return state.bracket.filter((m) => m.stage === stage);
  }

  static playerMatch(state: TournamentState): BracketMatch | null {
    if (state.stage === 'group' || state.stage === 'done') return null;
    return (
      this.stageMatches(state, state.stage).find(
        (m) =>
          !m.played &&
          (m.homeId === state.playerTeamId || m.awayId === state.playerTeamId)
      ) ?? null
    );
  }

  static recordKnockoutResult(
    state: TournamentState,
    matchId: string,
    homeGoals: number,
    awayGoals: number,
    pens?: { home: number; away: number }
  ): void {
    const match = state.bracket.find((m) => m.id === matchId);
    if (!match || !match.homeId || !match.awayId) return;

    match.homeGoals = homeGoals;
    match.awayGoals = awayGoals;
    if (pens) {
      match.homePens = pens.home;
      match.awayPens = pens.away;
    }
    match.played = true;
    match.winnerId =
      homeGoals === awayGoals && pens
        ? pens.home > pens.away
          ? match.homeId
          : match.awayId
        : homeGoals > awayGoals
          ? match.homeId
          : match.awayId;

    if (match.winnerId !== state.playerTeamId) state.playerEliminated = true;
    state.updatedAt = Date.now();
    this.advance(state);
  }

  /** Simulate every non-player match and roll the bracket forward. */
  static advance(state: TournamentState): void {
    let guard = 0;
    while (guard++ < 12) {
      if (state.stage === 'group') {
        if (this.playerFixture(state)) return;
        this.simulateMatchday(state, state.matchday);
        state.matchday += 1;
        if (state.matchday > GROUP_MATCHDAYS) this.buildKnockout(state);
        continue;
      }

      if (state.stage === 'done') return;

      const current = this.stageMatches(state, state.stage);
      if (current.length === 0) {
        state.stage = 'done';
        return;
      }

      const pendingForPlayer = current.find(
        (m) =>
          !m.played &&
          (m.homeId === state.playerTeamId || m.awayId === state.playerTeamId)
      );
      if (pendingForPlayer) return;

      for (const match of current) {
        if (match.played) continue;
        if (!match.homeId || !match.awayId) continue;
        const { home, away } = this.simulateScore(match.homeId, match.awayId, false);
        const pens =
          home === away ? penaltyShootout(match.homeId, match.awayId) : undefined;
        match.homeGoals = home;
        match.awayGoals = away;
        match.homePens = pens ? pens.home : null;
        match.awayPens = pens ? pens.away : null;
        match.played = true;
        match.winnerId =
          pens !== undefined
            ? pens.home > pens.away
              ? match.homeId
              : match.awayId
            : home > away
              ? match.homeId
              : match.awayId;
      }

      this.rollForward(state);
    }
  }

  private static rollForward(state: TournamentState): void {
    const stage = state.stage;
    const current = this.stageMatches(state, stage);
    const winners = current.map((m) => m.winnerId).filter((id): id is string => Boolean(id));

    if (stage === 'r32' || stage === 'r16' || stage === 'qf') {
      const nextStage: Stage = stage === 'r32' ? 'r16' : stage === 'r16' ? 'qf' : 'sf';
      const matches: BracketMatch[] = [];
      for (let i = 0; i < winners.length; i += 2) {
        matches.push(this.emptyMatch(state, nextStage, matches.length, winners[i], winners[i + 1]));
      }
      state.bracket.push(...matches);
      state.stage = nextStage;
    } else if (stage === 'sf') {
      const losers = current
        .map((m) => (m.winnerId === m.homeId ? m.awayId : m.homeId))
        .filter((id): id is string => Boolean(id));

      state.bracket.push(this.emptyMatch(state, 'third', 0, losers[0], losers[1]));
      state.bracket.push(this.emptyMatch(state, 'final', 0, winners[0], winners[1]));
      state.stage = 'third';
    } else if (stage === 'third') {
      state.stage = 'final';
    } else if (stage === 'final') {
      const final = this.stageMatches(state, 'final')[0];
      state.championId = final?.winnerId ?? null;
      state.stage = 'done';
    }
  }

  private static emptyMatch(
    state: TournamentState,
    stage: Stage,
    slot: number,
    homeId: string | null,
    awayId: string | null
  ): BracketMatch {
    return {
      id: `${stage}-${state.bracket.filter((m) => m.stage === stage).length}-${slot}`,
      stage,
      slot,
      homeId: homeId ?? null,
      awayId: awayId ?? null,
      homeGoals: null,
      awayGoals: null,
      homePens: null,
      awayPens: null,
      played: false,
      winnerId: null
    };
  }

  static nextPlayerMatch(
    state: TournamentState
  ): { kind: 'group'; fixture: Fixture } | { kind: 'knockout'; match: BracketMatch } | null {
    if (state.stage === 'done') return null;
    if (state.stage === 'group') {
      const fixture = this.playerFixture(state);
      return fixture ? { kind: 'group', fixture } : null;
    }
    const match = this.playerMatch(state);
    return match ? { kind: 'knockout', match } : null;
  }

  static simulateScore(
    homeId: string,
    awayId: string,
    allowDraw: boolean
  ): { home: number; away: number } {
    const home = getTeam(homeId);
    const away = getTeam(awayId);

    const homeLambda =
      clamp(1.32 * Math.pow(home.ratings.attack / away.ratings.defence, 3), 0.2, 4.2) * 1.07;
    const awayLambda = clamp(
      1.18 * Math.pow(away.ratings.attack / home.ratings.defence, 3),
      0.15,
      3.8
    );

    let homeGoals = poisson(homeLambda);
    let awayGoals = poisson(awayLambda);

    if (!allowDraw && homeGoals === awayGoals) {
      const pens = penaltyShootout(homeId, awayId);
      if (pens.home > pens.away) homeGoals += 1;
      else awayGoals += 1;
    }

    return { home: homeGoals, away: awayGoals };
  }

  static champion(state: TournamentState): string | null {
    return state.championId;
  }

  static isValid(value: unknown): value is TournamentState {
    if (!value || typeof value !== 'object') return false;
    const candidate = value as TournamentState;
    return (
      candidate.version === 1 &&
      typeof candidate.playerTeamId === 'string' &&
      Array.isArray(candidate.fixtures) &&
      Array.isArray(candidate.bracket) &&
      TEAMS.some((t) => t.id === candidate.playerTeamId)
    );
  }
}

function compareRows(a: TableRow, b: TableRow): number {
  if (b.points !== a.points) return b.points - a.points;
  if (b.gd !== a.gd) return b.gd - a.gd;
  if (b.gf !== a.gf) return b.gf - a.gf;
  return a.teamId.localeCompare(b.teamId);
}
