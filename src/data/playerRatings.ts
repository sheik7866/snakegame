/**
 * Editorial player ratings.
 *
 * Squad lists only carry facts (name, shirt, role, caps), so an individual
 * rating is generated from the nation's team ratings, the player's position,
 * his experience and a stable per-player variation. The result is a plausible
 * rating card rather than an official statistic -- and it is deterministic, so
 * the same player always has the same card.
 */
import type { Team, TeamRatings } from '../types';
import type { SquadPlayer, SquadRole } from './squads';
import { hashString } from './playerLook';

export interface PlayerAttribute {
  /** Short label used in compact cards, e.g. PAC. */
  key: string;
  /** Full attribute name for tooltips. */
  label: string;
  value: number;
}

export interface PlayerRatings {
  overall: number;
  attributes: PlayerAttribute[];
}

const ROLE_ANCHOR: Record<SquadRole, keyof TeamRatings> = {
  GK: 'goalkeeper',
  DEF: 'defence',
  MID: 'midfield',
  FWD: 'attack'
};

const OUTFIELD_ATTRIBUTES: [string, string][] = [
  ['PAC', 'Pace'],
  ['SHO', 'Shooting'],
  ['PAS', 'Passing'],
  ['DRI', 'Dribbling'],
  ['DEF', 'Defending'],
  ['PHY', 'Physical']
];

const KEEPER_ATTRIBUTES: [string, string][] = [
  ['DIV', 'Diving'],
  ['HAN', 'Handling'],
  ['KIC', 'Kicking'],
  ['REF', 'Reflexes'],
  ['POS', 'Positioning'],
  ['PHY', 'Physical']
];

/** Role profile: the six values are offsets from the player's overall. */
const PROFILES: Record<SquadRole, number[]> = {
  GK: [4, 5, -4, 7, 3, 1],
  DEF: [-2, -16, -5, -7, 7, 6],
  MID: [-1, -7, 6, 5, -5, 0],
  FWD: [6, 8, -3, 5, -17, 1]
};

const cache = new Map<string, PlayerRatings>();

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

export function ratingsFor(team: Team, player: SquadPlayer): PlayerRatings {
  const cacheKey = `${team.id}:${player.number}:${player.name}`;
  const cached = cache.get(cacheKey);
  if (cached) return cached;

  const hash = hashString(cacheKey);
  const anchor = team.ratings[ROLE_ANCHOR[player.role]];
  const experience = Math.min(8.5, Math.log2(player.caps + 1) * 1.15);
  const veteran = Math.max(0, player.caps - 90) * 0.035;
  const jitter = (hash % 7) - 3;
  const overall = clamp(Math.round(anchor + experience + veteran - 8 + jitter), 55, 94);

  const labels = player.role === 'GK' ? KEEPER_ATTRIBUTES : OUTFIELD_ATTRIBUTES;
  const offsets = PROFILES[player.role];
  const attributes = labels.map(([key, label], index) => {
    const spread = ((hash >>> (4 + index * 3)) % 7) - 3;
    return {
      key,
      label,
      value: clamp(Math.round(overall + offsets[index] + spread), 34, 99)
    };
  });

  const ratings: PlayerRatings = { overall, attributes };
  cache.set(cacheKey, ratings);
  return ratings;
}

export function overallFor(team: Team, player: SquadPlayer): number {
  return ratingsFor(team, player).overall;
}

/** Colour for a rating chip, from silver to gold. */
export function ratingTone(value: number): string {
  if (value >= 88) return '#ffd166';
  if (value >= 81) return '#5cd6a0';
  if (value >= 74) return '#6db4ff';
  return '#93a3b8';
}
