const pathText = path => path.length ? (path.length > 8 ? '… → ' : '') + path.slice(-8).join(' → ') : '空';
const childSide = side => side === 'left' ? '左' : '右';

function arrays(step, previous) {
  const { algorithm, event, variables: v, target, array, result } = step;
  if (algorithm === 'binary-search') {
    const { left, right, mid } = v;
    const interval = left <= right ? `候选区间 [${left}, ${right}]` : `候选区间已空（${left} > ${right}）`;
    switch (event) {
      case 'init': return ['为什么要先确定查找区间？', array.length
        ? `目标 ${target}，${interval}。二分查找依靠数组有序来排除候选位置。`
        : `数组为空，${interval}，不会访问元素。`];
      case 'probe': return ['这次取哪个下标，比较哪两个值？', `${interval}，取中间下标 ${mid}，比较 A[${mid}] = ${array[mid]} 与目标 ${target}。`];
      case 'move-left':
      case 'move-right': {
        const moveLeft = event === 'move-left';
        const old = previous?.variables;
        const reason = old?.mid == null ? '' : `A[${old.mid}] = ${previous.array[old.mid]} ${moveLeft ? '<' : '>'} ${target}，排除 [${moveLeft ? old.left : old.mid}, ${moveLeft ? old.mid : old.right}]。 `;
        return [`为什么更新${moveLeft ? '左' : '右'}边界？`, `${reason}${interval}。`];
      }
      case 'found': return ['命中后返回的是值还是下标？', `A[${result}] 等于目标 ${target}，返回下标 ${result}。`];
      case 'not-found': return ['为什么可以确定目标不存在？', `${interval}，没有可继续比较的位置，返回 -1。`];
    }
  }
  if (algorithm === 'linear-search') {
    switch (event) {
      case 'init': return ['顺序查找从哪里开始？', `共有 ${array.length} 个元素，按下标递增查找 ${target}，遇到首个相等的元素即返回。`];
      case 'compare': return ['当前比较哪个元素，接下来怎么走？', `第 ${v.comparisons} 次比较 A[${v.index}] = ${v.current} 与 ${target}，${v.current === target ? '相等，准备返回' : '不相等，继续下一项'}。`];
      case 'found': return ['有重复值时，这一步返回哪个下标？', `第 ${v.comparisons} 次比较命中，返回首个相等元素的下标 ${result}。`];
      case 'not-found': return ['为什么返回 -1？', `比较 ${v.comparisons} 次，已扫描全部元素，返回 -1。`];
    }
  }
  if (algorithm === 'block-search') {
    const range = v.ranges[v.blockIndex];
    switch (event) {
      case 'init': return ['索引表里的每一项代表什么？', `共有 ${v.ranges.length} 块。先用各非空块的最大值定位候选块，再扫描选中的块。`];
      case 'index-skip': return ['为什么跳过这一块？', `块 ${v.blockIndex} 为空，无最大值，跳过时比较次数仍为 ${v.comparisons}。`];
      case 'index-compare': return ['这个最大值能排除整块吗？', `块 ${v.blockIndex} 最大值 ${v.blockMax} ${v.blockMax < target ? '<' : '≥'} 目标 ${target}，${v.blockMax < target ? '可排除该块' : '可以选为候选块，仍需逐项检查'}。`];
      case 'block-selected': return ['候选块确定后，从哪里开始比较？', `块 ${v.blockIndex} 的展开数组下标范围为 [${range.start}, ${range.end}]，从 ${range.start} 开始逐项比较。`];
      case 'inner-compare': return ['当前块内下标与展开下标各是多少？', `块 ${v.blockIndex} 内下标 ${v.index - range.start} 对应 A[${v.index}] = ${v.current}，与目标 ${target} ${v.current === target ? '相等' : '不相等'}。`];
      case 'found': return ['返回的下标对应原来的哪一块？', `在块 ${v.blockIndex} 内下标 ${v.index - range.start} 命中，返回展开数组下标 ${result}。`];
      case 'not-found': return ['为什么不继续扫描后续块？', step.lineId === 'not-found-block'
        ? `候选块 ${v.blockIndex} 已扫完，目标 ${target} 小于该块最大值 ${v.blockMax}。后续块的键至少为 ${v.blockMax}，因此返回 -1。`
        : `${v.comparisons ? '非空块的最大值均小于目标' : '没有非空块可查'}，返回 -1。`];
    }
  }
}

