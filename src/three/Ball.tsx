import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { SimBall } from './sim/MatchSimulation';

function ballTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#f8fbff';
    ctx.fillRect(0, 0, 512, 256);
    const spots: [number, number, number][] = [
      [54, 62, 20], [150, 40, 18], [250, 70, 22], [360, 44, 18], [462, 66, 20],
      [100, 150, 22], [210, 170, 20], [320, 148, 22], [430, 168, 20],
      [50, 222, 16], [270, 236, 17], [390, 226, 16]
    ];
    ctx.fillStyle = '#111a27';
    for (const [x, y, r] of spots) {
      ctx.beginPath();
      for (let i = 0; i < 5; i += 1) {
        const angle = (i / 5) * Math.PI * 2 - Math.PI / 2;
        const px = x + Math.cos(angle) * r;
        const py = y + Math.sin(angle) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function Ball({ ball, shadows }: { ball: SimBall; shadows: boolean }) {
  const mesh = useRef<THREE.Mesh>(null);
  const texture = useMemo(() => ballTexture(), []);
  useEffect(() => () => texture.dispose(), [texture]);
  const spin = useRef(0);

  useFrame((_, delta) => {
    const node = mesh.current;
    if (!node) return;
    node.position.set(ball.pos.x, ball.pos.y, ball.pos.z);
    const speed = Math.hypot(ball.vel.x, ball.vel.z);
    spin.current += (speed / 0.22) * delta;
    node.rotation.x += delta * speed * 1.6;
    node.rotation.z = spin.current * 0.35;
  });

  return (
    <mesh ref={mesh} castShadow={shadows}>
      <sphereGeometry args={[0.22, 24, 18]} />
      <meshStandardMaterial map={texture} roughness={0.45} metalness={0.02} />
    </mesh>
  );
}
