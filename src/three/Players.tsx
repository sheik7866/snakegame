import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { KitColors } from '../data/teams';
import type { MatchSimulation } from './sim/MatchSimulation';

const SKIN_TONES = ['#c58b63', '#e0ac86', '#8d5a3b', '#f0c5a2', '#6f452c', '#d09a72'];

function luminance(hex: string): number {
  const value = hex.replace('#', '');
  const r = parseInt(value.slice(0, 2), 16) / 255;
  const g = parseInt(value.slice(2, 4), 16) / 255;
  const b = parseInt(value.slice(4, 6), 16) / 255;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function numberTexture(number: number, shirt: string, trim: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 160;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 128, 160);
    const ink =
      Math.abs(luminance(trim) - luminance(shirt)) < 0.18
        ? luminance(shirt) > 0.55
          ? '#101827'
          : '#f7fbff'
        : trim;
    ctx.fillStyle = ink;
    ctx.font = 'bold 108px Inter, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(number), 64, 84);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

interface PlayersProps {
  sim: MatchSimulation;
  kits: { home: KitColors; away: KitColors };
  controlledId: number;
}

/**
 * All 22 footballers, drawn with instanced body parts so the whole team is a
 * handful of draw calls. Limbs are animated per instance (running cycle), and
 * shirt numbers are individual textured planes so each kit stays readable.
 */
export function Players({ sim, kits, controlledId }: PlayersProps) {
  const count = sim.players.length;
  const torso = useRef<THREE.InstancedMesh>(null);
  const shorts = useRef<THREE.InstancedMesh>(null);
  const heads = useRef<THREE.InstancedMesh>(null);
  const hair = useRef<THREE.InstancedMesh>(null);
  const legs = useRef<THREE.InstancedMesh>(null);
  const boots = useRef<THREE.InstancedMesh>(null);
  const arms = useRef<THREE.InstancedMesh>(null);
  const ring = useRef<THREE.Mesh>(null);
  const numberRefs = useRef<(THREE.Mesh | null)[]>([]);

  const geometries = useMemo(() => {
    const torsoGeometry = new THREE.BoxGeometry(0.52, 0.68, 0.33);
    const shortsGeometry = new THREE.BoxGeometry(0.5, 0.3, 0.36);
    const headGeometry = new THREE.SphereGeometry(0.155, 10, 8);
    const hairGeometry = new THREE.SphereGeometry(0.15, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55);
    const legGeometry = new THREE.BoxGeometry(0.17, 0.88, 0.18);
    legGeometry.translate(0, -0.44, 0);
    const bootGeometry = new THREE.BoxGeometry(0.2, 0.13, 0.34);
    bootGeometry.translate(0, -0.88, 0.05);
    const armGeometry = new THREE.BoxGeometry(0.15, 0.62, 0.15);
    armGeometry.translate(0, -0.3, 0);

    return {
      torso: torsoGeometry,
      shorts: shortsGeometry,
      head: headGeometry,
      hair: hairGeometry,
      leg: legGeometry,
      boot: bootGeometry,
      arm: armGeometry
    };
  }, []);

  const material = useMemo(
    () => new THREE.MeshStandardMaterial({ roughness: 0.78, metalness: 0.02 }),
    []
  );

  const numberMaps = useMemo(
    () =>
      sim.players.map((player) => {
        const kit = player.side === 'home' ? kits.home : kits.away;
        return numberTexture(player.number, kit.shirt, kit.trim);
      }),
    [sim, kits]
  );

  useEffect(
    () => () => {
      Object.values(geometries).forEach((geometry) => geometry.dispose());
      material.dispose();
      numberMaps.forEach((map) => map.dispose());
    },
    [geometries, material, numberMaps]
  );

  /* Per-instance kit and skin colours, set once. */
  useEffect(() => {
    const colour = new THREE.Color();
    sim.players.forEach((player, index) => {
      const kit = player.side === 'home' ? kits.home : kits.away;
      const skin = SKIN_TONES[player.id % SKIN_TONES.length];

      torso.current?.setColorAt(index, colour.set(kit.shirt));
      shorts.current?.setColorAt(index, colour.set(kit.shorts));
      heads.current?.setColorAt(index, colour.set(skin));
      hair.current?.setColorAt(index, colour.set('#1a1410'));

      for (let leg = 0; leg < 2; leg += 1) {
        legs.current?.setColorAt(index * 2 + leg, colour.set(kit.socks));
        arms.current?.setColorAt(index * 2 + leg, colour.set(skin));
        boots.current?.setColorAt(index * 2 + leg, colour.set('#10151f'));
      }
    });

    [torso, shorts, heads, hair, legs, arms, boots].forEach((ref) => {
      if (ref.current?.instanceColor) ref.current.instanceColor.needsUpdate = true;
      ref.current?.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    });
  }, [sim, kits]);

  const phases = useRef<Float32Array>(new Float32Array(count));
  const dummy = useMemo(() => new THREE.Object3D(), []);

  useFrame((state, delta) => {
    const players = sim.players;

    for (let index = 0; index < players.length; index += 1) {
      const player = players[index];
      if (player.sentOff || player.suspended) {
        // Booked and banned players walk off: hide every part of their instance.
        dummy.position.set(0, -40, 0);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.setScalar(0.0001);
        dummy.updateMatrix();
        torso.current?.setMatrixAt(index, dummy.matrix);
        shorts.current?.setMatrixAt(index, dummy.matrix);
        heads.current?.setMatrixAt(index, dummy.matrix);
        hair.current?.setMatrixAt(index, dummy.matrix);
        legs.current?.setMatrixAt(index * 2, dummy.matrix);
        legs.current?.setMatrixAt(index * 2 + 1, dummy.matrix);
        boots.current?.setMatrixAt(index * 2, dummy.matrix);
        boots.current?.setMatrixAt(index * 2 + 1, dummy.matrix);
        arms.current?.setMatrixAt(index * 2, dummy.matrix);
        arms.current?.setMatrixAt(index * 2 + 1, dummy.matrix);
        const hidden = numberRefs.current[index];
        if (hidden) hidden.scale.setScalar(0.0001);
        continue;
      }
      const numberNode = numberRefs.current[index];
      if (numberNode) numberNode.scale.setScalar(1);
      const yaw = player.facing;
      const sin = Math.sin(yaw);
      const cos = Math.cos(yaw);
      const px = player.pos.x;
      const pz = player.pos.z;

      const speed = Math.hypot(player.vel.x, player.vel.z);
      phases.current[index] += delta * (3.2 + speed * 1.55);
      const stride = Math.min(1, speed / 7);
      const swing = Math.sin(phases.current[index]) * 0.85 * stride;
      const bob = Math.abs(Math.sin(phases.current[index] * 2)) * 0.055 * stride;

      const place = (
        mesh: THREE.InstancedMesh | null,
        instance: number,
        lx: number,
        ly: number,
        lz: number,
        pitch: number
      ) => {
        if (!mesh) return;
        dummy.position.set(px + lx * cos + lz * sin, ly + bob, pz - lx * sin + lz * cos);
        dummy.rotation.set(pitch, yaw, 0, 'YXZ');
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        mesh.setMatrixAt(instance, dummy.matrix);
      };

      place(torso.current, index, 0, 1.4, 0, 0);
      place(shorts.current, index, 0, 0.94, 0, 0);
      place(heads.current, index, 0, 1.9, 0, 0);
      place(hair.current, index, 0, 1.96, -0.02, 0);

      place(legs.current, index * 2, -0.14, 0.88, 0, swing);
      place(legs.current, index * 2 + 1, 0.14, 0.88, 0, -swing);
      place(boots.current, index * 2, -0.14, 0.88, 0, swing);
      place(boots.current, index * 2 + 1, 0.14, 0.88, 0, -swing);
      place(arms.current, index * 2, -0.32, 1.62, 0, -swing * 0.75);
      place(arms.current, index * 2 + 1, 0.32, 1.62, 0, swing * 0.75);

      const number = numberRefs.current[index];
      if (number) {
        number.position.set(px - 0.176 * sin, 1.42 + bob, pz - 0.176 * cos);
        number.rotation.set(0, yaw + Math.PI, 0);
      }
    }

    [torso, shorts, heads, hair, legs, boots, arms].forEach((ref) => {
      if (ref.current) ref.current.instanceMatrix.needsUpdate = true;
    });

    const controlled = players[controlledId];
    if (controlled && ring.current) {
      ring.current.position.set(controlled.pos.x, 0.045, controlled.pos.z);
      ring.current.scale.setScalar(1 + Math.sin(state.clock.elapsedTime * 4) * 0.08);
    }
  });

  return (
    <group>
      <instancedMesh ref={torso} args={[geometries.torso, material, count]} frustumCulled={false} />
      <instancedMesh ref={shorts} args={[geometries.shorts, material, count]} frustumCulled={false} />
      <instancedMesh ref={heads} args={[geometries.head, material, count]} frustumCulled={false} />
      <instancedMesh ref={hair} args={[geometries.hair, material, count]} frustumCulled={false} />
      <instancedMesh ref={legs} args={[geometries.leg, material, count * 2]} frustumCulled={false} />
      <instancedMesh ref={boots} args={[geometries.boot, material, count * 2]} frustumCulled={false} />
      <instancedMesh ref={arms} args={[geometries.arm, material, count * 2]} frustumCulled={false} />

      {sim.players.map((player, index) => (
        <mesh
          key={player.id}
          ref={(node) => {
            numberRefs.current[index] = node;
          }}
        >
          <planeGeometry args={[0.3, 0.38]} />
          <meshBasicMaterial map={numberMaps[index]} transparent toneMapped={false} />
        </mesh>
      ))}

      <mesh ref={ring} rotation-x={-Math.PI / 2}>
        <ringGeometry args={[0.52, 0.7, 40]} />
        <meshBasicMaterial color="#ffd166" transparent opacity={0.9} toneMapped={false} />
      </mesh>
    </group>
  );
}
