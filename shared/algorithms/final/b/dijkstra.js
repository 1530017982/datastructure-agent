import { validateGraphInput } from './validate-util.js';
import { scaleEdgeWeights, serializeDistance } from './decimal-distance.js';

const SOURCE_VERSION = 'dijkstra-c-v3';
const SOURCE_LINES = [
  { lineId: 'distance-scale', text: '// 边权按同一尺度换算为整数，inf 大于所有有限路径长度。' },
  { lineId: 'distance-type', text: 'template <typename Distance>' },
  { lineId: 'init', text: 'void dijkstra(const Distance *const graph[], int start, int n, const Distance &inf) {' },
  { lineId: 'init-dist', text: '  Distance dist[MAX];' },
  { lineId: 'init-previous', text: '  int previous[MAX];' },
  { lineId: 'init-visited', text: '  bool visited[MAX] = {0};' },
  { lineId: 'set-dist-loop', text: '  for (int i = 0; i < n; i++) {' },
  { lineId: 'set-dist', text: '    dist[i] = inf;' },
  { lineId: 'set-previous', text: '    previous[i] = -1;' },
  { lineId: 'set-dist-end', text: '  }' },
  { lineId: 'start-dist', text: '  dist[start] = 0;' },
  { lineId: 'loop', text: '  for (int count = 0; count < n; count++) {' },
  { lineId: 'min-vertex-init', text: '    int u = -1;' },
  { lineId: 'scan-vertices', text: '    for (int i = 0; i < n; ++i) {' },
  { lineId: 'check-distance', text: '      if (!visited[i] && dist[i] != inf &&' },
  { lineId: 'compare-min-dist', text: '          (u < 0 || dist[i] < dist[u])) {' },
  { lineId: 'find-min', text: '        u = i;' },
  { lineId: 'check-distance-end', text: '      }' },
  { lineId: 'scan-vertices-end', text: '    }' },
  { lineId: 'unreachable-check', text: '    if (u == -1) {' },
  { lineId: 'stop-unreachable', text: '      break;' },
  { lineId: 'unreachable-end', text: '    }' },
  { lineId: 'mark-visited', text: '    visited[u] = 1;' },
  { lineId: 'loop-neighbors', text: '    for (int v = 0; v < n; v++) {' },
  { lineId: 'check-relax', text: '      if (!visited[v] && graph[u][v] != inf) {' },
  { lineId: 'candidate', text: '        Distance candidate = dist[u] + graph[u][v];' },
  { lineId: 'compare-dist', text: '        if (dist[v] == inf || candidate < dist[v]) {' },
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
  const graph = Array.from({ length: n }, () => Array(n).fill(null));
  const { units, places } = scaleEdgeWeights(validEdges);
  validEdges.forEach(({ u, v, w }, index) => {
    const ui = nodeIndex.get(u);
    const vi = nodeIndex.get(v);
    const edge = { weight: w, units: units[index] };
    graph[ui][vi] = edge;
    if (!directed) graph[vi][ui] = edge;
  });
  const steps = [];
  const dist = Array(n).fill(null);
  const visited = new Set();
  const previous = Array(n).fill(null);

  function record(event, lineId, description, currentNode = null, currentEdge = null, candidate = null) {
    const done = event === 'end';
    const distDisplay = Object.fromEntries(nodes.map((node, i) => [node, serializeDistance(dist[i], places)]));
    const prevDisplay = Object.fromEntries(nodes.map((node, i) => [node, previous[i]]));
    const candidateDistance = candidate === null ? null : serializeDistance(candidate, places);
    steps.push({
      schemaVersion: '1.0', algorithm: 'dijkstra', stepIndex: steps.length,
      sourceVersion: SOURCE_VERSION, event, lineId,
      variables: { dist: distDisplay, previous: prevDisplay, visited: Array.from(visited), currentNode, currentEdge, candidateDistance },
      description, done, result: done ? distDisplay : null
    });
  }
  record('init', 'init', '初始化 Dijkstra。');
  record('init-dist', 'init-dist', '初始化 dist。');
  dist[nodeIndex.get(start)] = 0n;
  record('start-dist', 'start-dist', '起点距离 0。');
  record('loop', 'loop', '进入循环。');

  for (let count = 0; count < n; count++) {
    let uIdx = -1;
    for (let i = 0; i < n; i++) {
      if (!visited.has(nodes[i]) && dist[i] !== null && (uIdx < 0 || dist[i] < dist[uIdx])) uIdx = i;
    }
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
      const v = nodes[vIdx];
      const edge = graph[uIdx][vIdx];
      if (edge === null || visited.has(v)) continue;

      const candidate = dist[uIdx] + edge.units;
      const currentEdge = [u, v, edge.weight];
      record('check-relax', 'candidate', `检查 ${u}->${v}。`, u, currentEdge, candidate);
      if (dist[vIdx] === null || candidate < dist[vIdx]) {
        dist[vIdx] = candidate;
        previous[vIdx] = u;
        record('update-dist', 'update-dist', `更新 ${v}。`, u, currentEdge, candidate);
      }
    }
  }
  record('end', 'end', `结束。`);
  return { steps, result: steps[steps.length - 1].variables.dist, sourceVersion: SOURCE_VERSION, sourceLines: SOURCE_LINES };
}
