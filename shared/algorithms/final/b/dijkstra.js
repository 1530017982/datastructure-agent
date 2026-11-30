import { validateGraphInput } from './validate-util.js';
const SOURCE_VERSION = 'dijkstra-c-v2';
const SOURCE_LINES = [
  { lineId: 'init', text: 'void dijkstra(int graph[][MAX], int start, int n) {' },
  { lineId: 'init-dist', text: '  int dist[MAX], previous[MAX];' },
  { lineId: 'init-visited', text: '  bool visited[MAX] = {0};' },
  { lineId: 'set-dist-loop', text: '  for (int i = 0; i < n; i++) {' },
  { lineId: 'set-dist', text: '    dist[i] = INF;' },
  { lineId: 'set-previous', text: '    previous[i] = -1;' },
  { lineId: 'set-dist-end', text: '  }' },
  { lineId: 'start-dist', text: '  dist[start] = 0;' },
  { lineId: 'loop', text: '  for (int count = 0; count < n; count++) {' },
  { lineId: 'min-vertex-init', text: '    int u = -1;' },
  { lineId: 'scan-vertices', text: '    for (int i = 0; i < n; ++i) {' },
  { lineId: 'check-distance', text: '      if (!visited[i] && dist[i] != INF &&' },
  { lineId: 'compare-min-dist', text: '          (u < 0 || dist[i] < dist[u])) {' },
  { lineId: 'find-min', text: '        u = i;' },
  { lineId: 'check-distance-end', text: '      }' },
  { lineId: 'scan-vertices-end', text: '    }' },
  { lineId: 'unreachable-check', text: '    if (u == -1) {' },
  { lineId: 'stop-unreachable', text: '      break;' },
  { lineId: 'unreachable-end', text: '    }' },
  { lineId: 'mark-visited', text: '    visited[u] = 1;' },
  { lineId: 'loop-neighbors', text: '    for (int v = 0; v < n; v++) {' },
  { lineId: 'check-relax', text: '      if (!visited[v] && graph[u][v] != INF) {' },
  { lineId: 'candidate', text: '        int candidate = dist[u] + graph[u][v];' },
  { lineId: 'compare-dist', text: '        if (candidate < dist[v]) {' },
  { lineId: 'update-dist', text: '          dist[v] = candidate;' },
  { lineId: 'update-previous', text: '          previous[v] = u;' },
  { lineId: 'compare-dist-end', text: '        }' },
  { lineId: 'neighbor-check-end', text: '      }' },
  { lineId: 'neighbor-loop-end', text: '    }' },
  { lineId: 'distance-loop-end', text: '  }' },
  { lineId: 'end', text: '}' }
];

export function generateDijkstraSteps(input) {
 
  const validEdges = validateGraphInput(input, 'Dijkstra', true);
   const { nodes, start, directed } = input;
  const n = nodes.length;
  const nodeIndex = new Map(nodes.map((node, i) => [node, i]));
  const graph = Array.from({ length: n }, () => Array(n).fill(Infinity));
  for (const { u, v, w } of validEdges) {
    const ui = nodeIndex.get(u); const vi = nodeIndex.get(v);
    graph[ui][vi] = w; if (!directed) graph[vi][ui] = w;
  }
  const steps = []; const dist = Array(n).fill(Infinity); const visited = new Set(); const previous = Array(n).fill(null);

  function record(event, lineId, description, currentNode = null, currentEdge = null) {
    const done = event === 'end';
    const distDisplay = Object.create(null); nodes.forEach((node, i) => { distDisplay[node] = dist[i] === Infinity ? '∞' : dist[i]; });
    const prevDisplay = Object.create(null); nodes.forEach((node, i) => { prevDisplay[node] = previous[i]; });
    steps.push({
      schemaVersion: '1.0', algorithm: 'dijkstra', stepIndex: steps.length,
      sourceVersion: SOURCE_VERSION, event, lineId,
      variables: { dist: distDisplay, previous: prevDisplay, visited: Array.from(visited), currentNode, currentEdge },
      description, done, result: done ? distDisplay : null
    });
  }
  record('init', 'init', `初始化 Dijkstra。`); record('init-dist', 'init-dist', `初始化 dist。`);
  const startIdx = nodeIndex.get(start); dist[startIdx] = 0;
  record('start-dist', 'start-dist', `起点距离 0。`); record('loop', 'loop', `进入循环。`);

  for (let count = 0; count < n; count++) {
    let uIdx = -1, minDist = Infinity;
    for (let i = 0; i < n; i++) if (!visited.has(nodes[i]) && dist[i] < minDist) { minDist = dist[i]; uIdx = i; }
    if (uIdx === -1) {
      record('mark-visited', 'stop-unreachable', `不可达。`);
      break;
    }
    const u = nodes[uIdx];
    record('find-min', 'find-min', `找到 ${u}。`, u);
    visited.add(u);
    record('mark-visited', 'mark-visited', `标记 ${u}。`, u);
    record('loop-neighbors', 'loop-neighbors', `检查邻接点。`, u);

    for (let vIdx = 0; vIdx < n; vIdx++) {
      if (graph[uIdx][vIdx] !== Infinity && !visited.has(nodes[vIdx])) {
        const v = nodes[vIdx], weight = graph[uIdx][vIdx], newDist = dist[uIdx] + weight;
        record('check-relax', 'check-relax', `检查 ${u}->${v}。`, u, [u, v, weight]);
        if (newDist < dist[vIdx]) {
          dist[vIdx] = newDist; previous[vIdx] = u;
          record('update-dist', 'update-dist', `更新 ${v}。`, u, [u, v, weight]);
        }
      }
    }
  }
  record('end', 'end', `结束。`);
  return { steps, result: steps[steps.length - 1].variables.dist, sourceVersion: SOURCE_VERSION, sourceLines: SOURCE_LINES };
}
