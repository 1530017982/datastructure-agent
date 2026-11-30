import { showList } from './g-state.js';

const traversalOrder = {
  'binary-tree-preorder': '前序按根、左子树、右子树访问',
  'binary-tree-inorder': '中序先处理左子树，再访问根，最后处理右子树',
  'binary-tree-postorder': '后序等左、右子树都处理完后再访问根',
};

const depthFirstPrompts = {
  init: ['这种遍历先处理哪一部分？', '按当前算法说明根和左右子树的访问次序。森林遍历还应说明根列表和孩子的顺序。'],
  enter: ['节点刚进栈，这时已经访问了吗？', '区分进入递归与将节点写入 order，引用当前栈顶和层号。'],
  visit: ['为什么这个节点现在才加入访问顺序？', '按前序、中序、后序或森林先根、后根的规则，结合当前节点解释输出时机。'],
  descend: ['为什么接下来进入这个孩子？', '引用当前节点、childNode 与高亮代码，解释目前处理的是哪一侧或哪个孩子。'],
  resume: ['子树处理完后回到了哪个节点？', '用 childNode 和当前栈顶区分刚处理完的孩子与恢复执行的父节点。'],
  return: ['这个节点返回后，递归栈会怎样变？', '指出本帧栈顶仍是即将返回的节点。用前一层栈帧解释返回到谁，根返回后栈空。'],
  'start-tree': ['为什么从这棵树的根开始？', '用 treeIndex 和 roots 确认这一棵树与遍历顺序。'],
  'end-tree': ['这一棵树遍历完后，下一棵从哪开始？', '报告已完成的树序号。只在 roots 对应项存在时指出下一个根。'],
  done: ['最终访问顺序是什么？', '从 order 读取实际顺序。空树或空森林没有访问节点。'],
};

const levelPrompts = {
  init: ['为什么层序遍历用队列？', '说明队列先进先出，根在第 1 层，孩子在父节点的下一层。'],
  'enqueue-root': ['第一个进队列的节点是哪个？', '用 queuedNode 报出实际根节点和第 1 层。入队后还要出队再访问。'],
  enqueue: ['这个孩子为什么进队尾？它在哪一层？', '用 queuedNode、currentNode 和实际层号解释，并区分左右孩子的入队顺序。'],
  dequeue: ['为什么先从队列里取出这个节点？', '按先进先出说明取队首。当前快照的队列已经删去它，访问序列要到 visit 才更新。'],
  visit: ['这次把哪个节点写入访问顺序？', '指出刚出队的 currentNode、level 和 order 新追加的一项。'],
  done: ['每一层的访问结果是什么？', '使用 order 和 levels，总结实际输出及空树的处理。'],
};

const reconstructionPrompts = {
  init: ['前序和中序分别提供什么信息？', '前序给当前子树根，中序按根的位置划出左右子树。按本次两个序列说明。'],
  root: ['为什么选当前前序区间的首项为根？', '读栈顶 preStart 和当前子树根，区分全树根与本层的子树根。'],
  split: ['左右子树各有多少项？前序怎样跟着切？', '用 split−inStart 算左侧数量。说明右前序起点 preStart+左侧数量+1，范围为左闭右开。'],
  descend: ['递归进入子树时，用的是哪两段？', '按高亮方向读取栈顶 leftRange 或 rightRange，引用前序和中序范围。'],
  link: ['这一步给哪个节点接上了孩子？', '用 edge 指出父、子和方向。说明孩子是已重建的子树根。'],
  return: ['返回的是哪棵子树？返回后挂到哪？', '说明当前返回的子树根。依据上层栈帧和实际范围说明回到哪次递归。'],
  done: ['重建结果的根和节点数是多少？', '按实际结果报出根与节点数。空序列返回空树。'],
};

