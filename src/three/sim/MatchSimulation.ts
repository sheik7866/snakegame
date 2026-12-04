import { lineupFromNumbers, squadFor, type SquadPlayer } from '../../data/squads';
import type { MatchGoal, MatchResult, Side, Team } from '../../types';

/**
 * MatchSimulation — the 3D match engine.
 *
 * Everything is simulated on the XZ plane in metres (x = goal to goal,
 * z = touchline to touchline, y = height). It owns all 22 players, the ball,
 * the clock, the score and the restarts; the React Three Fiber scene only
 * reads this state to draw it.
 *
 * It imports nothing from three.js so it can run headless in the test suite.
 */

export type SimPhase = 'kickoff' | 'playing' | 'goal' | 'restart' | 'halftime' | 'fulltime';
export type PlayerRole = 'GK' | 'DEF' | 'MID' | 'FWD';
export type Action = 'pass' | 'shoot' | 'tackle' | 'switch';
export type SimEventType = 'kick' | 'pass' | 'goal' | 'save' | 'whistle' | 'tackle' | 'card';
export type RestartKind = 'throw' | 'corner' | 'goalkick' | 'freekick' | 'penalty';
export type CardType = 'yellow' | 'red';

/** A permanent change of shirt during the match, kept for the pause panel. */
export interface Substitution {
  side: Side;
  minute: number;
  outNumber: number;
  outName: string;
  inNumber: number;
  inName: string;
}

export type HighlightKind = 'goal' | 'save' | 'woodwork';

/**
 * One recorded pose from the match, so a highlight can be played back over the
 * pitch instead of restaged. Instance data only: nothing here is persisted.
 */
export interface ReplayFrame {
  /** Match clock in seconds when the frame was taken. */
  time: number;
  ball: { x: number; y: number; z: number; vx: number; vy: number; vz: number };
  /** x, z, facing, velocity x, velocity z, kickAt, saveAt per player. */
  pose: Float32Array;
}

/** The recorded run-up to a highlight, plus a little of what followed it. */
export interface ReplayClip {
  frames: ReplayFrame[];
  /** Seconds from the first frame to the recorded moment. */
  moment: number;
}

/** A moment worth replaying, collected from the match as it is played. */
export interface MatchHighlight {
  kind: HighlightKind;
  minute: number;
  side: Side;
  /** The scorer, keeper or piece of woodwork the moment belongs to. */
  title: string;
  /** One line of context: the score it left, or the shot it denied. */
  detail: string;
  /** The recorded action around the moment, played back by the report. */
  replay?: ReplayClip;
}

/** Where the pitch was when a replay took it over, so it can be put back. */
interface ReplayRestore {
  phase: SimPhase;
  simTime: number;
  ball: {
    pos: { x: number; y: number; z: number };
    vel: { x: number; y: number; z: number };
    spin: number;
    owner: number | null;
    lastTouch: Side | null;
    lastTouchId: number | null;
  };
  players: {
    pos: Vec2;
    vel: Vec2;
    facing: number;
    kickAt: number;
    saveAt: number;
    tackleAt: number;
  }[];
}

/** A booking, kept in order so the HUD can flash it and the stats can total it. */
export interface SimCard {
  side: Side;
  number: number;
  name: string;
  type: CardType;
  reason: string;
  minute: number;
}

export const FIELD = {
  halfLength: 52.5,
  halfWidth: 34,
  goalHalfWidth: 3.66,
  goalHeight: 2.44,
  boxDepth: 16.5,
  boxHalfWidth: 20.16,
  goalAreaDepth: 5.5,
  goalAreaHalfWidth: 9.16,
  centreCircle: 9.15,
  ballRadius: 0.22
};

/** Five changes per side, as at the 2026 World Cup. */
export const MAX_SUBSTITUTIONS = 5;

/** Replay recorder: ten poses a second and four seconds of run-up. */
const REPLAY_INTERVAL = 0.1;
const REPLAY_FRAMES = 40;
const REPLAY_MIN_FRAMES = 8;
const REPLAY_POSTROLL = 2.2;
/** x, z, facing, velocity x, velocity z, kickAt, saveAt per player. */
const REPLAY_STRIDE = 7;

/** Driving a man further than this from the ball hides the switch hint. */
const SWITCH_HINT_FAR = 12;

export interface Vec2 {
  x: number;
  z: number;
}

export interface SimPlayer {
  id: number;
  side: Side;
  role: PlayerRole;
  number: number;
  name: string;
  isGK: boolean;
  /** Formation slot in metres, used as the off-ball reference position. */
  home: Vec2;
  pos: Vec2;
  vel: Vec2;
  /** Radians; atan2(x, z) so a model built facing +z lines up with rotation.y. */
  facing: number;
  stamina: number;
  tackleAt: number;
  /** Sim time of the last struck ball, for the kick animation. */
  kickAt: number;
  /** Sim time of the last goalkeeper save, for the dive animation. */
  saveAt: number;
  /** Yellow cards shown in this match; the second one is a red. */
  yellow: number;
  /** Sent off in this match and off the pitch. */
  sentOff: boolean;
  /** Banned before kick off by a career suspension. */
  suspended: boolean;
}

/** A booked or banned player takes no further part in the match. */
export const isUnavailable = (player: SimPlayer): boolean => player.sentOff || player.suspended;

export interface SimBall {
  pos: { x: number; y: number; z: number };
  vel: { x: number; y: number; z: number };
  /** Sideways acceleration from the strike: the Magnus bend of a curling ball. */
  spin: number;
  owner: number | null;
  lastTouch: Side | null;
  /** Id of the last player to touch the ball, used to name the scorer. */
  lastTouchId: number | null;
}

export interface SimInput {
  forward: number;
  right: number;
  sprint: boolean;
}

export interface SimSnapshot {
  homeGoals: number;
  awayGoals: number;
  clock: string;
  minute: number;
  half: 1 | 2;
  phase: SimPhase;
  message: string;
  possession: number;
  shotsHome: number;
  shotsAway: number;
  controlledNumber: number;
  controlledName: string;
  controlledSide: Side;
  ballOwnerSide: Side | null;
  homeYellows: number;
  awayYellows: number;
  homeReds: number;
  awayReds: number;
  /** Players still on the pitch (11, or fewer after a red card or a ban). */
  homeMen: number;
  awayMen: number;
}

export interface SimOptions {
  home: Team;
  away: Team;
  userSide: Side;
  halfSeconds?: number;
  practice?: boolean;
  /** Career bans: this many outfield players start off the pitch. */
  homeSuspended?: number;
  awaySuspended?: number;
  /** Shirt numbers of the saved starting XI for each side. */
  homeLineup?: number[];
  awayLineup?: number[];
  onFinish?: (result: MatchResult) => void;
}

const FORMATION: { role: PlayerRole; x: number; z: number }[] = [
  { role: 'GK', x: 0.04, z: 0.5 },
  { role: 'DEF', x: 0.21, z: 0.14 },
  { role: 'DEF', x: 0.17, z: 0.37 },
  { role: 'DEF', x: 0.17, z: 0.63 },
  { role: 'DEF', x: 0.21, z: 0.86 },
  { role: 'MID', x: 0.4, z: 0.26 },
  { role: 'MID', x: 0.36, z: 0.5 },
  { role: 'MID', x: 0.4, z: 0.74 },
  { role: 'FWD', x: 0.63, z: 0.17 },
  { role: 'FWD', x: 0.68, z: 0.5 },
  { role: 'FWD', x: 0.63, z: 0.83 }
];

const NUMBERS = [1, 2, 4, 5, 3, 6, 8, 10, 7, 9, 11];

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

const dist2 = (a: Vec2, b: Vec2): number => Math.hypot(a.x - b.x, a.z - b.z);

const attackDir = (side: Side): number => (side === 'home' ? 1 : -1);

/** The penalty spot is 11 m from the middle of the goal line. */
export const penaltySpotFor = (side: Side): Vec2 => ({
  x: attackDir(side) * (FIELD.halfLength - 11),
  z: 0
});

/**
 * Offside position, measured as progress towards the goal being attacked:
 * the attacker must be in the opposition half, ahead of the ball and beyond
 * the second-last defender.
 */
export const isOffsidePosition = (
  progress: number,
  ballProgress: number,
  secondLastDefender: number
): boolean =>
  progress > 0.2 && progress > ballProgress + 0.2 && progress > secondLastDefender + 0.2;

/** Offside line: the second-most advanced defender, counting the goalkeeper. */
export const secondLastDefenderProgress = (progress: number[]): number => {
  const sorted = [...progress].sort((a, b) => b - a);
  return sorted[1] ?? sorted[0] ?? -Infinity;
};

/** Angle from a direction vector, matching rotation.y for a model facing +z. */
const angleOf = (x: number, z: number): number => Math.atan2(x, z);

export class MatchSimulation {
  readonly home: Team;
  readonly away: Team;
  readonly userSide: Side;
  readonly practice: boolean;

  readonly players: SimPlayer[] = [];
  readonly ball: SimBall = {
    pos: { x: 0, y: 0.12, z: 0 },
    vel: { x: 0, y: 0, z: 0 },
    spin: 0,
    owner: null,
    lastTouch: 'home',
    lastTouchId: null
  };
  readonly input: SimInput = { forward: 0, right: 0, sprint: false };

  phase: SimPhase = 'kickoff';
  message = 'Kick off';
  /** Sim time of the last shot into the woodwork, and where it struck. */
  frameHitAt = -1;
  frameHitPos: { x: number; y: number; z: number } | null = null;
  half: 1 | 2 = 1;
  homeGoals = 0;
  awayGoals = 0;
  controlledId = 0;
  paused = false;
  /** UI bookkeeping: last control id the scene has drawn a marker for. */
  lastReportedControl = -1;
  /** When control last changed hands, so auto-switching cannot flicker. */
  private controlledSince = -Infinity;
  /** A kick pressed a moment before winning the ball, fired on contact. */
  private queuedAction: { action: Action; at: number } | null = null;
  /** Short closing-down burst after the user presses defend. */
  private pressUntil = 0;
  private pressTarget: number | null = null;
  private pressAttempted = false;
  private pressReadyAt = 0;
  /** Debounce for the manual change-player button. */
  private switchReadyAt = 0;
  /** When the player was last switched by hand, so presses chain into a cycle. */
  private switchCursorAt = -Infinity;
  /**
   * The ball's owner when control was last taken by hand: `undefined` when no
   * manual pick is standing, `null` while the ball was loose. The automatic
   * pick stands down until the ball changes hands, so the change button means
   * "this man" rather than "this man until the engine disagrees".
   */
  private manualHoldOwner: number | null | undefined = undefined;

