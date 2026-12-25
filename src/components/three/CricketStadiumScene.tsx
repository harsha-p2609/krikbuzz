import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { createStadiumTextures } from './textures';
import {
  BowlerRig,
  CYCLE_DURATION,
  FIELD_POSITIONS,
  FielderRig,
  KeeperRig,
  NonStrikerRig,
  StrikerRig,
  UmpireRig,
  type CycleRef,
} from './CricketPlayers';

const STADIUM_RADIUS = 44;
const SPECTATOR_COUNT = 1560;

function StumpsSet({ position }: { position: [number, number, number] }) {
  const offsets = [-0.114, 0, 0.114];
  return (
    <group position={position}>
      {offsets.map((x, idx) => (
        <mesh key={idx} position={[x, 0.36, 0]} castShadow>
          <cylinderGeometry args={[0.019, 0.019, 0.72, 8]} />
          <meshStandardMaterial color="#e0c796" roughness={0.55} />
        </mesh>
      ))}
      {/* Two bails */}
      <mesh position={[-0.057, 0.73, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.011, 0.011, 0.105, 6]} />
        <meshStandardMaterial color="#f5d9a8" roughness={0.5} />
      </mesh>
      <mesh position={[0.057, 0.73, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.011, 0.011, 0.105, 6]} />
        <meshStandardMaterial color="#f5d9a8" roughness={0.5} />
      </mesh>
    </group>
  );
}

function FloodlightTower({ angle }: { angle: number }) {
  const dist = STADIUM_RADIUS + 14;
  const x = Math.cos(angle) * dist;
  const z = Math.sin(angle) * dist;
  const rotY = Math.atan2(-x, -z);

  return (
    <group position={[x, 0, z]} rotation={[0, rotY, 0]}>
      {/* Main steel pylon mast */}
      <mesh position={[0, 17, 0]}>
        <cylinderGeometry args={[0.42, 0.78, 34, 8]} />
        <meshStandardMaterial color="#2a2a2a" metalness={0.7} roughness={0.45} />
      </mesh>
      {/* Crossbar lamp bank */}
      <group position={[0, 33.5, 0.8]} rotation={[0.38, 0, 0]}>
        <mesh>
          <boxGeometry args={[8.5, 3.8, 0.8]} />
          <meshStandardMaterial color="#1f1f1f" metalness={0.65} roughness={0.4} />
        </mesh>
        <mesh position={[0, 0, 0.45]}>
          <planeGeometry args={[7.8, 3.1]} />
          <meshBasicMaterial color="#fff4e0" />
        </mesh>
      </group>
      {/* Subtle volumetric light cone */}
      <mesh position={[0, 18.5, 19.5]} rotation={[1.03, 0, 0]}>
        <coneGeometry args={[17, 46, 20, 1, true]} />
        <meshBasicMaterial
          color="#ffe4bf"
          transparent
          opacity={0.04}
          depthWrite={false}
          side={THREE.DoubleSide}
          blending={THREE.AdditiveBlending}
        />
      </mesh>
    </group>
  );
}

interface SpectatorData {
  x: number;
  y: number;
  z: number;
  rotY: number;
  phase: number;
  scaleY: number;
  excitementWeight: number;
}

