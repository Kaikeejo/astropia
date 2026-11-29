// Topography: contour-map lines that slowly shift and morph (contours, isobars, fingerprint ridges, rings).
import { createEngine, makeNoise, rgba, mix, COLORS_DEFAULT, type Ctrl } from '../runtime';

export interface TopoSettings {
  seed: number; colors: string[];
  mode: 'contours' | 'isobars' | 'fingerprint' | 'rings';
  levels: number; scale: number; detail: number;
  speed: number; lineWidth: number; opacity: number; fade: number;
  mouse: 'none' | 'hill'; mouseRadius: number;
}

export const DEFAULTS: TopoSettings = {
  seed: 7, colors: COLORS_DEFAULT, mode: 'contours',
  levels: 14, scale: 1, detail: 0.5,
  speed: 1, lineWidth: 1.2, opacity: 0.85, fade: 0.35,
  mouse: 'hill', mouseRadius: 180,
};

export const CONTROLS: Ctrl[] = [
  { group: 'Map' },
  { key: 'mode', label: 'Type', type: 'select', options: ['contours', 'isobars', 'fingerprint', 'rings'] },
  { key: 'seed', label: 'Seed', type: 'range', min: 1, max: 999, step: 1 },
  { key: 'levels', label: 'Lines', type: 'range', min: 3, max: 40, step: 1 },
  { key: 'scale', label: 'Scale', type: 'range', min: 0.3, max: 3, step: 0.05 },
  { key: 'detail', label: 'Detail', type: 'range', min: 0, max: 1, step: 0.01 },
  { group: 'Colour' },
  { key: 'colors', label: 'Colours', type: 'colors' },
  { key: 'lineWidth', label: 'Line width', type: 'range', min: 0.25, max: 4, step: 0.05 },
  { key: 'opacity', label: 'Opacity', type: 'range', min: 0.05, max: 1, step: 0.01 },
  { key: 'fade', label: 'Edge fade', type: 'range', min: 0, max: 1, step: 0.01 },
  { group: 'Motion' },
  { key: 'speed', label: 'Speed', type: 'range', min: 0, max: 4, step: 0.05 },
  { key: 'mouse', label: 'Mouse', type: 'select', options: ['none', 'hill'] },
  { key: 'mouseRadius', label: 'Mouse radius', type: 'range', min: 60, max: 400, step: 5 },
];

interface State { noise: (x: number, y: number, z?: number) => number; centres: [number, number, number][]; grid: Float32Array; gw: number; gh: number; res: number }

