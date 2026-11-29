// Gravity: solid dots pulled around by the cursor (or a drifting point when the mouse is away):
// a magnet, a swarm, fireflies and dots orbiting the cursor.
import { createEngine, makeNoise, rgba, COLORS_DEFAULT, WHITE, type Ctrl } from '../runtime';

export interface GravitySettings {
  seed: number; colors: string[];
  mode: 'magnet' | 'swarm' | 'fireflies' | 'orbit';
  count: number; dotSize: number; opacity: number; white: number;
  speed: number; strength: number; spread: number; twinkle: number;
  mouseRadius: number;
}

export const DEFAULTS: GravitySettings = {
  seed: 7, colors: COLORS_DEFAULT, mode: 'magnet',
  count: 500, dotSize: 1.8, opacity: 0.9, white: 0.1,
  speed: 1, strength: 1, spread: 1, twinkle: 0.2,
  mouseRadius: 160,
};

export const CONTROLS: Ctrl[] = [
  { group: 'Dots' },
  { key: 'mode', label: 'Type', type: 'select', options: ['magnet', 'swarm', 'fireflies', 'orbit'] },
  { key: 'seed', label: 'Seed', type: 'range', min: 1, max: 999, step: 1 },
  { key: 'count', label: 'Amount', type: 'range', min: 20, max: 2000, step: 10 },
  { key: 'dotSize', label: 'Dot size', type: 'range', min: 0.5, max: 5, step: 0.05 },
  { key: 'opacity', label: 'Opacity', type: 'range', min: 0.1, max: 1, step: 0.01 },
  { group: 'Color' },
  { key: 'colors', label: 'Colours', type: 'colors' },
  { key: 'white', label: 'White dots', type: 'range', min: 0, max: 1, step: 0.01 },
  { group: 'Motion' },
  { key: 'speed', label: 'Speed', type: 'range', min: 0.1, max: 3, step: 0.05 },
  { key: 'strength', label: 'Pull', type: 'range', min: 0, max: 3, step: 0.05 },
  { key: 'spread', label: 'Spread', type: 'range', min: 0.3, max: 2.5, step: 0.05 },
  { key: 'twinkle', label: 'Twinkle', type: 'range', min: 0, max: 1, step: 0.01 },
  { key: 'mouseRadius', label: 'Mouse radius', type: 'range', min: 40, max: 400, step: 5 },
];

interface Dot { x: number; y: number; vx: number; vy: number; tone: number; s: number; ph: number; r: number; a: number }
interface State { dots: Dot[]; noise: (x: number, y: number, z?: number) => number; gx: number; gy: number; settled: boolean }

