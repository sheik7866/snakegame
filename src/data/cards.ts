/**
 * Player cards.
 *
 * Every squad player gets a card in the style of a mobile football game: an
 * overall rating, a position and six attributes. The ratings are editorial —
 * derived from the nation's strength, the player's position and his caps — and
 * are not official statistics. A short list of world stars also ships as gold
 * "Prime" 99 special editions, the same idea as the Prime cards in Dream League
 * Soccer's online events.
 */
import { squadFor, type SquadPlayer, type SquadRole } from './squads';
import { getTeam } from './teams';

export type CardTier = 'standard' | 'gold' | 'prime';

export interface CardStat {
  label: string;
  value: number;
}

export interface PlayerCard {
  teamId: string;
  teamName: string;
  number: number;
  name: string;
  role: SquadRole;
  /** Short position shown under the overall rating. */
  position: string;
  caps: number;
  overall: number;
  tier: CardTier;
  stats: CardStat[];
}

/** The six attribute labels a position is judged on. */
const STAT_ORDER: Record<SquadRole, string[]> = {
  GK: ['DIV', 'HAN', 'KIC', 'REF', 'SPD', 'POS'],
  DEF: ['PAC', 'SHO', 'PAS', 'DRI', 'DEF', 'PHY'],
  MID: ['PAC', 'SHO', 'PAS', 'DRI', 'DEF', 'PHY'],
  FWD: ['PAC', 'SHO', 'PAS', 'DRI', 'DEF', 'PHY']
};

const POSITION_LABEL: Record<SquadRole, string> = {
  GK: 'GK',
  DEF: 'CB',
  MID: 'CM',
  FWD: 'ST'
};

/** How each position's attributes sit around the card's overall rating. */
const FIELD_PROFILE: Record<Exclude<SquadRole, 'GK'>, Record<string, number>> = {
  DEF: { PAC: -3, SHO: -15, PAS: -1, DRI: -7, DEF: 8, PHY: 5 },
  MID: { PAC: 0, SHO: -3, PAS: 6, DRI: 4, DEF: -8, PHY: -3 },
  FWD: { PAC: 5, SHO: 7, PAS: -4, DRI: 4, DEF: -25, PHY: -1 }
};

const KEEPER_PROFILE: Record<string, number> = {
  DIV: 5,
  HAN: 3,
  KIC: -5,
  REF: 6,
  SPD: -13,
  POS: 3
};

/** Every card starts from its position's floor, then its nation lifts it. */
const ROLE_FLOOR: Record<SquadRole, number> = { GK: 69, DEF: 70, MID: 72, FWD: 73 };

/**
 * World stars who ship as Prime 99 special editions. They are named after the
 * Prime cards in Dream League Soccer's online events; the 99 is a card rating,
 * not a claim about the player's real statistics.
 */
export const PRIME_STARS: string[] = [
  'Neymar',
  'Lionel Messi',
  'Kylian Mbappé',
  'Erling Haaland',
  'Lamine Yamal',
  'Jude Bellingham',
  'Vinícius Júnior',
  'Mohamed Salah',
  'Harry Kane',
  'Kevin De Bruyne',
  'Cristiano Ronaldo',
  'Rodri'
];

const PRIME_SET = new Set(PRIME_STARS);

/** Stable pseudo-random number in [0, 1) so a player's card never changes. */
function seed(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return ((hash >>> 0) % 1000) / 1000;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function overallFor(teamOverall: number, player: SquadPlayer): number {
  const raw =
    ROLE_FLOOR[player.role] +
    (teamOverall - 78) * 0.8 +
    Math.min(9, player.caps / 22) +
    seed(player.name) * 2;
  return clamp(Math.round(raw), 55, 96);
}

/** Build the card for one squad player. */
export function playerCard(teamId: string, player: SquadPlayer): PlayerCard {
  const team = getTeam(teamId);
  const prime = PRIME_SET.has(player.name);
  const overall = prime ? 99 : overallFor(team.overall, player);
  const profile = player.role === 'GK' ? KEEPER_PROFILE : FIELD_PROFILE[player.role];

  const stats: CardStat[] = STAT_ORDER[player.role].map((label) => ({
    label,
    value: clamp(
      Math.round(overall + (profile[label] ?? 0) + (seed(player.name + label) * 4 - 2)),
      22,
      99
    )
  }));

  return {
    teamId,
    teamName: team.name,
    number: player.number,
    name: player.name,
    role: player.role,
    position: POSITION_LABEL[player.role],
    caps: player.caps,
    overall,
    tier: prime ? 'prime' : overall >= 84 ? 'gold' : 'standard',
    stats
  };
}

/** Every card in a nation's 26-man squad. */
export function squadCards(teamId: string): PlayerCard[] {
  return squadFor(teamId).map((player) => playerCard(teamId, player));
}

/** The card for one squad number, or null when the number is not in the squad. */
export function findCard(teamId: string, number: number): PlayerCard | null {
  const player = squadFor(teamId).find((entry) => entry.number === number);
  return player ? playerCard(teamId, player) : null;
}

/** A nation's best card — used for Prime showcases. */
export function bestCard(teamId: string): PlayerCard | null {
  const cards = squadCards(teamId);
  if (cards.length === 0) return null;
  return cards.reduce((best, card) => (card.overall > best.overall ? card : best));
}
