// Tilings: a shimmering low-poly mesh, a hexagon grid, flipping Truchet arcs, or squares that turn to face the mouse.
import { createEngine, makeNoise, rgba, mix, COLORS_DEFAULT, type Ctrl } from '../runtime';

export interface TilesSettings {
  seed: number; colors: string[];
  mode: 'lowpoly' | 'hexagons' | 'truchet' | 'squares';
  cell: number; gap: number;
  lineWidth: number; fill: number; opacity: number; fade: number;
  speed: number; scale: number;
  mouse: 'none' | 'on'; mouseRadius: number;
}

export const DEFAULTS: TilesSettings = {
  seed: 7, colors: COLORS_DEFAULT, mode: 'lowpoly',
  cell: 1, gap: 0.12,
  lineWidth: 1, fill: 0.5, opacity: 0.85, fade: 0.4,
  speed: 1, scale: 1,
  mouse: 'on', mouseRadius: 220,
};

export const CONTROLS: Ctrl[] = [
  { group: 'Tiles' },
  { key: 'mode', label: 'Type', type: 'select', options: ['lowpoly', 'hexagons', 'truchet', 'squares'] },
  { key: 'seed', label: 'Seed', type: 'range', min: 1, max: 999, step: 1 },
  { key: 'cell', label: 'Tile size', type: 'range', min: 0.4, max: 3, step: 0.05 },
  { key: 'gap', label: 'Gap', type: 'range', min: 0, max: 0.5, step: 0.01 },
  { group: 'Color' },
  { key: 'colors', label: 'Colors', type: 'colors' },
  { key: 'lineWidth', label: 'Line width', type: 'range', min: 0, max: 4, step: 0.05 },
  { key: 'fill', label: 'Fill', type: 'range', min: 0, max: 1, step: 0.01 },
  { key: 'opacity', label: 'Opacity', type: 'range', min: 0.1, max: 1, step: 0.01 },
  { key: 'fade', label: 'Edge fade', type: 'range', min: 0, max: 1, step: 0.01 },
  { group: 'Motion' },
  { key: 'speed', label: 'Speed', type: 'range', min: 0, max: 3, step: 0.05 },
  { key: 'scale', label: 'Pattern size', type: 'range', min: 0.3, max: 3, step: 0.05 },
  { key: 'mouse', label: 'Mouse', type: 'select', options: ['none', 'on'] },
  { key: 'mouseRadius', label: 'Mouse radius', type: 'range', min: 60, max: 500, step: 5 },
];

interface State {
  noise: (x: number, y: number, z?: number) => number;
  jit: Float32Array; flip: Float32Array; turn: Float32Array; diag: Uint8Array;
  lx: number; ly: number;
}
const TAU = Math.PI * 2;
const N = 4096;

