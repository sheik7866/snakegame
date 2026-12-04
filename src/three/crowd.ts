/**
 * Stand motion, kept free of three.js so it can be tested headlessly.
 *
 * The crowd is drawn in clusters; each cluster follows the match clock, so a
 * paused match holds every stand still and a goal sends them bouncing.
 */

/** How many groups the instanced crowd is split into. */
export const CROWD_CLUSTERS = 6;

export interface CrowdMotion {
  /** Vertical bob of a stand cluster, in metres. */
  lift: number;
  /** Sideways lean across the stand, in metres. */
  sway: number;
}

/**
 * Ambient motion for one cluster. `energy` is 1 for a few seconds after a
 * goal: the same stand bounces higher and faster.
 */
export function crowdMotion(time: number, phase: number, energy: number): CrowdMotion {
  const lift = 0.05 + energy * 0.16;
  const rate = 1.5 + energy * 2.4;
  return {
    lift: Math.sin(time * rate + phase) * lift,
    sway: Math.cos(time * rate * 0.63 + phase * 1.7) * (0.03 + energy * 0.07)
  };
}

/**
 * Cloth offset for a waving flag. `u` runs 0 at the pole to 1 at the free
 * edge, so the flag stays pinned to its pole and ripples outwards.
 */
export function flagWave(u: number, time: number, phase: number): number {
  const reach = Math.min(1, Math.max(0, u));
  const primary = Math.sin(u * 4.4 - time * 5.6 + phase);
  const secondary = Math.sin(u * 8.1 - time * 8.3 + phase * 0.6) * 0.35;
  return (primary + secondary) * 0.16 * reach;
}
