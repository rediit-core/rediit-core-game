import { lazy, Suspense, useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { ErrorBoundary } from './ErrorBoundary';
import { isWebGLAvailable } from '../lib/webgl';

// WebGL hero showpiece: lazy so three.js is a separate chunk, and mounted only
// after first paint (and only on large screens with motion allowed) so the
// headline LCP stays fast and the WebGL cost never hits small/reduced-motion clients.
const HeroScene3D = lazy(() => import('./HeroScene3D'));

const fade = {
  hidden: { opacity: 0, y: 24 },
  show: (i: number) => ({
    opacity: 1,
    y: 0,
    transition: { delay: i * 0.08, duration: 0.7, ease: [0.16, 1, 0.3, 1] as const },
  }),
};

export function Hero({ onPlay }: { onPlay: () => void }) {
  const [show3d, setShow3d] = useState(false);

  useEffect(() => {
    const largeScreen = window.matchMedia('(min-width: 1024px)').matches;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!largeScreen || reducedMotion || !isWebGLAvailable()) return;
    const id = window.setTimeout(() => setShow3d(true), 250); // let the headline paint first
    return () => window.clearTimeout(id);
  }, []);

  return (
    <section className="relative mx-auto max-w-6xl px-6 pt-12 pb-6 md:pt-20">
      {show3d && (
        <div className="pointer-events-none absolute inset-y-0 right-[-3%] z-0 hidden w-[46%] lg:block">
          {/* Soft sky-haze backdrop so the dark orb (near-black, ~1.03:1 on the
              void base) reads with contrast, matching how it sits on SKY_HAZE
              in the 3D scene. Sized/positioned to fade out well before the
              left edge so it never washes under the headline text. */}
          <div
            aria-hidden="true"
            className="absolute inset-0 blur-3xl"
            style={{
              background:
                'radial-gradient(circle closest-side at 65% 46%, rgba(127,159,190,0.55) 0%, transparent 65%)',
            }}
          />
          {/* Purely decorative: if the chunk or the WebGL context fails, render
              nothing rather than letting the throw unmount the whole page. */}
          <ErrorBoundary fallback={() => null}>
            <Suspense fallback={null}>
              <HeroScene3D />
            </Suspense>
          </ErrorBoundary>
        </div>
      )}

      <div className="relative z-10">
      <motion.div custom={0} variants={fade} initial="hidden" animate="show">
        <span className="chip text-cyan">
          <span className="h-1.5 w-1.5 rounded-full bg-cyan shadow-[0_0_10px_var(--color-cyan)]" />
          <span className="uppercase tracking-[0.18em]">Wave 1 live</span>
          <span className="text-muted">· Fix, Merge &amp; Earn</span>
        </span>
      </motion.div>

      <motion.h1
        custom={1}
        variants={fade}
        initial="hidden"
        animate="show"
        className="mt-7 max-w-4xl text-6xl font-black leading-[0.9] tracking-[-0.03em] md:text-8xl lg:text-[8.5rem]"
      >
        Bounce your way
        <br />
        <span className="text-gradient text-glow">on-chain.</span>
      </motion.h1>

      <motion.p
        custom={2}
        variants={fade}
        initial="hidden"
        animate="show"
        className="mt-7 max-w-xl text-lg leading-relaxed text-muted"
      >
        A skill-based 2D climber wired to a Rust game server and Soroban smart contracts. Climb higher,
        bank your high score, and earn Stellar Wave rewards.
      </motion.p>

      <motion.div
        custom={3}
        variants={fade}
        initial="hidden"
        animate="show"
        className="mt-9 flex flex-wrap items-center gap-4"
      >
        <button
          type="button"
          onClick={onPlay}
          className="group relative overflow-hidden rounded-2xl bg-brand px-8 py-4 text-lg font-bold text-white shadow-[0_0_0_1px_var(--glow-brand-ring),0_18px_50px_-10px_var(--glow-brand-cast)] outline-none transition-transform duration-300 hover:-translate-y-0.5 focus-visible:ring-2 focus-visible:ring-cyan focus-visible:ring-offset-2 focus-visible:ring-offset-void"
        >
          <span className="relative z-10">▶ Play Bounce</span>
          <span className="pointer-events-none absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/30 to-transparent transition-transform duration-700 group-hover:translate-x-full" />
        </button>
        <a
          href="#dashboard"
          className="rounded-2xl border border-hairline-strong px-8 py-4 font-semibold text-text outline-none backdrop-blur transition-colors hover:border-cyan/50 hover:bg-white/5 focus-visible:ring-2 focus-visible:ring-cyan focus-visible:ring-offset-2 focus-visible:ring-offset-void"
        >
          View profile
        </a>
      </motion.div>
      </div>
    </section>
  );
}