  private readonly halfSeconds: number;
  private readonly onFinish?: (result: MatchResult) => void;
  private readonly events: SimEventType[] = [];
  private elapsed = 0;
  private phaseTimer = 1.4;
  private accumulator = 0;
  private simTime = 0;
  private finished = false;
  private restartInfo: { side: Side; spot: Vec2; kind: RestartKind } | null = null;
  /** Teammates who were in an offside position when the last pass was played. */
  private offsideWatch: { side: Side; ids: number[] } | null = null;
  /** The mate a pass is heading for, so he attacks the ball instead of holding shape. */
  private passAim: { id: number; point: Vec2; until: number } | null = null;
  private offsideLockUntil = 0;
  private kickoffTaker: number | null = null;
  private firstKickoff: Side = 'home';
  private readonly touchLock = new Map<number, number>();
  /** The ball has just been struck: nobody can trap it until it clears the boot. */
  private pickupLockUntil = 0;
  private readonly gkSaveAt = new Map<number, number>();
  /** When a keeper picked the ball up, so he cannot hold it forever. */
  private readonly gkHoldSince = new Map<number, number>();
  private readonly possessionTime: Record<Side, number> = { home: 0, away: 0 };
  private readonly shots: Record<Side, number> = { home: 0, away: 0 };
  readonly saves: Record<Side, number> = { home: 0, away: 0 };
  /** Every card shown, oldest first. */
  readonly cards: SimCard[] = [];
  /** Every goal, oldest first, credited to the player who put it in. */
  readonly goals: MatchGoal[] = [];
  /**
   * The match's highlight reel, oldest first. Instance state on purpose: a new
   * simulation (and so a new match) starts with an empty list.
   */
  readonly highlights: MatchHighlight[] = [];
  /** Rolling poses of the last few seconds, so a highlight can be recorded. */
  private replayBuffer: ReplayFrame[] = [];
  private replayAccum = 0;
  /** The highlight still collecting its aftermath, if any. */
  private openReplay: { clip: ReplayClip; until: number } | null = null;
  private activeReplay: ReplayClip | null = null;
  private replayAt = 0;
  private replayRestore: ReplayRestore | null = null;
  /** Every substitution made, oldest first. */
  readonly substitutions: Substitution[] = [];
  /** Bumped when a shirt changes hands so the scene rebuilds that player's look. */
  squadVersion = 0;
  private readonly cardQueue: SimCard[] = [];
  private readonly cardTally: Record<Side, { yellow: number; red: number }> = {
    home: { yellow: 0, red: 0 },
    away: { yellow: 0, red: 0 }
  };
  private nearestRank: Record<Side, number[]> = { home: [], away: [] };
  private readonly squadPlayers: Record<Side, SquadPlayer[]>;
  /** Shirt numbers already used, so nobody who has played can come back on. */
  private readonly usedNumbers: Record<Side, Set<number>> = {
    home: new Set<number>(),
    away: new Set<number>()
  };
  private readonly subsUsed: Record<Side, number> = { home: 0, away: 0 };

  constructor(options: SimOptions) {
    this.home = options.home;
    this.away = options.away;
    this.userSide = options.userSide;
    this.practice = options.practice ?? false;
    this.halfSeconds = options.halfSeconds ?? 120;
    this.onFinish = options.onFinish;

    this.squadPlayers = {
      home: squadFor(this.home.id),
      away: squadFor(this.away.id)
    };

    let id = 0;
    const elevens = {
      home: lineupFromNumbers(this.home.id, options.homeLineup),
      away: lineupFromNumbers(this.away.id, options.awayLineup)
    };
    for (const side of ['home', 'away'] as Side[]) {
      elevens[side].forEach((player) => this.usedNumbers[side].add(player.number));
    }
    for (const side of ['home', 'away'] as Side[]) {
      FORMATION.forEach((slot, index) => {
        const starter = elevens[side][index];
        const number = starter?.number ?? NUMBERS[index];
        // Home attacks +x; the away team is the mirror image of the same shape.
        const direction = side === 'home' ? 1 : -1;
        const home = {
          x: direction * (-FIELD.halfLength + slot.x * FIELD.halfLength * 2),
          z: -FIELD.halfWidth + slot.z * FIELD.halfWidth * 2
        };
        this.players.push({
          id,
          side,
          role: slot.role,
          number,
          name:
            starter?.name ??
            `${side === 'home' ? this.home.code : this.away.code} #${number}`,
          isGK: slot.role === 'GK',
          home,
          pos: { ...home },
          vel: { x: 0, z: 0 },
          facing: side === 'home' ? Math.PI / 2 : -Math.PI / 2,
          stamina: 1,
          tackleAt: 0,
          kickAt: 0,
          saveAt: 0,
          yellow: 0,
          sentOff: false,
          suspended: false
        });
        id += 1;
      });
    }

    this.applySuspensions('home', options.homeSuspended ?? 0);
    this.applySuspensions('away', options.awaySuspended ?? 0);

    this.controlledId = this.pickControlled();
    this.placeForKickoff('home');
    this.message = 'Kick off';
  }

  /* ───────────────────────────── public API ───────────────────────────── */

  update(dt: number): void {
    // A replay runs its recorded frames through the pitch and has its own
    // close button, so it keeps running even if the match was paused.
    if (this.activeReplay) {
      this.advanceReplay(dt);
      return;
    }
    if (this.paused) return;
    const step = 1 / 120;
    // Absorb up to half a second of frame time. On a slow device the match
    // must still keep real time rather than crawling along at the frame rate.
    this.accumulator = Math.min(this.accumulator + Math.max(0, dt), 0.5);
    let guard = 0;
    while (this.accumulator >= step && guard < 60) {
      this.step(step);
      this.accumulator -= step;
      guard += 1;
    }
  }

  press(action: Action): void {
    if (this.paused) return;
    if (action === 'switch') {
      this.switchControl();
      return;
    }
    const owner = this.ballOwner();
    if (action === 'tackle') {
      if (owner && owner.side !== this.userSide && !owner.isGK) this.startPress(owner);
      else this.attemptTackle(this.userControlled());
      return;
    }
    if (!owner || owner.side !== this.userSide) {
      // Keep a pass or shot for a moment so a press just before the ball
      // arrives still counts when it does.
      this.queuedAction = { action, at: this.simTime };
      return;
    }
    if (action === 'pass') this.pass(owner);
    else this.shoot(owner);
  }

  /**
   * Hand control to a teammate on demand. The automatic switch deliberately
   * holds the man you are driving, so this is how you take the man you want.
   * Repeated presses walk the team in order of how close they are to the ball
   * — nearest first, then each one after him — and the cycle starts over from
   * the nearest once you stop pressing.
   */
  nextSwitchTarget(): SimPlayer | null {
    if (this.phase !== 'playing') return null;
    const owner = this.ballOwner();
    // No changing players while you are the one carrying the ball.
    if (owner && owner.id === this.controlledId) return null;
    const order = this.players
      .filter((player) => player.side === this.userSide && !player.isGK && !isUnavailable(player))
      .sort((a, b) => dist2(a.pos, this.ball.pos) - dist2(b.pos, this.ball.pos));
    if (order.length < 2) return null;
    // A press after a pause takes the nearest man, unless that is already you,
    // in which case it moves on down the list so the button always does
    // something. Presses in quick succession keep walking that order.
    const chaining = this.simTime - this.switchCursorAt < 1.2;
    const at = order.findIndex((player) => player.id === this.controlledId);
    const next = !chaining && at !== 0 ? order[0] : order[at + 1 < order.length ? at + 1 : 0];
    return next.id === this.controlledId ? null : next;
  }

  /**
   * The man the scene should draw the switch hint on. That is normally the
   * button's target, but nothing while you are driving a man well off the
   * ball: the hint is noise when you are deliberately chasing elsewhere.
   * Hiding it never changes what the button itself does.
   */
  switchHintTarget(): SimPlayer | null {
    const current = this.userControlled();
    if (current && dist2(current.pos, this.ball.pos) > SWITCH_HINT_FAR) return null;
    return this.nextSwitchTarget();
  }

  private switchControl(): void {
    if (this.simTime < this.switchReadyAt) return;
    const next = this.nextSwitchTarget();
    if (!next) return;
    this.setControlled(next.id);
    this.switchCursorAt = this.simTime;
    // The pick stands until the ball changes hands, so the player keeps the man
    // he asked for instead of losing him to the automatic switch.
    this.manualHoldOwner = this.ball.owner;
    this.switchReadyAt = this.simTime + 0.3;
  }

  /** Drop held stick and button state, e.g. when the match pauses or loses focus. */
  clearInput(): void {
    this.input.forward = 0;
    this.input.right = 0;
    this.input.sprint = false;
    this.queuedAction = null;
    this.endPress();
  }

  /** The players on this side's bench who have not been used yet. */
  bench(side: Side): SquadPlayer[] {
    return this.squadPlayers[side].filter(
      (player) => !this.usedNumbers[side].has(player.number)
    );
  }

  subsLeft(side: Side): number {
    return Math.max(0, MAX_SUBSTITUTIONS - this.subsUsed[side]);
  }

  /**
   * Send a bench player on for a shirt that is still on the pitch. Keepers only
   * replace keepers, an unused bench player can come on, and nobody who has
   * already played can come back. Returns the record, or null if refused.
   */
  substitute(side: Side, outNumber: number, inNumber: number): Substitution | null {
    if (this.subsUsed[side] >= MAX_SUBSTITUTIONS) return null;
    const out = this.players.find(
      (player) => player.side === side && player.number === outNumber
    );
    const incoming = this.squadPlayers[side].find((player) => player.number === inNumber);
    if (!out || !incoming || isUnavailable(out)) return null;
    if (this.usedNumbers[side].has(incoming.number)) return null;
    if (out.isGK !== (incoming.role === 'GK')) return null;

    const outName = out.name;
    this.usedNumbers[side].add(incoming.number);
    out.number = incoming.number;
    out.name = incoming.name;
    out.role = incoming.role;
    out.isGK = incoming.role === 'GK';
    out.yellow = 0;
    out.tackleAt = 0;
    out.kickAt = 0;
    out.saveAt = 0;
    out.stamina = 1;
    this.subsUsed[side] += 1;

    const record: Substitution = {
      side,
      minute: this.minute(),
      outNumber,
      outName,
      inNumber: incoming.number,
      inName: incoming.name
    };
    this.substitutions.push(record);
    this.squadVersion += 1;
    return record;
  }

  /** Match clock in seconds, for animations keyed off recent actions. */
  get now(): number {
    return this.simTime;
  }

  /** True while a recorded highlight is being played over the pitch. */
  get replaying(): boolean {
    return this.activeReplay !== null;
  }

  /** Seconds into the replay clip, for the report's progress bar. */
  get replayTime(): number {
    return this.replayAt;
  }

  /** The clip on screen, or null in normal play. */
  get replay(): ReplayClip | null {
    return this.activeReplay;
  }

  /**
   * Play a recorded highlight back through the pitch, framed by the goal
   * celebration camera. Returns false if the moment was not recorded.
   */
  startReplay(highlight: MatchHighlight): boolean {
    const clip = highlight.replay;
    if (!clip || clip.frames.length < 2) return false;
    if (this.activeReplay) this.stopReplay();
    this.replayRestore = {
      phase: this.phase,
      simTime: this.simTime,
      ball: {
        pos: { ...this.ball.pos },
        vel: { ...this.ball.vel },
        spin: this.ball.spin,
        owner: this.ball.owner,
        lastTouch: this.ball.lastTouch,
        lastTouchId: this.ball.lastTouchId
      },
      players: this.players.map((player) => ({
        pos: { ...player.pos },
        vel: { ...player.vel },
        facing: player.facing,
        kickAt: player.kickAt,
        saveAt: player.saveAt,
        tackleAt: player.tackleAt
      }))
    };
    this.activeReplay = clip;
    this.replayAt = 0;
    this.phase = 'goal';
    this.simTime = clip.frames[0].time;
    this.applyReplayPose(clip.frames[0], clip.frames[0], 0);
    return true;
  }

