import type { MatchResult, Side, Team, Vec } from '../types';
import { clamp, dist } from './constants';

const VIEW_W = 800;
const VIEW_H = 520;
const GOAL = { x0: 236, x1: 564, y0: 118, y1: 278 };
const SPOT: Vec = { x: 400, y: 452 };
const ZONE_W = (GOAL.x1 - GOAL.x0) / 3;
const ZONE_H = (GOAL.y1 - GOAL.y0) / 3;

type KickResult = 'goal' | 'save' | 'miss';
type Phase = 'aim' | 'flight' | 'save' | 'result' | 'done';

export interface PenaltySnapshot {
  phase: Phase;
  homeScore: number;
  awayScore: number;
  homeKicks: KickResult[];
  awayKicks: KickResult[];
  round: number;
  message: string;
  ended: boolean;
}

export interface PenaltyOptions {
  home: Team;
  away: Team;
  userSide: Side;
  onFinish: (result: MatchResult) => void;
}

function zoneOf(point: Vec): { col: number; band: number } {
  return {
    col: clamp(Math.floor((point.x - GOAL.x0) / ZONE_W), 0, 2),
    band: clamp(Math.floor((point.y - GOAL.y0) / ZONE_H), 0, 2)
  };
}

function zoneCentre(col: number, band: number): Vec {
  return { x: GOAL.x0 + ZONE_W * (col + 0.5), y: GOAL.y0 + ZONE_H * (band + 0.5) };
}

/**
 * PenaltyEngine — a nine-zone penalty shootout.
 * The user shoots, then keeps; five kicks each, then sudden death.
 */
export class PenaltyEngine {
  readonly home: Team;
  readonly away: Team;
  readonly userSide: Side;

  private phase: Phase = 'aim';
  private scores: Record<Side, number> = { home: 0, away: 0 };
  private kicks: Record<Side, KickResult[]> = { home: [], away: [] };
  private round = 0;
  private message = 'Pick your spot';
  private timer = 0;

  private ball = { pos: { ...SPOT }, target: { ...SPOT }, t: 0, dur: 0.8, flying: false };
  private keeper = { col: 1, band: 2, from: { col: 1, band: 2 }, t: 1 };
  private pending: KickResult | null = null;
  private shooter: Side;
  private target: Vec = SPOT;
  private viewScale = 1;
  private viewX = 0;
  private viewY = 0;

  private readonly onFinish: (result: MatchResult) => void;

  constructor(options: PenaltyOptions) {
    this.home = options.home;
    this.away = options.away;
    this.userSide = options.userSide;
    this.onFinish = options.onFinish;
    this.shooter = this.userSide;
  }

  /* ───────────── turns ───────────── */

  update(dt: number): void {
    if (this.phase === 'done') return;
    const step = Math.min(dt, 1 / 30);

    if (this.keeper.t < 1) this.keeper.t = Math.min(1, this.keeper.t + step / 0.32);

    if (this.phase === 'flight') {
      this.ball.t = Math.min(1, this.ball.t + step / this.ball.dur);
      if (this.ball.t >= 1) {
        this.ball.flying = false;
        this.phase = 'result';
        this.timer = 1.15;
        this.applyPending();
      }
      return;
    }

    if (this.phase === 'result') {
      this.timer -= step;
      if (this.timer <= 0) this.nextTurn();
    }
  }

  private applyPending(): void {
    if (!this.pending) return;
    const result = this.pending;
    this.pending = null;
    const side = this.shooter;
    this.kicks[side].push(result);
    if (result === 'goal') this.scores[side] += 1;

    if (result === 'goal') this.message = 'GOAL!';
    else if (result === 'save') this.message = side === this.userSide ? 'SAVED!' : 'GREAT SAVE!';
    else this.message = 'OFF TARGET!';
  }

  private nextTurn(): void {
    const winner = this.winner();
    if (winner) {
      this.finish(winner);
      return;
    }

    // alternate: user side shoots, opponent shoots, …
    const userKicks = this.kicks[this.userSide].length;
    const oppKicks = this.kicks[this.otherSide(this.userSide)].length;

    if (userKicks <= oppKicks) {
      this.shooter = this.userSide;
      this.phase = 'aim';
      this.message = 'Pick your spot';
      this.round = userKicks;
      this.resetBall();
    } else {
      this.shooter = this.otherSide(this.userSide);
      this.phase = 'save';
      this.message = 'Pick a corner to dive';
      this.round = oppKicks;
      this.resetBall();
    }
  }

