import { useEffect, useState } from 'react';
import { AudioManager } from './audio/AudioManager';
import { CareerManager, type CareerState } from './career/CareerManager';
import { CareerScreen } from './components/CareerScreen';
import { Flag } from './components/Flag';
import { Menu, type GameModeId } from './components/Menu';
import { LandscapeGate } from './components/LandscapeGate';
import { MatchScreen } from './components/MatchScreen';
import { PenaltyScreen } from './components/PenaltyScreen';
import { SettingsScreen } from './components/SettingsScreen';
import { SquadScreen } from './components/SquadScreen';
import { TeamSelect } from './components/TeamSelect';
import { TournamentScreen } from './components/TournamentScreen';
import { TEAMS, getTeam } from './data/teams';
import { SaveManager, type Settings } from './save/SaveManager';
import { TournamentManager, type TournamentState } from './tournament/TournamentManager';
import type { MatchResult, Side, Team } from './types';

type MatchContext =
  | { kind: 'quick' }
  | { kind: 'practice' }
  | { kind: 'group'; fixtureId: string }
  | { kind: 'knockout'; matchId: string }
  | { kind: 'career'; fixtureId: string };

type View =
  | { name: 'menu' }
  | { name: 'select'; mode: GameModeId }
  | { name: 'settings' }
  | { name: 'squad'; teamId: string; from: 'menu' | 'career' }
  | { name: 'tournament' }
  | { name: 'career' }
  | {
      name: 'match';
      home: Team;
      away: Team;
      userSide: Side;
      practice: boolean;
      homeSuspended?: number;
      awaySuspended?: number;
      context: MatchContext;
    }
  | {
      name: 'penalties';
      home: Team;
      away: Team;
      userSide: Side;
      context: MatchContext;
      regulation?: MatchResult;
    }
  | {
      name: 'result';
      result: MatchResult;
      home: Team;
      away: Team;
      userSide: Side;
      shootout?: MatchResult;
      rematchMode: GameModeId;
    };

