import type { FlagPattern, Team } from '../types';

/**
 * The 48 qualified nations for the 2026 World Cup, in the official group draw
 * (groups A–L). Ratings are editorial (attack / midfield / defence / goalkeeper)
 * scaled from the teams' standing in the world game — no match results or player
 * statistics are stored, only the nations themselves.
 */
type RawTeam = [
  code: string,
  name: string,
  group: string,
  confederation: string,
  attack: number,
  midfield: number,
  defence: number,
  goalkeeper: number,
  pattern: FlagPattern,
  c1: string,
  c2: string,
  c3: string
];

const RAW: RawTeam[] = [
  // Group A
  ['MEX', 'Mexico', 'A', 'CONCACAF', 82, 82, 80, 83, 'vertical', '#006847', '#ffffff', '#ce1126'],
  ['RSA', 'South Africa', 'A', 'CAF', 76, 76, 74, 75, 'chevron', '#007749', '#ffb612', '#de3831'],
  ['KOR', 'South Korea', 'A', 'AFC', 81, 80, 78, 79, 'circle', '#ffffff', '#cd2e3a', '#0047a0'],
  ['CZE', 'Czechia', 'A', 'UEFA', 78, 79, 78, 80, 'chevron', '#ffffff', '#d7141a', '#11457e'],
  // Group B
  ['CAN', 'Canada', 'B', 'CONCACAF', 79, 78, 77, 79, 'vertical', '#d80621', '#ffffff', '#d80621'],
  ['BIH', 'Bosnia & Herzegovina', 'B', 'UEFA', 75, 76, 74, 76, 'diagonal', '#002f6c', '#fecb00', '#ffffff'],
  ['QAT', 'Qatar', 'B', 'AFC', 74, 75, 72, 74, 'vertical', '#ffffff', '#8a1538', '#8a1538'],
  ['SUI', 'Switzerland', 'B', 'UEFA', 80, 82, 82, 84, 'cross', '#d52b1e', '#ffffff', '#d52b1e'],
  // Group C
  ['BRA', 'Brazil', 'C', 'CONMEBOL', 90, 88, 87, 88, 'circle', '#009c3b', '#ffdf00', '#002776'],
  ['MAR', 'Morocco', 'C', 'CAF', 84, 84, 85, 87, 'circle', '#c1272d', '#006233', '#ffffff'],
  ['HAI', 'Haiti', 'C', 'CONCACAF', 70, 70, 69, 72, 'horizontal', '#00209f', '#d21034', '#ffffff'],
  ['SCO', 'Scotland', 'C', 'UEFA', 76, 78, 77, 78, 'cross', '#0065bd', '#ffffff', '#0065bd'],
  // Group D
  ['USA', 'United States', 'D', 'CONCACAF', 82, 82, 80, 82, 'canton', '#b22234', '#ffffff', '#3c3b6e'],
  ['PAR', 'Paraguay', 'D', 'CONMEBOL', 76, 77, 79, 80, 'horizontal', '#d52b1e', '#ffffff', '#0038a8'],
  ['AUS', 'Australia', 'D', 'AFC', 78, 78, 79, 81, 'solid', '#00247d', '#ffcd00', '#ffffff'],
  ['TUR', 'Türkiye', 'D', 'UEFA', 82, 81, 78, 79, 'circle', '#e30a17', '#ffffff', '#e30a17'],
  // Group E
  ['GER', 'Germany', 'E', 'UEFA', 88, 89, 86, 87, 'horizontal', '#000000', '#dd0000', '#ffce00'],
  ['ECU', 'Ecuador', 'E', 'CONMEBOL', 79, 79, 81, 82, 'horizontal', '#ffdd00', '#034ea2', '#ed1c24'],
  ['CIV', "Côte d'Ivoire", 'E', 'CAF', 80, 80, 78, 79, 'vertical', '#f77f00', '#ffffff', '#009e60'],
  ['CUW', 'Curaçao', 'E', 'CONCACAF', 68, 69, 68, 71, 'solid', '#002b7f', '#f9e814', '#ffffff'],
  // Group F
  ['NED', 'Netherlands', 'F', 'UEFA', 85, 86, 86, 85, 'horizontal', '#ae1c28', '#ffffff', '#21468b'],
  ['JPN', 'Japan', 'F', 'AFC', 83, 84, 80, 81, 'circle', '#ffffff', '#bc002d', '#bc002d'],
  ['SWE', 'Sweden', 'F', 'UEFA', 82, 80, 80, 81, 'cross', '#006aa7', '#fecc00', '#006aa7'],
  ['TUN', 'Tunisia', 'F', 'CAF', 76, 77, 79, 80, 'circle', '#e70013', '#ffffff', '#e70013'],
  // Group G
  ['BEL', 'Belgium', 'G', 'UEFA', 86, 85, 83, 85, 'vertical', '#000000', '#fdda24', '#ef3340'],
  ['EGY', 'Egypt', 'G', 'CAF', 81, 78, 81, 83, 'horizontal', '#ce1126', '#ffffff', '#000000'],
  ['IRN', 'IR Iran', 'G', 'AFC', 79, 78, 78, 80, 'horizontal', '#239f40', '#ffffff', '#da0000'],
  ['NZL', 'New Zealand', 'G', 'OFC', 67, 68, 67, 70, 'canton', '#00247d', '#cc142b', '#ffffff'],
  // Group H
  ['ESP', 'Spain', 'H', 'UEFA', 89, 90, 87, 86, 'horizontal', '#aa151b', '#f1bf00', '#aa151b'],
  ['URU', 'Uruguay', 'H', 'CONMEBOL', 85, 83, 84, 82, 'canton', '#ffffff', '#0038a8', '#fcd116'],
  ['KSA', 'Saudi Arabia', 'H', 'AFC', 75, 75, 73, 74, 'solid', '#006c35', '#ffffff', '#006c35'],
  ['CPV', 'Cape Verde', 'H', 'CAF', 72, 72, 73, 75, 'horizontal', '#003893', '#ffffff', '#cf2027'],
  // Group I
  ['FRA', 'France', 'I', 'UEFA', 91, 89, 88, 87, 'vertical', '#0055a4', '#ffffff', '#ef4135'],
  ['SEN', 'Senegal', 'I', 'CAF', 83, 82, 83, 84, 'vertical', '#00853f', '#fdef42', '#e31b23'],
  ['NOR', 'Norway', 'I', 'UEFA', 86, 80, 76, 78, 'cross', '#ba0c2f', '#ffffff', '#00205b'],
  ['IRQ', 'Iraq', 'I', 'AFC', 72, 73, 72, 74, 'horizontal', '#ce1126', '#ffffff', '#000000'],
  // Group J
  ['ARG', 'Argentina', 'J', 'CONMEBOL', 90, 90, 87, 88, 'horizontal', '#74acdf', '#ffffff', '#74acdf'],
  ['ALG', 'Algeria', 'J', 'CAF', 80, 79, 76, 78, 'vertical', '#006233', '#ffffff', '#d21034'],
  ['AUT', 'Austria', 'J', 'UEFA', 81, 82, 80, 79, 'horizontal', '#ed2939', '#ffffff', '#ed2939'],
  ['JOR', 'Jordan', 'J', 'AFC', 73, 72, 72, 74, 'horizontal', '#000000', '#ffffff', '#007a3d'],
  // Group K
  ['POR', 'Portugal', 'K', 'UEFA', 88, 87, 85, 84, 'vertical', '#046a38', '#da291c', '#ffd100'],
  ['COL', 'Colombia', 'K', 'CONMEBOL', 85, 84, 82, 83, 'horizontal', '#fcd116', '#003893', '#ce1126'],
  ['UZB', 'Uzbekistan', 'K', 'AFC', 74, 75, 74, 76, 'horizontal', '#0099b5', '#ffffff', '#1eb53a'],
  ['COD', 'DR Congo', 'K', 'CAF', 74, 75, 76, 78, 'diagonal', '#007fff', '#f7d618', '#ce1021'],
  // Group L
  ['ENG', 'England', 'L', 'UEFA', 89, 88, 87, 86, 'cross', '#ffffff', '#cf081f', '#ffffff'],
  ['CRO', 'Croatia', 'L', 'UEFA', 82, 86, 82, 83, 'horizontal', '#ff0000', '#ffffff', '#171796'],
  ['GHA', 'Ghana', 'L', 'CAF', 78, 76, 74, 75, 'horizontal', '#ce1126', '#fcd116', '#006b3f'],
  ['PAN', 'Panama', 'L', 'CONCACAF', 73, 74, 74, 76, 'canton', '#ffffff', '#d21034', '#005293']
];

