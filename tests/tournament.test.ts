/**
 * Headless checks for the tournament engine and save layer.
 * Run with: npm test
 */
import {
  CAREER_HISTORY_LIMIT,
  CAREER_ROUNDS,
  CareerManager
} from '../src/career/CareerManager';
import { SQUADS, squadFor, startingEleven } from '../src/data/squads';
import { TEAMS, TEAMS_BY_GROUP, getTeam } from '../src/data/teams';
import { lookFor } from '../src/data/playerLook';
import { ratingsFor } from '../src/data/playerRatings';
import { expressionFor, type ExpressionContext } from '../src/three/playerExpression';
import { shouldJump } from '../src/three/aerial';
import { NET_RIPPLE_DURATION, netRippleOffset } from '../src/three/netRipple';
import { crowdMotion, flagWave } from '../src/three/crowd';
import { SaveManager } from '../src/save/SaveManager';
import {
  FIELD,
  MatchSimulation,
  isOffsidePosition,
  penaltySpotFor,
  secondLastDefenderProgress
} from '../src/three/sim/MatchSimulation';
import { TournamentManager, type Stage } from '../src/tournament/TournamentManager';
import type { MatchResult } from '../src/types';

class MemoryStorage {
  private map = new Map<string, string>();
  getItem(key: string): string | null {
    return this.map.has(key) ? (this.map.get(key) as string) : null;
  }
  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
  clear(): void {
    this.map.clear();
  }
  key(index: number): string | null {
    return [...this.map.keys()][index] ?? null;
  }
  get length(): number {
    return this.map.size;
  }
}

const localWindow = { localStorage: new MemoryStorage() };
(globalThis as unknown as { window: unknown }).window = localWindow;

let failures = 0;
let passes = 0;

function check(condition: boolean, label: string): void {
  if (condition) {
    passes += 1;
    console.log(`  ok  ${label}`);
  } else {
    failures += 1;
    console.error(`  FAIL  ${label}`);
  }
}