  /** Leave the replay and put the pitch back exactly as full time left it. */
  stopReplay(): void {
    const saved = this.replayRestore;
    this.activeReplay = null;
    this.replayAt = 0;
    this.replayRestore = null;
    if (!saved) return;
    this.phase = saved.phase;
    this.simTime = saved.simTime;
    this.ball.pos.x = saved.ball.pos.x;
    this.ball.pos.y = saved.ball.pos.y;
    this.ball.pos.z = saved.ball.pos.z;
    this.ball.vel.x = saved.ball.vel.x;
    this.ball.vel.y = saved.ball.vel.y;
    this.ball.vel.z = saved.ball.vel.z;
    this.ball.spin = saved.ball.spin;
    this.ball.owner = saved.ball.owner;
    this.ball.lastTouch = saved.ball.lastTouch;
    this.ball.lastTouchId = saved.ball.lastTouchId;
    saved.players.forEach((pose, index) => {
      const player = this.players[index];
      if (!player) return;
      player.pos.x = pose.pos.x;
      player.pos.z = pose.pos.z;
      player.vel.x = pose.vel.x;
      player.vel.z = pose.vel.z;
      player.facing = pose.facing;
      player.kickAt = pose.kickAt;
      player.saveAt = pose.saveAt;
      player.tackleAt = pose.tackleAt;
    });
  }

  drainEvents(): SimEventType[] {
    if (this.events.length === 0) return [];
    return this.events.splice(0, this.events.length);
  }

  /** Cards shown since the last call, for the HUD flash. */
  drainCards(): SimCard[] {
    if (this.cardQueue.length === 0) return [];
    return this.cardQueue.splice(0, this.cardQueue.length);
  }

  snapshot(): SimSnapshot {
    const owner = this.ballOwner();
    const controlled = this.players[this.controlledId] ?? this.players[0];
    const total = this.possessionTime.home + this.possessionTime.away;
    return {
      homeGoals: this.homeGoals,
      awayGoals: this.awayGoals,
      clock: this.practice ? 'Practice' : this.clockLabel(),
      minute: this.minute(),
      half: this.half,
      phase: this.phase,
      message: this.message,
      possession: total > 0 ? Math.round((this.possessionTime.home / total) * 100) : 50,
      shotsHome: this.shots.home,
      shotsAway: this.shots.away,
      controlledNumber: controlled?.number ?? 10,
      controlledName:
        controlled?.name ?? (controlled?.side === 'away' ? this.away.name : this.home.name),
      controlledSide: controlled?.side ?? this.userSide,
      ballOwnerSide: owner?.side ?? null,
      homeYellows: this.cardTally.home.yellow,
      awayYellows: this.cardTally.away.yellow,
      homeReds: this.cardTally.home.red,
      awayReds: this.cardTally.away.red,
      homeMen: this.menOnPitch('home'),
      awayMen: this.menOnPitch('away')
    };
  }

  /** Nearest player to a point, ignoring goalkeepers. */
  nearestOutfield(point: Vec2, side: Side): SimPlayer | null {
    let best: SimPlayer | null = null;
    let bestD = Infinity;
    for (const player of this.players) {
      if (player.side !== side || player.isGK || isUnavailable(player)) continue;
      const distance = dist2(player.pos, point);
      if (distance < bestD) {
        bestD = distance;
        best = player;
      }
    }
    return best;
  }

  /* ───────────────────────────── main step ───────────────────────────── */

  private step(dt: number): void {
    this.simTime += dt;
    this.recordReplay(dt);

    if (this.phase === 'fulltime') return;

    if (this.phase === 'halftime') {
      this.phaseTimer -= dt;
      if (this.phaseTimer <= 0) this.beginSecondHalf();
      return;
    }

    if (this.phase === 'goal') {
      this.phaseTimer -= dt;
      this.ball.vel.x *= 0.9;
      this.ball.vel.z *= 0.9;
      this.ball.vel.y = Math.max(0, this.ball.vel.y - 9.81 * dt);
      this.ball.pos.x += this.ball.vel.x * dt;
      this.ball.pos.z += this.ball.vel.z * dt;
      this.ball.pos.y = Math.max(0.12, this.ball.pos.y + this.ball.vel.y * dt);
      if (this.phaseTimer <= 0) {
        const conceding: Side = this.lastScorer === 'home' ? 'away' : 'home';
        this.placeForKickoff(conceding);
        this.phase = 'kickoff';
        this.phaseTimer = 1.1;
        this.message = 'Kick off';
      }
      return;
    }

    if (this.phase === 'kickoff') {
      this.phaseTimer -= dt;
      if (this.phaseTimer <= 0) {
        if (this.kickoffTaker !== null) {
          this.ball.owner = this.kickoffTaker;
          this.touchLock.set(this.kickoffTaker, this.simTime + 0.2);
        }
        this.phase = 'playing';
        this.message = '';
      }
      return;
    }

    if (this.phase === 'restart') {
      this.phaseTimer -= dt;
      if (this.phaseTimer <= 0) this.takeRestart();
      return;
    }

    /* ── clock ── */
    if (!this.practice) {
      this.elapsed += dt;
      if (this.elapsed >= this.halfSeconds) {
        this.elapsed = this.halfSeconds;
        this.endHalf();
        return;
      }
    }

    const owner = this.ballOwner();
    if (owner) this.possessionTime[owner.side] += dt;

    this.refreshNearest();
    this.updateControlled();
    this.flushQueuedAction();

    for (const player of this.players) {
      if (isUnavailable(player)) continue;
      if (player.id === this.controlledId) this.driveControlled(player, dt);
      else if (player.isGK) this.driveGoalkeeper(player, dt);
      else if (this.ball.owner === player.id) this.driveCarrier(player, dt);
      else this.driveOffBall(player, dt);

      this.integrate(player, dt);
    }

    this.updateBall(dt);
    this.separatePlayers();
  }

  /* ───────────────────────────── movement ───────────────────────────── */

  private teamSpeed(side: Side): number {
    const team = side === 'home' ? this.home : this.away;
    return 0.95 + (team.ratings.midfield - 75) / 320;
  }

  private driveControlled(player: SimPlayer, dt: number): void {
    const owner = this.ballOwner();
    if (
      this.pressUntil > this.simTime &&
      owner &&
      owner.id === this.pressTarget &&
      owner.side !== player.side
    ) {
      const distance = dist2(player.pos, owner.pos);
      this.steer(
        player,
        { x: owner.pos.x + owner.vel.x * 0.12, z: owner.pos.z + owner.vel.z * 0.12 },
        true,
        dt
      );
      if (!this.pressAttempted && distance <= 2.5) {
        this.pressAttempted = true;
        this.attemptTackle(player, 0.08);
      }
      if (distance <= 1.3) this.endPress();
      return;
    }
    if (this.pressUntil > 0) this.endPress();

    const attack = attackDir(player.side);
    const dir = {
      x: this.input.forward * attack,
      z: this.input.right * attack
    };
    const length = Math.hypot(dir.x, dir.z);
    const sprint = this.input.sprint && player.stamina > 0.05 && length > 0.1;
    if (sprint) player.stamina = Math.max(0, player.stamina - dt * 0.055);
    else player.stamina = Math.min(1, player.stamina + dt * 0.09);

    // The stick is analogue: a gentle tilt walks, a full tilt runs.
    const touch = clamp(length, 0, 1);
    const top = this.baseSpeed(player, sprint) * touch;
    const turn = length > 0.1 ? this.sharpTurnPenalty(player, dir.x, dir.z) : 1;
    const targetX = length > 0.1 ? (dir.x / length) * top * turn : 0;
    const targetZ = length > 0.1 ? (dir.z / length) * top * turn : 0;
    this.accelerate(player, targetX, targetZ, dt, length > 0.1);
  }

  private baseSpeed(player: SimPlayer, sprint: boolean): number {
    const team = player.side === 'home' ? this.home : this.away;
    const quality = this.teamSpeed(player.side) * (0.97 + (team.ratings.attack - 75) / 900);
    // A jog is around 21 km/h; sprinting tops out near 30 km/h, and keepers
    // are a little slower than outfield players.
    const base = player.isGK ? 5.2 : 5.9;
    return (sprint ? base * (player.isGK ? 1.22 : 1.44) : base) * quality;
  }

  /** Cutting back against your own momentum costs speed, as it does on grass. */
  private sharpTurnPenalty(player: SimPlayer, desiredX: number, desiredZ: number): number {
    const speed = Math.hypot(player.vel.x, player.vel.z);
    const desired = Math.hypot(desiredX, desiredZ);
    if (speed < 0.8 || desired < 0.001) return 1;
    const dot = (player.vel.x * desiredX + player.vel.z * desiredZ) / (speed * desired);
    return clamp(0.45 + 0.55 * ((dot + 1) / 2), 0.45, 1);
  }

  /**
   * Ease velocity toward a target at a human rate. Getting up to speed takes
   * about a second; slowing down and stopping is a little quicker.
   */
  private accelerate(
    player: SimPlayer,
    targetX: number,
    targetZ: number,
    dt: number,
    moving: boolean
  ): void {
    const speed = Math.hypot(player.vel.x, player.vel.z);
    const dvx = targetX - player.vel.x;
    const dvz = targetZ - player.vel.z;
    const dv = Math.hypot(dvx, dvz);
    if (dv < 0.0001) return;
    const targetSpeed = Math.hypot(targetX, targetZ);
    const rate = !moving || targetSpeed < 0.2 || targetSpeed < speed ? 9.5 : 6.5;
    const step = Math.min(dv, rate * dt);
    player.vel.x += (dvx / dv) * step;
    player.vel.z += (dvz / dv) * step;
  }

  private steer(player: SimPlayer, target: Vec2, sprint: boolean, dt: number): void {
    const dx = target.x - player.pos.x;
    const dz = target.z - player.pos.z;
    const distance = Math.hypot(dx, dz);
    if (distance < 0.25) {
      player.vel.x *= 1 - Math.min(1, dt * 8);
      player.vel.z *= 1 - Math.min(1, dt * 8);
      return;
    }
    const speed = this.baseSpeed(player, sprint && distance > 3 && player.stamina > 0.08);
    if (sprint && distance > 3 && player.stamina > 0.08) {
      player.stamina = Math.max(0, player.stamina - dt * 0.04);
    } else {
      player.stamina = Math.min(1, player.stamina + dt * 0.06);
    }
    // Arrive smoothly rather than overshooting the target.
    const scale = clamp(distance / 4, 0.25, 1);
    const turn = this.sharpTurnPenalty(player, dx, dz);
    const targetX = (dx / distance) * speed * scale * turn;
    const targetZ = (dz / distance) * speed * scale * turn;
    this.accelerate(player, targetX, targetZ, dt, true);
  }

