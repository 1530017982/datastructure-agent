import { createArrayAnimationRow } from './array-animation-row.js';
import { treeQueryResults } from './c-state-table.js';

function branchText(keys, index, key, bPlus) {
  if (!keys.length) return `进入第 ${index} 个孩子`;
  const lower = keys[index - 1];
  const upper = keys[index];
  if (bPlus && key === lower) return `等于索引键 ${lower}，走右侧第 ${index} 个孩子`;
  const range = lower == null ? `小于 ${upper}` : upper == null ? `${bPlus ? '大于或等于' : '大于'} ${lower}`
    : bPlus ? `${lower} ≤ 键 < ${upper}` : `介于 ${lower} 和 ${upper} 之间`;
  return `第 ${index} 个孩子 · ${range}`;
}

function describeAction(step, node, { bPlus, newRoot, keyIndex }) {
  const v = step.variables;
  if (step.event === 'split-leaf') return `${v.split.promoted} 复制到${newRoot ? '新根' : '父结点'} #${v.split.parent}，右叶仍保留该键`;
  if (v.split) return `${v.split.promoted} 提升到${newRoot ? '新根' : '父结点'} #${v.split.parent}`;
  if (step.event === 'descend') return branchText(node.keys, v.childIndex, v.key, bPlus);
  if (step.event === 'compare') {
    const current = node.keys[v.index];
    if (v.key === current) return `${v.key} = ${current}，找到目标键`;
    if (v.key < current) return `${v.key} < ${current}，停止向右扫描`;
    const next = v.index + 1 < node.keys.length ? '继续比较下一个键' : '到达结点右端';
    return `${v.key} > ${current}，${next}`;
  }
  if (step.event === 'insert' || step.event === 'insert-overflow') {
    const location = `在叶结点 #${node.id} 的下标 ${keyIndex} 插入`;
    return step.event === 'insert-overflow' ? `${location}，暂存 ${node.keys.length} 个键，下一步分裂` : location;
  }
  if (step.event === 'new-root') return `新根为 #${v.root}`;
  if (step.event === 'found') return `命中${bPlus ? '叶' : ''}结点 #${node.id} 的下标 ${v.index}`;
  if (step.event === 'not-found') return bPlus && node ? `在叶结点 #${node.id} 查找，未命中` : '查找结束，未命中';
  if (step.event === 'duplicate') return '键已存在，保留原结点';
  if (step.event === 'init') return bPlus ? `内部结点最多 ${v.order} 个孩子，叶结点最多 ${v.leafCapacity} 个键`
    : `最小度数 ${v.t}，每个结点最多 ${v.maxKeys} 个键`;
  return '';
}

export function createBTreeState(run) {
  const bPlus = run.algorithm === 'b-plus-tree';
  const prefix = bPlus ? 'c-b-plus-tree' : 'c-b-tree';
  const element = document.createElement('div');
  element.className = 'c-b-tree-state';
  const operation = document.createElement('div');
  operation.className = 'c-b-tree-operation';
  operation.innerHTML = '<h3>当前操作</h3><strong></strong><p></p>';
  const title = operation.querySelector('strong');
  const detail = operation.querySelector('p');
  const keyRow = createArrayAnimationRow(`${prefix}-keys`);
  const siblingRows = ['left', 'right', 'parent'].map(side => ({ side, row: createArrayAnimationRow(`${prefix}-${side}`) }));
  const queryResults = document.createElement('div');
  queryResults.className = 'c-b-tree-queries';
  element.append(operation, keyRow.element, ...siblingRows.map(({ row }) => row.element), queryResults);
  let splitting = false;

  return {
    element,
    label: bPlus ? 'B+ 树操作与结点键' : 'B 树操作与结点键',
    canvasLabel: bPlus ? 'B+ 树整图' : 'B 树整图',
    showStep(step) {
      const v = step.variables;
      const node = v.nodes.find(item => item.id === (v.currentNode ?? v.path.at(-1)));
      const inserting = step.event === 'insert' || step.event === 'insert-overflow';
      const keyIndex = v.index ?? (bPlus && inserting ? node.keys.indexOf(v.key) : undefined);
      const leafSplit = step.event === 'split-leaf';
      const newRoot = step.event === 'split-root' || (bPlus && v.split && v.root !== run.steps[step.stepIndex - 1]?.variables.root);
      title.textContent = v.key == null ? step.done ? '操作完成' : '准备建树' : `${v.phase === 'search' ? '查找' : '插入'} ${v.key}`;
      detail.textContent = describeAction(step, node, { bPlus, newRoot, keyIndex });
      detail.hidden = !detail.textContent;
      queryResults.hidden = !step.done || !step.result.queries.length;
      if (step.done) queryResults.replaceChildren(treeQueryResults(step.result.queries));
      if (!step.stepIndex || splitting !== Boolean(v.split)) keyRow.rewind();
      splitting = Boolean(v.split);
      element.dataset.split = String(splitting);

      if (v.split) {
        const left = v.nodes.find(item => item.id === v.split.left);
        const right = v.nodes.find(item => item.id === v.split.right);
        const index = left.keys.length;
        keyRow.show({ title: `${leafSplit ? '叶结点' : bPlus ? '内部结点' : '满结点'} #${left.id} 分裂前`,
          values: leafSplit ? [...left.keys, ...right.keys] : [...left.keys, v.split.promoted, ...right.keys], focus: index,
          roles: { added: left.keys.map((_, i) => i), swap: index,
            focus2: right.keys.map((_, i) => index + i + (leafSplit ? 0 : 1)).filter(i => i !== index) } });
      } else {
        const separators = step.event === 'descend' ? [v.childIndex - 1, v.childIndex].filter(index => index >= 0 && index < node.keys.length) : [];
        const equalIndex = bPlus && step.event === 'descend' && node.keys[v.childIndex - 1] === v.key ? v.childIndex - 1 : undefined;
        const roles = inserting ? { added: keyIndex } : step.event === 'found' ? { done: keyIndex }
          : { swap: keyIndex ?? equalIndex, focus2: separators.filter(index => index !== equalIndex) };
        const kind = bPlus ? node?.leaf ? '叶结点' : '内部索引' : '结点';
        keyRow.show({ title: node ? `${kind} #${node.id} 的键` : '结点键', values: node?.keys ?? [], roles,
          focus: keyIndex ?? equalIndex ?? separators.at(-1), emptyText: v.root == null ? '树为空' : '等待选择结点' });
      }
      keyRow.element.hidden = step.done;
      for (const { side, row } of siblingRows) {
        row.element.hidden = !v.split;
        if (!v.split) { row.clear(); continue; }
        const part = v.nodes.find(item => item.id === v.split[side]);
        const name = side === 'left' ? leafSplit ? '左叶' : '左结点'
          : side === 'right' ? leafSplit ? '右叶' : '右结点' : newRoot ? '新根' : '父结点';
        const copied = side === 'parent' || (leafSplit && side === 'right');
        const promoted = copied ? part.keys.indexOf(v.split.promoted) : undefined;
        const indices = part.keys.map((_, i) => i).filter(i => i !== promoted);
        row.show({ title: `${name} #${part.id}`, values: part.keys, focus: promoted,
          roles: { added: side === 'left' ? indices : [], focus2: side === 'right' ? indices : [], swap: promoted } });
      }
    },
    destroy() { keyRow.clear(); siblingRows.forEach(({ row }) => row.clear()); },
  };
}
