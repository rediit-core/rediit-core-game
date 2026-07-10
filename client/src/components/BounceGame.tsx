import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { BounceGame as Engine, type GameState } from '../game/bounce';

export interface BounceGameHandle {
  start: () => void;
}

interface BounceGameProps {
  onGameOver: (score: number) => void;
}

export const BounceGame = forwardRef<BounceGameHandle, BounceGameProps>(function BounceGame(
  { onGameOver },
  ref,
) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<Engine | null>(null);
  const [score, setScore] = useState(0);
  const [state, setState] = useState<GameState>('idle');

  useEffect(() => {
    if (!canvasRef.current) return;
    const engine = new Engine(canvasRef.current, {
      onScore: setScore,
      onStateChange: setState,
      onGameOver,
    });
    engineRef.current = engine;
    return () => engine.destroy();
    // onGameOver is stable (defined once in App); intentionally mount-only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useImperativeHandle(ref, () => ({
    start: () => engineRef.current?.start(),
  }));

  return (
    <div className="flex flex-col items-center">
      <div className="hud-corners relative w-full max-w-[400px] rounded-2xl">
        {/* live score HUD */}
        <div className="pointer-events-none absolute left-4 top-4 z-10 flex flex-col items-start">
          <span className="text-[0.6rem] font-semibold uppercase tracking-[0.2em] text-muted">Score</span>
          <span className="font-mono text-xl font-bold tabular-nums text-cyan text-glow">
            {score.toLocaleString()}
          </span>
        </div>
        <canvas
          ref={canvasRef}
          className="aspect-[2/3] w-full cursor-pointer touch-none rounded-2xl border border-cyan/30 shadow-[0_0_0_1px_rgba(223,227,230,0.15),0_30px_80px_-20px_var(--glow-brand-cast)]"
        />
      </div>
      <button
        type="button"
        onClick={() => engineRef.current?.start()}
        className="mt-6 rounded-xl bg-brand px-7 py-3 font-bold text-white shadow-[0_0_0_1px_var(--glow-brand-ring),0_12px_34px_-8px_var(--glow-brand-cast)] outline-none transition-transform hover:-translate-y-0.5 focus-visible:ring-2 focus-visible:ring-cyan focus-visible:ring-offset-2 focus-visible:ring-offset-void"
      >
        {state === 'idle' ? '▶ Play' : state === 'over' ? '↻ Play again' : '↻ Restart'}
      </button>
    </div>
  );
});
