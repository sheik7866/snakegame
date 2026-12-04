import { useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { FIELD, type MatchSimulation } from './sim/MatchSimulation';

interface CameraRigProps {
  sim: MatchSimulation;
  /** 0 = widest, 1 = tightest. Driven by the HUD zoom control. */
  zoom: number;
  /** Touchline broadcast view instead of the behind-the-ball follow camera. */
  sideline?: boolean;
}

/**
 * Two broadcast cameras share one rig:
 * - follow: elevated behind the attacking direction, following the ball.
 * - sideline: a touchline camera that pans along the pitch and keeps the
 *   action centred, with the user's team always attacking left to right.
 */
export function CameraRig({ sim, zoom, sideline = false }: CameraRigProps) {
  const { camera, size } = useThree();
  const desired = useRef(new THREE.Vector3());
  const lookAt = useRef(new THREE.Vector3(0, 1.2, 0));
  const first = useRef(true);

  useFrame((_, delta) => {
    const ball = sim.ball.pos;
    const controlled = sim.players[sim.controlledId] ?? sim.players[0];
    const smooth = 1 - Math.exp(-delta * 3.4);
    const cameraNode = camera as THREE.PerspectiveCamera;
    let targetFov = 46;

    if (sideline) {
      /* Main-stand camera: set back into the touchline seats and under the
         roof, so the whole width of the pitch and the far stand stay framed
         while the camera pans along the length with the ball. */
      const side = sim.userSide === 'home' ? 1 : -1;
      const focusX = THREE.MathUtils.clamp(
        ball.x * 0.82 + controlled.pos.x * 0.18,
        -FIELD.halfLength + 5,
        FIELD.halfLength - 5
      );
      desired.current.set(focusX, 15.5 - zoom * 2.5, side * (FIELD.halfWidth + 16));
      lookAt.current.set(focusX, 1.25, 15);
      // The lens narrows with the zoom and the aim tips towards the near half,
      // so the stand camera frames the action instead of empty grass.
      // Wide screens have horizontal slack beyond the pitch, so they can carry
      // a tighter lens without losing the near touchline; squarer viewports
      // still need the height and keep the wider framing.
      const aspect = size.width / Math.max(1, size.height);
      const wide = THREE.MathUtils.clamp((aspect - 1.4) / 0.45, 0, 1);
      targetFov = 60 - zoom * 14 - wide * 4;
    } else {
      const attack = sim.userSide === 'home' ? 1 : -1;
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
    }

    if (first.current) {
      cameraNode.position.copy(desired.current);
      cameraNode.fov = targetFov;
      first.current = false;
    } else {
      cameraNode.position.lerp(desired.current, smooth);
    }
    if (sideline) {
      // Aim from the camera body, not the target. While the pan catches up the
      // two sit apart, and aiming at the target yaws the rig enough to tip the
      // near touchline across the frame.
      lookAt.current.x = cameraNode.position.x;
    }
    cameraNode.fov += (targetFov - cameraNode.fov) * smooth;
    cameraNode.updateProjectionMatrix();
    cameraNode.lookAt(lookAt.current);
  });

  return null;
}