  private resetBall(): void {
    this.ball.pos = { ...SPOT };
    this.ball.t = 0;
    this.ball.flying = false;
    this.ball.target = { ...SPOT };
    this.keeper.col = 1;
    this.keeper.band = 2;
    this.keeper.from = { col: 1, band: 2 };
    this.keeper.t = 1;
  }

  private otherSide(side: Side): Side {
    return side === 'home' ? 'away' : 'home';
  }

  private winner(): Side | null {
    const h = this.scores.home;
    const a = this.scores.away;
    const hTaken = this.kicks.home.length;
    const aTaken = this.kicks.away.length;
    const hRemaining = Math.max(0, 5 - hTaken);
    const aRemaining = Math.max(0, 5 - aTaken);

    if (h > a + aRemaining) return 'home';
    if (a > h + hRemaining) return 'away';
    if (hTaken >= 5 && aTaken >= 5 && hTaken === aTaken && h !== a) return h > a ? 'home' : 'away';
    return null;
  }

  private finish(winner: Side): void {
    this.phase = 'done';
    this.message = winner === this.userSide ? 'You win the shootout!' : 'Shootout lost';
    this.onFinish({
      homeGoals: 0,
      awayGoals: 0,
      homePens: this.scores.home,
      awayPens: this.scores.away,
      winner
    });
  }

  /* ───────────── interaction ───────────── */

  pointerDown(x: number, y: number): void {
    const point = this.toWorld(x, y);
    if (this.phase === 'aim') this.shoot(point);
    else if (this.phase === 'save') this.dive(point);
  }

  private shoot(point: Vec): void {
    const keeperZone = this.randomKeeperZone();
    this.keeper.from = { col: 1, band: 2 };
    this.keeper.col = keeperZone.col;
    this.keeper.band = keeperZone.band;
    this.keeper.t = 0;

    const target = this.applyAccuracy(point, this.userSide);
    const result = this.resolve(target, keeperZone, this.otherTeam(this.userSide).ratings.goalkeeper);

    this.startFlight(target, result);
  }

  private dive(point: Vec): void {
    const zone = zoneOf(point);
    this.keeper.from = { col: 1, band: 2 };
    this.keeper.col = zone.col;
    this.keeper.band = zone.band;
    this.keeper.t = 0;

    const target = this.cpuTarget(this.otherTeam(this.userSide).ratings.attack);
    const result = this.resolve(target, zone, this.userSide === 'home' ? this.home.ratings.goalkeeper : this.away.ratings.goalkeeper);

    this.startFlight(target, result);
  }

  private startFlight(target: Vec, result: KickResult): void {
    this.target = target;
    this.ball.pos = { ...SPOT };
    this.ball.target = target;
    this.ball.t = 0;
    this.ball.flying = true;
    this.phase = 'flight';
    this.pending = result;
    this.message = '…';
  }

  private applyAccuracy(point: Vec, side: Side): Vec {
    const team = side === 'home' ? this.home : this.away;
    const spread = (100 - team.ratings.attack) * 0.16;
    return {
      x: point.x + (Math.random() - 0.5) * 2 * spread,
      y: point.y + (Math.random() - 0.5) * 2 * spread * 0.7
    };
  }

  private cpuTarget(rating: number): Vec {
    const corners = [
      { col: 0, band: 0 },
      { col: 2, band: 0 },
      { col: 0, band: 2 },
      { col: 2, band: 2 },
      { col: 1, band: 0 },
      { col: 1, band: 2 },
      { col: 0, band: 1 },
      { col: 2, band: 1 },
      { col: 1, band: 1 }
    ];
    const zone = corners[Math.floor(Math.random() * corners.length)];
    const centre = zoneCentre(zone.col, zone.band);
    const spread = (100 - rating) * 0.18 + 4;
    return {
      x: centre.x + (Math.random() - 0.5) * 2 * spread,
      y: centre.y + (Math.random() - 0.5) * 2 * spread * 0.6
    };
  }

