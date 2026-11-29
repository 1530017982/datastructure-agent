import { treeLayer } from '../../../vendor/plus/vendor/engine/model.js';
import { createTraceAnimation } from './trace-animation.js';

const nodeId = key => key == null ? null : 'k' + key;

export function balancedTreeFrame(v, viewport, { title, describeNode, roles, edgeKeys, keepNodeColors = false }) {
  const nodes = v.nodes.map(node => ({
    id: nodeId(node.key), label: String(node.key), left: nodeId(node.left), right: nodeId(node.right),
    radius: Math.max(19, Math.ceil(String(node.key).length * 3 + 5)),
    fontSize: String(node.key).length > 10 ? 9 : 13,
    ...describeNode(node),
  }));
  const edgeTags = Object.fromEntries(nodes.flatMap(node => [
    ...(node.left ? [[node.left, 'L']] : []), ...(node.right ? [[node.right, 'R']] : []),
  ]));
  const radius = Math.max(19, ...nodes.map(node => node.radius));
  const gaps = Math.max(0, nodes.length - 1);
  const leafGap = Math.max(76, 2 * radius + 22,
    Math.min(170, (viewport.clientWidth - 2 * radius - 64) / Math.max(1, gaps)));
  const byId = new Map(nodes.map(node => [node.id, node]));
  const root = nodeId(v.root);
  function depth(id) {
    const node = byId.get(id);
    return node ? 1 + Math.max(depth(node.left), depth(node.right)) : 0;
  }
  return [treeLayer({
    id: 'd-tree', title, nodes, edgeTags, roots: root == null ? [] : [root],
    roles: Object.fromEntries(Object.entries(roles).map(([role, keys]) => [role, keys.filter(key => key != null).map(nodeId)])),
    props: {
      inorderLayout: true, leafGap, centerLevels: true, fitViewport: true, keepNodeColors,
      highlightedEdges: edgeKeys.filter(key => key != null).map(nodeId),
      canvasWidth: Math.max(250, 2 * radius + 64 + gaps * leafGap),
      canvasHeight: 114 + Math.max(0, depth(root) - 1) * Math.max(86, 2 * radius + 28),
    },
  })];
}

export function createBalancedTreeAnimation(host, run, config, explainHost, state, frame, focusFor) {
  const animation = createTraceAnimation(host, explainHost, state, frame, 'd', { run, config, fillViewport: true });
  const viewport = host.querySelector('.trace-animation-viewport');
  return {
    ...animation,
    showStep(step) {
      animation.showStep(step);
      if (!step.stepIndex) viewport.scrollTo(0, 0);
      const target = focusFor(step) ?? step.variables.root;
      const node = viewport.querySelector(`[data-avc-key="n-${nodeId(target)}"] circle`);
      if (!node) return;
      const box = node.getBoundingClientRect();
      const bounds = viewport.getBoundingClientRect();
      if (box.left < bounds.left || box.right > bounds.left + viewport.clientWidth) {
        viewport.scrollLeft += (box.left + box.right - viewport.clientWidth) / 2 - bounds.left;
      }
      if (box.top < bounds.top || box.bottom > bounds.top + viewport.clientHeight) {
        viewport.scrollTop += (box.top + box.bottom - viewport.clientHeight) / 2 - bounds.top;
      }
    },
  };
}
