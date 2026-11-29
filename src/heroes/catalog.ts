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
};
export const ENGINE_NAMES = Object.keys(CATALOG) as [string, ...string[]];
