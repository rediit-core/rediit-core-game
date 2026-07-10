const GOALS = [
  { title: 'Optimization', desc: 'Reduce WASM footprint', points: '+250' },
  { title: 'Security', desc: 'Reentrancy guards', points: '+500' },
  { title: 'Art', desc: 'Add 2D sprites', points: '+150' },
];

interface WaveSectionProps {
  onQuest: () => void;
  onSync: () => void;
  busy: boolean;
}

export function WaveSection({ onQuest, onSync, busy }: WaveSectionProps) {
  return (
    <div className="glass-strong hud-corners neon-edge relative overflow-hidden rounded-[--radius-card] p-6 md:p-8">
      <div
        className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full blur-3xl"
        style={{ background: 'radial-gradient(circle, rgba(108,143,179,0.22), transparent 70%)' }}
      />
      <div className="relative flex items-center justify-between">
        <h2 className="text-sm font-semibold uppercase tracking-[0.2em] text-muted">🌊 Stellar Wave</h2>
        <span className="rounded-md bg-gold px-2.5 py-1 font-mono text-[0.65rem] font-black uppercase tracking-[0.1em] text-black shadow-[0_0_20px_-4px_rgba(154,163,171,0.5)]">
          Wave 1
        </span>
      </div>
      <p className="relative mt-3 text-sm text-muted">
        Contribute to the rediit core engine to earn Soroban rewards.
      </p>

      <div className="relative mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
        {GOALS.map((g, i) => (
          <div
            key={g.title}
            className="glass group relative overflow-hidden rounded-2xl p-4 transition-colors hover:border-hairline-strong"
          >
            <div className="flex items-center gap-2">
              <span className="font-mono text-[0.65rem] font-bold tabular-nums text-muted">
                {String(i + 1).padStart(2, '0')}
              </span>
              <div className="text-sm font-semibold text-text">{g.title}</div>
            </div>
            <div className="mt-1 text-xs text-muted">{g.desc}</div>
            <div className="mt-3 font-mono text-sm font-black tabular-nums text-lime">{g.points} pts</div>
          </div>
        ))}
      </div>

      <div className="relative mt-6 flex flex-wrap gap-3">
        <button
          onClick={onQuest}
          disabled={busy}
          className="rounded-xl bg-brand px-5 py-3 text-sm font-bold text-white shadow-[0_10px_30px_-8px_var(--glow-brand-cast)] outline-none transition-transform hover:-translate-y-0.5 focus-visible:ring-2 focus-visible:ring-brand-soft focus-visible:ring-offset-2 focus-visible:ring-offset-void disabled:opacity-50 disabled:hover:translate-y-0"
        >
          Complete Daily Quest · +20 XP
        </button>
        <button
          onClick={onSync}
          disabled={busy}
          className="rounded-xl border border-hairline bg-surface px-5 py-3 text-sm font-semibold text-text backdrop-blur outline-none transition-colors hover:border-cyan/40 hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-cyan/60 focus-visible:ring-offset-2 focus-visible:ring-offset-void disabled:opacity-50"
        >
          Sync with Ledger
        </button>
      </div>
    </div>
  );
}
