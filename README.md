# World Cup 2026 — 3D Football Career

A playable 3D international football game built around the 2026 World Cup: a full stadium rendered
with React Three Fiber, 22 animated players, and the 48 qualified nations. Sprint 1 delivers the
playable foundation — stadium, players, camera, football mechanics, desktop and touch controls,
career mode, and the premium match UI.

Independent fan project. Not affiliated with FIFA. It ships no official badges, kits, logos, photos or
player likenesses — all 48 flags and kits are original geometric art generated from each nation's
colours, and the team ratings are editorial. Player names, shirt numbers, positions and caps come
from the published 2026 World Cup squad lists.

## Running the game

```bash
npm install
npm run dev        # http://localhost:3001
```

Open the URL in a desktop or mobile browser with WebGL. No backend, accounts or paid services are
needed: saves live in `localStorage`.

```bash
npm test           # 113 headless checks: tournament, 3D match engine, referee, career, saves
npm run build      # typecheck + production build into dist/
npm run preview    # serve the production build
```

## Controls

| Action | Keyboard | Touch |
| --- | --- | --- |
| Move | `WASD` / arrow keys | Virtual joystick (bottom left) |
| Pass | `Space` | **Pass** |
| Shoot | `J` | **Shoot** |
| Tackle | `K` | **Tackle** |
| Sprint | `Shift` | **Sprint** (hold) |
| Pause | `P` / `Esc` | Pause button |
| Camera zoom | Mouse wheel, `[` `]`, on-screen buttons | Zoom buttons |

Movement is camera-relative: forward always attacks the goal in front of you. Control automatically
switches to the teammate nearest the ball (or whoever wins possession).

## Modes

- **Career** — pick a nation and play a seven-round international league against seven strong
  opponents. You play one fixture per round on the pitch; the other results are simulated from the
  ratings. League table, results and season number persist, and you can start a new season after the
  final round. Cards carry over: two bookings in a season or a red card means a one-match ban, and a
  banned nation starts its next fixture a player short. The last six full-time reports are saved with
  the campaign and can be reopened from the career screen, across seasons and reloads.
- **World Cup** — the full 48-team tournament: 12 groups of four, three matchdays, goal difference
  and goals-for tiebreaks, the eight best third-placed teams, then round of 32 → round of 16 →
  quarter-final → semi-final → third-place match → final. Every one of your fixtures is played in
  3D; the rest are simulated.
- **Quick match** — any two of the 48 nations, full match with possession and shot stats.
- **Shootout** — a nine-zone penalty shootout (knockout draws in the World Cup go here too).
- **Training** — a free pitch with no clock: dribble, pass and shoot against a full side.
- **Team selection** — browse all 48 nations with flags, kits and ratings, and open any nation's
  full 26-man squad, grouped by position with caps and the starting XI marked. Tap any player for
  his card: an overall rating, a position and six attributes, in the style of a mobile football
  game. The ratings are editorial (nation strength, position, caps), and a dozen world stars also
  ship as gold **Prime 99** special editions — Neymar, Messi, Mbappé, Haaland, Yamal and more.
- **Settings** — sound, half length (1/2/3 real minutes), graphics quality, default camera zoom, and
  clearing saved data.

## The 3D match

- **Stadium** — a full-size 105 × 68 m pitch with alternating mowing stripes, complete markings
  (boxes, arcs, centre circle, spots), two goals with grid nets, three tiers of terracing on all four
  sides, animated crowd instances, LED advertising boards, four floodlight towers, night sky and stars.
