// Line geometry: spirographs, Lissajous ribbons, rose curves, the flower of life and a polygon tunnel.
// Everything is thin solid lines that slowly morph and turn; the mouse nudges each one.
import { createEngine, rgba, mix, COLORS_DEFAULT, type Ctrl } from '../runtime';

export interface GeometrySettings {
  seed: number; colors: string[];
  mode: 'spirograph' | 'lissajous' | 'rose' | 'flower' | 'tunnel';
  layers: number; complexity: number; sides: number;
  size: number; focusX: number;
  lineWidth: number; opacity: number;
  speed: number; twist: number;
  mouse: 'none' | 'on';
}

export const DEFAULTS: GeometrySettings = {
  seed: 7, colors: COLORS_DEFAULT, mode: 'spirograph',
  layers: 6, complexity: 5, sides: 6,
  size: 1, focusX: 0.5,
  lineWidth: 1, opacity: 0.8,
  speed: 1, twist: 0.5,
  mouse: 'on',
};

export const CONTROLS: Ctrl[] = [
  { group: 'Shape' },
  { key: 'mode', label: 'Type', type: 'select', options: ['spirograph', 'lissajous', 'rose', 'flower', 'tunnel'] },
  { key: 'layers', label: 'Layers', type: 'range', min: 1, max: 40, step: 1 },
  { key: 'complexity', label: 'Complexity', type: 'range', min: 2, max: 12, step: 1 },
  { key: 'sides', label: 'Sides (tunnel)', type: 'range', min: 3, max: 12, step: 1 },
  { key: 'size', label: 'Size', type: 'range', min: 0.3, max: 2, step: 0.01 },
  { key: 'focusX', label: 'Position', type: 'range', min: 0, max: 1, step: 0.01 },
  { group: 'Color' },
  { key: 'colors', label: 'Colors', type: 'colors' },
  { key: 'lineWidth', label: 'Line width', type: 'range', min: 0.3, max: 4, step: 0.05 },
  { key: 'opacity', label: 'Opacity', type: 'range', min: 0.1, max: 1, step: 0.01 },
  { group: 'Motion' },
  { key: 'speed', label: 'Speed', type: 'range', min: 0, max: 3, step: 0.05 },
  { key: 'twist', label: 'Twist', type: 'range', min: 0, max: 2, step: 0.01 },
  { key: 'mouse', label: 'Mouse', type: 'select', options: ['none', 'on'] },
];

interface State { mx: number; my: number }
const TAU = Math.PI * 2;

