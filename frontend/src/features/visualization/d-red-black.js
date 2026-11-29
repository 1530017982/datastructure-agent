import { arrayAnimationPitch, createArrayAnimationRow } from './array-animation-row.js';
import { balancedTreeFrame, createBalancedTreeAnimation } from './d-balanced-tree.js';

const familyRoles = [['current', '当前结点'], ['parent', '父结点'], ['uncle', '叔结点'], ['grand', '祖父结点']];
const checkFields = [['rootIsBlack', '根为黑色'], ['noRedRed', '无相邻红结点'], ['blackHeightConsistent', '各路径黑高一致']];
const colorName = color => color === 'R' ? '红' : '黑';

function repairView(run, step, nodes) {
  const v = step.variables;
  if (!v.fixupCase && step.event !== 'insert-red') return null;
  const previous = run.steps[step.stepIndex - 1];
  // 修复事件记录完成后的快照，父、叔、祖父的身份以执行前的快照为准。
  const before = v.fixupCase ? new Map(previous.variables.nodes.map(node => [node.key, node])) : nodes;
  const current = before.get(v.z);
  const parent = before.get(current?.parent);
  const grand = before.get(parent?.parent);
  const uncleKey = grand?.left === parent?.key ? grand?.right : grand?.left;
  const uncle = before.get(uncleKey);
  const family = { current, parent, uncle, grand };
  const left = v.relation === 'left';
  const blackUncle = uncle ? `叔结点 ${uncle.key} 为黑` : '叔结点为空，按黑色处理';

  switch (v.fixupCase) {
    case 'case1-uncle-red':
      return {
        family, title: '叔红 · 变色后上移',
        detail: `父结点 ${parent.key} 和叔结点 ${uncle.key} 染黑，祖父结点 ${grand.key} 染红。接着从 ${grand.key} 向上检查。`,
        focus: grand.key,
      };
    case 'case2-inside':
      return {
        family, title: '叔黑 · 折线',
        detail: `${blackUncle}。先对父结点 ${parent.key} ${left ? '左旋' : '右旋'}，让 ${current.key} 上升，转成直线。`,
        pivot: parent.key, promoted: current.key,
      };
    case 'case3-outside':
      return {
        family, title: '叔黑 · 直线',
        detail: `${blackUncle}。父结点 ${parent.key} 染黑，祖父结点 ${grand.key} 染红，再对 ${grand.key} ${left ? '右旋' : '左旋'}，让 ${parent.key} 上升。`,
        pivot: grand.key, promoted: parent.key,
      };
    default:
      return {
        family, title: '新结点先染红',
        detail: !parent ? '新结点在根位置，接下来将根置黑。'
          : parent.color === 'R' ? '父结点也是红色，下一步根据叔结点的颜色判断。'
            : '父结点为黑，接下来检查根颜色。',
      };
  }
}

