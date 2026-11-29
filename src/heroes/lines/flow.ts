// Flow field: hundreds of thin trails following invisible currents, like a wind map.
// Trails fade out on their own (the canvas stays see-through), so no background colour is needed.
import { createEngine, fadeCanvas, makeNoise, rgba, COLORS_DEFAULT, WHITE, type Ctrl } from '../runtime';

export interface FlowSettings {
  seed: number; colors: string[];
  count: number; speed: number; scale: number; swirl: number; change: number;
  direction: number; drift: number;
  life: number; trail: number; lineWidth: number; opacity: number; white: number;
  spawn: 'anywhere' | 'bottom' | 'left';
  mouse: 'none' | 'swirl'; mouseRadius: number;
}

export const DEFAULTS: FlowSettings = {
  seed: 7, colors: COLORS_DEFAULT,
  count: 700, speed: 1, scale: 1, swirl: 1, change: 0.3,
  direction: 0, drift: 0,
  life: 4, trail: 0.6, lineWidth: 1, opacity: 0.7, white: 0.05,
  spawn: 'anywhere',
  mouse: 'swirl', mouseRadius: 160,
};

export const CONTROLS: Ctrl[] = [
  { group: 'Currents' },
  { key: 'seed', label: 'Seed', type: 'range', min: 1, max: 999, step: 1 },
  { key: 'count', label: 'Lines', type: 'range', min: 50, max: 3000, step: 50 },
  { key: 'scale', label: 'Current size', type: 'range', min: 0.2, max: 4, step: 0.05 },
  { key: 'swirl', label: 'Swirl', type: 'range', min: 0, max: 3, step: 0.05 },
  { key: 'change', label: 'Change over time', type: 'range', min: 0, max: 2, step: 0.01 },
  { key: 'direction', label: 'Direction', type: 'range', min: 0, max: 360, step: 1 },
  { key: 'drift', label: 'Pull in direction', type: 'range', min: 0, max: 1, step: 0.01 },
  { key: 'spawn', label: 'Start from', type: 'select', options: ['anywhere', 'bottom', 'left'] },
  { group: 'Colour' },
  { key: 'colors', label: 'Colours', type: 'colors' },
  { key: 'white', label: 'White lines', type: 'range', min: 0, max: 1, step: 0.01 },
  { group: 'Lines' },
  { key: 'trail', label: 'Trail length', type: 'range', min: 0, max: 0.98, step: 0.01 },
  { key: 'life', label: 'Line life', type: 'range', min: 0.3, max: 12, step: 0.1 },
  { key: 'lineWidth', label: 'Line width', type: 'range', min: 0.25, max: 4, step: 0.05 },
  { key: 'opacity', label: 'Opacity', type: 'range', min: 0.05, max: 1, step: 0.01 },
  { group: 'Motion' },
  { key: 'speed', label: 'Speed', type: 'range', min: 0, max: 4, step: 0.05 },
  { key: 'mouse', label: 'Mouse', type: 'select', options: ['none', 'swirl'] },
  { key: 'mouseRadius', label: 'Mouse radius', type: 'range', min: 60, max: 400, step: 5 },
];

interface P { x: number; y: number; age: number; life: number; tone: number }
interface State { ps: P[]; rnd: () => number; noise: (x: number, y: number, z?: number) => number; time: number; W: number; H: number; warm: string }

const place = (p: P, S: FlowSettings, W: number, H: number, rnd: () => number, fresh = false) => {
  if (S.spawn === 'bottom') { p.x = rnd() * W; p.y = fresh ? rnd() * H : H + rnd() * 20; }
  else if (S.spawn === 'left') { p.x = fresh ? rnd() * W : -rnd() * 20; p.y = rnd() * H; }
  else { p.x = rnd() * W; p.y = rnd() * H; }
  p.age = 0; p.life = S.life * (0.4 + rnd() * 0.9);
};

export const mount = createEngine<FlowSettings, State>({
  defaults: DEFAULTS,
  structural: ['seed', 'count', 'colors', 'white', 'spawn'],
  persist: true,
  setup(S, W, H, rnd) {
    // fewer lines in smaller spaces (thumbnails), so density stays the same
    const n = Math.round(S.count * Math.max(0.3, Math.min(1, (W * H) / (1280 * 720))));
    const ps: P[] = Array.from({ length: n }, () => {
      const p: P = { x: 0, y: 0, age: 0, life: 1, tone: rnd() < S.white ? -1 : Math.floor(rnd() * S.colors.length) };
      place(p, S, W, H, rnd, true); p.age = rnd() * p.life; return p;
    });
    return { ps, rnd, noise: makeNoise(S.seed), time: 0, W, H, warm: '' };
  },
  frame(st, S, { ctx, W, H, dt, mouse, still, colors }) {
    const step = (d: number) => {
      fadeCanvas(ctx, W, H, (1 - S.trail) * 0.12 * d * 60);
      st.time += d * S.change * 0.2;
      const sc = 0.0025 / S.scale, dir = (S.direction * Math.PI) / 180, v = S.speed * 60 * d;
      const paths: Path2D[] = colors.map(() => new Path2D()); const white = new Path2D();
      for (const p of st.ps) {
        const n = st.noise(p.x * sc, p.y * sc, st.time);
        let a = (n - 0.5) * Math.PI * 4 * S.swirl;
        // lean the flow toward one direction
        let vx = Math.cos(a) * (1 - S.drift) + Math.cos(dir) * S.drift, vy = Math.sin(a) * (1 - S.drift) + Math.sin(dir) * S.drift;
        if (S.mouse === 'swirl' && mouse.on && !still) {
          const dx = p.x - mouse.x, dy = p.y - mouse.y, dist = Math.hypot(dx, dy);
          if (dist < S.mouseRadius) { const k = 1 - dist / S.mouseRadius; vx += (-dy / (dist || 1)) * k * 2; vy += (dx / (dist || 1)) * k * 2; }
        }
        const len = Math.hypot(vx, vy) || 1;
        const nx = p.x + (vx / len) * v, ny = p.y + (vy / len) * v;
        const path = p.tone < 0 ? white : paths[p.tone] ?? paths[0];
        path.moveTo(p.x, p.y); path.lineTo(nx, ny);
        p.x = nx; p.y = ny; p.age += d;
        if (p.age > p.life || p.x < -30 || p.x > W + 30 || p.y < -30 || p.y > H + 30) place(p, S, W, H, st.rnd);
      }
      ctx.lineWidth = S.lineWidth; ctx.lineCap = 'round';
      paths.forEach((path, i) => { ctx.strokeStyle = rgba(colors[i], S.opacity); ctx.stroke(path); });
      ctx.strokeStyle = rgba(WHITE, S.opacity); ctx.stroke(white);
    };
    // thumbnails / reduced motion: run the flow for a while so the trails are drawn, then hold still
    // (redone if the colours change, e.g. from the colour pickers)
    if (still) {
      const key = colors.join('|');
      if (st.warm !== key) { ctx.clearRect(0, 0, W, H); for (let i = 0; i < 220; i++) step(1 / 60); st.warm = key; }
      return;
    }
    if (dt > 0) step(dt);
  },
});
