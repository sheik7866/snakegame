import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { FIELD, type MatchSimulation } from './sim/MatchSimulation';
import { NET_RIPPLE_DURATION, NET_RIPPLE_RADIUS, netRippleOffset } from './netRipple';
import { CROWD_CLUSTERS, crowdMotion, flagWave } from './crowd';

/* ───────────────────────────── helpers ───────────────────────────── */

function merge(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const merged = mergeGeometries(parts, false);
  parts.forEach((part) => part.dispose());
  return merged ?? new THREE.BufferGeometry();
}

function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function canvasTexture(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, width: number, height: number) => void
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (ctx) draw(ctx, width, height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/* ───────────────────────────── pitch ───────────────────────────── */

const GRASS_TEXTURE_WIDTH = 1024;
const GRASS_TEXTURE_HEIGHT = 664;

function grassTexture(): THREE.CanvasTexture {
  const random = seeded(0x51ee7);
  const texture = canvasTexture(GRASS_TEXTURE_WIDTH, GRASS_TEXTURE_HEIGHT, (ctx, width, height) => {
    ctx.fillStyle = '#135c2b';
    ctx.fillRect(0, 0, width, height);

    /* Mowing stripes running goal to goal. */
    const stripes = 16;
    const stripeWidth = width / stripes;
    for (let index = 0; index < stripes; index += 1) {
      ctx.fillStyle = index % 2 === 0 ? 'rgba(206,255,214,0.045)' : 'rgba(0,12,6,0.07)';
      ctx.fillRect(index * stripeWidth, 0, stripeWidth, height);
    }

    /* Soft light falloff: brighter under the floodlights, darker at the edges. */
    const wash = ctx.createRadialGradient(
      width * 0.5,
      height * 0.46,
      height * 0.12,
      width * 0.5,
      height * 0.5,
      height * 0.92
    );
    wash.addColorStop(0, 'rgba(202,255,214,0.075)');
    wash.addColorStop(0.62, 'rgba(255,255,255,0.015)');
    wash.addColorStop(1, 'rgba(1,16,8,0.3)');
    ctx.fillStyle = wash;
    ctx.fillRect(0, 0, width, height);

    /* Fine blades: thousands of tiny translucent strokes break up the flat colour. */
    for (let blade = 0; blade < 42000; blade += 1) {
      const x = random() * width;
      const y = random() * height;
      const tall = Math.abs(y - height / 2) / (height / 2);
      ctx.fillStyle =
        random() > 0.52
          ? `rgba(196,255,190,${0.035 + random() * 0.05})`
          : `rgba(0,34,12,${0.045 + random() * 0.06})`;
      ctx.fillRect(x, y, 0.7 + random() * 1.6, 1.6 + random() * 2.8 + tall * 1.2);
    }

    /* Faint mow lines across the stripes keep the turf from looking printed. */
    for (let line = 0; line < 140; line += 1) {
      const y = random() * height;
      ctx.fillStyle = `rgba(255,255,255,${0.012 + random() * 0.018})`;
      ctx.fillRect(0, y, width, 0.8 + random() * 1.4);
    }

    /* Scuffed goalmouths and a worn centre spot. */
    const wear = (cx: number, cy: number, rx: number, ry: number, strength: number) => {
      const patch = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(rx, ry));
      patch.addColorStop(0, `rgba(120,88,44,${strength})`);
      patch.addColorStop(0.55, `rgba(96,92,48,${strength * 0.45})`);
      patch.addColorStop(1, 'rgba(60,80,40,0)');
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(1, ry / Math.max(rx, ry));
      ctx.translate(-cx, -cy);
      ctx.fillStyle = patch;
      ctx.beginPath();
      ctx.arc(cx, cy, Math.max(rx, ry), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };
    wear(width * 0.055, height * 0.5, 78, 128, 0.24);
    wear(width * 0.945, height * 0.5, 78, 128, 0.22);
    wear(width * 0.5, height * 0.5, 70, 90, 0.16);

    /* Darker touchline margin, like the strip the linesman patrols. */
    const margin = ctx.createLinearGradient(0, 0, 0, height);
    margin.addColorStop(0, 'rgba(0,18,8,0.28)');
    margin.addColorStop(0.1, 'rgba(0,18,8,0.04)');
    margin.addColorStop(0.9, 'rgba(0,18,8,0.04)');
    margin.addColorStop(1, 'rgba(0,18,8,0.3)');
    ctx.fillStyle = margin;
    ctx.fillRect(0, 0, width, height);
  });
  texture.anisotropy = 8;
  return texture;
}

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

      /* Goal line behind the posts, so the net meets a real line. */
      addPlane(line, FIELD.goalHalfWidth * 2 + 0.6, goalLine, 0);
    }

    return merge(parts);
  }, []);

  useEffect(() => () => geometry.dispose(), [geometry]);

  return (
    <mesh geometry={geometry} renderOrder={1}>
      <meshBasicMaterial color="#eef5ff" transparent opacity={0.82} toneMapped={false} depthWrite={false} />
    </mesh>
  );
}