export const mount = createEngine<GravitySettings, State>({
  defaults: DEFAULTS,
  structural: ['seed', 'count', 'mode', 'white', 'colors'],
  stillTime: 5,
  setup(S, W, H, rnd) {
    const n = S.mode === 'fireflies' ? Math.min(S.count, 400) : S.count;
    const dots: Dot[] = Array.from({ length: n }, () => ({
      x: rnd() * W, y: rnd() * H, vx: 0, vy: 0,
      tone: rnd() < S.white ? -1 : Math.floor(rnd() * S.colors.length),
      s: 0.5 + rnd(), ph: rnd() * Math.PI * 2, r: Math.sqrt(rnd()), a: rnd() * Math.PI * 2,
    }));
    return { dots, noise: makeNoise(S.seed), gx: W / 2, gy: H / 2, settled: false };
  },
  frame(st, S, { ctx, W, H, t, dt, mouse, still, colors }) {
    const R = Math.min(W, H) * 0.35 * S.spread;
    const step = (t: number, d: number, live: boolean) => {
      const T = t * S.speed;
      // the point everything is drawn to: the cursor, or a slow figure-of-eight when the mouse is away
      const wx = W / 2 + Math.sin(T * 0.35) * W * 0.22, wy = H / 2 + Math.sin(T * 0.7) * H * 0.18;
      const useMouse = mouse.on && live;
      const tx = useMouse ? mouse.x : wx, ty = useMouse ? mouse.y : wy;
      st.gx += (tx - st.gx) * Math.min(1, 0.08 * d); st.gy += (ty - st.gy) * Math.min(1, 0.08 * d);
      for (const p of st.dots) {
        if (S.mode === 'orbit') {
          // each dot has its own ring around the cursor; it eases toward its spot, so the rings stretch as you move
          p.a += (0.6 / (0.25 + p.r)) * 0.02 * S.speed * d;
          const rx = st.gx + Math.cos(p.a) * p.r * R, ry = st.gy + Math.sin(p.a) * p.r * R * 0.75;
          const k = Math.min(1, (0.04 + 0.08 * (1 - p.r)) * S.strength * d);
          p.x += (rx - p.x) * k; p.y += (ry - p.y) * k;
          continue;
        }
        if (S.mode === 'fireflies') {
          // slow wandering; they shy away from the cursor
          const a = st.noise(p.x * 0.003, p.y * 0.003, T * 0.15 + p.ph) * Math.PI * 4;
          p.vx += Math.cos(a) * 0.04 * d; p.vy += Math.sin(a) * 0.04 * d;
          if (useMouse) {
            const dx = p.x - mouse.x, dy = p.y - mouse.y, dist = Math.hypot(dx, dy);
            if (dist < S.mouseRadius) { const f = (1 - dist / S.mouseRadius) * 0.5 * S.strength; p.vx += (dx / (dist || 1)) * f * d; p.vy += (dy / (dist || 1)) * f * d; }
          }
          p.vx *= Math.pow(0.95, d); p.vy *= Math.pow(0.95, d);
        } else {
          const dx = st.gx - p.x, dy = st.gy - p.y, dist = Math.hypot(dx, dy) || 1;
          if (S.mode === 'magnet') {
            // pulled in, with a sideways swirl so they circle rather than clump
            const f = Math.min(1.2, (R * 12) / (dist * dist + 400)) * S.strength;
            p.vx += ((dx / dist) * f + (-dy / dist) * f * 0.6) * d;
            p.vy += ((dy / dist) * f + (dx / dist) * f * 0.6) * d;
            p.vx *= Math.pow(0.975, d); p.vy *= Math.pow(0.975, d);
          } else {
            // swarm: steer toward a spot in a loose cloud around the target, with a little jitter
            const ox = Math.cos(p.ph + T * 0.8) * p.r * R * 0.6, oy = Math.sin(p.ph * 1.3 + T * 0.6) * p.r * R * 0.45;
            const sx = st.gx + ox - p.x, sy = st.gy + oy - p.y, sd = Math.hypot(sx, sy) || 1;
            p.vx += (sx / sd) * 0.35 * S.strength * d + (st.noise(p.x * 0.01, p.y * 0.01, T) - 0.5) * 0.4 * d;
            p.vy += (sy / sd) * 0.35 * S.strength * d + (st.noise(p.x * 0.01 + 9, p.y * 0.01, T) - 0.5) * 0.4 * d;
            p.vx *= Math.pow(0.93, d); p.vy *= Math.pow(0.93, d);
          }
        }
        const max = 9 * S.speed, v = Math.hypot(p.vx, p.vy);
        if (v > max) { p.vx *= max / v; p.vy *= max / v; }
        p.x += p.vx * S.speed * d; p.y += p.vy * S.speed * d;
        // wrap around the edges
        if (p.x < -20) p.x += W + 40; else if (p.x > W + 20) p.x -= W + 40;
        if (p.y < -20) p.y += H + 40; else if (p.y > H + 20) p.y -= H + 40;
      }
    };
    // thumbnails / reduced motion: let the dots settle into their shape first, then hold still
    if (still) { if (!st.settled) { for (let k = 0; k < 300; k++) step(k / 60, 1, false); st.settled = true; } }
    else step(t, Math.min(dt, 0.033) * 60, true);
    const T = t * S.speed;

    for (const p of st.dots) {
      const tw = still ? 1 : 1 - S.twinkle * (0.5 + 0.5 * Math.sin(T * 2 * p.s + p.ph));
      const a = S.opacity * tw * (S.mode === 'fireflies' ? 0.4 + 0.6 * Math.max(0, Math.sin(T * 0.9 * p.s + p.ph)) : 1);
      if (a < 0.02) continue;
      ctx.fillStyle = rgba(p.tone < 0 ? WHITE : colors[p.tone] ?? colors[0], a);
      ctx.beginPath(); ctx.arc(p.x, p.y, S.dotSize * p.s, 0, Math.PI * 2); ctx.fill();
    }
  },
});