function CrowdInstanced({ cycleRef }: { cycleRef: React.RefObject<CycleRef> }) {
  const meshRef = useRef<THREE.InstancedMesh | null>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);

  const spectators = useMemo<SpectatorData[]>(() => {
    const list: SpectatorData[] = [];
    const tiers = [
      { rows: 6, rStart: STADIUM_RADIUS + 2.8, rStep: 1.35, yStart: 1.75, yStep: 0.72 },
      { rows: 6, rStart: STADIUM_RADIUS + 11.4, rStep: 1.35, yStart: 7.9, yStep: 0.82 },
    ];

    let idx = 0;
    for (const tier of tiers) {
      for (let row = 0; row < tier.rows; row += 1) {
        const radius = tier.rStart + row * tier.rStep;
        const y = tier.yStart + row * tier.yStep;
        const countInRow = Math.floor(SPECTATOR_COUNT / 12);
        for (let i = 0; i < countInRow; i += 1) {
          if (idx >= SPECTATOR_COUNT) break;
          const angle = (i / countInRow) * Math.PI * 2 + (row % 2) * 0.03;
          list.push({
            x: Math.cos(angle) * radius,
            y,
            z: Math.sin(angle) * radius,
            rotY: Math.atan2(-Math.cos(angle), -Math.sin(angle)),
            phase: (angle * 3.1 + idx * 0.17) % (Math.PI * 2),
            scaleY: 0.9 + ((idx * 37) % 10) * 0.025,
            excitementWeight: 0.4 + ((idx * 19) % 10) * 0.08,
          });
          idx += 1;
        }
      }
    }
    return list;
  }, []);

  useEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const palette = ['#2f2f2f', '#424242', '#e8e8e2', '#ff7939', '#b84f22', '#262626', '#767676'];
    const color = new THREE.Color();

    spectators.forEach((s, i) => {
      color.set(palette[(i * 7 + Math.floor(s.phase * 3)) % palette.length]);
      mesh.setColorAt(i, color);
      dummy.position.set(s.x, s.y, s.z);
      dummy.rotation.set(0, s.rotY, 0);
      dummy.scale.set(1, s.scaleY, 1);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [spectators, dummy]);

  useFrame(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const t = cycleRef.current.t;
    const cheer =
      t >= 3.35 && t <= 6.2
        ? Math.sin(((t - 3.35) / 2.85) * Math.PI)
        : 0;

    for (let i = 0; i < spectators.length; i += 1) {
      const s = spectators[i];
      const sway = Math.sin(t * 2.1 + s.phase) * 0.04;
      const bounce = cheer > 0 ? Math.abs(Math.sin(t * 8.5 + s.phase)) * 0.32 * cheer * s.excitementWeight : 0;
      dummy.position.set(s.x, s.y + bounce, s.z);
      dummy.rotation.set(0, s.rotY, sway);
      dummy.scale.set(1, s.scaleY + cheer * 0.14 * s.excitementWeight, 1);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, spectators.length]}>
      <capsuleGeometry args={[0.24, 0.56, 4, 6]} />
      <meshStandardMaterial roughness={0.78} metalness={0.05} />
    </instancedMesh>
  );
}

function BallAndEffects({ cycleRef }: { cycleRef: React.RefObject<CycleRef> }) {
  const ballRef = useRef<THREE.Mesh | null>(null);
  const trailRef = useRef<THREE.Mesh | null>(null);
  const puffRef = useRef<THREE.Mesh | null>(null);

  useFrame(() => {
    const t = cycleRef.current.t;
    const ball = ballRef.current;
    const trail = trailRef.current;
    const puff = puffRef.current;
    if (!ball || !trail || !puff) return;

    const releasePos = new THREE.Vector3(0.48, 2.08, -8.3);
    const bouncePos = new THREE.Vector3(0.16, 0.04, 4.3);
    const batPos = new THREE.Vector3(0.08, 0.72, 8.2);
    const boundaryPos = new THREE.Vector3(-39.0, 0.25, -18.5);

    if (t < 2.38) {
      // Ball stays in bowler's right hand during run-up
      ball.position.set(0.48, 1.35, -21 + Math.pow(t / 2.0, 1.8) * 11.4);
      trail.visible = false;
      puff.visible = false;
    } else if (t < 2.8) {
      // Flight from release to good-length bounce
      const p = (t - 2.38) / 0.42;
      ball.position.lerpVectors(releasePos, bouncePos, p);
      ball.position.y += Math.sin(p * Math.PI) * 0.25;
      trail.visible = false;
      puff.visible = false;
    } else if (t < 3.16) {
      // Bounce to bat contact
      const p = (t - 2.8) / 0.36;
      ball.position.lerpVectors(bouncePos, batPos, p);
      ball.position.y += Math.sin(p * Math.PI) * 0.14;
      puff.visible = true;
      puff.position.copy(bouncePos);
      puff.scale.setScalar(0.4 + p * 1.9);
      (puff.material as THREE.MeshBasicMaterial).opacity = (1 - p) * 0.42;
      trail.visible = false;
    } else if (t < 5.3) {
      // Blistering cover drive across turf toward deep extra-cover boundary
      const p = (t - 3.16) / 2.14;
      const eased = 1 - Math.pow(1 - p, 1.75);
      ball.position.lerpVectors(batPos, boundaryPos, eased);
      ball.position.y = Math.max(0.055, 0.72 * Math.pow(1 - eased, 2.2) + Math.abs(Math.sin(eased * Math.PI * 3)) * 0.24 * (1 - eased));
      puff.visible = false;

      // Crisp warm-orange shot tracer line
      const mid = new THREE.Vector3().lerpVectors(batPos, ball.position, 0.5);
      const len = batPos.distanceTo(ball.position);
      trail.visible = len > 0.6;
      trail.position.copy(mid);
      trail.lookAt(ball.position);
      trail.scale.set(1, 1, len);
      (trail.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.65 * (1 - p * 0.65));
    } else {
      ball.position.copy(boundaryPos);
      trail.visible = false;
      puff.visible = false;
    }

    ball.rotation.x += 0.22;
    cycleRef.current.ballPos.copy(ball.position);
  });

  return (
    <group>
      <mesh ref={ballRef} castShadow>
        <sphereGeometry args={[0.068, 12, 12]} />
        <meshStandardMaterial color="#c82828" roughness={0.32} metalness={0.18} />
      </mesh>
      <mesh ref={trailRef} visible={false}>
        <boxGeometry args={[0.075, 0.03, 1]} />
        <meshBasicMaterial color="#ff7939" transparent opacity={0.55} depthWrite={false} />
      </mesh>
      <mesh ref={puffRef} rotation={[-Math.PI / 2, 0, 0]} visible={false}>
        <ringGeometry args={[0.14, 0.34, 18]} />
        <meshBasicMaterial color="#d8c6a3" transparent opacity={0.35} depthWrite={false} />
      </mesh>
    </group>
  );
}