export const TEAMS: Team[] = RAW.map(
  ([code, name, group, confederation, attack, midfield, defence, goalkeeper, pattern, c1, c2, c3]) => ({
    id: code,
    code,
    name,
    group,
    confederation,
    ratings: { attack, midfield, defence, goalkeeper },
    overall: Math.round((attack + midfield + defence + goalkeeper) / 4),
    flag: { pattern, colors: [c1, c2, c3] },
    kit: { shirt: c1, trim: c2, shorts: c3, socks: c1 }
  })
);

export const TEAM_BY_ID: Record<string, Team> = Object.fromEntries(TEAMS.map((t) => [t.id, t]));

export const GROUPS: string[] = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L'];

export const TEAMS_BY_GROUP: Record<string, Team[]> = Object.fromEntries(
  GROUPS.map((g) => [g, TEAMS.filter((t) => t.group === g)])
);

export function getTeam(id: string): Team {
  const team = TEAM_BY_ID[id];
  if (!team) throw new Error(`Unknown team: ${id}`);
  return team;
}

/** Relative luminance, used to guarantee kit contrast between the two sides. */
function luminance(hex: string): number {
  const h = hex.replace('#', '');
  const r = parseInt(h.slice(0, 2), 16) / 255;
  const g = parseInt(h.slice(2, 4), 16) / 255;
  const b = parseInt(h.slice(4, 6), 16) / 255;
  const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

export interface KitColors {
  shirt: string;
  trim: string;
  shorts: string;
  socks: string;
  outline: string;
}

/**
 * Resolve both sides' kits, switching the away side to its change colours when
 * the two shirts would be hard to tell apart on a small screen.
 */
export function resolveKits(home: Team, away: Team): { home: KitColors; away: KitColors } {
  const homeKit: KitColors = { ...home.kit, outline: '#0a1220' };
  let awayKit: KitColors = { ...away.kit, outline: '#0a1220' };

  const tooClose = Math.abs(luminance(homeKit.shirt) - luminance(awayKit.shirt)) < 0.16;

  if (tooClose) {
    const change = away.flag.colors.find((c) => Math.abs(luminance(c) - luminance(homeKit.shirt)) > 0.16);
    awayKit = {
      shirt: change ?? (luminance(homeKit.shirt) > 0.5 ? '#101827' : '#f2f6fb'),
      trim: luminance(homeKit.shirt) > 0.5 ? '#f2f6fb' : '#101827',
      shorts: luminance(homeKit.shirt) > 0.5 ? '#101827' : '#f2f6fb',
      socks: luminance(homeKit.shirt) > 0.5 ? '#101827' : '#f2f6fb',
      outline: '#0a1220'
    };
  }

  return { home: homeKit, away: awayKit };
}
