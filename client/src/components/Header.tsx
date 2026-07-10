import { ConnectWallet } from './ConnectWallet';
import type { WalletState } from '../hooks/useWallet';

interface HeaderProps {
  online: boolean;
  version?: string;
  wallet: WalletState;
}

export function Header({ online, version, wallet }: HeaderProps) {
  return (
    <header className="sticky top-0 z-20 mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
      <div className="flex items-center gap-3">
        <div className="neon-edge grid h-9 w-9 place-items-center rounded-xl bg-brand text-lg">
          ✦
        </div>
        <div className="text-lg font-extrabold tracking-tight">
          rediit <span className="text-brand-soft">core</span>
        </div>
      </div>

      <div className="flex items-center gap-2.5">
        <span className="chip hidden text-muted sm:inline-flex">Stellar · Soroban</span>
        <span
          className="chip"
          title={online ? 'Game server reachable' : 'Game server offline'}
        >
          <span
            className="h-2 w-2 rounded-full"
            style={
              online
                ? { backgroundColor: 'var(--color-lime)', animation: 'pulse-ring 2s infinite' }
                : { backgroundColor: 'var(--color-danger)' }
            }
          />
          {online ? (
            <>
              <span className="uppercase tracking-[0.14em]" style={{ color: 'var(--color-lime)' }}>
                Live
              </span>
              {version ? (
                <span className="font-mono tabular-nums text-muted">· {version}</span>
              ) : null}
            </>
          ) : (
            <span className="uppercase tracking-[0.14em]" style={{ color: 'var(--color-danger)' }}>
              Offline
            </span>
          )}
        </span>
        <ConnectWallet wallet={wallet} />
      </div>
    </header>
  );
}