const threadedPrompts = {
  init: ['为什么要为中序遍历加线索？', '说明空孩子指针可存中序前驱或后继，线索与实际孩子由标记区分。'],
  visit: ['上一个按中序访问的节点是谁？', '用 previous 和 currentNode 说明两个角色。构建线索阶段与沿线索输出阶段分开讲。'],
  'link-predecessor': ['这里为什么能把左指针设成前驱线索？', '原左孩子为空时才写前驱。用 edge 的起点和终点说明；首节点前驱为空。'],
  'link-successor': ['这里为什么给上一个节点接右线索？', '上一个节点没有右孩子时，当前节点就是它的中序后继。引用 edge 的方向。'],
  'mark-last': ['最后一个节点的后继为什么为空？', '指出它是中序最后一个节点。用实际 edge 说明线索终点为空。'],
  output: ['这一步怎样通过孩子边找到要访问的节点？', '说明进入子树后沿真实左孩子找到最左可输出节点。引用 currentNode 和 order。'],
  'thread-output': ['这次如何沿后继线索直接找到下一项？', '用 order 的最后两项说明线索的起点和终点，区分右线索与右孩子。'],
  done: ['沿线索读出的中序结果是什么？', '报告实际 order 与空树结果。'],
};

const conversionPrompts = {
  'init-forward': ['森林转二叉树时，左指针和右指针各表示什么？', '说明左孩子连接首个孩子，右指针串起同组兄弟或相邻树根。'],
  'init-reverse': ['怎么从二叉树还原树根和孩子？', '说明根的右链用于恢复森林根，某节点的左孩子和它的右兄弟链用于恢复子女。'],
  'link-child': ['为什么左指针只连接第一个孩子？', '用 edge 说明首个孩子的链接，其余孩子沿右兄弟链保存。'],
  'link-sibling': ['这条右链接连接的是兄弟还是两棵树的根？', '用 edge 与 roots 核对两种情形，并讲清原来在同一组的顺序。'],
  restore: ['这一步恢复的是一棵树的根，还是某节点的孩子？', '用 edge.kind 与 edge.from 判断，引用实际 roots 或父节点的 children。'],
  'done-forward': ['转换后从哪个二叉树根进入整片森林？', '读取输出 root，并说明各森林根通过右链接保持顺序。'],
  'done-reverse': ['恢复了几棵树？根按什么顺序排列？', '用结果 roots 报出根和顺序，从 forestNodes 核对节点数量。'],
};

const huffmanPrompts = {
  init: ['哈夫曼树为什么先从较轻的候选开始？', '说明按权重排序，同权按编号，候选可以是叶或已合并的子树。'],
  select: ['这一步为什么选中这个候选？', '按 take-left 或 take-right 区分左右，引用 selected、nodes 的权重和同权规则。'],
  merge: ['两个候选合并后，新节点权重怎样算？', '报告两项实值之和、新节点编号及它回到候选集合后的作用。'],
  descend: ['走这条边后，码字末尾加的是 0 还是 1？', '左边追加 0，右边追加 1。引用实际 path，区分中间路径与叶节点码字。'],
  code: ['这个符号的码字和位数是怎样来的？', '从当前叶子及 path 读取码字，结合权重解释本项位数贡献。单符号约定用 0，树深度仍是 0。'],
  done: ['带权路径长度和实际编码总位数怎样得到？', '分别读取 weightedPathLength 与 encodedBitLength。解释单符号的码字约定和空输入。'],
};

const promptsByAlgorithm = {
  'binary-tree-reconstruction': reconstructionPrompts,
  'threaded-binary-tree': threadedPrompts,
  'tree-forest-conversion': conversionPrompts,
  'huffman-coding': huffmanPrompts,
};

function isDepthFirst(algorithm) {
  return Object.hasOwn(traversalOrder, algorithm) || algorithm === 'tree-forest-traversal';
}

export function treeStepPrompt(step) {
  if (!step) return null;
  const { algorithm, event, lineId } = step;
  const prompts = algorithm === 'binary-tree-level-order' ? levelPrompts
    : isDepthFirst(algorithm) ? depthFirstPrompts : promptsByAlgorithm[algorithm];
  const entry = prompts && (Object.hasOwn(prompts, lineId) ? prompts[lineId] : Object.hasOwn(prompts, event) ? prompts[event] : null);
  if (!entry) return null;
  const [question, guide] = entry;
  return { question, guide };
}

function limitedOrder(values, format) {
  return showList(values.slice(0, 8), format) + (values.length > 8 ? ` …（共 ${values.length} 项）` : '');
}

function orderDetails(order) {
  return `访问顺序 ${limitedOrder(order)}`;
}

