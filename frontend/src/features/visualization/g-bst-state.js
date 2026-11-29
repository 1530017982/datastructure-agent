import { operationResultText, operationText } from '../workbench/g-state.js';
import { createArrayAnimationRow, arrayAnimationPitch } from './array-animation-row.js';

function comparisonText({ event, variables: v }) {
  const { currentNode, nodes, operation, edge } = v;
  const key = operation?.key;
  if (event === 'operation') return v.root == null ? '树为空，从根位置开始' : '从根结点开始';
  if (event === 'missing') return `遇到空链接，未找到 ${key}`;
  if (event === 'insert') {
    if (edge.side === 'root') return `${key} 成为根结点`;
    return `${key} 接到 ${nodes[edge.from].key} 的${edge.side === 'left' ? '左' : '右'}侧`;
  }
  if (currentNode == null) return '';
  const currentKey = nodes[currentNode].key;
  if (key === currentKey) return `${key} = ${currentKey}，${operation.type === 'search' ? '命中目标' : '保留原结点'}`;
  const less = key < currentKey;
  const vacancy = event === 'move' && edge.to == null ? '，遇到空链接' : '';
  return `${key} ${less ? '<' : '>'} ${currentKey}，往${less ? '左' : '右'}${vacancy}`;
}

export function createBstState(run) {
  const element = document.createElement('div');
  element.className = 'g-bst-state';
  const operation = document.createElement('div');
  operation.className = 'g-bst-operation';
  operation.innerHTML = '<h3>当前操作</h3><strong></strong><p></p>';
  const action = operation.querySelector('strong');
  const comparison = operation.querySelector('p');
  const pitch = arrayAnimationPitch(run.result.inorder);
  const pathRow = createArrayAnimationRow('g-bst-path', pitch);
  const inorderRow = createArrayAnimationRow('g-bst-inorder', pitch);
  const lastResult = document.createElement('p');
  lastResult.className = 'g-bst-result';
  element.append(operation, pathRow.element, inorderRow.element, lastResult);
  const traversals = new WeakMap();

  return {
    element,
    label: '二叉排序树操作与比较路径',
    canvasLabel: '二叉排序树画布',
    showStep(step) {
      const v = step.variables;
      action.textContent = v.operation ? operationText(v.operation) : step.done ? '操作完成' : '等待操作';
      comparison.textContent = comparisonText(step);
      comparison.hidden = !comparison.textContent;
      lastResult.textContent = v.lastResult ? '最近结果 · ' + operationResultText(v.lastResult) : '';
      lastResult.hidden = !v.lastResult;
      if (!v.path.length) pathRow.rewind();
      if (!step.stepIndex || step.done) inorderRow.rewind();

      let inorder = traversals.get(v.nodes);
      if (!inorder) {
        inorder = [];
        function visit(id) {
          if (id == null) return;
          const node = v.nodes[id];
          visit(node.left);
          inorder.push(node.key);
          visit(node.right);
        }
        visit(v.root);
        traversals.set(v.nodes, inorder);
      }
      const last = v.path.length - 1;
      const inserted = step.event === 'insert' ? inorder.indexOf(v.operation.key) : null;
      const hit = step.event === 'found' || step.event === 'duplicate';
      pathRow.show({ title: '比较路径', values: v.path.map(id => v.nodes[id].key), focus: last,
        roles: { swap: !hit && v.currentNode === v.path[last] ? last : null, done: hit ? last : null }, emptyText: '尚未比较结点' });
      inorderRow.show({ title: '中序结果', values: inorder, focus: inserted, roles: { added: inserted }, emptyText: '树为空' });
    },
    destroy() { pathRow.clear(); inorderRow.clear(); },
  };
}
