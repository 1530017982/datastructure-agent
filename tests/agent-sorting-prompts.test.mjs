import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildPrompt } from '../backend/src/agent/prompt.js';
import { sortingStepPrompt } from '../frontend/src/features/agent/sorting-prompts.js';
import { generateBubbleSteps } from '../shared/algorithms/bubbleSort.js';
import { generateBinaryInsertionSortSteps } from '../shared/algorithms/final/a/binary-insertion-sort.js';
import { generateHeapSortSteps } from '../shared/algorithms/final/a/heap-sort.js';
import { generateInsertionSortSteps } from '../shared/algorithms/final/a/insertion-sort.js';
import { generateMergeSortSteps } from '../shared/algorithms/final/a/merge-sort.js';
import { generateQuickSortSteps } from '../shared/algorithms/final/a/quick-sort.js';
import { generateSelectionSortSteps } from '../shared/algorithms/final/a/selection-sort.js';
import { generateShellSortSteps } from '../shared/algorithms/final/a/shell-sort.js';
import { generateMultiwayMergeSteps } from '../shared/algorithms/final/c/multiway-merge.js';
import { generateOptimalMergeTreeSteps } from '../shared/algorithms/final/c/optimal-merge-tree.js';
import { generateReplacementSelectionSteps } from '../shared/algorithms/final/c/replacement-selection.js';
import { generateCountingSortSteps } from '../shared/algorithms/final/e/counting-sort.js';
import { generateRadixSortSteps } from '../shared/algorithms/final/e/radix-sort.js';

test('all 13 sorting entries provide the same step guidance to the workbench and model prompt', () => {
  const array = [4, 2, 7, 1, 5, 3, 2];
  const fixtures = [
    [generateBubbleSteps, array],
    [generateInsertionSortSteps, array],
    [generateBinaryInsertionSortSteps, array],
    [generateShellSortSteps, array],
    [generateSelectionSortSteps, array],
    [generateQuickSortSteps, array],
    [generateHeapSortSteps, array],
    [generateMergeSortSteps, array],
    [generateRadixSortSteps, { list: [21, 3, 21, 10] }],
    [generateCountingSortSteps, { list: [2, -1, 2, 0] }],
    [generateMultiwayMergeSteps, { runs: [[1, 3], [], [1, 4], [0, 5]], k: 2 }],
    [generateReplacementSelectionSteps, { array: [4, 5, 1, 2, 6], capacity: 2 }],
    [generateOptimalMergeTreeSteps, { weights: [2, 2, 4] }],
  ];

  for (const [generate, input] of fixtures) {
    const trace = generate(input);
    const run = { ...trace, algorithm: trace.steps[0].algorithm, input };
    for (const step of run.steps) {
      const guidance = sortingStepPrompt(run.algorithm, step);
      const context = run.algorithm + ' ' + step.event + ' ' + step.lineId;
      assert.ok(guidance, context);
      assert.notEqual(guidance.question, '这一步改变了什么？', context);
      const [, prompt] = buildPrompt(run, step, 2, guidance.question);
      assert.ok(prompt.content.includes(guidance.guide), context);
    }
  }
});

test('sorting prompts distinguish the heap swap operations and leave non-sorting steps to their own guidance', () => {
  const { steps } = generateHeapSortSteps([4, 2, 7, 1, 5]);
  const root = steps.find(step => step.event === 'swap' && step.lineId === 'swap-root');
  const node = steps.find(step => step.event === 'swap' && step.lineId === 'swap-node');
  assert.match(sortingStepPrompt('heap-sort', root).question, /堆顶/);
  assert.match(sortingStepPrompt('heap-sort', node).question, /子树/);
  assert.equal(sortingStepPrompt('binary-search', root), null);
});

test('counting sort sends the count state at the selected step without including later changes', () => {
  const input = { list: [4999, 0] };
  const run = { ...generateCountingSortSteps(input), algorithm: 'counting-sort', input };
  const first = run.steps.find(step => step.event === 'count_inc');
  const [, prompt] = buildPrompt(run, first, 2, '现在的计数表是什么？');
  const data = prompt.content.match(/当前计数表[^\r\n]+: (\[[^\r\n]+\])/);
  assert.ok(data);
  assert.deepEqual(JSON.parse(data[1]), [
    { from: 0, to: 4998, count: 0 },
    { from: 4999, to: 4999, count: 1 },
  ]);
});
