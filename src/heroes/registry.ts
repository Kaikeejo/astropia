// Every hero engine, loaded only when a page needs it (so a page with Pixel heroes never
// downloads the Space code, and the other way round).
import type { HeroInstance, MountOptions } from './runtime';

type Mount = (el: HTMLElement, settings?: Record<string, any>, opts?: MountOptions) => HeroInstance;
const ENGINES: Record<string, () => Promise<{ mount: Mount }>> = {
  'pixel-field': () => import('./pixel-field/engine') as any,
  warp: () => import('./space/warp') as any,
  constellation: () => import('./space/constellation') as any,
  nebula: () => import('./space/nebula') as any,
  'black-hole': () => import('./space/black-hole') as any,
  flow: () => import('./lines/flow') as any,
  waves: () => import('./lines/waves') as any,
  grid: () => import('./lines/grid') as any,
  topo: () => import('./lines/topo') as any,
  'particle-text': () => import('./particles/text') as any,
  gravity: () => import('./particles/gravity') as any,
  dots: () => import('./particles/dots') as any,
  polyhedra: () => import('./shapes/polyhedra') as any,
  geometry: () => import('./shapes/geometry') as any,
  tiles: () => import('./shapes/tiles') as any,
};

export type HeroEl = HTMLElement & { hero?: HeroInstance; heroReady?: Promise<HeroInstance> };

/** Starts a hero engine on an element (with a <canvas> inside, or one is added). */
export async function mountHero(engine: string, el: HTMLElement, settings: Record<string, any> = {}, opts: MountOptions = {}) {
  const load = ENGINES[engine];
  if (!load) throw new Error(`Unknown hero engine: ${engine}`);
  const { mount } = await load();
  return mount(el, settings, opts);
}
