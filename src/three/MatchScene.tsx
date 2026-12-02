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
}

function SimulationDriver({ sim }: { sim: MatchSimulation }) {
  useFrame((_, delta) => {
    sim.update(Math.min(delta, 0.05));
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

export function MatchScene({ sim, zoom, quality }: MatchSceneProps) {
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
      <color attach="background" args={['#060d19']} />
      <fog attach="fog" args={['#08111f', 120, 320]} />

      <ambientLight intensity={0.55} />
      <hemisphereLight args={['#9dc0ff', '#1d3527', 0.7]} />
      <directionalLight position={[38, 62, 26]} intensity={2.1} color="#fdf6e6" />
      <directionalLight position={[-40, 30, -34]} intensity={0.55} color="#b9d4ff" />

      <SimulationDriver sim={sim} />
      <ControlWatcher sim={sim} onSwitch={setControlledId} />
      <Stadium quality={quality} />
      <FootShadows sim={sim} />

      <Players sim={sim} kits={kits} controlledId={controlledId} />

      <Ball ball={sim.ball} shadows={shadows} />
      <CameraRig sim={sim} zoom={zoom} />
    </Canvas>
  );
}