function bst(step) {
  const { event, variables: v } = step;
  const key = v.operation?.key;
  const current = v.nodes[v.currentNode]?.key;
  const path = () => pathText(v.path.map(id => v.nodes[id].key));
  switch (event) {
    case 'init': return ['为什么二叉排序树能沿一侧查找？', '每个结点的左子树键更小，右子树键更大。建树和查找都使用这条约束。'];
    case 'operation': return ['本次是插入还是查找，从哪里开始？', `${v.operation.type === 'insert' ? '插入' : '查找'}键 ${key}，${v.root == null ? '当前为空树' : '从根键 ' + v.nodes[v.root].key + ' 开始'}。`];
    case 'compare': return ['比较的两个键是什么，应该往哪边走？', `键 ${key} ${key === current ? '=' : key < current ? '<' : '>'} 当前键 ${current}，${key === current ? '已找到相等的键' : '只需检查' + (key < current ? '左' : '右') + '子树'}。`];
    case 'move': return ['沿哪条链接继续，下一处有结点吗？', `从键 ${v.nodes[v.edge.from].key} 沿${childSide(v.edge.side)}链接走向${v.edge.to == null ? '空位置' : '键 ' + v.nodes[v.edge.to].key}。`];
    case 'duplicate': return ['为什么没有新增结点？', `键 ${key} 已存在，忽略重复插入。比较路径（键）：${path()}。`];
    case 'insert': return ['新键挂到哪个位置？', v.edge.side === 'root' ? `键 ${key} 成为根。` : `键 ${key} 成为键 ${v.nodes[v.edge.from].key} 的${childSide(v.edge.side)}孩子。`];
    case 'found': return ['查找经过了哪些键？', `比较路径（键）：${path()}。命中键 ${key}。`];
    case 'missing': return ['为什么走到空链接就能停止？', `比较路径（键）：${path()}。唯一可能的分支已到空链接，未找到 ${key}。`];
    case 'done': return ['如何用中序序列检查建树结果？', `共有 ${v.nodes.length} 个结点，中序键序列：${pathText(v.inorder)}。`];
  }
}

function multiway(step) {
  const { event, variables: v } = step;
  const plus = step.algorithm === 'b-plus-tree';
  const node = v.nodes[v.currentNode];
  const split = v.split;
  switch (event) {
    case 'init': return ['一个结点最多容纳多少个键或孩子？', plus ? `内部结点最多 ${v.order} 个孩子，叶结点最多 ${v.leafCapacity} 个键。只在叶中查找数据键。` : `最小度数 t = ${v.t}，每个结点最多 ${v.maxKeys} 个键。内部结点也可命中数据键。`];
    case 'compare': return ['当前在结点内比较哪个键？', `在结点 ${node.id} 的下标 ${v.index} 处，比较 ${v.key} 与 ${node.keys[v.index]}。`];
    case 'descend': return ['为什么选这个孩子继续？', `结点 ${node.id} 的键 [${node.keys.join(', ')}] 为 ${v.key} 选出下标 ${v.childIndex} 的孩子。${plus ? '等于分隔键时走右侧，数据仍在叶中。' : ''}`];
    case 'insert': return ['插入后，叶结点里有哪些键？', `键 ${v.key} 已放入叶 ${node.id}，其键为 [${node.keys.join(', ')}]。`];
    case 'insert-overflow': return ['这个叶为什么要分裂？', `叶 ${node.id} 已有 ${node.keys.length} 个键，超过容量 ${v.leafCapacity}，下一阶段分裂。`];
    case 'split-root':
    case 'split-child': return ['提升的中间键最后存在哪里？', `中间键 ${split.promoted} 从原结点移入${event === 'split-root' ? '新根' : '父结点'} ${split.parent}，两侧键分在结点 ${split.left}、${split.right}。`];
    case 'split-leaf': return ['复制到父结点的键还留在叶中吗？', `右叶 ${split.right} 的首键 ${split.promoted} 仍留在叶中，并作为父结点 ${split.parent} 的分隔键。左叶 ${split.left} 接到右叶 ${split.right}。`];
    case 'split-internal': return ['内部结点分裂后如何更新分隔键？', `孩子分到结点 ${split.left}、${split.right}，父结点 ${split.parent} 按子树最小键更新分隔键，数据键仍在叶链上。`];
    case 'new-root': return ['新根建立后，查找从哪里开始？', `从新根 ${v.root} 开始，依分隔键定位叶。`];
    case 'duplicate': return ['为什么重复键不会改变树？', `键 ${v.key} 已存在，跳过这次插入。`];
    case 'found': return ['在哪个结点、哪个下标命中？', `在${node.leaf ? '叶' : '内部'}结点 ${node.id} 的下标 ${v.index} 命中键 ${v.key}。路径（结点编号）：${pathText(v.path)}。`];
    case 'not-found': return ['为什么已经能确定查找失败？', `${v.path.length ? '查到候选叶后未命中' : '当前为空树'}，路径（结点编号）：${pathText(v.path)}。`];
    case 'done': return ['怎样从树上读出所有有序键？', `最终有 ${step.result.keys.length} 个键，${plus ? '沿叶链从左向右读取' : '按孩子与结点键的顺序遍历'}。`];
  }
}

