import { useEffect, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { GhostMesh } from './BounceGame3D';
import { BALL, BALL_ROUGHNESS, GHOST_STONE } from '../styles/palette';

// Decorative WebGL showpiece for the hero: the player orb surrounded by the
// four stone ghosts, floating + bobbing with a gentle pointer parallax.
// Purely cosmetic — pointer-events are disabled so it never blocks the UI.

type Vec3 = [number, number, number];

interface GhostSpec {
  color: string;
  pos: Vec3;
  speed: number;
  phase: number;
}

const GHOSTS: GhostSpec[] = [
  { color: GHOST_STONE[0], pos: [-1.7, 1.15, 0], speed: 0.7, phase: 0 },
  { color: GHOST_STONE[1], pos: [1.6, 0.5, -1], speed: 0.95, phase: 1.6 },
  { color: GHOST_STONE[2], pos: [-0.9, -1.35, 0.4], speed: 0.6, phase: 3.1 },
  { color: GHOST_STONE[3], pos: [1.2, -0.7, 0.9], speed: 0.85, phase: 4.6 },
];

// shared, module-level pointer (normalized -1..1); a single window listener
// keeps parallax working even though the canvas itself ignores pointer events.
const pointer = { x: 0, y: 0 };

function FloatingGhost({ color, pos, speed, phase }: GhostSpec) {
  const ref = useRef<THREE.Group>(null);
  useFrame((state) => {
    const g = ref.current;
    if (!g) return;
    const t = state.clock.elapsedTime;
    g.position.y = pos[1] + Math.sin(t * speed + phase) * 0.28;
    g.rotation.y = Math.sin(t * 0.5 + phase) * 0.45;
  });
  return (
    <group ref={ref} position={pos} scale={2.5}>
      <GhostMesh color={color} />
    </group>
  );
}

function PlayerOrb() {
  const ref = useRef<THREE.Mesh>(null);
  useFrame((state) => {
    if (ref.current) ref.current.position.y = Math.sin(state.clock.elapsedTime * 1.2) * 0.22;
  });
  return (
    <mesh ref={ref}>
      <sphereGeometry args={[0.52, 32, 32]} />
      <meshStandardMaterial color={BALL} roughness={BALL_ROUGHNESS} />
    </mesh>
  );
}

function Rig({ children }: { children: React.ReactNode }) {
  const ref = useRef<THREE.Group>(null);
  useFrame(() => {
    const g = ref.current;
    if (!g) return;
    g.rotation.y += (pointer.x * 0.3 - g.rotation.y) * 0.05;
    g.rotation.x += (-pointer.y * 0.2 - g.rotation.x) * 0.05;
  });
  return <group ref={ref}>{children}</group>;
}

export default function HeroScene3D() {
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
      pointer.y = (e.clientY / window.innerHeight) * 2 - 1;
    };
    window.addEventListener('pointermove', onMove);
    return () => window.removeEventListener('pointermove', onMove);
  }, []);

  return (
    <Canvas
      dpr={[1, 2]}
      camera={{ position: [0, 0, 7], fov: 45 }}
      gl={{ alpha: true, antialias: true }}
      style={{ pointerEvents: 'none' }}
    >
      <ambientLight intensity={0.55} />
      <directionalLight position={[5, 8, 5]} intensity={1.2} color="#ffffff" />
      <Rig>
        <PlayerOrb />
        {GHOSTS.map((g) => (
          <FloatingGhost key={g.color} {...g} />
        ))}
      </Rig>
    </Canvas>
  );
}
