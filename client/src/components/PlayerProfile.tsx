import { motion } from 'framer-motion';
import type { Player } from '../types';

interface StatProps {
  label: string;
  value: string | number;
  accent: string;
  highlight?: boolean;
}

function Stat({ label, value, accent, highlight }: StatProps) {
  if (highlight) {
    return (
      <motion.div
        whileHover={{ y: -3 }}
        className="glass-strong hud-corners neon-edge relative overflow-hidden rounded-[--radius-card] p-6 sm:col-span-2 sm:row-span-2"
      >
        <div
          className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full blur-3xl"
          style={{ background: `radial-gradient(circle, ${accent}33, transparent 70%)` }}
        />
        <div className="relative flex h-full flex-col justify-between">
          <div className="text-xs font-semibold uppercase tracking-[0.2em] text-muted">{label}</div>
          <div
            className="mt-4 font-mono text-6xl font-black leading-none tabular-nums text-glow sm:text-7xl"
            style={{ color: accent }}
          >
            {value}
          </div>
        </div>
      </motion.div>
    );
  }

  return (
    <motion.div whileHover={{ y: -3 }} className="glass relative overflow-hidden rounded-[--radius-card] p-5">
      <div className="text-xs font-semibold uppercase tracking-[0.2em] text-muted">{label}</div>
      <div className="mt-2 font-mono text-4xl font-black tabular-nums" style={{ color: accent }}>
        {value}
      </div>
    </motion.div>
  );
}

interface PlayerProfileProps {
  player: Player | null;
  address: string | null;
  loading: boolean;
  onConnect: () => void;
  connecting: boolean;
}

export function PlayerProfile({ player, address, loading, onConnect, connecting }: PlayerProfileProps) {
  // No wallet, no identity: show a connect prompt in place of the stat grid.
  if (!address) {
    return (
      <div className="glass hud-corners relative flex min-h-[16rem] flex-col rounded-[--radius-card] p-6 md:p-8">
        <h2 className="text-sm font-semibold uppercase tracking-[0.2em] text-muted">Player Profile</h2>
        <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
          <p className="max-w-[24ch] text-sm text-muted">
            Connect a Stellar wallet to bank scores, earn rewards, and own items.
          </p>
          <button
            onClick={onConnect}
            disabled={connecting}
            className="rounded-xl bg-brand px-5 py-2.5 text-sm font-bold text-white shadow-[0_10px_30px_-8px_var(--glow-brand-cast)] transition-transform hover:-translate-y-0.5 disabled:opacity-60"
          >
            {connecting ? 'Connecting…' : 'Connect Wallet'}
          </button>
        </div>
      </div>
    );
  }

  const short = `${address.slice(0, 6)}…${address.slice(-4)}`;
  return (
    <div className="glass hud-corners relative rounded-[--radius-card] p-6 md:p-8">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold uppercase tracking-[0.2em] text-muted">Player Profile</h2>
        <span className="chip font-mono text-muted" title={address}>
          <span className="h-1.5 w-1.5 rounded-full bg-lime" />
          {short}
        </span>
      </div>

      <div className="mt-6 grid grid-cols-2 gap-4">
        <Stat label="High Score" value={loading ? '—' : (player?.score ?? 0).toLocaleString()} accent="#dfe3e6" highlight />
        <Stat label="Wave Rewards" value={loading ? '—' : (player?.rewards ?? 0).toLocaleString()} accent="#6fd98a" />
        <Stat label="Items Owned" value={loading ? '—' : player?.inventory.length ?? 0} accent="#9aa3ab" />
      </div>

      <div className="mt-6">
        <div className="mb-3 text-xs font-semibold uppercase tracking-[0.2em] text-muted">Inventory</div>
        {player && player.inventory.length > 0 ? (
          <div className="flex flex-wrap gap-2">
            {player.inventory.map((item, i) => (
              <span
                key={`${item}-${i}`}
                className="rounded-lg border border-brand/30 bg-brand/10 px-3 py-1.5 text-sm capitalize text-text transition-colors hover:border-brand/60 hover:bg-brand/20"
              >
                {item}
              </span>
            ))}
          </div>
        ) : (
          <p className="text-sm text-muted">No items yet — climb higher and visit the shop.</p>
        )}
      </div>
    </div>
  );
}
