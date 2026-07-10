// 2D canvas renderer for the Bounce game.
// Physics/state live in the shared headless BounceSim; this class owns the
// canvas drawing, input binding, the RAF loop, and the React-facing callbacks.

import {
  BounceSim,
  W,
  H,
  PLAYER_RADIUS,
  PLATFORM_HEIGHT,
  type Ghost,
} from './simulation';

export type { GameState } from './simulation';
import type { GameState } from './simulation';

export interface BounceCallbacks {
  onScore?: (score: number) => void;
  onGameOver?: (score: number) => void;
  onStateChange?: (state: GameState) => void;
}

const COLORS = {
  player: '#00d1ff',
  playerGlow: 'rgba(0, 209, 255, 0.6)',
  platform: '#7d00ff',
  platformMoving: '#ffd23f',
  cyanParticle: '#3dff9a',
  ghostEye: '#ffffff',
  ghostPupil: '#0b0416',
  text: '#ffffff',
  muted: 'rgba(255,255,255,0.6)',
};

export class BounceGame {
  private ctx: CanvasRenderingContext2D;
  private cb: BounceCallbacks;
  private canvas: HTMLCanvasElement;

  private sim = new BounceSim();
  private state: GameState = 'idle';
  private lastScore = 0;
  private raf = 0;
  private keys = { left: false, right: false };

  constructor(canvas: HTMLCanvasElement, cb: BounceCallbacks = {}) {
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2D canvas context unavailable');
    this.ctx = ctx;
    this.cb = cb;
    this.canvas = canvas;

    this.bindInput();
    this.drawIdle();
  }

  // ---- lifecycle ----
  start = () => {
    this.sim.start();
    this.lastScore = 0;
    this.cb.onScore?.(0);
    this.setState('running');
    cancelAnimationFrame(this.raf);
    this.loop();
  };

  destroy = () => {
    cancelAnimationFrame(this.raf);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('mouseup', this.onPointerUp);
  };

  private setState(s: GameState) {
    this.state = s;
    this.cb.onStateChange?.(s);
  }

  // ---- input ----
  private bindInput() {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('mouseup', this.onPointerUp);
    this.canvas.addEventListener('mousedown', (e) => {
      if (this.state !== 'running') this.start();
      else this.steer(e.clientX);
    });
    this.canvas.addEventListener('mousemove', (e) => {
      if (e.buttons) this.steer(e.clientX);
    });
    this.canvas.addEventListener(
      'touchstart',
      (e) => {
        if (this.state !== 'running') {
          this.start();
          return;
        }
        this.steer(e.touches[0].clientX);
        e.preventDefault();
      },
      { passive: false },
    );
    this.canvas.addEventListener(
      'touchmove',
      (e) => {
        this.steer(e.touches[0].clientX);
        e.preventDefault();
      },
      { passive: false },
    );
    this.canvas.addEventListener('touchend', () => {
      this.keys.left = this.keys.right = false;
    });
  }