function BroadcastCamera({ cycleRef }: { cycleRef: React.RefObject<CycleRef> }) {
  const { camera } = useThree();
  const targetRef = useRef(new THREE.Vector3(-4.2, 1.5, 4.0));

  useFrame(() => {
    const t = cycleRef.current.t;
    const isDesktop = window.innerWidth >= 1024;
    // Camera looks toward +Z, so screen-right is negative X.
    // Shifting target slightly toward negative X frames the pitch (x=0) cleanly
    // in the left-center while keeping the full stadium visible behind the right panel.
    const xRightBias = isDesktop ? -4.4 : 0;

    let desiredPos: THREE.Vector3;
    let desiredTarget: THREE.Vector3;

    if (t < 2.6) {
      // Bowler run-up and delivery framed cleanly on left-center
      desiredPos = new THREE.Vector3(6.2 + Math.sin(t * 0.4) * 1.1, 7.2, -24.5);
      desiredTarget = new THREE.Vector3(xRightBias, 1.5, 4.2);
    } else if (t < 3.45) {
      // Contact angle framing bowler release -> batsman cover drive
      desiredPos = new THREE.Vector3(9.0, 5.6, -12.0);
      desiredTarget = new THREE.Vector3(xRightBias * 0.85, 1.25, 7.2);
    } else if (t < 5.6) {
      // Wide pan following the ball across extra cover without obscuring the pitch
      const b = cycleRef.current.ballPos;
      desiredPos = new THREE.Vector3(12.8, 10.8, -18.5);
      desiredTarget = new THREE.Vector3(b.x * 0.25 + xRightBias * 0.9, 1.1, b.z * 0.3 + 1.5);
    } else {
      // Smooth wide stadium reset before next delivery
      desiredPos = new THREE.Vector3(10.5, 10.0, -25.0);
      desiredTarget = new THREE.Vector3(xRightBias, 1.6, 2.5);
    }

    camera.position.lerp(desiredPos, 0.045);
    targetRef.current.lerp(desiredTarget, 0.06);
    camera.lookAt(targetRef.current);
  });

  return null;
}