export default function App() {
  const [view, setView] = useState<View>({ name: 'menu' });
  const [tournament, setTournament] = useState<TournamentState | null>(() =>
    SaveManager.getTournament()
  );
  const [career, setCareer] = useState<CareerState | null>(() => SaveManager.getCareer());
  const [settings, setSettings] = useState<Settings>(() => SaveManager.getSettings());
  const [lineups, setLineups] = useState<Record<string, number[]>>(() => SaveManager.getLineups());

  useEffect(() => {
    AudioManager.enabled = settings.sound;
    SaveManager.saveSettings(settings);
  }, [settings]);

  function persist(next: TournamentState) {
    SaveManager.saveTournament(next);
    setTournament({ ...next });
  }

  function persistCareer(next: CareerState) {
    SaveManager.saveCareer(next);
    setCareer({ ...next });
  }

  function persistLineup(teamId: string, numbers: number[] | null) {
    SaveManager.saveLineup(teamId, numbers);
    setLineups((current) => {
      const next = { ...current };
      if (numbers) next[teamId] = numbers;
      else delete next[teamId];
      return next;
    });
  }

  function openSquad(from: 'menu' | 'career' = 'menu') {
    AudioManager.unlock();
    AudioManager.click();
    const teamId =
      career?.teamId ??
      tournament?.playerTeamId ??
      SaveManager.getLastTeams()?.[0] ??
      TEAMS[0].id;
    setView({ name: 'squad', teamId, from });
  }

  function chooseMode(mode: GameModeId) {
    if (mode === 'squad') {
      openSquad();
      return;
    }
    AudioManager.unlock();
    AudioManager.click();
    setView({ name: 'select', mode });
  }

  function confirmTeams(ids: string[]) {
    AudioManager.click();

    if (view.name !== 'select') return;
    const mode = view.mode;
    SaveManager.saveLastTeams(ids);

    if (mode === 'teams') {
      setView({ name: 'menu' });
      return;
    }

    if (mode === 'career') {
      persistCareer(CareerManager.create(ids[0]));
      setView({ name: 'career' });
      return;
    }

    if (mode === 'tournament') {
      const state = TournamentManager.create(ids[0]);
      persist(state);
      setView({ name: 'tournament' });
      return;
    }

    if (mode === 'quick') {
      setView({
        name: 'match',
        home: getTeam(ids[0]),
        away: getTeam(ids[1]),
        userSide: 'home',
        practice: false,
        context: { kind: 'quick' }
      });
      return;
    }

    if (mode === 'penalty') {
      setView({
        name: 'penalties',
        home: getTeam(ids[0]),
        away: getTeam(ids[1]),
        userSide: 'home',
        context: { kind: 'quick' }
      });
      return;
    }

    const opponent = TEAMS.filter((team) => team.id !== ids[0])[
      Math.floor(Math.random() * (TEAMS.length - 1))
    ];
    setView({
      name: 'match',
      home: getTeam(ids[0]),
      away: opponent,
      userSide: 'home',
      practice: true,
      context: { kind: 'practice' }
    });
  }

  function playTournamentMatch() {
    if (!tournament) return;
    const next = TournamentManager.nextPlayerMatch(tournament);
    if (!next) return;

    if (next.kind === 'group') {
      const fixture = next.fixture;
      setView({
        name: 'match',
        home: getTeam(fixture.homeId),
        away: getTeam(fixture.awayId),
        userSide: fixture.homeId === tournament.playerTeamId ? 'home' : 'away',
        practice: false,
        context: { kind: 'group', fixtureId: fixture.id }
      });
      return;
    }

    const match = next.match;
    if (!match.homeId || !match.awayId) return;
    setView({
      name: 'match',
      home: getTeam(match.homeId),
      away: getTeam(match.awayId),
      userSide: match.homeId === tournament.playerTeamId ? 'home' : 'away',
      practice: false,
      context: { kind: 'knockout', matchId: match.id }
    });
  }

  function simulateTournamentMatch() {
    if (!tournament) return;
    const next = TournamentManager.nextPlayerMatch(tournament);

    if (!next) {
      TournamentManager.advance(tournament);
      persist(tournament);
      return;
    }

    if (next.kind === 'group') {
      const { home, away } = TournamentManager.simulateScore(
        next.fixture.homeId,
        next.fixture.awayId,
        true
      );
      TournamentManager.recordGroupResult(tournament, next.fixture.id, home, away);
    } else {
      const match = next.match;
      if (!match.homeId || !match.awayId) return;
      const { home, away } = TournamentManager.simulateScore(match.homeId, match.awayId, false);
      TournamentManager.recordKnockoutResult(tournament, match.id, home, away);
    }

    persist(tournament);
  }

  function playCareerMatch() {
    if (!career) return;
    const fixture = CareerManager.playerFixture(career);
    if (!fixture) return;
    setView({
      name: 'match',
      home: getTeam(fixture.homeId),
      away: getTeam(fixture.awayId),
      userSide: fixture.homeId === career.teamId ? 'home' : 'away',
      practice: false,
      homeSuspended: CareerManager.disciplineOf(career, fixture.homeId).bans,
      awaySuspended: CareerManager.disciplineOf(career, fixture.awayId).bans,
      context: { kind: 'career', fixtureId: fixture.id }
    });
  }

  function simulateCareerRound() {
    if (!career) return;
    const next: CareerState = {
      ...career,
      fixtures: career.fixtures.map((fixture) => ({ ...fixture }))
    };
    CareerManager.simulateRound(next);
    persistCareer(next);
  }

  function finishMatch(result: MatchResult) {
    if (view.name !== 'match') return;
    const current = view;

    if (current.context.kind === 'practice') {
      setView({ name: 'menu' });
      return;
    }

    if (current.context.kind === 'career') {
      if (career) {
        const next: CareerState = {
          ...career,
          fixtures: career.fixtures.map((fixture) => ({ ...fixture }))
        };
        CareerManager.recordResult(
          next,
          current.context.fixtureId,
          result.homeGoals,
          result.awayGoals,
          {
            home: { yellow: result.homeYellows ?? 0, red: result.homeReds ?? 0 },
            away: { yellow: result.awayYellows ?? 0, red: result.awayReds ?? 0 }
          },
          result
        );
        persistCareer(next);
      }
      setView({ name: 'career' });
      return;
    }

    if (current.context.kind === 'quick') {
      setView({
        name: 'result',
        result,
        home: current.home,
        away: current.away,
        userSide: current.userSide,
        rematchMode: 'quick'
      });
      return;
    }

    if (!tournament) {
      setView({ name: 'menu' });
      return;
    }

    if (current.context.kind === 'group') {
      TournamentManager.recordGroupResult(
        tournament,
        current.context.fixtureId,
        result.homeGoals,
        result.awayGoals
      );
      persist(tournament);
      setView({ name: 'tournament' });
      return;
    }

    if (result.winner === 'draw') {
      setView({
        name: 'penalties',
        home: current.home,
        away: current.away,
        userSide: current.userSide,
        regulation: result,
        context: current.context
      });
      return;
    }

    TournamentManager.recordKnockoutResult(
      tournament,
      current.context.matchId,
      result.homeGoals,
      result.awayGoals
    );
    persist(tournament);
    setView({ name: 'tournament' });
  }

  function finishPenalties(pens: MatchResult) {
    if (view.name !== 'penalties') return;
    const current = view;

    if (current.context.kind === 'knockout' && tournament) {
      const regulation = current.regulation ?? { homeGoals: 0, awayGoals: 0, winner: 'draw' as const };
      TournamentManager.recordKnockoutResult(
        tournament,
        current.context.matchId,
        regulation.homeGoals,
        regulation.awayGoals,
        { home: pens.homePens ?? 0, away: pens.awayPens ?? 0 }
      );
      persist(tournament);
      setView({ name: 'tournament' });
      return;
    }

    setView({
      name: 'result',
      result: current.regulation ?? { homeGoals: 0, awayGoals: 0, winner: 'draw' },
      home: current.home,
      away: current.away,
      userSide: current.userSide,
      shootout: pens,
      rematchMode: 'penalty'
    });
  }

  function quitMatch() {
    if (view.name === 'match' && view.context.kind === 'career') {
      setView({ name: 'career' });
      return;
    }
    if (
      (view.name === 'match' && view.context.kind === 'group') ||
      (view.name === 'match' && view.context.kind === 'knockout') ||
      (view.name === 'penalties' && view.context.kind === 'knockout')
    ) {
      setView({ name: 'tournament' });
      return;
    }
    setView({ name: 'menu' });
  }

  function rematch() {
    if (view.name !== 'result') return;
    if (view.rematchMode === 'penalty') {
      setView({
        name: 'penalties',
        home: view.home,
        away: view.away,
        userSide: view.userSide,
        context: { kind: 'quick' }
      });
      return;
    }
    setView({
      name: 'match',
      home: view.home,
      away: view.away,
      userSide: view.userSide,
      practice: false,
      context: { kind: 'quick' }
    });
  }

  function restartTournament() {
    SaveManager.clearTournament();
    setTournament(null);
    setView({ name: 'select', mode: 'tournament' });
  }

  function toggleSound() {
    const next = { ...settings, sound: !settings.sound };
    setSettings(next);
    AudioManager.enabled = next.sound;
    if (next.sound) {
      AudioManager.unlock();
      AudioManager.click();
    }
  }

  function openCareer() {
    AudioManager.click();
    if (career) setView({ name: 'career' });
    else setView({ name: 'select', mode: 'career' });
  }

  return (
    <LandscapeGate>
      <div className="app-shell">
      {view.name === 'menu' && (
        <Menu
          tournament={tournament}
          career={career}
          settings={settings}
          onMode={chooseMode}
          onCareer={openCareer}
          onResume={() => setView({ name: 'tournament' })}
          onTeams={() => {
            AudioManager.click();
            setView({ name: 'select', mode: 'teams' });
          }}
          onSettings={() => {
            AudioManager.click();
            setView({ name: 'settings' });
          }}
          onToggleSound={toggleSound}
        />
      )}

      {view.name === 'squad' && (
        <SquadScreen
          teamId={view.teamId}
          lineups={lineups}
          onSave={persistLineup}
          onBack={() =>
            setView(view.from === 'career' && career ? { name: 'career' } : { name: 'menu' })
          }
        />
      )}

      {view.name === 'settings' && (
        <SettingsScreen
          settings={settings}
          onChange={setSettings}
          onBack={() => setView({ name: 'menu' })}
          onClearSaves={() => {
            SaveManager.clearAll();
            setTournament(null);
            setCareer(null);
          }}
        />
      )}

      {view.name === 'select' && (
        <TeamSelect
          mode={view.mode}
          lineups={lineups}
          onBack={() => setView({ name: 'menu' })}
          onConfirm={confirmTeams}
        />
      )}

      {view.name === 'match' && (
        <MatchScreen
          home={view.home}
          away={view.away}
          userSide={view.userSide}
          halfSeconds={settings.halfSeconds}
          practice={view.practice}
          knockout={view.context.kind === 'knockout'}
          homeSuspended={view.homeSuspended ?? 0}
          awaySuspended={view.awaySuspended ?? 0}
          homeLineup={lineups[view.home.id]}
          awayLineup={lineups[view.away.id]}
          zoom={settings.cameraZoom}
          cameraAngle={settings.cameraAngle}
          onCameraAngle={(cameraAngle) =>
            setSettings((value) => ({ ...value, cameraAngle, cameraAngleChosen: true }))
          }
          quality={settings.quality}
          controlScale={settings.controlScale}
          onFinish={finishMatch}
          onQuit={quitMatch}
        />
      )}

      {view.name === 'penalties' && (
        <PenaltyScreen
          home={view.home}
          away={view.away}
          userSide={view.userSide}
          regulation={view.regulation}
          onFinish={finishPenalties}
          onQuit={quitMatch}
        />
      )}

      {view.name === 'tournament' && tournament && (
        <TournamentScreen
          state={tournament}
          onPlay={playTournamentMatch}
          onSimulate={simulateTournamentMatch}
          onExit={() => setView({ name: 'menu' })}
          onRestart={restartTournament}
        />
      )}

      {view.name === 'career' && career && (
        <CareerScreen
          state={career}
          onPlay={playCareerMatch}
          onSimulateRound={simulateCareerRound}
          onNextSeason={() => persistCareer(CareerManager.nextSeason(career))}
          onAbandon={() => {
            SaveManager.clearCareer();
            setCareer(null);
            setView({ name: 'select', mode: 'career' });
          }}
          onExit={() => setView({ name: 'menu' })}
          onManageSquad={() => openSquad('career')}
        />
      )}

      {view.name === 'result' && (
        <div className="result-screen">
          <div className="result-card big">
            <p className="kicker">
              {view.shootout
                ? 'Shootout · ' + view.result.homeGoals + '–' + view.result.awayGoals
                : 'Full time'}
            </p>
            <div className="result-score">
              <Flag team={view.home} size={38} />
              <span>
                {view.shootout
                  ? `${view.shootout.homePens} – ${view.shootout.awayPens}`
                  : `${view.result.homeGoals} – ${view.result.awayGoals}`}
              </span>
              <Flag team={view.away} size={38} />
            </div>
            <h2>
              {(() => {
                const decided = view.shootout ?? view.result;
                if (decided.winner === 'draw') return 'Honours even';
                return decided.winner === 'home' ? view.home.name : view.away.name;
              })()}
            </h2>
            <p className="result-sub">
              {view.home.name} vs {view.away.name}
              {view.shootout
                ? ` · level at ${view.result.homeGoals}–${view.result.awayGoals} after 90`
                : ''}
            </p>
            {!view.shootout && (
              <div className="result-stats">
                <span>Possession {view.result.homePossession ?? 50}%</span>
                <span>
                  Shots {view.result.homeShots ?? 0} – {view.result.awayShots ?? 0}
                </span>
              </div>
            )}
            <div className="overlay-actions">
              <button type="button" className="btn btn-primary" onClick={rematch}>
                {view.rematchMode === 'penalty' ? 'Another shootout' : 'Rematch'}
              </button>
              <button type="button" className="btn btn-ghost" onClick={() => setView({ name: 'menu' })}>
                Main menu
              </button>
            </div>
          </div>
        </div>
      )}
      </div>
    </LandscapeGate>
  );
}
