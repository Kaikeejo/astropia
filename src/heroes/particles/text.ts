// Particle text: a word made of solid dots that scatter, get pulled, explode, assemble or drift like dust.
import { createEngine, makeNoise, rgba, mix, COLORS_DEFAULT, type Ctrl } from '../runtime';

export interface TextSettings {
  seed: number; colors: string[];
  mode: 'scatter' | 'magnetic' | 'explode' | 'assemble' | 'dust';
  text: string; size: number; weight: number; focusX: number; focusY: number;
  dotSize: number; spacing: number; opacity: number;
  speed: number; strength: number; mouseRadius: number;
}

export const DEFAULTS: TextSettings = {
  seed: 7, colors: COLORS_DEFAULT, mode: 'scatter',
  text: 'ASTRO', size: 1, weight: 800, focusX: 0.5, focusY: 0.5,
  dotSize: 1.6, spacing: 1, opacity: 1,
  speed: 1, strength: 1, mouseRadius: 110,
};

export const CONTROLS: Ctrl[] = [
  { group: 'Text' },
  { key: 'text', label: 'Text', type: 'text', maxLength: 16 },
  { key: 'mode', label: 'Effect', type: 'select', options: ['scatter', 'magnetic', 'explode', 'assemble', 'dust'] },
  { key: 'size', label: 'Text size', type: 'range', min: 0.3, max: 2, step: 0.01 },
  { key: 'weight', label: 'Weight', type: 'range', min: 300, max: 900, step: 100 },
  { key: 'focusX', label: 'Position X', type: 'range', min: 0, max: 1, step: 0.01 },
  { key: 'focusY', label: 'Position Y', type: 'range', min: 0, max: 1, step: 0.01 },
  { group: 'Dots' },
  { key: 'colors', label: 'Colours', type: 'colors' },
  { key: 'dotSize', label: 'Dot size', type: 'range', min: 0.5, max: 4, step: 0.05 },
  { key: 'spacing', label: 'Spacing', type: 'range', min: 0.6, max: 3, step: 0.05 },
  { key: 'opacity', label: 'Opacity', type: 'range', min: 0.1, max: 1, step: 0.01 },
  { group: 'Motion' },
  { key: 'speed', label: 'Speed', type: 'range', min: 0.1, max: 3, step: 0.05 },
  { key: 'strength', label: 'Mouse strength', type: 'range', min: 0, max: 3, step: 0.05 },
  { key: 'mouseRadius', label: 'Mouse radius', type: 'range', min: 40, max: 300, step: 5 },
];

interface State {
  n: number; x: Float32Array; y: Float32Array; vx: Float32Array; vy: Float32Array;
  tx: Float32Array; ty: Float32Array; hx: Float32Array; hy: Float32Array; u: Float32Array; ph: Float32Array;
  noise: (x: number, y: number, z?: number) => number; cycle: number; fontsKey: string; W: number; H: number;
}

const BUCKETS = 8;

/** Sample the text into dot positions. */
function targets(S: TextSettings, W: number, H: number): [number, number][] {
  const c = document.createElement('canvas'); c.width = Math.ceil(W); c.height = Math.ceil(H);
  const g = c.getContext('2d', { willReadFrequently: true })!;
  let fs = Math.min(W * 0.2, H * 0.45) * S.size;
  const family = "'Sora Variable', 'Inter Variable', system-ui, sans-serif";
  g.font = `${S.weight} ${fs}px ${family}`;
  const w = g.measureText(S.text || ' ').width;
  if (w > W * 0.9) { fs *= (W * 0.9) / w; g.font = `${S.weight} ${fs}px ${family}`; }
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#000';
  g.fillText(S.text || ' ', S.focusX * W, S.focusY * H);
  const data = g.getImageData(0, 0, c.width, c.height).data;
  let step = Math.max(2, Math.round(S.dotSize * 2.6 * S.spacing));
  let pts: [number, number][] = [];
  for (let tries = 0; tries < 4; tries++) {
    pts = [];
    for (let y = 0; y < c.height; y += step) for (let x = 0; x < c.width; x += step) if (data[(y * c.width + x) * 4 + 3] > 128) pts.push([x, y]);
    if (pts.length <= 7000) break;
    step = Math.ceil(step * 1.3);
  }
  return pts;
}

