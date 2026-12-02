import type { ReactNode } from 'react';
import type { Team } from '../types';

interface FlagProps {
  team: Team;
  size?: number;
  className?: string;
}

/**
 * Flag — original geometric flag art generated from each nation's colours.
 * Deliberately stylised: no copyrighted emblems or federation crests.
 */
export function Flag({ team, size = 26, className }: FlagProps) {
  const [c1, c2, c3] = team.flag.colors;
  const pattern = team.flag.pattern;
  const width = Math.round(size * 1.5);

  let art: ReactNode = null;

  switch (pattern) {
    case 'vertical':
      art = (
        <>
          <rect width="20" height="40" fill={c1} />
          <rect x="20" width="20" height="40" fill={c2} />
          <rect x="40" width="20" height="40" fill={c3} />
        </>
      );
      break;
    case 'horizontal':
      art = (
        <>
          <rect width="60" height="14" fill={c1} />
          <rect y="14" width="60" height="12" fill={c2} />
          <rect y="26" width="60" height="14" fill={c3} />
        </>
      );
      break;
    case 'diagonal':
      art = (
        <>
          <rect width="60" height="40" fill={c1} />
          <polygon points="0,40 60,0 60,40" fill={c2} />
          <polygon points="0,40 60,6 60,20 14,40" fill={c3} opacity="0.9" />
        </>
      );
      break;
    case 'cross':
      art = (
        <>
          <rect width="60" height="40" fill={c1} />
          <rect x="24" width="12" height="40" fill={c2} />
          <rect y="14" width="60" height="12" fill={c2} />
        </>
      );
      break;
    case 'circle':
      art = (
        <>
          <rect width="60" height="40" fill={c1} />
          <circle cx="30" cy="20" r="11" fill={c2} />
          <circle cx="30" cy="20" r="4.5" fill={c3} />
        </>
      );
      break;
    case 'canton':
      art = (
        <>
          <rect width="60" height="40" fill={c2} />
          {[0, 1, 2, 3, 4, 5, 6].map((i) => (
            <rect key={i} y={i * 5.7} width="60" height="2.9" fill={c1} />
          ))}
          <rect width="26" height="20" fill={c3} />
        </>
      );
      break;
    case 'chevron':
      art = (
        <>
          <rect width="60" height="40" fill={c1} />
          <polygon points="0,0 26,20 0,40" fill={c2} />
          <polygon points="0,0 11,20 0,40" fill={c3} opacity="0.95" />
        </>
      );
      break;
    default:
      art = (
        <>
          <rect width="60" height="40" fill={c1} />
          <rect y="30" width="60" height="10" fill={c2} />
          <circle cx="46" cy="12" r="6" fill={c3} />
        </>
      );
  }

  return (
    <span
      className={`flag ${className ?? ''}`}
      style={{ width, height: size, borderRadius: Math.max(3, size * 0.18) }}
    >
      <svg viewBox="0 0 60 40" width={width} height={size} aria-hidden="true" focusable="false">
        {art}
      </svg>
    </span>
  );
}
