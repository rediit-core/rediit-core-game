import { motion } from 'framer-motion';
import type { GameItem } from '../types';

const ICONS: Record<string, string> = {
  sword: '⚔️',
  shield: '🛡️',
  potion: '🧪',
};

interface ShopProps {
  items: GameItem[];
  onBuy: (id: string) => void;
  busyId: string | null;
  connected: boolean;
  rewards: number;
  onConnect: () => void;
}

export function Shop({ items, onBuy, busyId, connected, rewards, onConnect }: ShopProps) {
  return (
    <div className="glass hud-corners relative rounded-[--radius-card] p-6 md:p-8">
      <div className="mb-6 flex items-center justify-between">
        <h2 className="text-sm font-semibold uppercase tracking-[0.2em] text-muted">Item Shop</h2>
        {connected ? (
          <span className="chip text-cyan" title="Your reward balance">
            <span className="h-1.5 w-1.5 rounded-full bg-cyan" />
            {rewards.toLocaleString()} rewards
          </span>
        ) : (
          <span className="chip text-muted">{items.length} in stock</span>
        )}
      </div>

      {!connected && items.length > 0 && (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-hairline bg-surface px-4 py-3">
          <p className="text-sm text-muted">Connect a wallet to spend rewards on items.</p>
          <button
            onClick={onConnect}
            className="rounded-xl bg-brand px-4 py-1.5 text-xs font-bold uppercase tracking-wide text-white transition-transform hover:-translate-y-0.5"
          >
            Connect Wallet
          </button>
        </div>
      )}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {items.map((item) => (
          <motion.div
            key={item.id}
            whileHover={{ y: -4 }}
            className="glass group relative flex flex-col items-center gap-3 overflow-hidden rounded-2xl p-6 text-center transition-colors hover:border-brand/50"
          >
            <div className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-brand/10 to-transparent opacity-0 transition-opacity group-hover:opacity-100" />
            <div className="relative grid h-16 w-16 place-items-center rounded-2xl bg-brand/10 text-3xl shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] transition-transform group-hover:scale-110">
              {ICONS[item.id] ?? '🎁'}
            </div>
            <div className="relative font-semibold text-text">{item.name}</div>
            <div className="relative font-mono text-sm font-bold tabular-nums text-cyan text-glow">{item.price} rewards</div>
            {(() => {
              const tooPoor = connected && rewards < item.price;
              const label = busyId === item.id ? 'Buying…' : tooPoor ? 'Not enough' : 'Buy';
              return (
                <button
                  onClick={() => onBuy(item.id)}
                  disabled={busyId === item.id || tooPoor}
                  title={tooPoor ? `Costs ${item.price}, you have ${rewards}` : undefined}
                  className="relative mt-1 w-full rounded-xl border border-hairline bg-surface py-2 text-sm font-semibold text-text backdrop-blur outline-none transition-colors hover:border-brand hover:bg-brand hover:text-white focus-visible:ring-2 focus-visible:ring-brand-soft focus-visible:ring-offset-2 focus-visible:ring-offset-void disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:border-hairline disabled:hover:bg-surface disabled:hover:text-text"
                >
                  {label}
                </button>
              );
            })()}
          </motion.div>
        ))}
        {items.length === 0 && (
          <div className="sm:col-span-3">
            <p className="flex items-center gap-2 text-sm text-danger">
              <span className="h-2 w-2 animate-pulse rounded-full bg-danger" />
              Shop unavailable — server offline.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
