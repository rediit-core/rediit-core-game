import type { WalletState } from '../hooks/useWallet';

const FREIGHTER_INSTALL_URL = 'https://www.freighter.app/';

function shorten(address: string): string {
  return `${address.slice(0, 4)}…${address.slice(-4)}`;
}

/**
 * The single source of the connect UI. Renders each wallet status distinctly,
 * and turns a `not-installed` error into an install link rather than a dead
 * button — the one failure a retry can never fix.
 */
export function ConnectWallet({ wallet }: { wallet: WalletState }) {
  const { status, address, error } = wallet;

  if (status === 'connected' && address) {
    return (
      <div className="flex items-center gap-2">
        <span
          className="chip font-mono tabular-nums"
          title={address}
          style={{ color: 'var(--color-brand-soft)' }}
        >
          <span className="h-1.5 w-1.5 rounded-full" style={{ background: 'var(--color-brand-soft)' }} />
          {shorten(address)}
        </span>
        <button
          onClick={wallet.disconnect}
          className="chip text-muted transition-colors hover:text-text"
          title="Disconnect wallet"
        >
          Disconnect
        </button>
      </div>
    );
  }

  if (error?.kind === 'not-installed') {
    return (
      <a
        href={FREIGHTER_INSTALL_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="rounded-full bg-brand px-4 py-1.5 text-[0.72rem] font-bold uppercase tracking-wide text-white transition-transform hover:-translate-y-0.5"
      >
        Install Freighter
      </a>
    );
  }

  const connecting = status === 'connecting';
  return (
    <div className="flex flex-col items-end gap-1">
      <button
        onClick={wallet.connect}
        disabled={connecting}
        className="rounded-full bg-brand px-4 py-1.5 text-[0.72rem] font-bold uppercase tracking-wide text-white shadow-[0_4px_16px_-4px_var(--glow-brand-cast)] outline-none transition-transform hover:-translate-y-0.5 focus-visible:ring-2 focus-visible:ring-brand-soft focus-visible:ring-offset-2 focus-visible:ring-offset-void disabled:opacity-60"
      >
        {connecting ? 'Connecting…' : 'Connect Wallet'}
      </button>
      {error && (
        <span className="max-w-[220px] text-right text-[0.65rem] leading-tight text-danger">
          {error.message}
        </span>
      )}
    </div>
  );
}
