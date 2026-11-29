import { createArrayAnimationRow, arrayAnimationPitch } from './array-animation-row.js';
import { balancedTreeFrame, createBalancedTreeAnimation } from './d-balanced-tree.js';

const sideText = side => side === 'left' ? '左' : '右';
const rotationPlans = {
  LL: ['右旋失衡结点'],
  RR: ['左旋失衡结点'],
  LR: ['左旋失衡结点的左孩子', '右旋失衡结点'],
  RL: ['右旋失衡结点的右孩子', '左旋失衡结点'],
};

function rotationView(run, step, nodes) {
  const v = step.variables;
  if (step.event === 'unbalanced') {
    const pivot = nodes.get(v.unbalancedAt);
    const leftHeavy = pivot.bf > 0;
    const child = nodes.get(leftHeavy ? pivot.left : pivot.right);
    const type = leftHeavy ? (child.bf >= 0 ? 'LL' : 'LR') : (child.bf <= 0 ? 'RR' : 'RL');
    const grandchild = type[1] === 'L' ? child.left : child.right;
    return {
      type, completed: 0, pivot: pivot.key, child: child.key, grandchild,
      detail: `结点 ${pivot.key} 的 |BF| = ${Math.abs(pivot.bf)}，${leftHeavy ? '左' : '右'}孩子 ${child.key} 的 BF = ${child.bf}。`,
    };
  }
  if (!v.rotation) return null;
  const before = run.steps[step.stepIndex - 1].variables.nodes;
  const original = new Map(before.map(node => [node.key, node]));
  const type = v.rotation.slice(0, 2);
  const inner = step.event === 'rotate-inner';
  const outerLeft = type[0] === 'L';
  const unbalanced = original.get(v.unbalancedAt);
  const pivot = inner ? original.get(outerLeft ? unbalanced.left : unbalanced.right) : unbalanced;
  const leftTurn = inner ? outerLeft : !outerLeft;
  const risingSide = leftTurn ? 'right' : 'left';
  const movedSide = leftTurn ? 'left' : 'right';
  const promoted = original.get(pivot[risingSide]);
  const moved = promoted[movedSide];
  const parent = before.find(node => node.left === pivot.key || node.right === pivot.key);
  const side = parent?.left === pivot.key ? 'left' : 'right';
  return {
    type, completed: inner ? 1 : rotationPlans[type].length,
    pivot: pivot.key, promoted: promoted.key, moved,
    detail: parent
      ? `${promoted.key} 上升为子树根，接到 ${parent.key} 的${sideText(side)}侧。`
      : `${promoted.key} 上升为整棵树的新根。`,
    transfer: moved == null ? '' : `结点 ${moved} 改接到 ${pivot.key} 的${sideText(risingSide)}侧。`,
  };
}

