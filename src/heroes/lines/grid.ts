// Grid: a retro perspective floor scrolling to the horizon, a grid tunnel, a warped grid and a blueprint.
import { createEngine, makeNoise, rgba, mix, COLORS_DEFAULT, type Ctrl } from '../runtime';

export interface GridSettings {
  seed: number; colors: string[];
  mode: 'synthwave' | 'floor' | 'tunnel' | 'warped' | 'blueprint';
  cell: number; horizon: number; depth: number; sun: number;
  warp: number; lineWidth: number; opacity: number; fade: number;
  speed: number; mouse: 'none' | 'dent'; mouseRadius: number;
}

export const DEFAULTS: GridSettings = {
  seed: 7, colors: COLORS_DEFAULT, mode: 'synthwave',
  cell: 1, horizon: 0.5, depth: 1, sun: 1,
  warp: 1, lineWidth: 1, opacity: 0.7, fade: 0.8,
  speed: 1, mouse: 'dent', mouseRadius: 200,
};

export const CONTROLS: Ctrl[] = [
  { group: 'Grid' },
  { key: 'mode', label: 'Type', type: 'select', options: ['synthwave', 'floor', 'tunnel', 'warped', 'blueprint'] },
  { key: 'seed', label: 'Seed', type: 'range', min: 1, max: 999, step: 1 },
  { key: 'cell', label: 'Cell size', type: 'range', min: 0.3, max: 3, step: 0.05 },
  { key: 'horizon', label: 'Horizon', type: 'range', min: 0.1, max: 0.9, step: 0.01 },
  { key: 'depth', label: 'Depth', type: 'range', min: 0.3, max: 3, step: 0.05 },
  { key: 'sun', label: 'Sun', type: 'range', min: 0, max: 2, step: 0.05 },
  { key: 'warp', label: 'Warp', type: 'range', min: 0, max: 3, step: 0.05 },
  { group: 'Colour' },
  { key: 'colors', label: 'Colours', type: 'colors' },
  { key: 'lineWidth', label: 'Line width', type: 'range', min: 0.25, max: 4, step: 0.05 },
  { key: 'opacity', label: 'Opacity', type: 'range', min: 0.05, max: 1, step: 0.01 },
  { key: 'fade', label: 'Fade', type: 'range', min: 0, max: 1, step: 0.01 },
  { group: 'Motion' },
  { key: 'speed', label: 'Speed', type: 'range', min: -3, max: 3, step: 0.05 },
  { key: 'mouse', label: 'Mouse', type: 'select', options: ['none', 'dent'] },
  { key: 'mouseRadius', label: 'Mouse radius', type: 'range', min: 60, max: 500, step: 5 },
];

interface State { noise: (x: number, y: number, z?: number) => number }