function createRedBlackState(run, describe) {
  const element = document.createElement('div');
  element.className = 'd-rb-state';
  element.innerHTML = `
    <div class="d-balanced-operation">
      <h3>当前操作</h3>
      <strong data-rb-action></strong>
      <p data-rb-root></p>
    </div>
    <div class="d-rb-repair" hidden>
      <h3 data-rb-case></h3>
      <p data-rb-detail></p>
      <dl class="d-rb-family" aria-label="修复判断所用的结点"></dl>
    </div>
    <div class="d-rb-checks" hidden>
      <h3>红黑性质检查</h3>
      <ul></ul>
    </div>
  `;
  const action = element.querySelector('[data-rb-action]');
  const root = element.querySelector('[data-rb-root]');
  const repairPanel = element.querySelector('.d-rb-repair');
  const title = element.querySelector('[data-rb-case]');
  const detail = element.querySelector('[data-rb-detail]');
  const family = element.querySelector('.d-rb-family');
  const checks = element.querySelector('.d-rb-checks');
  const checkList = checks.querySelector('ul');
  const path = createArrayAnimationRow('d-rb-path', arrayAnimationPitch(run.input.keys));
  element.append(path.element);

  return {
    element,
    label: '红黑树操作与修复过程',
    canvasLabel: '红黑树整图',
    showStep(step) {
      const v = step.variables;
      const { nodes, repair, rootChanged } = describe(step);
      action.textContent = v.key == null ? (step.done ? '建树完成' : '创建空树')
        : `${v.phase === 'search' ? '查找' : '插入'} ${v.key}`;
      root.textContent = step.event === 'root-black'
        ? `根结点 ${v.root}${rootChanged ? '由红染黑' : '保持黑色'}`
        : `当前根 ${v.root ?? '空'}`;
      repairPanel.hidden = !repair;
      if (repair) {
        title.textContent = repair.title;
        detail.textContent = repair.detail;
        family.hidden = !repair.family.parent;
        family.replaceChildren(...familyRoles.map(([role, label]) => {
          const node = repair.family[role];
          const isNil = role === 'uncle' && repair.family.grand && !node;
          const beforeColor = node?.color ?? (isNil ? 'B' : null);
          const afterColor = nodes.get(node?.key)?.color ?? beforeColor;
          const item = document.createElement('div');
          item.dataset.rbRole = role;
          const labelElement = document.createElement('dt');
          labelElement.textContent = label;
          const identity = document.createElement('dd');
          identity.textContent = node?.key ?? (isNil ? 'NIL' : '—');
          if (afterColor) {
            const color = document.createElement('span');
            color.dataset.color = afterColor;
            color.textContent = beforeColor === afterColor ? colorName(afterColor)
              : `${colorName(beforeColor)} → ${colorName(afterColor)}`;
            identity.append(color);
          }
          item.append(labelElement, identity);
          return item;
        }));
      }

      checks.hidden = !['root-black', 'done'].includes(step.event);
      if (!checks.hidden) {
        checkList.replaceChildren(...checkFields.map(([field, label]) => {
          const item = document.createElement('li');
          item.dataset.valid = String(v.checked[field]);
          const result = document.createElement('strong');
          result.textContent = field === 'blackHeightConsistent' && v.checked[field]
            ? `黑高 ${v.checked.blackHeight}` : v.checked[field] ? '通过' : '待修复';
          item.append(label, result);
          return item;
        }));
      }
      path.element.hidden = step.event !== 'compare' && v.phase !== 'search';
      if (!v.path?.length) path.rewind();
      if (!path.element.hidden) {
        const last = (v.path?.length ?? 0) - 1;
        path.show({
          title: '比较路径', values: v.path, focus: last,
          roles: { swap: step.event === 'compare' ? last : null, done: step.event === 'found' ? last : null },
          emptyText: '尚未比较结点',
        });
      }
    },
    destroy() { path.clear(); },
  };
}

function redBlackFrame(step, viewport, { current, repair }) {
  const v = step.variables;
  const found = step.event === 'found';
  const related = repair ? Object.values(repair.family).map(node => node?.key) : v.path?.slice(0, -1) ?? [];
  const added = repair?.promoted ?? (step.event === 'insert-red' ? current : null);
  const pivot = repair?.pivot ?? current;
  const nodeBadges = repair ? new Map(familyRoles.map(([role, label]) => [repair.family[role]?.key, label])) : new Map();
  if (repair?.promoted != null) {
    nodeBadges.set(repair.promoted, '上升');
    nodeBadges.set(repair.pivot, '下沉');
  }
  return balancedTreeFrame(v, viewport, {
    title: '红黑树结构',
    edgeKeys: repair ? related : v.path?.slice(1) ?? [],
    keepNodeColors: true,
    describeNode: node => ({
      color: node.color === 'R' ? 'red' : 'black',
      colorFill: node.color === 'B' ? '#263047' : undefined,
      colorText: node.color === 'B' ? '#ffffff' : undefined,
      value: colorName(node.color),
      badge: nodeBadges.get(node.key) ?? (step.event === 'root-black' && node.key === v.root ? '根' : undefined),
    }),
    roles: {
      swap: found || pivot === added ? [] : [pivot],
      focus2: related.filter(key => key !== pivot && key !== added),
      added: [added],
      done: found ? [current] : [],
    },
  });
}

export function createRedBlackAnimation(host, run, config, explainHost) {
  let view;
  function describe(step) {
    if (view?.step === step) return view;
    const v = step.variables;
    const nodes = new Map(v.nodes.map(node => [node.key, node]));
    const repair = repairView(run, step, nodes);
    const current = step.event === 'root-black' ? v.root : v.z ?? v.searchResult ?? v.path?.at(-1);
    const before = run.steps[step.stepIndex - 1]?.variables.nodes;
    const rootChanged = step.event === 'root-black' && before?.some(node => node.key === v.root && node.color === 'R');
    view = { step, nodes, repair, current, rootChanged };
    return view;
  }
  const frame = (step, viewport) => redBlackFrame(step, viewport, describe(step));
  const focus = step => {
    const { current, repair } = describe(step);
    return repair?.promoted ?? repair?.focus ?? current;
  };
  return createBalancedTreeAnimation(host, run, config, explainHost, createRedBlackState(run, describe), frame, focus);
}
