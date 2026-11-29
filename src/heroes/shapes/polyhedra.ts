// Wireframe polyhedra: one big rotating solid, nested solids, or a field of small floating shapes.
// Thin solid lines with dots on the corners; lines nearer the viewer are brighter.
import { createEngine, rgba, mix, COLORS_DEFAULT, type Ctrl } from '../runtime';

type Shape = 'tetrahedron' | 'cube' | 'octahedron' | 'icosahedron' | 'dodecahedron';
const SHAPES: Shape[] = ['tetrahedron', 'cube', 'octahedron', 'icosahedron', 'dodecahedron'];

export interface PolyhedraSettings {
  seed: number; colors: string[];
  mode: 'single' | 'nested' | 'float';
  shape: Shape | 'mixed';
  count: number; size: number; focusX: number;
  lineWidth: number; dotSize: number; opacity: number;
  speed: number; depth: number;
  mouse: 'none' | 'on';
}

export const DEFAULTS: PolyhedraSettings = {
  seed: 7, colors: COLORS_DEFAULT, mode: 'single', shape: 'icosahedron',
  count: 4, size: 1, focusX: 0.5,
  lineWidth: 1.4, dotSize: 2.4, opacity: 0.9,
  speed: 1, depth: 0.7,
  mouse: 'on',
};

export const CONTROLS: Ctrl[] = [
  { group: 'Shapes' },
  { key: 'mode', label: 'Type', type: 'select', options: ['single', 'nested', 'float'] },
  { key: 'shape', label: 'Shape', type: 'select', options: [...SHAPES, 'mixed'] },
  { key: 'seed', label: 'Seed', type: 'range', min: 1, max: 999, step: 1 },
  { key: 'count', label: 'Amount', type: 'range', min: 1, max: 60, step: 1 },
  { key: 'size', label: 'Size', type: 'range', min: 0.3, max: 2, step: 0.01 },
  { key: 'focusX', label: 'Position', type: 'range', min: 0, max: 1, step: 0.01 },
  { group: 'Color' },
  { key: 'colors', label: 'Colors', type: 'colors' },
  { key: 'lineWidth', label: 'Line width', type: 'range', min: 0.3, max: 4, step: 0.05 },
  { key: 'dotSize', label: 'Corner dots', type: 'range', min: 0, max: 6, step: 0.1 },
  { key: 'opacity', label: 'Opacity', type: 'range', min: 0.1, max: 1, step: 0.01 },
  { key: 'depth', label: 'Depth fade', type: 'range', min: 0, max: 1, step: 0.01 },
  { group: 'Motion' },
  { key: 'speed', label: 'Speed', type: 'range', min: 0, max: 3, step: 0.05 },
  { key: 'mouse', label: 'Mouse', type: 'select', options: ['none', 'on'] },
];

type V3 = [number, number, number];
interface Mesh { v: V3[]; e: [number, number][] }

const PHI = (1 + Math.sqrt(5)) / 2;
function rawVerts(s: Shape): V3[] {
  const out: V3[] = [];
  if (s === 'tetrahedron') return [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]];
  if (s === 'octahedron') return [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
  if (s === 'cube' || s === 'dodecahedron') for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) out.push([x, y, z]);
  if (s === 'icosahedron') for (const a of [-1, 1]) for (const b of [-PHI, PHI]) out.push([0, a, b], [a, b, 0], [b, 0, a]);
  if (s === 'dodecahedron') for (const a of [-1 / PHI, 1 / PHI]) for (const b of [-PHI, PHI]) out.push([0, a, b], [a, b, 0], [b, 0, a]);
  return out;
}
const MESHES = new Map<Shape, Mesh>();
function mesh(s: Shape): Mesh {
  let m = MESHES.get(s);
  if (m) return m;
  const v = rawVerts(s).map((p) => { const l = Math.hypot(...p); return p.map((c) => c / l) as V3; });
  // edges join the closest pairs of corners
  let min = Infinity;
  for (let i = 0; i < v.length; i++) for (let j = i + 1; j < v.length; j++) min = Math.min(min, Math.hypot(v[i][0] - v[j][0], v[i][1] - v[j][1], v[i][2] - v[j][2]));
  const e: [number, number][] = [];
  for (let i = 0; i < v.length; i++) for (let j = i + 1; j < v.length; j++)
    if (Math.hypot(v[i][0] - v[j][0], v[i][1] - v[j][1], v[i][2] - v[j][2]) < min * 1.01) e.push([i, j]);
  m = { v, e };
  MESHES.set(s, m);
  return m;
}

interface Body { shape: Shape; x: number; y: number; z: number; r: number; ax: number; ay: number; az: number; sx: number; sy: number; sz: number; vy: number; c: number }
interface State { bodies: Body[]; tx: number; ty: number }

