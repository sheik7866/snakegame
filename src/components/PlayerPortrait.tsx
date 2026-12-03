import { useId } from 'react';
import type { Team } from '../types';
import type { SquadPlayer } from '../data/squads';
import { inkOn, lookFor, type FaceExpression } from '../data/playerLook';
import { ratingTone } from '../data/playerRatings';

interface PlayerPortraitProps {
  team: Team;
  player: Pick<SquadPlayer, 'name' | 'number' | 'role'>;
  size?: number;
  expression?: FaceExpression;
  /** Show the overall rating as a corner badge (best on portraits 60px+). */
  rating?: number | null;
  /** Show the shirt number as a corner badge. */
  showNumber?: boolean;
  className?: string;
}

/**
 * A generated cartoon portrait: same face as the 3D model, with an expression
 * driven by the match. No photographs or real likenesses are used.
 */
export function PlayerPortrait({
  team,
  player,
  size = 48,
  expression = 'neutral',
  rating = null,
  showNumber = false,
  className = ''
}: PlayerPortraitProps) {
  const rawId = useId();
  const uid = rawId.replace(/[^a-zA-Z0-9]/g, '');
  const look = lookFor(player.name, player.number, player.role === 'GK');
  const kit = player.role === 'GK' ? team.keeper : team.kit;
  const trim = kit.trim;
  const shirtInk = inkOn(kit.shirt);
  const hair = look.hair;
  const skin = look.skin;
  const skinShade = look.skinShade;

  const browStroke = {
    stroke: hair,
    strokeWidth: 2.3,
    strokeLinecap: 'round' as const,
    fill: 'none'
  };

  const brows =
    expression === 'happy' ? (
      <g {...browStroke}>
        <path d="M35 35.2 Q39.5 32.4 44 34.4" />
        <path d="M52 34.4 Q56.5 32.4 61 35.2" />
      </g>
    ) : expression === 'sad' ? (
      <g {...browStroke}>
        <path d="M35 37.1 L44 34.6" />
        <path d="M52 34.6 L61 37.1" />
      </g>
    ) : expression === 'angry' ? (
      <g {...browStroke}>
        <path d="M35 34 L44 37.2" />
        <path d="M52 37.2 L61 34" />
      </g>
    ) : expression === 'shocked' ? (
      <g {...browStroke}>
        <path d="M35 33.2 Q39.5 30.4 44 33.2" />
        <path d="M52 33.2 Q56.5 30.4 61 33.2" />
      </g>
    ) : expression === 'focused' ? (
      <g {...browStroke}>
        <path d="M35 36.2 Q39.5 35.6 44 36.6" />
        <path d="M52 36.6 Q56.5 35.6 61 36.2" />
      </g>
    ) : (
      <g {...browStroke}>
        <path d="M35 35.2 Q39.5 34.2 44 35" />
        <path d="M52 35 Q56.5 34.2 61 35.2" />
      </g>
    );

  const eyes =
    expression === 'happy' ? (
      <g stroke="#3a2418" strokeWidth="1.9" strokeLinecap="round" fill="none">
        <path d="M35 42.6 Q39.6 38.8 44.2 42.6" />
        <path d="M51.8 42.6 Q56.4 38.8 61 42.6" />
      </g>
    ) : (
      <g>
        <ellipse cx="39.6" cy="42.1" rx="4.7" ry={expression === 'angry' || expression === 'focused' ? 2.5 : 3.1} fill="#f4f6f8" />
        <ellipse cx="56.4" cy="42.1" rx="4.7" ry={expression === 'angry' || expression === 'focused' ? 2.5 : 3.1} fill="#f4f6f8" />
        <circle cx="40" cy="42.3" r={expression === 'shocked' ? 1.7 : 2.1} fill={look.eye} />
        <circle cx="56.8" cy="42.3" r={expression === 'shocked' ? 1.7 : 2.1} fill={look.eye} />
        <circle cx="40.6" cy="41.5" r="0.65" fill="#ffffff" opacity="0.85" />
        <circle cx="57.4" cy="41.5" r="0.65" fill="#ffffff" opacity="0.85" />
      </g>
    );

  const mouth =
    expression === 'happy' ? (
      <path d="M41.5 52.4 Q48 58.4 54.5 52.4" stroke="#5b2f28" strokeWidth="2.5" fill="none" strokeLinecap="round" />
    ) : expression === 'sad' ? (
      <path d="M42 55 Q48 49.6 54 55" stroke="#5b2f28" strokeWidth="2.2" fill="none" strokeLinecap="round" />
    ) : expression === 'angry' ? (
      <g stroke="#5b2f28" strokeLinecap="round">
        <path d="M41.5 54.6 L54.5 53" strokeWidth="2.5" fill="none" />
        <path d="M45 57.2 Q48 58.4 51 57.2" strokeWidth="1.2" fill="none" opacity="0.6" />
      </g>
    ) : expression === 'shocked' ? (
      <g>
        <ellipse cx="48" cy="54.3" rx="3.4" ry="4.3" fill="#4a211e" />
        <ellipse cx="48" cy="55.6" rx="1.8" ry="1.5" fill="#793c35" />
      </g>
    ) : expression === 'focused' ? (
      <path d="M42 54 Q48 53.2 54 54" stroke="#5b2f28" strokeWidth="2" fill="none" strokeLinecap="round" />
    ) : (
      <path d="M42 53.5 Q48 54.7 54 53.5" stroke="#5b2f28" strokeWidth="2.1" fill="none" strokeLinecap="round" />
    );

  const topHair =
    look.hairStyle === 'long' ? (
      <g>
        <path d="M29 38 Q29 20 48 19 Q67 20 67 38 L66 58 Q62 55 61 42 L35 42 Q34 55 30 58 Z" fill={hair} />
        <path d="M32 34 Q35 24 48 23 Q61 24 64 34 Q56 28 48 28 Q40 28 32 34 Z" fill={hair} />
      </g>
    ) : look.hairStyle === 'curls' ? (
      <g fill={hair}>
        <circle cx="33" cy="32" r="5.6" />
        <circle cx="40" cy="26.5" r="6.1" />
        <circle cx="49" cy="24.5" r="6.3" />
        <circle cx="58" cy="26" r="6.1" />
        <circle cx="64" cy="32" r="5.4" />
        <circle cx="31" cy="38" r="4.6" />
        <circle cx="66" cy="38" r="4.4" />
      </g>
    ) : look.hairStyle === 'bald' ? null : look.hairStyle === 'side' ? (
      <g fill={hair}>
        <path d="M30.5 39 Q31 22 50 21.5 Q66 22.5 66 37 Q61 30 53 28.5 Q42 27.5 37 36 Q33.5 32 30.5 39 Z" />
        <path d="M38 34 Q44 25.5 60 26 Q51 30.5 48 37 Q43 33 38 34 Z" />
      </g>
    ) : (
      <path
        d="M31 39 Q31 23 48 23 Q65 23 65 39 Q59 31 48 31 Q37 31 31 39 Z"
        fill={hair}
        opacity={look.hairStyle === 'buzz' ? 0.9 : 1}
      />
    );

  return (
    <span
      className={`player-portrait ${className}`.trim()}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <span className="player-portrait-frame">
        <svg viewBox="0 0 96 96" width={size} height={size} focusable="false" role="presentation">
          <defs>
            <radialGradient id={`pp-bg-${uid}`} cx="32%" cy="18%" r="94%">
              <stop offset="0%" stopColor={kit.shirt} stopOpacity="0.62" />
              <stop offset="58%" stopColor={kit.shirt} stopOpacity="0.18" />
              <stop offset="100%" stopColor="#06101a" stopOpacity="0" />
            </radialGradient>
            <linearGradient id={`pp-shirt-${uid}`} x1="0" y1="70" x2="0" y2="96" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor={kit.shirt} />
              <stop offset="100%" stopColor="#07111b" />
            </linearGradient>
            <clipPath id={`pp-head-${uid}`}>
              <ellipse cx="48" cy="42" rx="17.6" ry="20" />
            </clipPath>
          </defs>

          <rect width="96" height="96" fill="#0a1520" />
          <rect width="96" height="96" fill={`url(#pp-bg-${uid})`} />
          <path d="M0 78 L96 30 L96 96 L0 96 Z" fill={kit.accent ?? trim} opacity="0.08" />
          <circle cx="48" cy="46" r="40" fill="none" stroke={trim} strokeOpacity="0.12" />

          <path d="M6 96 C8 81 23 71 48 71 C73 71 88 81 90 96 Z" fill={`url(#pp-shirt-${uid})`} />
          <path d="M39 70 Q48 80 57 70" stroke={trim} strokeWidth="3.4" fill="none" />
          <path d="M7 95 C10 83 20 76 30 73" stroke={trim} strokeWidth="2" fill="none" opacity="0.75" />
          <path d="M89 95 C86 83 76 76 66 73" stroke={trim} strokeWidth="2" fill="none" opacity="0.75" />
          {rating === null && size >= 54 ? (
            <text
              x="48"
              y="92"
              textAnchor="middle"
              fontFamily="Anton, sans-serif"
              fontSize="13"
              fill={shirtInk}
              opacity="0.92"
            >
              {player.number}
            </text>
          ) : null}

          <path d="M40 56 L56 56 L56 67 Q48 72 40 67 Z" fill={skinShade} />

          <ellipse cx="30.6" cy="44" rx="3.6" ry="5.4" fill={skinShade} />
          <ellipse cx="65.4" cy="44" rx="3.6" ry="5.4" fill={skinShade} />
          <ellipse cx="48" cy="42" rx="17.6" ry="20" fill={skin} />

          {look.beard === 'stubble' ? (
            <path d="M31 43 Q33 62 48 63 Q63 62 65 43 Q61 57 48 58 Q35 57 31 43 Z" fill={hair} opacity="0.22" />
          ) : look.beard === 'full' ? (
            <g fill={hair}>
              <path d="M30.5 42 Q32 64 48 65 Q64 64 65.5 42 Q62 59 48 60 Q34 59 30.5 42 Z" opacity="0.92" />
              <path d="M42.5 51 Q48 49.2 53.5 51 Q48 52.4 42.5 51 Z" opacity="0.85" />
            </g>
          ) : null}

          {look.hairStyle === 'long' ? (
            <g clipPath={`url(#pp-head-${uid})`}>
              <path d="M30 44 Q31 20 48 20 Q65 20 66 44 L66 60 L60 60 Q62 38 58 32 Q50 27 38 32 Q34 38 36 60 L30 60 Z" fill={hair} />
            </g>
          ) : null}

          {topHair}

          {expression === 'angry' ? (
            <g clipPath={`url(#pp-head-${uid})`} stroke={skinShade} strokeWidth="1.6" opacity="0.6">
              <path d="M35 41.3 Q39.6 40 44.2 41.3" fill="none" />
              <path d="M51.8 41.3 Q56.4 40 61 41.3" fill="none" />
            </g>
          ) : null}

          {brows}
          {eyes}
          <path d="M48 42.6 L46.9 48.5 Q48 49.7 49.3 48.5" stroke={skinShade} strokeWidth="1.6" fill="none" strokeLinecap="round" />
          <ellipse cx="35" cy="48" rx="3.4" ry="2.2" fill={skinShade} opacity="0.24" />
          <ellipse cx="61" cy="48" rx="3.4" ry="2.2" fill={skinShade} opacity="0.24" />
          {mouth}
          <path d="M44 59 Q48 60.4 52 59" stroke={skinShade} strokeWidth="1.2" fill="none" opacity="0.45" strokeLinecap="round" />
        </svg>
      </span>

      {showNumber ? (
        <span className="pp-number" style={{ fontSize: Math.max(8, Math.round(size * 0.24)) }}>
          {player.number}
        </span>
      ) : null}

      {rating != null ? (
        <span
          className="pp-rating"
          style={{
            fontSize: Math.max(9, Math.round(size * 0.23)),
            color: ratingTone(rating),
            borderColor: ratingTone(rating)
          }}
        >
          {rating}
        </span>
      ) : null}
    </span>
  );
}
