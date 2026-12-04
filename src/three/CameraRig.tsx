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
  /** Low, close chase camera for a tighter gameplay view. */
  close?: boolean;
}

/**
 * Three broadcast cameras share one rig:
 * - follow: elevated behind the attacking direction, following the ball.
 * - sideline: a touchline camera that pans along the pitch and keeps the
 *   action centred, with the user's team always attacking left to right.
 * - close: a low chase camera a few metres behind the ball.
 * A goal cuts to a celebration arc behind the goal, then eases back. A replay
 * of a highlight chases the recorded ball, then cuts to the same arc.
 */
export function CameraRig({ sim, zoom, sideline = false, close = false }: CameraRigProps) {
  const { camera, size } = useThree();
  const desired = useRef(new THREE.Vector3());
  const lookAt = useRef(new THREE.Vector3(0, 1.2, 0));
  const first = useRef(true);
  const celebrating = useRef(false);
  const goalCut = useRef(false);
  const goalAt = useRef(0);

  useFrame((_, delta) => {
    const ball = sim.ball.pos;
    const controlled = sim.players[sim.controlledId] ?? sim.players[0];
    const smooth = 1 - Math.exp(-delta * 3.4);
    const cameraNode = camera as THREE.PerspectiveCamera;
    let targetFov = 46;
    const inGoal = sim.phase === 'goal';
    const replay = sim.replay;

    if (replay) {
      celebrating.current = false;
      /* The goal that was attacked is the one the recorded ball reached, so
         the celebration arc always cuts to the right end. Until then, chase
         the ball up the pitch like a broadcast replay. */
      let deepest = replay.frames[0];
      for (const frame of replay.frames) {
        if (Math.abs(frame.ball.x) > Math.abs(deepest.ball.x)) deepest = frame;
      }
      const goalSign = deepest.ball.x >= 0 ? 1 : -1;
      const cutAt = Math.max(0, replay.moment - 0.45);
      if (sim.replayTime < cutAt) {
        const focusX = THREE.MathUtils.clamp(
          ball.x,
          -FIELD.halfLength + 5,
          FIELD.halfLength - 5
        );
        const focusZ = THREE.MathUtils.clamp(
          ball.z,
          -FIELD.halfWidth + 5,
          FIELD.halfWidth - 5
        );
        desired.current.set(
          focusX - goalSign * 17,
          10.8,
          THREE.MathUtils.clamp(focusZ - 5.5, -FIELD.halfWidth - 2, FIELD.halfWidth + 2)
        );
        lookAt.current.set(focusX + goalSign * 7, 1.1, focusZ * 0.9);
        targetFov = 52;
      } else {
        const progress = Math.min(1, (sim.replayTime - cutAt) / 2.6);
        const angle = -0.7 + progress * 1.15;
        const reach = 13.5 - progress * 2;
        desired.current.set(
          goalSign * (FIELD.halfLength + Math.cos(angle) * reach),
          6.2 + progress * 1.3,
          THREE.MathUtils.clamp(
            ball.z * 0.4 + Math.sin(angle) * reach,
            -FIELD.halfWidth - 6,
            FIELD.halfWidth + 6
          )
        );
        lookAt.current.set(goalSign * (FIELD.halfLength - 2.6), 1.4, ball.z * 0.5);
        targetFov = 47;
      }
    } else if (inGoal) {
      /* Cut behind the goal that was scored, then arc round towards the
         touchline. The shot stays in frame: the net, the scorer and the ball
         are all within a few metres of the goal line. */
      if (!celebrating.current) {
        celebrating.current = true;
        goalCut.current = false;
        goalAt.current = sim.now;
      }
      const progress = Math.min(1, (sim.now - goalAt.current) / 3.2);
      const goalSign = ball.x >= 0 ? 1 : -1;
      const angle = -0.7 + progress * 1.15;
      const reach = 13.5 - progress * 2;
      desired.current.set(
        goalSign * (FIELD.halfLength + Math.cos(angle) * reach),
        6.2 + progress * 1.3,
        THREE.MathUtils.clamp(
          ball.z * 0.4 + Math.sin(angle) * reach,
          -FIELD.halfWidth - 6,
          FIELD.halfWidth + 6
        )
      );
      lookAt.current.set(goalSign * (FIELD.halfLength - 2.6), 1.4, ball.z * 0.5);
      targetFov = 47;
    } else if (sideline) {
      celebrating.current = false;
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
    } else if (close) {
      celebrating.current = false;
      /* Low chase camera: a few metres off the ball and under head height of
         the stand, so the ball and the man on it fill the frame. */
      const attack = sim.userSide === 'home' ? 1 : -1;
      const focusX = ball.x * 0.8 + controlled.pos.x * 0.2;
      const focusZ = ball.z * 0.8 + controlled.pos.z * 0.2;
      const portrait = Math.max(0, 1 - size.width / Math.max(1, size.height));
      const distance = (10.4 - zoom * 1.6) * (1 + portrait * 0.35);
      const height = (5 + zoom * 1.1) * (1 + portrait * 0.3);
      desired.current.set(
        THREE.MathUtils.clamp(
          focusX - attack * distance,
          -FIELD.halfLength + 3,
          FIELD.halfLength - 3
        ),
        height,
        THREE.MathUtils.clamp(focusZ * 0.94, -FIELD.halfWidth + 3, FIELD.halfWidth - 3)
      );
      lookAt.current.set(focusX + attack * 6.5, 1.05, focusZ * 0.96);
      targetFov = 56 - zoom * 8;
    } else {
      celebrating.current = false;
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

    if (first.current || sim.replaying || (inGoal && !goalCut.current)) {
      // A replay and the goal camera are cuts, not glides; the first frame is a snap too.
      cameraNode.position.copy(desired.current);
      cameraNode.fov = targetFov;
      first.current = false;
      goalCut.current = true;
    } else {
      cameraNode.position.lerp(desired.current, smooth);
    }
    if (sideline && !inGoal) {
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