function createAvlState(run, describe) {
  const element = document.createElement('div');
  element.className = 'd-avl-state';
  element.innerHTML = `
    <div class="d-balanced-operation">
      <h3>当前操作</h3>
      <strong data-avl-action></strong>
      <p data-avl-summary></p>
    </div>
    <div class="d-avl-metrics" hidden>
      <h3 data-avl-node></h3>
      <dl>
        <div><dt>左子树高</dt><dd data-avl-left></dd></div>
        <div><dt>右子树高</dt><dd data-avl-right></dd></div>
        <div><dt>高度</dt><dd data-avl-height></dd></div>
        <div><dt>平衡因子 BF</dt><dd data-avl-balance></dd></div>
      </dl>
    </div>
    <div class="d-avl-rotation" hidden>
      <h3></h3>
      <ol></ol>
      <p data-avl-reconnect></p>
      <p data-avl-transfer></p>
    </div>
  `;
  const action = element.querySelector('[data-avl-action]');
  const summary = element.querySelector('[data-avl-summary]');
  const metrics = element.querySelector('.d-avl-metrics');
  const nodeLabel = metrics.querySelector('[data-avl-node]');
  const left = metrics.querySelector('[data-avl-left]');
  const right = metrics.querySelector('[data-avl-right]');
  const height = metrics.querySelector('[data-avl-height]');
  const balance = metrics.querySelector('[data-avl-balance]');
  const rotationPanel = element.querySelector('.d-avl-rotation');
  const title = rotationPanel.querySelector('h3');
  const plan = rotationPanel.querySelector('ol');
  const reconnect = rotationPanel.querySelector('[data-avl-reconnect]');
  const transfer = rotationPanel.querySelector('[data-avl-transfer]');
  const path = createArrayAnimationRow('d-avl-path', arrayAnimationPitch(run.input.keys));
  element.append(path.element);

  return {
    element,
    label: 'AVL 树操作、平衡因子与旋转',
    canvasLabel: 'AVL 树整图',
    showStep(step) {
      const v = step.variables;
      const { nodes, current, rotation } = describe(step);
      action.textContent = v.key == null ? (step.done ? '建树完成' : '创建空树')
        : `${v.phase === 'search' ? '查找' : '插入'} ${v.key}`;
      summary.textContent = rotation ? `失衡结点 ${v.unbalancedAt}` : `当前根 ${v.root ?? '空'}`;
      const node = nodes.get(current);
      metrics.hidden = !node;
      if (node) {
        const leftHeight = nodes.get(node.left)?.height ?? 0;
        const rightHeight = nodes.get(node.right)?.height ?? 0;
        const label = rotation?.completed ? '旋转后支点' : rotation ? '失衡结点' : '当前结点';
        nodeLabel.textContent = `${label} ${node.key}`;
        left.textContent = leftHeight;
        right.textContent = rightHeight;
        height.textContent = node.height;
        balance.textContent = `${leftHeight} − ${rightHeight} = ${node.bf}`;
        balance.toggleAttribute('data-unbalanced', Math.abs(node.bf) > 1);
      }
      rotationPanel.hidden = !rotation;
      if (rotation) {
        const operations = rotationPlans[rotation.type];
        title.textContent = `${rotation.type} 型 · ${operations.length === 1 ? '单旋' : '双旋'}`;
        plan.replaceChildren(...operations.map((operation, index) => {
          const item = document.createElement('li');
          item.textContent = operation;
          if (index < rotation.completed) item.dataset.complete = 'true';
          if (index === (rotation.completed ? rotation.completed - 1 : 0)) item.dataset.current = 'true';
          return item;
        }));
        reconnect.textContent = rotation.detail;
        transfer.textContent = rotation.transfer ?? '';
      }
      path.element.hidden = Boolean(rotation);
      if (!v.path.length) path.rewind();
      const last = v.path.length - 1;
      if (!rotation) path.show({
        title: '比较路径', values: v.path, focus: last,
        roles: { swap: step.event === 'compare' ? last : null, done: step.event === 'found' ? last : null },
        emptyText: '尚未比较结点',
      });
    },
    destroy() { path.clear(); },
  };
}

function avlFrame(step, viewport, { current, rotation }) {
  const v = step.variables;
  const related = rotation ? [rotation.child, rotation.grandchild, rotation.moved] : v.path.slice(0, -1);
  const edgeKeys = rotation ? [...related, rotation.promoted, rotation.completed ? rotation.pivot : null] : v.path.slice(1);
  const added = rotation?.promoted ?? (step.event === 'insert' ? current : null);
  const found = step.event === 'found';
  return balancedTreeFrame(v, viewport, {
    title: 'AVL 树结构', edgeKeys,
    describeNode: node => ({
      value: `h=${node.height} · BF=${node.bf}`,
      badge: node.key === rotation?.promoted ? '上升'
        : node.key === rotation?.pivot ? (rotation.completed ? '下沉' : '失衡')
          : node.key === rotation?.moved ? '转接' : undefined,
    }),
    roles: {
      swap: found || current === added ? [] : [current],
      focus2: related.filter(key => key !== current && key !== added),
      added: [added],
      done: found ? [current] : [],
    },
  });
}

export function createAvlAnimation(host, run, config, explainHost) {
  let view;
  function describe(step) {
    if (view?.step === step) return view;
    const v = step.variables;
    const nodes = new Map(v.nodes.map(node => [node.key, node]));
    const rotation = rotationView(run, step, nodes);
    const current = rotation?.pivot ?? (step.event === 'found' ? v.searchResult : step.event === 'insert' ? v.key : v.path.at(-1));
    view = { step, nodes, current, rotation };
    return view;
  }
  const frame = (step, viewport) => avlFrame(step, viewport, describe(step));
  const focus = step => {
    const { current, rotation } = describe(step);
    return rotation?.promoted ?? current;
  };
  return createBalancedTreeAnimation(host, run, config, explainHost, createAvlState(run, describe), frame, focus);
}
