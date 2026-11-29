// Defaults + playground controls for every engine (used at build time by the hero pages).
import type { Ctrl } from './runtime';
import * as pixel from './pixel-field/engine';
import * as warp from './space/warp';
import * as constellation from './space/constellation';
import * as nebula from './space/nebula';
import * as blackHole from './space/black-hole';
import * as flow from './lines/flow';
import * as waves from './lines/waves';
import * as grid from './lines/grid';
import * as topo from './lines/topo';
import * as particleText from './particles/text';
import * as gravity from './particles/gravity';
import * as dots from './particles/dots';
import * as polyhedra from './shapes/polyhedra';
import * as geometry from './shapes/geometry';
import * as tiles from './shapes/tiles';

export const CATALOG: Record<string, { defaults: Record<string, any>; controls: Ctrl[] }> = {
  'pixel-field': { defaults: pixel.DEFAULTS, controls: pixel.CONTROLS },
  warp: { defaults: warp.DEFAULTS, controls: warp.CONTROLS },
  constellation: { defaults: constellation.DEFAULTS, controls: constellation.CONTROLS },
  nebula: { defaults: nebula.DEFAULTS, controls: nebula.CONTROLS },
  'black-hole': { defaults: blackHole.DEFAULTS, controls: blackHole.CONTROLS },
  flow: { defaults: flow.DEFAULTS, controls: flow.CONTROLS },
  waves: { defaults: waves.DEFAULTS, controls: waves.CONTROLS },
  grid: { defaults: grid.DEFAULTS, controls: grid.CONTROLS },
  topo: { defaults: topo.DEFAULTS, controls: topo.CONTROLS },
  'particle-text': { defaults: particleText.DEFAULTS, controls: particleText.CONTROLS },
  gravity: { defaults: gravity.DEFAULTS, controls: gravity.CONTROLS },
  dots: { defaults: dots.DEFAULTS, controls: dots.CONTROLS },
  polyhedra: { defaults: polyhedra.DEFAULTS, controls: polyhedra.CONTROLS },
  geometry: { defaults: geometry.DEFAULTS, controls: geometry.CONTROLS },
  tiles: { defaults: tiles.DEFAULTS, controls: tiles.CONTROLS },
};
export const ENGINE_NAMES = Object.keys(CATALOG) as [string, ...string[]];