- **Players** — 22 real World Cup footballers (11 v 11, picked from each nation's 26-man squad) in
  home and away kits with their real shirt numbers, a running cycle driven by actual velocity, and a
  gold marker under the player you control. The HUD names the player you are controlling.
- **Camera** — elevated third-person broadcast camera behind the attacking direction. It follows a
  blend of the ball and your player, damps smoothly, zooms with the wheel/buttons/keys, and widens on
  portrait screens so both goals stay in frame.
- **Mechanics** — fixed-step (120 Hz) simulation on the XZ plane: acceleration and sprint stamina,
  ball gravity/bounce/friction, possession and trapping, lead passes, shooting with distance-based
  accuracy, tackling, goalkeepers that narrow the angle, claim loose balls and save shots, goal and
  touchline detection, throw-ins, goal kicks, corners, half time, full time, scoreboard and stats.
- **Referee** — mistimed tackles from behind are fouls: free kicks come with a defensive wall 9.15 m
  back, fouls inside the box are penalties taken from the spot, and offside is judged when the pass
  is played (second-last defender, no offside in your own half or from throw-ins, corners and goal
  kicks). Mistimed tackles can also be booked: a second yellow or a straight red sends the player off
  for the rest of the match, the HUD shows the card count, and the match records every booking.
- **Full-time report** — when the whistle goes, a report lists every goal with its scorer and minute
  (own goals included), every yellow and red card with the reason, and a head-to-head line for
  possession, shots, cards and how many players each side finished with.

Rendering is optimised for modest hardware: all player body parts are instanced (a handful of draw
calls for 22 players), the static stadium is merged into a few meshes, and soft contact shadows
replace a shadow-map pass. The **Graphics** setting switches between High (anti-aliasing, higher pixel
ratio) and Balanced (capped pixel ratio, sparser crowd).

## Architecture

```
src/
  three/
    sim/MatchSimulation.ts   pure-TS 3D match engine: players, ball, AI, keepers, restarts, clock
    MatchScene.tsx           R3F canvas, lights, simulation driver
    Stadium.tsx              pitch, markings, goals and nets, stands, crowd, floodlights
    Players.tsx              instanced player meshes, kits, numbers, running animation
    Ball.tsx                 textured ball with rolling spin
    FootShadows.tsx          instanced contact shadows
    CameraRig.tsx            damped broadcast camera with zoom
  career/CareerManager.ts    league season, fixtures, table, simulation, validation
  tournament/               48-team tournament state machine and bracket
  data/teams.ts             48 nations, groups, flags, kits, editorial ratings
  data/squads.ts            real 2026 World Cup squads: names, numbers, positions, caps, starting XI
  data/cards.ts             player cards: overall, position, six attributes, Prime 99 editions
  components/               Menu, TeamSelect, MatchScreen (HUD + touch), MatchReport,
                            CareerScreen, TournamentScreen, SettingsScreen, PenaltyScreen, Flag,
                            PlayerCard
  save/SaveManager.ts       localStorage: tournament, career, settings
  audio/AudioManager.ts     synthesised Web Audio effects (no audio files)
```

React owns navigation, menus and the match HUD. The match itself is plain TypeScript driven by one
`requestAnimationFrame` loop inside React Three Fiber, so simulation and rendering never depend on
React re-renders. `MatchSimulation` imports nothing from three.js, which is why the whole engine can be
tested headlessly in Node.

## Ratings and data

The 48-team field and group draw follow the published 2026 qualification results and official draw.
The `attack / midfield / defence / goalkeeper` ratings are **editorial**; they are not FIFA rankings.
Player names, shirt numbers, positions and caps are taken from the published 2026 FIFA World Cup
squad lists (as compiled on Wikipedia's "2026 FIFA World Cup squads" page, retrieved 2 December
2026): 1,248 players across the 48 squads. For each nation the engine picks a 4-3-3 XI by caps,
which favours established internationals. No photos, likenesses, clubs or career statistics are
stored, and every match is simulated live.

## Tests

`npm test` bundles the TypeScript suite with esbuild and runs it in Node with an in-memory
`localStorage`. It covers:

- the roster (48 nations, 12 groups of four, valid group letters),
- the real squads: 26 players per nation, three keepers, unique shirt numbers, a named 4-3-3 XI
  drawn from each squad, and the engine fielding and naming those players,
- all 48 full tournament runs reaching a valid champion and a 32-team bracket,
- group standings maths and penalty-decided knockout ties,
- the 3D engine: 22 players, goalkeepers, full time, finite positions, players staying in bounds,
  input moving the controlled player, a goal-line crossing being awarded, restarts, practice mode,
- the referee: offside position maths, an offside call from a pass, a foul awarding a free kick with
  a 9.15 m wall, a box foul upgrading to a penalty on the spot, and play resuming from both,
- discipline: a first yellow, a second yellow sending a player off, a straight red, sent-off players
  leaving the pitch and the play, a foul that is both booked and punished with a free kick,
  suspensions starting a match short, career bans being recorded, served and reloaded, and the
  full-time report naming scorers, flagging own goals and carrying every card and the players left
  on the pitch,
- career history: played matches keep their reports (newest first, capped at six) across a new
  season and a save reload, while saves from before history existed still load,
- career mode: fixtures, round advancement, simulation of the rest of the round, table, champion,
- save/resume for tournaments, careers and settings.

## Deploy

The build uses `base: './'`, so the same `dist/` works at a domain root or in a sub-folder.

**Netlify** — connect the repository with build command `npm run build` and publish directory `dist`,
or drag `dist/` onto the dashboard. No redirects are needed.

**GitHub Pages** — from a clean build:

```bash
npm run build
npx gh-pages -d dist
```

Then point the repository's Pages setting at the `gh-pages` branch.

## Notes and limitations

- PWA: `public/manifest.json` and `public/sw.js` register in production builds only.
- All audio is synthesised at runtime; there are no audio downloads.
- The 2026 field and draw are fixed; ratings, AI and shot accuracy are tunable from one place per
  system (`src/data/teams.ts`, `src/three/sim/MatchSimulation.ts`).
- The cloud preview used during development caps WebGL at ~30 fps (a blank WebGL canvas also runs at
  that rate), so frame-rate numbers from that environment are a ceiling, not a hardware benchmark.
- Career discipline is tracked per nation rather than per player, and goalkeepers are not booked, so
  a ban removes an outfielder and the card totals are team aggregates.
