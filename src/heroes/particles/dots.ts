// Dot matrix: an even grid of solid dots that grow and glow with ripples, a spotlight, halftone clouds or a wave.
import { createEngine, makeNoise, rgba, mix, COLORS_DEFAULT, type Ctrl } from '../runtime';

export interface DotsSettings {
  seed: number; colors: string[];
  mode: 'ripple' | 'spotlight' | 'halftone' | 'wave';
  spacing: number; dotSize: number; minSize: number; opacity: number;
  scale: number; speed: number; fade: number;
  shape: 'circle' | 'square';
  mouse: 'none' | 'on'; mouseRadius: number;
}

export const DEFAULTS: DotsSettings = {
  seed: 7, colors: COLORS_DEFAULT, mode: 'ripple',
  spacing: 1, dotSize: 1, minSize: 0.15, opacity: 0.9,
  scale: 1, speed: 1, fade: 0.4,
  shape: 'circle',
  mouse: 'on', mouseRadius: 220,
};

export const CONTROLS: Ctrl[] = [
  { group: 'Grid' },
  { key: 'mode', label: 'Type', type: 'select', options: ['ripple', 'spotlight', 'halftone', 'wave'] },
  { key: 'seed', label: 'Seed', type: 'range', min: 1, max: 999, step: 1 },
  { key: 'spacing', label: 'Spacing', type: 'range', min: 0.4, max: 3, step: 0.05 },
  { key: 'shape', label: 'Dot shape', type: 'select', options: ['circle', 'square'] },
  { group: 'Dots' },
  { key: 'colors', label: 'Colours', type: 'colors' },
  { key: 'dotSize', label: 'Max size', type: 'range', min: 0.2, max: 2, step: 0.05 },
  { key: 'minSize', label: 'Min size', type: 'range', min: 0, max: 1, step: 0.01 },
  { key: 'opacity', label: 'Opacity', type: 'range', min: 0.1, max: 1, step: 0.01 },
  { key: 'fade', label: 'Edge fade', type: 'range', min: 0, max: 1, step: 0.01 },
  { group: 'Motion' },
  { key: 'scale', label: 'Pattern size', type: 'range', min: 0.3, max: 3, step: 0.05 },
  { key: 'speed', label: 'Speed', type: 'range', min: 0, max: 3, step: 0.05 },
  { key: 'mouse', label: 'Mouse', type: 'select', options: ['none', 'on'] },
  { key: 'mouseRadius', label: 'Mouse radius', type: 'range', min: 60, max: 500, step: 5 },
];

interface Ripple { x: number; y: number; born: number }
interface State { noise: (x: number, y: number, z?: number) => number; ripples: Ripple[]; lastX: number; lastY: number; lastT: number; lx: number; ly: number }

export const mount = createEngine<DotsSettings, State>({
  defaults: DEFAULTS,
  structural: ['seed'],
  stillTime: 2.5,
  setup(S, W, H) { return { noise: makeNoise(S.seed), ripples: [], lastX: -1e4, lastY: -1e4, lastT: 0, lx: W / 2, ly: H / 2 }; },
  frame(st, S, { ctx, W, H, t, dt, mouse, still, colors }) {
    const c0 = colors[0], c1 = colors[1] ?? colors[0];
    const T = t * S.speed, gap = 22 * S.spacing, max = gap * 0.42 * S.dotSize;
    const live = mouse.on && !still && S.mouse === 'on';

    // ripple: moving the mouse drops new ripples behind it
    if (S.mode === 'ripple') {
      if (live && Math.hypot(mouse.x - st.lastX, mouse.y - st.lastY) > 60 && t - st.lastT > 0.12) {
        st.ripples.push({ x: mouse.x, y: mouse.y, born: t }); st.lastX = mouse.x; st.lastY = mouse.y; st.lastT = t;
      }
      st.ripples = st.ripples.filter((r) => t - r.born < 3);
    }
    // spotlight: follows the cursor, or wanders when the mouse is away
    const sx = live ? mouse.x : W / 2 + Math.sin(T * 0.4) * W * 0.28, sy = live ? mouse.y : H / 2 + Math.sin(T * 0.55 + 1) * H * 0.22;
    st.lx += (sx - st.lx) * Math.min(1, dt * 6 || 1); st.ly += (sy - st.ly) * Math.min(1, dt * 6 || 1);

    const cols = Math.ceil(W / gap) + 1, rows = Math.ceil(H / gap) + 1;
    const ox = (W - (cols - 1) * gap) / 2, oy = (H - (rows - 1) * gap) / 2;
    const cx = W / 2, cy = H / 2, diag = Math.hypot(cx, cy);
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const x = ox + i * gap, y = oy + j * gap;
      let v = 0;
      if (S.mode === 'ripple') {
        // slow rings from the centre, plus the ripples you make
        const d = Math.hypot(x - cx, y - cy);
        v = 0.25 + 0.25 * Math.sin(d / (40 * S.scale) - T * 2);
        for (const r of st.ripples) {
          const age = t - r.born, front = age * 320 * S.speed, dist = Math.hypot(x - r.x, y - r.y);
          v += Math.exp(-((dist - front) ** 2) / 900) * (1 - age / 3) * 0.9;
        }
      } else if (S.mode === 'spotlight') {
        const d = Math.hypot(x - st.lx, y - st.ly), R = S.mouseRadius * S.scale * 1.2;
        v = 0.08 + Math.max(0, 1 - d / R) ** 1.6 * 0.92;
      } else if (S.mode === 'halftone') {
        // drifting clouds printed as halftone dots
        const sc = 0.004 / S.scale;
        v = st.noise(x * sc + T * 0.05, y * sc, T * 0.08);
        v = Math.min(1, Math.max(0, (v - 0.5) * 2.2 + 0.5));
        if (live) { const d = Math.hypot(x - mouse.x, y - mouse.y); if (d < S.mouseRadius) v = Math.min(1, v + (1 - d / S.mouseRadius) * 0.6); }
      } else {
        // a diagonal swell rolling across the grid
        const k = (x + y * 0.6) / (90 * S.scale);
        v = 0.5 + 0.5 * Math.sin(k - T * 1.6) * (0.6 + 0.4 * Math.sin(k * 0.27 + T * 0.4));
        if (live) { const d = Math.hypot(x - mouse.x, y - mouse.y); if (d < S.mouseRadius) v = Math.min(1, v + (1 - d / S.mouseRadius) * 0.5); }
      }
      v = Math.min(1, Math.max(0, v));
      // soft fade toward the edges
      const edge = S.fade > 0 ? Math.max(0, 1 - Math.max(0, Math.hypot(x - cx, y - cy) / diag - (1 - S.fade)) / Math.max(0.01, S.fade)) : 1;
      const size = max * (S.minSize + (1 - S.minSize) * v);
      const a = S.opacity * (0.25 + 0.75 * v) * edge;
      if (a < 0.02 || size < 0.3) continue;
      ctx.fillStyle = rgba(mix(c0, c1, Math.min(1, v * 0.6 + (x / W) * 0.4)), a);
      if (S.shape === 'square') ctx.fillRect(x - size, y - size, size * 2, size * 2);
      else { ctx.beginPath(); ctx.arc(x, y, size, 0, Math.PI * 2); ctx.fill(); }
    }
  },
});
