import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { MatchSimulation } from './sim/MatchSimulation';

function shadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const gradient = ctx.createRadialGradient(64, 64, 3, 64, 64, 62);
    gradient.addColorStop(0, 'rgba(1, 6, 11, 0.78)');
    gradient.addColorStop(0.45, 'rgba(1, 6, 11, 0.44)');
    gradient.addColorStop(0.78, 'rgba(1, 6, 11, 0.12)');
    gradient.addColorStop(1, 'rgba(1, 6, 11, 0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 128, 128);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/**
 * Soft contact shadows for the 22 players and the ball. One instanced draw
 * call instead of a full shadow-map pass, which keeps modest GPUs smooth.
 */
export function FootShadows({ sim }: { sim: MatchSimulation }) {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const texture = useMemo(() => shadowTexture(), []);
  const geometry = useMemo(() => {
    const plane = new THREE.PlaneGeometry(1.85, 1.85);
    plane.rotateX(-Math.PI / 2);
    return plane;
  }, []);
  const material = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        map: texture,
        transparent: true,
        opacity: 0.95,
        depthWrite: false
      }),
    [texture]
  );
  const dummy = useMemo(() => new THREE.Object3D(), []);

  useEffect(
    () => () => {
      texture.dispose();
      geometry.dispose();
      material.dispose();
    },
    [texture, geometry, material]
  );

  useFrame(() => {
    const mesh = meshRef.current;
    if (!mesh) return;

    sim.players.forEach((player, index) => {
      dummy.position.set(player.pos.x, 0.03, player.pos.z);
      dummy.scale.setScalar(player.isGK ? 1.05 : 1);
      dummy.updateMatrix();
      mesh.setMatrixAt(index, dummy.matrix);
    });

    const ball = sim.ball.pos;
    const lift = Math.max(0, ball.y - 0.22);
    const spread = 1 + lift * 0.45;
    dummy.position.set(ball.x, 0.03, ball.z);
    dummy.scale.set(0.42 * spread, 1, 0.42 * spread);
    dummy.updateMatrix();
    mesh.setMatrixAt(sim.players.length, dummy.matrix);

    mesh.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh
      ref={meshRef}
      args={[geometry, material, sim.players.length + 1]}
      frustumCulled={false}
      renderOrder={2}
    />
  );
}