function Pitch() {
  const anisotropy = useThree((state) => state.gl.capabilities.getMaxAnisotropy());
  const texture = useMemo(() => {
    const map = grassTexture();
    map.anisotropy = Math.min(8, Math.max(1, anisotropy));
    map.needsUpdate = true;
    return map;
  }, [anisotropy]);

  const corners = useMemo(() => {
    const poles: THREE.BufferGeometry[] = [];
    const cloths: THREE.BufferGeometry[] = [];
    for (const xSign of [-1, 1]) {
      for (const zSign of [-1, 1]) {
        const x = xSign * FIELD.halfLength;
        const z = zSign * FIELD.halfWidth;
        const pole = new THREE.CylinderGeometry(0.035, 0.045, 1.6, 6);
        pole.translate(x, 0.8, z);
        poles.push(pole);

        const cloth = new THREE.PlaneGeometry(0.58, 0.36);
        cloth.translate(0.29, 1.38, 0);
        cloth.rotateY(zSign > 0 ? 0 : Math.PI);
        cloth.translate(x, 0, z);
        cloths.push(cloth);
      }
    }
    return { poles: merge(poles), cloths: merge(cloths) };
  }, []);

  useEffect(
    () => () => {
      texture.dispose();
      corners.poles.dispose();
      corners.cloths.dispose();
    },
    [texture, corners]
  );

  return (
    <group>
      {/* Surrounding apron, a touch darker than the playing surface. */}
      <mesh rotation-x={-Math.PI / 2} position={[0, -0.06, 0]}>
        <planeGeometry args={[FIELD.halfLength * 2 + 16, FIELD.halfWidth * 2 + 16]} />
        <meshStandardMaterial color="#0e2a1c" roughness={1} metalness={0} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2}>
        <planeGeometry args={[FIELD.halfLength * 2, FIELD.halfWidth * 2]} />
        <meshStandardMaterial map={texture} roughness={0.94} metalness={0.02} />
      </mesh>
      <Markings />
      <mesh geometry={corners.poles}>
        <meshStandardMaterial color="#dbe4f2" roughness={0.5} metalness={0.2} />
      </mesh>
      <mesh geometry={corners.cloths}>
        <meshStandardMaterial color="#ffd166" roughness={0.7} side={THREE.DoubleSide} />
      </mesh>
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

  for (let z = -half; z <= half + 0.001; z += 0.3) push(back, 0, z, back, height, z);
  for (let y = 0; y <= height + 0.001; y += 0.26) push(back, y, -half, back, y, half);

  for (const side of [-1, 1]) {
    for (let x = goalX; direction > 0 ? x <= back + 0.001 : x >= back - 0.001; x += direction * 0.3) {
      push(x, 0, side * half, x, height, side * half);
    }
    for (let y = 0; y <= height + 0.001; y += 0.26) {
      push(goalX, y, side * half, back, y, side * half);
    }
  }

  for (let z = -half; z <= half + 0.001; z += 0.3) push(goalX, height, z, back, height, z);
  for (let x = goalX; direction > 0 ? x <= back + 0.001 : x >= back - 0.001; x += direction * 0.3) {
    push(x, height, -half, x, height, half);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  return geometry;
}

/** Both goals share one merged frame mesh and one merged net mesh. */
function Goals({ sim }: { sim: MatchSimulation }) {
  const { frame, nets } = useMemo(() => {
    const parts: THREE.BufferGeometry[] = [];
    const netParts: THREE.BufferGeometry[] = [];

    for (const side of [-1, 1]) {
      const goalX = side * FIELD.halfLength;
      const postHeight = FIELD.goalHeight;

      for (const zSide of [-1, 1]) {
        const post = new THREE.CylinderGeometry(0.08, 0.08, postHeight, 12);
        post.translate(goalX, postHeight / 2, zSide * FIELD.goalHalfWidth);
        parts.push(post);

        /* Back stanchion, so the net has a frame behind it. */
        const stanchion = new THREE.CylinderGeometry(0.055, 0.055, postHeight * 0.82, 8);
        stanchion.translate(goalX + side * 2.1, postHeight * 0.41, zSide * FIELD.goalHalfWidth);
        parts.push(stanchion);
      }
      const bar = new THREE.CylinderGeometry(0.08, 0.08, FIELD.goalHalfWidth * 2, 12);
      bar.rotateX(Math.PI / 2);
      bar.translate(goalX, FIELD.goalHeight, 0);
      parts.push(bar);

      const backBar = new THREE.CylinderGeometry(0.05, 0.05, FIELD.goalHalfWidth * 2, 8);
      backBar.rotateX(Math.PI / 2);
      backBar.translate(goalX + side * 2.1, FIELD.goalHeight * 0.82, 0);
      parts.push(backBar);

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

  // The net is a single line mesh; keep its rest shape so a goal can deform it
  // and let it settle back exactly where it started.
  const netRef = useRef<THREE.LineSegments>(null);
  const rest = useMemo(() => {
    const attribute = nets.getAttribute('position') as THREE.BufferAttribute;
    return Float32Array.from(attribute.array as Float32Array);
  }, [nets]);
  const ripple = useRef({ start: -1, x: 0, y: 1.2, z: 0 });
  const seen = useRef({ goals: 0, frame: -1 });

  useFrame(() => {
    const mesh = netRef.current;
    if (!mesh) return;
    // Driven by the match clock, so pausing (or a celebration camera) freezes
    // the net exactly where the ball left it.
    const now = sim.now;
    const goals = sim.homeGoals + sim.awayGoals;

    if (goals !== seen.current.goals) {
      seen.current.goals = goals;
      ripple.current = { start: now, x: sim.ball.pos.x, y: sim.ball.pos.y + 0.4, z: sim.ball.pos.z };
    }
    if (sim.frameHitAt !== seen.current.frame) {
      seen.current.frame = sim.frameHitAt;
      if (sim.frameHitPos) {
        ripple.current = { start: now, ...sim.frameHitPos };
      }
    }

    const attribute = mesh.geometry.getAttribute('position') as THREE.BufferAttribute;
    const array = attribute.array as Float32Array;
    const age = ripple.current.start < 0 ? Infinity : now - ripple.current.start;

    if (age > NET_RIPPLE_DURATION) {
      if (ripple.current.start >= 0) {
        array.set(rest);
        attribute.needsUpdate = true;
        ripple.current.start = -1;
      }
      return;
    }

    const amplitude = 0.45 * Math.exp(-age * 1.8);
    const outward = Math.sign(ripple.current.x) || 1;
    for (let index = 0; index < array.length; index += 3) {
      const dx = rest[index] - ripple.current.x;
      const dy = rest[index + 1] - ripple.current.y;
      const dz = rest[index + 2] - ripple.current.z;
      const distance = Math.hypot(dx, dy, dz);
      if (distance > NET_RIPPLE_RADIUS) continue;
      array[index] = rest[index] + outward * netRippleOffset(age, distance, amplitude);
    }
    attribute.needsUpdate = true;
  });

  return (
    <group>
      <mesh geometry={frame}>
        <meshStandardMaterial color="#f7fbff" roughness={0.24} metalness={0.12} />
      </mesh>
      <lineSegments ref={netRef} geometry={nets} renderOrder={2}>
        <lineBasicMaterial color="#eef5ff" transparent opacity={0.38} toneMapped={false} depthWrite={false} />
      </lineSegments>
    </group>
  );
}

/* ───────────────────────────── crowd ───────────────────────────── */

const FAN_SHIRTS = [
  '#d8dee8', '#c9d3e1', '#b9c4d4', '#e7ebf1', '#a9b6c8', '#8f9db2', '#2b3346', '#3a4356',
  '#cfd6e0', '#b4bfcd', '#dbe1ea', '#7f8b9d', '#c2c9d5', '#98a3b4', '#cfc6b2', '#d9c9a8',
  '#d9b25e', '#bd4f5f', '#2aa870', '#4a9fd0', '#8f7fd0', '#d4783c', '#7a3047', '#226a48'
];

const FAN_SKIN = ['#e8b98f', '#d9a273', '#c0875c', '#a36a45', '#7b4a2d', '#5c3620', '#f1c9a6'];

interface Fan {
  x: number;
  y: number;
  z: number;
  yaw: number;
  /** A slouch or a lean, so the rows are not a field of identical posts. */
  lean: number;
  scale: number;
  shirt: THREE.Color;
  head: THREE.Color;
}

const TIER_STEP = 4.1;
const TIER_RISE = 1.95;
const TOUCHLINE_START = 41.4;
const GOAL_END_START = 62.3;

function buildFans(quality: 'high' | 'balanced'): Fan[] {
  const fans: Fan[] = [];
  const random = seeded(0x2f1a9e);
  const shirts = FAN_SHIRTS.map((colour) => new THREE.Color(colour));
  const skins = FAN_SKIN.map((colour) => new THREE.Color(colour));

  const tiers = quality === 'high' ? 4 : 3;
  const rows = quality === 'high' ? 3 : 2;
  const step = quality === 'high' ? 0.95 : 1.35;
  const rowGap = rows === 3 ? 1.5 : 1.7;

  const push = (x: number, baseY: number, z: number, yaw: number) => {
    fans.push({
      x: x + (random() - 0.5) * 0.18,
      y: baseY + (random() - 0.5) * 0.05,
      z: z + (random() - 0.5) * 0.18,
      yaw: yaw + (random() - 0.5) * 0.5,
      lean: (random() - 0.5) * 0.26,
      scale: 0.9 + random() * 0.22,
      shirt: shirts[Math.floor(random() * shirts.length)],
      head: skins[Math.floor(random() * skins.length)]
    });
  };

  for (const sign of [-1, 1]) {
    /* Stands along the touchlines. */
    for (let tier = 0; tier < tiers; tier += 1) {
      for (let row = 0; row < rows; row += 1) {
        const offset = (row - (rows - 1) / 2) * rowGap;
        const z = sign * (TOUCHLINE_START + tier * TIER_STEP + offset);
        const baseY = 2.32 + tier * TIER_RISE + (offset + 1.6) * 0.12;
        let column = 0;
        for (let x = -56; x <= 56; x += step) {
          column += 1;
          if (column % 19 === 0) continue; // stairway aisle
          if (random() < 0.045) continue; // the odd empty seat
          push(x, baseY, z, sign > 0 ? Math.PI : 0);
        }
      }
    }

    /* Stands behind the goals. */
    for (let tier = 0; tier < tiers; tier += 1) {
      for (let row = 0; row < rows; row += 1) {
        const offset = (row - (rows - 1) / 2) * rowGap;
        const x = sign * (GOAL_END_START + tier * TIER_STEP + offset);
        const baseY = 2.32 + tier * TIER_RISE + (offset + 1.6) * 0.12;
        let column = 0;
        for (let z = -35; z <= 35; z += step) {
          column += 1;
          if (column % 19 === 0) continue;
          if (random() < 0.045) continue;
          push(x, baseY, z, sign > 0 ? -Math.PI / 2 : Math.PI / 2);
        }
      }
    }
  }

  return fans;
}

interface CrowdParts {
  body: THREE.CapsuleGeometry;
  head: THREE.SphereGeometry;
  bodyMaterial: THREE.MeshStandardMaterial;
  headMaterial: THREE.MeshStandardMaterial;
}

/** One slice of the instanced crowd, so a stand can move as a unit. */
function CrowdCluster({ fans, parts }: { fans: Fan[]; parts: CrowdParts }) {
  const bodyRef = useRef<THREE.InstancedMesh>(null);
  const headRef = useRef<THREE.InstancedMesh>(null);

  useEffect(() => {
    const dummy = new THREE.Object3D();
    const body = bodyRef.current;
    const head = headRef.current;
    fans.forEach((fan, index) => {
      dummy.position.set(fan.x, fan.y + 0.42 * fan.scale, fan.z);
      dummy.rotation.set(fan.lean, fan.yaw, 0);
      dummy.scale.set(fan.scale, fan.scale, fan.scale);
      dummy.updateMatrix();
      if (body) {
        body.setMatrixAt(index, dummy.matrix);
        body.setColorAt(index, fan.shirt);
      }

      dummy.position.set(fan.x, fan.y + 0.95 * fan.scale, fan.z);
      dummy.rotation.set(fan.lean * 0.7, fan.yaw, 0);
      dummy.updateMatrix();
      if (head) {
        head.setMatrixAt(index, dummy.matrix);
        head.setColorAt(index, fan.head);
      }
    });
    for (const mesh of [body, head]) {
      if (!mesh) continue;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.computeBoundingSphere();
    }
  }, [fans]);

  const count = Math.max(1, fans.length);

  return (
    <>
      <instancedMesh
        ref={bodyRef}
        args={[parts.body, parts.bodyMaterial, count]}
        frustumCulled={false}
      />
      <instancedMesh
        ref={headRef}
        args={[parts.head, parts.headMaterial, count]}
        frustumCulled={false}
      />
    </>
  );
}

function Crowd({ quality, sim }: { quality: 'high' | 'balanced'; sim: MatchSimulation }) {
  const fans = useMemo(() => buildFans(quality), [quality]);
  // Split the stand into clusters: each group bobs on its own phase, so the
  // crowd ripples instead of moving as one block, at the cost of a handful of
  // object transforms per frame rather than thousands of instance matrices.
  const clusters = useMemo(() => {
    const buckets: Fan[][] = Array.from({ length: CROWD_CLUSTERS }, () => []);
    fans.forEach((fan, index) => buckets[index % CROWD_CLUSTERS].push(fan));
    return buckets;
  }, [fans]);

  const parts = useMemo<CrowdParts>(
    () => ({
      body: new THREE.CapsuleGeometry(0.19, 0.38, 1, 6),
      head: new THREE.SphereGeometry(0.135, 6, 5),
      bodyMaterial: new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0 }),
      headMaterial: new THREE.MeshStandardMaterial({ roughness: 0.72, metalness: 0 })
    }),
    []
  );

  useEffect(
    () => () => {
      parts.body.dispose();
      parts.head.dispose();
      parts.bodyMaterial.dispose();
      parts.headMaterial.dispose();
    },
    [parts]
  );

  const groups = useRef<(THREE.Group | null)[]>([]);
  const seenGoals = useRef(0);
  const cheerUntil = useRef(0);

  useFrame(() => {
    // Goals lift the whole ground for a few seconds; the same clock drives the
    // flags, so a pause freezes the celebration mid-bounce.
    if (sim.goals.length !== seenGoals.current) {
      seenGoals.current = sim.goals.length;
      cheerUntil.current = Math.max(cheerUntil.current, sim.now + 3.6);
    }
    const energy = sim.now < cheerUntil.current ? 1 : 0;
    clusters.forEach((_, index) => {
      const group = groups.current[index];
      if (!group) return;
      const motion = crowdMotion(sim.now, index * 1.13, energy);
      group.position.y = motion.lift;
      group.position.x = motion.sway;
    });
  });

  return (
    <group>
      {clusters.map((bucket, index) => (
        <group
          key={index}
          ref={(node) => {
            groups.current[index] = node;
          }}
        >
          <CrowdCluster fans={bucket} parts={parts} />
        </group>
      ))}
    </group>
  );
}

/* ───────────────────────────── flags ───────────────────────────── */

const FLAG_COLOURS = ['#ffd166', '#e4574f', '#3f8fd8', '#42c98a', '#f3f6fc', '#e98a3c'];

interface StandFlag {
  x: number;
  z: number;
  yaw: number;
  phase: number;
  colour: string;
}

function buildStandFlags(quality: 'high' | 'balanced'): StandFlag[] {
  const random = seeded(0x51a6f3);
  const flags: StandFlag[] = [];
  const push = (x: number, z: number, yaw: number) => {
    flags.push({
      x,
      z,
      yaw,
      phase: random() * Math.PI * 2,
      colour: FLAG_COLOURS[Math.floor(random() * FLAG_COLOURS.length)]
    });
  };

  const perSide = quality === 'high' ? 9 : 5;
  for (const sign of [-1, 1]) {
    for (let index = 0; index < perSide; index += 1) {
      push(-46 + ((index + 0.5) / perSide) * 92, sign * (TOUCHLINE_START - 1.1), sign > 0 ? Math.PI : 0);
    }
  }
  const perEnd = quality === 'high' ? 3 : 2;
  for (const sign of [-1, 1]) {
    for (let index = 0; index < perEnd; index += 1) {
      push(sign * (GOAL_END_START + 1.1), -22 + ((index + 0.5) / perEnd) * 44, sign > 0 ? -Math.PI / 2 : Math.PI / 2);
    }
  }
  return flags;
}

/** Banners on poles at the front of the stands, waving on the match clock. */
function StandFlags({ quality, sim }: { quality: 'high' | 'balanced'; sim: MatchSimulation }) {
  const flags = useMemo(() => buildStandFlags(quality), [quality]);
  const meshes = useRef<(THREE.Mesh | null)[]>([]);
  // One cloth per flag: the wave is per-vertex, so they cannot share a buffer.
  const geometries = useMemo(
    () => flags.map(() => new THREE.PlaneGeometry(1.6, 0.95, 6, 3)),
    [flags]
  );
  const pole = useMemo(() => new THREE.CylinderGeometry(0.022, 0.03, 3.1, 5), []);
  const poleMaterial = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#cfd8e4', roughness: 0.55, metalness: 0.25 }),
    []
  );
  const materials = useMemo(
    () =>
      FLAG_COLOURS.reduce<Record<string, THREE.MeshStandardMaterial>>((map, colour) => {
        map[colour] = new THREE.MeshStandardMaterial({
          color: colour,
          side: THREE.DoubleSide,
          roughness: 0.86,
          metalness: 0
        });
        return map;
      }, {}),
    []
  );

  useEffect(
    () => () => {
      geometries.forEach((entry) => entry.dispose());
      pole.dispose();
      poleMaterial.dispose();
      Object.values(materials).forEach((material) => material.dispose());
    },
    [geometries, pole, poleMaterial, materials]
  );

  useFrame(() => {
    const time = sim.now;
    flags.forEach((spec, index) => {
      const mesh = meshes.current[index];
      if (!mesh) return;
      const position = mesh.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let vertex = 0; vertex < position.count; vertex += 1) {
        const u = (position.getX(vertex) + 0.8) / 1.6;
        position.setZ(vertex, flagWave(u, time, spec.phase));
      }
      position.needsUpdate = true;
    });
  });

  return (
    <group>
      {flags.map((spec, index) => (
        <group
          key={`${spec.x}:${spec.z}`}
          position={[spec.x, 3.4, spec.z]}
          rotation={[0, spec.yaw, 0]}
        >
          <mesh geometry={pole} material={poleMaterial} position={[0, -1.55, 0]} />
          <mesh
            ref={(node) => {
              meshes.current[index] = node;
            }}
            geometry={geometries[index]}
            material={materials[spec.colour]}
            position={[0.8, 0.45, 0]}
          />
        </group>
      ))}
    </group>
  );
}

