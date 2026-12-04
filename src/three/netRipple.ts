/**
 * How far a net vertex moves when the ball hits it. A sine wave travels out
 * from the impact, fading with distance and settling inside 2.4 s.
 *
 * Kept free of three.js so the curve can be tested without a renderer.
 */
export const NET_RIPPLE_DURATION = 2.4;
export const NET_RIPPLE_RADIUS = 5;

export function netRippleOffset(
  age: number,
  distance: number,
  amplitude: number
): number {
  if (age < 0 || age > NET_RIPPLE_DURATION || distance > NET_RIPPLE_RADIUS) return 0;
  const falloff = 1 - distance / NET_RIPPLE_RADIUS;
  return amplitude * Math.sin(age * 14 - distance * 1.9) * falloff * falloff;
}
