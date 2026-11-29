import { animateArrayValue, createArrayAnimationRow } from './array-animation-row.js';
import { createTraversalList } from './b-traversal-list.js';
import { createStateTable } from './state-table.js';
import { compactLabel } from './trace-animation.js';
import { createUnemittedVertices, unemittedAfterCycle } from './topological-cycle-state.js';

function showVertexOrder(row, { title, values, detail, added, finished = false, emptyText }) {
  const last = values.length - 1;
  row.show({
    title, detail, emptyText,
    values: values.map(value => compactLabel(value, 8)),
    fullValues: values,
    labels: values.map((_, index) => index + 1),
    focus: last,
    roles: { added: added ? [last] : [], done: finished ? values.map((_, index) => index) : [] },
  });
}

export function createDiscoveryState(algorithm) {
  const element = document.createElement('div');
  element.className = 'b-traversal-state b-discovery-state';
  const traversal = createTraversalList(algorithm);
  const order = createArrayAnimationRow('b-discovery-order');
  element.append(traversal.element, order.element);

  return {
    element,
    showStep(step, previous) {
      const values = step.variables.discoveryOrder;
      const added = values.length > (previous?.variables.discoveryOrder.length ?? 0);
      traversal.showStep(step);
      if (!step.stepIndex) order.rewind();
      const detail = added ? `${values.at(-1)} 首次发现` : step.done ? `共发现 ${values.length} 个顶点` : '';
      showVertexOrder(order, { title: '发现顺序', values, detail, added, finished: step.done, emptyText: '尚未发现顶点' });
    },
    destroy() {
      traversal.destroy();
      order.clear();
    },
  };
}

export function createTopologicalState(nodes) {
  const element = document.createElement('div');
  element.className = 'b-traversal-state b-topo-state';
  const queue = createTraversalList('topological-sort');
  const queueTrack = queue.element.querySelector('.b-traversal-scroll');
  const output = createArrayAnimationRow('b-topo-order');
  const unemitted = createUnemittedVertices();
  element.append(queue.element, output.element, unemitted.element);
  let lastIndex;
  let cancelTransfer;

  return {
    element,
    showStep(step) {
      cancelTransfer?.();
      cancelTransfer = undefined;
      const { resultOrder, currentNode } = step.variables;
      const last = resultOrder.length - 1;
      const leaving = step.event === 'pop' && lastIndex + 1 === step.stepIndex &&
        !matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (leaving) queueTrack.scrollLeft = 0;
      const source = leaving ? queueTrack.querySelector('.b-traversal-cells > li') : null;
      const from = source?.getBoundingClientRect();
      const lane = source?.closest('.b-traversal-lane').getBoundingClientRect();
      queue.showStep(step);
      if (!step.stepIndex) output.rewind();
      showVertexOrder(output, {
        title: '已输出的拓扑序',
        detail: step.event === 'pop' ? `${currentNode} 从队首移到第 ${last + 1} 位` : '',
        values: resultOrder,
        added: step.event === 'pop',
        emptyText: '尚未输出顶点',
      });
      const to = from && from.left >= lane.left && from.right <= lane.right ? output.visibleCell(last) : null;
      if (to) cancelTransfer = animateArrayValue(element, compactLabel(currentNode, 8), from, to);
      unemitted.show(unemittedAfterCycle(nodes, step));
      lastIndex = step.stepIndex;
    },
    destroy() {
      cancelTransfer?.();
      queue.destroy();
      output.clear();
    },
  };
}

const edgeKey = edge => JSON.stringify(edge);

export function isKruskalRejection(step, previous) {
  return step.event === 'check-root' && previous?.event === 'check-root' &&
    edgeKey(step.variables.currentEdge) === edgeKey(previous.variables.currentEdge);
}

function rootOf(parent, vertex) {
  while (parent[vertex] !== vertex) vertex = parent[vertex];
  return vertex;
}