/* ───────────────────────────── stands ───────────────────────────── */

const BOARD_ADS = [
  { label: 'WORLD CUP 2026', accent: '#ffd166' },
  { label: 'UNITED 2026', accent: '#5cc8ff' },
  { label: 'MATCHDAY', accent: '#2ee08a' }
];

function boardTexture(label: string, accent: string): THREE.CanvasTexture {
  const texture = canvasTexture(512, 128, (ctx, width, height) => {
    const background = ctx.createLinearGradient(0, 0, 0, height);
    background.addColorStop(0, '#0a1526');
    background.addColorStop(0.5, '#0d1c33');
    background.addColorStop(1, '#060f1d');
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, width, height);

    /* Accent blocks at both ends. */
    ctx.fillStyle = accent;
    ctx.globalAlpha = 0.9;
    ctx.fillRect(0, 0, 10, height);
    ctx.fillRect(width - 10, 0, 10, height);
    ctx.globalAlpha = 0.16;
    for (let x = 26; x < width - 26; x += 46) ctx.fillRect(x, 0, 2, height);
    ctx.globalAlpha = 1;

    ctx.fillStyle = '#f4f8ff';
    ctx.font = '700 54px Inter, Arial, Helvetica, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, width / 2, height / 2 - 6);

    ctx.fillStyle = accent;
    ctx.fillRect(width / 2 - 62, height - 26, 124, 4);

    ctx.fillStyle = 'rgba(226,238,255,0.55)';
    ctx.font = '600 15px Inter, Arial, Helvetica, sans-serif';
    ctx.fillText('NORTH AMERICA', width / 2, height - 42);
  });
  texture.anisotropy = 4;
  return texture;
}