export const mount = createEngine<TilesSettings, State>({
  defaults: DEFAULTS,
  structural: ['seed'],
  stillTime: 3,
  setup(S, W, H, rnd) {
    const jit = new Float32Array(N * 2), flip = new Float32Array(N), turn = new Float32Array(N), diag = new Uint8Array(N);
    for (let i = 0; i < N; i++) { jit[i * 2] = rnd(); jit[i * 2 + 1] = rnd(); flip[i] = rnd() < 0.5 ? 0 : 1; turn[i] = flip[i]; diag[i] = rnd() < 0.5 ? 0 : 1; }
    return { noise: makeNoise(S.seed), jit, flip, turn, diag, lx: W / 2, ly: H / 2 };
  },
  frame(st, S, { ctx, W, H, t, dt, mouse, still, colors }) {
    const c0 = colors[0], c1 = colors[1] ?? colors[0];
    const T = t * S.speed, live = mouse.on && !still && S.mouse === 'on';
    const cx = W / 2, cy = H / 2, diag = Math.hypot(cx, cy);
    // a point that follows the mouse, or wanders when it's away
    const sx = live ? mouse.x : cx + Math.sin(T * 0.35) * W * 0.3, sy = live ? mouse.y : cy + Math.sin(T * 0.5 + 1) * H * 0.25;
    const k = Math.min(1, (dt || 1) * 5);
    st.lx += (sx - st.lx) * k; st.ly += (sy - st.ly) * k;
    const near = (x: number, y: number) => (live ? Math.max(0, 1 - Math.hypot(x - mouse.x, y - mouse.y) / S.mouseRadius) : 0);
    const edge = (x: number, y: number) => (S.fade > 0 ? Math.max(0, Math.min(1, (1 - Math.hypot(x - cx, y - cy) / diag) / S.fade)) : 1);
    const field = (x: number, y: number) => { const sc = 0.0035 / S.scale; return Math.min(1, Math.max(0, (st.noise(x * sc, y * sc, T * 0.12) - 0.5) * 2 + 0.5)); };
    const tone = (x: number, v: number) => mix(c0, c1, Math.min(1, Math.max(0, (x / W) * 0.7 + v * 0.3)));
    ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.lineWidth = S.lineWidth;

    if (S.mode === 'lowpoly') {
      // jittered grid points that drift, split into triangles shaded by a moving light
      const g = 90 * S.cell, cols = Math.ceil(W / g) + 2, rows = Math.ceil(H / g) + 2;
      const px = new Float32Array(cols * rows), py = new Float32Array(cols * rows);
      for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
        const id = (j * cols + i) % N, q = j * cols + i;
        const ph = st.jit[id * 2] * TAU;
        px[q] = (i - 1) * g + (st.jit[id * 2] - 0.5) * g * 0.7 + Math.sin(T * 0.5 + ph) * g * 0.08;
        py[q] = (j - 1) * g + (st.jit[id * 2 + 1] - 0.5) * g * 0.7 + Math.cos(T * 0.4 + ph) * g * 0.08;
      }
      const tri = (a: number, b: number, c: number) => {
        const mx = (px[a] + px[b] + px[c]) / 3, my = (py[a] + py[b] + py[c]) / 3;
        const light = Math.max(0, 1 - Math.hypot(mx - st.lx, my - st.ly) / (Math.max(W, H) * 0.55 * S.scale));
        const v = Math.min(1, field(mx, my) * 0.55 + light * 0.6 + near(mx, my) * 0.5);
        const e = edge(mx, my), rgb = tone(mx, v);
        ctx.beginPath(); ctx.moveTo(px[a], py[a]); ctx.lineTo(px[b], py[b]); ctx.lineTo(px[c], py[c]); ctx.closePath();
        if (S.fill > 0) { ctx.fillStyle = rgba(rgb, S.opacity * S.fill * (0.08 + v * 0.62) * e); ctx.fill(); }
        if (S.lineWidth > 0) { ctx.strokeStyle = rgba(rgb, S.opacity * (0.12 + v * 0.5) * e); ctx.stroke(); }
      };
      for (let j = 0; j < rows - 1; j++) for (let i = 0; i < cols - 1; i++) {
        const a = j * cols + i, b = a + 1, c = a + cols, d = c + 1;
        if (st.diag[a % N]) { tri(a, b, d); tri(a, d, c); } else { tri(a, b, c); tri(b, d, c); }
      }
    } else if (S.mode === 'hexagons') {
      // hexagons that light up as a soft wave and around the mouse
      const r = 34 * S.cell, w = Math.sqrt(3) * r, h = r * 1.5;
      const cols = Math.ceil(W / w) + 2, rows = Math.ceil(H / h) + 2, ri = r * (1 - S.gap);
      for (let j = -1; j < rows; j++) for (let i = -1; i < cols; i++) {
        const x = i * w + (j & 1 ? w / 2 : 0), y = j * h;
        const wave = 0.5 + 0.5 * Math.sin((x * 0.6 + y) / (120 * S.scale) - T * 1.2);
        const v = Math.min(1, field(x, y) * 0.5 + wave * 0.35 + near(x, y) * 0.8);
        const e = edge(x, y), rgb = tone(x, v);
        ctx.beginPath();
        for (let s = 0; s < 6; s++) { const th = Math.PI / 6 + (s / 6) * TAU; const X = x + Math.cos(th) * ri, Y = y + Math.sin(th) * ri; s ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y); }
        ctx.closePath();
        if (S.fill > 0) { ctx.fillStyle = rgba(rgb, S.opacity * S.fill * v ** 1.5 * 0.8 * e); ctx.fill(); }
        if (S.lineWidth > 0) { ctx.strokeStyle = rgba(rgb, S.opacity * (0.15 + v * 0.55) * e); ctx.stroke(); }
      }
    } else if (S.mode === 'truchet') {
      // quarter-circle tiles that flip now and then (and when the mouse passes)
      const g = 46 * S.cell, cols = Math.ceil(W / g) + 1, rows = Math.ceil(H / g) + 1;
      const ox = (W - cols * g) / 2, oy = (H - rows * g) / 2;
      ctx.lineWidth = Math.max(0.5, S.lineWidth * 1.6);
      for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
        const id = (j * cols + i) % N, x = ox + i * g, y = oy + j * g;
        // a slow wave of flips crosses the grid; the mouse flips tiles too
        const due = Math.floor(T * 0.25 + st.jit[id * 2] * 0.8 + (i + j) * 0.03);
        let target = (st.flip[id] + due) % 2;
        if (near(x + g / 2, y + g / 2) > 0.3) target = 1 - ((st.flip[id] + due) % 2);
        if (still) st.turn[id] = target; else st.turn[id] += (target - st.turn[id]) * Math.min(1, (dt || 0) * 6);
        const v = Math.min(1, field(x, y) * 0.7 + near(x + g / 2, y + g / 2) * 0.6);
        ctx.strokeStyle = rgba(tone(x, v), S.opacity * (0.3 + v * 0.7) * edge(x + g / 2, y + g / 2));
        ctx.save(); ctx.translate(x + g / 2, y + g / 2); ctx.rotate(st.turn[id] * Math.PI / 2);
        ctx.beginPath(); ctx.arc(-g / 2, -g / 2, g / 2, 0, Math.PI / 2); ctx.stroke();
        ctx.beginPath(); ctx.arc(g / 2, g / 2, g / 2, Math.PI, Math.PI * 1.5); ctx.stroke();
        ctx.restore();
      }
    } else {
      // squares that turn to face the light point and grow near it
      const g = 40 * S.cell, cols = Math.ceil(W / g) + 1, rows = Math.ceil(H / g) + 1;
      const ox = (W - (cols - 1) * g) / 2, oy = (H - (rows - 1) * g) / 2;
      const reach = Math.max(W, H) * 0.5 * S.scale;
      for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
        const x = ox + i * g, y = oy + j * g;
        const d = Math.hypot(x - st.lx, y - st.ly), p = Math.max(0, 1 - d / reach);
        const ang = Math.atan2(y - st.ly, x - st.lx);
        const s = g * (1 - S.gap) * (0.2 + 0.3 * p ** 1.5) ;
        const e = edge(x, y), rgb = tone(x, p);
        ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
        if (S.fill > 0) { ctx.fillStyle = rgba(rgb, S.opacity * S.fill * (0.1 + p * 0.7) * e); ctx.fillRect(-s, -s, s * 2, s * 2); }
        if (S.lineWidth > 0) { ctx.strokeStyle = rgba(rgb, S.opacity * (0.2 + p * 0.7) * e); ctx.strokeRect(-s, -s, s * 2, s * 2); }
        ctx.restore();
      }
    }
  },
});