  private randomKeeperZone(): { col: number; band: number } {
    const pool = [
      { col: 0, band: 2, w: 3 },
      { col: 2, band: 2, w: 3 },
      { col: 0, band: 0, w: 2 },
      { col: 2, band: 0, w: 2 },
      { col: 1, band: 2, w: 1.6 },
      { col: 1, band: 0, w: 1.2 },
      { col: 0, band: 1, w: 1 },
      { col: 2, band: 1, w: 1 },
      { col: 1, band: 1, w: 0.5 }
    ];
    const total = pool.reduce((sum, z) => sum + z.w, 0);
    let roll = Math.random() * total;
    for (const zone of pool) {
      roll -= zone.w;
      if (roll <= 0) return { col: zone.col, band: zone.band };
    }
    return { col: 1, band: 2 };
  }

  private resolve(target: Vec, keeperZone: { col: number; band: number }, keeperRating: number): KickResult {
    const pad = 30;
    const near =
      target.x > GOAL.x0 - pad &&
      target.x < GOAL.x1 + pad &&
      target.y > GOAL.y0 - pad &&
      target.y < GOAL.y1 + pad;

    if (!near) return 'miss';
    if (target.x < GOAL.x0 || target.x > GOAL.x1 || target.y < GOAL.y0 || target.y > GOAL.y1) {
      return 'miss';
    }

    const zone = zoneOf(target);
    const skill = clamp((keeperRating - 80) / 20, 0, 1);

    if (zone.col === keeperZone.col) {
      if (zone.band === keeperZone.band) return Math.random() < 0.92 ? 'save' : 'goal';
      if (Math.abs(zone.band - keeperZone.band) === 1) {
        return Math.random() < 0.16 + skill * 0.22 ? 'save' : 'goal';
      }
    } else if (Math.abs(zone.col - keeperZone.col) === 1) {
      if (Math.random() < 0.02 + skill * 0.05) return 'save';
    }

    return 'goal';
  }

  private otherTeam(side: Side): Team {
    return side === 'home' ? this.away : this.home;
  }

  /* ───────────── view ───────────── */

  pointerMove(): void {
    /* aiming is free-aim; no hover state required */
  }

  private toWorld(x: number, y: number): Vec {
    return { x: (x - this.viewX) / this.viewScale, y: (y - this.viewY) / this.viewScale };
  }

  getSnapshot(): PenaltySnapshot {
    return {
      phase: this.phase,
      homeScore: this.scores.home,
      awayScore: this.scores.away,
      homeKicks: [...this.kicks.home],
      awayKicks: [...this.kicks.away],
      round: this.round,
      message: this.message,
      ended: this.phase === 'done'
    };
  }

  render(ctx: CanvasRenderingContext2D, width: number, height: number): void {
    const scale = Math.min(width / VIEW_W, height / VIEW_H);
    this.viewScale = scale;
    this.viewX = (width - VIEW_W * scale) / 2;
    this.viewY = (height - VIEW_H * scale) / 2;

    ctx.save();
    ctx.translate(this.viewX, this.viewY);
    ctx.scale(scale, scale);

    const sky = ctx.createLinearGradient(0, 0, 0, VIEW_H);
    sky.addColorStop(0, '#04070e');
    sky.addColorStop(0.55, '#0a1526');
    sky.addColorStop(1, '#0d5c34');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);

    // crowd
    for (let i = 0; i < 240; i++) {
      const x = (i * 137.5) % VIEW_W;
      const y = 20 + ((i * 53.7) % 150);
      ctx.globalAlpha = 0.12 + ((i * 7919) % 30) / 100;
      ctx.fillStyle = i % 5 === 0 ? '#ffd166' : '#cfe0f5';
      ctx.fillRect(x, y, 3, 3);
    }
    ctx.globalAlpha = 1;

    // pitch
    const grass = ctx.createLinearGradient(0, GOAL.y1, 0, VIEW_H);
    grass.addColorStop(0, '#117142');
    grass.addColorStop(1, '#0b4a2b');
    ctx.fillStyle = grass;
    ctx.beginPath();
    ctx.moveTo(120, GOAL.y1);
    ctx.lineTo(680, GOAL.y1);
    ctx.lineTo(VIEW_W, VIEW_H);
    ctx.lineTo(0, VIEW_H);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.lineWidth = 3;
    for (let i = 1; i < 6; i++) {
      const t = i / 6;
      const y = GOAL.y1 + Math.pow(t, 1.4) * (VIEW_H - GOAL.y1);
      ctx.beginPath();
      ctx.moveTo(120 + (0 - 120) * Math.pow(t, 1.4), y);
      ctx.lineTo(680 + (VIEW_W - 680) * Math.pow(t, 1.4), y);
      ctx.stroke();
    }