function wallTexture(): THREE.CanvasTexture {
  const texture = canvasTexture(256, 256, (ctx, width, height) => {
    const background = ctx.createLinearGradient(0, 0, 0, height);
    background.addColorStop(0, '#132239');
    background.addColorStop(1, '#0a1424');
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, width, height);

    ctx.strokeStyle = 'rgba(132,170,225,0.14)';
    ctx.lineWidth = 1;
    for (let y = 20; y < height; y += 34) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }

    ctx.strokeStyle = 'rgba(4,9,17,0.55)';
    for (let x = 6; x < width; x += 14) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();
    }
  });
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(8, 1);
  return texture;
}

function Stands({ quality, sim }: { quality: 'high' | 'balanced'; sim: MatchSimulation }) {
  const tiers = quality === 'high' ? 4 : 3;

  const textures = useMemo(() => {
    const wall = wallTexture();
    const ads = BOARD_ADS.map((ad) => boardTexture(ad.label, ad.accent));
    return { wall, ads };
  }, []);

  const geometry = useMemo(() => {
    const lightParts: THREE.BufferGeometry[] = [];
    const darkParts: THREE.BufferGeometry[] = [];
    const roofParts: THREE.BufferGeometry[] = [];
    const wallParts: THREE.BufferGeometry[] = [];
    const ribbonParts: THREE.BufferGeometry[] = [];
    const adGroups: THREE.BufferGeometry[][] = BOARD_ADS.map(() => []);

    const box = (
      target: THREE.BufferGeometry[],
      width: number,
      height: number,
      depth: number,
      x: number,
      y: number,
      z: number
    ) => {
      const part = new THREE.BoxGeometry(width, height, depth);
      part.translate(x, y, z);
      target.push(part);
    };

    for (const sign of [-1, 1]) {
      for (let tier = 0; tier < tiers; tier += 1) {
        const target = tier % 2 === 0 ? lightParts : darkParts;
        box(target, 132, 2.3, TIER_STEP, 0, 1.15 + tier * TIER_RISE, sign * (TOUCHLINE_START + tier * TIER_STEP));
        box(target, TIER_STEP, 2.3, 88, sign * (GOAL_END_START + tier * TIER_STEP), 1.15 + tier * TIER_RISE, 0);
      }

      /* Roof over the touchline stand. */
      const roof = new THREE.BoxGeometry(150, 0.6, 30);
      roof.rotateX(sign * 0.14);
      roof.translate(0, 16.4, sign * 52.5);
      roofParts.push(roof);

      /* Roof over the goal-end stand. */
      const endRoof = new THREE.BoxGeometry(26, 0.6, 104);
      endRoof.rotateZ(-sign * 0.14);
      endRoof.translate(sign * 74, 16.4, 0);
      roofParts.push(endRoof);

      /* Bowl wall that closes off the sky behind the top tier. */
      box(wallParts, 156, 16, 1.2, 0, 8, sign * 56.8);
      box(wallParts, 1.2, 16, 112, sign * 77.8, 8, 0);

      /* LED ribbon under the roof edge. */
      box(ribbonParts, 148, 0.22, 0.14, 0, 13.4, sign * 56.14);
      box(ribbonParts, 0.14, 0.22, 92, sign * 77.14, 13.4, 0);
    }

    /* Advertising hoardings, grouped by creative. */
    let boardIndex = 0;
    const addBoard = (width: number, depth: number, x: number, z: number) => {
      const board = new THREE.BoxGeometry(width, 1.1, depth);
      board.translate(x, 0.65, z);
      adGroups[boardIndex % BOARD_ADS.length].push(board);
      boardIndex += 1;
    };
    for (const sign of [-1, 1]) {
      for (let x = -50; x <= 50; x += 4.6) addBoard(4.4, 0.3, x, sign * 36.9);
      for (let z = -29; z <= 29; z += 4.6) addBoard(0.3, 4.4, sign * 57.6, z);
    }

    return {
      light: merge(lightParts),
      dark: merge(darkParts),
      roof: merge(roofParts),
      wall: merge(wallParts),
      ribbon: merge(ribbonParts),
      ads: adGroups.map((group) => merge(group))
    };
  }, [tiers]);

  const materials = useMemo(
    () => ({
      light: new THREE.MeshStandardMaterial({ color: '#243753', roughness: 0.93, metalness: 0.05 }),
      dark: new THREE.MeshStandardMaterial({ color: '#182740', roughness: 0.95, metalness: 0.04 }),
      roof: new THREE.MeshStandardMaterial({ color: '#0d1929', roughness: 0.72, metalness: 0.32 }),
      wall: new THREE.MeshStandardMaterial({ map: textures.wall, roughness: 0.96, metalness: 0.02 }),
      ribbon: new THREE.MeshBasicMaterial({ color: '#bcd8ff', toneMapped: false }),
      ads: textures.ads.map(
        (map) =>
          new THREE.MeshStandardMaterial({
            map,
            emissive: new THREE.Color('#ffffff'),
            emissiveMap: map,
            emissiveIntensity: 0.85,
            roughness: 0.55,
            metalness: 0.05
          })
      )
    }),
    [textures]
  );

  useEffect(
    () => () => {
      Object.values(geometry).forEach((part) => {
        if (Array.isArray(part)) part.forEach((entry) => entry.dispose());
        else part.dispose();
      });
      Object.values(materials).forEach((material) => {
        if (Array.isArray(material)) material.forEach((entry) => entry.dispose());
        else material.dispose();
      });
      textures.wall.dispose();
      textures.ads.forEach((map) => map.dispose());
    },
    [geometry, materials, textures]
  );

  return (
    <group>
      <mesh geometry={geometry.light} material={materials.light} />
      <mesh geometry={geometry.dark} material={materials.dark} />
      <mesh geometry={geometry.roof} material={materials.roof} />
      <mesh geometry={geometry.wall} material={materials.wall} />
      <mesh geometry={geometry.ribbon} material={materials.ribbon} />
      {geometry.ads.map((part, index) => (
        <mesh key={BOARD_ADS[index].label} geometry={part} material={materials.ads[index]} />
      ))}
      <Crowd quality={quality} sim={sim} />
    </group>
  );
}