  private integrate(player: SimPlayer, dt: number): void {
    player.pos.x += player.vel.x * dt;
    player.pos.z += player.vel.z * dt;

    const margin = 0.8;
    const minX = -FIELD.halfLength + (player.isGK ? -1.2 : margin);
    const maxX = FIELD.halfLength + (player.isGK ? 1.2 : -margin);
    player.pos.x = clamp(player.pos.x, minX, maxX);
    player.pos.z = clamp(player.pos.z, -FIELD.halfWidth + margin, FIELD.halfWidth - margin);

    const speed = Math.hypot(player.vel.x, player.vel.z);
    if (speed > 0.5) {
      const target = angleOf(player.vel.x, player.vel.z);
      let delta = target - player.facing;
      while (delta > Math.PI) delta -= Math.PI * 2;
      while (delta < -Math.PI) delta += Math.PI * 2;
      player.facing += delta * Math.min(1, dt * 10);
    }
  }

  /* ───────────────────────────── decisions ───────────────────────────── */

  private refreshNearest(): void {
    for (const side of ['home', 'away'] as Side[]) {
      const list = this.players
        .filter((player) => player.side === side && !player.isGK && !isUnavailable(player))
        .sort((a, b) => dist2(a.pos, this.ball.pos) - dist2(b.pos, this.ball.pos));
      this.nearestRank[side] = list.map((player) => player.id);
    }
  }

  private setControlled(id: number): void {
    if (this.controlledId === id) return;
    this.controlledId = id;
    this.controlledSince = this.simTime;
    this.manualHoldOwner = undefined;
  }

  private updateControlled(): void {
    const owner = this.ballOwner();
    if (owner && owner.side === this.userSide && !owner.isGK && !isUnavailable(owner)) {
      this.setControlled(owner.id);
      return;
    }
    const current = this.userControlled();
    const best = this.nearestOutfield(this.ball.pos, this.userSide);
    if (!best) return;
    if (!current || isUnavailable(current)) {
      this.setControlled(best.id);
      return;
    }
    if (best.id === current.id) return;
    // A man taken by hand keeps control until the ball changes hands. The
    // automatic pick is only a default, and overriding it is the whole point of
    // the change button; re-taking him a moment later made the button look
    // broken.
    if (this.manualHoldOwner !== undefined) {
      if (this.ball.owner === this.manualHoldOwner) return;
      this.manualHoldOwner = undefined;
    }
    // Hold the man you are driving. With the ball loose, control only moves
    // when a teammate is genuinely on it and you are nowhere near: chasing a
    // pass, a rebound or a knock-down used to hand your player to the AI on
    // the first tick anyone was marginally closer. An opponent in possession
    // still gives you the defender nearest the ball.
    if (this.simTime - this.controlledSince < 0.4) return;
    const mine = dist2(current.pos, this.ball.pos);
    const theirs = dist2(best.pos, this.ball.pos);
    if (owner) {
      if (mine - theirs > 1.6) this.setControlled(best.id);
    } else if (theirs < 6 && mine > 10) {
      this.setControlled(best.id);
    }
  }

  /** Fire a kick buffered just before the ball reached your side. */
  private flushQueuedAction(): void {
    const queued = this.queuedAction;
    if (!queued) return;
    if (this.simTime - queued.at > 0.32) {
      this.queuedAction = null;
      return;
    }
    const owner = this.ballOwner();
    if (!owner || owner.side !== this.userSide || owner.id !== this.controlledId) return;
    this.queuedAction = null;
    if (queued.action === 'pass') this.pass(owner);
    else this.shoot(owner);
  }

  private driveGoalkeeper(player: SimPlayer, dt: number): void {
    const goalX = player.side === 'home' ? -FIELD.halfLength : FIELD.halfLength;
    const inward = goalX < 0 ? 1 : -1;
    const ballDistance = Math.abs(this.ball.pos.x - goalX);
    const rush = clamp(1 - ballDistance / 26, 0, 1);
    const target: Vec2 = {
      x: goalX + inward * (1.1 + rush * 4.2),
      z: clamp(this.ball.pos.z * (0.35 + rush * 0.3), -3.2, 3.2)
    };

    // Come and claim a loose ball inside the six-yard box.
    const loose = this.ball.owner === null;
    if (
      loose &&
      ballDistance < 12 &&
      Math.abs(this.ball.pos.z) < 9 &&
      dist2(player.pos, this.ball.pos) < 2.6 &&
      this.ball.pos.y < 2.1 &&
      this.simTime > (this.touchLock.get(player.id) ?? 0)
    ) {
      this.ball.owner = player.id;
      this.ball.vel = { x: 0, y: 0, z: 0 };
      player.vel = { x: 0, z: 0 };
      player.saveAt = this.simTime;
      this.recordSave(player);
    }

    if (this.ball.owner === player.id) {
      // Hold the ball only long enough to look up, then get it moving again;
      // otherwise play can stall in the goalkeeper's gloves.
      const since = this.gkHoldSince.get(player.id) ?? this.simTime;
      this.gkHoldSince.set(player.id, since);
      const hold = player.side === this.userSide ? 2.6 : 1.15;
      if (this.simTime - since >= hold) {
        this.gkHoldSince.delete(player.id);
        this.distributeFromKeeper(player);
      }
      return;
    }
    this.gkHoldSince.delete(player.id);

    this.steer(player, target, rush > 0.6, dt);
  }

  /** Roll the ball out to a safe option, or launch it upfield if nobody is on. */
  private distributeFromKeeper(keeper: SimPlayer): void {
    const target = this.keeperOutlet(keeper);
    if (target) {
      this.pass(keeper, target);
      return;
    }
    const attack = attackDir(keeper.side);
    this.releaseBall(keeper, {
      x: attack * 24,
      y: 4.6,
      z: (Math.random() - 0.5) * 12
    });
    this.touchLock.set(keeper.id, this.simTime + 0.45);
    this.emit('kick');
  }

  /** A free teammate, ideally a defender or midfielder, for a keeper to find. */
  private keeperOutlet(keeper: SimPlayer): SimPlayer | null {
    const attack = attackDir(keeper.side);
    let best: SimPlayer | null = null;
    let bestScore = -Infinity;
    for (const mate of this.players) {
      if (mate.side !== keeper.side || mate.id === keeper.id || mate.isGK || isUnavailable(mate)) {
        continue;
      }
      const distance = dist2(keeper.pos, mate.pos);
      if (distance < 7 || distance > 52) continue;
      const opponent = this.nearestOpponent(mate.pos, keeper.side);
      let score = mate.pos.x * attack * 0.16 - Math.abs(distance - 22) * 0.12;
      score -= Math.max(0, 8 - opponent.distance) * 1.4;
      if (mate.role === 'DEF') score += 2.2;
      if (mate.role === 'MID') score += 1.2;
      if (score > bestScore) {
        bestScore = score;
        best = mate;
      }
    }
    return best;
  }

  private driveCarrier(player: SimPlayer, dt: number): void {
    const goalX = attackDir(player.side) * FIELD.halfLength;
    const distanceToGoal = Math.abs(goalX - player.pos.x);
    const pressure = this.nearestOpponent(player.pos, player.side);
    const opponent = pressure.player;
    const pressureDistance = pressure.distance;

    if (distanceToGoal < 31 && pressureDistance > 1.7) {
      const team = player.side === 'home' ? this.home : this.away;
      const rate =
        clamp((team.ratings.attack - 55) / 90, 0.2, 1.3) * (distanceToGoal < 24 ? 0.55 : 0.25);
      if (Math.random() < rate * dt) {
        this.shoot(player);
        return;
      }
    }

    if (pressureDistance < 3.4 && Math.random() < 1.5 * dt) {
      const target = this.bestPassTarget(player);
      if (target) {
        this.pass(player, target);
        return;
      }
    }

    let dirZ = 0;
    if (opponent && pressureDistance < 7) {
      dirZ = player.pos.z > opponent.pos.z ? 1 : -1;
    } else {
      dirZ = clamp((0 - player.pos.z) / 30, -0.45, 0.45);
    }
    const target = {
      x: goalX - attackDir(player.side) * 2,
      z: clamp(player.pos.z + dirZ * 14, -26, 26)
    };
    this.steer(player, target, pressureDistance > 4, dt);
  }

  private driveOffBall(player: SimPlayer, dt: number): void {
    const ball = this.ball;
    const ownerSide = this.ballOwner()?.side ?? null;
    const ownSide = player.side;
    const attack = attackDir(ownSide);
    const rank = this.nearestRank[ownSide].indexOf(player.id);

    const shape: Vec2 = {
      x: player.home.x + (ball.pos.x - player.home.x) * 0.24,
      z: player.home.z + (ball.pos.z - player.home.z) * 0.14
    };
    if (ownerSide === ownSide) shape.x += attack * 8;
    if (ownerSide !== null && ownerSide !== ownSide) shape.x -= attack * 3;

    let target = shape;
    let sprint = false;

    const aim = this.passAim;
    if (aim && aim.id === player.id && ownerSide === null && this.simTime < aim.until) {
      // A pass is on its way to this player: run onto it rather than drift
      // back into shape. Meet a ball that is already rolling in; otherwise
      // attack the spot it is being played into.
      const toBall = dist2(player.pos, ball.pos);
      const rolling = Math.hypot(ball.vel.x, ball.vel.z);
      target = rolling < 5 && toBall < 18 ? { x: ball.pos.x, z: ball.pos.z } : aim.point;
      sprint = true;
    } else if (ownerSide === null) {
      if (rank === 0) {
        target = { x: ball.pos.x, z: ball.pos.z };
        sprint = dist2(player.pos, target) > 4;
      } else if (rank === 1) {
        target = {
          x: ball.pos.x - attack * 5,
          z: ball.pos.z + (player.pos.z > ball.pos.z ? 6 : -6)
        };
      }
    } else if (ownerSide !== ownSide) {
      if (rank === 0) {
        target = { x: ball.pos.x, z: ball.pos.z };
        sprint = true;
      } else if (rank === 1) {
        target = {
          x: ball.pos.x - attack * 3,
          z: ball.pos.z + (player.pos.z > ball.pos.z ? 3.5 : -3.5)
        };
        sprint = dist2(player.pos, target) > 6;
      }
      const defender = this.nearestOpponent(shape, ownSide);
      if (rank > 3 && defender.player && defender.distance > 6) {
        target = {
          x: defender.player.pos.x - attack * 4,
          z: defender.player.pos.z
        };
      }
    } else if (rank < 2) {
      target = {
        x: ball.pos.x - attack * 6,
        z: ball.pos.z + (rank === 0 ? -7 : 7)
      };
    } else {
      target = {
        x: shape.x + attack * 4,
        z: shape.z + (player.role === 'FWD' ? (player.home.z > 0 ? 8 : -8) : 0)
      };
    }

    this.steer(player, target, sprint, dt);

    // A defender close enough to the carrier lunges in now and then.
    const owner = this.ballOwner();
    if (
      owner &&
      owner.side !== ownSide &&
      !owner.isGK &&
      dist2(player.pos, owner.pos) < 2.2 &&
      this.simTime > player.tackleAt &&
      Math.random() < 1.1 * dt
    ) {
      this.attemptTackle(player);
    }
  }

