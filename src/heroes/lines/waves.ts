// Waves: stacked lines that ripple like a signal, the sea, a ridge-line landscape, a heartbeat or an equaliser.
import { createEngine, makeNoise, rgba, mix, COLORS_DEFAULT, type Ctrl } from '../runtime';

export interface WavesSettings {
  seed: number; colors: string[];
  mode: 'signal' | 'ocean' | 'terrain' | 'pulse' | 'equaliser';
  lines: number; amplitude: number; frequency: number; spread: number; focusY: number;
  speed: number; lineWidth: number; opacity: number;
  mouse: 'none' | 'bulge'; mouseRadius: number;
}

export const DEFAULTS: WavesSettings = {
  seed: 7, colors: COLORS_DEFAULT, mode: 'signal',
  lines: 24, amplitude: 1, frequency: 1, spread: 1, focusY: 0.5,
  speed: 1, lineWidth: 1.25, opacity: 0.8,
  mouse: 'bulge', mouseRadius: 200,
};

export const CONTROLS: Ctrl[] = [
  { group: 'Waves' },
  { key: 'mode', label: 'Type', type: 'select', options: ['signal', 'ocean', 'terrain', 'pulse', 'equaliser'] },
  { key: 'seed', label: 'Seed', type: 'range', min: 1, max: 999, step: 1 },
  { key: 'lines', label: 'Lines', type: 'range', min: 3, max: 120, step: 1 },
  { key: 'amplitude', label: 'Height', type: 'range', min: 0, max: 3, step: 0.05 },
  { key: 'frequency', label: 'Frequency', type: 'range', min: 0.2, max: 4, step: 0.05 },
  { key: 'spread', label: 'Spread', type: 'range', min: 0.2, max: 1.5, step: 0.01 },
  { key: 'focusY', label: 'Position Y', type: 'range', min: 0, max: 1, step: 0.01 },
  { group: 'Colour' },
  { key: 'colors', label: 'Colours', type: 'colors' },
  { key: 'lineWidth', label: 'Line width', type: 'range', min: 0.25, max: 6, step: 0.05 },
  { key: 'opacity', label: 'Opacity', type: 'range', min: 0.05, max: 1, step: 0.01 },
  { group: 'Motion' },
  { key: 'speed', label: 'Speed', type: 'range', min: 0, max: 4, step: 0.05 },
  { key: 'mouse', label: 'Mouse', type: 'select', options: ['none', 'bulge'] },
  { key: 'mouseRadius', label: 'Mouse radius', type: 'range', min: 60, max: 500, step: 5 },
];

interface State { noise: (x: number, y: number, z?: number) => number; ph: number[] }

