import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import {
  BounceSim,
  W,
  H,
  PLAYER_RADIUS,
  PLATFORM_HEIGHT,
  type GameState,
} from '../game/simulation';
import {
  VOID_BLUE,
  FOG,
  FOG_NEAR,
  FOG_FAR,
  CONCRETE,
  CONCRETE_LIGHT,
  CONCRETE_DARK,
  BALL,
  GHOST_STONE,
  SURFACE_ROUGHNESS,
  BALL_ROUGHNESS,
} from '../styles/palette';

export interface BounceGame3DHandle {
  start: () => void;
}

interface BounceGame3DProps {
  onGameOver: (score: number) => void;
}

// world → 3D mapping (sim space is 400×600, y-down)
const SCALE = 55;
const toX = (x: number) => (x - W / 2) / SCALE;
const toY = (y: number) => (H / 2 - y) / SCALE;
const R = PLAYER_RADIUS / SCALE;
const PLAT_H = PLATFORM_HEIGHT / SCALE;
const GHOST_POOL = 8;
const FIXED_DT = 1 / 60;

const PLATFORM_COLOR = CONCRETE;
const PLATFORM_MOVING_COLOR = CONCRETE_LIGHT;

type Refs = {
  sim: React.MutableRefObject<BounceSim>;
  keys: React.MutableRefObject<{ left: boolean; right: boolean }>;
  running: React.MutableRefObject<boolean>;
};

// 3D ghost sprite: matte capsule body + two eyes. The pool updates the body
// color imperatively each frame (via userData.body), so `color` is just a seed.
export function GhostMesh({ color = GHOST_STONE[0] }: { color?: string }) {
  return (
    <>
      {/* taller capsule body reads as a ghost, not a blob */}
      <mesh userData={{ body: true }}>
        <capsuleGeometry args={[R * 0.66, R * 0.95, 8, 16]} />
        <meshStandardMaterial color={color} roughness={0.35} />
      </mesh>
      {/* eyes — small, high, close together, sitting on the front face */}
      <mesh position={[-R * 0.3, R * 0.42, R * 0.55]}>
        <sphereGeometry args={[R * 0.22, 16, 16]} />
        <meshStandardMaterial color={CONCRETE_LIGHT} roughness={0.2} />
      </mesh>
      <mesh position={[R * 0.3, R * 0.42, R * 0.55]}>
        <sphereGeometry args={[R * 0.22, 16, 16]} />
        <meshStandardMaterial color={CONCRETE_LIGHT} roughness={0.2} />
      </mesh>
      <mesh position={[-R * 0.3, R * 0.42, R * 0.72]}>
        <sphereGeometry args={[R * 0.1, 12, 12]} />
        <meshStandardMaterial color={CONCRETE_DARK} />
      </mesh>
      <mesh position={[R * 0.3, R * 0.42, R * 0.72]}>
        <sphereGeometry args={[R * 0.1, 12, 12]} />
        <meshStandardMaterial color={CONCRETE_DARK} />
      </mesh>
    </>
  );
}

function Scene({
  refs,
  onScore,
  onEnd,
}: {
  refs: Refs;
  onScore: (s: number) => void;
  onEnd: (s: number) => void;
}) {
  const sim = refs.sim.current;
  const platCount = sim.platforms.length;

  const playerRef = useRef<THREE.Mesh>(null);
  const platRefs = useRef<THREE.Mesh[]>([]);
  const ghostRefs = useRef<THREE.Group[]>([]);
  const acc = useRef(0);
  const lastScore = useRef(0);

  useFrame((_, delta) => {
    const sim = refs.sim.current;

    if (refs.running.current) {
      acc.current += Math.min(delta, 0.05);
      while (acc.current >= FIXED_DT) {
        const ev = sim.step(refs.keys.current);
        acc.current -= FIXED_DT;
        if (ev.ended) {
          refs.running.current = false;
          onEnd(sim.score);
          break;
        }
      }
      if (sim.score !== lastScore.current) {
        lastScore.current = sim.score;
        onScore(sim.score);
      }
    }

    // --- sync meshes from sim state ---
    const p = playerRef.current;
    if (p) {
      p.position.set(toX(sim.player.x), toY(sim.player.y), 0);
      // subtle squash when moving upward fast (bounce feedback)
      const squash = 1 + Math.max(0, -sim.player.vy) * 0.012;
      p.scale.set(1 / squash, squash, 1 / squash);
    }

    for (let i = 0; i < platCount; i++) {
      const mesh = platRefs.current[i];
      const plat = sim.platforms[i];
      if (!mesh || !plat) continue;
      mesh.position.set(toX(plat.x + plat.w / 2), toY(plat.y + PLATFORM_HEIGHT / 2), 0);
      mesh.scale.x = plat.w / SCALE / 1.0;
      const mat = mesh.material as THREE.MeshStandardMaterial;
      const c = plat.moving ? PLATFORM_MOVING_COLOR : PLATFORM_COLOR;
      mat.color.set(c);
    }

    for (let i = 0; i < GHOST_POOL; i++) {
      const grp = ghostRefs.current[i];
      if (!grp) continue;
      const g = sim.ghosts[i];
      if (!g) {
        grp.visible = false;
        continue;
      }
      grp.visible = true;
      grp.position.set(toX(g.x + g.w / 2), toY(g.y + g.h / 2), 0);
      grp.rotation.y = g.eye * 0.35; // glance toward travel
      const bob = Math.sin(g.anim) * 0.04;
      grp.position.y += bob;
      grp.children.forEach((child) => {
        const mesh = child as THREE.Mesh;
        if (mesh.userData.body && mesh.material) {
          const mat = mesh.material as THREE.MeshStandardMaterial;
          mat.color.set(g.color);
        }
      });
    }
  });

  return (
    <>
      <color attach="background" args={[VOID_BLUE]} />
      <fog attach="fog" args={[FOG, FOG_NEAR, FOG_FAR]} />
      <ambientLight intensity={0.7} />
      {/* Key light sits on the camera's side. Every platform is a box whose +Z
          face is all the camera ever sees; a purely overhead light leaves those
          faces on ambient alone and they sink into the background. */}
      <directionalLight position={[2, 6, 10]} intensity={1.5} color="#ffffff" />
      {/* Overhead fill for the top edges. */}
      <directionalLight position={[5, 10, 5]} intensity={0.5} color="#ffffff" />

      {/* player */}
      <mesh ref={playerRef}>
        <sphereGeometry args={[R, 24, 24]} />
        <meshStandardMaterial color={BALL} roughness={BALL_ROUGHNESS} metalness={0} />
      </mesh>

      {/* platforms */}
      {Array.from({ length: platCount }).map((_, i) => (
        <mesh
          key={i}
          ref={(m) => {
            if (m) platRefs.current[i] = m;
          }}
        >
          <boxGeometry args={[SCALE / SCALE, PLAT_H, 0.5]} />
          <meshStandardMaterial color={PLATFORM_COLOR} roughness={SURFACE_ROUGHNESS} metalness={0} />
        </mesh>
      ))}

      {/* ghost pool */}
      {Array.from({ length: GHOST_POOL }).map((_, i) => (
        <group
          key={i}
          visible={false}
          ref={(g) => {
            if (g) ghostRefs.current[i] = g;
          }}
        >
          <GhostMesh />
        </group>
      ))}
    </>
  );
}

