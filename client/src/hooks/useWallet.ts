import { useCallback, useEffect, useRef, useState } from 'react';
import { api, setSessionToken } from '../lib/api';
import {
  connect as walletConnect,
  currentAddress,
  signChallenge,
  watchWallet,
  WalletError,
  type WalletErrorKind,
} from '../lib/wallet';

export type WalletStatus = 'disconnected' | 'connecting' | 'connected';

export interface WalletState {
  status: WalletStatus;
  address: string | null;
  error: { kind: WalletErrorKind; message: string } | null;
  connect: () => Promise<void>;
  disconnect: () => Promise<void>;
}

/**
 * Owns the full connect handshake: wallet access -> server challenge -> wallet
 * signature -> server session token. Exposes a single address that is null
 * until a signature has actually proven ownership — a connected-but-unverified
 * wallet is treated as disconnected, because the token is what authorises writes.
 */
export function useWallet(): WalletState {
  const [status, setStatus] = useState<WalletStatus>('disconnected');
  const [address, setAddress] = useState<string | null>(null);
  const [error, setError] = useState<WalletState['error']>(null);

  // Guards against a resolved handshake writing state after the user switched
  // accounts or disconnected mid-flight.
  const activeAddress = useRef<string | null>(null);

  const establishSession = useCallback(async (addr: string): Promise<void> => {
    const challenge = await api.requestChallenge(addr);
    const signature = await signChallenge(challenge.nonce, addr);
    const session = await api.verifyChallenge(addr, challenge.nonce, signature);

    if (activeAddress.current !== addr) return; // superseded during signing
    setSessionToken(session.token);
    setAddress(session.address);
    setStatus('connected');
    setError(null);
  }, []);

  const connect = useCallback(async () => {
    setError(null);
    setStatus('connecting');
    try {
      const addr = await walletConnect();
      activeAddress.current = addr;
      await establishSession(addr);
    } catch (e) {
      const we =
        e instanceof WalletError ? e : new WalletError('unknown', (e as Error).message ?? 'Failed');
      activeAddress.current = null;
      setSessionToken(null);
      setAddress(null);
      setStatus('disconnected');
      setError({ kind: we.kind, message: we.message });
    }
  }, [establishSession]);

  const disconnect = useCallback(async () => {
    activeAddress.current = null;
    try {
      await api.logout();
    } catch {
      /* best-effort; clear locally regardless */
    }
    setSessionToken(null);
    setAddress(null);
    setStatus('disconnected');
    setError(null);
  }, []);

  // If the user switches accounts in Freighter after connecting, the old
  // session token belongs to the wrong address. Drop it and force a reconnect
  // rather than letting them act under a stale identity.
  useEffect(() => {
    if (status !== 'connected') return;
    const stop = watchWallet((next) => {
      if (next && next !== activeAddress.current) {
        setSessionToken(null);
        setAddress(null);
        setStatus('disconnected');
        activeAddress.current = null;
        setError({ kind: 'unknown', message: 'Wallet account changed. Please reconnect.' });
      }
    });
    return stop;
  }, [status]);

  // On mount, note whether a wallet is already authorised, but do NOT
  // auto-establish a session — signing must be a deliberate user action.
  useEffect(() => {
    currentAddress().catch(() => null);
  }, []);

  return { status, address, error, connect, disconnect };
}