export const mount = createEngine<WavesSettings, State>({
  defaults: DEFAULTS,
  structural: ['seed', 'lines'],
  stillTime: 3,
  setup(S, W, H, rnd) {
    return { noise: makeNoise(S.seed), ph: Array.from({ length: S.lines }, () => rnd() * Math.PI * 2) };
  },
  frame(st, S, { ctx, W, H, t, mouse, still, colors }) {
    const c0 = colors[0], c1 = colors[1] ?? colors[0];
    const n = S.lines, T = t * S.speed;
    const band = H * 0.7 * S.spread, top = S.focusY * H - band / 2;
    const step = Math.max(2, W / 240);
    const bulge = (x: number, y: number) => {
      if (S.mouse !== 'bulge' || !mouse.on || still) return 0;
      // push lines away from the cursor, smoothly (no push right at the cursor, so lines never jump)
      const dy = y - mouse.y, d = Math.hypot(x - mouse.x, dy);
      if (d >= S.mouseRadius) return 0;
      const k = 1 - d / S.mouseRadius;
      return dy * k * k * 0.9;
    };
    ctx.lineWidth = S.lineWidth; ctx.lineJoin = 'round'; ctx.lineCap = 'round';

    if (S.mode === 'equaliser') {
      // vertical bars that rise and fall like a music visualiser
      const bars = n, gap = W / bars, base = S.focusY * H + band / 2;
      ctx.lineWidth = Math.max(S.lineWidth, gap * 0.45);
      for (let i = 0; i < bars; i++) {
        const x = gap * (i + 0.5);
        const env = Math.sin((i / (bars - 1)) * Math.PI) * 0.75 + 0.25;
        const lv = st.noise(i * 0.35 * S.frequency, T * 0.9, 1);
        const h = band * S.amplitude * env * (0.15 + 0.85 * lv ** 1.5);
        ctx.strokeStyle = rgba(mix(c0, c1, i / (bars - 1)), S.opacity);
        ctx.beginPath(); ctx.moveTo(x, base); ctx.lineTo(x, base - h); ctx.stroke();
      }
      return;
    }

    for (let i = 0; i < n; i++) {
      const u = n > 1 ? i / (n - 1) : 0.5;
      let y0: number, amp: number, alpha = S.opacity;
      const rgb = mix(c0, c1, u);
      const pts: [number, number][] = [];

      if (S.mode === 'ocean') {
        // rows get further apart and taller toward the bottom, like looking out to sea
        const p = Math.pow(u, 1.8);
        y0 = top + band * p; amp = (4 + 26 * p) * S.amplitude; alpha *= 0.25 + 0.75 * u;
        for (let x = -step; x <= W + step; x += step) {
          const k = (x / W) * (4 + 6 * (1 - p)) * S.frequency;
          const y = y0 + Math.sin(k + T * 0.9 + st.ph[i]) * amp * 0.6 + (st.noise(x * 0.004 * S.frequency, i * 0.3, T * 0.25) - 0.5) * amp * 1.6;
          pts.push([x, y + bulge(x, y)]);
        }
      } else if (S.mode === 'terrain') {
        // ridge-lines (back to front) with peaks in the middle, each hiding the lines behind it
        y0 = top + band * u; amp = band * 0.35 * S.amplitude;
        for (let x = -step; x <= W + step; x += step) {
          const cx = Math.abs(x / W - 0.5) * 2;
          const env = Math.max(0, 1 - cx * 1.35) ** 2;
          const h = st.noise(x * 0.012 * S.frequency, i * 0.45, T * 0.15) ** 2.2 * env;
          const y = y0 - h * amp;
          pts.push([x, y + bulge(x, y) * 0.5]);
        }
        // erase whatever is behind this ridge, then draw it
        ctx.globalCompositeOperation = 'destination-out';
        ctx.beginPath(); ctx.moveTo(pts[0][0], H + 10);
        for (const [x, y] of pts) ctx.lineTo(x, y);
        ctx.lineTo(pts[pts.length - 1][0], H + 10); ctx.closePath(); ctx.fill();
        ctx.globalCompositeOperation = 'source-over';
      } else if (S.mode === 'pulse') {
        // flat lines with heartbeat blips travelling along them
        y0 = top + band * u; amp = band / n * 2.2 * S.amplitude;
        const speedX = W * 0.18 * (0.7 + (st.ph[i] / 6.28) * 0.6);
        const head = ((T * speedX + st.ph[i] * 400) % (W + 600)) - 300;
        for (let x = -step; x <= W + step; x += step / 2) {
          const d = (x - head) / (40 / S.frequency);
          const blip = Math.abs(d) < 3 ? Math.sin(d * Math.PI) * Math.exp(-d * d * 0.35) * (d < 0 ? -0.45 : 1) : 0;
          const y = y0 - blip * amp;
          pts.push([x, y + bulge(x, y)]);
        }
        alpha *= 0.55 + 0.45 * Math.sin(u * Math.PI);
      } else {
        // signal: lines bundled in the middle, opening out like an oscilloscope trace
        y0 = top + band * (0.5 + (u - 0.5) * 0.18);
        amp = band * 0.45 * S.amplitude * (0.35 + 0.65 * Math.sin(u * Math.PI));
        for (let x = -step; x <= W + step; x += step) {
          const xn = x / W;
          const env = Math.sin(Math.max(0, Math.min(1, xn)) * Math.PI) ** 1.5;
          const w = Math.sin(xn * 9 * S.frequency + T * 1.2 + i * 0.22) * 0.6 + (st.noise(xn * 3 * S.frequency, i * 0.08, T * 0.3) - 0.5) * 1.2;
          const y = y0 + w * amp * env;
          pts.push([x, y + bulge(x, y)]);
        }
        alpha *= 0.35 + 0.65 * Math.sin(u * Math.PI);
      }

      ctx.strokeStyle = rgba(rgb, alpha);
      ctx.beginPath();
      pts.forEach(([x, y], k) => (k ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.stroke();
    }
  },
});
