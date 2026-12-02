import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { FIELD } from './sim/MatchSimulation';

/* ───────────────────────────── helpers ───────────────────────────── */

function merge(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const merged = mergeGeometries(parts, false);
  parts.forEach((part) => part.dispose());
  return merged ?? new THREE.BufferGeometry();
}

const STRIPES = 16;

function stripLightness(index: number): string {
  return index % 2 === 0 ? '#1f7a3d' : '#1a6b35';
}

/* ───────────────────────────── pitch ───────────────────────────── */

function Markings() {
  const geometry = useMemo(() => {
    const parts: THREE.BufferGeometry[] = [];
    const line = 0.12;

    const addPlane = (width: number, depth: number, x: number, z: number) => {
      const plane = new THREE.PlaneGeometry(width, depth);
      plane.rotateX(-Math.PI / 2);
      plane.translate(x, 0.015, z);
      parts.push(plane);
    };
    const addRing = (
      inner: number,
      outer: number,
      x: number,
      z: number,
      thetaStart = 0,
      thetaLength = Math.PI * 2,
      segments = 96
    ) => {
      const ring = new THREE.RingGeometry(inner, outer, segments, 1, thetaStart, thetaLength);
      ring.rotateX(-Math.PI / 2);
      ring.translate(x, 0.016, z);
      parts.push(ring);
    };

    addPlane(FIELD.halfLength * 2, line, 0, FIELD.halfWidth);
    addPlane(FIELD.halfLength * 2, line, 0, -FIELD.halfWidth);
    addPlane(line, FIELD.halfWidth * 2, FIELD.halfLength, 0);
    addPlane(line, FIELD.halfWidth * 2, -FIELD.halfLength, 0);
    addPlane(line, FIELD.halfWidth * 2, 0, 0);
    addRing(FIELD.centreCircle - line / 2, FIELD.centreCircle + line / 2, 0, 0);
    addRing(0, 0.22, 0, 0, 0, Math.PI * 2, 20);

    for (const side of [-1, 1]) {
      const goalLine = side * FIELD.halfLength;
      const boxLine = goalLine - side * FIELD.boxDepth;
      const areaLine = goalLine - side * FIELD.goalAreaDepth;

      addPlane(line, FIELD.boxHalfWidth * 2, boxLine, 0);
      addPlane(FIELD.boxDepth, line, (goalLine + boxLine) / 2, FIELD.boxHalfWidth);
      addPlane(FIELD.boxDepth, line, (goalLine + boxLine) / 2, -FIELD.boxHalfWidth);
      addPlane(line, FIELD.goalAreaHalfWidth * 2, areaLine, 0);
      addPlane(FIELD.goalAreaDepth, line, (goalLine + areaLine) / 2, FIELD.goalAreaHalfWidth);
      addPlane(FIELD.goalAreaDepth, line, (goalLine + areaLine) / 2, -FIELD.goalAreaHalfWidth);
      addRing(0, 0.16, goalLine - side * 11, 0, 0, Math.PI * 2, 16);

      const arc = Math.acos(5.5 / FIELD.centreCircle);
      addRing(
        FIELD.centreCircle - line / 2,
        FIELD.centreCircle + line / 2,
        goalLine - side * 11,
        0,
        side < 0 ? -arc : Math.PI - arc,
        arc * 2,
        48
      );
    }

    return merge(parts);
  }, []);

  useEffect(() => () => geometry.dispose(), [geometry]);

  return (
    <mesh geometry={geometry}>
      <meshBasicMaterial color="#eef5ff" transparent opacity={0.85} />
    </mesh>
  );
}

function Pitch() {
  const stripes = useMemo(() => {
    const width = (FIELD.halfLength * 2) / STRIPES;
    return Array.from({ length: STRIPES }, (_, index) => ({
      x: -FIELD.halfLength + width / 2 + index * width,
      width,
      color: stripLightness(index)
    }));
  }, []);

  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} position={[0, -0.04, 0]}>
        <planeGeometry args={[FIELD.halfLength * 2 + 12, FIELD.halfWidth * 2 + 12]} />
        <meshStandardMaterial color="#123c22" roughness={1} />
      </mesh>
      {stripes.map((stripe) => (
        <mesh key={stripe.x} rotation-x={-Math.PI / 2} position={[stripe.x, 0, 0]}>
          <planeGeometry args={[stripe.width, FIELD.halfWidth * 2]} />
          <meshStandardMaterial color={stripe.color} roughness={0.92} />
        </mesh>
      ))}
      <Markings />
    </group>
  );
}

