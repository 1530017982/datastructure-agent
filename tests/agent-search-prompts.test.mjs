import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildPrompt } from '../backend/src/agent/prompt.js';
import { describeSearchStep } from '../frontend/src/features/workbench/search-step.js';
import { generateSteps as binarySearch } from '../shared/algorithms/binarySearch.js';
import { generateLinearSearchSteps as linearSearch } from '../shared/algorithms/final/d/linear-search.js';
import { generateBlockSearchSteps as blockSearch } from '../shared/algorithms/final/d/block-search.js';
import { generateBinarySearchTreeSteps as binarySearchTree } from '../shared/algorithms/final/g/binary-search-tree.js';
import { generateBTreeSteps as bTree } from '../shared/algorithms/final/c/b-tree.js';
import { generateBPlusTreeSteps as bPlusTree } from '../shared/algorithms/final/c/b-plus-tree.js';
import { generateAvlSteps as avl } from '../shared/algorithms/final/d/avl-tree.js';
import { generateRedBlackSteps as redBlack } from '../shared/algorithms/final/d/red-black-tree.js';
import { generateHashLinearProbingSteps as linearProbing } from '../shared/algorithms/final/d/hash-linear-probing.js';
import { generateHashQuadraticProbingSteps as quadraticProbing } from '../shared/algorithms/final/d/hash-quadratic-probing.js';
import { generateHashDoubleHashingSteps as doubleHashing } from '../shared/algorithms/final/d/hash-double-hashing.js';
import { generateHashChainingSteps as chaining } from '../shared/algorithms/final/d/hash-chaining.js';

const treeInput = { keys: [0, 1, 2, 3, 4, 5, 6, 7, 1, 8, 9, 10], queries: [0, 2, -1, 11], t: 2 };
const blockInput = { blocks: [[-1], [], [2, 0], [7, 5]], target: 0 };
const quadraticInput = { keys: [0, 7, 14, 21, 28, 0], capacity: 7, target: 0 };

test('chapter 7 feeds the current replay explanation and question into the model prompt for all 12 entries', () => {
  const fixtures = [
    [binarySearch, [[0, 2, 4, 6, 8], 6], [[], 1], [[0, 2, 4, 6, 8], 0], [[1], 0]],
    [linearSearch, [{ array: [0, 0, -1], target: 0 }], [{ array: [2, -1], target: 0 }]],
    [blockSearch, [blockInput], [{ ...blockInput, target: 1 }], [{ ...blockInput, target: 9 }], [{ blocks: [[]], target: 0 }]],
    [binarySearchTree, [{ operations: [['insert', 0], ['insert', 1], ['insert', -2], ['insert', 0], ['search', 0], ['search', -1]]
      .map(([type, key]) => ({ type, key })) }]],
    [bTree, [treeInput], [{ keys: [], queries: [0] }]],
    [bPlusTree, [treeInput], [{ keys: [], queries: [0] }]],
    [avl, [{ keys: [30, 10, 20, 0, 20], target: 0 }], [{ keys: [10, 30, 20], target: 0 }], [{ keys: [2, 1, 0] }], [{ keys: [0, 1, 2] }]],
    [redBlack, [{ keys: [30, 10, 20, 15, 0, 20], target: 0 }], [{ keys: [10, 30, 20], target: 0 }], [{ keys: [0] }]],
    [linearProbing, [{ keys: [0, 3, 0, 6, 9], capacity: 3, target: 0 }], [{ keys: [0], capacity: 3, target: 3 }]],
    [quadraticProbing, [quadraticInput], [{ ...quadraticInput, target: 28 }], [{ ...quadraticInput, target: 1 }]],
    [doubleHashing, [{ keys: [0, -3, 0, 3, 6], capacity: 3, target: 0 }], [{ keys: [0], capacity: 3 }]],
    [chaining, [{ keys: [0, 3, 0, -3], bucketCount: 3, target: 0 }], [{ keys: [0], bucketCount: 3, target: 3 }],
      [{ keys: [0], bucketCount: 3, target: 1 }], [{ keys: [0], bucketCount: 3 }]],
  ];

  for (const [generate, ...inputs] of fixtures) {
    for (const args of inputs) {
      const trace = generate(...args);
      const run = { ...trace, algorithm: trace.steps[0].algorithm, input: args[0] };
      for (const step of run.steps) {
        const context = `${run.algorithm} ${step.event} (${step.lineId})`;
        const { question, detail } = describeSearchStep(step, run.steps[step.stepIndex - 1]) ?? {};
        assert.match(question, /？$/, context);
        assert.ok(detail, context);
        assert.doesNotMatch(detail, /undefined|NaN|\bnull\b/, context);
        const [, prompt] = buildPrompt(run, step, 2, '解释当前步骤');
        assert.ok(prompt.content.includes(`优先解释：${question}`), context);
        assert.ok(prompt.content.includes(`本步核对信息: ${JSON.stringify([detail])}`), context);
      }
    }
  }
});

test('search explanations distinguish bounds, zero results, splits, and exhausted probe sequences', () => {
  const detail = (run, event) => {
    const step = run.steps.find(entry => entry.event === event);
    return describeSearchStep(step, run.steps[step.stepIndex - 1]).detail;
  };
  assert.match(detail(binarySearch([0, 2, 4, 6], 4), 'move-left'), /A\[1\] = 2 < 4.*排除 \[0, 1\].*\[2, 3\]/);
  assert.match(detail(binarySearch([0, 2, 4, 6], 0), 'move-right'), /A\[1\] = 2 > 0.*排除 \[1, 3\].*\[0, 0\]/);
  assert.match(detail(linearSearch({ array: [0, 0], target: 0 }), 'found'), /首个相等元素的下标 0/);
  assert.match(detail(blockSearch(blockInput), 'found'), /块 2 内下标 1.*展开数组下标 2/);
  assert.match(detail(bTree(treeInput), 'split-root'), /从原结点移入新根/);
  assert.match(detail(bPlusTree(treeInput), 'split-leaf'), /仍留在叶中.*父结点.*接到右叶/);
  assert.match(detail(avl({ keys: [30, 10, 20] }), 'rotate'), /LR.*右旋.*当前平衡因子为 0/);
  assert.match(detail(quadraticProbing(quadraticInput), 'probe-exhausted'), /只覆盖 4 个槽.*3 个空槽/);
  assert.match(detail(quadraticProbing(quadraticInput), 'found'), /键 0，返回槽位 0/);
  assert.match(detail(chaining({ keys: [0], bucketCount: 3, target: 0 }), 'found'), /键 0，返回桶号 0/);
});
