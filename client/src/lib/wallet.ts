// Thin, typed wrapper over @stellar/freighter-api.
//
// Two sharp edges this module hides from callers:
//   1. Every Freighter call resolves with an `{ error? }` field rather than
//      throwing, so a naive `await` silently proceeds on failure. We convert
//      those into thrown WalletError with a stable `kind`.
//   2. signMessage's return type depends on the *installed extension*: the v3
//      extension yields a Buffer, v4 a base64 string. We normalise both to the
//      base64 the server's ed25519 verifier expects.

import {
  isConnected,
  requestAccess,
  getAddress,
  getNetwork,
  signMessage,
  WatchWalletChanges,
} from '@stellar/freighter-api';

// The game's contract targets Testnet; refuse Mainnet so a user can't sign or
// pay on the wrong network by accident.
export const REQUIRED_NETWORK = 'TESTNET';

export type WalletErrorKind =
  | 'not-installed'
  | 'rejected'
  | 'wrong-network'
  | 'sign-failed'
  | 'unknown';

export class WalletError extends Error {
  constructor(
    public kind: WalletErrorKind,
    message: string,
  ) {
    super(message);
    this.name = 'WalletError';
  }
}

/** True when the Freighter extension is present in this browser. */
export async function isFreighterInstalled(): Promise<boolean> {
  try {
    const res = await isConnected();
    return Boolean(res.isConnected);
  } catch {
    return false;
  }
}

async function assertTestnet(): Promise<void> {
  const net = await getNetwork();
  if (net.error) throw new WalletError('unknown', net.error.message ?? 'Could not read network');
  if (net.network !== REQUIRED_NETWORK) {
    throw new WalletError(
      'wrong-network',
      `Switch Freighter to ${REQUIRED_NETWORK}; it is currently on ${net.network}.`,
    );
  }
}

/**
 * Prompt the user to connect and return their address. Throws WalletError with
 * a `kind` the UI can turn into a specific message.
 */
export async function connect(): Promise<string> {
  if (!(await isFreighterInstalled())) {
    throw new WalletError('not-installed', 'Freighter is not installed.');
  }

  const access = await requestAccess();
  if (access.error) {
    // Freighter reports a user decline through this error field.
    throw new WalletError('rejected', access.error.message ?? 'Connection request was declined.');
  }

  await assertTestnet();
  return access.address;
}

/** Read the current address without prompting; null if not yet authorised. */
export async function currentAddress(): Promise<string | null> {
  try {
    const res = await getAddress();
    if (res.error || !res.address) return null;
    return res.address;
  } catch {
    return null;
  }
}

/**
 * Ask Freighter to sign `message` and return the signature as base64.
 * Normalises the v3 (Buffer) and v4 (string) response shapes.
 */
export async function signChallenge(message: string, address: string): Promise<string> {
  const res = await signMessage(message, { address });
  if (res.error) {
    const rejected = /reject|denied|cancel/i.test(res.error.message ?? '');
    throw new WalletError(rejected ? 'rejected' : 'sign-failed', res.error.message ?? 'Signing failed.');
  }
  const signed = res.signedMessage;
  if (signed == null) throw new WalletError('sign-failed', 'Wallet returned no signature.');

  if (typeof signed === 'string') {
    // v4 already returns base64.
    return signed;
  }
  // v3 returns a Buffer; re-encode to base64 for transport.
  return btoa(String.fromCharCode(...new Uint8Array(signed)));
}

/**
 * Subscribe to account/network changes in the wallet. Returns an unsubscribe fn.
 * Fires whenever the user switches accounts or networks after connecting.
 */
export function watchWallet(onChange: (address: string, network: string) => void): () => void {
  const watcher = new WatchWalletChanges(2000);
  watcher.watch(({ address, network, error }) => {
    if (error) return;
    onChange(address, network);
  });
  return () => watcher.stop();
}
