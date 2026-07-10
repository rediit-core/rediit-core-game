import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { api, ApiError } from './lib/api';
import { useWallet } from './hooks/useWallet';
import type { GameItem, Player } from './types';
import { Background } from './components/Background';
import { Header } from './components/Header';
import { Hero } from './components/Hero';
import { BounceGame } from './components/BounceGame';
import { ErrorBoundary, isChunkLoadError, isWebGLError } from './components/ErrorBoundary';
import { isWebGLAvailable } from './lib/webgl';
import { PlayerProfile } from './components/PlayerProfile';
import { WaveSection } from './components/WaveSection';
import { Shop } from './components/Shop';
import { ToastStack, type ToastMessage } from './components/Toast';
import { TiltCard } from './components/TiltCard';

// The 3D renderer pulls in three.js; lazy-load it so the WebGL bundle only
// downloads when the player switches to 3D. Both renderers share the same
// start() handle + onGameOver contract.
const BounceGame3D = lazy(() =>
  import('./components/BounceGame3D').then((m) => ({ default: m.BounceGame3D })),
);
type GameHandle = { start: () => void };
type GameMode = '2d' | '3d';

export default function App() {
  const [player, setPlayer] = useState<Player | null>(null);
  const [items, setItems] = useState<GameItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [online, setOnline] = useState(false);
  const [version, setVersion] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [buyingId, setBuyingId] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const gameRef = useRef<GameHandle>(null);
  const [mode, setMode] = useState<GameMode>('2d');
  // Probed once per page load; three.js throws during render if WebGL is absent,
  // so the 3D renderer must never be offered when it cannot run.
  const webglOk = isWebGLAvailable();

  const wallet = useWallet();
  const address = wallet.address;
  const connected = wallet.status === 'connected' && address !== null;

  const toast = useCallback((text: string, tone: ToastMessage['tone'] = 'info') => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, text, tone }]);
    setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 3200);
  }, []);

  // Items are public; the player record only exists once a wallet is connected.
  const refresh = useCallback(async () => {
    try {
      const its = await api.getItems();
      setItems(its);
      setPlayer(address ? await api.getPlayer(address) : null);
      setOnline(true);
    } catch {
      setOnline(false);
    } finally {
      setLoading(false);
    }
  }, [address]);

  useEffect(() => {
    api
      .health()
      .then((h) => {
        setOnline(true);
        setVersion(h.version);
      })
      .catch(() => setOnline(false));
    refresh();
  }, [refresh]);

  const handleGameOver = useCallback(
    async (score: number) => {
      // Scores are only banked for a connected wallet; the server has no
      // anonymous identity to attribute them to anymore.
      if (!connected) {
        toast(`Nice run · ${score.toLocaleString()}. Connect a wallet to bank it.`, 'info');
        return;
      }
      try {
        const updated = await api.submitScore(score);
        const isBest = updated.score === score && score > 0;
        setPlayer(updated);
        setOnline(true);
        toast(isBest ? `New high score: ${score.toLocaleString()}! 🏆` : `Run banked · ${score.toLocaleString()}`, isBest ? 'success' : 'info');
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) {
          toast('Session expired — reconnect your wallet', 'error');
        } else {
          setOnline(false);
          toast('Score not saved — server offline', 'error');
        }
      }
    },
    [connected, toast],
  );

  const play = () => {
    document.getElementById('game')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    gameRef.current?.start();
  };

  const handleQuest = async () => {
    if (!connected) {
      toast('Connect a wallet to earn rewards', 'info');
      return;
    }
    setBusy(true);
    try {
      await api.completeQuest();
      await refresh();
      toast('Daily quest complete · +20 rewards', 'success');
    } catch (e) {
      toast(e instanceof ApiError ? e.message : 'Quest failed — server offline', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleSync = async () => {
    setBusy(true);
    await refresh();
    setBusy(false);
    toast('Synced with game server', 'info');
  };

  const handleBuy = async (id: string) => {
    if (!connected) {
      toast('Connect a wallet to make purchases', 'info');
      return;
    }
    setBuyingId(id);
    try {
      const { player: updated } = await api.buyItem(id);
      setPlayer(updated);
      toast('Item added to inventory', 'success');
    } catch (e) {
      if (e instanceof ApiError && e.status === 402) {
        toast('Not enough rewards — complete quests to earn more', 'error');
      } else if (e instanceof ApiError && e.status === 401) {
        toast('Session expired — reconnect your wallet', 'error');
      } else {
        toast('Purchase failed — server offline', 'error');
      }
    } finally {
      setBuyingId(null);
    }
  };

  return (
    <div className="relative min-h-screen">
      <Background />
      <Header online={online} version={version} wallet={wallet} />
      <Hero onPlay={play} />

      <main id="dashboard" className="mx-auto max-w-6xl px-6 pb-24">
        {/* Bento HUD: game cabinet is the hero panel, profile docked beside it */}
        <div id="game" className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,420px)_1fr] lg:items-start">
          <div className="glass-strong neon-edge hud-corners relative overflow-hidden rounded-3xl p-6">
            <div className="mb-5 flex items-center justify-between gap-3">
              <div className="flex items-baseline gap-3">
                <h2 className="text-2xl font-black tracking-tight">Bounce</h2>
                <span className="hidden text-[0.65rem] font-semibold uppercase tracking-[0.2em] text-muted sm:inline">
                  Arcade cabinet
                </span>
              </div>
              {/* 2D / 3D renderer toggle */}
              <div
                role="tablist"
                aria-label="Renderer"
                className="flex rounded-full border border-hairline bg-surface p-0.5 text-[0.7rem] font-bold uppercase tracking-wide backdrop-blur"
              >
                {(['2d', '3d'] as const).map((m) => {
                  const unavailable = m === '3d' && !webglOk;
                  return (
                    <button
                      key={m}
                      role="tab"
                      aria-selected={mode === m}
                      disabled={unavailable}
                      title={unavailable ? 'WebGL is unavailable in this browser' : undefined}
                      onClick={() => setMode(m)}
                      className={`rounded-full px-3 py-1 transition-colors ${
                        mode === m
                          ? 'bg-brand text-white shadow-[0_4px_16px_-4px_var(--glow-brand-cast)]'
                          : 'text-muted hover:text-text'
                      } ${unavailable ? 'cursor-not-allowed opacity-40 hover:text-muted' : ''}`}
                    >
                      {m}
                    </button>
                  );
                })}
              </div>
            </div>
            {mode === '2d' ? (
              <BounceGame ref={gameRef} onGameOver={handleGameOver} />
            ) : (
              <ErrorBoundary
                fallback={(error, retry) => (
                  <div className="mx-auto flex aspect-[2/3] w-full max-w-[400px] flex-col items-center justify-center gap-4 rounded-2xl border border-hairline px-6 text-center">
                    <p className="text-sm font-semibold text-danger">
                      {isWebGLError(error) ? 'Your browser can’t run 3D.' : 'The 3D renderer failed to load.'}
                    </p>
                    <p className="text-xs text-muted">
                      {isWebGLError(error)
                        ? 'WebGL is unavailable — usually because hardware acceleration is turned off. The 2D game plays identically.'
                        : isChunkLoadError(error)
                          ? 'This tab is holding a stale build. Reload to fetch the current one.'
                          : error.message}
                    </p>
                    {/* Retrying a missing WebGL context just throws again; the only
                        action that helps is switching renderer. */}
                    {isWebGLError(error) ? (
                      <button
                        onClick={() => setMode('2d')}
                        className="rounded-xl bg-brand px-5 py-2.5 text-sm font-bold text-white"
                      >
                        Play in 2D
                      </button>
                    ) : isChunkLoadError(error) ? (
                      <button
                        onClick={() => window.location.reload()}
                        className="rounded-xl bg-brand px-5 py-2.5 text-sm font-bold text-white"
                      >
                        Reload
                      </button>
                    ) : (
                      <button
                        onClick={retry}
                        className="rounded-xl bg-brand px-5 py-2.5 text-sm font-bold text-white"
                      >
                        Try again
                      </button>
                    )}
                    {!isWebGLError(error) && (
                      <button onClick={() => setMode('2d')} className="text-xs text-muted underline">
                        Play in 2D instead
                      </button>
                    )}
                  </div>
                )}
              >
                <Suspense
                  fallback={
                    <div className="mx-auto flex aspect-[2/3] w-full max-w-[400px] items-center justify-center rounded-2xl border border-hairline text-sm text-muted">
                      <span className="animate-pulse">Loading 3D engine…</span>
                    </div>
                  }
                >
                  <BounceGame3D ref={gameRef} onGameOver={handleGameOver} />
                </Suspense>
              </ErrorBoundary>
            )}
          </div>

          <TiltCard className="lg:h-full">
            <PlayerProfile
              player={player}
              address={address}
              loading={loading}
              onConnect={wallet.connect}
              connecting={wallet.status === 'connecting'}
            />
          </TiltCard>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-5">
          <TiltCard max={4}>
            <WaveSection onQuest={handleQuest} onSync={handleSync} busy={busy} />
          </TiltCard>
          <TiltCard max={4}>
            <Shop
              items={items}
              onBuy={handleBuy}
              busyId={buyingId}
              connected={connected}
              rewards={player?.rewards ?? 0}
              onConnect={wallet.connect}
            />
          </TiltCard>
        </div>

        {!online && (
          <div className="mt-8 flex justify-center">
            <p className="glass flex flex-wrap items-center justify-center gap-x-1.5 gap-y-1 rounded-2xl border border-danger/40 px-5 py-3 text-center text-sm text-muted">
              <span className="font-semibold text-danger">Game server offline</span> — start it with{' '}
              <code className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-text">cargo run -p server</code>.
              The game is still fully playable; scores just won't be saved.
            </p>
          </div>
        )}
      </main>

      <footer className="border-t border-hairline py-8 text-center text-xs text-muted">
        Built with 🦀 Rust + ⚛️ React for the Stellar ecosystem · rediit core game
      </footer>

      <ToastStack toasts={toasts} />
    </div>
  );
}
