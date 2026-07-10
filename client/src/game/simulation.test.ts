import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BounceSim, W, H, PLAYER_RADIUS, PLATFORM_HEIGHT } from './simulation';

// Physics constants mirrored from simulation.ts so assertions read clearly.
const GRAVITY = 0.35;
const JUMP_VELOCITY = -11;
const MOVE_SPEED = 5;
const START_X = W / 2;
const START_Y = H - 80;

const NO_INPUT = { left: false, right: false };

describe('BounceSim', () => {
  // Pin randomness so platform/ghost generation is deterministic across runs.
  beforeEach(() => {
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('lifecycle', () => {
    it('starts idle and ignores steps until started', () => {
      const sim = new BounceSim();
      expect(sim.state).toBe('idle');
      const before = { ...sim.player };

      const ev = sim.step({ left: true, right: false });

      expect(ev).toEqual({ bounced: false, ended: false });
      expect(sim.player).toEqual(before); // no simulation happened
      expect(sim.state).toBe('idle');
    });

    it('start() resets to a running game at the spawn point', () => {
      const sim = new BounceSim();
      sim.score = 999;
      sim.start();

      expect(sim.state).toBe('running');
      expect(sim.score).toBe(0);
      expect(sim.player.x).toBe(START_X);
      expect(sim.player.y).toBe(START_Y);
      expect(sim.platforms.length).toBeGreaterThan(0);
    });
  });

  describe('physics', () => {
    it('applies gravity each step while rising', () => {
      const sim = new BounceSim();
      sim.start();
      expect(sim.player.vy).toBe(JUMP_VELOCITY); // launched upward

      sim.step(NO_INPUT);

      expect(sim.player.vy).toBeCloseTo(JUMP_VELOCITY + GRAVITY, 5);
    });

    it('moves horizontally with input and holds still without it', () => {
      const sim = new BounceSim();
      sim.start();
      const x0 = sim.player.x;

      sim.step({ left: false, right: true });
      expect(sim.player.x).toBeCloseTo(x0 + MOVE_SPEED, 5);

      const x1 = sim.player.x;
      sim.step({ left: true, right: false });
      expect(sim.player.x).toBeCloseTo(x1 - MOVE_SPEED, 5);
    });

    it('wraps around the screen edges', () => {
      const sim = new BounceSim();
      sim.start();
      sim.player.x = -PLAYER_RADIUS - 1; // just past the left edge
      sim.player.vy = JUMP_VELOCITY; // rising, so no landing interferes

      sim.step(NO_INPUT);

      expect(sim.player.x).toBeGreaterThan(W); // reappeared on the right
    });
  });

  describe('bouncing', () => {
    it('bounces off a platform when falling onto its top', () => {
      const sim = new BounceSim();
      sim.start();
      const platform = sim.platforms[0]; // deterministic starting platform

      // Position the player just above the platform, falling.
      sim.player.x = platform.x + platform.w / 2;
      sim.player.y = platform.y - PLAYER_RADIUS;
      sim.player.vy = 5;

      const ev = sim.step(NO_INPUT);

      expect(ev.bounced).toBe(true);
      expect(sim.player.vy).toBe(JUMP_VELOCITY); // relaunched upward
    });

    it('does not bounce while moving upward through a platform', () => {
      const sim = new BounceSim();
      sim.start();
      const platform = sim.platforms[0];

      sim.player.x = platform.x + platform.w / 2;
      sim.player.y = platform.y - PLAYER_RADIUS;
      sim.player.vy = -5; // rising

      const ev = sim.step(NO_INPUT);

      expect(ev.bounced).toBe(false);
    });
  });

  describe('scoring', () => {
    it('awards score equal to the climb distance when scrolling', () => {
      const sim = new BounceSim();
      sim.start();
      // Push the player well above the scroll threshold (H * 0.4 = 240).
      sim.player.y = 100;
      sim.player.vy = -1;

      sim.step(NO_INPUT);

      // dy = 240 - (100 + vy) after gravity; score is the rounded climb.
      expect(sim.score).toBeGreaterThan(100);
      expect(sim.player.y).toBeCloseTo(H * 0.4, 5); // clamped to threshold
    });

    it('does not award score below the scroll threshold', () => {
      const sim = new BounceSim();
      sim.start();
      sim.player.y = 500; // below threshold, no scroll
      sim.player.vy = -1;

      sim.step(NO_INPUT);

      expect(sim.score).toBe(0);
    });
  });

  describe('death', () => {
    it('ends the run when the player falls past the bottom', () => {
      const sim = new BounceSim();
      sim.start();
      sim.player.y = H + PLAYER_RADIUS + 10; // below the floor
      sim.player.vy = 8;

      const ev = sim.step(NO_INPUT);

      expect(ev.ended).toBe(true);
      expect(sim.state).toBe('over');
    });

    it('ends the run on ghost collision', () => {
      const sim = new BounceSim();
      sim.start();
      // Drop a ghost directly on the player.
      sim.ghosts = [
        {
          x: sim.player.x - 14,
          y: sim.player.y - 14,
          w: 28,
          h: 28,
          speed: 0,
          color: '#fff',
          eye: 1,
          anim: 0,
        },
      ];

      const ev = sim.step(NO_INPUT);

      expect(ev.ended).toBe(true);
      expect(sim.state).toBe('over');
    });

    it('once over, further steps are no-ops', () => {
      const sim = new BounceSim();
      sim.start();
      sim.player.y = H + 100;
      sim.step(NO_INPUT); // triggers death
      expect(sim.state).toBe('over');

      const snapshot = { ...sim.player };
      const ev = sim.step({ left: true, right: true });

      expect(ev).toEqual({ bounced: false, ended: false });
      expect(sim.player).toEqual(snapshot);
    });
  });

  describe('world invariants', () => {
    it('keeps platforms sized and on-screen after reset', () => {
      const sim = new BounceSim();
      sim.start();
      for (const p of sim.platforms) {
        expect(p.w).toBeGreaterThan(0);
        expect(p.x).toBeGreaterThanOrEqual(0);
        expect(p.x + p.w).toBeLessThanOrEqual(W);
        expect(PLATFORM_HEIGHT).toBeGreaterThan(0);
      }
    });
  });
});