  /* ───────────────────────────── ball actions ───────────────────────────── */

  /**
   * The defensive button: close down the ball carrier with the nearest
   * defender, then tackle on contact. Pressing it when the defender is already
   * alongside the carrier is an immediate tackle.
   */
  private startPress(owner: SimPlayer): void {
    const current = this.userControlled();
    const nearest = this.nearestOutfield(owner.pos, this.userSide);
    let presser = current;
    if (!presser || presser.side !== this.userSide || presser.isGK || isUnavailable(presser)) {
      presser = nearest;
    } else if (nearest && nearest.id !== presser.id && dist2(presser.pos, owner.pos) > 12) {
      presser = nearest;
    }
    if (!presser) return;

    this.setControlled(presser.id);
    if (dist2(presser.pos, owner.pos) <= 2.8) {
      this.attemptTackle(presser, 0.08);
      return;
    }
    if (this.simTime < this.pressReadyAt || this.pressUntil > this.simTime) return;

    this.pressReadyAt = this.simTime + 1.4;
    this.pressUntil = this.simTime + 1.25;
    this.pressTarget = owner.id;
    this.pressAttempted = false;
  }

  private endPress(): void {
    this.pressUntil = 0;
    this.pressTarget = null;
    this.pressAttempted = false;
  }

  private attemptTackle(player: SimPlayer | null, pressBonus = 0): void {
    if (!player || isUnavailable(player)) return;
    if (this.simTime < player.tackleAt) return;
    player.tackleAt = this.simTime + 0.5;

    const owner = this.ballOwner();
    if (!owner || owner.side === player.side) {
      this.emit('tackle');
      return;
    }
    if (dist2(player.pos, owner.pos) > 2.8) {
      this.emit('tackle');
      return;
    }

    const mine = player.side === 'home' ? this.home : this.away;
    const theirs = owner.side === 'home' ? this.home : this.away;
    const edge = (mine.ratings.defence - theirs.ratings.attack) / 220;
    const win = clamp(0.52 + edge + pressBonus, 0.25, 0.9);
    // Lunging in from behind (or from range) risks a foul if the tackle misses.
    const fromBehind =
      (player.pos.x - owner.pos.x) * Math.sin(owner.facing) +
        (player.pos.z - owner.pos.z) * Math.cos(owner.facing) <
      -0.1;
    const foulChance = fromBehind ? 0.42 : dist2(player.pos, owner.pos) > 2.1 ? 0.24 : 0.1;

    if (Math.random() < win) {
      this.ball.owner = player.id;
      this.touchLock.set(owner.id, this.simTime + 0.4);
      this.emit('tackle');
    } else if (Math.random() < foulChance) {
      this.commitFoul(owner, player, fromBehind, dist2(player.pos, owner.pos) > 2.1);
    } else {
      this.releaseBall(player, { x: (Math.random() - 0.5) * 7, y: 1.6, z: (Math.random() - 0.5) * 7 });
      this.touchLock.set(player.id, this.simTime + 0.35);
      this.emit('tackle');
    }
  }

  private pass(from: SimPlayer, forced?: SimPlayer): void {
    const target = forced ?? this.bestPassTarget(from);
    if (!target) {
      this.shoot(from);
      return;
    }
    const dx = target.pos.x - from.pos.x;
    const dz = target.pos.z - from.pos.z;
    const distance = Math.hypot(dx, dz) || 1;
    // Pace the pass so it arrives at the target even with grass slowing it.
    const pace = (reach: number): { speed: number; lift: number } => ({
      speed: clamp(7.5 + reach * 0.38, 9, 24),
      lift: 0.9 + reach * 0.03
    });
    // Lead the receiver by how long the pass actually takes to get there, so
    // the ball meets the run instead of the ground he has already left. The
    // aim distance and the flight time depend on each other, so settle them
    // together (damped, so a mate running either way still converges) and pace
    // the ball to the distance it really has to travel.
    let pacing = pace(distance);
    let lead = this.passTravelTime(distance, pacing.speed, pacing.lift);
    let reach = distance;
    for (let guess = 0; guess < 4; guess += 1) {
      reach =
        Math.hypot(
          target.pos.x + target.vel.x * lead - from.pos.x,
          target.pos.z + target.vel.z * lead - from.pos.z
        ) || distance;
      pacing = pace(reach);
      const next = this.passTravelTime(reach, pacing.speed, pacing.lift);
      lead = clamp(lead * 0.5 + next * 0.5, 0.15, 2.6);
    }
    const { speed, lift } = pacing;
    const aimX = target.pos.x + target.vel.x * lead - from.pos.x;
    const aimZ = target.pos.z + target.vel.z * lead - from.pos.z;
    const aimLength = Math.hypot(aimX, aimZ) || 1;

    // A long ball bends in the air. The aim is pulled off line by the drift the
    // curl will add, so a bending cross still arrives at the man it was for.
    const curl = reach > 18 ? (Math.random() * 2 - 1) * 1.7 : 0;
    const bend = 0.5 * curl * lead * lead;
    const bentX = aimX - bend * (-aimZ / aimLength);
    const bentZ = aimZ - bend * (aimX / aimLength);
    const bentLength = Math.hypot(bentX, bentZ) || 1;

    this.releaseBall(from, {
      x: (bentX / bentLength) * speed,
      y: lift,
      z: (bentZ / bentLength) * speed
    });
    this.ball.spin = curl;
    this.passAim = {
      id: target.id,
      point: { x: target.pos.x + target.vel.x * lead, z: target.pos.z + target.vel.z * lead },
      until: this.simTime + Math.max(1, lead + 0.9)
    };
    this.touchLock.set(from.id, this.simTime + 0.3);
    this.emit('pass');
    this.watchOffside(from);
  }

  /** Distance from the nearest opponent to the straight line of a pass. */
  private laneClearance(from: SimPlayer, to: Vec2): number {
    const vx = to.x - from.pos.x;
    const vz = to.z - from.pos.z;
    const length = Math.hypot(vx, vz) || 1;
    let nearest = Infinity;
    for (const opponent of this.players) {
      if (opponent.side === from.side || isUnavailable(opponent)) continue;
      const along =
        ((opponent.pos.x - from.pos.x) * vx + (opponent.pos.z - from.pos.z) * vz) /
        (length * length);
      if (along <= 0.02 || along >= 0.98) continue;
      const across = Math.abs(
        ((opponent.pos.x - from.pos.x) * vz - (opponent.pos.z - from.pos.z) * vx) / length
      );
      nearest = Math.min(nearest, across);
    }
    return nearest;
  }

  /**
   * How long a pass of this pace takes to cover `travel` metres. Walks the same
   * flight, bounce and rolling-resistance model the ball uses, so the lead
   * given to a receiver matches the pass he is actually given.
   */
  private passTravelTime(travel: number, speed: number, lift: number): number {
    const dt = 1 / 60;
    let covered = 0;
    let y = 0.24;
    let vy = lift;
    let vx = Math.max(0.1, speed);
    for (let t = 0; t < 5; t += dt) {
      vy -= 9.81 * dt;
      if (y > 0.2) {
        const drag = Math.max(0, 1 - 0.008 * Math.hypot(vx, vy) * dt);
        vx *= drag;
        vy *= drag;
      }
      covered += vx * dt;
      y += vy * dt;
      if (y <= 0.12) {
        y = 0.12;
        if (vy < -0.6) {
          vy = -vy * 0.55;
          vx *= 0.9;
        } else {
          vy = 0;
          vx = Math.max(0, vx - 2.1 * dt);
        }
      }
      if (covered >= travel) return t + dt;
    }
    return 5;
  }

  /** Award the free kick (or penalty) and stop play. */
  private commitFoul(
    victim: SimPlayer,
    offender: SimPlayer,
    fromBehind: boolean,
    range: boolean
  ): void {
    const goalX = attackDir(victim.side) * FIELD.halfLength;
    const spot = {
      x: clamp(victim.pos.x, -FIELD.halfLength + 2, FIELD.halfLength - 2),
      z: clamp(victim.pos.z, -FIELD.halfWidth + 2, FIELD.halfWidth - 2)
    };
    const insideBox =
      Math.abs(goalX - spot.x) <= FIELD.boxDepth && Math.abs(spot.z) <= FIELD.boxHalfWidth;
    offender.tackleAt = this.simTime + 1;
    this.ball.owner = null;
    this.bookFoul(offender, fromBehind, range);
    if (insideBox) {
      this.setRestart('Penalty', victim.side, penaltySpotFor(victim.side), 'penalty');
    } else {
      this.setRestart('Free kick', victim.side, spot, 'freekick');
    }
  }

  /* ───────────────────────────── discipline ───────────────────────────── */

  /** Show a card; a second yellow or a straight red takes the player off. */
  issueCard(player: SimPlayer, type: CardType, reason: string): void {
    if (player.isGK || isUnavailable(player)) return;
    if (type === 'yellow') player.yellow += 1;
    const sendsOff = type === 'red' || player.yellow >= 2;
    if (sendsOff) {
      player.sentOff = true;
      if (type === 'yellow') reason = 'Second bookable offence';
      this.sendToTouchline(player);
      this.touchLock.delete(player.id);
      this.cardTally[player.side].red += 1;
      if (this.ball.owner === player.id) this.ball.owner = null;
    } else {
      this.cardTally[player.side].yellow += 1;
    }
    const card: SimCard = {
      side: player.side,
      number: player.number,
      name: player.name,
      type: sendsOff ? 'red' : 'yellow',
      reason,
      minute: this.minute()
    };
    this.cards.push(card);
    this.cardQueue.push(card);
    this.emit('card');
  }

  /** A foul is always a free kick; some are also worth a card. */
  private bookFoul(offender: SimPlayer, fromBehind: boolean, range: boolean): void {
    if (offender.isGK) return;
    if (Math.random() < (fromBehind ? 0.045 : 0.012)) {
      this.issueCard(offender, 'red', 'Serious foul play');
      return;
    }
    const chance = fromBehind ? 0.5 : range ? 0.38 : 0.3;
    if (Math.random() < chance) {
      this.issueCard(
        offender,
        'yellow',
        fromBehind ? 'Late challenge from behind' : 'Late challenge'
      );
    }
  }

  /** Career bans: fill the missing shirts from the least advanced outfielders. */
  private applySuspensions(side: Side, count: number): void {
    const missing = clamp(Math.round(count), 0, 4);
    if (missing <= 0) return;
    const order = (player: SimPlayer): number =>
      player.role === 'DEF' ? 0 : player.role === 'MID' ? 1 : 2;
    this.players
      .filter((player) => player.side === side && !player.isGK)
      .sort((a, b) => order(a) - order(b) || a.number - b.number)
      .slice(0, missing)
      .forEach((player) => {
        player.suspended = true;
        this.sendToTouchline(player);
      });
  }

  private sendToTouchline(player: SimPlayer): void {
    player.vel = { x: 0, z: 0 };
    player.pos = {
      x: clamp(player.pos.x, -FIELD.halfLength * 0.45, FIELD.halfLength * 0.45),
      z: (player.side === 'home' ? -1 : 1) * (FIELD.halfWidth + 4)
    };
  }

