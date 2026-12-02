import type { FlagPattern, KitBase, KitColors, Team } from '../types';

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

/**
 * Recognisable home colourways for all 48 sides. These are simplified
 * interpretations of the national shirts, not replica artwork: the goal is to
 * identify the team from the touchline by its colour, pattern and trim. The
 * pattern/accent pair drives the shirt texture in the 3D player model.
 */
const TEAM_KITS: Record<string, KitBase> = {
  MEX: { shirt: '#006847', trim: '#ffffff', accent: '#ce1126', shorts: '#ffffff', socks: '#ce1126', pattern: 'solid' },
  RSA: { shirt: '#ffb612', trim: '#007749', accent: '#007749', shorts: '#007749', socks: '#ffb612', pattern: 'solid' },
  KOR: { shirt: '#d0172b', trim: '#ffffff', accent: '#0047a0', shorts: '#0047a0', socks: '#d0172b', pattern: 'solid' },
  CZE: { shirt: '#d7141a', trim: '#ffffff', accent: '#11457e', shorts: '#11457e', socks: '#d7141a', pattern: 'solid' },

  CAN: { shirt: '#d80621', trim: '#ffffff', accent: '#ffffff', shorts: '#d80621', socks: '#d80621', pattern: 'solid' },
  BIH: { shirt: '#002f6c', trim: '#fecb00', accent: '#fecb00', shorts: '#ffffff', socks: '#002f6c', pattern: 'solid' },
  QAT: { shirt: '#8a1538', trim: '#ffffff', accent: '#ffffff', shorts: '#ffffff', socks: '#8a1538', pattern: 'solid' },
  SUI: { shirt: '#d52b1e', trim: '#ffffff', accent: '#ffffff', shorts: '#ffffff', socks: '#d52b1e', pattern: 'cross' },

  BRA: { shirt: '#ffdf00', trim: '#009c3b', accent: '#009c3b', shorts: '#002776', socks: '#ffffff', pattern: 'solid' },
  MAR: { shirt: '#c1272d', trim: '#006233', accent: '#006233', shorts: '#006233', socks: '#c1272d', pattern: 'solid' },
  HAI: { shirt: '#00209f', trim: '#d21034', accent: '#d21034', shorts: '#00209f', socks: '#d21034', pattern: 'solid' },
  SCO: { shirt: '#0b2a5b', trim: '#ffffff', accent: '#ffffff', shorts: '#ffffff', socks: '#0b2a5b', pattern: 'solid' },

  USA: { shirt: '#f2f5f8', trim: '#1b2a5b', accent: '#b22234', shorts: '#1b2a5b', socks: '#f2f5f8', pattern: 'solid' },
  PAR: { shirt: '#d52b1e', trim: '#0038a8', accent: '#ffffff', shorts: '#0038a8', socks: '#ffffff', pattern: 'stripes' },
  AUS: { shirt: '#ffcd00', trim: '#00843d', accent: '#00843d', shorts: '#00843d', socks: '#ffcd00', pattern: 'solid' },
  TUR: { shirt: '#e30a17', trim: '#ffffff', accent: '#ffffff', shorts: '#ffffff', socks: '#e30a17', pattern: 'solid' },

  GER: { shirt: '#f2f4f7', trim: '#111111', accent: '#111111', shorts: '#111111', socks: '#f2f4f7', pattern: 'solid' },
  ECU: { shirt: '#ffdd00', trim: '#034ea2', accent: '#ed1c24', shorts: '#034ea2', socks: '#ffdd00', pattern: 'solid' },
  CIV: { shirt: '#f77f00', trim: '#ffffff', accent: '#009e60', shorts: '#ffffff', socks: '#009e60', pattern: 'solid' },
  CUW: { shirt: '#002b7f', trim: '#f9e814', accent: '#f9e814', shorts: '#002b7f', socks: '#f9e814', pattern: 'solid' },

  NED: { shirt: '#f36c21', trim: '#132448', accent: '#132448', shorts: '#132448', socks: '#f36c21', pattern: 'solid' },
  JPN: { shirt: '#1b2a6b', trim: '#d7003a', accent: '#ffffff', shorts: '#1b2a6b', socks: '#1b2a6b', pattern: 'solid' },
  SWE: { shirt: '#fecc00', trim: '#006aa7', accent: '#006aa7', shorts: '#006aa7', socks: '#fecc00', pattern: 'solid' },
  TUN: { shirt: '#e70013', trim: '#ffffff', accent: '#ffffff', shorts: '#ffffff', socks: '#e70013', pattern: 'solid' },

  BEL: { shirt: '#c8102e', trim: '#fdda24', accent: '#111111', shorts: '#111111', socks: '#c8102e', pattern: 'solid' },
  EGY: { shirt: '#ce1126', trim: '#ffffff', accent: '#000000', shorts: '#000000', socks: '#ce1126', pattern: 'solid' },
  IRN: { shirt: '#f4f6f8', trim: '#239f40', accent: '#da0000', shorts: '#ffffff', socks: '#ffffff', pattern: 'solid' },
  NZL: { shirt: '#f4f6f8', trim: '#101827', accent: '#101827', shorts: '#101827', socks: '#f4f6f8', pattern: 'solid' },

  ESP: { shirt: '#c60b1e', trim: '#f1bf00', accent: '#f1bf00', shorts: '#0b2a5b', socks: '#c60b1e', pattern: 'solid' },
  URU: { shirt: '#74acdf', trim: '#0b1f3a', accent: '#ffffff', shorts: '#101827', socks: '#101827', pattern: 'solid' },
  KSA: { shirt: '#006c35', trim: '#ffffff', accent: '#ffffff', shorts: '#ffffff', socks: '#006c35', pattern: 'solid' },
  CPV: { shirt: '#003893', trim: '#ffffff', accent: '#cf2027', shorts: '#003893', socks: '#cf2027', pattern: 'solid' },

  FRA: { shirt: '#1b2a5b', trim: '#ef4135', accent: '#ffffff', shorts: '#f3f5f9', socks: '#ef4135', pattern: 'solid' },
  SEN: { shirt: '#00853f', trim: '#fdef42', accent: '#ffffff', shorts: '#ffffff', socks: '#00853f', pattern: 'solid' },
  NOR: { shirt: '#ba0c2f', trim: '#ffffff', accent: '#00205b', shorts: '#ffffff', socks: '#ba0c2f', pattern: 'solid' },
  IRQ: { shirt: '#006c35', trim: '#ffffff', accent: '#000000', shorts: '#ffffff', socks: '#006c35', pattern: 'solid' },

  ARG: { shirt: '#5b9ecf', trim: '#0b1f3a', accent: '#ffffff', shorts: '#101827', socks: '#ffffff', pattern: 'stripes' },
  ALG: { shirt: '#f4f6f8', trim: '#006233', accent: '#006233', shorts: '#ffffff', socks: '#006233', pattern: 'solid' },
  AUT: { shirt: '#ed2939', trim: '#ffffff', accent: '#ffffff', shorts: '#ffffff', socks: '#ed2939', pattern: 'solid' },
  JOR: { shirt: '#f4f6f8', trim: '#ce1126', accent: '#007a3d', shorts: '#101827', socks: '#ffffff', pattern: 'solid' },

  POR: { shirt: '#c8102e', trim: '#006233', accent: '#ffd100', shorts: '#006233', socks: '#c8102e', pattern: 'solid' },
  COL: { shirt: '#fcd116', trim: '#003893', accent: '#ce1126', shorts: '#003893', socks: '#ce1126', pattern: 'solid' },
  UZB: { shirt: '#f4f6f8', trim: '#0099b5', accent: '#1eb53a', shorts: '#0099b5', socks: '#ffffff', pattern: 'solid' },
  COD: { shirt: '#007fff', trim: '#f7d618', accent: '#ce1021', shorts: '#007fff', socks: '#f7d618', pattern: 'solid' },

  ENG: { shirt: '#f4f6f8', trim: '#1b2a4a', accent: '#cf081f', shorts: '#1b2a4a', socks: '#f4f6f8', pattern: 'solid' },
  CRO: { shirt: '#f5f7fa', trim: '#171796', accent: '#ff0000', shorts: '#171796', socks: '#f5f7fa', pattern: 'checker' },
  GHA: { shirt: '#f4f6f8', trim: '#ce1126', accent: '#fcd116', shorts: '#f4f6f8', socks: '#f4f6f8', pattern: 'sash' },
  PAN: { shirt: '#d21034', trim: '#ffffff', accent: '#005293', shorts: '#005293', socks: '#d21034', pattern: 'solid' }
};

