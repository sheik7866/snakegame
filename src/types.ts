export type Side = 'home' | 'away';

export interface Vec {
  x: number;
  y: number;
}

export interface TeamRatings {
  attack: number;
  midfield: number;
  defence: number;
  goalkeeper: number;
}

export type FlagPattern =
  | 'vertical'
  | 'horizontal'
  | 'diagonal'
  | 'cross'
  | 'circle'
  | 'canton'
  | 'chevron'
  | 'solid';

/** The graphic treatment on a shirt, independent of its flag. */
export type KitPattern =
  | 'solid'
  | 'stripes'
  | 'hoops'
  | 'sash'
  | 'checker'
  | 'cross'
  | 'halves';

export interface KitBase {
  shirt: string;
  trim: string;
  shorts: string;
  socks: string;
  /** Secondary shirt colour used by the pattern. */
  accent?: string;
  pattern?: KitPattern;
}

export interface KitColors extends KitBase {
  outline: string;
  /** The goalkeeper's own kit, kept distinct from the outfield colours. */
  keeper: KitBase;
}

export interface Team {
  id: string;
  code: string;
  name: string;
  group: string;
  confederation: string;
  ratings: TeamRatings;
  overall: number;
  flag: { pattern: FlagPattern; colors: string[] };
  kit: KitBase;
  /** Goalkeeper kit for this nation. */
  keeper: KitBase;
}

export type CardKind = 'yellow' | 'red';

/** A goal in the full-time report. Own goals are credited to the other side. */
export interface MatchGoal {
  side: Side;
  number: number;
  /** Real player who put the ball in (the defender, for an own goal). */
  name?: string;
  minute: number;
  ownGoal?: boolean;
}

/** A booking or sending-off, kept for the full-time report. */
export interface MatchCardRecord {
  side: Side;
  number: number;
  name?: string;
  type: CardKind;
  reason: string;
  minute: number;
}

export interface MatchResult {
  homeGoals: number;
  awayGoals: number;
  homePens?: number;
  awayPens?: number;
  winner: Side | 'draw';
  homePossession?: number;
  homeShots?: number;
  awayShots?: number;
  homeYellows?: number;
  awayYellows?: number;
  homeReds?: number;
  awayReds?: number;
  homeMen?: number;
  awayMen?: number;
  goals?: MatchGoal[];
  cards?: MatchCardRecord[];
  events?: string[];
}