/* ───────────────────────────── floodlights & sky ───────────────────────────── */

function glowTexture(): THREE.CanvasTexture {
  return canvasTexture(128, 128, (ctx, width, height) => {
    const gradient = ctx.createRadialGradient(width / 2, height / 2, 2, width / 2, height / 2, width / 2);
    gradient.addColorStop(0, 'rgba(255,255,255,0.95)');
    gradient.addColorStop(0.24, 'rgba(214,234,255,0.55)');
    gradient.addColorStop(0.6, 'rgba(150,196,255,0.14)');
    gradient.addColorStop(1, 'rgba(110,160,255,0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, width, height);
  });
}

function Floodlights() {
  const glow = useMemo(() => glowTexture(), []);
  const parts = useMemo(() => {
    const poles: THREE.BufferGeometry[] = [];
    const heads: THREE.BufferGeometry[] = [];
    const lamps: THREE.BufferGeometry[] = [];

    for (const xSign of [-1, 1]) {
      for (const zSign of [-1, 1]) {
        const x = xSign * 84;
        const z = zSign * 60;

        const pole = new THREE.CylinderGeometry(0.42, 0.72, 34, 8);
        pole.translate(x, 17, z);
        poles.push(pole);

        const head = new THREE.BoxGeometry(6.4, 0.7, 1.9);
        head.translate(x, 34.6, z);
        heads.push(head);

        for (const offset of [-2.4, -1.2, 0, 1.2, 2.4]) {
          const lamp = new THREE.BoxGeometry(0.95, 0.5, 0.2);
          lamp.translate(x + offset, 34.5, z + 0.7);
          lamps.push(lamp);
        }
      }
    }

    return { poles: merge(poles), heads: merge(heads), lamps: merge(lamps) };
  }, []);

  useEffect(
    () => () => {
      Object.values(parts).forEach((part) => part.dispose());
      glow.dispose();
    },
    [parts, glow]
  );

  return (
    <group>
      <mesh geometry={parts.poles}>
        <meshStandardMaterial color="#24344c" roughness={0.62} metalness={0.45} />
      </mesh>
      <mesh geometry={parts.heads}>
        <meshStandardMaterial color="#1b2a41" roughness={0.5} metalness={0.4} />
      </mesh>
      <mesh geometry={parts.lamps}>
        <meshStandardMaterial color="#ffffff" emissive="#fff6d8" emissiveIntensity={3} toneMapped={false} />
      </mesh>
      {[-1, 1].map((xSign) =>
        [-1, 1].map((zSign) => (
          <sprite
            key={`${xSign}-${zSign}`}
            position={[xSign * 84, 34.5, zSign * 60]}
            scale={[19, 19, 1]}
          >
            <spriteMaterial
              map={glow}
              color="#dce9ff"
              transparent
              opacity={0.5}
              depthWrite={false}
              blending={THREE.AdditiveBlending}
              toneMapped={false}
            />
          </sprite>
        ))
      )}
    </group>
  );
}

function Sky() {
  const texture = useMemo(
    () =>
      canvasTexture(1024, 512, (ctx, width, height) => {
        const random = seeded(0x7a11e);
        const sky = ctx.createLinearGradient(0, 0, 0, height);
        sky.addColorStop(0, '#01040a');
        sky.addColorStop(0.32, '#050d1a');
        sky.addColorStop(0.56, '#0a1728');
        sky.addColorStop(0.72, '#122539');
        sky.addColorStop(0.82, '#1a3248');
        sky.addColorStop(0.9, '#0c1826');
        sky.addColorStop(1, '#04080f');
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, width, height);

        /* Faint city haze just above the horizon. */
        const haze = ctx.createRadialGradient(
          width * 0.52,
          height * 0.83,
          10,
          width * 0.52,
          height * 0.83,
          width * 0.5
        );
        haze.addColorStop(0, 'rgba(120,170,220,0.14)');
        haze.addColorStop(0.5, 'rgba(70,120,180,0.05)');
        haze.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = haze;
        ctx.fillRect(0, 0, width, height);

        /* Stars fade out towards the horizon so the dome has depth. */
        for (let star = 0; star < 620; star += 1) {
          const x = random() * width;
          const y = random() * height * 0.62;
          const fade = 1 - y / (height * 0.62);
          const size = 0.7 + random() * 1.5;
          ctx.fillStyle = `rgba(${198 + Math.floor(random() * 40)},220,255,${
            (0.18 + random() * 0.6) * fade
          })`;
          ctx.fillRect(x, y, size, size);
        }

        /* A soft moon. */
        const moonX = width * 0.76;
        const moonY = height * 0.16;
        const moonGlow = ctx.createRadialGradient(moonX, moonY, 2, moonX, moonY, 46);
        moonGlow.addColorStop(0, 'rgba(232,242,255,0.9)');
        moonGlow.addColorStop(0.22, 'rgba(214,232,255,0.5)');
        moonGlow.addColorStop(0.55, 'rgba(160,196,255,0.1)');
        moonGlow.addColorStop(1, 'rgba(120,160,255,0)');
        ctx.fillStyle = moonGlow;
        ctx.fillRect(moonX - 50, moonY - 50, 100, 100);
        ctx.fillStyle = '#eef5ff';
        ctx.beginPath();
        ctx.arc(moonX, moonY, 11, 0, Math.PI * 2);
        ctx.fill();
      }),
    []
  );

  useEffect(() => () => texture.dispose(), [texture]);

  return (
    <mesh renderOrder={-5}>
      <sphereGeometry args={[460, 32, 18]} />
      <meshBasicMaterial
        map={texture}
        side={THREE.BackSide}
        depthWrite={false}
        fog={false}
        toneMapped={false}
      />
    </mesh>
  );
}

