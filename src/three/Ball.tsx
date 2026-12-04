import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { SimBall } from './sim/MatchSimulation';

function ballTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    /* Off-white leather with a soft sheen. */
    const base = ctx.createLinearGradient(0, 0, 0, 512);
    base.addColorStop(0, '#ffffff');
    base.addColorStop(0.5, '#f6f9fd');
    base.addColorStop(1, '#e6edf7');
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, 1024, 512);

    /* Faint seam lattice. */
    ctx.strokeStyle = 'rgba(120,136,158,0.35)';
    ctx.lineWidth = 2;
    for (let x = 0; x < 1024; x += 170) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.bezierCurveTo(x + 40, 170, x - 40, 340, x, 512);
      ctx.stroke();
    }
    for (let y = 60; y < 512; y += 150) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(340, y + 34, 680, y - 34, 1024, y);
      ctx.stroke();
    }

    /* Black pentagon panels. */
    const panels: [number, number, number][] = [
      [86, 96, 60],
      [304, 62, 54],
      [520, 96, 60],
      [736, 62, 54],
      [952, 96, 60],
      [196, 258, 62],
      [412, 240, 56],
      [628, 262, 62],
      [844, 240, 56],
      [86, 418, 56],
      [304, 448, 54],
      [520, 420, 60],
      [736, 448, 54],
      [952, 418, 56]
    ];

    for (const [x, y, radius] of panels) {
      ctx.beginPath();
      for (let index = 0; index < 5; index += 1) {
        const angle = (index / 5) * Math.PI * 2 - Math.PI / 2 + 0.25;
        const px = x + Math.cos(angle) * radius;
        const py = y + Math.sin(angle) * radius * 0.92;
        if (index === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fillStyle = '#0e1725';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.16)';
      ctx.lineWidth = 3;
      ctx.stroke();
    }

    /* Light wear and a little grain so it is not perfectly plastic. */
    for (let speck = 0; speck < 2600; speck += 1) {
      const x = Math.random() * 1024;
      const y = Math.random() * 512;
      ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.22)' : 'rgba(120,134,152,0.12)';
      ctx.fillRect(x, y, 1.5, 1.5);
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

export function Ball({ ball, shadows }: { ball: SimBall; shadows: boolean }) {
  const group = useRef<THREE.Group>(null);
  const mesh = useRef<THREE.Mesh>(null);
  const contact = useRef<THREE.Mesh>(null);
  const texture = useMemo(() => ballTexture(), []);
  useEffect(() => () => texture.dispose(), [texture]);
  const rollAxis = useRef(new THREE.Vector3());

  useFrame((_, delta) => {
    const node = mesh.current;
    const root = group.current;
    if (!node || !root) return;
    root.position.set(ball.pos.x, ball.pos.y, ball.pos.z);

    // Soft contact shadow pinned to the grass, so the ball reads against it.
    const ground = contact.current;
    if (ground) {
      const height = Math.max(0, ball.pos.y);
      ground.position.y = -height + 0.02;
      ground.scale.setScalar(1 + height * 0.45);
      (ground.material as THREE.MeshBasicMaterial).opacity = Math.max(
        0.05,
        0.32 - height * 0.13
      );
    }

    const speed = Math.hypot(ball.vel.x, ball.vel.z);
    if (speed > 0.01) {
      // Roll around the axis perpendicular to travel, matching the ground speed.
      // Lift adds backspin, so a struck ball keeps turning through the air.
      rollAxis.current.set(ball.vel.z, 0, -ball.vel.x).normalize();
      node.rotateOnWorldAxis(rollAxis.current, ((speed - ball.vel.y * 0.9) * delta) / 0.22);
    }
  });

  return (
    <group ref={group}>
      <mesh ref={mesh} castShadow={shadows}>
        <sphereGeometry args={[0.22, 28, 20]} />
        <meshStandardMaterial map={texture} roughness={0.34} metalness={0.02} envMapIntensity={0.6} />
      </mesh>
      <mesh ref={contact} rotation={[-Math.PI / 2, 0, 0]} renderOrder={1}>
        <circleGeometry args={[0.3, 24]} />
        <meshBasicMaterial color="#03150b" transparent opacity={0.3} depthWrite={false} />
      </mesh>
    </group>
  );
}