  private menOnPitch(side: Side): number {
    return this.players.filter((player) => player.side === side && !isUnavailable(player)).length;
  }

  /** Flag every attacker who was beyond the defensive line as the pass left the boot. */
  private watchOffside(from: SimPlayer): void {
    if (this.simTime < this.offsideLockUntil) return;
    const attack = attackDir(from.side);
    const secondLast = secondLastDefenderProgress(
      this.players
        .filter((player) => player.side !== from.side)
        .map((player) => player.pos.x * attack)
    );
    const ballProgress = from.pos.x * attack;

    const ids: number[] = [];
    for (const mate of this.players) {
      if (mate.side !== from.side || mate.id === from.id || mate.isGK) continue;
      if (isOffsidePosition(mate.pos.x * attack, ballProgress, secondLast)) ids.push(mate.id);
    }
    this.offsideWatch = ids.length > 0 ? { side: from.side, ids } : null;
  }

  private bestPassTarget(from: SimPlayer): SimPlayer | null {
    const attack = attackDir(from.side);
    const aimX = (this.input.forward || this.input.right ? this.input.forward * attack : Math.sin(from.facing)) || 0.001;
    const aimZ = this.input.forward || this.input.right ? this.input.right * attack : Math.cos(from.facing);

    let best: SimPlayer | null = null;
    let bestScore = -Infinity;

    for (const mate of this.players) {
      if (mate.side !== from.side || mate.id === from.id || isUnavailable(mate)) continue;
      const dx = mate.pos.x - from.pos.x;
      const dz = mate.pos.z - from.pos.z;
      const distance = Math.hypot(dx, dz);
      if (distance < 3 || distance > 45) continue;

      const alignment = (dx * aimX + dz * aimZ) / (distance * Math.hypot(aimX, aimZ) || 1);
      const forward = (dx * attack) / distance;
      const opponent = this.nearestOpponent(mate.pos, from.side);
      let score = alignment * 16 + forward * 6 - Math.abs(distance - 17) * 0.22;
      score -= Math.max(0, 9 - opponent.distance) * 1.1;
      // Do not thread the ball through a defender standing in the lane: passes
      // played through a body are the ones that never reach the receiver.
      score -= Math.max(0, 3.5 - this.laneClearance(from, mate.pos)) * 3.5;
      score += mate.role === 'FWD' ? 1.5 : 0;
      if (score > bestScore) {
        bestScore = score;
        best = mate;
      }
    }
    return best;
  }

  private shoot(player: SimPlayer): void {
    const goalX = attackDir(player.side) * FIELD.halfLength;
    const distance = Math.hypot(goalX - player.pos.x, player.pos.z);
    const team = player.side === 'home' ? this.home : this.away;

    const accuracy = clamp(0.42 + team.ratings.attack / 260 - distance / 140, 0.25, 0.82);
    const targetZ = (Math.random() * 2 - 1) * (FIELD.goalHalfWidth + 1.6) * (1.15 - accuracy * 0.55);
    const targetY = 0.35 + Math.random() * 1.9;
    const speed = clamp(27 + team.ratings.attack / 12 - distance * 0.12, 18, 34);
    const flight = Math.max(0.16, distance / speed);

    // A struck ball curls. Pick a sideways acceleration, then aim off by the
    // drift it will produce, so the bend still arrives inside the frame.
    const direction = goalX - player.pos.x >= 0 ? 1 : -1;
    const curve = (Math.random() * 2 - 1) * 3.6;
    const drift = clamp(0.5 * curve * flight * flight, -1.25, 1.25);
    const aimedZ =
      clamp(targetZ - drift * direction, -FIELD.goalHalfWidth - 1, FIELD.goalHalfWidth + 1) -
      player.pos.z;
    const dx = goalX - player.pos.x;
    const dz = aimedZ;
    const length = Math.hypot(dx, dz) || 1;

    this.releaseBall(player, {
      x: (dx / length) * speed,
      y: (targetY - 0.2 + 4.9 * flight * flight) / flight,
      z: (dz / length) * speed
    });
    this.ball.spin = curve;
    this.touchLock.set(player.id, this.simTime + 0.35);
    this.shots[player.side] += 1;
    this.emit('kick');
  }

  private releaseBall(from: SimPlayer, velocity: { x: number; y: number; z: number }): void {
    from.kickAt = this.simTime;
    this.ball.owner = null;
    this.ball.lastTouch = from.side;
    this.ball.lastTouchId = from.id;
    // A struck ball needs a moment to travel: without this, a defender standing
    // on the passer's toes swallows it on the very first frame, before it has
    // moved a metre, and passes never survive their first step.
    this.pickupLockUntil = this.simTime + 0.18;
    const forwardX = Math.sin(from.facing);
    const forwardZ = Math.cos(from.facing);
    this.ball.pos = {
      x: from.pos.x + forwardX * 0.7,
      y: 0.24,
      z: from.pos.z + forwardZ * 0.7
    };
    this.ball.vel = velocity;
    this.ball.spin = 0;
  }

  /* ───────────────────────────── ball physics ───────────────────────────── */

  private updateBall(dt: number): void {
    const owner = this.ballOwner();

    if (owner) {
      const forwardX = Math.sin(owner.facing);
      const forwardZ = Math.cos(owner.facing);
      this.ball.pos.x = owner.pos.x + forwardX * 0.62;
      this.ball.pos.z = owner.pos.z + forwardZ * 0.62;
      this.ball.pos.y = 0.16;
      this.ball.vel = { x: owner.vel.x, y: 0, z: owner.vel.z };
      this.ball.spin = 0;
      this.ball.lastTouch = owner.side;
      this.ball.lastTouchId = owner.id;
      return;
    }

    this.ball.vel.y -= 9.81 * dt;
    const flightSpeed = Math.hypot(this.ball.vel.x, this.ball.vel.y, this.ball.vel.z);
    if (this.ball.pos.y > 0.2) {
      // Quadratic air drag: noticeable on long balls, almost nothing on short passes.
      const drag = Math.max(0, 1 - 0.008 * flightSpeed * dt);
      this.ball.vel.x *= drag;
      this.ball.vel.y *= drag;
      this.ball.vel.z *= drag;
    }
    // Magnus bend: accelerate square to the direction of travel, so a struck
    // ball curls instead of drifting off line.
    if (this.ball.pos.y > 0.2 && this.ball.spin !== 0) {
      const vx = this.ball.vel.x;
      const vz = this.ball.vel.z;
      const horizontal = Math.hypot(vx, vz) || 1;
      this.ball.vel.x += (-vz / horizontal) * this.ball.spin * dt;
      this.ball.vel.z += (vx / horizontal) * this.ball.spin * dt;
    }
    this.ball.pos.x += this.ball.vel.x * dt;
    this.ball.pos.y += this.ball.vel.y * dt;
    this.ball.pos.z += this.ball.vel.z * dt;

    if (this.ball.pos.y <= 0.12) {
      this.ball.pos.y = 0.12;
      if (this.ball.vel.y < -0.6) {
        // Firm turf takes a little pace out of the bounce and the roll.
        this.ball.vel.y = -this.ball.vel.y * 0.55;
        this.ball.vel.x *= 0.9;
        this.ball.vel.z *= 0.9;
      } else {
        this.ball.vel.y = 0;
        const rolling = Math.hypot(this.ball.vel.x, this.ball.vel.z);
        if (rolling > 0.0001) {
          // Constant rolling resistance, so a well-weighted pass still reaches.
          const drop = Math.min(rolling, 2.1 * dt);
          this.ball.vel.x -= (this.ball.vel.x / rolling) * drop;
          this.ball.vel.z -= (this.ball.vel.z / rolling) * drop;
        }
      }
    }

    this.checkGoal();
    if (this.phase !== 'playing') return;

    this.checkFrame();

    this.checkOutOfPlay();
    if (this.phase !== 'playing') return;

    this.checkSaves();
    if (this.phase !== 'playing') return;

    this.checkPickup();
  }

  private checkGoal(): void {
    if (Math.abs(this.ball.pos.z) > FIELD.goalHalfWidth || this.ball.pos.y > FIELD.goalHeight) {
      return;
    }
    if (this.ball.pos.x > FIELD.halfLength) this.registerGoal('home');
    else if (this.ball.pos.x < -FIELD.halfLength) this.registerGoal('away');
  }

  private registerGoal(scorer: Side): void {
    if (this.phase === 'goal' || this.phase === 'fulltime') return;
    this.offsideWatch = null;
    if (scorer === 'home') this.homeGoals += 1;
    else this.awayGoals += 1;
    this.lastScorer = scorer;
    const toucher =
      this.ball.lastTouchId === null ? null : this.players[this.ball.lastTouchId] ?? null;
    this.goals.push({
      side: scorer,
      number: toucher?.number ?? 0,
      name: toucher?.name,
      minute: this.minute(),
      ownGoal: toucher ? toucher.side !== scorer : false
    });
    this.ball.owner = null;
    this.ball.vel.x *= 0.12;
    this.ball.vel.z *= 0.12;
    this.phase = 'goal';
    this.phaseTimer = 2.2;
    this.message = 'GOAL!';
    this.addHighlight({
      kind: 'goal',
      minute: this.minute(),
      side: scorer,
      title: toucher
        ? toucher.side !== scorer
          ? `Own goal — ${toucher.name}`
          : toucher.name
        : scorer === 'home'
          ? this.home.name
          : this.away.name,
      detail: `${this.home.code} ${this.homeGoals}–${this.awayGoals} ${this.away.code}`
    });
    this.emit('goal');
  }

  private lastScorer: Side = 'home';

  /** Posts and crossbar: the ball rebounds and the frame records the strike. */
  private checkFrame(): void {
    const ball = this.ball;
    if (Math.abs(ball.pos.x) < FIELD.halfLength - 0.3) return;
    if (this.simTime - this.frameHitAt < 0.2) return;
    const goalX = ball.pos.x > 0 ? FIELD.halfLength : -FIELD.halfLength;
    if (Math.sign(ball.vel.x) !== Math.sign(goalX)) return;

    const post =
      Math.abs(Math.abs(ball.pos.z) - FIELD.goalHalfWidth) < 0.24 &&
      ball.pos.y < FIELD.goalHeight - 0.08;
    const bar =
      Math.abs(ball.pos.y - FIELD.goalHeight) < 0.2 &&
      Math.abs(ball.pos.z) < FIELD.goalHalfWidth;
    if (!post && !bar) return;

    this.frameHitAt = this.simTime;
    this.frameHitPos = { x: ball.pos.x, y: ball.pos.y, z: ball.pos.z };
    this.addHighlight({
      kind: 'woodwork',
      minute: this.minute(),
      // The side attacking that goal, not the last boot on the ball: a keeper's
      // touch should not turn a shot against the post into the keeper's moment.
      side: ball.pos.x >= 0 ? 'home' : 'away',
      title: bar ? 'Crossbar' : 'Post',
      detail: `${bar ? 'Rattled the bar' : 'Struck the post'} · ${this.home.code} ${this.homeGoals}–${this.awayGoals} ${this.away.code}`
    });
    if (bar) {
      this.ball.vel.y = -Math.abs(this.ball.vel.y) * 0.5 - 1.4;
      this.ball.vel.x *= 0.5;
    } else {
      this.ball.vel.x = -this.ball.vel.x * 0.42;
      this.ball.vel.z += (ball.pos.z > 0 ? 1 : -1) * 2.4;
    }
    this.ball.spin *= 0.4;
  }