export function CricketStadiumScene({ reducedMotion }: { reducedMotion: boolean }) {
  const cycleRef = useRef<CycleRef>({ t: 1.1, ballPos: new THREE.Vector3(0, 0, 0) });
  const textures = useMemo(() => createStadiumTextures(), []);

  useEffect(() => {
    return () => {
      textures.dispose();
    };
  }, [textures]);

  useFrame((_state, delta) => {
    if (reducedMotion) return;
    const clamped = Math.min(delta, 0.05);
    cycleRef.current.t = (cycleRef.current.t + clamped) % CYCLE_DURATION;
  });

  const towerAngles = [Math.PI * 0.25, Math.PI * 0.75, Math.PI * 1.25, Math.PI * 1.75];

  return (
    <>
      <color attach="background" args={['#0d0e0f']} />
      <fog attach="fog" args={['#111112', 42, 128]} />

      {/* Broadcast night lighting */}
      <hemisphereLight args={['#c8d0dc', '#18241b', 0.48]} />
      <directionalLight
        position={[24, 38, -22]}
        intensity={1.55}
        color="#fff2dc"
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-camera-left={-32}
        shadow-camera-right={32}
        shadow-camera-top={32}
        shadow-camera-bottom={-32}
        shadow-bias={-0.0005}
      />
      <directionalLight position={[-28, 30, 20]} intensity={0.8} color="#ffdfb8" />
      <pointLight position={[0, 14, 0]} intensity={1.1} distance={60} color="#fff5e4" />

      {/* Outfield turf */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[STADIUM_RADIUS + 2, 72]} />
        <meshStandardMaterial map={textures.outfield} roughness={0.92} />
      </mesh>

      {/* 22-yard cricket pitch */}
      <mesh position={[0, 0.015, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[3.4, 22.8]} />
        <meshStandardMaterial map={textures.pitch} roughness={0.9} />
      </mesh>

      {/* Crisp boundary rope */}
      <mesh position={[0, 0.08, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[STADIUM_RADIUS - 0.8, 0.14, 8, 96]} />
        <meshStandardMaterial color="#f5f5f2" roughness={0.6} />
      </mesh>

      {/* Boundary LED perimeter advertising ring */}
      <mesh position={[0, 0.72, 0]}>
        <cylinderGeometry args={[STADIUM_RADIUS + 0.6, STADIUM_RADIUS + 0.6, 1.35, 72, 1, true]} />
        <meshBasicMaterial map={textures.board} side={THREE.BackSide} />
      </mesh>

      {/* Stadium lower & upper concrete seating bowls */}
      <mesh position={[0, 4.6, 0]}>
        <cylinderGeometry args={[STADIUM_RADIUS + 11, STADIUM_RADIUS + 2.2, 6.2, 64, 1, true]} />
        <meshStandardMaterial color="#1d1d1d" roughness={0.9} side={THREE.BackSide} />
      </mesh>
      <mesh position={[0, 10.6, 0]}>
        <cylinderGeometry args={[STADIUM_RADIUS + 19.5, STADIUM_RADIUS + 10.5, 6.6, 64, 1, true]} />
        <meshStandardMaterial color="#171717" roughness={0.92} side={THREE.BackSide} />
      </mesh>

      {/* Warm orange LED ribbon between tiers */}
      <mesh position={[0, 7.6, 0]}>
        <cylinderGeometry args={[STADIUM_RADIUS + 10.9, STADIUM_RADIUS + 10.9, 0.45, 72, 1, true]} />
        <meshBasicMaterial color="#ff7939" side={THREE.BackSide} />
      </mesh>

      {/* Stadium roof canopy ring */}
      <mesh position={[0, 15.6, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[STADIUM_RADIUS + 13.5, 2.2, 8, 72]} />
        <meshStandardMaterial color="#1c1c1c" metalness={0.5} roughness={0.5} />
      </mesh>

      {/* Packed animated spectators (single InstancedMesh draw call) */}
      <CrowdInstanced cycleRef={cycleRef} />

      {/* 4 Stadium Floodlight Towers */}
      {towerAngles.map((angle) => (
        <FloodlightTower key={angle} angle={angle} />
      ))}

      {/* Stumps & bails at both creases */}
      <StumpsSet position={[0, 0, 10.06]} />
      <StumpsSet position={[0, 0, -10.06]} />

      {/* Animated Players */}
      <StrikerRig cycleRef={cycleRef} />
      <BowlerRig cycleRef={cycleRef} />
      <NonStrikerRig cycleRef={cycleRef} />
      <KeeperRig cycleRef={cycleRef} />
      <UmpireRig />
      {FIELD_POSITIONS.map((cfg, idx) => (
        <FielderRig key={cfg.id} config={cfg} phaseOffset={idx * 0.9} cycleRef={cycleRef} />
      ))}

      {/* Live travelling cricket ball + tracer + pitch bounce dust */}
      <BallAndEffects cycleRef={cycleRef} />

      {/* Dynamic broadcast camera */}
      <BroadcastCamera cycleRef={cycleRef} />
    </>
  );
}
