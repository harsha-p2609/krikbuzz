import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

/**
 * Shared gameplay cycle clock (seconds).
 * 0.00 - 2.00 : Bowler runs up toward the bowling crease
 * 2.00 - 2.55 : Gather, jump, windmill bowling arm release
 * 2.55 - 3.35 : Ball pitches on good length, batsman strides & executes cover drive
 * 3.35 - 5.15 : Ball races toward deep extra-cover boundary, fielders sprint/react
 * 5.15 - 6.35 : Follow-through & crowd wave celebration
 * 6.35 - 7.60 : Smooth return to starting marks for seamless loop
 */
export const CYCLE_DURATION = 7.6;

export interface CycleRef {
  t: number;
  ballPos: THREE.Vector3;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

interface JointHandles {
  root: React.RefObject<THREE.Group | null>;
  hips: React.RefObject<THREE.Group | null>;
  torso: React.RefObject<THREE.Group | null>;
  leftArm: React.RefObject<THREE.Group | null>;
  leftForearm: React.RefObject<THREE.Group | null>;
  rightArm: React.RefObject<THREE.Group | null>;
  rightForearm: React.RefObject<THREE.Group | null>;
  leftLeg: React.RefObject<THREE.Group | null>;
  leftShin: React.RefObject<THREE.Group | null>;
  rightLeg: React.RefObject<THREE.Group | null>;
  rightShin: React.RefObject<THREE.Group | null>;
}

function useJointHandles(): JointHandles {
  return {
    root: useRef<THREE.Group | null>(null),
    hips: useRef<THREE.Group | null>(null),
    torso: useRef<THREE.Group | null>(null),
    leftArm: useRef<THREE.Group | null>(null),
    leftForearm: useRef<THREE.Group | null>(null),
    rightArm: useRef<THREE.Group | null>(null),
    rightForearm: useRef<THREE.Group | null>(null),
    leftLeg: useRef<THREE.Group | null>(null),
    leftShin: useRef<THREE.Group | null>(null),
    rightLeg: useRef<THREE.Group | null>(null),
    rightShin: useRef<THREE.Group | null>(null),
  };
}

interface CharacterMeshProps {
  handles: JointHandles;
  jerseyColor: string;
  trouserColor: string;
  skinColor?: string;
  helmetColor?: string;
  hasPads?: boolean;
  hasHelmet?: boolean;
  hasBat?: boolean;
  hasKeeperGloves?: boolean;
  position?: [number, number, number];
  rotationY?: number;
}

function ArticulatedCricketer({
  handles,
  jerseyColor,
  trouserColor,
  skinColor = '#8c5d3f',
  helmetColor = '#1c1c1c',
  hasPads = false,
  hasHelmet = false,
  hasBat = false,
  hasKeeperGloves = false,
  position = [0, 0, 0],
  rotationY = 0,
}: CharacterMeshProps) {
  const gloveColor = hasKeeperGloves ? '#ff7939' : hasBat ? '#f5f5f2' : skinColor;

  return (
    <group ref={handles.root} position={position} rotation={[0, rotationY, 0]}>
      {/* Hips / Pelvis */}
      <group ref={handles.hips} position={[0, 0.94, 0]}>
        <mesh castShadow>
          <boxGeometry args={[0.34, 0.16, 0.2]} />
          <meshStandardMaterial color={trouserColor} roughness={0.72} />
        </mesh>

        {/* Torso */}
        <group ref={handles.torso} position={[0, 0.08, 0]}>
          <mesh position={[0, 0.27, 0]} castShadow>
            <boxGeometry args={[0.42, 0.5, 0.24]} />
            <meshStandardMaterial color={jerseyColor} roughness={0.62} />
          </mesh>
          {/* Subtle shoulder accent stripe */}
          <mesh position={[0, 0.45, 0.005]}>
            <boxGeometry args={[0.44, 0.07, 0.25]} />
            <meshStandardMaterial color="#ff7939" roughness={0.45} />
          </mesh>

          {/* Neck & Head */}
          <mesh position={[0, 0.57, 0]} castShadow>
            <cylinderGeometry args={[0.065, 0.075, 0.1, 10]} />
            <meshStandardMaterial color={skinColor} roughness={0.65} />
          </mesh>
          <group position={[0, 0.69, 0]}>
            <mesh castShadow>
              <sphereGeometry args={[0.125, 14, 14]} />
              <meshStandardMaterial color={skinColor} roughness={0.6} />
            </mesh>
            {hasHelmet ? (
              <group>
                <mesh position={[0, 0.03, -0.01]} castShadow>
                  <sphereGeometry args={[0.142, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.62]} />
                  <meshStandardMaterial color={helmetColor} roughness={0.35} metalness={0.25} />
                </mesh>
                {/* Helmet peak & face grille */}
                <mesh position={[0, 0.02, 0.145]} rotation={[0.15, 0, 0]}>
                  <boxGeometry args={[0.19, 0.025, 0.1]} />
                  <meshStandardMaterial color={helmetColor} roughness={0.35} metalness={0.2} />
                </mesh>
                <mesh position={[0, -0.045, 0.138]} rotation={[-0.1, 0, 0]}>
                  <boxGeometry args={[0.15, 0.06, 0.015]} />
                  <meshStandardMaterial color="#b0b0b0" metalness={0.75} roughness={0.25} wireframe />
                </mesh>
              </group>
            ) : (
              /* Cap */
              <group>
                <mesh position={[0, 0.06, 0]} castShadow>
                  <sphereGeometry args={[0.13, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.5]} />
                  <meshStandardMaterial color={helmetColor} roughness={0.65} />
                </mesh>
                <mesh position={[0, 0.045, 0.13]}>
                  <boxGeometry args={[0.16, 0.02, 0.1]} />
                  <meshStandardMaterial color={helmetColor} roughness={0.65} />
                </mesh>
              </group>
            )}
          </group>

          {/* Left Arm */}
          <group ref={handles.leftArm} position={[0.27, 0.44, 0]}>
            <mesh position={[0, -0.14, 0]} castShadow>
              <capsuleGeometry args={[0.058, 0.2, 6, 10]} />
              <meshStandardMaterial color={jerseyColor} roughness={0.62} />
            </mesh>
            <group ref={handles.leftForearm} position={[0, -0.29, 0]}>
              <mesh position={[0, -0.13, 0]} castShadow>
                <capsuleGeometry args={[0.048, 0.18, 6, 10]} />
                <meshStandardMaterial color={skinColor} roughness={0.62} />
              </mesh>
              <mesh position={[0, -0.26, 0]}>
                <sphereGeometry args={[hasKeeperGloves ? 0.072 : 0.052, 8, 8]} />
                <meshStandardMaterial color={gloveColor} roughness={0.5} />
              </mesh>
            </group>
          </group>

          {/* Right Arm (+ optional bat attached to striker right hand) */}
          <group ref={handles.rightArm} position={[-0.27, 0.44, 0]}>
            <mesh position={[0, -0.14, 0]} castShadow>
              <capsuleGeometry args={[0.058, 0.2, 6, 10]} />
              <meshStandardMaterial color={jerseyColor} roughness={0.62} />
            </mesh>
            <group ref={handles.rightForearm} position={[0, -0.29, 0]}>
              <mesh position={[0, -0.13, 0]} castShadow>
                <capsuleGeometry args={[0.048, 0.18, 6, 10]} />
                <meshStandardMaterial color={skinColor} roughness={0.62} />
              </mesh>
              <mesh position={[0, -0.26, 0]}>
                <sphereGeometry args={[hasKeeperGloves ? 0.072 : 0.052, 8, 8]} />
                <meshStandardMaterial color={gloveColor} roughness={0.5} />
              </mesh>

              {hasBat && (
                <group position={[0.06, -0.29, 0.05]} rotation={[0.95, 0, -0.2]}>
                  {/* Grip handle */}
                  <mesh position={[0, 0.18, 0]} castShadow>
                    <cylinderGeometry args={[0.022, 0.024, 0.34, 8]} />
                    <meshStandardMaterial color="#1a1a1a" roughness={0.85} />
                  </mesh>
                  {/* English willow blade */}
                  <mesh position={[0, -0.24, 0]} castShadow>
                    <boxGeometry args={[0.11, 0.56, 0.045]} />
                    <meshStandardMaterial color="#d9b984" roughness={0.55} />
                  </mesh>
                  {/* Subtle orange bat sticker */}
                  <mesh position={[0, -0.18, -0.024]}>
                    <boxGeometry args={[0.075, 0.19, 0.006]} />
                    <meshStandardMaterial color="#ff7939" roughness={0.4} />
                  </mesh>
                </group>
              )}
            </group>
          </group>
        </group>

        {/* Left Leg */}
        <group ref={handles.leftLeg} position={[0.11, -0.08, 0]}>
          <mesh position={[0, -0.21, 0]} castShadow>
            <capsuleGeometry args={[0.072, 0.28, 6, 10]} />
            <meshStandardMaterial color={trouserColor} roughness={0.72} />
          </mesh>
          <group ref={handles.leftShin} position={[0, -0.43, 0]}>
            <mesh position={[0, -0.2, 0]} castShadow>
              <capsuleGeometry args={[0.058, 0.28, 6, 10]} />
              <meshStandardMaterial color={trouserColor} roughness={0.72} />
            </mesh>
            {hasPads && (
              <mesh position={[0, -0.14, 0.055]} castShadow>
                <boxGeometry args={[0.145, 0.5, 0.065]} />
                <meshStandardMaterial color="#f5f5f2" roughness={0.45} />
              </mesh>
            )}
            <mesh position={[0, -0.4, 0.05]} castShadow>
              <boxGeometry args={[0.11, 0.09, 0.23]} />
              <meshStandardMaterial color="#f5f5f2" roughness={0.5} />
            </mesh>
          </group>
        </group>

        {/* Right Leg */}
        <group ref={handles.rightLeg} position={[-0.11, -0.08, 0]}>
          <mesh position={[0, -0.21, 0]} castShadow>
            <capsuleGeometry args={[0.072, 0.28, 6, 10]} />
            <meshStandardMaterial color={trouserColor} roughness={0.72} />
          </mesh>
          <group ref={handles.rightShin} position={[0, -0.43, 0]}>
            <mesh position={[0, -0.2, 0]} castShadow>
              <capsuleGeometry args={[0.058, 0.28, 6, 10]} />
              <meshStandardMaterial color={trouserColor} roughness={0.72} />
            </mesh>
            {hasPads && (
              <mesh position={[0, -0.14, 0.055]} castShadow>
                <boxGeometry args={[0.145, 0.5, 0.065]} />
                <meshStandardMaterial color="#f5f5f2" roughness={0.45} />
              </mesh>
            )}
            <mesh position={[0, -0.4, 0.05]} castShadow>
              <boxGeometry args={[0.11, 0.09, 0.23]} />
              <meshStandardMaterial color="#f5f5f2" roughness={0.5} />
            </mesh>
          </group>
        </group>
      </group>
    </group>
  );
}

/**
 * Striker standing at the batting crease (+Z end = 9.0), facing -Z toward bowler.
 * Executes authentic cover-drive trigger, stride, bat swing, and follow-through.
 */
export function StrikerRig({ cycleRef }: { cycleRef: React.RefObject<CycleRef> }) {
  const handles = useJointHandles();

  useFrame(() => {
    const t = cycleRef.current.t;
    const root = handles.root.current;
    const hips = handles.hips.current;
    const torso = handles.torso.current;
    const lArm = handles.leftArm.current;
    const lFore = handles.leftForearm.current;
    const rArm = handles.rightArm.current;
    const rFore = handles.rightForearm.current;
    const lLeg = handles.leftLeg.current;
    const lShin = handles.leftShin.current;
    const rLeg = handles.rightLeg.current;
    const rShin = handles.rightShin.current;
    if (!root || !hips || !torso || !lArm || !lFore || !rArm || !rFore || !lLeg || !lShin || !rLeg || !rShin) return;

    // Ready stance tap -> backlift -> stride + cover drive -> follow-through -> reset
    const backlift = smoothstep(2.05, 2.75, t) * (1 - smoothstep(2.85, 3.05, t));
    const drive = smoothstep(2.85, 3.3, t) * (1 - smoothstep(5.45, 6.75, t));
    const followHold = smoothstep(3.25, 3.65, t) * (1 - smoothstep(5.1, 6.65, t));
    const idleTap = Math.sin(t * 7.5) * 0.05 * (1 - smoothstep(1.9, 2.3, t));

    root.position.set(0.18 - drive * 0.14, 0, 8.75 - drive * 0.72);
    root.rotation.y = Math.PI + 1.05 - drive * 0.65;

    hips.position.y = 0.9 - drive * 0.09;
    torso.rotation.x = 0.24 + drive * 0.28;
    torso.rotation.y = -0.18 - backlift * 0.28 + drive * 0.75;

    // Front foot stride (left leg forward on drive)
    lLeg.rotation.x = -0.18 - drive * 0.55;
    lShin.rotation.x = 0.22 + drive * 0.48;
    rLeg.rotation.x = 0.14 + drive * 0.4;
    rShin.rotation.x = 0.12 + drive * 0.18;

    // Arms & bat swing
    rArm.rotation.x = -0.45 - backlift * 1.15 - drive * 1.05 + idleTap;
    rArm.rotation.z = -0.18 - followHold * 0.25;
    rFore.rotation.x = -0.55 - backlift * 0.45 - followHold * 0.35;

    lArm.rotation.x = -0.5 - backlift * 0.9 - drive * 1.15 + idleTap;
    lArm.rotation.z = 0.22 + followHold * 0.18;
    lFore.rotation.x = -0.48 - followHold * 0.32;
  });

  return (
    <ArticulatedCricketer
      handles={handles}
      jerseyColor="#f5f5f2"
      trouserColor="#e6e6e0"
      helmetColor="#181818"
      hasPads
      hasHelmet
      hasBat
      position={[0.18, 0, 8.75]}
      rotationY={Math.PI + 1.05}
    />
  );
}

/**
 * Bowler performing complete run-up, gather jump, windmill bowling release, and reset.
 */
export function BowlerRig({ cycleRef }: { cycleRef: React.RefObject<CycleRef> }) {
  const handles = useJointHandles();

  useFrame(() => {
    const t = cycleRef.current.t;
    const root = handles.root.current;
    const hips = handles.hips.current;
    const torso = handles.torso.current;
    const lArm = handles.leftArm.current;
    const lFore = handles.leftForearm.current;
    const rArm = handles.rightArm.current;
    const rFore = handles.rightForearm.current;
    const lLeg = handles.leftLeg.current;
    const lShin = handles.leftShin.current;
    const rLeg = handles.rightLeg.current;
    const rShin = handles.rightShin.current;
    if (!root || !hips || !torso || !lArm || !lFore || !rArm || !rFore || !lLeg || !lShin || !rLeg || !rShin) return;

    const runStartZ = -21.0;
    const creaseZ = -9.6;
    const followZ = -5.8;

    let z = runStartZ;
    let x = 0.72;
    let runBlend = 0;

    if (t < 2.0) {
      const p = t / 2.0;
      z = THREE.MathUtils.lerp(runStartZ, creaseZ, p * p * (0.3 + 0.7 * p));
      runBlend = smoothstep(0, 0.25, t);
    } else if (t < 2.65) {
      const p = (t - 2.0) / 0.65;
      z = THREE.MathUtils.lerp(creaseZ, creaseZ + 1.4, p);
      runBlend = 1;
    } else if (t < 4.5) {
      const p = smoothstep(2.65, 4.3, t);
      z = THREE.MathUtils.lerp(creaseZ + 1.4, followZ, p);
      runBlend = 1 - p * 0.85;
    } else {
      const p = smoothstep(5.4, 7.55, t);
      z = THREE.MathUtils.lerp(followZ, runStartZ, p);
      x = 0.72 + Math.sin(p * Math.PI) * 0.6;
      runBlend = Math.sin(p * Math.PI) * 0.5;
    }

    const stride = Math.sin(t * 14) * runBlend;
    const jumpArc = t >= 1.85 && t <= 2.45 ? Math.sin(((t - 1.85) / 0.6) * Math.PI) * 0.38 : 0;

    root.position.set(x, 0, z);
    root.rotation.y = t >= 5.3 && t < 7.45 ? Math.PI : 0;
    hips.position.y = 0.94 + Math.abs(stride) * 0.05 + jumpArc;

    // Legs stride cycle
    lLeg.rotation.x = stride * 0.72;
    lShin.rotation.x = Math.max(0, -stride * 0.68);
    rLeg.rotation.x = -stride * 0.72;
    rShin.rotation.x = Math.max(0, stride * 0.68);

    // Bowling action windmill arm release (2.0s - 2.65s)
    if (t >= 1.95 && t <= 2.8) {
      const actionP = (t - 1.95) / 0.85;
      torso.rotation.x = 0.14 + smoothstep(0.45, 0.95, actionP) * 0.38;
      torso.rotation.y = Math.sin(actionP * Math.PI) * -0.55;
      // Full overhead windmill rotation on bowling (right) arm
      rArm.rotation.x = -actionP * Math.PI * 2.15 - 0.3;
      rFore.rotation.x = -0.08;
      // Front arm pulls down cleanly for leverage
      lArm.rotation.x = -1.65 + actionP * 2.1;
      lFore.rotation.x = -0.35;
    } else {
      torso.rotation.x = 0.18 * runBlend;
      torso.rotation.y = 0;
      lArm.rotation.x = -stride * 0.75;
      lFore.rotation.x = -0.75 * runBlend;
      rArm.rotation.x = stride * 0.75;
      rFore.rotation.x = -0.75 * runBlend;
    }
  });

  return (
    <ArticulatedCricketer
      handles={handles}
      jerseyColor="#1d1d1d"
      trouserColor="#161616"
      helmetColor="#ff7939"
      position={[0.72, 0, -21]}
      rotationY={0}
    />
  );
}

export function NonStrikerRig({ cycleRef }: { cycleRef: React.RefObject<CycleRef> }) {
  const handles = useJointHandles();

  useFrame(() => {
    const t = cycleRef.current.t;
    const root = handles.root.current;
    const torso = handles.torso.current;
    const rArm = handles.rightArm.current;
    const lLeg = handles.leftLeg.current;
    const rLeg = handles.rightLeg.current;
    if (!root || !torso || !rArm || !lLeg || !rLeg) return;

    const backUp = smoothstep(2.0, 3.2, t) * (1 - smoothstep(5.5, 7.1, t));
    root.position.set(-1.15, 0, -8.5 + backUp * 1.45);
    torso.rotation.x = 0.12;
    rArm.rotation.x = -0.35;
    lLeg.rotation.x = Math.sin(t * 9) * backUp * 0.18;
    rLeg.rotation.x = -Math.sin(t * 9) * backUp * 0.18;
  });

  return (
    <ArticulatedCricketer
      handles={handles}
      jerseyColor="#f5f5f2"
      trouserColor="#e6e6e0"
      helmetColor="#181818"
      hasPads
      hasHelmet
      hasBat
      position={[-1.15, 0, -8.5]}
      rotationY={0}
    />
  );
}

export function KeeperRig({ cycleRef }: { cycleRef: React.RefObject<CycleRef> }) {
  const handles = useJointHandles();

  useFrame(() => {
    const t = cycleRef.current.t;
    const hips = handles.hips.current;
    const torso = handles.torso.current;
    const lArm = handles.leftArm.current;
    const rArm = handles.rightArm.current;
    const lLeg = handles.leftLeg.current;
    const lShin = handles.leftShin.current;
    const rLeg = handles.rightLeg.current;
    const rShin = handles.rightShin.current;
    if (!hips || !torso || !lArm || !rArm || !lLeg || !lShin || !rLeg || !rShin) return;

    const rise = smoothstep(2.45, 3.2, t) * (1 - smoothstep(5.3, 6.7, t));
    hips.position.y = 0.68 + rise * 0.2 + Math.sin(t * 2.5) * 0.015;
    torso.rotation.x = 0.62 - rise * 0.34;
    lLeg.rotation.x = -0.95 + rise * 0.6;
    lShin.rotation.x = 1.05 - rise * 0.6;
    rLeg.rotation.x = -0.95 + rise * 0.6;
    rShin.rotation.x = 1.05 - rise * 0.6;
    lArm.rotation.x = -0.95;
    rArm.rotation.x = -0.95;
  });

  return (
    <ArticulatedCricketer
      handles={handles}
      jerseyColor="#1d1d1d"
      trouserColor="#161616"
      helmetColor="#161616"
      hasPads
      hasKeeperGloves
      position={[0, 0, 12.6]}
      rotationY={Math.PI}
    />
  );
}

export interface FielderConfig {
  id: string;
  position: [number, number, number];
  chaser?: boolean;
}

export const FIELD_POSITIONS: FielderConfig[] = [
  { id: 'slip', position: [-3.4, 0, 11.4] },
  { id: 'point', position: [-14.5, 0, 7.6] },
  { id: 'cover', position: [-16.8, 0, -2.5], chaser: true },
  { id: 'extra-cover', position: [-12.5, 0, -10.8], chaser: true },
  { id: 'mid-off', position: [-6.5, 0, -18.5] },
  { id: 'mid-on', position: [8.5, 0, -17.5] },
  { id: 'mid-wicket', position: [16.0, 0, -3.5] },
  { id: 'deep-cover', position: [-29.0, 0, -13.5], chaser: true },
];

export function FielderRig({
  config,
  phaseOffset,
  cycleRef,
}: {
  config: FielderConfig;
  phaseOffset: number;
  cycleRef: React.RefObject<CycleRef>;
}) {
  const handles = useJointHandles();

  useFrame(() => {
    const t = cycleRef.current.t;
    const root = handles.root.current;
    const hips = handles.hips.current;
    const torso = handles.torso.current;
    const lArm = handles.leftArm.current;
    const rArm = handles.rightArm.current;
    const lLeg = handles.leftLeg.current;
    const lShin = handles.leftShin.current;
    const rLeg = handles.rightLeg.current;
    const rShin = handles.rightShin.current;
    if (!root || !hips || !torso || !lArm || !rArm || !lLeg || !lShin || !rLeg || !rShin) return;

    const [bx, , bz] = config.position;
    let x = bx;
    let z = bz;
    let sprint = 0;

    if (config.chaser && t >= 3.25 && t <= 6.8) {
      const chase = smoothstep(3.25, 4.9, t) * (1 - smoothstep(5.55, 6.8, t));
      const ball = cycleRef.current.ballPos;
      const dx = ball.x - bx;
      const dz = ball.z - bz;
      const dist = Math.hypot(dx, dz) || 1;
      const maxMove = config.id === 'deep-cover' ? 5.2 : 6.0;
      x = bx + (dx / dist) * chase * maxMove;
      z = bz + (dz / dist) * chase * maxMove;
      root.rotation.y = Math.atan2(dx, dz);
      sprint = chase;
    } else {
      root.rotation.y = Math.atan2(-bx, 8.75 - bz);
    }

    root.position.set(x, 0, z);
    const breath = Math.sin(t * 2.2 + phaseOffset) * 0.015;
    hips.position.y = 0.88 + breath;
    torso.rotation.x = 0.16 + sprint * 0.25;

    const stride = Math.sin(t * 13 + phaseOffset) * sprint;
    lLeg.rotation.x = stride * 0.65;
    lShin.rotation.x = Math.max(0, -stride * 0.6);
    rLeg.rotation.x = -stride * 0.65;
    rShin.rotation.x = Math.max(0, stride * 0.6);
    lArm.rotation.x = -stride * 0.6 - 0.15;
    rArm.rotation.x = stride * 0.6 - 0.15;
  });

  return (
    <ArticulatedCricketer
      handles={handles}
      jerseyColor="#1d1d1d"
      trouserColor="#161616"
      helmetColor="#2b2b2b"
      position={config.position}
    />
  );
}

export function UmpireRig() {
  const handles = useJointHandles();
  return (
    <ArticulatedCricketer
      handles={handles}
      jerseyColor="#262626"
      trouserColor="#141414"
      helmetColor="#f5f5f2"
      position={[0, 0, -13.2]}
      rotationY={0}
    />
  );
}
