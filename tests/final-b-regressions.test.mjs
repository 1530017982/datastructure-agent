import test from 'node:test';
import assert from 'node:assert/strict';
import { handleCreateGraphRun } from '../backend/src/routes/runs.js';
import { validateRun } from '../frontend/src/features/workbench/input.js';
import { describeGraphStep } from '../frontend/src/features/visualization/graph-explanation.js';
import { graphStepPrompt } from '../frontend/src/features/workbench/graph-step-prompts.js';
import { graphAlgorithmIds } from '../frontend/src/features/workbench/graph-algorithms.js';
import { buildPrompt } from '../backend/src/agent/prompt.js';
import { generateUnionFindSteps } from '../shared/algorithms/final/b/union-find.js';
import { generateExpressionDagSteps } from '../shared/algorithms/final/f/expression-dag.js';
import { generateCriticalPathSteps } from '../shared/algorithms/final/f/critical-path.js';

function runGraph(algorithm, input) {
  const response = {
    writeHead(status) { this.status = status; },
    end(body) { this.body = JSON.parse(body); },
  };
  handleCreateGraphRun(response, JSON.stringify(input), algorithm);
  assert.equal(response.status, 200, JSON.stringify(response.body));
  return validateRun(response.body, algorithm);
}

test('图章节与并查集各入口的本步解释和问一步提示覆盖实际轨迹', () => {
  const nodes = ['A', 'B', 'C', 'D'];
  const graph = { nodes, start: 'A', directed: false, edges: [['A','B',1], ['B','C',2], ['A','C',4]] };
  const unweighted = graph.edges.map(([u, v]) => [u, v]);
  const union = { elements: nodes, operations: [['union','A','B'], ['union','C','D'], ['union','A','C'], ['find','D'], ['union','A','D']] };
  const dag = { expression: '(2+3)*(2+3)+4+5' };
  const critical = { nodes, directed: true, edges: [['A','B',0.1], ['B','C',0.2], ['A','C',0.2]] };
  const cycle = [['A','B'], ['B','A']];
  const cyclicCritical = { ...critical, edges: cycle.map(edge => [...edge, 1]) };
  const runs = [
    runGraph('bfs', { ...graph, edges: unweighted }),
    runGraph('dfs', { ...graph, edges: unweighted }),
    ...['prim', 'kruskal', 'dijkstra', 'floyd'].map(id => runGraph(id, graph)),
    runGraph('floyd', { nodes, directed: true, edges: [['A','B',1], ['B','A',-2]] }),
    runGraph('topological-sort', { nodes, directed: true, edges: unweighted }),
    runGraph('topological-sort', { nodes, directed: true, edges: cycle }),
    { algorithm: 'union-find', input: union, ...generateUnionFindSteps(union) },
    { algorithm: 'expression-dag', input: dag, ...generateExpressionDagSteps(dag) },
    { algorithm: 'expression-dag', input: { expression: '1/0' }, ...generateExpressionDagSteps({ expression: '1/0' }) },
    { algorithm: 'critical-path', input: critical, ...generateCriticalPathSteps(critical) },
    { algorithm: 'critical-path', input: cyclicCritical, ...generateCriticalPathSteps(cyclicCritical) },
  ];
  for (const run of runs) {
    for (const step of run.steps) {
      const context = run.algorithm + ' ' + step.event + ' ' + step.lineId;
      const prompt = graphStepPrompt(step);
      const { detail } = describeGraphStep(run, step);
      assert.ok(prompt?.question && detail?.trim(), context);
      assert.doesNotMatch(detail, /undefined|NaN/, context);
      const [, message] = buildPrompt(run, step, 2, prompt.question);
      assert.ok(message.content.includes(prompt.guide), context);
      assert.ok(message.content.includes(JSON.stringify([detail])), context);
    }
  }
  assert.deepEqual([...new Set(runs.map(run => run.algorithm))].sort(),
    [...graphAlgorithmIds, 'union-find', 'expression-dag', 'critical-path'].sort());
});

test('关键路径小数时刻和并查集压缩提示使用实际状态', () => {
  const input = { nodes: ['A','B','C'], edges: [['A','B',0.1], ['B','C',0.2]], directed: true };
  const critical = { algorithm: 'critical-path', input, ...generateCriticalPathSteps(input) };
  const earliest = critical.steps.find(step => step.event === 'earliest' && step.variables.currentEdge[0] === 'B');
  assert.match(describeGraphStep(critical, earliest).detail, /0\.1 \+ 0\.2 = 0\.3[。]/);
  const union = { elements: ['A','B','C','D'], operations: [['union','A','B'], ['union','C','D'], ['union','A','C'], ['find','D']] };
  const dsu = { algorithm: 'union-find', input: union, ...generateUnionFindSteps(union) };
  const compress = dsu.steps.find(step => step.event === 'path-compress');
  assert.match(describeGraphStep(dsu, compress).detail, /D → C → A.*D 的父指针现在直接指向 A/);
  assert.equal(describeGraphStep(dsu, compress).detail, describeGraphStep(dsu, dsu.steps[compress.stepIndex - 1]).detail);
});