export const mount = createEngine<GeometrySettings, State>({
  defaults: DEFAULTS,
  structural: ['seed'],
  stillTime: 6,
  setup() { return { mx: 0, my: 0 }; },
  frame(st, S, { ctx, W, H, t, dt, mouse, still, colors }) {
    const c0 = colors[0], c1 = colors[1] ?? colors[0];
    const T = t * S.speed, live = mouse.on && !still && S.mouse === 'on';
    // mouse offset from the centre, -1..1, smoothed
    const k = Math.min(1, (dt || 1) * 3);
    st.mx += ((live ? (mouse.x / W - 0.5) * 2 : 0) - st.mx) * k;
    st.my += ((live ? (mouse.y / H - 0.5) * 2 : 0) - st.my) * k;
    const cx = W * S.focusX, cy = H / 2, R = Math.min(W, H) * 0.36 * S.size;
    const L = Math.max(1, Math.round(S.layers)), n = Math.max(2, Math.round(S.complexity));
    ctx.lineWidth = S.lineWidth; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    const col = (u: number, a: number) => rgba(mix(c0, c1, Math.min(1, Math.max(0, u))), S.opacity * a);
    // draws a closed curve from a function of 0..1
    const curve = (f: (u: number) => [number, number], steps: number) => {
      ctx.beginPath();
      for (let i = 0; i <= steps; i++) { const [x, y] = f(i / steps); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
      ctx.stroke();
    };

    if (S.mode === 'spirograph') {
      // z(t) = e^(it) + a·e^(-i·n·t) + b·e^(i·(n+2)·t): n-fold rosettes that breathe
      for (let l = 0; l < L; l++) {
        const u = L === 1 ? 0.5 : l / (L - 1);
        const a = 0.35 + 0.25 * Math.sin(T * 0.25 + u * 2.4) + st.mx * 0.15;
        const b = 0.12 * Math.sin(T * 0.18 + u * 3.1) + st.my * 0.08;
        const rot = T * 0.08 * (l % 2 ? -1 : 1) + u * S.twist;
        const s = R / (1 + Math.abs(a) + Math.abs(b));
        ctx.strokeStyle = col(u, 0.35 + 0.65 * (1 - u * 0.5));
        curve((p) => {
          const th = p * TAU;
          const x = Math.cos(th) + a * Math.cos(-n * th) + b * Math.cos((n + 2) * th);
          const y = Math.sin(th) + a * Math.sin(-n * th) + b * Math.sin((n + 2) * th);
          return [cx + (x * Math.cos(rot) - y * Math.sin(rot)) * s, cy + (x * Math.sin(rot) + y * Math.cos(rot)) * s];
        }, 900);
      }
    } else if (S.mode === 'lissajous') {
      // a ribbon of Lissajous curves with frequencies n : n+1, phase drifting
      const fa = n, fb = n + 1;
      for (let l = 0; l < L; l++) {
        const u = L === 1 ? 0.5 : l / (L - 1);
        const ph = 2 + T * 0.05 + u * 0.25 * S.twist + st.mx * 0.6;
        ctx.strokeStyle = col(u, 0.25 + 0.75 * Math.sin(u * Math.PI));
        curve((p) => {
          const th = p * TAU;
          return [cx + Math.sin(fa * th + ph) * R * 1.5, cy + Math.sin(fb * th + st.my * 0.5) * R * 0.95];
        }, 1400);
      }
    } else if (S.mode === 'rose') {
      // rose curves r = cos(k·θ) with k = n/d, layered and counter-rotating
      for (let l = 0; l < L; l++) {
        const u = L === 1 ? 0.5 : l / (L - 1);
        const d = 1 + (l % 3), kk = n / d;
        const scale = R * (1 - u * 0.55) * (1 + 0.04 * Math.sin(T * 0.6 + l));
        const rot = T * 0.1 * (l % 2 ? -1 : 1) + u * S.twist + st.mx * 0.4;
        ctx.strokeStyle = col(u, 0.4 + 0.6 * (1 - u));
        curve((p) => {
          const th = p * TAU * d, r = Math.cos(kk * th) * scale;
          return [cx + Math.cos(th + rot) * r, cy + Math.sin(th + rot) * r];
        }, 400 * d);
      }
    } else if (S.mode === 'flower') {
      // flower of life: overlapping circles on a hex lattice, breathing and slowly turning
      const rings = Math.max(1, Math.min(6, Math.round(n / 2)));
      const r = R / (rings + 1) * (1 + 0.05 * Math.sin(T * 0.5));
      const rot = T * 0.05 + st.mx * 0.3;
      const mxp = live ? mouse.x : -1e4, myp = live ? mouse.y : -1e4;
      for (let a = -rings; a <= rings; a++) for (let b = -rings; b <= rings; b++) {
        if (Math.abs(a + b) > rings) continue;
        const lx = (a + b / 2) * r, ly = (b * Math.sqrt(3) / 2) * r;
        const x = cx + lx * Math.cos(rot) - ly * Math.sin(rot), y = cy + lx * Math.sin(rot) + ly * Math.cos(rot);
        const ring = Math.max(Math.abs(a), Math.abs(b), Math.abs(a + b)) / rings;
        const pulse = 0.5 + 0.5 * Math.sin(T * 1.2 - ring * 3);
        const near = Math.max(0, 1 - Math.hypot(x - mxp, y - myp) / (r * 2.5));
        ctx.strokeStyle = col((x - cx + R) / (2 * R), 0.3 + 0.4 * pulse + 0.3 * near);
        ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke();
      }
      ctx.strokeStyle = col(0.5, 0.7);
      ctx.beginPath(); ctx.arc(cx, cy, r * (rings + 1), 0, TAU); ctx.stroke();
    } else {
      // polygon tunnel: rings fly toward you, each turned a little more than the last
      const N = Math.max(8, L * 4), sides = Math.max(3, Math.round(S.sides));
      const minR = R * 0.04, maxR = Math.hypot(W, H) * 0.75;
      for (let i = 0; i < N; i++) {
        const z = ((i / N + T * 0.06) % 1 + 1) % 1;
        const r = minR * Math.pow(maxR / minR, z);
        const rot = z * S.twist * 4 + T * 0.15;
        // the vanishing point leans away from the mouse
        const px = cx - st.mx * W * 0.12 * (1 - z), py = cy - st.my * H * 0.12 * (1 - z);
        const a = Math.min(1, z * 4) * Math.min(1, (1 - z) * 3);
        ctx.strokeStyle = col(z, a);
        ctx.beginPath();
        for (let s = 0; s <= sides; s++) { const th = rot + (s / sides) * TAU; const x = px + Math.cos(th) * r, y = py + Math.sin(th) * r; s ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
        ctx.stroke();
      }
    }
  },
});