  private checkOutOfPlay(): void {
    const ball = this.ball;
    if (Math.abs(ball.pos.z) > FIELD.halfWidth) {
      const side: Side = ball.lastTouch === 'home' ? 'away' : 'home';
      this.setRestart(
        'Throw in',
        side,
        {
          x: clamp(ball.pos.x, -FIELD.halfLength + 2, FIELD.halfLength - 2),
          z: ball.pos.z > 0 ? FIELD.halfWidth - 1 : -FIELD.halfWidth + 1
        },
        'throw'
      );
      return;
    }

    if (Math.abs(ball.pos.x) > FIELD.halfLength) {
      const attacking: Side = ball.pos.x > 0 ? 'home' : 'away';
      const defending: Side = attacking === 'home' ? 'away' : 'home';
      const defendingGoalX = attacking === 'home' ? FIELD.halfLength : -FIELD.halfLength;

      if (ball.lastTouch === defending) {
        // Corner to the attacking side.
        this.setRestart(
          'Corner',
          attacking,
          {
            x: defendingGoalX - Math.sign(defendingGoalX) * 1.4,
            z: ball.pos.z > 0 ? FIELD.halfWidth - 1 : -FIELD.halfWidth + 1
          },
          'corner'
        );
      } else {
        this.setRestart(
          'Goal kick',
          defending,
          {
            x: defendingGoalX - Math.sign(defendingGoalX) * 6,
            z: (ball.pos.z > 0 ? 1 : -1) * 6
          },
          'goalkick'
        );
      }
    }
  }

  private checkSaves(): void {
    const ball = this.ball;
    if (ball.owner !== null) return;
    const speed = Math.hypot(ball.vel.x, ball.vel.y, ball.vel.z);
    if (speed < 5) return;

    for (const keeper of this.players) {
      if (!keeper.isGK || isUnavailable(keeper)) continue;
      const goalX = keeper.side === 'home' ? -FIELD.halfLength : FIELD.halfLength;
      const headingAtGoal = Math.sign(ball.vel.x) === Math.sign(goalX) && Math.abs(ball.vel.x) > 3;
      if (!headingAtGoal) continue;
      if (ball.pos.y > 2.6) continue;

      const distance = dist2(keeper.pos, ball.pos);
      const reach = 1.9 + Math.max(0, 0.4 - Math.abs(ball.pos.x - goalX) / 200);
      if (distance > reach || this.simTime < (this.gkSaveAt.get(keeper.id) ?? 0)) continue;

      const team = keeper.side === 'home' ? this.home : this.away;
      const chance = clamp(0.4 + (team.ratings.goalkeeper - 70) / 170, 0.3, 0.85);
      this.gkSaveAt.set(keeper.id, this.simTime + 0.9);

      if (Math.random() < chance) {
        this.ball.vel = {
          x: -ball.vel.x * 0.35,
          y: 2.4,
          z: ball.vel.z * 0.4 + (Math.random() - 0.5) * 5
        };
        this.ball.lastTouch = keeper.side;
        this.ball.lastTouchId = keeper.id;
        this.recordSave(keeper);
      } else {
        // Beaten: let the shot run its course.
        this.gkSaveAt.set(keeper.id, this.simTime + 0.4);
      }
      return;
    }
  }

  private checkPickup(): void {
    const ball = this.ball;
    if (ball.pos.y > 1.75) return;
    if (this.simTime < this.pickupLockUntil) return;
    const speed = Math.hypot(ball.vel.x, ball.vel.y, ball.vel.z);
    if (speed > 19) return;

    let best: SimPlayer | null = null;
    let bestDistance = Infinity;
    for (const player of this.players) {
      if (isUnavailable(player)) continue;
      if ((this.touchLock.get(player.id) ?? 0) > this.simTime) continue;
      const reach = player.isGK ? 2.4 : 1.35;
      const distance = dist2(player.pos, ball.pos);
      if (distance < reach && distance < bestDistance) {
        best = player;
        bestDistance = distance;
      }
    }
    if (!best) return;

    const watch = this.offsideWatch;
    if (watch) {
      this.offsideWatch = null;
      if (watch.side === best.side && watch.ids.includes(best.id)) {
        this.setRestart(
          'Offside',
          best.side === 'home' ? 'away' : 'home',
          {
            x: clamp(best.pos.x, -FIELD.halfLength + 2, FIELD.halfLength - 2),
            z: clamp(best.pos.z, -FIELD.halfWidth + 2, FIELD.halfWidth - 2)
          },
          'freekick'
        );
        return;
      }
    }

    this.ball.owner = best.id;
    this.ball.vel = { x: 0, y: 0, z: 0 };
    this.ball.lastTouch = best.side;
    this.ball.lastTouchId = best.id;
    this.passAim = null;
  }

  /* ───────────────────────────── restarts & phases ───────────────────────────── */

  private setRestart(label: string, side: Side, spot: Vec2, kind: RestartKind = 'throw'): void {
    this.phase = 'restart';
    this.phaseTimer = kind === 'penalty' ? 1.6 : 1.15;
    this.message = label;
    this.restartInfo = { side, spot, kind };
    this.offsideWatch = null;
    this.passAim = null;
    // There is no offside from a throw-in, corner or goal kick.
    if (kind === 'throw' || kind === 'corner' || kind === 'goalkick') {
      this.offsideLockUntil = this.simTime + 2;
    }
    this.ball.owner = null;
    this.ball.pos = { x: spot.x, y: 0.12, z: spot.z };
    this.ball.vel = { x: 0, y: 0, z: 0 };
    this.ball.lastTouch = side;
    this.ball.lastTouchId = null;
    this.emit('whistle');
  }

  private takeRestart(): void {
    const info = this.restartInfo;
    this.restartInfo = null;
    if (!info) {
      this.phase = 'playing';
      this.message = '';
      return;
    }
    const taker = this.nearestOutfield(info.spot, info.side);
    if (taker && info.kind === 'penalty') {
      this.setupPenalty(info.side, info.spot, taker);
    } else if (taker && info.kind === 'freekick') {
      this.setupFreeKick(info.side, info.spot, taker);
    } else if (taker) {
      const inward = info.spot.z > 0 ? -0.9 : 0.9;
      taker.pos = { x: info.spot.x, z: clamp(info.spot.z + inward, -FIELD.halfWidth + 1, FIELD.halfWidth - 1) };
      taker.vel = { x: 0, z: 0 };
      this.ball.pos = { x: taker.pos.x, y: 0.16, z: taker.pos.z };
      this.ball.owner = taker.id;
      this.ball.vel = { x: 0, y: 0, z: 0 };
    }
    this.phase = 'playing';
    this.message = '';
  }

  /** Free kick: taker over the ball and a defensive wall 9.15 m back. */
  private setupFreeKick(side: Side, spot: Vec2, taker: SimPlayer): void {
    const goalX = attackDir(side) * FIELD.halfLength;
    const dx = goalX - spot.x;
    const dz = -spot.z;
    const distance = Math.hypot(dx, dz) || 1;
    const ux = dx / distance;
    const uz = dz / distance;

    taker.pos = {
      x: clamp(spot.x - ux * 0.9, -FIELD.halfLength + 1, FIELD.halfLength - 1),
      z: clamp(spot.z - uz * 0.9, -FIELD.halfWidth + 1, FIELD.halfWidth - 1)
    };
    taker.vel = { x: 0, z: 0 };
    taker.facing = angleOf(ux, uz);
    this.ball.pos = { x: spot.x, y: 0.16, z: spot.z };
    this.ball.owner = taker.id;
    this.ball.vel = { x: 0, y: 0, z: 0 };
    this.ball.lastTouch = side;
    this.ball.lastTouchId = taker.id;

    if (distance > 34 || distance < 6) return;

    const wallCentre = { x: spot.x + ux * 9.15, z: spot.z + uz * 9.15 };
    const acrossX = -uz;
    const acrossZ = ux;
    const wall = this.players
      .filter((player) => player.side !== side && !player.isGK && !isUnavailable(player))
      .sort((a, b) => dist2(a.pos, wallCentre) - dist2(b.pos, wallCentre))
      .slice(0, 4);
    wall.forEach((defender, index) => {
      const offset = (index - (wall.length - 1) / 2) * 1.1;
      defender.pos = {
        x: clamp(wallCentre.x + acrossX * offset, -FIELD.halfLength + 1, FIELD.halfLength - 1),
        z: clamp(wallCentre.z + acrossZ * offset, -FIELD.halfWidth + 1, FIELD.halfWidth - 1)
      };
      defender.vel = { x: 0, z: 0 };
      defender.facing = angleOf(spot.x - defender.pos.x, spot.z - defender.pos.z);
    });

    for (const player of this.players) {
      if (player.side === side || player.isGK || wall.includes(player) || isUnavailable(player)) {
        continue;
      }
      const away = dist2(player.pos, spot);
      if (away >= 9.2) continue;
      const ax = player.pos.x - spot.x || 0;
      const az = player.pos.z - spot.z || 1;
      const length = Math.hypot(ax, az) || 1;
      player.pos = {
        x: clamp(spot.x + (ax / length) * 9.2, -FIELD.halfLength + 1, FIELD.halfLength - 1),
        z: clamp(spot.z + (az / length) * 9.2, -FIELD.halfWidth + 1, FIELD.halfWidth - 1)
      };
      player.vel = { x: 0, z: 0 };
    }
  }

  /** Penalty: taker on the spot, keeper on the line, everyone else outside the box. */
  private setupPenalty(side: Side, spot: Vec2, taker: SimPlayer): void {
    const goalX = attackDir(side) * FIELD.halfLength;
    const outward = attackDir(side);
    const keeper = this.players.find((player) => player.side !== side && player.isGK);

    if (keeper) {
      keeper.pos = { x: goalX - outward * 0.3, z: 0 };
      keeper.vel = { x: 0, z: 0 };
      keeper.facing = angleOf(spot.x - keeper.pos.x, spot.z - keeper.pos.z);
    }

    const lineX = goalX - outward * (FIELD.boxDepth + 1.5);
    let index = 0;
    for (const player of this.players) {
      if (player === taker || player === keeper || isUnavailable(player)) continue;
      const row = Math.floor(index / 2);
      const offset = index % 2 === 0 ? -1 : 1;
      player.pos = {
        x: clamp(lineX - outward * (row % 3) * 2.4, -FIELD.halfLength + 1, FIELD.halfLength - 1),
        z: clamp(offset * (6 + row * 2.6), -FIELD.halfWidth + 2, FIELD.halfWidth - 2)
      };
      player.vel = { x: 0, z: 0 };
      player.facing = angleOf(spot.x - player.pos.x, spot.z - player.pos.z);
      index += 1;
    }

    taker.pos = { x: spot.x - outward * 1.1, z: spot.z };
    taker.vel = { x: 0, z: 0 };
    taker.facing = angleOf(goalX - spot.x, 0);
    this.ball.pos = { x: spot.x, y: 0.16, z: spot.z };
    this.ball.owner = taker.id;
    this.ball.vel = { x: 0, y: 0, z: 0 };
    this.ball.lastTouch = side;
  }