console.log('\nRoster');
check(TEAMS.length === 48, 'exactly 48 nations');
check(
  TEAMS_BY_GROUP.A.length === 4 && Object.values(TEAMS_BY_GROUP).every((g) => g.length === 4),
  '12 groups of four'
);
check(new Set(TEAMS.map((t) => t.id)).size === 48, 'no duplicate nations');
check(
  TEAMS.every((t) => ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L'].includes(t.group)),
  'every team has a valid group letter'
);

console.log('\nReal squads');
check(
  TEAMS.every((team) => squadFor(team.id).length === 26),
  'every nation has its 26-man World Cup squad'
);
check(
  TEAMS.every((team) => {
    const squad = squadFor(team.id);
    return (
      squad.filter((player) => player.role === 'GK').length >= 3 &&
      new Set(squad.map((player) => player.number)).size === squad.length &&
      squad.every((player) => player.name.trim().length > 1)
    );
  }),
  'squads have real names, three keepers and unique shirt numbers'
);
check(
  SQUADS.ARG?.some((player) => player.name === 'Lionel Messi' && player.number === 10) &&
    SQUADS.ARG.some((player) => player.name === 'Emiliano Martínez'),
  'the Argentina squad names Messi and Martínez'
);
const argXI = startingEleven('ARG');
check(
  argXI.length === 11 &&
    argXI.filter((player) => player.role === 'GK').length === 1 &&
    argXI.filter((player) => player.role === 'DEF').length === 4 &&
    argXI.filter((player) => player.role === 'MID').length === 3 &&
    argXI.filter((player) => player.role === 'FWD').length === 3 &&
    new Set(argXI.map((player) => player.number)).size === 11,
  'a 4-3-3 XI is picked from the real squad'
);
check(
  TEAMS.every((team) => {
    const xi = startingEleven(team.id);
    const squad = squadFor(team.id);
    return xi.length === 11 && xi.every((player) => squad.includes(player));
  }),
  'every nation fields eleven players from its squad'
);

console.log('\nGroup stage structure');
const base = TournamentManager.create('BRA');
check(base.fixtures.length === 72, '72 group fixtures (12 groups x 6)');
check(
  TEAMS.every(
    (team) =>
      base.fixtures.filter((f) => f.homeId === team.id || f.awayId === team.id).length === 3
  ),
  'every nation plays exactly three group matches'
);
check(
  base.fixtures.filter((f) => f.matchday === 1).length === 24,
  'each matchday has 24 fixtures'
);

console.log('\nStandings integrity');
for (const fixture of base.fixtures.slice(0, 6)) {
  TournamentManager.recordGroupResult(base, fixture.id, 2, 1);
}
for (const group of ['A', 'B', 'C']) {
  const rows = TournamentManager.table(base, group);
  const played = rows.reduce((sum, row) => sum + row.played, 0);
  const matches = base.fixtures.filter((f) => f.group === group && f.played).length;
  check(played === matches * 2, `group ${group}: appearances match fixtures played`);
  check(
    rows.every((row) => row.points === row.won * 3 + row.drawn),
    `group ${group}: points = 3 x wins + draws`
  );
  check(rows.every((row) => row.gd === row.gf - row.ga), `group ${group}: goal difference correct`);
}
check(TournamentManager.thirdPlaceTable(base).length === 12, '12 third-placed teams ranked');

console.log('\nFull tournament for every nation');
const expected: Record<Exclude<Stage, 'group' | 'done'>, number> = {
  r32: 16,
  r16: 8,
  qf: 4,
  sf: 2,
  third: 1,
  final: 1
};

let completed = 0;
for (const team of TEAMS) {
  const state = TournamentManager.create(team.id);
  let guard = 0;

  while (state.stage !== 'done' && guard < 500) {
    guard += 1;
    const next = TournamentManager.nextPlayerMatch(state);

    if (!next) {
      TournamentManager.advance(state);
      continue;
    }

    if (next.kind === 'group') {
      const { home, away } = TournamentManager.simulateScore(
        next.fixture.homeId,
        next.fixture.awayId,
        true
      );
      TournamentManager.recordGroupResult(state, next.fixture.id, home, away);
    } else {
      if (!next.match.homeId || !next.match.awayId) {
        TournamentManager.advance(state);
        continue;
      }
      const { home, away } = TournamentManager.simulateScore(
        next.match.homeId,
        next.match.awayId,
        false
      );
      TournamentManager.recordKnockoutResult(state, next.match.id, home, away);
    }
  }

  const ok =
    state.stage === 'done' &&
    Boolean(state.championId) &&
    TEAMS.some((t) => t.id === state.championId) &&
    (Object.keys(expected) as (keyof typeof expected)[]).every(
      (stage) => state.bracket.filter((m) => m.stage === stage).length === expected[stage]
    );

  const r32Teams = new Set(
    state.bracket.filter((m) => m.stage === 'r32').flatMap((m) => [m.homeId, m.awayId])
  );

  if (ok && r32Teams.size === 32) {
    completed += 1;
  } else {
    console.error(`  FAIL  ${team.code} did not complete a valid tournament`);
    failures += 1;
  }
}
check(completed === 48, 'all 48 full tournament runs reach a valid champion');

console.log('\nKnockout details');
const ko = TournamentManager.create('FRA');
let guard = 0;
while (ko.stage === 'group' && guard++ < 20) {
  const next = TournamentManager.nextPlayerMatch(ko);
  if (!next || next.kind !== 'group') break;
  // Win these outright rather than rolling a scoreline: a side that finishes
  // third and misses the eight best thirds gets no round-of-32 tie at all, so
  // a random group stage occasionally leaves this test with nothing to check.
  const playerAtHome = next.fixture.homeId === ko.playerTeamId;
  TournamentManager.recordGroupResult(ko, next.fixture.id, playerAtHome ? 3 : 0, playerAtHome ? 0 : 3);
}
check(ko.stage === 'r32', 'group stage rolls into the round of 32');

const firstKnockout = TournamentManager.nextPlayerMatch(ko);
check(firstKnockout?.kind === 'knockout', 'player has a round-of-32 tie');

if (firstKnockout && firstKnockout.kind === 'knockout') {
  TournamentManager.recordKnockoutResult(ko, firstKnockout.match.id, 1, 1, { home: 4, away: 3 });
  const decided = ko.bracket.find((m) => m.id === firstKnockout.match.id);
  check(decided?.played === true, 'drawn knockout tie is decided on penalties');
  check(
    decided?.winnerId === decided?.homeId,
    'penalty winner advances as the match winner'
  );
}

console.log('\n3D match simulation');
const finished = { called: false, result: null as null | { homeGoals: number; awayGoals: number } };
const match = new MatchSimulation({
  home: getTeam('BRA'),
  away: getTeam('MAR'),
  userSide: 'home',
  halfSeconds: 8,
  onFinish: (result) => {
    finished.called = true;
    finished.result = { homeGoals: result.homeGoals, awayGoals: result.awayGoals };
  }
});

check(match.players.length === 22, '22 players take the pitch');
check(match.players.filter((player) => player.isGK).length === 2, 'each side fields a goalkeeper');
check(
  match.players.filter((player) => player.side === 'home').length === 11,
  'eleven players per team'
);
const brazilXI = startingEleven('BRA');
check(
  match.players
    .filter((player) => player.side === 'home')
    .every((player, index) => player.name === brazilXI[index]?.name),
  'the engine fields the real Brazil XI'
);
check(
  match.snapshot().controlledName === match.players[match.controlledId].name,
  'the HUD names the controlled player'
);

// The half-time card spends a few seconds of the match budget, so the loop
// runs longer than two halves plus restarts.
for (let frame = 0; frame < 4800; frame += 1) {
  match.input.forward = 1;
  match.input.right = frame % 200 < 100 ? 1 : 0;
  if (frame % 25 === 0) match.press('shoot');
  if (frame % 60 === 0) match.press('pass');
  if (frame % 90 === 0) match.press('tackle');
  match.update(1 / 60);
}

check(finished.called, 'a played 3D match reaches full time');
check(match.phase === 'fulltime', 'the engine ends in the full-time phase');
check(
  match.players.every((p) => Number.isFinite(p.pos.x) && Number.isFinite(p.pos.z)),
  'no player position becomes NaN'
);
check(
  match.players.every(
    (p) => Math.abs(p.pos.x) <= FIELD.halfLength + 2 && Math.abs(p.pos.z) <= FIELD.halfWidth + 0.01
  ),
  'all 22 players stay inside the pitch'
);
check(
  Number.isFinite(match.ball.pos.x) && Number.isFinite(match.ball.pos.y) && Number.isFinite(match.ball.pos.z),
  'ball position stays finite'
);

console.log('\nControls and ball physics');
const dribble = new MatchSimulation({
  home: getTeam('ESP'),
  away: getTeam('GER'),
  userSide: 'home',
  halfSeconds: 600
});
for (let frame = 0; frame < 100; frame += 1) dribble.update(1 / 60);
const runner = dribble.players[dribble.controlledId];
const startX = runner.pos.x;
dribble.input.forward = 1;
for (let frame = 0; frame < 40; frame += 1) dribble.update(1 / 60);
check(runner.pos.x > startX + 1, 'forward input drives the controlled player at goal');
dribble.input.forward = 0;

const keeper = dribble.players.find((player) => player.isGK && player.side === 'away');
check(Boolean(keeper), 'the opponent goalkeeper is on the pitch');
check(
  keeper ? Math.abs(keeper.pos.x - FIELD.halfLength) < 8 : false,
  'the goalkeeper holds a position near its own goal line'
);

const practiceDrive = new MatchSimulation({
  home: getTeam('ESP'),
  away: getTeam('GER'),
  userSide: 'home',
  halfSeconds: 600,
  practice: true
});
practiceDrive.input.forward = 1;
for (let frame = 0; frame < 100; frame += 1) practiceDrive.update(1 / 60);
const practiceRunner = practiceDrive.players[practiceDrive.controlledId];
const practiceStart = practiceRunner.pos.x;
for (let frame = 0; frame < 40; frame += 1) practiceDrive.update(1 / 60);
check(
  practiceRunner.pos.x > practiceStart + 1,
  'training mode lets you drive the man you control'
);

const locomotion = new MatchSimulation({
  home: getTeam('ESP'),
  away: getTeam('GER'),
  userSide: 'home',
  halfSeconds: 600,
  practice: true
});
for (let frame = 0; frame < 100; frame += 1) locomotion.update(1 / 60);
locomotion.input.forward = 1;
locomotion.input.sprint = true;
for (let frame = 0; frame < 6; frame += 1) locomotion.update(1 / 60);
const locomotionRunner = locomotion.players[locomotion.controlledId];
const earlySpeed = Math.hypot(locomotionRunner.vel.x, locomotionRunner.vel.z);
check(earlySpeed < 2.5, 'players build up speed instead of snapping to top speed');
// Keep the ball with the man under test. With a loose ball the automatic
// switch hands control to whichever teammate ends up nearest, and this runner
// is then driven by the AI instead of by the stick we just released.
for (let frame = 0; frame < 90; frame += 1) {
  locomotion.ball.owner = locomotionRunner.id;
  locomotion.update(1 / 60);
}
const sprintSpeed = Math.hypot(locomotionRunner.vel.x, locomotionRunner.vel.z);
check(sprintSpeed > 7 && sprintSpeed < 10, 'a full sprint tops out at a realistic speed');
locomotion.input.sprint = false;
locomotion.input.forward = 0;
for (let frame = 0; frame < 90; frame += 1) {
  locomotion.ball.owner = locomotionRunner.id;
  locomotion.update(1 / 60);
}
check(
  Math.hypot(locomotionRunner.vel.x, locomotionRunner.vel.z) < 0.2,
  'players take a moment to slow to a stop'
);

const switchGame = new MatchSimulation({
  home: getTeam('ESP'),
  away: getTeam('GER'),
  userSide: 'home',
  halfSeconds: 600
});
for (let frame = 0; frame < 130; frame += 1) switchGame.update(1 / 60);
const steady = switchGame.players[switchGame.controlledId];
const rival = switchGame.players.find(
  (player) => player.side === 'home' && player.id !== steady.id && !player.isGK
);
if (rival) {
  switchGame.ball.owner = null;
  switchGame.ball.pos = { x: 6, y: 0.12, z: 0 };
  switchGame.ball.vel = { x: 0, y: 0, z: 0 };
  steady.pos = { x: 6, z: 3 };
  steady.vel = { x: 0, z: 0 };
  rival.pos = { x: 6, z: 1.8 };
  rival.vel = { x: 0, z: 0 };
  switchGame.update(1 / 60);
  check(
    switchGame.controlledId === steady.id,
    'control does not flicker to a marginally closer teammate'
  );
} else {
  check(false, 'there is a teammate to compare control against');
}

// Struck balls stamp the kicker, which is what drives the strike animation.
const strike = new MatchSimulation({
  home: getTeam('ESP'),
  away: getTeam('GER'),
  userSide: 'home',
  halfSeconds: 600,
  practice: true
});
strike.phase = 'playing';
for (let frame = 0; frame < 30; frame += 1) strike.update(1 / 60);
const strikeTaker = strike.players[strike.controlledId];
strike.ball.owner = strikeTaker.id;
strike.ball.pos = { x: strikeTaker.pos.x, y: 0.2, z: strikeTaker.pos.z };
strike.press('pass');
check(strikeTaker.kickAt > 0, 'a struck pass stamps the kicker for the animation');
check(strike.now >= strikeTaker.kickAt, 'the match clock can be read for action ages');

// A man taken with the change button is the player's choice, not a suggestion:
// the automatic pick used to hand control back within half a second.
const manualSwitch = new MatchSimulation({
  home: getTeam('ESP'),
  away: getTeam('GER'),
  userSide: 'home',
  halfSeconds: 600
});
for (let frame = 0; frame < 130; frame += 1) manualSwitch.update(1 / 60);
manualSwitch.phase = 'playing';
manualSwitch.message = '';
const looseMates = manualSwitch.players.filter(
  (player) => player.side === 'home' && !player.isGK
);
const switchOnBall = looseMates[0];
const switchRunner = looseMates[1];
looseMates.forEach((player) => {
  player.pos = { x: 30 + player.id, z: 20 };
  player.vel = { x: 0, z: 0 };
});
switchOnBall.pos = { x: 0.6, z: 2.4 };
switchRunner.pos = { x: 0, z: 14 };
manualSwitch.ball.owner = null;
manualSwitch.ball.pos = { x: 0, y: 12, z: 0 };
manualSwitch.ball.vel = { x: 0, y: 0, z: 0 };
manualSwitch.update(1 / 60);
manualSwitch.press('switch');
const picked = manualSwitch.controlledId;
for (let frame = 0; frame < 60; frame += 1) manualSwitch.update(1 / 60);
check(
  picked === switchRunner.id && manualSwitch.controlledId === picked,
  'a man picked with the change button keeps control'
);
const switchTaker = manualSwitch.players.find(
  (player) => player.side === 'away' && !player.isGK
);
if (switchTaker) {
  // The pick is not permanent: once the ball changes hands it is a normal
  // pick again, and this one is now nowhere near the play.
  switchTaker.pos = { x: 4, z: 4 };
  switchTaker.vel = { x: 0, z: 0 };
  manualSwitch.ball.owner = switchTaker.id;
  switchRunner.pos = { x: 40, z: 30 };
  for (let frame = 0; frame < 30; frame += 1) manualSwitch.update(1 / 60);
  check(
    manualSwitch.controlledId === switchOnBall.id,
    'control goes back to the automatic pick once the ball changes hands'
  );
} else {
  check(false, 'there is an opponent to take the ball');
}

const keeperBall = new MatchSimulation({
  home: getTeam('ESP'),
  away: getTeam('GER'),
  userSide: 'home',
  halfSeconds: 600
});
for (let frame = 0; frame < 100; frame += 1) keeperBall.update(1 / 60);
const holdingKeeper = keeperBall.players.find((player) => player.isGK && player.side === 'away');
if (holdingKeeper) {
  holdingKeeper.pos = { x: FIELD.halfLength - 2, z: 2 };
  holdingKeeper.vel = { x: 0, z: 0 };
  keeperBall.ball.owner = holdingKeeper.id;
  keeperBall.ball.pos = { x: holdingKeeper.pos.x, y: 0.16, z: holdingKeeper.pos.z };
  keeperBall.ball.vel = { x: 0, y: 0, z: 0 };
  for (let frame = 0; frame < 120; frame += 1) keeperBall.update(1 / 60);
  check(
    keeperBall.ball.owner !== holdingKeeper.id,
    'the goalkeeper distributes instead of holding the ball forever'
  );
} else {
  check(false, 'the opposing goalkeeper can be found');
}

const buffered = new MatchSimulation({
  home: getTeam('ESP'),
  away: getTeam('GER'),
  userSide: 'home',
  halfSeconds: 600
});
for (let frame = 0; frame < 100; frame += 1) buffered.update(1 / 60);
buffered.ball.owner = null;
const bufferedPlayer = buffered.players[buffered.controlledId];
buffered.drainEvents();
buffered.press('pass');
buffered.ball.owner = bufferedPlayer.id;
buffered.update(1 / 60);
const bufferedEvents = buffered.drainEvents();
check(
  bufferedEvents.includes('pass') || bufferedEvents.includes('kick'),
  'a pass pressed a fraction early still plays when the ball arrives'
);

console.log('\nDefensive button');
const pressGame = new MatchSimulation({
  home: getTeam('ESP'),
  away: getTeam('GER'),
  userSide: 'home',
  halfSeconds: 600
});
for (let frame = 0; frame < 100; frame += 1) pressGame.update(1 / 60);
pressGame.phase = 'playing';
const pressCarrier = pressGame.players.find((player) => player.side === 'away' && !player.isGK)!;
const pressDefender = pressGame.players.find((player) => player.side === 'home' && !player.isGK)!;
const farDefender = pressGame.players.find(
  (player) => player.side === 'home' && !player.isGK && player.id !== pressDefender.id
)!;
for (const player of pressGame.players) {
  if (player.side === 'away' && player.id !== pressCarrier.id) {
    player.pos = { x: 45, z: 26 };
    player.vel = { x: 0, z: 0 };
  }
  if (player.side === 'home' && !player.isGK) {
    player.pos = player.id === pressDefender.id ? { x: -6, z: 0 } : { x: 38, z: 24 };
    player.vel = { x: 0, z: 0 };
  }
}
pressCarrier.pos = { x: 0, z: 0 };
pressCarrier.vel = { x: 0, z: 0 };
pressGame.ball.owner = pressCarrier.id;
pressGame.ball.pos = { x: 0, y: 0.12, z: 0 };
pressGame.ball.vel = { x: 0, y: 0, z: 0 };
pressGame.controlledId = farDefender.id;
pressGame.press('tackle');
check(
  pressGame.controlledId === pressDefender.id,
  'the defensive button takes the nearest defender to the ball'
);
const pressStartDistance = Math.hypot(
  pressDefender.pos.x - pressCarrier.pos.x,
  pressDefender.pos.z - pressCarrier.pos.z
);
for (let frame = 0; frame < 30; frame += 1) pressGame.update(1 / 60);
const pressEndDistance = Math.hypot(
  pressDefender.pos.x - pressCarrier.pos.x,
  pressDefender.pos.z - pressCarrier.pos.z
);
check(
  pressGame.ball.owner === pressDefender.id || pressEndDistance < pressStartDistance - 1.5,
  'the press closes down the carrier and can win the ball'
);

const ownBallGame = new MatchSimulation({
  home: getTeam('ESP'),
  away: getTeam('GER'),
  userSide: 'home',
  halfSeconds: 600
});
for (let frame = 0; frame < 100; frame += 1) ownBallGame.update(1 / 60);
const ownBallHolder = ownBallGame.players[ownBallGame.controlledId];
ownBallGame.ball.owner = ownBallHolder.id;
ownBallGame.ball.pos = { x: ownBallHolder.pos.x, y: 0.12, z: ownBallHolder.pos.z };
const controlBeforeDefend = ownBallGame.controlledId;
ownBallGame.press('tackle');
check(
  ownBallGame.controlledId === controlBeforeDefend,
  'defending does not swap away from your own ball carrier'
);

const slowFrame = new MatchSimulation({
  home: getTeam('ESP'),
  away: getTeam('GER'),
  userSide: 'home',
  halfSeconds: 600
});
for (let frame = 0; frame < 100; frame += 1) slowFrame.update(1 / 60);
const elapsedBefore = (slowFrame as unknown as { elapsed: number }).elapsed;
slowFrame.update(0.4);
const elapsedAfter = (slowFrame as unknown as { elapsed: number }).elapsed;
check(
  elapsedAfter - elapsedBefore > 0.35,
  'a slow render frame still advances the match in real time'
);

const scorer = new MatchSimulation({
  home: getTeam('ESP'),
  away: getTeam('GER'),
  userSide: 'home',
  halfSeconds: 600
});
for (let frame = 0; frame < 100; frame += 1) scorer.update(1 / 60);
scorer.players.forEach((p) => {
  if (p.side !== 'away') return;
  p.pos = p.isGK ? { x: 0, z: 30 } : { x: 8, z: -26 };
  p.vel = { x: 0, z: 0 };
});
scorer.ball.owner = null;
scorer.ball.pos = { x: FIELD.halfLength - 4, y: 0.3, z: 0 };
scorer.ball.vel = { x: 26, y: 0, z: 0 };
for (let frame = 0; frame < 20; frame += 1) scorer.update(1 / 60);
check(scorer.homeGoals === 1, 'a ball crossing the goal line is awarded as a goal');
check(scorer.phase === 'goal', 'the engine switches into the goal celebration phase');

const throwIn = new MatchSimulation({
  home: getTeam('ESP'),
  away: getTeam('GER'),
  userSide: 'home',
  halfSeconds: 600
});
for (let frame = 0; frame < 100; frame += 1) throwIn.update(1 / 60);
throwIn.ball.owner = null;
throwIn.ball.pos = { x: 50, y: 0.2, z: FIELD.halfWidth - 0.5 };
throwIn.ball.vel = { x: 0, y: 0, z: 30 };
for (let frame = 0; frame < 10; frame += 1) throwIn.update(1 / 60);
check(throwIn.phase === 'restart', 'the ball leaving the pitch stops play for a restart');
for (let frame = 0; frame < 90; frame += 1) throwIn.update(1 / 60);
check(
  throwIn.phase === 'playing' && throwIn.ball.owner !== null,
  'the restart hands possession back and play resumes'
);

console.log('\nReferee: fouls, free kicks and offsides');
check(
  penaltySpotFor('home').x === FIELD.halfLength - 11 &&
    penaltySpotFor('away').x === -FIELD.halfLength + 11,
  'the penalty spot is 11 m from the goal line'
);
check(isOffsidePosition(20, 10, 12), 'an attacker beyond the ball and the second-last defender is offside');
check(!isOffsidePosition(12, 10, 12), 'level with the second-last defender is onside');
check(!isOffsidePosition(8, 10, 12), 'an attacker behind the ball is onside');
check(!isOffsidePosition(-20, 10, 12), 'there is no offside in the attacking team own half');
check(secondLastDefenderProgress([52, 20, 12]) === 20, 'the offside line is the second-last defender');

/* A pass released to a striker standing beyond the defensive line is flagged. */
const offsideGame = new MatchSimulation({
  home: getTeam('FRA'),
  away: getTeam('ARG'),
  userSide: 'home',
  halfSeconds: 600
});
for (let frame = 0; frame < 300 && offsideGame.phase !== 'playing'; frame += 1) {
  offsideGame.update(1 / 60);
}

const passer = offsideGame.players.find((p) => p.side === 'home' && p.role === 'MID')!;
const striker = offsideGame.players.find((p) => p.side === 'home' && p.role === 'FWD')!;
const homeOthers = offsideGame.players.filter(
  (p) => p.side === 'home' && p.id !== passer.id && p.id !== striker.id
);
const awayOutfield = offsideGame.players.filter((p) => p.side === 'away' && !p.isGK);
const awayKeeper = offsideGame.players.find((p) => p.side === 'away' && p.isGK)!;

homeOthers.forEach((p, i) => {
  p.pos = { x: -40, z: -26 + i * 4 };
  p.vel = { x: 0, z: 0 };
});
// Defenders hold a line on x = 9 with a gap in the passing lane.
awayOutfield.forEach((p, i) => {
  p.pos = { x: 9, z: i < 5 ? -30 + i * 6 : 6 + (i - 5) * 6 };
  p.vel = { x: 0, z: 0 };
});
awayKeeper.pos = { x: FIELD.halfLength - 0.5, z: 0 };
passer.pos = { x: 4, z: -2 };
passer.vel = { x: 0, z: 0 };
passer.facing = Math.PI / 2;
striker.pos = { x: 18, z: 0 };
striker.vel = { x: 0, z: 0 };
offsideGame.ball.owner = passer.id;
offsideGame.ball.pos = { x: passer.pos.x, y: 0.16, z: passer.pos.z };
offsideGame.ball.vel = { x: 0, y: 0, z: 0 };
offsideGame.ball.lastTouch = 'home';
offsideGame.input.forward = 1;
offsideGame.input.right = 0;
offsideGame.press('pass');
for (let frame = 0; frame < 120 && offsideGame.message !== 'Offside'; frame += 1) {
  offsideGame.update(1 / 60);
}
check(offsideGame.message === 'Offside', 'a pass to a teammate beyond the defensive line is flagged offside');
check(
  offsideGame.phase === 'restart' && offsideGame.ball.owner === null,
  'offside stops play for a free kick to the defending side'
);

/* A lunge from behind can concede a free kick, complete with a defensive wall. */
const foulGame = new MatchSimulation({
  home: getTeam('ESP'),
  away: getTeam('NED'),
  userSide: 'home',
  halfSeconds: 600
});
const foulCarrier = foulGame.players.find((p) => p.side === 'away' && p.role === 'FWD')!;
const foulTackler = foulGame.players.find((p) => p.side === 'home' && p.role === 'MID')!;
let foulLabel = '';
for (let attempt = 0; attempt < 80 && !foulLabel; attempt += 1) {
  foulGame.phase = 'playing';
  foulGame.message = '';
  foulCarrier.pos = { x: -30, z: 0 };
  foulCarrier.vel = { x: 0, z: 0 };
  foulCarrier.facing = -Math.PI / 2;
  foulTackler.pos = { x: -29.1, z: 0 };
  foulTackler.vel = { x: 0, z: 0 };
  foulTackler.tackleAt = 0;
  foulGame.controlledId = foulTackler.id;
  foulGame.ball.owner = foulCarrier.id;
  foulGame.ball.pos = { x: -30, y: 0.16, z: 0 };
  foulGame.ball.vel = { x: 0, y: 0, z: 0 };
  foulGame.ball.lastTouch = 'away';
  foulGame.press('tackle');
  if (foulGame.message === 'Free kick' || foulGame.message === 'Penalty') {
    foulLabel = foulGame.message;
  }
}
check(foulLabel === 'Free kick', 'a mistimed tackle from behind concedes a free kick');
check(
  foulLabel === 'Free kick' && foulGame.phase === 'restart' && foulGame.ball.owner === null,
  'the foul freezes play with the ball on the foul spot'
);

for (let frame = 0; frame < 400 && foulGame.phase === 'restart'; frame += 1) {
  foulGame.update(1 / 120);
}
const foulOwner = foulGame.ball.owner === null ? null : foulGame.players[foulGame.ball.owner];
const homeOutfield = foulGame.players.filter((p) => p.side === 'home' && !p.isGK);
const wallDistance = Math.min(
  ...homeOutfield.map((p) =>
    Math.hypot(p.pos.x - foulGame.ball.pos.x, p.pos.z - foulGame.ball.pos.z)
  )
);
check(
  foulGame.phase === 'playing' && foulOwner?.side === 'away',
  'the fouled side takes the free kick and play resumes'
);
check(wallDistance > 9.1, 'defenders retreat 9.15 m and form a wall for the free kick');

/* A foul inside the box is upgraded to a penalty on the spot. */
const penaltyGame = new MatchSimulation({
  home: getTeam('BEL'),
  away: getTeam('SUI'),
  userSide: 'home',
  halfSeconds: 600
});
const boxVictim = penaltyGame.players.find((p) => p.side === 'away' && p.role === 'FWD')!;
const boxOffender = penaltyGame.players.find((p) => p.side === 'home' && p.role === 'MID')!;
let penaltyCalled = false;
for (let attempt = 0; attempt < 80 && !penaltyCalled; attempt += 1) {
  penaltyGame.phase = 'playing';
  penaltyGame.message = '';
  boxVictim.pos = { x: -44, z: 0 };
  boxVictim.vel = { x: 0, z: 0 };
  boxVictim.facing = -Math.PI / 2;
  boxOffender.pos = { x: -43.1, z: 0 };
  boxOffender.vel = { x: 0, z: 0 };
  boxOffender.tackleAt = 0;
  penaltyGame.controlledId = boxOffender.id;
  penaltyGame.ball.owner = boxVictim.id;
  penaltyGame.ball.pos = { x: -44, y: 0.16, z: 0 };
  penaltyGame.ball.vel = { x: 0, y: 0, z: 0 };
  penaltyGame.ball.lastTouch = 'away';
  penaltyGame.press('tackle');
  if (penaltyGame.message === 'Penalty') penaltyCalled = true;
}
check(penaltyCalled, 'a foul inside the penalty area is given as a penalty');
check(
  penaltyCalled &&
    Math.abs(penaltyGame.ball.pos.x - penaltySpotFor('away').x) < 0.01 &&
    Math.abs(penaltyGame.ball.pos.z) < 0.01,
  'the penalty is placed on the spot'
);
for (let frame = 0; frame < 110; frame += 1) penaltyGame.update(1 / 60);
check(
  penaltyGame.phase === 'playing' && Math.abs(penaltyGame.ball.pos.x + FIELD.halfLength) < 25,
  'the penalty is taken and play resumes'
);

console.log('\nDiscipline: cards, reds and suspensions');
const cardGame = new MatchSimulation({
  home: getTeam('ESP'),
  away: getTeam('NED'),
  userSide: 'home',
  halfSeconds: 600
});
const cardDefender = cardGame.players.find((p) => p.side === 'home' && p.role === 'DEF')!;
cardGame.issueCard(cardDefender, 'yellow', 'Late challenge');
check(cardDefender.yellow === 1 && !cardDefender.sentOff, 'a first yellow card is a warning');
check(cardGame.snapshot().homeYellows === 1, 'the match stats count yellow cards');
check(
  cardGame.drainCards().length === 1 && cardGame.cards.length === 1,
  'a booking reaches the HUD card queue'
);

cardGame.issueCard(cardDefender, 'yellow', 'Late challenge');
check(cardDefender.sentOff, 'a second yellow card sends the player off');
check(
  cardGame.snapshot().homeReds === 1 && cardGame.snapshot().homeMen === 10,
  'a red card leaves ten players on the pitch'
);
check(Math.abs(cardDefender.pos.z) > FIELD.halfWidth, 'the sent-off player leaves the pitch');
check(
  cardGame.nearestOutfield(cardDefender.pos, 'home')?.id !== cardDefender.id,
  'a sent-off player is no longer part of the play'
);

const straightRedGame = new MatchSimulation({
  home: getTeam('FRA'),
  away: getTeam('ARG'),
  userSide: 'home',
  halfSeconds: 600
});
const straightRedPlayer = straightRedGame.players.find(
  (p) => p.side === 'away' && p.role === 'MID'
)!;
straightRedGame.issueCard(straightRedPlayer, 'red', 'Serious foul play');
check(
  straightRedPlayer.sentOff && straightRedGame.snapshot().awayReds === 1,
  'a straight red card sends a player off'
);

const bannedGame = new MatchSimulation({
  home: getTeam('BEL'),
  away: getTeam('SUI'),
  userSide: 'home',
  halfSeconds: 600,
  homeSuspended: 2
});
check(bannedGame.snapshot().homeMen === 9, 'two suspensions start the match with nine players');
check(
  bannedGame.players.filter((p) => p.side === 'home' && p.suspended).length === 2 &&
    bannedGame.players
      .filter((p) => p.side === 'home' && p.suspended)
      .every((p) => Math.abs(p.pos.z) > FIELD.halfWidth),
  'banned players are marked and parked off the pitch'
);

console.log('\nIn-match substitutions');
const subGame = new MatchSimulation({
  home: getTeam('BRA'),
  away: getTeam('ARG'),
  userSide: 'home',
  halfSeconds: 600
});
const subBench = subGame.bench('home');
const starters = subGame.players.filter((p) => p.side === 'home').map((p) => p.number);
check(
  subBench.length === 15 && subBench.every((p) => !starters.includes(p.number)),
  'the bench is the 15 squad players outside the starting XI'
);
const benchForward = subBench.find((p) => p.role === 'FWD')!;
const starterForward = subGame.players.find(
  (p) => p.side === 'home' && p.role === 'FWD' && !p.isGK
)!;
const starterName = starterForward.name;
const subRecord = subGame.substitute('home', starterForward.number, benchForward.number);
check(
  subRecord !== null &&
    starterForward.number === benchForward.number &&
    starterForward.name === benchForward.name,
  'a bench player comes on in the same shirt slot'
);
check(subRecord?.outName === starterName, 'the substitution records who went off');
check(
  subGame.bench('home').every((p) => p.number !== benchForward.number) &&
    subGame.bench('home').every((p) => p.number !== starterForward.number),
  'used players leave the bench'
);
check(
  subRecord !== null &&
    subGame.substitute('home', starterForward.number, subRecord.outNumber) === null,
  'a substituted player cannot come back on'
);
check(
  subGame.substitutions.length === 1 && subGame.squadVersion === 1,
  'the change is stored once'
);

const gkGame = new MatchSimulation({
  home: getTeam('ESP'),
  away: getTeam('GER'),
  userSide: 'home',
  halfSeconds: 600
});
const gkOnPitch = gkGame.players.find((p) => p.side === 'home' && p.isGK)!;
const gkOnBench = gkGame.bench('home').find((p) => p.role === 'GK')!;
const outfielderOnBench = gkGame.bench('home').find((p) => p.role !== 'GK')!;
const outfielderOnPitch = gkGame.players.find((p) => p.side === 'home' && !p.isGK)!;
check(
  gkGame.substitute('home', gkOnPitch.number, outfielderOnBench.number) === null,
  'an outfielder cannot replace the goalkeeper'
);
check(
  gkGame.substitute('home', outfielderOnPitch.number, gkOnBench.number) === null,
  'a goalkeeper cannot replace an outfielder'
);
check(
  gkGame.substitute('home', gkOnPitch.number, gkOnBench.number) !== null,
  'a goalkeeper can replace the goalkeeper'
);

const limitGame = new MatchSimulation({
  home: getTeam('BEL'),
  away: getTeam('SUI'),
  userSide: 'home',
  halfSeconds: 600
});
for (let i = 0; i < 5; i += 1) {
  const out = limitGame.players.find((p) => p.side === 'away' && !p.isGK)!;
  const incoming = limitGame.bench('away').find((p) => p.role !== 'GK')!;
  check(Boolean(limitGame.substitute('away', out.number, incoming.number)), `change ${i + 1} is allowed`);
}
const sixthOut = limitGame.players.find((p) => p.side === 'away' && !p.isGK)!;
const sixthIn = limitGame.bench('away').find((p) => p.role !== 'GK');
check(limitGame.subsLeft('away') === 0, 'all five changes are used');
check(
  sixthIn !== undefined && limitGame.substitute('away', sixthOut.number, sixthIn.number) === null,
  'a sixth substitution is refused'
);

const redSubGame = new MatchSimulation({
  home: getTeam('FRA'),
  away: getTeam('ARG'),
  userSide: 'home',
  halfSeconds: 600
});
const dismissed = redSubGame.players.find((p) => p.side === 'home' && !p.isGK)!;
redSubGame.issueCard(dismissed, 'red', 'Serious foul play');
check(
  redSubGame.substitute('home', dismissed.number, redSubGame.bench('home')[0].number) === null,
  'a sent-off player cannot be replaced'
);

/* A mistimed tackle is booked as well as punished with the free kick. */
const cardFoulGame = new MatchSimulation({
  home: getTeam('ESP'),
  away: getTeam('NED'),
  userSide: 'home',
  halfSeconds: 600
});
const cardVictim = cardFoulGame.players.find((p) => p.side === 'away' && p.role === 'FWD')!;
const cardOffender = cardFoulGame.players.find((p) => p.side === 'home' && p.role === 'MID')!;
cardVictim.pos = { x: -30, z: 0 };
cardVictim.vel = { x: 0, z: 0 };
cardVictim.facing = -Math.PI / 2;
cardOffender.pos = { x: -29.1, z: 0 };
cardOffender.vel = { x: 0, z: 0 };
cardOffender.tackleAt = 0;
cardFoulGame.controlledId = cardOffender.id;
cardFoulGame.ball.owner = cardVictim.id;
cardFoulGame.ball.pos = { x: -30, y: 0.16, z: 0 };
cardFoulGame.ball.vel = { x: 0, y: 0, z: 0 };
cardFoulGame.ball.lastTouch = 'away';
const trueRandom = Math.random;
let rolls = 0;
Math.random = () => {
  rolls += 1;
  return rolls === 1 ? 0.99 : 0;
};
try {
  cardFoulGame.press('tackle');
} finally {
  Math.random = trueRandom;
}
check(
  cardFoulGame.cards.length === 1 && cardFoulGame.message === 'Free kick',
  'a bad tackle is booked and still gives the free kick'
);
check(
  cardFoulGame.players[cardOffender.id].sentOff && cardFoulGame.snapshot().homeReds === 1,
  'a red card from a foul removes the offender from the match'
);

const practice = new MatchSimulation({
  home: TEAMS[10],
  away: TEAMS[25],
  userSide: 'home',
  halfSeconds: 1,
  practice: true
});
practice.input.forward = 1;
for (let frame = 0; frame < 600; frame += 1) practice.update(1 / 60);
check(practice.phase !== 'fulltime', 'practice mode never ends on the clock');

console.log('\nCareer mode');
const career = CareerManager.create('BRA');
check(CareerManager.league(career).length === 8, 'a career league fields eight nations');
check(career.fixtures.length === 28, 'eight nations play a 28-fixture season');
check(
  CareerManager.league(career).every(
    (teamId) =>
      career.fixtures.filter((f) => f.homeId === teamId || f.awayId === teamId).length === 7
  ),
  'every career nation plays seven matches'
);
const opener = CareerManager.playerFixture(career);
check(Boolean(opener), 'the player nation has an opening fixture');
if (opener) {
  CareerManager.recordResult(career, opener.id, 2, 0);
  check(career.round === 2, 'recording a result advances the campaign round');
  check(
    CareerManager.roundFixtures(career, 1).every((fixture) => fixture.played),
    'the rest of the round is simulated'
  );
  const playerRow = CareerManager.table(career).find((row) => row.teamId === 'BRA');
  check((playerRow?.points ?? 0) >= 3, 'the player row picks up the win');
}

let careerGuard = 0;
while (!career.championId && careerGuard < 12) {
  careerGuard += 1;
  CareerManager.simulateRound(career);
}
check(Boolean(career.championId), 'a career season produces a champion');
check(
  CareerManager.table(career).every((row) => row.played === 7),
  'every career nation plays all seven rounds'
);
check(
  CareerManager.table(career).every((row) => row.gd === row.gf - row.ga),
  'career goal difference stays consistent'
);

console.log('\nCareer discipline: bans and suspensions');
const banCareer = CareerManager.create('ESP');
const banOpener = CareerManager.playerFixture(banCareer)!;
CareerManager.recordResult(banCareer, banOpener.id, 1, 0, {
  home: { yellow: 2, red: 0 },
  away: { yellow: 0, red: 1 }
});
const banHome = CareerManager.disciplineOf(banCareer, banOpener.homeId);
const banAway = CareerManager.disciplineOf(banCareer, banOpener.awayId);
check(
  banHome.bans === 1 && banHome.yellows === 0,
  'two bookings in a match become a one-match ban'
);
check(banAway.reds === 1 && banAway.bans === 1, 'a red card is a one-match ban');
const bannedNext = CareerManager.playerFixture(banCareer);
check(bannedNext !== null, 'the career keeps going with the ban on record');
const bansBefore = CareerManager.disciplineOf(banCareer, 'ESP').bans;
if (bannedNext) {
  CareerManager.recordResult(banCareer, bannedNext.id, 2, 2);
  check(
    CareerManager.disciplineOf(banCareer, 'ESP').bans === Math.max(0, bansBefore - 1),
    'the ban is served in the next match'
  );
}
SaveManager.saveCareer(banCareer);
const restoredBan = SaveManager.getCareer();
check(
  restoredBan !== null &&
    CareerManager.disciplineOf(restoredBan, 'ESP').bans ===
      CareerManager.disciplineOf(banCareer, 'ESP').bans,
  'career suspensions survive a reload'
);

const legacyCareer = CareerManager.create('BEL');
delete legacyCareer.discipline;
check(
  CareerManager.isValid(legacyCareer) && CareerManager.disciplineOf(legacyCareer, 'BEL').bans === 0,
  'career saves from before card tracking still load'
);

console.log('\nCareer match history');
const historyCareer = CareerManager.create('NED');
const historyFixture = CareerManager.playerFixture(historyCareer)!;
const historyResult: MatchResult = {
  homeGoals: 3,
  awayGoals: 1,
  winner: 'home',
  homePossession: 58,
  homeShots: 12,
  awayShots: 5,
  homeYellows: 1,
  awayYellows: 1,
  homeReds: 0,
  awayReds: 1,
  homeMen: 11,
  awayMen: 10,
  goals: [
    { side: 'home', number: 9, minute: 12 },
    { side: 'home', number: 11, minute: 44 },
    { side: 'away', number: 7, minute: 67 },
    { side: 'home', number: 10, minute: 88 }
  ],
  cards: [
    { side: 'away', number: 4, type: 'yellow', reason: 'Late challenge', minute: 30 },
    { side: 'away', number: 6, type: 'red', reason: 'Serious foul play', minute: 70 }
  ]
};
CareerManager.recordResult(
  historyCareer,
  historyFixture.id,
  3,
  1,
  { home: { yellow: 1, red: 0 }, away: { yellow: 1, red: 1 } },
  historyResult
);
const firstReport = (historyCareer.history ?? [])[0];
check(
  historyCareer.history?.length === 1 && firstReport?.fixtureId === historyFixture.id,
  'a played career match is kept in the history'
);
check(
  firstReport?.result.goals?.length === 4 &&
    firstReport.result.cards?.length === 2 &&
    firstReport.result.awayReds === 1,
  'the saved report keeps every goal and card'
);
SaveManager.saveCareer(historyCareer);
const restoredFirstReport = SaveManager.getCareer()?.history?.[0];
check(
  restoredFirstReport?.result.goals?.length === 4 &&
    restoredFirstReport.result.cards?.length === 2,
  'a saved report reloads with its goals and cards'
);

let historyGuard = 0;
while (CareerManager.playerFixture(historyCareer) && historyGuard < 10) {
  historyGuard += 1;
  const nextFixture = CareerManager.playerFixture(historyCareer)!;
  CareerManager.recordResult(historyCareer, nextFixture.id, 1, 0);
}
check(
  historyCareer.history?.length === CAREER_HISTORY_LIMIT,
  `the history keeps the last ${CAREER_HISTORY_LIMIT} matches`
);
check(
  historyCareer.history?.[0]?.round === CAREER_ROUNDS,
  'the newest match comes first'
);

const nextSeasonHistory = CareerManager.nextSeason(historyCareer);
check(
  nextSeasonHistory.season === 2 &&
    nextSeasonHistory.history?.length === CAREER_HISTORY_LIMIT,
  'starting a new season keeps the recent reports'
);

SaveManager.saveCareer(historyCareer);
const restoredHistory = SaveManager.getCareer();
check(
  restoredHistory?.history?.length === CAREER_HISTORY_LIMIT &&
    restoredHistory.history[0].result.homeGoals === 1,
  'the recent reports survive a reload'
);

console.log('\nMatch report: goals, cards and stats');
const reportGame = new MatchSimulation({
  home: getTeam('POR'),
  away: getTeam('URU'),
  userSide: 'home',
  halfSeconds: 600
});
for (let frame = 0; frame < 100; frame += 1) reportGame.update(1 / 60);
reportGame.players.forEach((player) => {
  if (player.side !== 'away') return;
  player.pos = player.isGK ? { x: 0, z: 30 } : { x: 8, z: -26 };
  player.vel = { x: 0, z: 0 };
});
const reportScorer = reportGame.players.find((p) => p.side === 'home' && p.role === 'FWD')!;
reportGame.ball.owner = null;
reportGame.ball.pos = { x: FIELD.halfLength - 4, y: 0.3, z: 0 };
reportGame.ball.vel = { x: 26, y: 0, z: 0 };
reportGame.ball.lastTouch = 'home';
reportGame.ball.lastTouchId = reportScorer.id;
for (let frame = 0; frame < 20; frame += 1) reportGame.update(1 / 60);
check(
  reportGame.goals.length === 1 &&
    reportGame.goals[0].side === 'home' &&
    reportGame.goals[0].number === reportScorer.number,
  'the goal log names the scorer'
);
check(reportGame.goals[0].name === reportScorer.name, 'the goal log uses the real player name');

const reportDefender = reportGame.players.find((p) => p.side === 'away' && p.role === 'DEF')!;
reportGame.phase = 'playing';
reportGame.ball.owner = null;
reportGame.ball.pos = { x: FIELD.halfLength - 4, y: 0.3, z: 0 };
reportGame.ball.vel = { x: 26, y: 0, z: 0 };
reportGame.ball.lastTouch = 'away';
reportGame.ball.lastTouchId = reportDefender.id;
for (let frame = 0; frame < 20; frame += 1) reportGame.update(1 / 60);
check(
  reportGame.goals.length === 2 && reportGame.goals[1].ownGoal === true,
  'a goal off an opponent is logged as an own goal'
);

const reportBox: { result: MatchResult | null } = { result: null };
const reportFullTime = new MatchSimulation({
  home: getTeam('POR'),
  away: getTeam('URU'),
  userSide: 'home',
  halfSeconds: 0.2,
  onFinish: (value) => {
    reportBox.result = value;
  }
});
const reportBooked = reportFullTime.players.find((p) => p.side === 'away' && p.role === 'MID')!;
reportFullTime.issueCard(reportBooked, 'yellow', 'Late challenge');
// The half-time card adds a few seconds to the match before the second half.
for (let frame = 0; frame < 640; frame += 1) reportFullTime.update(1 / 60);
check(reportBox.result !== null, 'full time hands the report a result');
check(
  reportBox.result?.cards?.length === 1 &&
    reportBox.result.cards[0].side === 'away' &&
    reportBox.result.cards[0].type === 'yellow',
  'the report keeps every card with its player and reason'
);
check(
  reportBox.result?.cards?.[0]?.name === reportBooked.name,
  'the report card names the real player'
);
check(
  Array.isArray(reportBox.result?.goals) &&
    reportBox.result?.homeMen === 11 &&
    reportBox.result?.awayMen === 11,
  'the report carries the goals and the players left on the pitch'
);

console.log('\nPlayer faces and ratings');

const france = getTeam('FRA');
const franceSquad = squadFor('FRA');
const testForward = franceSquad.find((player) => player.role === 'FWD')!;
const testDefender = franceSquad.find((player) => player.role === 'DEF')!;
const testKeeper = franceSquad.find((player) => player.role === 'GK')!;
const forwardRatings = ratingsFor(france, testForward);
const defenderRatings = ratingsFor(france, testDefender);
const keeperRatings = ratingsFor(france, testKeeper);
const attributeValue = (ratings: typeof forwardRatings, key: string) =>
  ratings.attributes.find((attribute) => attribute.key === key)?.value ?? 0;

check(forwardRatings.attributes.length === 6, 'every player has six rated attributes');
check(
  forwardRatings.overall >= 55 && forwardRatings.overall <= 94,
  'overall ratings stay inside the designed range'
);
check(
  attributeValue(forwardRatings, 'SHO') > attributeValue(forwardRatings, 'DEF'),
  'a forward is rated higher for shooting than defending'
);
check(
  attributeValue(defenderRatings, 'DEF') > attributeValue(defenderRatings, 'SHO'),
  'a defender is rated higher for defending than shooting'
);
check(
  keeperRatings.attributes.map((attribute) => attribute.key).join(' ') ===
    'DIV HAN KIC REF POS PHY',
  'goalkeepers get goalkeeper attributes'
);

const repeatRatings = ratingsFor(france, testForward);
check(
  repeatRatings.overall === forwardRatings.overall &&
    repeatRatings.attributes.every(
      (attribute, index) => attribute.value === forwardRatings.attributes[index].value
    ),
  'a player keeps the same rating card'
);

let validSquads = true;
const overalls = new Set<number>();
for (const [teamId, players] of Object.entries(SQUADS)) {
  const team = getTeam(teamId);
  for (const player of players) {
    const ratings = ratingsFor(team, player);
    overalls.add(ratings.overall);
    if (
      ratings.overall < 55 ||
      ratings.overall > 94 ||
      ratings.attributes.length !== 6 ||
      ratings.attributes.some((attribute) => attribute.value < 34 || attribute.value > 99)
    ) {
      validSquads = false;
    }
  }
}
check(validSquads, 'all 48 squads have valid player rating cards');
check(overalls.size >= 20, 'the ratings spread across the squads instead of flattening out');

const messiLook = lookFor('Lionel Messi', 10);
const messiAgain = lookFor('Lionel Messi', 10);
check(
  messiLook.skin === messiAgain.skin &&
    messiLook.hair === messiAgain.hair &&
    messiLook.hairStyle === messiAgain.hairStyle &&
    messiLook.height === messiAgain.height,
  'a generated face is stable for the same player'
);
check(
  /^#[0-9a-f]{6}$/i.test(messiLook.skin) &&
    /^#[0-9a-f]{6}$/i.test(messiLook.hair) &&
    messiLook.height >= 0.98 &&
    messiLook.height <= 1.06,
  'generated faces get valid colours and a human build'
);

const mood = (overrides: Partial<ExpressionContext>): ExpressionContext => ({
  phase: 'playing',
  side: 'home',
  homeGoals: 0,
  awayGoals: 0,
  goalSide: null,
  booked: false,
  controlled: false,
  ...overrides
});
check(
  expressionFor(mood({ phase: 'goal', goalSide: 'home', homeGoals: 1 })) === 'happy',
  'the scoring side smiles during a goal'
);
check(
  expressionFor(mood({ phase: 'goal', goalSide: 'home', side: 'away', homeGoals: 1 })) === 'sad',
  'the conceding side looks dejected'
);
check(
  expressionFor(mood({ phase: 'fulltime', side: 'away', homeGoals: 2 })) === 'sad',
  'the losing side is downcast at full time'
);
check(expressionFor(mood({ booked: true })) === 'angry', 'a booked player glares');
check(
  expressionFor(mood({ controlled: true })) === 'focused',
  'the controlled player looks focused'
);
check(expressionFor(mood({})) === 'neutral', 'everyone else keeps a calm match face');

console.log('\nSave and resume');
SaveManager.saveTournament(base);
const restored = SaveManager.getTournament();
check(restored !== null, 'tournament reloads from storage');
check(restored?.playerTeamId === base.playerTeamId, 'player nation survives a reload');
check(
  restored?.fixtures.filter((f) => f.played).length === base.fixtures.filter((f) => f.played).length,
  'played fixtures survive a reload'
);
check(TournamentManager.create('ARG').matchday === 1, 'a fresh tournament starts on matchday 1');
SaveManager.clearTournament();
check(SaveManager.getTournament() === null, 'clearing the save removes the tournament');

SaveManager.saveCareer(career);
const restoredCareer = SaveManager.getCareer();
check(restoredCareer?.teamId === 'BRA', 'career reloads from storage');
check(
  restoredCareer?.championId === career.championId,
  'career champion survives a reload'
);
SaveManager.clearCareer();
check(SaveManager.getCareer() === null, 'clearing the save removes the career');

const settings = SaveManager.getSettings();
check(settings.cameraAngle === 'sideline', 'sideline is the default camera angle');
check(settings.cameraZoom === 0.75, 'the match opens with the tighter camera');
// Older builds auto-saved the old follow default; that must not pin players there.
localWindow.localStorage.setItem(
  'wc26.settings.v1',
  JSON.stringify({
    sound: true,
    halfSeconds: 120,
    cameraZoom: 0.55,
    cameraAngle: 'follow',
    quality: 'high'
  })
);
check(
  SaveManager.getSettings().cameraAngle === 'sideline',
  'an angle nobody picked follows the new default'
);
check(
  SaveManager.getSettings().cameraZoom === 0.75,
  'a zoom nobody picked follows the new default'
);
SaveManager.saveSettings({
  ...settings,
  sound: false,
  halfSeconds: 60,
  cameraZoom: 0.3,
  cameraZoomChosen: true,
  cameraAngle: 'follow',
  cameraAngleChosen: true
});
check(SaveManager.getSettings().cameraAngle === 'follow', 'a picked camera angle overrides the default');
SaveManager.saveSettings({
  ...settings,
  sound: false,
  halfSeconds: 60,
  cameraZoom: 0.3,
  cameraZoomChosen: true,
  cameraAngle: 'sideline',
  cameraAngleChosen: true
});
const reloaded = SaveManager.getSettings();
check(reloaded.sound === false && reloaded.halfSeconds === 60, 'settings persist');
check(reloaded.cameraZoom === 0.3, 'camera zoom preference persists');
check(reloaded.cameraAngle === 'sideline', 'camera angle preference persists');
check(reloaded.quality === 'high', 'graphics quality falls back to a valid default');

// Touch control size: round-trips when chosen, and clamps junk in old saves.
SaveManager.saveSettings({ ...reloaded, controlScale: 1.15 });
check(SaveManager.getSettings().controlScale === 1.15, 'touch control size persists');

window.localStorage.setItem(
  'wc26.settings.v1',
  JSON.stringify({ ...reloaded, controlScale: 9 })
);
check(SaveManager.getSettings().controlScale === 1.25, 'an oversized control scale clamps to the maximum');
window.localStorage.setItem(
  'wc26.settings.v1',
  JSON.stringify({ ...reloaded, controlScale: 0.1 })
);
check(SaveManager.getSettings().controlScale === 0.85, 'a tiny control scale clamps to the minimum');
SaveManager.saveSettings({ ...reloaded, controlScale: 1 });

// The third camera preset persists like the other two, and junk falls back.
SaveManager.saveSettings({ ...reloaded, cameraAngle: 'close', cameraAngleChosen: true });
check(SaveManager.getSettings().cameraAngle === 'close', 'the close camera preset persists');
window.localStorage.setItem(
  'wc26.settings.v1',
  JSON.stringify({ ...reloaded, cameraAngle: 'spaceship', cameraAngleChosen: true })
);
check(
  SaveManager.getSettings().cameraAngle === 'sideline',
  'an unknown camera angle falls back to the default'
);
SaveManager.saveSettings({ ...reloaded, cameraAngle: 'sideline', cameraAngleChosen: true });

// Ball curve: a struck ball with spin must bend off a straight line ...
const curl = new MatchSimulation({
  home: getTeam('ESP'),
  away: getTeam('GER'),
  userSide: 'home',
  halfSeconds: 600
});
curl.phase = 'playing';
for (const player of curl.players) {
  player.pos = { x: -40, z: -30 };
  player.vel = { x: 0, z: 0 };
}
curl.ball.owner = null;
curl.ball.pos = { x: 0, y: 2.2, z: 0 };
curl.ball.vel = { x: 12, y: 3, z: 0 };
curl.ball.spin = 4;
for (let frame = 0; frame < 24; frame += 1) curl.update(1 / 60);
check(curl.ball.pos.z > 0.18, 'a spinning strike bends off a straight line');

// ... and a curling shot still resolves inside the goal rather than sailing
// away from the physics.
const curlingShot = new MatchSimulation({
  home: getTeam('ESP'),
  away: getTeam('GER'),
  userSide: 'home',
  halfSeconds: 600
});
curlingShot.phase = 'playing';
for (const player of curlingShot.players) {
  player.pos = { x: player.side === 'away' ? 10 : -30, z: -30 };
  player.vel = { x: 0, z: 0 };
}
curlingShot.ball.owner = null;
curlingShot.ball.pos = { x: 35, y: 0.6, z: 0 };
curlingShot.ball.vel = { x: 25, y: 3.2, z: 1.2 };
curlingShot.ball.spin = 2.5;
for (let frame = 0; frame < 90 && curlingShot.phase !== 'goal'; frame += 1) {
  curlingShot.update(1 / 60);
}
check(curlingShot.phase === 'goal', 'a curling shot still finds the goal');

// Shots off the frame register for the net animation and rebound.
const woodwork = new MatchSimulation({
  home: getTeam('ESP'),
  away: getTeam('GER'),
  userSide: 'home',
  halfSeconds: 600
});
woodwork.phase = 'playing';
for (const player of woodwork.players) {
  player.pos = { x: -30, z: -30 };
  player.vel = { x: 0, z: 0 };
}
woodwork.ball.owner = null;
woodwork.ball.pos = { x: 51.4, y: 1, z: FIELD.goalHalfWidth + 0.12 };
woodwork.ball.vel = { x: 16, y: 0, z: 0 };
for (let frame = 0; frame < 8; frame += 1) woodwork.update(1 / 60);
check(woodwork.frameHitAt >= 0 && woodwork.frameHitPos !== null, 'a shot off the post is recorded');
check(woodwork.ball.vel.x < 0, 'the frame rebounds the ball');
check(
  woodwork.highlights.some((highlight) => highlight.kind === 'woodwork'),
  'a shot off the frame joins the highlight reel'
);

// Header jump trigger: high ball, within reach.
check(
  shouldJump(2.2, 0.8) && !shouldJump(1.2, 0.8) && !shouldJump(2.2, 3),
  'a header jump needs a high ball within reach'
);

// The net ripple moves near the impact, travels, and is gone afterwards.
check(
  netRippleOffset(0.2, 0.5, 0.4) !== 0 && netRippleOffset(0.2, 8, 0.4) === 0,
  'the net only ripples around the impact'
);
check(
  netRippleOffset(0.15, 0.5, 0.4) !== netRippleOffset(0.55, 0.5, 0.4),
  'the ripple travels as it settles'
);
check(
  netRippleOffset(NET_RIPPLE_DURATION + 0.1, 0.5, 0.4) === 0,
  'the net is back at rest once the ripple ends'
);

console.log('\nCrowd life');
const maxLift = (energy: number) => {
  let peak = 0;
  for (let time = 0; time < 6; time += 0.05) {
    peak = Math.max(peak, Math.abs(crowdMotion(time, 0.3, energy).lift));
  }
  return peak;
};
check(
  crowdMotion(1.2, 0.4, 0).lift !== crowdMotion(1.7, 0.4, 0).lift,
  'the stand bobs as the match clock runs'
);
check(
  crowdMotion(2.5, 0.4, 0).lift === crowdMotion(2.5, 0.4, 0).lift,
  'a frozen clock holds the crowd still'
);
check(
  Math.abs(crowdMotion(0.9, 0.2, 0).lift) <= 0.051 &&
    Math.abs(crowdMotion(0.9, 0.2, 0).sway) <= 0.031,
  'ambient sway stays a small lean'
);
check(maxLift(1) > maxLift(0) * 2, 'a goal makes the stand bounce harder');
check(flagWave(0, 3, 0.2) === 0, 'a flag stays pinned to its pole');
check(
  flagWave(0.8, 3, 0.2) !== flagWave(0.8, 3.4, 0.2),
  'flags wave as the match clock runs'
);
check(Math.abs(flagWave(1, 3, 0.2)) <= 0.22, 'the flag wave stays inside the cloth');

console.log('\nBreak presentation');
const breakGame = new MatchSimulation({
  home: getTeam('ESP'),
  away: getTeam('GER'),
  userSide: 'home',
  halfSeconds: 2
});
let atBreak = false;
for (let frame = 0; frame < 500 && !atBreak; frame += 1) {
  breakGame.update(1 / 60);
  atBreak = breakGame.phase === 'halftime';
}
const breakSnapshot = breakGame.snapshot();
check(atBreak && breakGame.half === 2, 'the first half ends in a half-time break');
check(
  breakSnapshot.phase === 'halftime' && breakSnapshot.clock === '45:00',
  'the half-time card reads 45:00 with the break phase'
);
const frozenPlayers = breakGame.players.map((player) => ({ x: player.pos.x, z: player.pos.z }));
const frozenBall = { ...breakGame.ball.pos };
for (let frame = 0; frame < 120; frame += 1) breakGame.update(1 / 60);
check(breakGame.phase === 'halftime', 'play stays stopped through the half-time card');
check(
  breakGame.players.every(
    (player, index) =>
      player.pos.x === frozenPlayers[index].x && player.pos.z === frozenPlayers[index].z
  ) && breakGame.ball.pos.x === frozenBall.x,
  'nobody moves while the break is up'
);
for (let frame = 0; frame < 300; frame += 1) breakGame.update(1 / 60);
check(
  breakGame.phase !== 'halftime' && breakGame.half === 2,
  'the second half kicks off after the break'
);

console.log('\nHighlights');
const reel = new MatchSimulation({
  home: getTeam('ESP'),
  away: getTeam('GER'),
  userSide: 'home',
  halfSeconds: 600
});
check(reel.highlights.length === 0, 'a fresh match starts with an empty highlight reel');
for (let frame = 0; frame < 100; frame += 1) reel.update(1 / 60);
const parkAndScore = () => {
  reel.phase = 'playing';
  for (const player of reel.players) {
    player.pos = { x: player.side === 'home' ? -30 : 30, z: 32 };
    player.vel = { x: 0, z: 0 };
  }
  reel.ball.owner = null;
  reel.ball.pos = { x: FIELD.halfLength - 2, y: 0.3, z: 0 };
  reel.ball.vel = { x: 24, y: 0, z: 0 };
  for (let frame = 0; frame < 30 && reel.phase !== 'goal'; frame += 1) reel.update(1 / 60);
};
parkAndScore();
check(
  reel.homeGoals === 1 && reel.highlights.filter((highlight) => highlight.kind === 'goal').length === 1,
  'the first goal joins the highlight reel'
);
for (let frame = 0; frame < 260; frame += 1) reel.update(1 / 60);
parkAndScore();
check(
  reel.homeGoals === 2 &&
    reel.highlights.filter((highlight) => highlight.kind === 'goal').length === 2,
  'two goals in one match both make the reel'
);
check(
  reel.highlights.every((highlight) => Number.isFinite(highlight.minute) && highlight.minute >= 0),
  'every highlight carries its match minute'
);
check(
  reel.highlights[reel.highlights.length - 1].detail.includes('2'),
  'the reel keeps the score each moment left'
);
const nextMatch = new MatchSimulation({
  home: getTeam('ESP'),
  away: getTeam('GER'),
  userSide: 'home',
  halfSeconds: 600
});
check(nextMatch.highlights.length === 0, 'the next match starts with a clean reel');

// A keeper save is a highlight too: shoot until one is held.
const saveReel = new MatchSimulation({
  home: getTeam('BRA'),
  away: getTeam('ARG'),
  userSide: 'home',
  halfSeconds: 600
});
const saveKeeper = saveReel.players.find((player) => player.isGK && player.side === 'away');
let keptOut = false;
for (let attempt = 0; attempt < 40 && !keptOut; attempt += 1) {
  saveReel.phase = 'playing';
  for (const player of saveReel.players) {
    if (player.isGK) continue;
    player.pos = { x: player.side === 'home' ? -40 : 40, z: 30 };
    player.vel = { x: 0, z: 0 };
  }
  saveReel.ball.owner = null;
  saveReel.ball.pos = { x: FIELD.halfLength - 9, y: 0.5, z: 0 };
  saveReel.ball.vel = { x: 24, y: 0.4, z: 0 };
  for (let frame = 0; frame < 30; frame += 1) {
    // Keep the keeper in the shot's path: the engine's own save test does the rest.
    if (saveKeeper) {
      saveKeeper.pos = { x: FIELD.halfLength - 1.6, z: 0 };
      saveKeeper.vel = { x: 0, z: 0 };
    }
    saveReel.update(1 / 60);
    if (saveReel.saves.away > 0) break;
  }
  keptOut = saveReel.saves.away > 0;
}
check(
  keptOut && saveReel.highlights.some((highlight) => highlight.kind === 'save'),
  'a goalkeeper save joins the highlight reel'
);

console.log('\nHighlight replays');
const goalMoment = reel.highlights.filter((highlight) => highlight.kind === 'goal').pop();
const goalReplay = goalMoment?.replay ?? null;
check(goalReplay !== null, 'a goal carries a recorded replay');
check(
  goalReplay !== null &&
    goalReplay.frames.length >= 10 &&
    goalReplay.frames.every((frame) => frame.pose.length === reel.players.length * 7),
  'the replay records every player, frame by frame'
);
check(
  goalReplay !== null && goalReplay.moment > 0.3,
  'the replay keeps a run-up before the moment'
);

reel.phase = 'fulltime';
const openingFrame = goalReplay?.frames[0] ?? null;
const canReplay = goalMoment !== undefined && reel.startReplay(goalMoment);
check(canReplay, 'a recorded goal can be replayed');
check(reel.replaying && reel.phase === 'goal', 'the replay takes over the pitch');
check(
  openingFrame !== null &&
    Math.abs(reel.ball.pos.x - openingFrame.ball.x) < 0.001 &&
    Math.abs(reel.ball.pos.z - openingFrame.ball.z) < 0.001 &&
    Math.abs(reel.players[0].pos.x - openingFrame.pose[0]) < 0.001,
  'the first replay frame lands on the recorded pose'
);
reel.update(1 / 60);
check(reel.replayTime > 0, 'the replay runs on its own clock');
let replaySteps = 0;
while (reel.replaying && replaySteps < 1200) {
  reel.update(1 / 60);
  replaySteps += 1;
}
check(!reel.replaying && replaySteps > 30, 'the replay plays out and ends by itself');
check(reel.phase === 'fulltime', 'the pitch returns to full time after the replay');
check(
  !reel.startReplay({ kind: 'save', minute: 1, side: 'away', title: 'No recording', detail: '' }),
  'a moment with no recording cannot be replayed'
);

// A clip must not carry the interval: the recorder restarts at half-time, so
// a save early in the second half replays only second-half action.
const halfReel = new MatchSimulation({
  home: getTeam('BRA'),
  away: getTeam('ARG'),
  userSide: 'home',
  halfSeconds: 2
});
for (let frame = 0; frame < 420 && halfReel.phase !== 'halftime'; frame += 1) {
  halfReel.update(1 / 60);
}
for (let frame = 0; frame < 600 && halfReel.phase !== 'playing'; frame += 1) {
  halfReel.update(1 / 60);
}
const halfKeeper = halfReel.players.find((player) => player.isGK && player.side === 'away');
for (let attempt = 0; attempt < 30 && halfReel.saves.away === 0; attempt += 1) {
  halfReel.phase = 'playing';
  for (const player of halfReel.players) {
    if (player.isGK) continue;
    player.pos = { x: player.side === 'home' ? -40 : 40, z: 30 };
    player.vel = { x: 0, z: 0 };
  }
  halfReel.ball.owner = null;
  halfReel.ball.pos = { x: FIELD.halfLength - 9, y: 0.5, z: 0 };
  halfReel.ball.vel = { x: 24, y: 0.4, z: 0 };
  for (let frame = 0; frame < 30 && halfReel.saves.away === 0; frame += 1) {
    if (halfKeeper) {
      halfKeeper.pos = { x: FIELD.halfLength - 1.6, z: 0 };
      halfKeeper.vel = { x: 0, z: 0 };
    }
    halfReel.update(1 / 60);
  }
}
const secondHalfSave = halfReel.highlights.find((highlight) => highlight.kind === 'save');
const secondHalfFrames = secondHalfSave?.replay?.frames ?? [];
check(
  halfReel.half === 2 && secondHalfFrames.length > 2,
  'a second-half save still records its replay'
);
check(
  secondHalfFrames.every(
    (frame, index) => index === 0 || frame.time - secondHalfFrames[index - 1].time < 0.3
  ),
  'a replay never carries the half-time interval'
);

console.log(`\n${passes} passed, ${failures} failed\n`);
if (failures > 0) {
  process.exitCode = 1;
}