export const mount = createEngine<TextSettings, State>({
  defaults: DEFAULTS,
  structural: ['seed', 'text', 'size', 'weight', 'focusX', 'focusY', 'dotSize', 'spacing'],
  stillTime: 0,
  setup(S, W, H, rnd) {
    const pts = targets(S, W, H), n = pts.length;
    const st: State = {
      n, x: new Float32Array(n), y: new Float32Array(n), vx: new Float32Array(n), vy: new Float32Array(n),
      tx: new Float32Array(n), ty: new Float32Array(n), hx: new Float32Array(n), hy: new Float32Array(n),
      u: new Float32Array(n), ph: new Float32Array(n), noise: makeNoise(S.seed), cycle: -1,
      fontsKey: typeof document !== 'undefined' ? document.fonts?.status ?? '' : '', W, H,
    };
    let minX = Infinity, maxX = -Infinity;
    for (const [x] of pts) { minX = Math.min(minX, x); maxX = Math.max(maxX, x); }
    pts.forEach(([x, y], i) => {
      st.tx[i] = x; st.ty[i] = y;
      st.hx[i] = rnd() * W; st.hy[i] = rnd() * H; // a random "home" for assemble / explode
      st.x[i] = S.mode === 'assemble' ? st.hx[i] : x; st.y[i] = S.mode === 'assemble' ? st.hy[i] : y;
      st.u[i] = Math.min(BUCKETS - 1, Math.max(0, Math.floor(((x - minX) / Math.max(1, maxX - minX) + (rnd() - 0.5) * 0.25) * BUCKETS)));
      st.ph[i] = rnd();
    });
    return st;
  },
  frame(st, S, { ctx, W, H, t, dt, mouse, still, colors }) {
    // the web font may finish loading after the first draw: re-sample the text once it has
    if (typeof document !== 'undefined' && document.fonts && document.fonts.status !== st.fontsKey) {
      st.fontsKey = document.fonts.status;
      const pts = targets(S, W, H);
      for (let i = 0; i < st.n; i++) { const p = pts[i % Math.max(1, pts.length)]; if (p) { st.tx[i] = p[0]; st.ty[i] = p[1]; } }
    }
    const c0 = colors[0], c1 = colors[1] ?? colors[0];
    const { n, x, y, vx, vy, tx, ty, hx, hy, ph } = st;
    const T = t * S.speed, d = Math.min(dt, 0.033) * 60;
    const R = S.mouseRadius, mOn = mouse.on && !still && S.strength > 0;

    if (still) {
      for (let i = 0; i < n; i++) { x[i] = tx[i]; y[i] = ty[i]; }
    } else {
      // explode / assemble run on a loop
      const P = 6 / S.speed, phase = (t % P) / P, cycle = Math.floor(t / P);
      if (S.mode === 'explode' && phase > 0.4 && st.cycle !== cycle) {
        st.cycle = cycle;
        const cx = S.focusX * W, cy = S.focusY * H;
        for (let i = 0; i < n; i++) {
          const a = Math.atan2(ty[i] - cy, tx[i] - cx) + (ph[i] - 0.5) * 0.8, f = 6 + ph[i] * 14;
          vx[i] += Math.cos(a) * f; vy[i] += Math.sin(a) * f;
        }
      }
      const loose = S.mode === 'explode' && phase > 0.4 && phase < 0.62;
      const home = S.mode === 'assemble' && (phase < 0.12 || phase > 0.82);
      const k = (S.mode === 'assemble' ? 0.018 : 0.06) * S.speed, damp = S.mode === 'explode' && loose ? 0.95 : 0.84;
      for (let i = 0; i < n; i++) {
        let gx = home ? hx[i] : tx[i], gy = home ? hy[i] : ty[i];
        if (S.mode === 'dust') {
          // each dot drifts a little around its spot, and a few float away and come back
          gx += (st.noise(tx[i] * 0.02, ty[i] * 0.02, T * 0.4) - 0.5) * 14;
          gy += (st.noise(tx[i] * 0.02 + 40, ty[i] * 0.02, T * 0.4) - 0.5) * 14;
          const lift = Math.max(0, Math.sin(T * 0.35 + ph[i] * 40) - 0.92) * 12.5; // 0..1 now and then
          gy -= lift * 60; gx += lift * 30 * (ph[i] - 0.5);
        }
        if (mOn) {
          const dx = x[i] - mouse.x, dy = y[i] - mouse.y, dist = Math.hypot(dx, dy);
          if (dist < R) {
            const f = (1 - dist / R) * S.strength;
            if (S.mode === 'magnetic') { gx += (mouse.x - gx) * f * 0.55; gy += (mouse.y - gy) * f * 0.55; }
            else { vx[i] += (dx / (dist || 1)) * f * 4 * d; vy[i] += (dy / (dist || 1)) * f * 4 * d; }
          }
        }
        if (!loose) { vx[i] += (gx - x[i]) * k * d; vy[i] += (gy - y[i]) * k * d; }
        const dd = Math.pow(damp, d);
        vx[i] *= dd; vy[i] *= dd;
        x[i] += vx[i] * d; y[i] += vy[i] * d;
      }
    }

    // draw: one batch per colour step, solid round dots
    const r = S.dotSize;
    const paths = Array.from({ length: BUCKETS }, () => new Path2D());
    for (let i = 0; i < n; i++) { const p = paths[st.u[i]]; p.moveTo(x[i] + r, y[i]); p.arc(x[i], y[i], r, 0, Math.PI * 2); }
    paths.forEach((p, b) => { ctx.fillStyle = rgba(mix(c0, c1, b / (BUCKETS - 1)), S.opacity); ctx.fill(p); });
  },
});