export const mount = createEngine<PolyhedraSettings, State>({
  defaults: DEFAULTS,
  structural: ['seed', 'mode', 'shape', 'count'],
  stillTime: 4,
  setup(S, W, H, rnd) {
    const pick = (): Shape => (S.shape === 'mixed' ? SHAPES[Math.floor(rnd() * SHAPES.length)] : S.shape);
    const bodies: Body[] = [];
    const n = S.mode === 'single' ? 1 : S.mode === 'nested' ? Math.max(2, Math.min(8, S.count)) : Math.max(1, S.count);
    for (let i = 0; i < n; i++) {
      const sh = S.mode === 'nested' && S.shape === 'mixed' ? SHAPES[(i + Math.floor(rnd() * 5)) % SHAPES.length] : pick();
      const dir = i % 2 ? -1 : 1;
      bodies.push({
        shape: sh, x: rnd(), y: rnd(), z: rnd(), r: S.mode === 'nested' ? 1 - i / n * 0.75 : 1,
        ax: rnd() * 6, ay: rnd() * 6, az: rnd() * 6,
        sx: (0.15 + rnd() * 0.25) * dir, sy: (0.2 + rnd() * 0.3) * dir, sz: (rnd() - 0.5) * 0.2,
        vy: 0.01 + rnd() * 0.02, c: rnd(),
      });
    }
    return { bodies, tx: 0, ty: 0 };
  },
  frame(st, S, { ctx, W, H, t, dt, mouse, still, colors }) {
    const c0 = colors[0], c1 = colors[1] ?? colors[0];
    const T = t * S.speed, live = mouse.on && !still && S.mouse === 'on';
    // mouse tilts the shapes (smoothed)
    const tx = live ? (mouse.y / H - 0.5) * 1.6 : 0, ty = live ? (mouse.x / W - 0.5) * 1.6 : 0;
    const k = Math.min(1, (dt || 1) * 3);
    st.tx += (tx - st.tx) * k; st.ty += (ty - st.ty) * k;
    ctx.lineCap = 'round';
    const base = Math.min(W, H);

    for (const b of st.bodies) {
      let cx: number, cy: number, R: number, alpha = 1;
      if (S.mode === 'float') {
        // slow upward drift that wraps; nearer shapes are bigger and brighter
        const depth = 0.35 + b.z * 0.65;
        R = base * 0.05 * S.size * depth * 1.6;
        cx = b.x * W + Math.sin(T * 0.3 + b.c * 9) * 20;
        const span = H + R * 4;
        cy = ((b.y * span - T * b.vy * span * 0.6) % span + span) % span - R * 2;
        alpha = 0.35 + depth * 0.65;
        if (live) { const dx = cx - mouse.x, dy = cy - mouse.y, d = Math.hypot(dx, dy); if (d < 160) { const p = (1 - d / 160) ** 2 * 40; cx += (dx / (d || 1)) * p; cy += (dy / (d || 1)) * p; } }
      } else {
        cx = W * S.focusX; cy = H * 0.5;
        R = base * 0.32 * S.size * b.r;
      }
      const ax = b.ax + T * b.sx + st.tx, ay = b.ay + T * b.sy + st.ty, az = b.az + T * b.sz;
      const ca = Math.cos(ax), sa = Math.sin(ax), cb = Math.cos(ay), sb = Math.sin(ay), cc = Math.cos(az), sc = Math.sin(az);
      const m = mesh(b.shape);
      const P = m.v.map(([x, y, z]) => {
        // rotate Z, then X, then Y
        let x1 = x * cc - y * sc, y1 = x * sc + y * cc, z1 = z;
        const y2 = y1 * ca - z1 * sa, z2 = y1 * sa + z1 * ca; y1 = y2; z1 = z2;
        const x3 = x1 * cb + z1 * sb, z3 = -x1 * sb + z1 * cb; x1 = x3; z1 = z3;
        const f = 3.2 / (3.2 + z1);
        return [cx + x1 * R * f, cy + y1 * R * f, z1] as V3;
      });
      const tone = S.mode === 'nested' ? b.r : b.c;
      ctx.lineWidth = S.lineWidth;
      for (const [i, j] of m.e) {
        const a = P[i], c = P[j], z = (a[2] + c[2]) / 2; // -1 front .. 1 back
        const vis = 1 - S.depth * (z + 1) / 2 * 0.85;
        const mixT = Math.min(1, Math.max(0, ((a[0] + c[0]) / 2 - (cx - R)) / (2 * R || 1) * 0.85 + tone * 0.15));
        ctx.strokeStyle = rgba(mix(c0, c1, mixT), S.opacity * vis * alpha);
        ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(c[0], c[1]); ctx.stroke();
      }
      if (S.dotSize > 0) for (const p of P) {
        const vis = 1 - S.depth * (p[2] + 1) / 2 * 0.85;
        ctx.fillStyle = rgba(mix(c0, c1, Math.min(1, Math.max(0, (p[0] - (cx - R)) / (2 * R || 1)))), S.opacity * vis * alpha);
        ctx.beginPath(); ctx.arc(p[0], p[1], S.dotSize * (S.mode === 'float' ? 0.6 : 1), 0, Math.PI * 2); ctx.fill();
      }
    }
  },
});
