/**
 * Procedural player faces.
 *
 * Every footballer gets a stable, generated look from his name and shirt
 * number: skin tone, hair colour and style, facial hair, eye colour and build.
 * Both the 3D models and the 2D portraits read from this one source, so a
 * player's face is the same in the squad screen and on the pitch. These are
 * invented cartoon faces, not photos or likenesses.
 */

export type HairStyle = 'cropped' | 'buzz' | 'curls' | 'side' | 'long' | 'bald';
export type BeardStyle = 'none' | 'stubble' | 'full';
export type FaceExpression = 'neutral' | 'focused' | 'happy' | 'sad' | 'angry' | 'shocked';

export interface PlayerLook {
  /** Character height in metres, used to scale the 3D model. */
  height: number;
  skin: string;
  /** A darker tone for ears, necks and shading. */
  skinShade: string;
  hair: string;
  hairStyle: HairStyle;
  beard: BeardStyle;
  eye: string;
  boot: string;
}

const SKIN_TONES = [
  '#8c5a3c',
  '#a96f4d',
  '#c98f6a',
  '#e0ac86',
  '#f0c5a2',
  '#6f452c',
  '#d09a72',
  '#b97a58'
];

const HAIR_COLORS = [
  '#14100d',
  '#211812',
  '#35251a',
  '#4b3320',
  '#76522f',
  '#b08a57',
  '#0b0908'
];

const EYE_COLORS = ['#2a1a12', '#3d2416', '#1d2a1c', '#2b3d52', '#4a3826'];

const HAIR_STYLES: HairStyle[] = [
  'cropped',
  'cropped',
  'cropped',
  'buzz',
  'side',
  'side',
  'curls',
  'cropped',
  'long',
  'bald',
  'buzz',
  'cropped'
];

/** Small, stable FNV-1a hash. */
export function hashString(value: string): number {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function channels(hex: string): [number, number, number] {
  const value = hex.replace('#', '');
  return [
    parseInt(value.slice(0, 2), 16),
    parseInt(value.slice(2, 4), 16),
    parseInt(value.slice(4, 6), 16)
  ];
}

/** Relative luminance for choosing ink over a shirt. */
export function luminance(hex: string): number {
  const [r, g, b] = channels(hex);
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}

/** Black or white text that stays readable on the supplied colour. */
export function inkOn(hex: string): string {
  return luminance(hex) > 0.55 ? '#101827' : '#f7fbff';
}

/** Multiply a hex colour towards black, keeping it in gamut. */
export function shade(hex: string, factor: number): string {
  const [r, g, b] = channels(hex).map((channel) =>
    Math.max(0, Math.min(255, Math.round(channel * factor)))
  );
  return `#${[r, g, b].map((channel) => channel.toString(16).padStart(2, '0')).join('')}`;
}

export function lookFor(name: string, number: number, isGK = false): PlayerLook {
  const hash = hashString(`${name}-${number}`);
  const skin = SKIN_TONES[(hash >>> 9) % SKIN_TONES.length];
  const hair = HAIR_COLORS[(hash >>> 14) % HAIR_COLORS.length];
  const style = HAIR_STYLES[(hash >>> 5) % HAIR_STYLES.length];
  const beardRoll = (hash >>> 23) % 7;
  const beard: BeardStyle = beardRoll === 0 ? 'full' : beardRoll === 1 || beardRoll === 2 ? 'stubble' : 'none';

  return {
    height: 0.98 + ((hash >>> 3) % 7) * 0.01 + (isGK ? 0.02 : 0),
    skin,
    skinShade: shade(skin, 0.78),
    hair,
    hairStyle: style,
    beard,
    eye: EYE_COLORS[(hash >>> 21) % EYE_COLORS.length],
    boot: (hash >>> 19) % 4 === 0 ? '#eef1f4' : '#10151c'
  };
}
