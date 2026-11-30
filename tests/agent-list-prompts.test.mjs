import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildPrompt } from '../backend/src/agent/prompt.js';
import { eAlgorithmsIn } from '../frontend/src/features/workbench/e-algorithms.js';
import { describeListStep, listStepPrompt } from '../frontend/src/features/workbench/list-step.js';
import { generateArrayListReverseSteps } from '../shared/algorithms/final/e/array-list-reverse.js';
import { generateArrayListDeleteRangeSteps } from '../shared/algorithms/final/e/array-list-delete-range.js';
import { generateSinglyLinkedInsertSteps } from '../shared/algorithms/final/e/singly-linked-list-insert.js';
import { generateSinglyLinkedListDeleteSteps } from '../shared/algorithms/final/e/singly-linked-list-delete.js';
import { generateSinglyLinkedListReverseSteps } from '../shared/algorithms/final/e/singly-linked-list-reverse.js';
import { generateKthFromEndSteps } from '../shared/algorithms/final/e/kth-from-end.js';

const samples = [
  [generateArrayListReverseSteps, { list: [] }, { list: [0] }, { list: [0, 0, -1] }, { list: [1, 2, 3, 4] }],
  [generateArrayListDeleteRangeSteps, { list: [], left: 0, right: 0 }, { list: [1, 2], left: 1, right: 0 },
    { list: [1, 2, 3, 4, 5], left: 1, right: 2 }, { list: [0], left: 0, right: 0 }, { list: [1, 2], left: 1, right: 1 }],
  [generateSinglyLinkedInsertSteps, { list: [], pos: 0, value: 0 }, { list: [7], pos: 0, value: 7 },
    { list: [1, 1], pos: 1, value: 1 }, { list: [1, 1], pos: 2, value: 0 }, { list: [], pos: 1, value: 0 }],
  [generateSinglyLinkedListDeleteSteps, { list: [], pos: 0 }, { list: [0], pos: 0 },
    { list: [7, 7, 7], pos: 1 }, { list: [7, 8, 9], pos: 2 }, { list: [7, 8], pos: 2 }],
  [generateSinglyLinkedListReverseSteps, { list: [] }, { list: [0] }, { list: [9, 9, 1] }],
  [generateKthFromEndSteps, { list: [], k: 1 }, { list: [1], k: 0 }, { list: [1], k: 2 },
    { list: [0, 1, 1], k: 3 }, { list: [0, 1, 1], k: 1 }, { list: [0, 1, 1], k: 2 }],
];

function createRun(generate, input) {
  const trace = generate(input);
  return { ...trace, algorithm: trace.steps[0].algorithm, input };
}

test('all chapter 2 workbench events give the AI the current question and deterministic explanation', () => {
  const covered = new Set();
  for (const [generate, ...inputs] of samples) {
    for (const input of inputs) {
      const run = createRun(generate, input);
      covered.add(run.algorithm);
      for (const step of run.steps) {
        const context = `${run.algorithm} ${step.event}`;
        const guidance = listStepPrompt(step);
        const detail = describeListStep(run, step);
        assert.match(guidance?.question, /？$/, context);
        assert.ok(detail, context);
        assert.doesNotMatch(detail, /undefined|NaN|\bnull\b/, context);
        const [, prompt] = buildPrompt(run, step, 2, '解释当前步骤');
        assert.ok(prompt.content.includes('优先解释：' + guidance.question), context);
        assert.ok(prompt.content.includes('本步核对信息: ' + JSON.stringify([detail])), context);
      }
    }
  }
  assert.deepEqual(covered, new Set(eAlgorithmsIn('list').map(([id]) => id)));
});

test('list explanations show actual writes and links, and distinguish node zero from NULL', () => {
  const detail = (generate, input, event) => {
    const run = createRun(generate, input);
    return describeListStep(run, run.steps.find(step => step.event === event));
  };
  assert.match(detail(generateArrayListReverseSteps, { list: [0, 4, 8] }, 'loop-swap'), /A\[0\] 与 A\[2\].*本步后分别为 8 和 0.*中间的 A\[1\] 保持原位/);
  const range = { list: [-1, 1, 2, 0], left: 1, right: 2 };
  assert.match(detail(generateArrayListDeleteRangeSteps, range, 'move-loop'), /A\[3\] = 0，写入 A\[1\].*3 − 2 = 1.*逻辑长度此时仍为 4/);
  assert.match(detail(generateArrayListDeleteRangeSteps, range, 'update-len'), /从 4 减为 2.*从 A\[2\] 起.*无效/);
  assert.match(detail(generateSinglyLinkedInsertSteps, { list: [0], pos: 0, value: 7 }, 'link_head_insert'), /#1 的 next 接到原链头 #0.*head 改为 #1/);
  assert.match(detail(generateSinglyLinkedInsertSteps, { list: [0], pos: 1, value: 0 }, 'link_mid_insert'), /原后继 NULL.*前驱 #0 的 next 指向 #1.*尾插/);
  assert.match(detail(generateSinglyLinkedListDeleteSteps, { list: [3, 3, 3], pos: 1 }, 'delete_mid'), /前驱 #0 的 next 从 #1 改指向 #2/);
  assert.match(detail(generateSinglyLinkedListReverseSteps, { list: [0, 0] }, 'reverse_link'), /#0 的 next 从 #1 改为 NULL.*已保存原后继 #1/);
  assert.match(detail(generateKthFromEndSteps, { list: [0, 6], k: 2 }, 'done'), /fast 为 NULL，slow 指向 #0.*共有 2 个结点.*结果值为 0/);
});
