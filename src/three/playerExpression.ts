import type { SimPhase } from './sim/MatchSimulation';
import type { Side } from '../types';
import type { FaceExpression } from '../data/playerLook';

export type { FaceExpression };

export interface ExpressionContext {
  phase: SimPhase;
  side: Side;
  homeGoals: number;
  awayGoals: number;
  /** The side that has just scored, while the goal phase is running. */
  goalSide: Side | null;
  /** True for a few seconds after this player is booked. */
  booked: boolean;
  /** The player the user is steering. */
  controlled: boolean;
}

/**
 * A player's face during the match. Goal celebrations and full time are the
 * loud expressions; a booking produces a glare, and the man you control looks
 * focused. Everyone else keeps a calm match face.
 */
export function expressionFor(context: ExpressionContext): FaceExpression {
  if (context.phase === 'goal' && context.goalSide) {
    return context.side === context.goalSide ? 'happy' : 'sad';
  }

  if (context.phase === 'fulltime') {
    if (context.homeGoals === context.awayGoals) return 'neutral';
    const winner: Side = context.homeGoals > context.awayGoals ? 'home' : 'away';
    return context.side === winner ? 'happy' : 'sad';
  }

  if (context.booked) return 'angry';
  if (context.controlled) return 'focused';
  return 'neutral';
}