function balanced(step) {
  const { event, variables: v } = step;
  const avl = step.algorithm === 'avl-tree';
  const current = v.path?.at(-1);
  switch (event) {
    case 'init': return avl ? ['何时需要做 AVL 旋转？', '从插入点向上更新高度。平衡因子等于左子树高度减右子树高度，绝对值超过 1 时需要修复。']
      : ['红黑树插入后要检查哪些性质？', '新结点先置红。修复时要处理红红相邻，保持各路黑高一致，最后将根置黑。'];
    case 'compare': return ['比较的结果决定了哪一侧？', v.key === current
      ? `键 ${v.key} 与当前键相等，${v.phase === 'search' ? '查找命中' : '跳过重复插入'}。`
      : `键 ${v.key} ${v.key < current ? '<' : '>'} 当前键 ${current}，沿${v.key < current ? '左' : '右'}子树继续。`];
    case 'insert': return ['插入后整棵树的根是哪个键？', `键 ${v.key} 插入完成，当前根为 ${v.root}。`];
    case 'unbalanced': return ['哪个结点失衡，是哪一侧偏高？', `结点 ${v.unbalancedAt} 的平衡因子为 ${v.bf}，${v.bf > 0 ? '左' : '右'}子树偏高，需再看该侧孩子判断旋转类型。`];
    case 'rotate-inner': return ['双旋的第一步绕哪个孩子转？', v.rotation === 'LR-1'
      ? `先左旋 ${v.unbalancedAt} 的左孩子，下一阶段右旋 ${v.unbalancedAt}。`
      : `先右旋 ${v.unbalancedAt} 的右孩子，下一阶段左旋 ${v.unbalancedAt}。`];
    case 'rotate': return ['旋转方向是什么，旋转后平衡因子如何？', `${v.rotation} 型修复，本步对 ${v.unbalancedAt} 做${v.rotation.startsWith('L') ? '右' : '左'}旋，其当前平衡因子为 ${v.nodes.find(n => n.key === v.unbalancedAt).bf}。`];
    case 'insert-red': return ['为什么新结点先染成红色？', `键 ${v.key} 以红色接入，先保持各路径的黑结点数，再检查它与父结点是否同为红色。`];
    case 'fixup':
      if (v.fixupCase === 'case1-uncle-red') return ['叔结点是红色时，冲突为什么会上移？', '父和叔置黑、祖父置红。黑高保持一致，下一轮从祖父检查是否仍有红红相邻。'];
      if (v.fixupCase === 'case2-inside') return ['内侧孩子为什么先绕父结点旋转？', `绕父结点${v.relation === 'left' ? '左' : '右'}旋，把内侧情形转成外侧，供下一阶段修复。`];
      return ['外侧情形如何用变色和旋转消除冲突？', `父置黑、祖父置红，再绕祖父${v.relation === 'left' ? '右' : '左'}旋。`];
    case 'root-black': return ['根置黑后，怎样确认修复完成？', `根键 ${v.root}：根黑 ${v.checked.rootIsBlack ? '是' : '否'}，无红红相邻 ${v.checked.noRedRed ? '是' : '否'}，黑高一致 ${v.checked.blackHeightConsistent ? '是' : '否'}。`];
    case 'found': return ['从根到命中键，经过了哪些结点？', `比较路径（键）：${pathText(v.path)}。命中键 ${v.searchResult}。`];
    case 'not-found': return ['走到哪一步确认目标不存在？', `${v.path.length ? '沿比较路径走到空链接' : '当前为空树'}，未找到 ${v.key}。路径（键）：${pathText(v.path)}。`];
    case 'done': return ['建树结束后，根和结点数是多少？', `共 ${v.nodes.length} 个结点，当前根：${v.root ?? '空'}。`];
  }
}