/**
 * Goalkeeper kits for all 48 sides. Keepers traditionally wear a colour that
 * belongs to the nation but is never the outfield shirt — yellow, green, black
 * or pale grey usually — so the last line reads at a glance. A few use the
 * nation's pattern (Mexico stripes, Argentina's sash, Croatia's hoops) to stay
 * identifiable on a phone-sized pitch.
 */
const KEEPER_KITS: Record<string, KitBase> = {
  MEX: { shirt: '#f2a007', trim: '#0b1f14', accent: '#101827', shorts: '#101827', socks: '#f2a007', pattern: 'stripes' },
  RSA: { shirt: '#0b6b4f', trim: '#ffb612', accent: '#ffb612', shorts: '#0b6b4f', socks: '#ffb612', pattern: 'solid' },
  KOR: { shirt: '#f5c518', trim: '#101827', accent: '#101827', shorts: '#101827', socks: '#f5c518', pattern: 'solid' },
  CZE: { shirt: '#cfd9e3', trim: '#d7141a', accent: '#d7141a', shorts: '#1b2a3a', socks: '#cfd9e3', pattern: 'solid' },

  CAN: { shirt: '#f1e4c3', trim: '#d80621', accent: '#d80621', shorts: '#101827', socks: '#f1e4c3', pattern: 'solid' },
  BIH: { shirt: '#f2c230', trim: '#002f6c', accent: '#002f6c', shorts: '#101827', socks: '#f2c230', pattern: 'solid' },
  QAT: { shirt: '#f4f6f8', trim: '#8a1538', accent: '#8a1538', shorts: '#8a1538', socks: '#f4f6f8', pattern: 'solid' },
  SUI: { shirt: '#f5d033', trim: '#d52b1e', accent: '#d52b1e', shorts: '#101827', socks: '#f5d033', pattern: 'solid' },

  BRA: { shirt: '#0f3d3e', trim: '#ffdf00', accent: '#ffdf00', shorts: '#0f3d3e', socks: '#0f3d3e', pattern: 'solid' },
  MAR: { shirt: '#ffd166', trim: '#006233', accent: '#006233', shorts: '#101827', socks: '#ffd166', pattern: 'solid' },
  HAI: { shirt: '#d1495b', trim: '#00209f', accent: '#00209f', shorts: '#00209f', socks: '#d1495b', pattern: 'solid' },
  SCO: { shirt: '#c7e59b', trim: '#0b2a5b', accent: '#0b2a5b', shorts: '#101827', socks: '#c7e59b', pattern: 'hoops' },

  USA: { shirt: '#101827', trim: '#b22234', accent: '#b22234', shorts: '#101827', socks: '#101827', pattern: 'solid' },
  PAR: { shirt: '#9ad0ea', trim: '#d52b1e', accent: '#0038a8', shorts: '#0038a8', socks: '#9ad0ea', pattern: 'solid' },
  AUS: { shirt: '#123c34', trim: '#ffcd00', accent: '#ffcd00', shorts: '#123c34', socks: '#123c34', pattern: 'solid' },
  TUR: { shirt: '#f4f6f8', trim: '#e30a17', accent: '#e30a17', shorts: '#101827', socks: '#f4f6f8', pattern: 'solid' },

  GER: { shirt: '#1b4332', trim: '#ffce00', accent: '#ffce00', shorts: '#1b4332', socks: '#1b4332', pattern: 'solid' },
  ECU: { shirt: '#116149', trim: '#ffdd00', accent: '#ffdd00', shorts: '#101827', socks: '#116149', pattern: 'solid' },
  CIV: { shirt: '#1b263b', trim: '#f77f00', accent: '#f77f00', shorts: '#1b263b', socks: '#1b263b', pattern: 'solid' },
  CUW: { shirt: '#f4d35e', trim: '#002b7f', accent: '#002b7f', shorts: '#101827', socks: '#f4d35e', pattern: 'solid' },

  NED: { shirt: '#1d3557', trim: '#f36c21', accent: '#f36c21', shorts: '#1d3557', socks: '#1d3557', pattern: 'solid' },
  JPN: { shirt: '#ffd166', trim: '#1b2a6b', accent: '#1b2a6b', shorts: '#101827', socks: '#ffd166', pattern: 'solid' },
  SWE: { shirt: '#141b2d', trim: '#fecc00', accent: '#fecc00', shorts: '#141b2d', socks: '#141b2d', pattern: 'solid' },
  TUN: { shirt: '#c7f9cc', trim: '#e70013', accent: '#e70013', shorts: '#101827', socks: '#c7f9cc', pattern: 'solid' },

  BEL: { shirt: '#f4d35e', trim: '#111111', accent: '#111111', shorts: '#111111', socks: '#f4d35e', pattern: 'checker' },
  EGY: { shirt: '#d8f3dc', trim: '#ce1126', accent: '#ce1126', shorts: '#101827', socks: '#d8f3dc', pattern: 'solid' },
  IRN: { shirt: '#1f6f43', trim: '#da0000', accent: '#da0000', shorts: '#1f6f43', socks: '#1f6f43', pattern: 'solid' },
  NZL: { shirt: '#101827', trim: '#cc142b', accent: '#cc142b', shorts: '#101827', socks: '#101827', pattern: 'solid' },

  ESP: { shirt: '#9bd18a', trim: '#c60b1e', accent: '#c60b1e', shorts: '#101827', socks: '#9bd18a', pattern: 'solid' },
  URU: { shirt: '#111827', trim: '#74acdf', accent: '#74acdf', shorts: '#111827', socks: '#111827', pattern: 'solid' },
  KSA: { shirt: '#f2c94c', trim: '#006c35', accent: '#006c35', shorts: '#101827', socks: '#f2c94c', pattern: 'solid' },
  CPV: { shirt: '#f4a261', trim: '#003893', accent: '#003893', shorts: '#101827', socks: '#f4a261', pattern: 'solid' },

  FRA: { shirt: '#d9e2ec', trim: '#ef4135', accent: '#ef4135', shorts: '#101827', socks: '#d9e2ec', pattern: 'solid' },
  SEN: { shirt: '#f2c94c', trim: '#00853f', accent: '#00853f', shorts: '#101827', socks: '#f2c94c', pattern: 'sash' },
  NOR: { shirt: '#cfe8ff', trim: '#ba0c2f', accent: '#ba0c2f', shorts: '#101827', socks: '#cfe8ff', pattern: 'solid' },
  IRQ: { shirt: '#f4d35e', trim: '#006c35', accent: '#006c35', shorts: '#006c35', socks: '#f4d35e', pattern: 'solid' },

  ARG: { shirt: '#6a2c70', trim: '#f2c230', accent: '#f2c230', shorts: '#101827', socks: '#6a2c70', pattern: 'sash' },
  ALG: { shirt: '#116149', trim: '#ffffff', accent: '#ffffff', shorts: '#116149', socks: '#116149', pattern: 'solid' },
  AUT: { shirt: '#f2c230', trim: '#ed2939', accent: '#ed2939', shorts: '#111827', socks: '#f2c230', pattern: 'solid' },
  JOR: { shirt: '#111827', trim: '#ce1126', accent: '#ce1126', shorts: '#111827', socks: '#111827', pattern: 'solid' },

  POR: { shirt: '#79d2b4', trim: '#006233', accent: '#006233', shorts: '#101827', socks: '#79d2b4', pattern: 'solid' },
  COL: { shirt: '#0f5132', trim: '#fcd116', accent: '#fcd116', shorts: '#0f5132', socks: '#0f5132', pattern: 'solid' },
  UZB: { shirt: '#116149', trim: '#0099b5', accent: '#0099b5', shorts: '#116149', socks: '#116149', pattern: 'solid' },
  COD: { shirt: '#f4d35e', trim: '#ce1021', accent: '#ce1021', shorts: '#101827', socks: '#f4d35e', pattern: 'solid' },

  ENG: { shirt: '#e9c46a', trim: '#1b2a4a', accent: '#1b2a4a', shorts: '#1b2a4a', socks: '#e9c46a', pattern: 'solid' },
  CRO: { shirt: '#f2c94c', trim: '#171796', accent: '#171796', shorts: '#101827', socks: '#f2c94c', pattern: 'hoops' },
  GHA: { shirt: '#b5172b', trim: '#fcd116', accent: '#fcd116', shorts: '#101827', socks: '#b5172b', pattern: 'solid' },
  PAN: { shirt: '#111827', trim: '#d21034', accent: '#d21034', shorts: '#111827', socks: '#111827', pattern: 'solid' }
};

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
    kit: TEAM_KITS[code] ?? { shirt: c1, trim: c2, shorts: c3, socks: c1 },
    keeper:
      KEEPER_KITS[code] ?? {
        shirt: '#101827',
        trim: c2,
        shorts: '#101827',
        socks: '#101827',
        pattern: 'solid'
      }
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