/* ───────────────────────────── corner flags ───────────────────────────── */

const CORNERS: [number, number][] = [
  [-FIELD.halfLength, -FIELD.halfWidth],
  [-FIELD.halfLength, FIELD.halfWidth],
  [FIELD.halfLength, -FIELD.halfWidth],
  [FIELD.halfLength, FIELD.halfWidth]
];

/** Four flags that ripple in the floodlit air, so the pitch edges breathe. */
function CornerFlags() {
  const cloths = useRef<(THREE.Group | null)[]>([]);

  useFrame(({ clock }) => {
    const time = clock.elapsedTime;
    cloths.current.forEach((cloth, index) => {
      if (!cloth) return;
      cloth.rotation.y = Math.sin(time * 2.1 + index * 1.7) * 0.24 + Math.sin(time * 5.6 + index) * 0.07;
      cloth.rotation.z = Math.sin(time * 1.7 + index * 0.8) * 0.06;
    });
  });

  return (
    <group>
      {CORNERS.map(([x, z], index) => (
        <group key={`${x}:${z}`} position={[x, 0, z]}>
          <mesh position={[0, 0.75, 0]}>
            <cylinderGeometry args={[0.018, 0.024, 1.5, 6]} />
            <meshStandardMaterial color="#e9eef7" roughness={0.6} />
          </mesh>
          <group
            ref={(node) => {
              cloths.current[index] = node;
            }}
            position={[0, 1.2, 0]}
          >
            <mesh position={[0.17, 0, 0]}>
              <planeGeometry args={[0.44, 0.28]} />
              <meshStandardMaterial color="#ffd166" side={THREE.DoubleSide} roughness={0.8} />
            </mesh>
          </group>
        </group>
      ))}
    </group>
  );
}

export function Stadium({ quality, sim }: { quality: 'high' | 'balanced'; sim: MatchSimulation }) {
  return (
    <group>
      <Pitch />
      <Goals sim={sim} />
      <CornerFlags />
      <StandFlags quality={quality} sim={sim} />
      <Stands quality={quality} sim={sim} />
      <Floodlights />
      <Sky />
    </group>
  );
}
