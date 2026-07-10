// Headless Bounce simulation — pure physics/state, zero rendering or DOM.
// Both the 2D canvas renderer and the 3D (react-three-fiber) renderer drive
// off this single source of truth so gameplay feel never drifts between them.

import { GHOST_STONE } from '../styles/palette';

export type GameState = 'idle' | 'running' | 'over';

// ---- world constants (shared with renderers) ----
export const W = 400;
export const H = 600;
export const PLAYER_RADIUS = 16;
export const PLATFORM_WIDTH = 70;
export const PLATFORM_HEIGHT = 14;

const GRAVITY = 0.35;
const JUMP_VELOCITY = -11;
const MOVE_SPEED = 5;
const PLATFORM_GAP = 90;
const SCROLL_THRESHOLD = H * 0.4;

// ---- ghost enemies (difficulty) ----
const GHOST_SIZE = 28;
const GHOST_MIN_SCORE = 1200; // no ghosts until the climb warms up
const GHOST_VGAP = 250; // min vertical spacing between ghosts (world px)
const GHOST_HIT_SCALE = 0.78; // forgiving hitbox (fraction of player radius)
const GHOST_CHASE_BASE = 0.7; // px/frame horizontal tracking; ramps with score
// four weathered-stone ghosts (no hue, still distinguishable) — see styles/palette.ts
export const GHOST_COLORS = GHOST_STONE;

export interface Player {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

export interface Platform {
  x: number;
  y: number;
  w: number;
  moving: boolean;
  dir: number;
  speed: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
}

export interface Ghost {
  x: number;
  y: number;
  w: number;
  h: number;
  speed: number; // horizontal chase speed
  color: string;
  eye: number; // smoothed look direction: -1 left, +1 right
  anim: number; // skirt animation phase
}

export interface SimInput {
  left: boolean;
  right: boolean;
}

// Events emitted by a single step so renderers can react (particles already
// live in state; these are the transitions worth reacting to: sound, callbacks).
export interface StepEvents {
  bounced: boolean;
  ended: boolean;
}

export class BounceSim {
  player: Player = { x: W / 2, y: H - 80, vx: 0, vy: JUMP_VELOCITY };
  platforms: Platform[] = [];
  particles: Particle[] = [];
  ghosts: Ghost[] = [];
  score = 0;
  state: GameState = 'idle';

  constructor() {
    this.reset();
  }

  // ---- lifecycle ----
  reset() {
    this.player = { x: W / 2, y: H - 80, vx: 0, vy: JUMP_VELOCITY };
    this.platforms = [];
    this.particles = [];
    this.ghosts = [];
    this.score = 0;
    this.state = 'idle';

    this.platforms.push(this.makePlatform(W / 2 - PLATFORM_WIDTH / 2, H - 40, false));
    let y = H - 40 - PLATFORM_GAP;
    while (y > -PLATFORM_GAP) {
      this.platforms.push(this.randomPlatform(y));
      y -= PLATFORM_GAP;
    }
  }

  start() {
    this.reset();
    this.state = 'running';
  }

  // ---- setup helpers ----
  private makePlatform(x: number, y: number, moving: boolean): Platform {
    return {
      x,
      y,
      w: PLATFORM_WIDTH,
      moving,
      dir: Math.random() < 0.5 ? -1 : 1,
      speed: 1 + Math.random() * 1.2,
    };
  }

  private randomPlatform(y: number): Platform {
    const x = Math.random() * (W - PLATFORM_WIDTH);
    const movingChance = Math.min(0.35, this.score / 8000);
    return this.makePlatform(x, y, Math.random() < movingChance);
  }

  private makeGhost(y: number): Ghost {
    return {
      x: Math.random() * (W - GHOST_SIZE),
      y,
      w: GHOST_SIZE,
      h: GHOST_SIZE,
      speed: GHOST_CHASE_BASE + Math.min(1.6, this.score / 9000),
      color: GHOST_COLORS[Math.floor(Math.random() * GHOST_COLORS.length)],
      eye: 1,
      anim: Math.random() * Math.PI * 2,
    };
  }

  // Chance-based spawn near a freshly recycled top row: score-gated, ramps in
  // frequency, and enforces vertical spacing so ghosts never wall off the climb.
  private maybeSpawnGhost(topY: number) {
    if (this.score < GHOST_MIN_SCORE) return;
    const chance = Math.min(0.6, (this.score - GHOST_MIN_SCORE) / 9000);
    if (Math.random() > chance) return;
    for (const g of this.ghosts) {
      if (Math.abs(g.y - topY) < GHOST_VGAP) return;
    }
    this.ghosts.push(this.makeGhost(topY - PLATFORM_GAP / 2));
  }