/** Fallback keeper colours, used only when a nation's keeper shirt is too close to an outfield shirt. */
const KEEPER_FALLBACKS = ['#101827', '#e8eef2', '#f2c230', '#1f7a4d', '#7b2d8e', '#c1121f'];

/**
 * Keep the goalkeeper readable at match distance: their shirt has to differ in
 * tone from both outfield shirts, and the away keeper also from the home
 * keeper, or the last line blurs into the outfield on a phone screen.
 */
function separateKeeper(kit: KitBase, avoid: string[]): KitBase {
  const clash = (hex: string) => avoid.some((other) => Math.abs(luminance(hex) - luminance(other)) < 0.16);
  if (!clash(kit.shirt)) return kit;
  const shirt = KEEPER_FALLBACKS.find((candidate) => !clash(candidate)) ?? kit.shirt;
  return { ...kit, shirt, pattern: 'solid' };
}

/**
 * Resolve both sides' kits, switching the away side to its change colours when
 * the two shirts would be hard to tell apart on a small screen, then give each
 * side a keeper kit that stands apart from both outfields.
 */
export function resolveKits(home: Team, away: Team): { home: KitColors; away: KitColors } {
  const homeKit: KitBase = { ...home.kit };
  let awayKit: KitBase = { ...away.kit };

  const tooClose = Math.abs(luminance(homeKit.shirt) - luminance(awayKit.shirt)) < 0.16;

  if (tooClose) {
    const change = away.flag.colors.find((c) => Math.abs(luminance(c) - luminance(homeKit.shirt)) > 0.16);
    const light = luminance(homeKit.shirt) > 0.5;
    awayKit = {
      shirt: change ?? (light ? '#101827' : '#f2f6fb'),
      trim: light ? '#f2f6fb' : '#101827',
      shorts: light ? '#101827' : '#f2f6fb',
      socks: light ? '#101827' : '#f2f6fb',
      pattern: 'solid',
      accent: light ? '#f2f6fb' : '#101827'
    };
  }

  const homeKeeper = separateKeeper(home.keeper, [homeKit.shirt, awayKit.shirt]);
  const awayKeeper = separateKeeper(away.keeper, [homeKit.shirt, awayKit.shirt, homeKeeper.shirt]);

  return {
    home: { ...homeKit, outline: '#0a1220', keeper: homeKeeper },
    away: { ...awayKit, outline: '#0a1220', keeper: awayKeeper }
  };
}