  private onKeyDown = (e: KeyboardEvent) => {
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
      this.keys.left = true;
      e.preventDefault();
    }
    if (e.code === 'ArrowRight' || e.code === 'KeyD') {
      this.keys.right = true;
      e.preventDefault();
    }
    if ((e.code === 'Space' || e.code === 'Enter') && this.state !== 'running') {
      this.start();
    }
  };

  private onKeyUp = (e: KeyboardEvent) => {
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') this.keys.left = false;
    if (e.code === 'ArrowRight' || e.code === 'KeyD') this.keys.right = false;
  };

  private onPointerUp = () => {
    this.keys.left = this.keys.right = false;
  };

  private steer(clientX: number) {
    const rect = this.canvas.getBoundingClientRect();
    const relX = (clientX - rect.left) / rect.width;
    this.keys.left = relX < 0.5;
    this.keys.right = relX >= 0.5;
  }

  // ---- loop ----
  private loop = () => {
    if (this.state !== 'running') return;
    const ev = this.sim.step(this.keys);
    if (this.sim.score !== this.lastScore) {
      this.lastScore = this.sim.score;
      this.cb.onScore?.(this.sim.score);
    }
    this.draw();
    if (ev.ended) {
      this.end();
      return;
    }
    this.raf = requestAnimationFrame(this.loop);
  };

  private end() {
    this.setState('over');
    cancelAnimationFrame(this.raf);
    this.cb.onGameOver?.(this.sim.score);
    this.draw();
    this.drawOverlay(
      'GAME OVER',
      `Score ${this.sim.score.toLocaleString()}`,
      'Tap or press Space to play again',
    );
  }

  // ---- render ----
  private draw() {
    const ctx = this.ctx;
    const sim = this.sim;
    ctx.clearRect(0, 0, W, H);

    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#0d0320');
    bg.addColorStop(1, '#050208');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // parallax star dots
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    for (let i = 0; i < 40; i++) {
      const sx = (i * 97) % W;
      const sy = (i * 61 + ((sim.score / 4) % H)) % H;
      ctx.fillRect(sx, sy, 2, 2);
    }

    for (const plat of sim.platforms) {
      ctx.fillStyle = plat.moving ? COLORS.platformMoving : COLORS.platform;
      this.roundRect(plat.x, plat.y, plat.w, PLATFORM_HEIGHT, 6);
      ctx.fill();
    }

    // ghost enemies — original neon arcade-style sprites
    for (const g of sim.ghosts) {
      this.drawGhost(g);
    }

    for (const part of sim.particles) {
      ctx.globalAlpha = Math.max(0, part.life / 30);
      ctx.fillStyle = COLORS.cyanParticle;
      ctx.fillRect(part.x, part.y, 3, 3);
    }
    ctx.globalAlpha = 1;

    ctx.shadowColor = COLORS.playerGlow;
    ctx.shadowBlur = 22;
    ctx.fillStyle = COLORS.player;
    ctx.beginPath();
    ctx.arc(sim.player.x, sim.player.y, PLAYER_RADIUS, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;

    ctx.fillStyle = COLORS.text;
    ctx.font = '800 26px Outfit, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(sim.score.toLocaleString(), 16, 38);
  }

  private drawIdle() {
    this.draw();
    this.drawOverlay('BOUNCE', '← → steer · dodge the ghosts', 'Tap or press Space to start');
  }

  private drawOverlay(title: string, line1: string, line2: string) {
    const ctx = this.ctx;
    ctx.fillStyle = 'rgba(5,2,8,0.72)';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.fillStyle = COLORS.text;
    ctx.font = '900 44px Outfit, sans-serif';
    ctx.fillText(title, W / 2, H / 2 - 34);
    ctx.fillStyle = COLORS.player;
    ctx.font = '700 22px Outfit, sans-serif';
    ctx.fillText(line1, W / 2, H / 2 + 6);
    ctx.fillStyle = COLORS.muted;
    ctx.font = '400 15px Outfit, sans-serif';
    ctx.fillText(line2, W / 2, H / 2 + 40);
  }

  private drawGhost(g: Ghost) {
    const ctx = this.ctx;
    const { x, y, w, h } = g;
    const r = w / 2;
    const bob = Math.sin(g.anim) * 1.5; // subtle skirt wobble

    // body: dome top + sides + wavy skirt
    ctx.save();
    ctx.shadowColor = g.color;
    ctx.shadowBlur = 14;
    ctx.fillStyle = g.color;
    ctx.beginPath();
    ctx.arc(x + r, y + r, r, Math.PI, 2 * Math.PI); // top dome (left→right over the top)
    ctx.lineTo(x + w, y + h); // down the right side
    const bumps = 3;
    const step = w / bumps;
    for (let i = 0; i < bumps; i++) {
      const bx = x + w - i * step;
      ctx.lineTo(bx - step / 2, y + h - 5 - (i % 2 === 0 ? bob : -bob)); // notch up
      ctx.lineTo(bx - step, y + h); // back down
    }
    ctx.lineTo(x, y + r); // up the left side to the dome
    ctx.closePath();
    ctx.fill();
    ctx.shadowBlur = 0;

    // eyes glance toward travel direction
    const eyeR = r * 0.3;
    const pupil = eyeR * 0.5;
    const gaze = g.eye * eyeR * 0.55;
    const ey = y + r * 0.82;
    for (const ex of [x + r * 0.62, x + r * 1.38]) {
      ctx.fillStyle = COLORS.ghostEye;
      ctx.beginPath();
      ctx.arc(ex, ey, eyeR, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = COLORS.ghostPupil;
      ctx.beginPath();
      ctx.arc(ex + gaze, ey, pupil, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private roundRect(x: number, y: number, w: number, h: number, r: number) {
    const ctx = this.ctx;
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
}