export const mount = createEngine<TopoSettings, State>({
  defaults: DEFAULTS,
  structural: ['seed'],
  stillTime: 3,
  setup(S, W, H, rnd) {
    const res = Math.max(6, Math.round(Math.max(W, H) / 150));
    const gw = Math.ceil(W / res) + 2, gh = Math.ceil(H / res) + 2;
    const centres = Array.from({ length: 3 }, () => [0.2 + rnd() * 0.6, 0.2 + rnd() * 0.6, rnd() * 6] as [number, number, number]);
    return { noise: makeNoise(S.seed), centres, grid: new Float32Array(gw * gh), gw, gh, res };
  },
  frame(st, S, { ctx, W, H, t, mouse, still, colors }) {
    const c0 = colors[0], c1 = colors[1] ?? colors[0];
    const { gw, gh, res, grid, noise } = st;
    const T = t * S.speed * 0.08;
    const sc = 0.0035 / S.scale;

    // 1. sample the height field on a grid (values roughly 0-1)
    for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) {
      const x = i * res, y = j * res;
      let v: number;
      if (S.mode === 'rings') {
        // rings spreading out from a few centres, wobbled by noise
        let d = 1e9;
        for (const [cx, cy] of st.centres) d = Math.min(d, Math.hypot(x - cx * W, y - cy * H));
        v = d * sc * 6 + (noise(x * sc, y * sc, 3) - 0.5) * 2 * S.detail - T * 2;
        v = v - Math.floor(v); // repeat: each ring is one level
      } else if (S.mode === 'fingerprint') {
        const cx = st.centres[0][0] * W, cy = st.centres[0][1] * H;
        const r = Math.hypot(x - cx, y - cy) * sc;
        const a = noise(x * sc * 0.9, y * sc * 0.9, T) * 10;
        v = 0.5 + 0.5 * Math.sin(r * 26 + a + T * 3);
      } else {
        const z = S.mode === 'isobars' ? T * 0.5 : T;
        const f = S.mode === 'isobars' ? sc * 0.7 : sc;
        v = noise(x * f, y * f, z);
        if (S.detail > 0) v = v * (1 - S.detail * 0.35) + noise(x * f * 3.1 + 17, y * f * 3.1, z * 1.3) * S.detail * 0.35;
        v = (v - 0.5) * 1.9 + 0.5; // spread the values so the lines use the whole range
      }
      if (S.mouse === 'hill' && mouse.on && !still) {
        const d = Math.hypot(x - mouse.x, y - mouse.y);
        if (d < S.mouseRadius) v += (1 - d / S.mouseRadius) ** 2 * 0.25;
      }
      grid[j * gw + i] = v;
    }

    // 2. trace each level with marching squares, one path per level
    const L = S.mode === 'fingerprint' ? Math.min(S.levels, 3) : S.mode === 'rings' ? Math.max(1, Math.round(S.levels / 6)) : S.levels;
    ctx.lineWidth = S.lineWidth * (S.mode === 'isobars' ? 1.4 : 1); ctx.lineJoin = 'round';
    for (let l = 0; l < L; l++) {
      const iso = S.mode === 'fingerprint' ? 0.5 + (l - (L - 1) / 2) * 0.25 : S.mode === 'rings' ? (l + 0.5) / L : 0.12 + (l + 0.5) / L * 0.76;
      const path = new Path2D();
      for (let j = 0; j < gh - 1; j++) for (let i = 0; i < gw - 1; i++) {
        const a = grid[j * gw + i], b = grid[j * gw + i + 1], c = grid[(j + 1) * gw + i + 1], d = grid[(j + 1) * gw + i];
        const k = (a > iso ? 8 : 0) | (b > iso ? 4 : 0) | (c > iso ? 2 : 0) | (d > iso ? 1 : 0);
        if (k === 0 || k === 15) continue;
        // skip the jump where the repeating ring value wraps from 1 back to 0
        if (S.mode === 'rings' && Math.max(a, b, c, d) - Math.min(a, b, c, d) > 0.5) continue;
        const x = i * res, y = j * res;
        const top = (): [number, number] => [x + res * ((iso - a) / (b - a)), y];
        const right = (): [number, number] => [x + res, y + res * ((iso - b) / (c - b))];
        const bottom = (): [number, number] => [x + res * ((iso - d) / (c - d)), y + res];
        const left = (): [number, number] => [x, y + res * ((iso - a) / (d - a))];
        const segs: [[number, number], [number, number]][] = [];
        switch (k) {
          case 1: case 14: segs.push([left(), bottom()]); break;
          case 2: case 13: segs.push([bottom(), right()]); break;
          case 3: case 12: segs.push([left(), right()]); break;
          case 4: case 11: segs.push([top(), right()]); break;
          case 5: segs.push([left(), top()], [bottom(), right()]); break;
          case 6: case 9: segs.push([top(), bottom()]); break;
          case 7: case 8: segs.push([left(), top()]); break;
          case 10: segs.push([top(), right()], [left(), bottom()]); break;
        }
        for (const [p, q] of segs) { path.moveTo(p[0], p[1]); path.lineTo(q[0], q[1]); }
      }
      const u = L > 1 ? l / (L - 1) : 0.5;
      // every fifth contour a little stronger, like a real map
      const major = S.mode === 'contours' && l % 5 === 2;
      ctx.strokeStyle = rgba(mix(c0, c1, u), S.opacity * (major ? 1 : 0.7));
      ctx.lineWidth = S.lineWidth * (major ? 1.6 : 1) * (S.mode === 'isobars' ? 1.4 : 1);
      ctx.stroke(path);
    }

    // 3. soft fade toward the edges (erase, so the page shows through)
    if (S.fade > 0) {
      const r = Math.hypot(W, H) / 2;
      const g = ctx.createRadialGradient(W / 2, H / 2, r * (1 - S.fade) * 0.6, W / 2, H / 2, r);
      g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,1)');
      ctx.globalCompositeOperation = 'destination-out'; ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      ctx.globalCompositeOperation = 'source-over';
    }
  },
});
