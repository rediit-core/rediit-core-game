import type { GameItem, Player } from '../types';

const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3000';

// Set once by the wallet layer after a successful handshake; sent as a bearer
// token on every mutating call. The server derives the acting address from it,
// so the client never names its own address on a write.
let sessionToken: string | null = null;

export function setSessionToken(token: string | null): void {
  sessionToken = token;
}

/** Thrown for non-2xx responses, carrying the status so callers can branch. */
export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

async function parse<T>(res: Response): Promise<T> {
  if (!res.ok) {
    // The server sends { status, message }; fall back to the status line.
    let message = res.statusText;
    try {
      const body = await res.json();
      if (body && typeof body.message === 'string') message = body.message;
    } catch {
      /* non-JSON error body */
    }
    throw new ApiError(res.status, message);
  }
  return res.json() as Promise<T>;
}

function authHeaders(): HeadersInit {
  const h: Record<string, string> = { 'Content-Type': 'application/json' };
  if (sessionToken) h.Authorization = `Bearer ${sessionToken}`;
  return h;
}

export interface Challenge {
  nonce: string;
  expires_in: number;
}

export interface Session {
  token: string;
  address: string;
  expires_in: number;
}

export const api = {
  async health(): Promise<{ status: string; version: string }> {
    return parse(await fetch(`${API_URL}/health`));
  },

  async getPlayer(address: string): Promise<Player | null> {
    return parse<Player | null>(await fetch(`${API_URL}/player/${address}`));
  },

  async getItems(): Promise<GameItem[]> {
    return parse(await fetch(`${API_URL}/items`));
  },

  // ---- auth handshake ----

  async requestChallenge(address: string): Promise<Challenge> {
    return parse(await fetch(`${API_URL}/auth/challenge/${address}`));
  },

  async verifyChallenge(address: string, nonce: string, signature: string): Promise<Session> {
    return parse(
      await fetch(`${API_URL}/auth/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ address, nonce, signature }),
      }),
    );
  },

  async logout(): Promise<void> {
    await fetch(`${API_URL}/auth/logout`, { method: 'POST', headers: authHeaders() });
  },

  // ---- authenticated mutations (no address argument: it comes from the token) ----

  async submitScore(score: number): Promise<Player> {
    return parse(
      await fetch(`${API_URL}/submit_score`, {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ score }),
      }),
    );
  },

  async completeQuest(): Promise<unknown> {
    return parse(
      await fetch(`${API_URL}/quest/complete`, {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ quest_id: 'daily_01' }),
      }),
    );
  },

  async buyItem(itemId: string): Promise<{ player: Player }> {
    return parse(await fetch(`${API_URL}/buy/${itemId}`, { method: 'POST', headers: authHeaders() }));
  },
};

export { API_URL };