  private placeForKickoff(side: Side): void {
    this.offsideWatch = null;
    this.kickoffTaker = null;
    for (const player of this.players) {
      if (isUnavailable(player)) {
        this.sendToTouchline(player);
        continue;
      }
      player.pos = { x: player.home.x, z: player.home.z };
      player.vel = { x: 0, z: 0 };
      player.facing = player.side === 'home' ? Math.PI / 2 : -Math.PI / 2;
      player.stamina = Math.min(1, player.stamina + 0.35);
    }
    const taker = this.players.find(
      (player) => player.side === side && player.role === 'FWD' && !isUnavailable(player)
    );
    if (taker) {
      taker.pos = { x: side === 'home' ? -1.2 : 1.2, z: 0 };
      taker.facing = side === 'home' ? Math.PI / 2 : -Math.PI / 2;
      this.kickoffTaker = taker.id;
    }
    const partner = this.players.find(
      (player) =>
        player.side === side &&
        player.role === 'FWD' &&
        player.id !== taker?.id &&
        !isUnavailable(player)
    );
    if (partner) partner.pos = { x: side === 'home' ? -3.4 : 3.4, z: 2.2 };

    this.ball.owner = null;
    this.ball.pos = { x: 0, y: 0.12, z: 0 };
    this.ball.vel = { x: 0, y: 0, z: 0 };
    this.ball.lastTouch = side;
    this.ball.lastTouchId = null;
    this.controlledId = this.pickControlled();
  }

  private pickControlled(): number {
    const best = this.nearestOutfield({ x: 0, z: 0 }, this.userSide);
    return best ? best.id : 0;
  }

  private endHalf(): void {
    if (this.half === 1) {
      this.half = 2;
      // The break reads 45:00; the second half starts its own clock.
      this.elapsed = 0;
      this.phase = 'halftime';
      // Long enough for the half-time card to be read, with play frozen.
      this.phaseTimer = 4.4;
      this.message = 'Half time';
      // A replay should not carry the interval: start the second half's
      // recorded run-up from scratch, and close a clip caught by the whistle.
      this.replayBuffer = [];
      this.replayAccum = 0;
      this.openReplay = null;
      this.emit('whistle');
      return;
    }
    this.finish();
  }

  private beginSecondHalf(): void {
    this.elapsed = 0;
    this.placeForKickoff(this.firstKickoff === 'home' ? 'away' : 'home');
    this.phase = 'kickoff';
    this.phaseTimer = 1.2;
    this.message = 'Second half';
  }

  private finish(): void {
    if (this.finished) return;
    this.finished = true;
    this.phase = 'fulltime';
    this.message = 'Full time';
    this.offsideWatch = null;
    this.ball.owner = null;
    this.ball.vel = { x: 0, y: 0, z: 0 };
    this.emit('whistle');

    const total = this.possessionTime.home + this.possessionTime.away;
    const result: MatchResult = {
      homeGoals: this.homeGoals,
      awayGoals: this.awayGoals,
      winner: this.homeGoals > this.awayGoals ? 'home' : this.awayGoals > this.homeGoals ? 'away' : 'draw',
      homePossession: total > 0 ? Math.round((this.possessionTime.home / total) * 100) : 50,
      homeShots: this.shots.home,
      awayShots: this.shots.away,
      homeYellows: this.cardTally.home.yellow,
      awayYellows: this.cardTally.away.yellow,
      homeReds: this.cardTally.home.red,
      awayReds: this.cardTally.away.red,
      homeMen: this.menOnPitch('home'),
      awayMen: this.menOnPitch('away'),
      goals: this.goals.map((goal) => ({ ...goal })),
      cards: this.cards.map((card) => ({ ...card }))
    };
    this.onFinish?.(result);
  }

  /* ───────────────────────────── helpers ───────────────────────────── */

  private ballOwner(): SimPlayer | null {
    const owner = this.ball.owner === null ? null : this.players[this.ball.owner] ?? null;
    return owner && !isUnavailable(owner) ? owner : null;
  }

  private userControlled(): SimPlayer | null {
    return this.players[this.controlledId] ?? null;
  }

  private nearestOpponent(point: Vec2, side: Side): { player: SimPlayer | null; distance: number } {
    let best: SimPlayer | null = null;
    let bestDistance = Infinity;
    for (const player of this.players) {
      if (player.side === side) continue;
      const distance = dist2(player.pos, point);
      if (distance < bestDistance) {
        bestDistance = distance;
        best = player;
      }
    }
    return { player: best, distance: bestDistance };
  }

  private separatePlayers(): void {
    for (let i = 0; i < this.players.length; i += 1) {
      for (let j = i + 1; j < this.players.length; j += 1) {
        const a = this.players[i];
        const b = this.players[j];
        if (isUnavailable(a) || isUnavailable(b)) continue;
        const dx = b.pos.x - a.pos.x;
        const dz = b.pos.z - a.pos.z;
        const distance = Math.hypot(dx, dz);
        const minimum = a.isGK || b.isGK ? 1.1 : 1.35;
        if (distance > 0.001 && distance < minimum) {
          const push = (minimum - distance) * 0.5;
          a.pos.x -= (dx / distance) * push;
          a.pos.z -= (dz / distance) * push;
          b.pos.x += (dx / distance) * push;
          b.pos.z += (dz / distance) * push;
        }
      }
    }
  }

  /** Count and announce a save, and put it on the reel. */
  private recordSave(keeper: SimPlayer): void {
    this.saves[keeper.side] += 1;
    this.addHighlight({
      kind: 'save',
      minute: this.minute(),
      side: keeper.side,
      title: keeper.name,
      detail: `Kept out ${keeper.side === 'home' ? this.away.code : this.home.code}'s shot`
    });
    this.emit('save');
  }

  private addHighlight(highlight: MatchHighlight): void {
    const frames = this.replayBuffer.slice();
    if (frames.length >= REPLAY_MIN_FRAMES) {
      const first = frames[0];
      const last = frames[frames.length - 1];
      highlight.replay = { frames, moment: last.time - first.time };
      // Keep recording past the moment so the finish and its aftermath play.
      this.openReplay = { clip: highlight.replay, until: this.simTime + REPLAY_POSTROLL };
    }
    this.highlights.push(highlight);
    // A wild match cannot grow the reel without bound; the newest 30 stand.
    if (this.highlights.length > 30) this.highlights.shift();
  }

  /* ───────────────────────────── replay ───────────────────────────── */

  /** Keep the rolling buffer, and grow the clip of the highlight just added. */
  private recordReplay(dt: number): void {
    this.replayAccum += dt;
    if (this.replayAccum < REPLAY_INTERVAL) return;
    this.replayAccum = 0;
    if (this.phase === 'halftime' || this.phase === 'fulltime') return;
    const frame = this.captureReplayFrame();
    this.replayBuffer.push(frame);
    if (this.replayBuffer.length > REPLAY_FRAMES) this.replayBuffer.shift();
    const open = this.openReplay;
    if (!open) return;
    open.clip.frames.push(frame);
    if (this.simTime >= open.until) this.openReplay = null;
  }

  private captureReplayFrame(): ReplayFrame {
    const pose = new Float32Array(this.players.length * REPLAY_STRIDE);
    this.players.forEach((player, index) => {
      const at = index * REPLAY_STRIDE;
      pose[at] = player.pos.x;
      pose[at + 1] = player.pos.z;
      pose[at + 2] = player.facing;
      pose[at + 3] = player.vel.x;
      pose[at + 4] = player.vel.z;
      pose[at + 5] = player.kickAt;
      pose[at + 6] = player.saveAt;
    });
    return {
      time: this.simTime,
      ball: {
        x: this.ball.pos.x,
        y: this.ball.pos.y,
        z: this.ball.pos.z,
        vx: this.ball.vel.x,
        vy: this.ball.vel.y,
        vz: this.ball.vel.z
      },
      pose
    };
  }

  private advanceReplay(dt: number): void {
    const clip = this.activeReplay;
    if (!clip) return;
    const frames = clip.frames;
    const start = frames[0].time;
    const span = frames[frames.length - 1].time - start;
    this.replayAt += dt;
    if (this.replayAt >= span) {
      this.stopReplay();
      return;
    }
    const at = start + this.replayAt;
    let index = 1;
    while (index < frames.length - 1 && frames[index].time < at) index += 1;
    const before = frames[Math.max(0, index - 1)];
    const after = frames[index];
    const gap = Math.max(0.0001, after.time - before.time);
    const mix = clamp((at - before.time) / gap, 0, 1);
    this.applyReplayPose(before, after, mix);
    this.simTime = before.time + gap * mix;
  }

  /** Write an interpolated recorded pose into the pitch's live player state. */
  private applyReplayPose(before: ReplayFrame, after: ReplayFrame, mix: number): void {
    const lerp = (a: number, b: number) => a + (b - a) * mix;
    this.ball.pos.x = lerp(before.ball.x, after.ball.x);
    this.ball.pos.y = lerp(before.ball.y, after.ball.y);
    this.ball.pos.z = lerp(before.ball.z, after.ball.z);
    this.ball.vel.x = lerp(before.ball.vx, after.ball.vx);
    this.ball.vel.y = lerp(before.ball.vy, after.ball.vy);
    this.ball.vel.z = lerp(before.ball.vz, after.ball.vz);
    this.ball.owner = null;
    this.ball.spin = 0;
    const a = before.pose;
    const b = after.pose;
    this.players.forEach((player, index) => {
      const at = index * REPLAY_STRIDE;
      player.pos.x = lerp(a[at], b[at]);
      player.pos.z = lerp(a[at + 1], b[at + 1]);
      // Facing wraps at ±π, so turn the short way round.
      let turn = b[at + 2] - a[at + 2];
      while (turn > Math.PI) turn -= Math.PI * 2;
      while (turn < -Math.PI) turn += Math.PI * 2;
      player.facing = a[at + 2] + turn * mix;
      player.vel.x = lerp(a[at + 3], b[at + 3]);
      player.vel.z = lerp(a[at + 4], b[at + 4]);
      player.kickAt = b[at + 5];
      player.saveAt = b[at + 6];
    });
  }

  private emit(event: SimEventType): void {
    this.events.push(event);
    if (this.events.length > 24) this.events.shift();
  }

  private minute(): number {
    if (this.practice) return 0;
    const progress = clamp(this.elapsed / this.halfSeconds, 0, 1);
    return Math.floor(this.half === 1 ? progress * 45 : 45 + progress * 45);
  }

  private clockLabel(): string {
    const progress = clamp(this.elapsed / this.halfSeconds, 0, 1);
    const seconds = Math.floor((this.half === 1 ? 0 : 45 * 60) + progress * 45 * 60);
    const minutes = Math.floor(seconds / 60).toString().padStart(2, '0');
    return `${minutes}:${String(seconds % 60).padStart(2, '0')}`;
  }

}
