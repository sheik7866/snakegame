import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { KitBase, KitColors } from '../types';
import { lookFor } from '../data/playerLook';
import type { MatchSimulation } from './sim/MatchSimulation';
import { expressionFor } from './playerExpression';
import { switchHintScreen } from './switchHint';
import { shouldJump } from './aerial';

const THIGH_LENGTH = 0.43;
const CALF_LENGTH = 0.42;
const UPPER_ARM_LENGTH = 0.255;
const FORE_ARM_LENGTH = 0.255;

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
    ctx.font = 'bold 96px Inter, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(number), 64, 84);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

function kitShirtTexture(kit: KitBase): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const accent = kit.accent ?? kit.trim;

  if (ctx) {
    ctx.fillStyle = kit.shirt;
    ctx.fillRect(0, 0, 256, 256);

    switch (kit.pattern ?? 'solid') {
      case 'stripes': {
        ctx.fillStyle = accent;
        const width = 42;
        for (let x = -256; x < 512; x += width * 2) ctx.fillRect(x, 0, width, 256);
        break;
      }
      case 'hoops': {
        ctx.fillStyle = accent;
        for (let y = 18; y < 256; y += 64) ctx.fillRect(0, y, 256, 28);
        break;
      }
      case 'sash': {
        ctx.save();
        ctx.translate(128, 128);
        ctx.rotate(-Math.PI / 4);
        ctx.fillStyle = accent;
        ctx.fillRect(-200, -27, 400, 54);
        ctx.restore();
        break;
      }
      case 'checker': {
        const size = 64;
        ctx.fillStyle = accent;
        for (let row = 0; row < 4; row += 1) {
          for (let col = 0; col < 4; col += 1) {
            if ((row + col) % 2 === 0) ctx.fillRect(col * size, row * size, size, size);
          }
        }
        break;
      }
      case 'cross': {
        ctx.fillStyle = accent;
        ctx.fillRect(106, 0, 44, 256);
        ctx.fillRect(0, 106, 256, 44);
        break;
      }
      case 'halves': {
        ctx.fillStyle = accent;
        ctx.fillRect(128, 0, 128, 256);
        break;
      }
      default:
        break;
    }

    /* A little top-to-bottom shading keeps the flat cloth from looking plastic. */
    const gradient = ctx.createLinearGradient(0, 0, 0, 256);
    gradient.addColorStop(0, 'rgba(255,255,255,0.13)');
    gradient.addColorStop(0.45, 'rgba(255,255,255,0.02)');
    gradient.addColorStop(1, 'rgba(0,0,0,0.1)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 256, 256);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.needsUpdate = true;
  return texture;
}


interface PlayerSlot {
  side: 'home' | 'away';
  isGK: boolean;
  /** Index within the side's outfield torso/sleeve pools. */
  slot: number;
  /** Index within the side's keeper torso/sleeve pools. */
  keeperSlot: number;
}

interface PlayersProps {
  sim: MatchSimulation;
  kits: { home: KitColors; away: KitColors };
  controlledId: number;
  /** Changes when a substitution hands a shirt to another player. */
  revision: number;
}

/**
 * All 22 footballers, built from instanced humanoid parts. The rig uses a
 * rounded torso, head and hair, joints at the hips, knees, shoulders and
 * elbows, plus kit trim, socks and boots. Every limb is driven by a running
 * cycle, so the side reads as players rather than blocks.
 */
export function Players({ sim, kits, controlledId, revision }: PlayersProps) {
  const count = sim.players.length;

  const torsoHomeMesh = useRef<THREE.InstancedMesh>(null);
  const torsoAwayMesh = useRef<THREE.InstancedMesh>(null);
  const shortsMesh = useRef<THREE.InstancedMesh>(null);
  const shortsHemMesh = useRef<THREE.InstancedMesh>(null);
  const shortLegMesh = useRef<THREE.InstancedMesh>(null);
  const thighMesh = useRef<THREE.InstancedMesh>(null);
  const calfMesh = useRef<THREE.InstancedMesh>(null);
  const sockBandMesh = useRef<THREE.InstancedMesh>(null);
  const bootMesh = useRef<THREE.InstancedMesh>(null);
  const sleeveHomeMesh = useRef<THREE.InstancedMesh>(null);
  const sleeveAwayMesh = useRef<THREE.InstancedMesh>(null);
  const keeperTorsoHomeMesh = useRef<THREE.InstancedMesh>(null);
  const keeperTorsoAwayMesh = useRef<THREE.InstancedMesh>(null);
  const keeperSleeveHomeMesh = useRef<THREE.InstancedMesh>(null);
  const keeperSleeveAwayMesh = useRef<THREE.InstancedMesh>(null);
  const bicepMesh = useRef<THREE.InstancedMesh>(null);
  const forearmMesh = useRef<THREE.InstancedMesh>(null);
  const handMesh = useRef<THREE.InstancedMesh>(null);
  const cuffMesh = useRef<THREE.InstancedMesh>(null);
  const neckMesh = useRef<THREE.InstancedMesh>(null);
  const headMesh = useRef<THREE.InstancedMesh>(null);
  const hairMesh = useRef<THREE.InstancedMesh>(null);
  const hairBackMesh = useRef<THREE.InstancedMesh>(null);
  const earMesh = useRef<THREE.InstancedMesh>(null);
  const noseMesh = useRef<THREE.InstancedMesh>(null);
  const eyeMesh = useRef<THREE.InstancedMesh>(null);
  const browMesh = useRef<THREE.InstancedMesh>(null);
  const mouthMesh = useRef<THREE.InstancedMesh>(null);
  const collarMesh = useRef<THREE.InstancedMesh>(null);
  const ring = useRef<THREE.Mesh>(null);
  const nextRing = useRef<THREE.Mesh>(null);
  const numberRefs = useRef<(THREE.Mesh | null)[]>([]);
  /** Jump cycle per player: 0 grounded, 0..1 in the air. */
  const jumps = useRef<number[]>([]);

  const geometries = useMemo(() => {
    const torso = new THREE.CapsuleGeometry(0.225, 0.16, 6, 16);
    torso.scale(1, 0.84, 0.66);

    const shorts = new THREE.CapsuleGeometry(0.19, 0.04, 4, 12);
    shorts.scale(1, 0.58, 0.78);

    const shortLeg = new THREE.CylinderGeometry(0.102, 0.115, 0.17, 12);
    shortLeg.translate(0, -0.085, 0);

    const shortsHem = new THREE.TorusGeometry(0.112, 0.008, 5, 14);
    shortsHem.rotateX(Math.PI / 2);

    const thigh = new THREE.CapsuleGeometry(0.075, 0.29, 4, 10);
    thigh.translate(0, -0.22, 0);

    const calf = new THREE.CapsuleGeometry(0.06, 0.31, 4, 10);
    calf.translate(0, -0.215, 0);

    const sockBand = new THREE.TorusGeometry(0.063, 0.011, 5, 12);
    sockBand.rotateX(Math.PI / 2);

    const boot = new THREE.CapsuleGeometry(0.07, 0.16, 4, 10);
    boot.rotateX(Math.PI / 2);
    boot.translate(0, -0.045, 0.07);

    const sleeve = new THREE.CapsuleGeometry(0.064, 0.06, 4, 10);
    sleeve.translate(0, -0.095, 0);

    const bicep = new THREE.CapsuleGeometry(0.05, 0.02, 4, 8);
    bicep.translate(0, -0.22, 0);

    const forearm = new THREE.CapsuleGeometry(0.052, 0.15, 4, 10);
    forearm.translate(0, -0.127, 0);

    const hand = new THREE.SphereGeometry(0.052, 10, 8);
    hand.scale(1, 0.9, 0.78);

    const neck = new THREE.CylinderGeometry(0.052, 0.06, 0.12, 10);

    const head = new THREE.SphereGeometry(0.105, 18, 14);
    head.scale(1, 1.1, 0.96);

    const hair = new THREE.SphereGeometry(0.11, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.42);
    hair.scale(1.01, 1.03, 1.01);

    const hairBack = new THREE.SphereGeometry(0.102, 14, 10);
    hairBack.scale(1.02, 0.82, 0.78);

    const ear = new THREE.SphereGeometry(0.021, 8, 6);
    ear.scale(0.55, 1, 0.8);

    const nose = new THREE.SphereGeometry(0.018, 8, 6);
    nose.scale(0.8, 1, 1.3);

    const eye = new THREE.SphereGeometry(0.0115, 6, 6);

    const brow = new THREE.BoxGeometry(0.034, 0.008, 0.012);
    const mouth = new THREE.TorusGeometry(0.024, 0.005, 4, 12, Math.PI);

    const collar = new THREE.TorusGeometry(0.078, 0.012, 5, 12);
    collar.rotateX(Math.PI / 2);

    const cuff = new THREE.TorusGeometry(0.064, 0.01, 5, 10);
    cuff.rotateX(Math.PI / 2);

    return {
      torso,
      shorts,
      shortsHem,
      shortLeg,
      thigh,
      calf,
      sockBand,
      boot,
      sleeve,
      bicep,
      forearm,
      hand,
      neck,
      head,
      hair,
      hairBack,
      ear,
      nose,
      eye,
      brow,
      mouth,
      collar,
      cuff
    };
  }, []);

  const looks = useMemo(
    () => sim.players.map((player) => lookFor(player.name, player.number, player.isGK)),
    [sim, revision]
  );

  /* Outfielders and keepers are pooled separately: keepers wear their own shirt. */
  const sideSlots = useMemo<PlayerSlot[]>(() => {
    const counters = { home: 0, away: 0, homeKeeper: 0, awayKeeper: 0 };
    return sim.players.map((player) => {
      if (player.side === 'home') {
        return player.isGK
          ? { side: 'home', isGK: true, slot: -1, keeperSlot: counters.homeKeeper++ }
          : { side: 'home', isGK: false, slot: counters.home++, keeperSlot: -1 };
      }
      return player.isGK
        ? { side: 'away', isGK: true, slot: -1, keeperSlot: counters.awayKeeper++ }
        : { side: 'away', isGK: false, slot: counters.away++, keeperSlot: -1 };
    });
  }, [sim, revision]);

  const homeSlots = sideSlots.filter((slot) => slot.side === 'home');
  const awaySlots = sideSlots.filter((slot) => slot.side === 'away');
  const homeCount = Math.max(1, homeSlots.filter((slot) => !slot.isGK).length);
  const awayCount = Math.max(1, awaySlots.filter((slot) => !slot.isGK).length);
  const homeKeeperCount = Math.max(1, homeSlots.filter((slot) => slot.isGK).length);
  const awayKeeperCount = Math.max(1, awaySlots.filter((slot) => slot.isGK).length);

  /* One patterned shirt texture per shirt (outfield and keeper), shared by torso and sleeves. */
  const kitMaps = useMemo(
    () => ({
      home: kitShirtTexture(kits.home),
      away: kitShirtTexture(kits.away),
      homeKeeper: kitShirtTexture(kits.home.keeper),
      awayKeeper: kitShirtTexture(kits.away.keeper)
    }),
    [kits]
  );

  const materials = useMemo(
    () => ({
      homeKit: new THREE.MeshStandardMaterial({ map: kitMaps.home, roughness: 0.82, metalness: 0.02 }),
      awayKit: new THREE.MeshStandardMaterial({ map: kitMaps.away, roughness: 0.82, metalness: 0.02 }),
      homeKeeperKit: new THREE.MeshStandardMaterial({ map: kitMaps.homeKeeper, roughness: 0.82, metalness: 0.02 }),
      awayKeeperKit: new THREE.MeshStandardMaterial({ map: kitMaps.awayKeeper, roughness: 0.82, metalness: 0.02 }),
      kit: new THREE.MeshStandardMaterial({ roughness: 0.82, metalness: 0.02 }),
      skin: new THREE.MeshStandardMaterial({ roughness: 0.62, metalness: 0.01 }),
      hair: new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0 }),
      boot: new THREE.MeshStandardMaterial({ roughness: 0.34, metalness: 0.05 }),
      eye: new THREE.MeshBasicMaterial({ color: '#17120f' }),
      mouth: new THREE.MeshStandardMaterial({ color: '#5b2f28', roughness: 0.72, metalness: 0 })
    }),
    [kitMaps]
  );

  const numberMaps = useMemo(
    () =>
      sim.players.map((player) => {
        const sideKit = player.side === 'home' ? kits.home : kits.away;
        const kit = player.isGK ? sideKit.keeper : sideKit;
        return numberTexture(player.number, kit.shirt, kit.trim);
      }),
    [sim, kits, revision]
  );

  useEffect(
    () => () => {
      Object.values(geometries).forEach((geometry) => geometry.dispose());
      Object.values(materials).forEach((material) => material.dispose());
      Object.values(kitMaps).forEach((map) => map.dispose());
      numberMaps.forEach((map) => map.dispose());
    },
    [geometries, materials, kitMaps, numberMaps]
  );

  /* Per-instance kit, skin, hair and boot colours, set once. */
  useEffect(() => {
    const colour = new THREE.Color();
    const paint = (mesh: THREE.InstancedMesh | null, instance: number, hex: string) => {
      mesh?.setColorAt(instance, colour.set(hex));
    };

    sim.players.forEach((player, index) => {
      const sideKit = player.side === 'home' ? kits.home : kits.away;
      const kit = player.isGK ? sideKit.keeper : sideKit;
      const look = looks[index];
      const legLeft = index * 2;
      const legRight = legLeft + 1;

      paint(shortsMesh.current, index, kit.shorts);
      paint(shortsHemMesh.current, legLeft, kit.trim);
      paint(shortsHemMesh.current, legRight, kit.trim);
      paint(shortLegMesh.current, legLeft, kit.shorts);
      paint(shortLegMesh.current, legRight, kit.shorts);
      paint(thighMesh.current, legLeft, look.skin);
      paint(thighMesh.current, legRight, look.skin);
      paint(calfMesh.current, legLeft, kit.socks);
      paint(calfMesh.current, legRight, kit.socks);
      paint(sockBandMesh.current, legLeft, kit.trim);
      paint(sockBandMesh.current, legRight, kit.trim);
      paint(bootMesh.current, legLeft, look.boot);
      paint(bootMesh.current, legRight, look.boot);
      paint(bicepMesh.current, legLeft, player.isGK ? kit.shirt : look.skin);
      paint(bicepMesh.current, legRight, player.isGK ? kit.shirt : look.skin);
      paint(forearmMesh.current, legLeft, player.isGK ? kit.shirt : look.skin);
      paint(forearmMesh.current, legRight, player.isGK ? kit.shirt : look.skin);
      paint(handMesh.current, legLeft, player.isGK ? '#f3f6f9' : look.skin);
      paint(handMesh.current, legRight, player.isGK ? '#f3f6f9' : look.skin);
      paint(cuffMesh.current, legLeft, kit.trim);
      paint(cuffMesh.current, legRight, kit.trim);
      paint(neckMesh.current, index, look.skin);
      paint(headMesh.current, index, look.skin);
      paint(hairMesh.current, index, look.hair);
      paint(hairBackMesh.current, index, look.hair);
      paint(earMesh.current, legLeft, look.skin);
      paint(earMesh.current, legRight, look.skin);
      paint(noseMesh.current, index, look.skin);
      paint(browMesh.current, legLeft, look.hair);
      paint(browMesh.current, legRight, look.hair);
      paint(collarMesh.current, index, kit.trim);
    });

    [
      shortsMesh,
      shortsHemMesh,
      shortLegMesh,
      thighMesh,
      calfMesh,
      sockBandMesh,
      bootMesh,
      bicepMesh,
      forearmMesh,
      handMesh,
      cuffMesh,
      neckMesh,
      headMesh,
      hairMesh,
      hairBackMesh,
      earMesh,
      noseMesh,
      browMesh,
      collarMesh
    ].forEach((ref) => {
      if (ref.current?.instanceColor) ref.current.instanceColor.needsUpdate = true;
      ref.current?.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    });
  }, [sim, kits, looks]);

  const rig = useMemo(() => {
    const root = new THREE.Object3D();
    const upper = new THREE.Object3D();
    root.add(upper);

    const hipLeft = new THREE.Object3D();
    hipLeft.position.set(-0.105, 0, 0);
    root.add(hipLeft);
    const kneeLeft = new THREE.Object3D();
    kneeLeft.position.set(0, -THIGH_LENGTH, 0);
    hipLeft.add(kneeLeft);
    const ankleLeft = new THREE.Object3D();
    ankleLeft.position.set(0, -CALF_LENGTH, 0);
    kneeLeft.add(ankleLeft);

    const hipRight = new THREE.Object3D();
    hipRight.position.set(0.105, 0, 0);
    root.add(hipRight);
    const kneeRight = new THREE.Object3D();
    kneeRight.position.set(0, -THIGH_LENGTH, 0);
    hipRight.add(kneeRight);
    const ankleRight = new THREE.Object3D();
    ankleRight.position.set(0, -CALF_LENGTH, 0);
    kneeRight.add(ankleRight);

    const shoulderLeft = new THREE.Object3D();
    shoulderLeft.position.set(-0.255, 0.54, 0);
    upper.add(shoulderLeft);
    const elbowLeft = new THREE.Object3D();
    elbowLeft.position.set(0, -UPPER_ARM_LENGTH, 0);
    shoulderLeft.add(elbowLeft);
    const wristLeft = new THREE.Object3D();
    wristLeft.position.set(0, -FORE_ARM_LENGTH, 0);
    elbowLeft.add(wristLeft);

    const shoulderRight = new THREE.Object3D();
    shoulderRight.position.set(0.255, 0.54, 0);
    upper.add(shoulderRight);
    const elbowRight = new THREE.Object3D();
    elbowRight.position.set(0, -UPPER_ARM_LENGTH, 0);
    shoulderRight.add(elbowRight);
    const wristRight = new THREE.Object3D();
    wristRight.position.set(0, -FORE_ARM_LENGTH, 0);
    elbowRight.add(wristRight);

    return {
      root,
      upper,
      hipLeft,
      kneeLeft,
      ankleLeft,
      hipRight,
      kneeRight,
      ankleRight,
      shoulderLeft,
      elbowLeft,
      wristLeft,
      shoulderRight,
      elbowRight,
      wristRight
    };
  }, []);

  const phases = useRef<Float32Array>(new Float32Array(count));
  const previousFacing = useRef<Float32Array>(new Float32Array(count));
  const previousSpeed = useRef<Float32Array>(new Float32Array(count));
  const banks = useRef<Float32Array>(new Float32Array(count));
  const cardsSeen = useRef(0);
  const cardFlash = useRef<{ side: 'home' | 'away'; number: number; until: number } | null>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const partPosition = useMemo(() => new THREE.Vector3(), []);
  const partScale = useMemo(() => new THREE.Vector3(1, 1, 1), []);
  const partEuler = useMemo(() => new THREE.Euler(), []);
  const partQuaternion = useMemo(() => new THREE.Quaternion(), []);
  const partMatrix = useMemo(() => new THREE.Matrix4(), []);
  const hintPoint = useMemo(() => new THREE.Vector3(), []);

  useFrame((state, delta) => {
    const players = sim.players;

    if (sim.cards.length !== cardsSeen.current) {
      const latest = sim.cards[sim.cards.length - 1];
      cardsSeen.current = sim.cards.length;
      cardFlash.current = latest
        ? { side: latest.side, number: latest.number, until: state.clock.elapsedTime + 4 }
        : null;
    }
    const flash = cardFlash.current && state.clock.elapsedTime < cardFlash.current.until
      ? cardFlash.current
      : null;
    const lastGoal = sim.goals[sim.goals.length - 1];
    const goalSide = sim.phase === 'goal' && lastGoal ? lastGoal.side : null;

    const hide = (mesh: THREE.InstancedMesh | null, instance: number) => {
      if (!mesh) return;
      dummy.position.set(0, -40, 0);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(0.0001);
      dummy.updateMatrix();
      mesh.setMatrixAt(instance, dummy.matrix);
    };

    const hidePlayer = (index: number) => {
      const layout = sideSlots[index];
      const slot = layout.isGK ? layout.keeperSlot : layout.slot;
      const torso = layout.isGK
        ? layout.side === 'home'
          ? keeperTorsoHomeMesh.current
          : keeperTorsoAwayMesh.current
        : layout.side === 'home'
          ? torsoHomeMesh.current
          : torsoAwayMesh.current;
      hide(torso, slot);
      const sleeves = layout.isGK
        ? layout.side === 'home'
          ? keeperSleeveHomeMesh.current
          : keeperSleeveAwayMesh.current
        : layout.side === 'home'
          ? sleeveHomeMesh.current
          : sleeveAwayMesh.current;
      hide(sleeves, slot * 2);
      hide(sleeves, slot * 2 + 1);
      [
        shortsMesh,
        neckMesh,
        headMesh,
        hairMesh,
        hairBackMesh,
        noseMesh,
        mouthMesh,
        collarMesh
      ].forEach((ref) => hide(ref.current, index));
      [
        shortsHemMesh,
        shortLegMesh,
        thighMesh,
        calfMesh,
        sockBandMesh,
        bootMesh,
        bicepMesh,
        forearmMesh,
        handMesh,
        cuffMesh,
        earMesh,
        eyeMesh,
        browMesh
      ].forEach((ref) => {
        hide(ref.current, index * 2);
        hide(ref.current, index * 2 + 1);
      });
      const number = numberRefs.current[index];
      if (number) number.visible = false;
    };

    const setStatic = (
      mesh: THREE.InstancedMesh | null,
      instance: number,
      parent: THREE.Object3D,
      x: number,
      y: number,
      z: number,
      rx = 0,
      ry = 0,
      rz = 0,
      sx = 1,
      sy = 1,
      sz = 1
    ) => {
      if (!mesh) return;
      partPosition.set(x, y, z);
      partEuler.set(rx, ry, rz);
      partQuaternion.setFromEuler(partEuler);
      partScale.set(sx, sy, sz);
      partMatrix.compose(partPosition, partQuaternion, partScale);
      partMatrix.premultiply(parent.matrixWorld);
      mesh.setMatrixAt(instance, partMatrix);
    };

    for (let index = 0; index < players.length; index += 1) {
      const player = players[index];
      if (player.sentOff || player.suspended) {
        hidePlayer(index);
        continue;
      }

      const look = looks[index];
      const layout = sideSlots[index];
      const yaw = player.facing;
      const speed = Math.hypot(player.vel.x, player.vel.z);
      const gait = Math.min(1, speed / 0.7);
      const stride = Math.min(1, speed / 8.2);
      // Cadence follows ground speed so the feet plant instead of sliding.
      phases.current[index] += speed * 3.05 * delta;
      const cycle = phases.current[index];
      const amplitude = (0.08 + 0.68 * stride) * gait;

      const swing = amplitude * Math.sin(cycle);
      const swingRight = amplitude * Math.sin(cycle + Math.PI);
      const kneeLeft = Math.max(0, swing) * 1.15 + 0.035;
      const kneeRight = Math.max(0, swingRight) * 1.15 + 0.035;
      const ankleLeft = -(swing + kneeLeft) * 0.62;
      const ankleRight = -(swingRight + kneeRight) * 0.62;
      const armLeft = -swing * 0.82;
      const armRight = -swingRight * 0.82;
      const elbowBend = -0.16 - stride * 0.62;
      const bob = Math.abs(Math.sin(cycle * 2)) * 0.036 * stride * gait;

      // Lean into acceleration and bank into turns like a runner.
      const accel = (speed - previousSpeed.current[index]) / Math.max(delta, 1 / 240);
      previousSpeed.current[index] = speed;
      const push = Math.max(-0.05, Math.min(0.1, accel * 0.012));
      const idle = 1 - gait;
      const breathe = Math.sin(state.clock.elapsedTime * 1.9 + index) * 0.012 * idle;
      const lean = Math.min(0.24, speed * 0.028) + push;

      let turned = yaw - previousFacing.current[index];
      while (turned > Math.PI) turned -= Math.PI * 2;
      while (turned < -Math.PI) turned += Math.PI * 2;
      previousFacing.current[index] = yaw;
      const turnRate = turned / Math.max(delta, 1 / 240);
      const targetBank = Math.max(-0.22, Math.min(0.22, -turnRate * Math.min(speed, 8) * 0.012));
      banks.current[index] += (targetBank - banks.current[index]) * Math.min(1, delta * 8);

      // Go up for a ball dropping out of the sky: a header jump layered over
      // whatever the legs are doing.
      const jumpPhase = jumps.current[index] ?? 0;
      let jumpLift = 0;
      if (jumpPhase > 0) {
        jumpLift = Math.sin(Math.PI * jumpPhase) * 0.5;
        // Frozen with the match clock so a pause holds the player mid-air.
        const next = jumpPhase + (sim.paused ? 0 : delta) / 0.62;
        jumps.current[index] = next >= 1 ? 0 : next;
      } else {
        const aerial = shouldJump(
          sim.ball.pos.y,
          Math.hypot(sim.ball.pos.x - player.pos.x, sim.ball.pos.z - player.pos.z)
        );
        if (aerial) jumps.current[index] = 0.001;
      }

      rig.root.position.set(player.pos.x, look.height + bob + jumpLift, player.pos.z);
      rig.root.rotation.set(0, yaw, 0);
      rig.root.scale.setScalar(look.height);
      rig.upper.rotation.x = lean + breathe;
      // Bank the torso into the turn; the legs stay under the body.
      rig.upper.rotation.z = banks.current[index];

      rig.hipLeft.rotation.x = swing;
      rig.hipRight.rotation.x = swingRight;
      rig.kneeLeft.rotation.x = kneeLeft;
      rig.kneeRight.rotation.x = kneeRight;
      rig.ankleLeft.rotation.x = ankleLeft;
      rig.ankleRight.rotation.x = ankleRight;

      rig.shoulderLeft.rotation.set(armLeft, 0, -0.11, 'XYZ');
      rig.shoulderRight.rotation.set(armRight, 0, 0.11, 'XYZ');
      rig.elbowLeft.rotation.x = elbowBend - Math.max(0, armLeft) * 0.28;
      rig.elbowRight.rotation.x = elbowBend - Math.max(0, armRight) * 0.28;

      if (jumpLift > 0.02) {
        // Arms up and elbows soft, the way a man climbs for a header.
        rig.shoulderLeft.rotation.set(-1.55, 0, -0.3, 'XYZ');
        rig.shoulderRight.rotation.set(-1.55, 0, 0.3, 'XYZ');
        rig.elbowLeft.rotation.x = -0.35;
        rig.elbowRight.rotation.x = -0.35;
      }

      /* Action poses ride on top of the run cycle: a struck ball swings the
         kicking leg, a tackle goes to ground, a keeper spreads for a save. */
      const now = sim.now;
      const kickAge = now - player.kickAt;
      if (kickAge >= 0 && kickAge < 0.34) {
        const strike = Math.sin(Math.min(1, (kickAge / 0.34) * 1.2) * Math.PI);
        rig.hipRight.rotation.x = -1.05 * strike;
        rig.kneeRight.rotation.x = 0.2 + 0.55 * (1 - strike);
        rig.ankleRight.rotation.x = -0.25 * strike;
        rig.shoulderLeft.rotation.x = 0.42 * strike;
        rig.shoulderRight.rotation.x = -0.32 * strike;
        rig.upper.rotation.x = lean + 0.16 * strike;
      }

      // tackleAt is a 0.5 s cooldown ahead of the clock; read it back as an age.
      const tackleAge = 0.5 - (player.tackleAt - now);
      if (tackleAge >= 0 && tackleAge < 0.5) {
        const slide = Math.sin(Math.min(1, (tackleAge / 0.5) * 1.4) * Math.PI);
        rig.root.position.y = look.height * 0.62 + bob;
        rig.hipRight.rotation.x = -0.95 * slide;
        rig.kneeRight.rotation.x = 0.1;
        rig.ankleRight.rotation.x = 0;
        rig.hipLeft.rotation.x = 0.5 * slide;
        rig.kneeLeft.rotation.x = 0.9 * slide;
        rig.upper.rotation.x = lean - 0.35 * slide;
        rig.shoulderLeft.rotation.x = 0.7 * slide;
        rig.shoulderRight.rotation.x = -0.7 * slide;
      }

      const saveAge = now - player.saveAt;
      if (player.isGK && saveAge >= 0 && saveAge < 0.9) {
        const reach = Math.sin(Math.min(1, (saveAge / 0.9) * 1.3) * Math.PI);
        const toBall = sim.ball.pos.z > player.pos.z ? 1 : -1;
        rig.root.position.y = look.height * (1 - 0.22 * reach) + bob;
        rig.upper.rotation.z = banks.current[index] - toBall * 0.75 * reach;
        rig.shoulderLeft.rotation.set(-1.45 * reach, 0, -0.5 - 0.55 * reach, 'XYZ');
        rig.shoulderRight.rotation.set(-1.45 * reach, 0, 0.5 + 0.55 * reach, 'XYZ');
        rig.hipLeft.rotation.x = 0.3 * reach * toBall;
        rig.hipRight.rotation.x = -0.3 * reach * toBall;
      }

      rig.root.updateMatrixWorld(true);

      const torso = layout.isGK
        ? layout.side === 'home'
          ? keeperTorsoHomeMesh.current
          : keeperTorsoAwayMesh.current
        : layout.side === 'home'
          ? torsoHomeMesh.current
          : torsoAwayMesh.current;
      setStatic(torso, layout.isGK ? layout.keeperSlot : layout.slot, rig.upper, 0, 0.36, 0);
      setStatic(shortsMesh.current, index, rig.root, 0, 0.01, 0);
      setStatic(shortsHemMesh.current, index * 2, rig.hipLeft, 0, -0.166, 0);
      setStatic(shortsHemMesh.current, index * 2 + 1, rig.hipRight, 0, -0.166, 0);
      setStatic(neckMesh.current, index, rig.upper, 0, 0.6, 0);
      setStatic(headMesh.current, index, rig.upper, 0, 0.78, 0);
      setStatic(hairMesh.current, index, rig.upper, 0, 0.796, -0.003);
      setStatic(hairBackMesh.current, index, rig.upper, 0, 0.78, -0.033);
      setStatic(noseMesh.current, index, rig.upper, 0, 0.775, 0.104);
      setStatic(earMesh.current, index * 2, rig.upper, -0.107, 0.79, -0.003);
      setStatic(earMesh.current, index * 2 + 1, rig.upper, 0.107, 0.79, -0.003);
      setStatic(eyeMesh.current, index * 2, rig.upper, -0.036, 0.798, 0.096);
      setStatic(eyeMesh.current, index * 2 + 1, rig.upper, 0.036, 0.798, 0.096);

      const expression = expressionFor({
        phase: sim.phase,
        side: player.side,
        homeGoals: sim.homeGoals,
        awayGoals: sim.awayGoals,
        goalSide,
        booked: flash?.side === player.side && flash.number === player.number,
        controlled: index === controlledId
      });
      const browTilt = expression === 'angry' ? 0.45 : expression === 'sad' ? -0.3 : 0;
      const browLift = expression === 'shocked' ? 0.006 : 0;
      setStatic(browMesh.current, index * 2, rig.upper, -0.0365, 0.819 + browLift, 0.0965, 0, 0, -browTilt);
      setStatic(browMesh.current, index * 2 + 1, rig.upper, 0.0365, 0.819 + browLift, 0.0965, 0, 0, browTilt);
      const mouthTilt = expression === 'happy' ? Math.PI : 0;
      const mouthHeight =
        expression === 'happy' ? 1 : expression === 'sad' ? 0.85 : expression === 'angry' ? 0.12 : 0.16;
      setStatic(
        mouthMesh.current,
        index,
        rig.upper,
        0,
        expression === 'angry' ? 0.744 : 0.747,
        0.1,
        0,
        0,
        mouthTilt,
        1,
        mouthHeight,
        1
      );
      setStatic(collarMesh.current, index, rig.upper, 0, 0.59, 0);

      if (shortLegMesh.current) {
        shortLegMesh.current.setMatrixAt(index * 2, rig.hipLeft.matrixWorld);
        shortLegMesh.current.setMatrixAt(index * 2 + 1, rig.hipRight.matrixWorld);
      }
      if (thighMesh.current) {
        thighMesh.current.setMatrixAt(index * 2, rig.hipLeft.matrixWorld);
        thighMesh.current.setMatrixAt(index * 2 + 1, rig.hipRight.matrixWorld);
      }
      if (calfMesh.current) {
        calfMesh.current.setMatrixAt(index * 2, rig.kneeLeft.matrixWorld);
        calfMesh.current.setMatrixAt(index * 2 + 1, rig.kneeRight.matrixWorld);
      }
      if (sockBandMesh.current) {
        sockBandMesh.current.setMatrixAt(index * 2, rig.kneeLeft.matrixWorld);
        sockBandMesh.current.setMatrixAt(index * 2 + 1, rig.kneeRight.matrixWorld);
      }
      if (bootMesh.current) {
        bootMesh.current.setMatrixAt(index * 2, rig.ankleLeft.matrixWorld);
        bootMesh.current.setMatrixAt(index * 2 + 1, rig.ankleRight.matrixWorld);
      }
      const sleeves = layout.isGK
        ? layout.side === 'home'
          ? keeperSleeveHomeMesh.current
          : keeperSleeveAwayMesh.current
        : layout.side === 'home'
          ? sleeveHomeMesh.current
          : sleeveAwayMesh.current;
      if (sleeves) {
        const slot = layout.isGK ? layout.keeperSlot : layout.slot;
        sleeves.setMatrixAt(slot * 2, rig.shoulderLeft.matrixWorld);
        sleeves.setMatrixAt(slot * 2 + 1, rig.shoulderRight.matrixWorld);
      }
      if (bicepMesh.current) {
        bicepMesh.current.setMatrixAt(index * 2, rig.shoulderLeft.matrixWorld);
        bicepMesh.current.setMatrixAt(index * 2 + 1, rig.shoulderRight.matrixWorld);
      }
      if (forearmMesh.current) {
        forearmMesh.current.setMatrixAt(index * 2, rig.elbowLeft.matrixWorld);
        forearmMesh.current.setMatrixAt(index * 2 + 1, rig.elbowRight.matrixWorld);
      }
      if (handMesh.current) {
        handMesh.current.setMatrixAt(index * 2, rig.wristLeft.matrixWorld);
        handMesh.current.setMatrixAt(index * 2 + 1, rig.wristRight.matrixWorld);
      }
      setStatic(cuffMesh.current, index * 2, rig.shoulderLeft, 0, -0.182, 0);
      setStatic(cuffMesh.current, index * 2 + 1, rig.shoulderRight, 0, -0.182, 0);

      const number = numberRefs.current[index];
      if (number) {
        number.visible = true;
        partPosition.set(0, 0.36, -0.152);
        partEuler.set(0, Math.PI, 0);
        partQuaternion.setFromEuler(partEuler);
        partScale.set(1, 1, 1);
        partMatrix.compose(partPosition, partQuaternion, partScale);
        partMatrix.premultiply(rig.upper.matrixWorld);
        number.matrix.copy(partMatrix);
        number.matrixWorldNeedsUpdate = true;
      }
    }

    [
      torsoHomeMesh,
      torsoAwayMesh,
      shortsMesh,
      shortsHemMesh,
      shortLegMesh,
      thighMesh,
      calfMesh,
      sockBandMesh,
      bootMesh,
      sleeveHomeMesh,
      sleeveAwayMesh,
      bicepMesh,
      forearmMesh,
      handMesh,
      cuffMesh,
      neckMesh,
      headMesh,
      hairMesh,
      hairBackMesh,
      earMesh,
      noseMesh,
      eyeMesh,
      browMesh,
      mouthMesh,
      collarMesh
    ].forEach((ref) => {
      if (ref.current) ref.current.instanceMatrix.needsUpdate = true;
    });

    const controlled = players[controlledId];
    if (controlled && ring.current) {
      // No control ring in a replay: nobody is driving anyone.
      ring.current.visible = !sim.replaying;
      ring.current.position.set(controlled.pos.x, 0.045, controlled.pos.z);
      ring.current.scale.setScalar(1 + Math.sin(state.clock.elapsedTime * 4) * 0.08);
    }

    // Ring under the man the change button would hand you next.
    const next = sim.switchHintTarget();
    if (nextRing.current) {
      nextRing.current.visible = next !== null;
      if (next) {
        nextRing.current.position.set(next.pos.x, 0.04, next.pos.z);
        nextRing.current.scale.setScalar(1 + Math.sin(state.clock.elapsedTime * 2.6) * 0.06);
      }
    }
    // Where that ring lands on screen, so the HUD can redraw it above the
    // touch controls when they cover it.
    if (next) {
      hintPoint.set(next.pos.x, 0.1, next.pos.z).project(state.camera);
      switchHintScreen.x = (hintPoint.x * 0.5 + 0.5) * state.size.width;
      switchHintScreen.y = (-hintPoint.y * 0.5 + 0.5) * state.size.height;
      switchHintScreen.visible =
        hintPoint.z < 1 &&
        switchHintScreen.x >= 0 &&
        switchHintScreen.x <= state.size.width &&
        switchHintScreen.y >= 0 &&
        switchHintScreen.y <= state.size.height;
    } else {
      switchHintScreen.visible = false;
    }
  });

  return (
    <group>
      <instancedMesh ref={torsoHomeMesh} args={[geometries.torso, materials.homeKit, homeCount]} frustumCulled={false} />
      <instancedMesh ref={torsoAwayMesh} args={[geometries.torso, materials.awayKit, awayCount]} frustumCulled={false} />
      <instancedMesh ref={keeperTorsoHomeMesh} args={[geometries.torso, materials.homeKeeperKit, homeKeeperCount]} frustumCulled={false} />
      <instancedMesh ref={keeperTorsoAwayMesh} args={[geometries.torso, materials.awayKeeperKit, awayKeeperCount]} frustumCulled={false} />
      <instancedMesh ref={shortsMesh} args={[geometries.shorts, materials.kit, count]} frustumCulled={false} />
      <instancedMesh ref={shortsHemMesh} args={[geometries.shortsHem, materials.kit, count * 2]} frustumCulled={false} />
      <instancedMesh ref={shortLegMesh} args={[geometries.shortLeg, materials.kit, count * 2]} frustumCulled={false} />
      <instancedMesh ref={thighMesh} args={[geometries.thigh, materials.skin, count * 2]} frustumCulled={false} />
      <instancedMesh ref={calfMesh} args={[geometries.calf, materials.kit, count * 2]} frustumCulled={false} />
      <instancedMesh ref={sockBandMesh} args={[geometries.sockBand, materials.kit, count * 2]} frustumCulled={false} />
      <instancedMesh ref={bootMesh} args={[geometries.boot, materials.boot, count * 2]} frustumCulled={false} />
      <instancedMesh ref={sleeveHomeMesh} args={[geometries.sleeve, materials.homeKit, homeCount * 2]} frustumCulled={false} />
      <instancedMesh ref={sleeveAwayMesh} args={[geometries.sleeve, materials.awayKit, awayCount * 2]} frustumCulled={false} />
      <instancedMesh ref={keeperSleeveHomeMesh} args={[geometries.sleeve, materials.homeKeeperKit, homeKeeperCount * 2]} frustumCulled={false} />
      <instancedMesh ref={keeperSleeveAwayMesh} args={[geometries.sleeve, materials.awayKeeperKit, awayKeeperCount * 2]} frustumCulled={false} />
      <instancedMesh ref={bicepMesh} args={[geometries.bicep, materials.skin, count * 2]} frustumCulled={false} />
      <instancedMesh ref={forearmMesh} args={[geometries.forearm, materials.skin, count * 2]} frustumCulled={false} />
      <instancedMesh ref={handMesh} args={[geometries.hand, materials.skin, count * 2]} frustumCulled={false} />
      <instancedMesh ref={cuffMesh} args={[geometries.cuff, materials.kit, count * 2]} frustumCulled={false} />
      <instancedMesh ref={neckMesh} args={[geometries.neck, materials.skin, count]} frustumCulled={false} />
      <instancedMesh ref={headMesh} args={[geometries.head, materials.skin, count]} frustumCulled={false} />
      <instancedMesh ref={hairMesh} args={[geometries.hair, materials.hair, count]} frustumCulled={false} />
      <instancedMesh ref={hairBackMesh} args={[geometries.hairBack, materials.hair, count]} frustumCulled={false} />
      <instancedMesh ref={earMesh} args={[geometries.ear, materials.skin, count * 2]} frustumCulled={false} />
      <instancedMesh ref={noseMesh} args={[geometries.nose, materials.skin, count]} frustumCulled={false} />
      <instancedMesh ref={eyeMesh} args={[geometries.eye, materials.eye, count * 2]} frustumCulled={false} />
      <instancedMesh ref={browMesh} args={[geometries.brow, materials.hair, count * 2]} frustumCulled={false} />
      <instancedMesh ref={mouthMesh} args={[geometries.mouth, materials.mouth, count]} frustumCulled={false} />
      <instancedMesh ref={collarMesh} args={[geometries.collar, materials.kit, count]} frustumCulled={false} />

      {sim.players.map((player, index) => (
        <mesh
          key={player.id}
          ref={(node) => {
            if (node) node.matrixAutoUpdate = false;
            numberRefs.current[index] = node;
          }}
          frustumCulled={false}
        >
          <planeGeometry args={[0.25, 0.32]} />
          <meshBasicMaterial map={numberMaps[index]} transparent toneMapped={false} />
        </mesh>
      ))}

      <mesh ref={ring} rotation-x={-Math.PI / 2}>
        <ringGeometry args={[0.52, 0.7, 40]} />
        <meshBasicMaterial color="#ffd166" transparent opacity={0.9} toneMapped={false} />
      </mesh>

      <mesh ref={nextRing} rotation-x={-Math.PI / 2} visible={false} renderOrder={3}>
        <ringGeometry args={[0.44, 0.58, 32]} />
        <meshBasicMaterial color="#8be9ff" transparent opacity={0.85} toneMapped={false} depthWrite={false} />
      </mesh>
    </group>
  );
}
