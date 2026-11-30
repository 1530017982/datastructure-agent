import { validateGraphInput } from './validate-util.js';

const SOURCE_VERSION = 'topo-c-v3';
const SOURCE_LINES = [
  { lineId: 'init', text: 'bool topoSort(const int graph[][MAX], int n, int output[]) {' },
  { lineId: 'init-degree', text: '  int inDegree[MAX] = {0};' },
  { lineId: 'degree-from', text: '  for (int u = 0; u < n; ++u) {' },
  { lineId: 'degree-to', text: '    for (int v = 0; v < n; ++v) {' },
  { lineId: 'degree-edge-check', text: '      if (graph[u][v] == 1) {' },
  { lineId: 'count-edge', text: '        ++inDegree[v];' },
  { lineId: 'degree-edge-end', text: '      }' },
  { lineId: 'degree-to-end', text: '    }' },
  { lineId: 'degree-from-end', text: '  }' },
  { lineId: 'init-queue', text: '  int queue[MAX], head = 0, tail = 0;' },
  { lineId: 'zero-loop', text: '  for (int i = 0; i < n; ++i) {' },
  { lineId: 'zero-check', text: '    if (inDegree[i] == 0) {' },
  { lineId: 'enqueue-zero', text: '      queue[tail++] = i;' },
  { lineId: 'zero-check-end', text: '    }' },
  { lineId: 'zero-loop-end', text: '  }' },
  { lineId: 'init-count', text: '  int count = 0;' },
  { lineId: 'loop', text: '  while (head < tail) {' },
  { lineId: 'dequeue', text: '    int u = queue[head++];' },
  { lineId: 'pop', text: '    output[count++] = u;' },
  { lineId: 'loop-neighbors', text: '    for (int v = 0; v < n; v++) {' },
  { lineId: 'edge-check', text: '      if (graph[u][v] == 1) {' },
  { lineId: 'dec-degree', text: '        --inDegree[v];' },
  { lineId: 'zero-after-edge', text: '        if (inDegree[v] == 0) {' },
  { lineId: 'check-zero', text: '          queue[tail++] = v;' },
  { lineId: 'zero-after-edge-end', text: '        }' },
  { lineId: 'edge-check-end', text: '      }' },
  { lineId: 'neighbor-loop-end', text: '    }' },
  { lineId: 'queue-loop-end', text: '  }' },
  { lineId: 'end', text: '  return count == n;' },
  { lineId: 'function-end', text: '}' }
];

export function generateTopoSteps(input) {
  
  // 严格校验，无权图
  const validEdges = validateGraphInput(input, '拓扑排序', false);
  const { nodes } = input;

  const n = nodes.length;
  const nodeIndex = new Map(nodes.map((node, i) => [node, i]));
  const graph = Array.from({ length: n }, () => Array(n).fill(0));
  const inDegree = new Map(nodes.map(node => [node, 0]));

  for (const { u, v } of validEdges) {
    const ui = nodeIndex.get(u);
    const vi = nodeIndex.get(v);
    graph[ui][vi] = 1;
    inDegree.set(v, inDegree.get(v) + 1);
  }

  const steps = [];
  const queue = [];
  const resultOrder = [];

  function record(event, lineId, description, currentNode = null, currentEdge = null, customResult = null) {
    const done = event === 'end';
    steps.push({
      schemaVersion: '1.0', algorithm: 'topological-sort', stepIndex: steps.length,
      sourceVersion: SOURCE_VERSION, event, lineId,
      variables: { inDegree: Object.fromEntries(inDegree), queue: [...queue], resultOrder: [...resultOrder], currentNode, currentEdge },
      description, done, result: done ? (customResult || resultOrder) : null 
    });
  }

  record('init', 'init', `初始化拓扑排序。`);
  record('init-degree', 'init-degree', `初始化入度表。`);
  record('calc-degree', 'count-edge', `统计每个节点的入度。`);

  for (const node of nodes) {
    if (inDegree.get(node) === 0) queue.push(node);
  }
  record('init-queue', 'init-queue', `创建零入度队列。`);
  record('push-zero', 'enqueue-zero', `将入度为 0 的节点加入队列：${queue.join(', ')}。`);
  record('loop', 'loop', `进入 while 循环。`);

  while (queue.length > 0) {
    const u = queue.shift();
    resultOrder.push(u);
    record('pop', 'pop', `节点 ${u} 出队，加入拓扑序列。`, u);

    const ui = nodeIndex.get(u);
    record('loop-neighbors', 'loop-neighbors', `检查 ${u} 的后继节点。`, u);

    for (let v = 0; v < n; v++) {
      if (graph[ui][v] === 1) {
        const neighbor = nodes[v];
        record('dec-degree', 'dec-degree', `找到边 ${u} -> ${neighbor}，准备将入度减 1。`, u, [u, neighbor]);
        const newDegree = inDegree.get(neighbor) - 1;
        inDegree.set(neighbor, newDegree);
        if (newDegree === 0) {
          queue.push(neighbor);
          record('check-zero', 'check-zero', `${neighbor} 入度变为 0，加入队列。`, u, [u, neighbor]);
        } else {
          record('dec-degree', 'dec-degree', `${neighbor} 的入度变为 ${newDegree}。`, u, [u, neighbor]);
        }
      }
    }
    record('loop', 'loop', `当前队列状态：${queue.length ? queue.join(', ') : '空'}。`, u);
  }

  if (resultOrder.length === n) {
    record('end', 'end', `所有节点均已输出，拓扑排序完成。`);
  } else {
    record('end', 'end', `输出的节点数少于总数，图中存在环，无法完成拓扑排序！`, null, null, 'Has Cycle');
  }

  return { steps, result: resultOrder.length === n ? resultOrder : 'Has Cycle', sourceVersion: SOURCE_VERSION, sourceLines: SOURCE_LINES };
}
