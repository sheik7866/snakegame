import { useMemo, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { PerformanceMonitor, PerspectiveCamera } from '@react-three/drei';
import * as THREE from 'three';
import { resolveKits } from '../data/teams';
import { Ball } from './Ball';
import { CameraRig } from './CameraRig';
import { FootShadows } from './FootShadows';
import { Players } from './Players';
import { Stadium } from './Stadium';
import type { MatchSimulation } from './sim/MatchSimulation';

export type Quality = 'high' | 'balanced';

interface MatchSceneProps {
  sim: MatchSimulation;
  zoom: number;
  quality: Quality;
  /** Touchline camera instead of the follow camera. */
  sideline?: boolean;
  /** Low, close chase camera for a tighter gameplay view. */
  close?: boolean;
  /** Bumped by the simulation when a substitute takes a shirt. */
  revision?: number;
}

function SimulationDriver({ sim }: { sim: MatchSimulation }) {
  useFrame((_, delta) => {
    // Keep match time tied to real time even when the renderer is slow: the
    // engine catches up with fixed steps instead of running in slow motion.
    sim.update(Math.min(delta, 0.5));
  });
  return null;
}

function ControlWatcher({
  sim,
  onSwitch
}: {
  sim: MatchSimulation;
  onSwitch: (id: number) => void;
}) {
  useFrame(() => {
    if (sim.controlledId !== sim.lastReportedControl) {
      sim.lastReportedControl = sim.controlledId;
      onSwitch(sim.controlledId);
    }
  });
  return null;
}

export function MatchScene({
  sim,
  zoom,
  quality,
  revision = 0,
  sideline = false,
  close = false
}: MatchSceneProps) {
  const kits = useMemo(() => resolveKits(sim.home, sim.away), [sim.home, sim.away]);
  const [controlledId, setControlledId] = useState(sim.controlledId);
  // Contact shadows rather than a shadow-map pass: much cheaper on modest GPUs.
  const shadows = false;
  const maxDpr = quality === 'high' ? 1.75 : 1.25;
  // Drop resolution on weak GPUs instead of dropping frames.
  const [dpr, setDpr] = useState(maxDpr);

  return (
    <Canvas
      shadows={false}
      dpr={dpr}
      gl={{ antialias: quality === 'high', powerPreference: 'high-performance' }}
      onCreated={({ gl }) => {
        gl.toneMapping = THREE.ACESFilmicToneMapping;
        gl.toneMappingExposure = 1.08;
      }}
    >
      <PerspectiveCamera makeDefault fov={46} near={0.4} far={640} position={[0, 18, -34]} />
      <PerformanceMonitor
        onDecline={() => setDpr(1)}
        onIncline={() => setDpr(maxDpr)}
      />
      <color attach="background" args={['#050b16']} />
      <fog attach="fog" args={['#0a1726', 120, 420]} />

      <ambientLight intensity={0.44} />
      <hemisphereLight args={['#a8c6ff', '#22412e', 0.82]} />
      <directionalLight position={[38, 62, 26]} intensity={2.15} color="#fff3df" />
      <directionalLight position={[-40, 34, -40]} intensity={0.85} color="#a8caff" />
      {/* Low fill from the camera side, so the far stand and its crowd read. */}
      <directionalLight position={[0, 26, -78]} intensity={0.7} color="#d6e4ff" />

      <SimulationDriver sim={sim} />
      <ControlWatcher sim={sim} onSwitch={setControlledId} />
      <Stadium quality={quality} sim={sim} />
      <FootShadows sim={sim} />

      <Players sim={sim} kits={kits} controlledId={controlledId} revision={revision} />

      <Ball ball={sim.ball} shadows={shadows} />
      <CameraRig sim={sim} zoom={zoom} sideline={sideline} close={close} />
    </Canvas>
  );
}