export const mount = createEngine<GridSettings, State>({
  defaults: DEFAULTS,
  structural: ['seed'],
  stillTime: 2,
  setup(S) { return { noise: makeNoise(S.seed) }; },
  frame(st, S, { ctx, W, H, t, mouse, still, colors }) {
    const c0 = colors[0], c1 = colors[1] ?? colors[0];
    const T = t * S.speed;
    ctx.lineWidth = S.lineWidth; ctx.lineCap = 'round';

    if (S.mode === 'synthwave' || S.mode === 'floor') {
      const hy = S.horizon * H, cx = W / 2;
      // sun: a solid disc sitting on the horizon, cut by gaps that get wider toward the bottom
      if (S.mode === 'synthwave' && S.sun > 0) {
        const r = Math.min(W, H) * 0.22 * S.sun, sy = hy - r * 0.35;
        const g = ctx.createLinearGradient(0, sy - r, 0, sy + r);
        g.addColorStop(0, rgba(c1, 1)); g.addColorStop(1, rgba(c0, 1));
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, sy, r, 0, Math.PI * 2); ctx.fill();
        ctx.globalCompositeOperation = 'destination-out';
        for (let i = 0; i < 6; i++) {
          const yy = sy + r * (0.05 + i * 0.16), hh = 1.5 + i * 1.6;
          ctx.fillRect(cx - r, yy, r * 2, hh);
        }
        ctx.fillRect(0, hy, W, H - hy); // nothing of the sun below the horizon
        ctx.globalCompositeOperation = 'source-over';
      }
      // the floor: lines fade out toward the horizon
      const g = ctx.createLinearGradient(0, hy, 0, H);
      g.addColorStop(0, rgba(c1, 0)); g.addColorStop(Math.min(0.99, 1 - S.fade * 0.85), rgba(c1, S.opacity * 0.6)); g.addColorStop(1, rgba(c0, S.opacity));
      ctx.strokeStyle = g;
      const spacing = 80 * S.cell, lines = Math.ceil((W * 4) / spacing);
      ctx.beginPath();
      for (let i = -lines; i <= lines; i++) { ctx.moveTo(cx, hy); ctx.lineTo(cx + i * spacing * 2.2, H + (H - hy) * 0.2); }
      // horizontal rows: evenly spaced in depth, so they bunch up near the horizon
      const z0 = 1, step = 0.35 * S.cell * S.depth, off = (((T * 0.6) % step) + step) % step;
      for (let z = z0 + step - off; z < z0 + 40 * S.depth; z += step) {
        const y = hy + (H - hy) * (z0 / z) * 1.05;
        if (y < hy + 1) break;
        ctx.moveTo(0, y); ctx.lineTo(W, y);
      }
      ctx.stroke();
      if (S.mode === 'synthwave') { ctx.strokeStyle = rgba(c1, S.opacity); ctx.beginPath(); ctx.moveTo(0, hy); ctx.lineTo(W, hy); ctx.stroke(); }
      return;
    }

    if (S.mode === 'tunnel') {
      // square frames flying toward you, with lines running down the walls
      const cx = W / 2, cy = S.horizon * H;
      const step = 0.25 * S.cell, off = (((T * 0.25) % step) + step) % step;
      for (let z = 0.08 + step - off; z < 4 * S.depth; z += step) {
        const s = 0.18 / z, w = W * s * 1.6, h = H * s * 1.6;
        const a = Math.min(1, s * 6) * S.opacity * (1 - Math.min(1, z / (4 * S.depth)) * S.fade);
        if (w > W * 3) continue;
        ctx.strokeStyle = rgba(mix(c1, c0, Math.min(1, s * 2)), a);
        ctx.strokeRect(cx - w / 2, cy - h / 2, w, h);
      }
      const rays = Math.round(10 / S.cell);
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(W, H) * 0.7);
      g.addColorStop(0, rgba(c1, 0)); g.addColorStop(0.15 * (1 + S.fade), rgba(c1, S.opacity * 0.3)); g.addColorStop(1, rgba(c0, S.opacity * 0.8));
      ctx.strokeStyle = g; ctx.beginPath();
      for (let i = 0; i <= rays; i++) {
        const f = i / rays;
        for (const [x, y] of [[f * W * 3 - W, -H], [f * W * 3 - W, H * 2], [-W, f * H * 3 - H], [W * 2, f * H * 3 - H]]) { ctx.moveTo(cx, cy); ctx.lineTo(x, y); }
      }
      ctx.stroke();
      return;
    }

    // flat grids: warped (fabric with moving dents) and blueprint (drafting paper)
    const cellPx = (S.mode === 'blueprint' ? 28 : 46) * S.cell;
    const panX = S.mode === 'blueprint' ? (T * 12) % (cellPx * 5) : 0, panY = S.mode === 'blueprint' ? (T * 6) % (cellPx * 5) : 0;
    const disp = (x: number, y: number): [number, number] => {
      let dx = 0, dy = 0;
      if (S.mode === 'warped') {
        const n1 = st.noise(x * 0.004, y * 0.004, T * 0.15) - 0.5, n2 = st.noise(x * 0.004 + 50, y * 0.004, T * 0.15) - 0.5;
        dx += n1 * 60 * S.warp; dy += n2 * 60 * S.warp;
      }
      if (S.mouse === 'dent' && mouse.on && !still) {
        const ddx = x - mouse.x, ddy = y - mouse.y, d = Math.hypot(ddx, ddy);
        // pull the grid in toward the cursor, smoothly (zero pull right at the cursor, so lines never jump)
        if (d < S.mouseRadius) { const k = (1 - d / S.mouseRadius) ** 2 * 0.45; dx -= ddx * k; dy -= ddy * k; }
      }
      return [x + dx, y + dy];
    };
    const edge = (x: number, y: number) => {
      // fade toward the edges (a soft oval)
      const ex = (x / W - 0.5) * 2, ey = (y / H - 0.5) * 2;
      return Math.max(0, 1 - Math.hypot(ex * 0.8, ey) * S.fade * 0.9);
    };
    const seg = S.mode === 'warped' ? 12 : 1e9;
    const drawLine = (x0: number, y0: number, x1: number, y1: number, major: boolean) => {
      const len = Math.hypot(x1 - x0, y1 - y0), n = Math.max(1, Math.ceil(len / seg));
      for (let k = 0; k < n; k++) {
        const a = k / n, b = (k + 1) / n;
        const [ax, ay] = disp(x0 + (x1 - x0) * a, y0 + (y1 - y0) * a), [bx, by] = disp(x0 + (x1 - x0) * b, y0 + (y1 - y0) * b);
        const alpha = S.opacity * (major ? 1 : 0.4) * edge((ax + bx) / 2, (ay + by) / 2);
        if (alpha < 0.01) continue;
        ctx.strokeStyle = rgba(major ? c0 : mix(c0, c1, 0.5), alpha);
        ctx.lineWidth = S.lineWidth * (major ? 1.3 : 0.8);
        ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
      }
    };
    const cols = Math.ceil(W / cellPx) + 6, rows = Math.ceil(H / cellPx) + 6;
    for (let i = -3; i < cols; i++) {
      const x = i * cellPx + panX - cellPx * 5;
      drawLine(x, -cellPx * 2, x, H + cellPx * 2, S.mode === 'blueprint' ? (i % 5 === 0) : true);
    }
    for (let j = -3; j < rows; j++) {
      const y = j * cellPx + panY - cellPx * 5;
      drawLine(-cellPx * 2, y, W + cellPx * 2, y, S.mode === 'blueprint' ? (j % 5 === 0) : true);
    }
    // blueprint: small solid dots where the major lines cross
    if (S.mode === 'blueprint') {
      for (let i = -3; i < cols; i += 1) for (let j = -3; j < rows; j += 1) {
        if (i % 5 || j % 5) continue;
        const x = i * cellPx + panX - cellPx * 5, y = j * cellPx + panY - cellPx * 5;
        const a = S.opacity * edge(x, y);
        if (a < 0.02) continue;
        ctx.fillStyle = rgba(c1, a); ctx.beginPath(); ctx.arc(x, y, 2.2 * S.lineWidth, 0, Math.PI * 2); ctx.fill();
      }
    }
  },
});