function depthFirstDetails({ algorithm, event, lineId, variables: v }) {
  const forest = algorithm === 'tree-forest-traversal';
  const sequence = forest ? v.mode === 'preorder' ? '先根在处理孩子之前输出节点' : '后根在所有孩子处理完后输出节点'
    : traversalOrder[algorithm];
  const side = forest ? '' : lineId.endsWith('left') ? '左' : '右';
  const stack = () => '递归栈（栈顶在右） ' + (v.stack.length > 8 ? '… → ' : '') + showList(v.stack.slice(-8), frame => frame.id);
  switch (event) {
    case 'init':
      return [sequence, forest ? '依次处理森林根 ' + limitedOrder(v.roots) : v.root == null ? '输入为空树' : `从根 ${v.root} 开始`];
    case 'start-tree':
      return [`从森林的第 ${v.treeIndex} 个根 ${v.childNode} 开始`, sequence];
    case 'enter':
      return [`${v.currentNode} 位于第 ${v.level} 层，进入后位于栈顶`, stack()];
    case 'visit':
      return [sequence, orderDetails(v.order)];
    case 'descend':
      return [`保留 ${v.currentNode} 的栈帧，准备进入第 ${v.level + 1} 层的${side}孩子 ${v.childNode}`, stack()];
    case 'resume':
      return [`${side}孩子 ${v.childNode} 的子树已处理完，继续执行 ${v.currentNode} 的栈帧`, stack()];
    case 'return': {
      const parent = v.stack.at(-2)?.id;
      return [`${v.currentNode} 即将出栈，${parent == null ? '当前树的递归结束' : '返回到 ' + parent}`, stack()];
    }
    case 'end-tree': {
      const next = v.roots[v.treeIndex];
      return [next == null ? '最后一棵树已处理完' : `下一棵树的根是 ${next}`, orderDetails(v.order)];
    }
    case 'done':
      return [v.order.length ? orderDetails(v.order) : '没有可访问的节点'];
    default:
      return [];
  }
}

function levelDetails({ event, lineId, variables: v }) {
  const queue = '队列（队首在左） ' + limitedOrder(v.queue, entry => entry.id);
  switch (event) {
    case 'init':
      return [v.root == null ? '输入为空树' : `根 ${v.root} 位于第 1 层，后续按先进先出取队首`, queue];
    case 'enqueue':
      return [lineId === 'enqueue-root' ? `根 ${v.queuedNode.id} 入队，等待出队访问`
        : `${v.queuedNode.id} 位于父节点的下一层（第 ${v.queuedNode.level} 层），放在队尾`, queue];
    case 'dequeue':
      return [`${v.currentNode} 已离开队首，下一步将它写入访问顺序`, queue];
    case 'visit':
      return [`${v.currentNode} 已记入第 ${v.level} 层的访问结果`, orderDetails(v.order)];
    case 'done':
      return [v.order.length ? `共访问 ${v.levels.length} 层、${v.order.length} 个节点` : '空树没有访问结果', orderDetails(v.order)];
    default:
      return [];
  }
}

function reconstructionDetails({ event, lineId, variables: v }) {
  const frame = v.stack.at(-1);
  switch (event) {
    case 'init':
      return [`两个序列各有 ${v.preorder.length} 项`, '前序确定根，中序以根为界分左右子树'];
    case 'root':
      return [`前序[${frame.preStart}] = ${frame.id}`, `当前中序范围 [${frame.inStart}, ${frame.inEnd})`];
    case 'split': {
      const left = frame.split - frame.inStart, right = frame.inEnd - frame.split - 1;
      return [`中序[${frame.split}] = ${frame.id}，左子树 ${left} 项、右子树 ${right} 项`,
        `右子树的前序起点 = ${frame.preStart} + 1 + ${left} = ${frame.rightRange.preorder[0]}`];
    }
    case 'descend': {
      const range = lineId === 'descend-left' ? frame.leftRange : frame.rightRange;
      return [`使用前序 [${range.preorder.join(', ')}) 和中序 [${range.inorder.join(', ')})，右端不包含`];
    }
    case 'link':
      return [`${v.edge.child} 已重建完成，成为 ${v.edge.parent} 的${v.edge.side === 'left' ? '左' : '右'}孩子`];
    case 'return':
      return [`本段的 ${frame.inEnd - frame.inStart} 个节点已定位，返回子树根 ${v.currentNode}`];
    case 'done':
      return [v.root == null ? '两个序列为空，结果为空树' : `全树根为 ${v.root}，共 ${v.nodes.length} 个节点`];
    default:
      return [];
  }
}

