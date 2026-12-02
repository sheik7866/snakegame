import { useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { MatchSimulation } from './sim/MatchSimulation';

interface CameraRigProps {
  sim: MatchSimulation;
  /** 0 = widest, 1 = tightest. Driven by the HUD zoom control. */
  zoom: number;
}

/**
 * Third-person elevated broadcast camera. It sits behind the attacking
 * direction, follows the ball with a bias toward the player you control, and
 * damps toward its target so the framing never snaps.
 */
export function CameraRig({ sim, zoom }: CameraRigProps) {
  const { camera, size } = useThree();
  const desired = useRef(new THREE.Vector3());
  const lookAt = useRef(new THREE.Vector3(0, 1.2, 0));
  const first = useRef(true);

  useFrame((_, delta) => {
    const attack = sim.userSide === 'home' ? 1 : -1;
    const ball = sim.ball.pos;
    const controlled = sim.players[sim.controlledId] ?? sim.players[0];
    const focusX = ball.x * 0.74 + controlled.pos.x * 0.26;
    const focusZ = ball.z * 0.8 + controlled.pos.z * 0.2;

    const portrait = Math.max(0, 1 - size.width / Math.max(1, size.height));
    const zoomFactor = 1 - zoom * 0.28;
    const distance = 18 * zoomFactor * (1 + portrait * 0.85);
    const baseHeight = 11.2 * (0.94 + zoom * 0.16) * (1 + portrait * 0.6);
    const sideOffset = 5 * (1 + portrait * 0.5);

    const rawX = focusX - attack * distance;
    const clampedX = THREE.MathUtils.clamp(rawX, -58 - portrait * 6, 58 + portrait * 6);
    const pushed = Math.abs(rawX - clampedX);
    const height = baseHeight + pushed * 0.45;

    desired.current.set(
      clampedX,
      height,
      THREE.MathUtils.clamp(focusZ * 0.85 - sideOffset, -34, 34)
    );
    lookAt.current.set(focusX + attack * 8, 1.1, focusZ * 0.85);

    const cameraNode = camera as THREE.PerspectiveCamera;
    if (first.current) {
      cameraNode.position.copy(desired.current);
      first.current = false;
    } else {
      const smooth = 1 - Math.exp(-delta * 3.4);
      cameraNode.position.lerp(desired.current, smooth);
    }
    cameraNode.lookAt(lookAt.current);
  });

  return null;
}
