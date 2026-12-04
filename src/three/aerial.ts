/**
 * Whether a player should go up for a ball. Kept pure so the trigger can be
 * checked headlessly: the ball has to be above head height and close enough
 * that a jump could reach it.
 */
export const shouldJump = (ballY: number, distance: number): boolean =>
  ballY > 1.5 && distance < 1.5;