export function createKruskalState(run) {
  const rejectedAt = new Map();
  for (const [index, step] of run.steps.entries()) {
    if (isKruskalRejection(step, run.steps[index - 1])) rejectedAt.set(edgeKey(step.variables.currentEdge), index);
  }
  const element = document.createElement('div');
  element.className = 'b-kruskal-state';
  element.innerHTML = `
    <div class="b-kruskal-decision">
      <h3>比较两端的集合根</h3>
      <dl hidden>
        <div><dt></dt><dd></dd></div>
        <div><dt></dt><dd></dd></div>
      </dl>
      <p></p>
    </div>
    <div class="b-kruskal-edges" role="region" aria-label="候选边处理顺序" tabindex="0"></div>
  `;
  const panel = element.querySelector('.b-kruskal-decision');
  const roots = panel.querySelector('dl');
  const endpoints = [...roots.querySelectorAll('dt')];
  const rootCells = [...roots.querySelectorAll('dd')];
  const note = panel.querySelector('p');
  const list = element.querySelector('.b-kruskal-edges');

  return {
    element,
    showStep(step, previous) {
      const { event, variables: v } = step;
      const activeKey = edgeKey(v.currentEdge);
      const selected = new Set(v.selectedEdges.map(edgeKey));
      const rejected = isKruskalRejection(step, previous);
      roots.hidden = !v.currentEdge;
      panel.removeAttribute('data-decision');
      if (v.currentEdge) {
        const [from, to] = v.currentEdge;
        const before = event === 'union' ? previous.variables.parent : v.parent;
        const left = event === 'find-u' ? null : rootOf(before, from);
        const right = ['find-u', 'find-v'].includes(event) ? null : rootOf(before, to);
        endpoints[0].textContent = from + ' 的集合根';
        endpoints[1].textContent = to + ' 的集合根';
        rootCells[0].textContent = left ?? '待查找';
        rootCells[1].textContent = right ?? '待查找';
        if (event === 'union') {
          panel.dataset.decision = 'selected';
          note.textContent = `根不同，已选入该边。合并后根为 ${rootOf(v.parent, from)}。`;
        } else if (rejected) {
          panel.dataset.decision = 'skipped';
          note.textContent = '两端同属一个集合，选入会成环，跳过该边。';
        } else if (event === 'check-root') {
          note.textContent = left === right ? '两个根相同，选入这条边会成环。' : '两个根不同，这条边可以连接两个集合。';
        } else note.textContent = `正在查找 ${event === 'find-u' ? from : to} 的集合根。`;
      } else {
        note.textContent = step.done ? `选入 ${selected.size} 条边，总权重 ${v.totalWeight}。` : '等待检查边。';
      }

      const states = v.sortedEdges.map(edge => {
        const key = edgeKey(edge);
        if (selected.has(key)) return '已选';
        if ((rejectedAt.get(key) ?? Infinity) <= step.stepIndex) return '跳过';
        return key === activeKey ? '检查中' : step.done ? '未检查' : '待检查';
      });
      const title = event === 'init' ? '输入边（原顺序）' : '候选边（按权重从小到大）';
      const table = createStateTable(title, ['边', '权值', '状态'], v.sortedEdges.map(([from, to, weight], index) =>
        [`${from} — ${to}`, weight, states[index]]));
      let currentRow;
      for (const [index, row] of Array.from(table.tBodies[0].rows).entries()) {
        row.dataset.edgeStatus = states[index];
        if (activeKey !== edgeKey(v.sortedEdges[index])) continue;
        row.dataset.current = 'true';
        currentRow = row;
      }
      const scrollTop = list.scrollTop;
      list.replaceChildren(table);
      list.scrollTop = step.stepIndex ? scrollTop : 0;
      if (currentRow) {
        const frame = list.getBoundingClientRect();
        const row = currentRow.getBoundingClientRect();
        const headerHeight = table.tHead.offsetHeight;
        if (row.top < frame.top + headerHeight || row.bottom > frame.top + list.clientHeight) {
          list.scrollTop += row.top - frame.top - headerHeight;
        }
      }
    },
  };
}
