import { createAvlAnimation } from './d-avl.js';
import { createChainingAnimation } from './d-chaining.js';
import { createOpenAddressingAnimation } from './d-open-addressing.js';
import { createRedBlackAnimation } from './d-red-black.js';

export function createDAnimation(host, run, config, explainHost) {
  if (config.probeView) return createOpenAddressingAnimation(host, run, config, explainHost);
  if (run.algorithm === 'hash-chaining') return createChainingAnimation(host, run, config, explainHost);
  if (run.algorithm === 'avl-tree') return createAvlAnimation(host, run, config, explainHost);
  return createRedBlackAnimation(host, run, config, explainHost);
}