/* ───────────────────────────── goals ───────────────────────────── */

function buildNetGeometry(goalX: number, direction: number): THREE.BufferGeometry {
  const points: number[] = [];
  const depth = 2.1;
  const back = goalX + direction * depth;
  const half = FIELD.goalHalfWidth;
  const height = FIELD.goalHeight;

  const push = (x1: number, y1: number, z1: number, x2: number, y2: number, z2: number) => {
    points.push(x1, y1, z1, x2, y2, z2);
  };

  for (let z = -half; z <= half + 0.001; z += 0.42) push(back, 0, z, back, height, z);
  for (let y = 0; y <= height + 0.001; y += 0.35) push(back, y, -half, back, y, half);

  for (const side of [-1, 1]) {
    for (let x = goalX; direction > 0 ? x <= back + 0.001 : x >= back - 0.001; x += direction * 0.42) {
      push(x, 0, side * half, x, height, side * half);
    }
    for (let y = 0; y <= height + 0.001; y += 0.35) {
      push(goalX, y, side * half, back, y, side * half);
    }
  }

  for (let z = -half; z <= half + 0.001; z += 0.42) push(goalX, height, z, back, height, z);
  for (let x = goalX; direction > 0 ? x <= back + 0.001 : x >= back - 0.001; x += direction * 0.42) {
    push(x, height, -half, x, height, half);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  return geometry;
}

/** Both goals share one merged frame mesh and one merged net mesh. */
function Goals() {
  const { frame, nets } = useMemo(() => {
    const parts: THREE.BufferGeometry[] = [];
    const netParts: THREE.BufferGeometry[] = [];

    for (const side of [-1, 1]) {
      const goalX = side * FIELD.halfLength;
      const postHeight = FIELD.goalHeight;

      for (const zSide of [-1, 1]) {
        const post = new THREE.CylinderGeometry(0.075, 0.075, postHeight, 10);
        post.translate(goalX, postHeight / 2, zSide * FIELD.goalHalfWidth);
        parts.push(post);
      }
      const bar = new THREE.CylinderGeometry(0.075, 0.075, FIELD.goalHalfWidth * 2, 10);
      bar.rotateX(Math.PI / 2);
      bar.translate(goalX, FIELD.goalHeight, 0);
      parts.push(bar);

      netParts.push(buildNetGeometry(goalX, side));
    }

    return { frame: merge(parts), nets: merge(netParts) };
  }, []);

  useEffect(
    () => () => {
      frame.dispose();
      nets.dispose();
    },
    [frame, nets]
  );

  return (
    <group>
      <mesh geometry={frame} castShadow>
        <meshStandardMaterial color="#f6faff" roughness={0.28} metalness={0.15} />
      </mesh>
      <lineSegments geometry={nets}>
        <lineBasicMaterial color="#e8f1ff" transparent opacity={0.32} />
      </lineSegments>
    </group>
  );
}

/* ───────────────────────────── stands & crowd ───────────────────────────── */

const CROWD_COLOURS = [
  '#f1f5fb', '#ffd166', '#e0566b', '#2ee08a', '#5cc8ff', '#b39cff', '#ff8c42', '#1b2b46',
  '#dfe7f2', '#f0a72b', '#3a6ea5', '#d9e2ee'
];

interface Seat {
  x: number;
  y: number;
  z: number;
  colour: THREE.Color;
  phase: number;
}

function buildSeats(quality: 'high' | 'balanced'): Seat[] {
  const seats: Seat[] = [];
  const step = quality === 'high' ? 1.55 : 2.1;
  const tiers = 3;

  for (const sign of [-1, 1]) {
    for (let tier = 0; tier < tiers; tier += 1) {
      const z = sign * (39.6 + tier * 4.1);
      const y = 1.75 + tier * 1.95 + 0.3;
      for (let x = -53; x <= 53; x += step) {
        seats.push({
          x: x + (Math.random() - 0.5) * 0.3,
          y,
          z: z + (Math.random() - 0.5) * 0.8,
          colour: new THREE.Color(CROWD_COLOURS[Math.floor(Math.random() * CROWD_COLOURS.length)]),
          phase: Math.random() * Math.PI * 2
        });
      }
    }
    for (let tier = 0; tier < tiers; tier += 1) {
      const x = sign * (60.5 + tier * 4.1);
      const y = 1.75 + tier * 1.95 + 0.3;
      for (let z = -31; z <= 31; z += step) {
        seats.push({
          x: x + (Math.random() - 0.5) * 0.8,
          y,
          z: z + (Math.random() - 0.5) * 0.3,
          colour: new THREE.Color(CROWD_COLOURS[Math.floor(Math.random() * CROWD_COLOURS.length)]),
          phase: Math.random() * Math.PI * 2
        });
      }
    }
  }
  return seats;
}

function Crowd({ quality }: { quality: 'high' | 'balanced' }) {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const seats = useMemo(() => buildSeats(quality), [quality]);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const frame = useRef(0);

  const geometry = useMemo(() => new THREE.SphereGeometry(0.27, 6, 5), []);
  const material = useMemo(() => new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0 }), []);

  useEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    seats.forEach((seat, index) => {
      dummy.position.set(seat.x, seat.y, seat.z);
      dummy.rotation.set(0, Math.random() * Math.PI, 0);
      dummy.scale.set(1, 1.15, 1);
      dummy.updateMatrix();
      mesh.setMatrixAt(index, dummy.matrix);
      mesh.setColorAt(index, seat.colour);
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [seats, dummy]);

  useFrame((state) => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const time = state.clock.elapsedTime;
    // Bob a slice of the crowd per frame: the stand still reads as alive while
    // the instance-matrix upload stays cheap on modest hardware.
    frame.current += 1;
    const stride = 3;
    for (let index = frame.current % stride; index < seats.length; index += stride) {
      const seat = seats[index];
      const bounce = 1 + Math.sin(time * 2.4 + seat.phase) * 0.07;
      dummy.position.set(seat.x, seat.y + (bounce - 1) * 0.3, seat.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, bounce, 1);
      dummy.updateMatrix();
      mesh.setMatrixAt(index, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });

  return <instancedMesh ref={meshRef} args={[geometry, material, seats.length]} frustumCulled={false} />;
}

function Stands({ quality }: { quality: 'high' | 'balanced' }) {
  const geometry = useMemo(() => {
    const lightParts: THREE.BufferGeometry[] = [];
    const darkParts: THREE.BufferGeometry[] = [];
    const roofParts: THREE.BufferGeometry[] = [];

    const box = (
      target: THREE.BufferGeometry[],
      width: number,
      height: number,
      depth: number,
      x: number,
      y: number,
      z: number
    ) => {
      const geometryPart = new THREE.BoxGeometry(width, height, depth);
      geometryPart.translate(x, y, z);
      target.push(geometryPart);
    };

    for (const sign of [-1, 1]) {
      for (let tier = 0; tier < 3; tier += 1) {
        const target = tier % 2 === 0 ? lightParts : darkParts;
        box(target, 116, 2.3, 4.1, 0, 1.15 + tier * 1.95, sign * (41.4 + tier * 4.1));
        box(target, 4.1, 2.3, 76, sign * (62.3 + tier * 4.1), 1.15 + tier * 1.95, 0);
      }
      const roof = new THREE.BoxGeometry(124, 0.5, 22);
      roof.rotateX(sign * 0.16);
      roof.translate(0, 15.5, sign * 48);
      roofParts.push(roof);

      const endRoof = new THREE.BoxGeometry(20, 0.5, 84);
      endRoof.rotateZ(-sign * 0.16);
      endRoof.translate(sign * 70, 15.5, 0);
      roofParts.push(endRoof);
    }

    return {
      light: merge(lightParts),
      dark: merge(darkParts),
      roof: merge(roofParts)
    };
  }, []);

  useEffect(
    () => () => {
      geometry.light.dispose();
      geometry.dark.dispose();
      geometry.roof.dispose();
    },
    [geometry]
  );

  return (
    <group>
      <mesh geometry={geometry.light}>
        <meshStandardMaterial color="#101d31" roughness={0.95} />
      </mesh>
      <mesh geometry={geometry.dark}>
        <meshStandardMaterial color="#0a1322" roughness={0.95} />
      </mesh>
      <mesh geometry={geometry.roof}>
        <meshStandardMaterial color="#0b1524" roughness={0.8} metalness={0.2} />
      </mesh>
      <AdBoards />
      <Crowd quality={quality} />
    </group>
  );
}

const BOARD_COLOURS = ['#ffd166', '#2ee08a', '#5cc8ff', '#ff6b7f', '#b39cff'];

function AdBoards() {
  const boards = useMemo(() => {
    const groups: THREE.BufferGeometry[][] = BOARD_COLOURS.map(() => []);
    let index = 0;

    const add = (width: number, depth: number, x: number, z: number) => {
      const board = new THREE.BoxGeometry(width, 1.1, depth);
      board.translate(x, 0.65, z);
      groups[index % BOARD_COLOURS.length].push(board);
      index += 1;
    };

    for (const sign of [-1, 1]) {
      for (let x = -50; x <= 50; x += 4.6) add(4.4, 0.3, x, sign * 36.9);
      for (let z = -29; z <= 29; z += 4.6) add(0.3, 4.4, sign * 57.6, z);
    }

    return groups.map((group) => merge(group));
  }, []);

  useEffect(() => () => boards.forEach((board) => board.dispose()), [boards]);

  return (
    <group>
      {boards.map((geometry, index) => (
        <mesh key={BOARD_COLOURS[index]} geometry={geometry}>
          <meshStandardMaterial
            color={BOARD_COLOURS[index]}
            emissive={BOARD_COLOURS[index]}
            emissiveIntensity={0.42}
            roughness={0.5}
          />
        </mesh>
      ))}
    </group>
  );
}

/* ───────────────────────────── floodlights & sky ───────────────────────────── */

function Floodlights() {
  const parts = useMemo(() => {
    const poles: THREE.BufferGeometry[] = [];
    const heads: THREE.BufferGeometry[] = [];
    const lamps: THREE.BufferGeometry[] = [];
    const glows: THREE.BufferGeometry[] = [];

    for (const xSign of [-1, 1]) {
      for (const zSign of [-1, 1]) {
        const x = xSign * 70;
        const z = zSign * 48;

        const pole = new THREE.CylinderGeometry(0.35, 0.55, 28, 8);
        pole.translate(x, 14, z);
        poles.push(pole);

        const head = new THREE.BoxGeometry(5.2, 0.6, 1.6);
        head.translate(x, 28.6, z);
        heads.push(head);

        for (const offset of [-1.9, -0.95, 0, 0.95, 1.9]) {
          const lamp = new THREE.BoxGeometry(0.75, 0.42, 0.18);
          lamp.translate(x + offset, 28.5, z + 0.6);
          lamps.push(lamp);
        }

        const glow = new THREE.CircleGeometry(5.5, 24);
        glow.rotateX(-Math.PI / 2);
        glow.translate(x, 29.4, z);
        glows.push(glow);
      }
    }

    return { poles: merge(poles), heads: merge(heads), lamps: merge(lamps), glows: merge(glows) };
  }, []);

  useEffect(
    () => () => {
      Object.values(parts).forEach((part) => part.dispose());
    },
    [parts]
  );

  return (
    <group>
      <mesh geometry={parts.poles}>
        <meshStandardMaterial color="#1b2a40" roughness={0.6} metalness={0.5} />
      </mesh>
      <mesh geometry={parts.heads}>
        <meshStandardMaterial color="#16243a" roughness={0.5} metalness={0.4} />
      </mesh>
      <mesh geometry={parts.lamps}>
        <meshStandardMaterial
          color="#ffffff"
          emissive="#fff6d8"
          emissiveIntensity={2.4}
          toneMapped={false}
        />
      </mesh>
      <mesh geometry={parts.glows}>
        <meshBasicMaterial color="#cfe4ff" transparent opacity={0.07} depthWrite={false} />
      </mesh>
    </group>
  );
}

function NightSky() {
  const stars = useMemo(() => {
    const positions = new Float32Array(900 * 3);
    for (let i = 0; i < 900; i += 1) {
      const radius = 260 + Math.random() * 90;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI * 0.42;
      positions[i * 3] = Math.cos(theta) * Math.sin(phi) * radius;
      positions[i * 3 + 1] = Math.cos(phi) * radius + 20;
      positions[i * 3 + 2] = Math.sin(theta) * Math.sin(phi) * radius;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    return geometry;
  }, []);
  useEffect(() => () => stars.dispose(), [stars]);

  return (
    <points geometry={stars}>
      <pointsMaterial color="#9dc4ff" size={1.1} sizeAttenuation transparent opacity={0.75} />
    </points>
  );
}

export function Stadium({ quality }: { quality: 'high' | 'balanced' }) {
  return (
    <group>
      <Pitch />
      <Goals />
      <Stands quality={quality} />
      <Floodlights />
      <NightSky />
    </group>
  );
}