  // Circle (player) vs rect (ghost), with a slightly forgiving radius.
  private hitsPlayer(g: Ghost): boolean {
    const p = this.player;
    const nearestX = Math.max(g.x, Math.min(p.x, g.x + g.w));
    const nearestY = Math.max(g.y, Math.min(p.y, g.y + g.h));
    const dx = p.x - nearestX;
    const dy = p.y - nearestY;
    const r = PLAYER_RADIUS * GHOST_HIT_SCALE;
    return dx * dx + dy * dy < r * r;
  }

  private spawnBounceParticles(x: number, y: number) {
    for (let i = 0; i < 8; i++) {
      this.particles.push({
        x,
        y,
        vx: (Math.random() - 0.5) * 4,
        vy: Math.random() * -2,
        life: 20 + Math.random() * 10,
      });
    }
  }

  // ---- one fixed simulation step ----
  step(input: SimInput): StepEvents {
    if (this.state !== 'running') return { bounced: false, ended: false };
    const p = this.player;
    let bounced = false;

    p.vx = 0;
    if (input.left) p.vx = -MOVE_SPEED;
    if (input.right) p.vx = MOVE_SPEED;
    p.x += p.vx;

    if (p.x < -PLAYER_RADIUS) p.x = W + PLAYER_RADIUS;
    if (p.x > W + PLAYER_RADIUS) p.x = -PLAYER_RADIUS;

    p.vy += GRAVITY;
    p.y += p.vy;

    for (const plat of this.platforms) {
      if (!plat.moving) continue;
      plat.x += plat.dir * plat.speed;
      if (plat.x <= 0) {
        plat.x = 0;
        plat.dir = 1;
      }
      if (plat.x + plat.w >= W) {
        plat.x = W - plat.w;
        plat.dir = -1;
      }
    }

    // ghosts hunt the player's horizontal position while they scroll down
    for (const g of this.ghosts) {
      const cx = g.x + g.w / 2;
      const dx = this.player.x - cx;
      g.x += Math.sign(dx) * Math.min(Math.abs(dx), g.speed);
      if (g.x < 0) g.x = 0;
      if (g.x + g.w > W) g.x = W - g.w;
      const look = dx > 1 ? 1 : dx < -1 ? -1 : g.eye;
      g.eye += (look - g.eye) * 0.2; // smooth eye glance toward travel
      g.anim += 0.15;
    }

    if (p.vy > 0) {
      for (const plat of this.platforms) {
        const withinX = p.x + PLAYER_RADIUS > plat.x && p.x - PLAYER_RADIUS < plat.x + plat.w;
        const feet = p.y + PLAYER_RADIUS;
        const onTop = feet >= plat.y && feet <= plat.y + PLATFORM_HEIGHT + p.vy;
        if (withinX && onTop) {
          p.vy = JUMP_VELOCITY;
          this.spawnBounceParticles(p.x, plat.y);
          bounced = true;
          break;
        }
      }
    }

    if (p.y < SCROLL_THRESHOLD) {
      const dy = SCROLL_THRESHOLD - p.y;
      p.y = SCROLL_THRESHOLD;
      this.score += Math.round(dy);
      for (const plat of this.platforms) plat.y += dy;
      for (const part of this.particles) part.y += dy;
      for (const g of this.ghosts) g.y += dy;
      for (const plat of this.platforms) {
        if (plat.y > H) {
          const highest = Math.min(...this.platforms.map((q) => q.y));
          const topY = highest - PLATFORM_GAP;
          Object.assign(plat, this.randomPlatform(topY));
          this.maybeSpawnGhost(topY);
        }
      }
      // retire ghosts that have scrolled off the bottom
      this.ghosts = this.ghosts.filter((g) => g.y <= H + g.h);
    }

    // colliding with a ghost ends the run
    for (const g of this.ghosts) {
      if (this.hitsPlayer(g)) {
        this.spawnBounceParticles(p.x, p.y);
        this.state = 'over';
        return { bounced, ended: true };
      }
    }

    // particles
    for (const part of this.particles) {
      part.x += part.vx;
      part.y += part.vy;
      part.vy += 0.15;
      part.life -= 1;
    }
    this.particles = this.particles.filter((part) => part.life > 0);

    if (p.y - PLAYER_RADIUS > H) {
      this.state = 'over';
      return { bounced, ended: true };
    }

    return { bounced, ended: false };
  }
}