    // goal net
    ctx.fillStyle = 'rgba(4,9,16,0.55)';
    ctx.fillRect(GOAL.x0, GOAL.y0, GOAL.x1 - GOAL.x0, GOAL.y1 - GOAL.y0);
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.lineWidth = 1;
    for (let x = GOAL.x0 + 12; x < GOAL.x1; x += 12) {
      ctx.beginPath();
      ctx.moveTo(x, GOAL.y0);
      ctx.lineTo(x, GOAL.y1);
      ctx.stroke();
    }
    for (let y = GOAL.y0 + 12; y < GOAL.y1; y += 12) {
      ctx.beginPath();
      ctx.moveTo(GOAL.x0, y);
      ctx.lineTo(GOAL.x1, y);
      ctx.stroke();
    }

    ctx.strokeStyle = '#f2f7ff';
    ctx.lineWidth = 8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(GOAL.x0, GOAL.y1 + 2);
    ctx.lineTo(GOAL.x0, GOAL.y0 - 2);
    ctx.lineTo(GOAL.x1, GOAL.y0 - 2);
    ctx.lineTo(GOAL.x1, GOAL.y1 + 2);
    ctx.stroke();

    // dive zones while keeping
    if (this.phase === 'save') {
      for (let col = 0; col < 3; col++) {
        for (let band = 0; band < 3; band++) {
          ctx.strokeStyle = 'rgba(226,238,255,0.28)';
          ctx.lineWidth = 1.5;
          ctx.setLineDash([7, 7]);
          ctx.strokeRect(GOAL.x0 + col * ZONE_W + 4, GOAL.y0 + band * ZONE_H + 4, ZONE_W - 8, ZONE_H - 8);
          ctx.setLineDash([]);
        }
      }
    }

    this.drawKeeper(ctx);
    this.drawBall(ctx);
    ctx.restore();
  }

  private drawKeeper(ctx: CanvasRenderingContext2D): void {
    const from = zoneCentre(this.keeper.from.col, this.keeper.from.band);
    const to = zoneCentre(this.keeper.col, this.keeper.band);
    const t = this.keeper.t;
    const x = from.x + (to.x - from.x) * t;
    const y = from.y + (to.y - from.y) * t + 34;
    const angle = (this.keeper.col - 1) * 0.7 * t;

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);

    ctx.strokeStyle = '#16283a';
    ctx.lineWidth = 10;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-9, 26);
    ctx.lineTo(-18, 66);
    ctx.moveTo(9, 26);
    ctx.lineTo(18, 66);
    ctx.stroke();

    ctx.fillStyle = this.keeper.band === 0 ? '#ffd571' : '#ffc94d';
    ctx.beginPath();
    ctx.roundRect(-19, -22, 38, 54, 13);
    ctx.fill();

    ctx.strokeStyle = '#ffd571';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(-15, -8);
    ctx.lineTo(-34, -34);
    ctx.moveTo(15, -8);
    ctx.lineTo(34, -34);
    ctx.stroke();

    ctx.fillStyle = '#f4f8ff';
    ctx.beginPath();
    ctx.arc(-35, -37, 7, 0, Math.PI * 2);
    ctx.arc(35, -37, 7, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#e9bd94';
    ctx.beginPath();
    ctx.arc(0, -36, 13, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  private drawBall(ctx: CanvasRenderingContext2D): void {
    const t = this.ball.flying ? this.ball.t : 0;
    const eased = 1 - Math.pow(1 - t, 3);
    const x = SPOT.x + (this.ball.target.x - SPOT.x) * (this.ball.flying ? eased : 0);
    const y =
      SPOT.y +
      (this.ball.target.y - SPOT.y) * (this.ball.flying ? eased : 0) -
      Math.sin(Math.PI * eased) * 42 * (this.ball.flying ? 1 : 0);
    const r = this.ball.flying ? 12 - eased * 4 : 12;

    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(SPOT.x, SPOT.y + 14, 12, 4, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#f7fbff';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(24,34,48,0.85)';
    ctx.beginPath();
    ctx.arc(x - r * 0.25, y - r * 0.1, r * 0.25, 0, Math.PI * 2);
    ctx.fill();
  }
}