function openAddressing(step) {
  const { event, variables: v } = step;
  const quadratic = step.algorithm === 'hash-quadratic-probing';
  const double = step.algorithm === 'hash-double-hashing';
  const home = v.h1 ?? v.hash;
  const i = v.probeIndex;
  switch (event) {
    case 'init': return ['发生冲突后，槽位怎样变化？', `容量 ${v.capacity}，从初始槽开始。第 i 次偏移按 ${double ? 'i×h₂' : quadratic ? 'i²' : 'i'} 计算（i 从 0 起）。`];
    case 'calc-hash': return [double ? 'h₁ 和 h₂ 分别决定什么？' : '初始槽是怎样算出来的？', `键 ${v.key} 对 ${v.capacity} 取非负模，初始槽为 ${home}。${double ? `步长 h₂ = ${v.h2}，复用同一公式建表和查找。` : ''}`];
    case 'probe': {
      const offset = double ? `${i}×${v.h2}` : quadratic ? `${i}²` : i;
      const state = !v.used[v.slot] ? '空槽' : v.table[v.slot] === v.key ? '已有相同键' : `被不同的键 ${v.table[v.slot]} 占用`;
      const repeated = v.visited?.slice(0, -1).includes(v.slot) ? '，此轮已探测过该槽' : '';
      return ['本次如何得到探测槽位，槽里有什么？', `(${home} + ${offset}) mod ${v.capacity} = ${v.slot}，${state}${repeated}。`];
    }
    case 'place': return ['为什么可以把键放到这个槽？', `找到可用槽 ${v.slot}，键 ${v.key} 已写入，共探测 ${v.probes} 次。`];
    case 'duplicate': return ['重复键是否会占用新槽？', `槽 ${v.slot} 已存键 ${v.key}，本次跳过写入。`];
    case 'table-full': return ['这次插入失败时，表里还有空槽吗？', `所有槽都已占用，探测 ${v.probes} 次后仍无法写入键 ${v.key}。`];
    case 'probe-exhausted': return ['为什么表里有空槽却插不进去？', `平方序列在 ${v.probes} 次探测中只覆盖 ${new Set(v.visited).size} 个槽，剩余 ${v.emptySlots} 个空槽均未探测到。`];
    case 'found': return ['命中的键和返回的槽位分别是多少？', `探测 ${v.probes} 次后命中键 ${v.key}，返回槽位 ${v.searchResult}。`];
    case 'not-found': return ['查找因遇到空槽还是探测耗尽而结束？', v.slot == null
      ? `探测 ${v.probes} 次，序列耗尽，返回 -1。${quadratic ? '平方探测可能反复到达同一个槽。' : ''}`
      : `探测到空槽 ${v.slot}。若该键曾插入，沿同一序列最迟会写在这里，因此返回 -1。`];
    case 'done': return ['怎样统计占用了多少个槽？', `${v.capacity} 个槽中有 ${v.used.filter(Boolean).length} 个已占用，以占用标记为准。`];
  }
}

function chaining(step) {
  const { event, variables: v } = step;
  switch (event) {
    case 'init': return ['发生冲突后，两个键分别存在哪里？', `共有 ${v.bucketCount} 个桶，散列到同一个桶的键放在同一条链上。`];
    case 'calc-hash': return ['这个键定位到哪个桶？', `键 ${v.key} 对 ${v.bucketCount} 取非负模，定位桶 ${v.bucketIndex}，链长 ${v.chain.length}。`];
    case 'compare': return ['比较的是桶内哪个结点？', `桶 ${v.bucketIndex} 中第 ${v.position + 1} 个结点的键为 ${v.chain[v.position]}，与 ${v.key} ${v.chain[v.position] === v.key ? '相同' : '不同'}。`];
    case 'duplicate': return ['为什么没有向链尾添加新结点？', `桶 ${v.bucketIndex} 的链中已有相同的键 ${v.key}，跳过写入。`];
    case 'insert-tail': return ['新键插到了哪条链的哪个位置？', `把键 ${v.key} 追加到桶 ${v.bucketIndex} 的链尾，链长变为 ${v.chain.length}。`];
    case 'found': return ['返回的是桶号还是链内位置？', `在链上第 ${v.position + 1} 个位置命中键 ${v.key}，返回桶号 ${v.searchResult}。`];
    case 'not-found': return ['为什么不用查其他桶？', `键 ${v.key} 只能映射到桶 ${v.bucketIndex}。${v.compared ? `比较完该桶内的 ${v.compared} 个结点，均未命中` : '该桶为空'}，返回 -1。`];
    case 'done': return ['建表后一共存了多少个键？', `${v.bucketCount} 个桶中共存了 ${v.buckets.reduce((count, chain) => count + chain.length, 0)} 个键。`];
  }
}

const describe = {
  'binary-search': arrays, 'linear-search': arrays, 'block-search': arrays,
  'binary-search-tree': bst, 'b-tree': multiway, 'b-plus-tree': multiway,
  'avl-tree': balanced, 'red-black-tree': balanced,
  'hash-linear-probing': openAddressing, 'hash-quadratic-probing': openAddressing,
  'hash-double-hashing': openAddressing, 'hash-chaining': chaining,
};

export function describeSearchStep(step, previous) {
  if (!step || !Object.hasOwn(describe, step.algorithm)) return null;
  const entry = describe[step.algorithm](step, previous);
  if (!entry) return null;
  return { question: entry[0], detail: entry[1] };
}