function threadedDetails({ event, lineId, variables: v }) {
  switch (event) {
    case 'init':
      return ['按原树中序访问，空左指针可记前驱，空右指针可记后继'];
    case 'visit':
      return [v.previous == null ? `${v.currentNode} 是中序首节点` : `中序中 ${v.previous} 紧邻 ${v.currentNode} 之前`];
    case 'thread':
      if (lineId === 'mark-last') return [`${v.edge.from} 是中序末节点，右线索指向空`];
      return [`${v.edge.from} 原${v.edge.kind === 'predecessor' ? '左' : '右'}孩子为空，线索指向 ${v.edge.to ?? '空'}`];
    case 'output':
      return [lineId === 'thread-output'
        ? `从 ${v.order.at(-2)} 沿后继线索到达 ${v.currentNode}`
        : `沿真实左孩子找到当前子树中序最先输出的节点 ${v.currentNode}`, orderDetails(v.order)];
    case 'done':
      return [v.order.length ? orderDetails(v.order) : '空树没有节点需要线索化'];
    default:
      return [];
  }
}

function conversionDetails({ event, lineId, variables: v }) {
  switch (event) {
    case 'init':
      return [v.mode === 'to-binary' ? '左指针接首个孩子，右指针按原顺序接兄弟或下一棵树的根'
        : '沿左指针进入孩子组，沿右指针恢复同组下一个节点'];
    case 'link':
      if (lineId === 'link-child') return [`${v.edge.from} 的左指针指向首个孩子 ${v.edge.to}`];
      return [`${v.edge.from} 的右指针指向 ${v.edge.to}，${v.roots.includes(v.edge.from) ? '连接森林中的相邻树根' : '连接原树的相邻兄弟'}`];
    case 'restore':
      return [v.edge.from == null ? `把 ${v.edge.to} 加入根列表：${limitedOrder(v.roots)}`
        : `把 ${v.edge.to} 还原为 ${v.edge.from} 的孩子，保留同组顺序`];
    case 'done':
      if (lineId === 'done-forward') {
        return [v.root == null ? '空森林转换为空二叉树' : `二叉树根为 ${v.root}，原森林根顺序 ${limitedOrder(v.roots)}`];
      }
      return [`共恢复 ${v.roots.length} 棵树、${v.forestNodes.length} 个节点`, '森林根顺序 ' + limitedOrder(v.roots)];
    default:
      return [];
  }
}

function huffmanDetails({ event, lineId, variables: v }) {
  switch (event) {
    case 'init':
      return [`共 ${v.candidates.length} 个初始候选，先按权重，再按编号选择`];
    case 'select': {
      const node = v.nodes[v.currentNode];
      const side = lineId === 'take-left' ? '左' : '右';
      return [`候选 #${node.index} 的权重为 ${node.weight}，取为${side}孩子`, `候选区还剩 ${v.candidates.length} 项`];
    }
    case 'merge': {
      const [left, right] = v.selected.map(index => v.nodes[index].weight);
      const parent = v.nodes[v.currentNode];
      return [`新节点 #${parent.index} 的权重 ${left} + ${right} = ${parent.weight}`, '把新节点放回候选区'];
    }
    case 'descend':
      return [`沿${lineId === 'encode-left' ? '左边追加 0' : '右边追加 1'}，到节点 #${v.currentNode} 的路径为 ${v.path}`];
    case 'code': {
      const { id, weight, code } = v.codes.at(-1);
      return [`叶节点 ${id} 的码字为 ${code}，贡献 ${weight} × ${code.length} = ${weight * code.length} 位`,
        v.nodes.length === 1 ? '单符号约定码字为 0，叶深仍为 0' : `已累计 ${v.encodedBitLength} 位`];
    }
    case 'done':
      return [`已生成 ${v.codes.length} 个码字`, `带权路径长度 ${v.weightedPathLength}`, `编码总位数 ${v.encodedBitLength}`];
    default:
      return [];
  }
}

const detailsByAlgorithm = {
  'binary-tree-level-order': levelDetails,
  'binary-tree-reconstruction': reconstructionDetails,
  'threaded-binary-tree': threadedDetails,
  'tree-forest-conversion': conversionDetails,
  'huffman-coding': huffmanDetails,
};

export function describeTreeStep(step) {
  const { algorithm } = step;
  if (isDepthFirst(algorithm)) return depthFirstDetails(step);
  return Object.hasOwn(detailsByAlgorithm, algorithm) ? detailsByAlgorithm[algorithm](step) : null;
}
