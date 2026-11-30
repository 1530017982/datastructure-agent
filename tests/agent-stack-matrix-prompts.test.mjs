import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildPrompt } from '../backend/src/agent/prompt.js';
import { eAlgorithmsIn } from '../frontend/src/features/workbench/e-algorithms.js';
import { fAlgorithm, fAlgorithmIds } from '../frontend/src/features/workbench/f-algorithms.js';
import { describeStackMatrixStep, stackMatrixStepPrompt } from '../frontend/src/features/workbench/stack-matrix-step.js';
import { generateBracketMatchingSteps as bracket } from '../shared/algorithms/final/f/bracket-matching.js';
import { generateInfixToPostfixSteps as convert } from '../shared/algorithms/final/f/infix-to-postfix.js';
import { generateExpressionEvaluationSteps as evaluate } from '../shared/algorithms/final/f/expression-evaluation.js';
import { generateSparseMatrixTransposeSteps as transpose } from '../shared/algorithms/final/e/sparse-matrix-transpose.js';

const matrix = { rows: 3, cols: 4, triples: [{ i: 2, j: 0, e: -3 }, { i: 1, j: 3, e: 7 }, { i: 0, j: 0, e: 8 }] };
const samples = [
  [bracket, ...['😀 ([{}])', '([)]', '😀]', '((', ''].map(text => ({ text }))],
  [convert, ...['12+3*(4-2)', '8/4/2', '2*3+4', '(1+2', '1+2)', '1 2', '1+', '2147483648+1'].map(expression => ({ expression }))],
  [evaluate, { expression: '8/(2-3)', mode: 'infix' },
    ...['8 2 3 - /', '1 0 /', '2 +', '2 3', '23+', '0'].map(expression => ({ expression, mode: 'postfix' }))],
  [transpose, matrix, { rows: 2, cols: 0, triples: [] }, { rows: 1, cols: 1, triples: [] },
    { rows: 2, cols: 65, triples: [] }, { ...matrix, triples: [matrix.triples[0], matrix.triples[0]] },
    { ...matrix, triples: [{ i: 3, j: 0, e: 3 }] }],
];

function createRun(generate, input) {
  const trace = generate(input);
  return { ...trace, algorithm: trace.steps[0].algorithm, input };
}

test('chapter 3 uses the current question and deterministic replay detail in the model prompt', () => {
  const covered = new Set();
  for (const [generate, ...inputs] of samples) {
    for (const input of inputs) {
      const run = createRun(generate, input);
      covered.add(run.algorithm);
      for (const step of run.steps) {
        const context = `${run.algorithm} ${step.event} (${step.lineId})`;
        const guidance = stackMatrixStepPrompt(step);
        const detail = describeStackMatrixStep(run, step);
        assert.match(guidance?.question, /？$/, context);
        assert.ok(detail, context);
        assert.doesNotMatch(detail, /undefined|NaN|\bnull\b/, context);
        const [, prompt] = buildPrompt(run, step, 2, '解释当前步骤');
        assert.ok(prompt.content.includes('优先解释：' + guidance.question), context);
        assert.ok(prompt.content.includes('本步核对信息: ' + JSON.stringify([detail])), context);
      }
    }
  }
  assert.deepEqual(covered, new Set([
    ...fAlgorithmIds.filter(id => fAlgorithm(id).chapter === 3),
    ...eAlgorithmsIn('matrix').map(([id]) => id),
  ]));
});

test('chapter 3 details distinguish actual stack contents, failures, and transpose write cursors', () => {
  const detail = (generate, input, event) => {
    const run = createRun(generate, input);
    return describeStackMatrixStep(run, run.steps.find(step => step.lineId === event || step.event === event));
  };
  assert.match(detail(bracket, { text: '😀()' }, 'pop'), /下标 2.*与下标 1 的栈顶.*剩余 0/);
  assert.match(detail(bracket, { text: '([)]' }, 'mismatch'), /下标 2.*栈顶是下标 1.*需要「\]」/);
  assert.match(detail(bracket, { text: '😀]' }, 'mismatch'), /下标 1.*栈为空/);
  assert.match(detail(convert, { expression: '8/4/2' }, 'precedence'), /优先级相同.*从左到右结合/);
  assert.match(detail(convert, { expression: '2*3+4' }, 'precedence'), /栈顶 \* 的优先级高于当前 \+/);
  assert.match(detail(evaluate, { expression: '8 3 -', mode: 'postfix' }, 'compute'), /8 - 3 = 5.*先弹出右操作数 3.*再弹出左操作数 8/);
  assert.match(detail(evaluate, { expression: '1/(2-2)' }, 'arithmetic'), /左操作数 1、右操作数 0.*除数为零.*没有将结果压回栈/);
  assert.match(detail(transpose, matrix, 'count_column'), /下标 0 的 \(0, 0, 8\).*num\[0\] 从 0 增至 1/);
  assert.match(detail(transpose, matrix, 'start_positions'), /cpos\[1\] = cpos\[0\] \+ num\[0\] = 0 \+ 2 = 2/);
  const run = createRun(transpose, matrix);
  const write = run.steps.find(step => step.event === 'write_out' && step.variables.col === 3);
  assert.match(describeStackMatrixStep(run, write), /\(1, 3, 7\) 变为 \(3, 1, 7\).*cpos\[3\] = 2.*out\[2\].*游标移到 3/);
});