export const BounceGame3D = forwardRef<BounceGame3DHandle, BounceGame3DProps>(function BounceGame3D(
  { onGameOver },
  ref,
) {
  const simRef = useRef(new BounceSim());
  const keysRef = useRef({ left: false, right: false });
  const runningRef = useRef(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  const [score, setScore] = useState(0);
  const [state, setState] = useState<GameState>('idle');

  const begin = () => {
    simRef.current.start();
    keysRef.current = { left: false, right: false };
    runningRef.current = true;
    setScore(0);
    setState('running');
  };

  useImperativeHandle(ref, () => ({ start: begin }));

  const handleEnd = (finalScore: number) => {
    setState('over');
    onGameOver(finalScore);
  };

  // keyboard
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
        keysRef.current.left = true;
        e.preventDefault();
      }
      if (e.code === 'ArrowRight' || e.code === 'KeyD') {
        keysRef.current.right = true;
        e.preventDefault();
      }
      if ((e.code === 'Space' || e.code === 'Enter') && !runningRef.current) begin();
    };
    const up = (e: KeyboardEvent) => {
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') keysRef.current.left = false;
      if (e.code === 'ArrowRight' || e.code === 'KeyD') keysRef.current.right = false;
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
    // begin is stable enough for this mount-only listener setup
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const steer = (clientX: number) => {
    const el = wrapRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const relX = (clientX - rect.left) / rect.width;
    keysRef.current.left = relX < 0.5;
    keysRef.current.right = relX >= 0.5;
  };

  return (
    <div className="flex flex-col items-center">
      <div
        ref={wrapRef}
        className="relative w-full max-w-[400px] overflow-hidden rounded-2xl border border-hairline shadow-[0_30px_80px_-20px_var(--glow-brand-cast)]"
        style={{ aspectRatio: '2 / 3', touchAction: 'none' }}
        onPointerDown={(e) => {
          if (!runningRef.current) begin();
          else steer(e.clientX);
        }}
        onPointerMove={(e) => {
          if (e.buttons && runningRef.current) steer(e.clientX);
        }}
        onPointerUp={() => {
          keysRef.current.left = keysRef.current.right = false;
        }}
      >
        {/* live score HUD */}
        <div className="pointer-events-none absolute left-4 top-4 z-10 rounded-lg border border-hairline bg-black/40 px-3 py-1 font-mono text-sm font-bold text-cyan text-glow backdrop-blur">
          <span className="mr-1 text-[0.6rem] uppercase tracking-widest text-muted">score</span>
          {score.toLocaleString()}
        </div>

        <Canvas dpr={[1, 2]} camera={{ position: [0, 0.4, 12], fov: 50 }}>
          <Scene refs={{ sim: simRef, keys: keysRef, running: runningRef }} onScore={setScore} onEnd={handleEnd} />
        </Canvas>

        {/* idle / over overlay */}
        {state !== 'running' && (
          <div className="pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-center bg-[var(--scrim)] text-center">
            <div className="text-5xl font-black text-text">{state === 'over' ? 'GAME OVER' : 'BOUNCE 3D'}</div>
            <div className="mt-2 font-semibold text-cyan">
              {state === 'over' ? `Score ${score.toLocaleString()}` : '← → steer · dodge the ghosts'}
            </div>
            <div className="mt-1 text-sm text-muted">
              {state === 'over' ? 'Tap or press Space to play again' : 'Tap or press Space to start'}
            </div>
          </div>
        )}
      </div>

      <button
        onClick={begin}
        className="mt-5 rounded-xl bg-brand px-6 py-3 font-bold text-white shadow-[0_10px_30px_-8px_var(--glow-brand-cast)] transition-transform hover:-translate-y-0.5"
      >
        {state === 'idle' ? '▶ Play' : state === 'over' ? '↻ Play again' : '↻ Restart'}
      </button>
    </div>
  );
});
