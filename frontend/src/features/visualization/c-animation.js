import { treeLayer } from '../../../vendor/plus/vendor/engine/model.js';
import { createBPlusLeafChain } from './c-b-plus-leaf-chain.js';
import { createBTreeState } from './c-b-tree-state.js';
import { createMultiwayAnimation } from './c-multiway-animation.js';
import { createOptimalMergeAnimation } from './c-optimal-merge-animation.js';
import { createReplacementAnimation } from './c-replacement-animation.js';
import { createTraceAnimation } from './trace-animation.js';

const MIN_WIDTH = 320;

function searchTreeLayer(title, nodes, roots, roles, viewport, highlightedEdges) {
  const boxWidth = Math.max(32, ...nodes.map(node => node.boxWidth));
  const byId = new Map(nodes.map(node => [node.id, node]));
  const pending = roots.map(root => [root, 0]);
  let maxDepth = 0;
  while (pending.length) {
    const [node, depth] = pending.pop();
    maxDepth = Math.max(depth, maxDepth);
    for (const child of byId.get(node).children) pending.push([child, depth + 1]);
  }
  const leaves = nodes.filter(node => !node.children.length).length;
  const leafGap = Math.max(boxWidth + 20, Math.min(215, (viewport.clientWidth - 100) / Math.max(2, leaves)));
  const canvasWidth = Math.max(MIN_WIDTH, boxWidth + Math.max(0, leaves - 1) * leafGap + 60);
  return treeLayer({
    id: 'c-search-tree', title, nodes, roots, roles,
    props: { leafGap, canvasWidth, canvasHeight: 130 + maxDepth * 78, centerLevels: true, highlightedEdges },
  });
}

function chosenChild(v) {
  const parent = v.nodes.find(node => node.id === v.currentNode);
  return parent?.children[v.childIndex];
}

function searchTreeFrame(step, viewport, previous) {
  const v = step.variables;
  const bPlus = step.algorithm === 'b-plus-tree';
  const leafSplit = step.event === 'split-leaf';
  const newRoot = step.event === 'split-root' || (bPlus && v.root !== previous?.variables.root);
  const child = chosenChild(v);
  const current = v.currentNode ?? v.path.at(-1);
  const hit = step.event === 'found';
  const matches = step.done ? step.result.queries.filter(query => query.found).map(query => query.node)
    : hit ? [current] : [];
  const partners = v.split ? [v.split.left, v.split.right] : [];
  const display = v.nodes.map(node => {
    const label = node.keys.join(' · ') || '空';
    let badge;
    if (v.split?.parent === node.id) badge = `${newRoot ? '新根 · ' : ''}${leafSplit ? '复制' : '提升'} ${v.split.promoted}`;
    else if (step.event === 'new-root' && v.root === node.id) badge = '新根';
    else if (v.overflowNode === node.id) badge = '暂时溢出';
    const value = bPlus && node.leaf ? `叶 #${node.id}` : '#' + node.id;
    return { id: node.id, label, children: node.children, value, badge, fontSize: 13, boxWidth: Math.max(50, label.length * 9 + 18) };
  });
  const related = [...partners.slice(1), ...(child == null ? [] : [child])];
  return [searchTreeLayer(bPlus ? 'B+ 树结构' : 'B 树结构', display, v.root == null ? [] : [v.root], {
    swap: step.done || current == null || hit ? [] : [current],
    focus2: related, added: partners.slice(0, 1),
    done: matches,
  }, viewport, [...v.path.slice(1), ...partners.slice(0, 1), ...related])];
}

function createSearchTreeAnimation(host, run, config, explainHost) {
  const frame = (step, viewport) => searchTreeFrame(step, viewport, run.steps[step.stepIndex - 1]);
  const animation = createTraceAnimation(host, explainHost, createBTreeState(run), frame, 'c', { run, config, fillViewport: true });
  const viewport = host.querySelector('.trace-animation-viewport');
  const chain = run.algorithm === 'b-plus-tree' ? createBPlusLeafChain() : null;
  if (chain) {
    const pane = document.createElement('div');
    pane.className = 'c-b-plus-pane';
    viewport.before(pane);
    pane.append(viewport, chain.element);
  }
  return {
    ...animation,
    showStep(step) {
      animation.showStep(step);
      const v = step.variables;
      if (!step.stepIndex || step.done) viewport.scrollTo(0, 0);
      const target = chosenChild(v) ?? v.currentNode ?? v.path.at(-1) ?? v.root;
      chain?.showStep(step, step.done ? null : target);
      const rect = viewport.querySelector(`[data-avc-key="n-${target}"] rect`)?.getBoundingClientRect();
      if (!rect) return;
      const frame = viewport.getBoundingClientRect();
      if (rect.left < frame.left || rect.right > frame.left + viewport.clientWidth) {
        viewport.scrollLeft += (rect.left + rect.right - viewport.clientWidth) / 2 - frame.left;
      }
      if (rect.top < frame.top || rect.bottom > frame.top + viewport.clientHeight) {
        viewport.scrollTop += (rect.top + rect.bottom - viewport.clientHeight) / 2 - frame.top;
      }
    },
  };
}

export function createCAnimation(host, run, config, explainHost) {
  if (run.algorithm === 'optimal-merge-tree') return createOptimalMergeAnimation(host, run, config, explainHost);
  if (run.algorithm === 'multiway-merge') return createMultiwayAnimation(host, run, config, explainHost);
  if (run.algorithm === 'replacement-selection') return createReplacementAnimation(host, run, config, explainHost);
  return createSearchTreeAnimation(host, run, config, explainHost);
}