test('Floyd 区分小数零权环和真实负权环', () => {
  const input = {
    nodes: ['A', 'B', 'C'],
    directed: true,
    edges: [['A', 'B', 0.3], ['B', 'C', -0.1], ['C', 'A', -0.2]],
  };
  const zero = runGraph('floyd', input);
  assert.deepEqual(zero.result, ['0, 0.3, 0.2', '-0.3, 0, -0.1', '-0.2, 0.1, 0']);
  assert.deepEqual(zero.steps.at(-1).result, zero.result);

  input.edges[2][2] = -0.20000000000000004;
  const negative = runGraph('floyd', input);
  assert.equal(negative.result, 'Has Negative Cycle');
  assert.equal(negative.steps.at(-1).lineId, 'negative-cycle');
});

test('Dijkstra 比较精确的小数路径并同步更新前驱和讲解', () => {
  const run = runGraph('dijkstra', {
    nodes: ['S', 'A', 'B', 'T', 'X'], start: 'S', directed: true,
    edges: [['S', 'A', 1e11], ['S', 'B', 1e11], ['A', 'T', 0.000002], ['B', 'T', 0.000001]],
  });
  const check = run.steps.find(step => step.event === 'check-relax' && step.variables.currentEdge[0] === 'B');
  const update = run.steps[check.stepIndex + 1];
  assert.equal(run.result.T, '100000000000.000001');
  assert.equal(run.result.X, '∞');
  assert.equal(run.steps.at(-1).variables.previous.T, 'B');
  assert.equal(check.variables.dist.T, '100000000000.000002');
  assert.equal(check.variables.candidateDistance, run.result.T);
  assert.equal(update.event, 'update-dist');
  assert.equal(update.variables.candidateDistance, run.result.T);
  assert.match(describeGraphStep(run, check).detail, /100000000000 \+ 0\.000001 = 100000000000\.000001。/);
  assert.match(run.sourceLines.find(line => line.lineId === check.lineId).text, /Distance candidate/);
});

test('Dijkstra 保留可无损显示的数字，正确处理零权和科学记数法', () => {
  const run = runGraph('dijkstra', {
    nodes: ['A', 'B', 'C', 'D', 'E'], start: 'A', directed: false,
    edges: [['B', 'A', 0.1], ['B', 'C', 0.2], ['C', 'D', 0], ['A', 'E', 1e-7]],
  });
  assert.deepEqual(run.result, { A: 0, B: 0.1, C: 0.3, D: 0.3, E: 1e-7 });
  const check = run.steps.find(step => step.event === 'check-relax' && step.variables.currentEdge[1] === 'C');
  assert.match(describeGraphStep(run, check).detail, /0\.1 \+ 0\.2 = 0\.3。/);
});

test('Floyd 的矩阵和讲解共享精确的候选距离', () => {
  const nodes = ['A', 'B', 'C', 'D'];
  const run = runGraph('floyd', {
    nodes, directed: true, edges: [['A', 'B', 0.1], ['B', 'C', 0.2]],
  });
  const update = run.steps.find(step => step.event === 'update');
  assert.equal(update.variables.candidateDistance, '0.3');
  assert.equal(run.result[0], '0, 0.1, 0.3, ∞');
  assert.match(describeGraphStep(run, update).detail, /0\.1 \+ 0\.2 = 0\.3，/);

  const scientific = runGraph('floyd', {
    nodes, directed: true, edges: [['A', 'B', 1e-7], ['B', 'C', 2e-7]],
  });
  assert.equal(scientific.result[0], '0, 0.0000001, 0.0000003, ∞');
});

test('Kruskal 保存含连字符顶点名的完整选边', () => {
  const edges = [['A-B', 'C', 1], ['A', 'B-C', 2]];
  const run = runGraph('kruskal', {
    nodes: ['A-B', 'C', 'A', 'B-C'], directed: false, edges,
  });
  assert.deepEqual(run.result, { selectedEdges: edges, totalWeight: 3, isForest: true });
  assert.deepEqual(run.steps.at(-1).variables.selectedEdges, edges);
  assert.deepEqual(run.steps.find(step => step.event === 'sort').variables.sortedEdges, edges);
  assert.deepEqual(run.steps.find(step => step.event === 'union').variables.selectedEdges, [edges[0]]);
  assert.deepEqual(run.steps[0].variables.selectedEdges, []);
});
