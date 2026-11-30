import { linkedChain } from './e-state.js';

const questions = {
  'array-list-reverse': {
    init: '为什么从两端开始交换？',
    'loop-swap': '这一轮交换了哪两个位置，为什么到中间就停止？',
    sorted: '怎样核对顺序表已经逆置完成？',
  },
  'array-list-delete-range': {
    init: '删除区间包含左右端点吗？',
    error: '为什么这个区间不能删除？',
    'calc-del': '为什么删除数量要加 1？',
    'move-loop': '现在搬的是哪个元素，为什么要向左搬？',
    'update-len': '为什么可以缩短逻辑长度，尾部还算有效吗？',
    sorted: '删除后，哪些槽位属于有效结果？',
  },
  'singly-linked-list-insert': {
    init: '插入下标从哪里开始算，能插到表尾吗？',
    error: '插入下标超出了什么范围？',
    create_node: '新结点为什么还没出现在链上？',
    link_head_insert: '头插时，head 和新结点的 next 各指向谁？',
    link_mid_insert: '如何接入新结点并保留原来的后继？',
    done: '从新链表的 head 出发，怎样读出结果？',
  },
  'singly-linked-list-delete': {
    init: '要删除的是哪个位置，怎样定位？',
    error: '为什么这个位置没有可删结点？',
    delete_head: '删头后，head 为什么移到原头的后继？',
    delete_mid: '前驱的 next 改指向谁，怎样跳过待删结点？',
    done: '怎样沿 next 核对删除后的链表？',
  },
  'singly-linked-list-reverse': {
    init: '逆置开始时 prev 与 curr 分别指向哪里？',
    reverse_link: '本步改了哪条 next，为什么要先保存原后继？',
    done: '逆置后的 head 为什么指向原链表尾部？',
  },
  'kth-from-end': {
    init: 'K 从 1 开始还是从 0 开始？',
    error: '为什么当前链表没有倒数第 K 个结点？',
    fast_forward: '为什么先让快指针走 K 步？',
    move_both: '两指针同步移动时，怎样保持间距？',
    done: '快指针越过链尾后，为什么慢指针指向答案？',
  },
};

export function listStepPrompt(step) {
  if (!step || !Object.hasOwn(questions, step.algorithm)) return null;
  const events = questions[step.algorithm];
  return Object.hasOwn(events, step.event) ? { question: events[step.event] } : null;
}

const pointer = id => id == null ? 'NULL' : '#' + id;
const sequence = values => '[' + values.slice(0, 6).join(', ') + (values.length > 6 ? `, …]（共 ${values.length} 项）` : ']');

function arrayReverse(step, before) {
  const { event, variables: { len, i, j }, result } = step;
  if (event === 'init') return `表长 ${len}，配对下标 i 和 len − 1 − i，从两端向中间交换。`;
  if (event === 'loop-swap') {
    const pairsLeft = Math.floor(len / 2) - i - 1;
    return `交换 A[${i}] 与 A[${j}]，本步后分别为 ${step.array[i]} 和 ${step.array[j]}。`
      + (before ? `交换前分别是 ${before.array[i]} 和 ${before.array[j]}。` : '')
      + (pairsLeft ? `还剩 ${pairsLeft} 对要交换。` : '所有成对位置都已就位。')
      + (!pairsLeft && len % 2 ? `中间的 A[${i + 1}] 保持原位。` : '');
  }
  return len < 2 ? `表长 ${len}，无需交换，结果为 ${sequence(result)}。`
    : `左右对称位置已各交换一次，逆置结果为 ${sequence(result)}。`;
}

function arrayDelete(step, before) {
  const { event, variables: v, array, result } = step;
  const { left, right, length, src, dst } = v;
  switch (event) {
    case 'init': return `当前逻辑长度 ${length}，准备删除闭区间 [${left}, ${right}]，包含两端。`;
    case 'error': return length === 0 ? '顺序表为空，没有可删区间。'
      : `当前有效下标为 0 到 ${length - 1}，要求左右端点为整数且 0 ≤ left ≤ right < ${length}。本次没有执行删除。`;
    case 'calc-del': return `删除数量 = ${right} − ${left} + 1 = ${v.delCount}。`
      + (right + 1 < length ? `只搬移右端之后的元素，从 A[${right + 1}] 开始。` : '删除区间已到表尾，无需搬移元素。');
    case 'move-loop': return `读取 A[${src}] = ${array[src]}，写入 A[${dst}]。目标下标 = ${src} − ${src - dst} = ${dst}，填补删除留下的位置。逻辑长度此时仍为 ${length}。`;
    case 'update-len': return `逻辑长度从 ${before?.variables.length ?? v.maxSize} 减为 ${length}。`
      + (length === 0 ? '表中已无有效元素。' : `下标 0 到 ${length - 1} 仍有效。`) + `从 A[${length}] 起的旧槽位已无效。`;
    case 'sorted': return `只读取前 ${length} 个有效槽位，删除结果为 ${sequence(result)}。`;
  }
}

function insert(step, input) {
  const { event, variables: v, result } = step;
  const { pos } = input;
  switch (event) {
    case 'init': return `共有 ${v.nodes.length} 个结点，插入下标从 0 开始，下标等于表长时是尾插。本次准备在下标 ${pos} 插入 ${input.value}。`;
    case 'error': return `插入下标必须是 0 到 ${v.nodes.length} 的整数，当前为 ${pos}。本次未创建结点。`;
    case 'create_node': {
      const created = v.nodes.at(-1);
      return `已分配结点 #${created.id}，值为 ${created.value}，next 为 NULL。从 head 沿 next 还走不到它。`;
    }
    case 'link_head_insert': {
      const head = v.nodes.find(node => node.id === v.headId);
      return head.next == null ? `原链表为空，head 指向新结点 #${head.id}，该结点的 next 为 NULL。`
        : `新结点 #${head.id} 的 next 接到原链头 #${head.next}，再把 head 改为 #${head.id}。`;
    }
    case 'link_mid_insert': {
      const created = v.nodes.at(-1);
      const predecessor = v.nodes.find(node => node.next === created.id);
      return `先让 #${created.id} 的 next 指向原后继 ${pointer(created.next)}，再让前驱 #${predecessor.id} 的 next 指向 #${created.id}。`
        + (created.next == null ? '这是尾插，新结点成为表尾。' : '');
    }
    case 'done': return `从链头 ${pointer(v.headId)} 沿 next 读取，得到 ${sequence(result)}。`;
  }
}

function remove(step, input, before) {
  const { event, variables: v, result } = step;
  const { pos } = input;
  switch (event) {
    case 'init': return `准备删除从 0 计数的下标 ${pos}，当前有 ${v.nodes.length} 个结点。删头需要更新 head，删除其他结点需要先定位前驱。`;
    case 'error': return v.nodes.length === 0 ? '链表为空，没有可删结点。'
      : `删除下标必须是 0 到 ${v.nodes.length - 1} 的整数，当前为 ${pos}。本次未改动链表。`;
    case 'delete_head':
    case 'delete_mid': {
      const oldChain = linkedChain(before.variables);
      const removed = oldChain[pos];
      const change = event === 'delete_head' ? 'head' : `前驱 #${oldChain[pos - 1].id} 的 next`;
      return `${change} 从 #${removed.id} 改指向 ${pointer(removed.next)}，值为 ${removed.value} 的结点 #${removed.id} 已脱链。`
        + (v.headId == null ? '删除后链表为空。' : removed.next == null ? '被删结点原来在表尾。' : '');
    }
    case 'done': return v.headId == null ? 'head 为 NULL，删除结果为空链表。'
      : `从链头 #${v.headId} 沿 next 读取，得到 ${sequence(result)}。`;
  }
}

function listReverse(step) {
  const { event, variables: v, result } = step;
  switch (event) {
    case 'init': return `prev 从 NULL 开始，curr 从原链头 ${pointer(v.headId)} 开始。每轮只改当前结点的 next。`;
    case 'reverse_link': return `结点 #${v.currId} 的 next 从 ${pointer(v.nextId)} 改为 ${pointer(v.prevId)}，逆置部分现在以 #${v.headId} 为头。`
      + (v.nextId == null ? '原后继为 NULL，已到原链表末尾。' : `已保存原后继 #${v.nextId}，下一轮从这里继续。`);
    case 'done': return v.headId == null ? '输入为空链表，返回 NULL。'
      : `原表尾 #${v.headId} 成为新链头，从此沿 next 读取，得到 ${sequence(result)}。`;
  }
}

function kth(step, input, before) {
  const { event, variables: v, result } = step;
  const { k } = input;
  switch (event) {
    case 'init': return `表长 ${v.nodes.length}，目标是倒数第 ${k} 个结点，倒数第 1 个就是表尾。`;
    case 'error': return v.nodes.length === 0 ? '链表为空，无法找到任何倒数位置。'
      : `K 必须是 1 到 ${v.nodes.length} 的整数，当前为 ${k}，没有有效结果。`;
    case 'fast_forward': return `快指针先走 ${k} 步到 ${pointer(v.fastId)}，慢指针留在 ${pointer(v.slowId)}。`
      + (v.fastId == null ? `K 等于表长，快指针已越过链尾，目标就是链头。` : `这样两指针之间相隔 ${k} 次 next 移动。`);
    case 'move_both': return `fast 从 ${pointer(before.variables.fastId)} 到 ${pointer(v.fastId)}，slow 从 ${pointer(before.variables.slowId)} 到 ${pointer(v.slowId)}。`
      + (v.fastId == null ? `快指针已越过链尾，从慢指针算起到链尾恰有 ${k} 个结点。` : `两者各走一步，仍相隔 ${k} 次 next 移动。`);
    case 'done': return `fast 为 NULL，slow 指向 #${result.nodeId}，从该处到链尾共有 ${k} 个结点（包含自身），所以结果值为 ${result.value}。`;
  }
}

const explain = {
  'array-list-reverse': (step, input, previous) => arrayReverse(step, previous),
  'array-list-delete-range': (step, input, previous) => arrayDelete(step, previous),
  'singly-linked-list-insert': insert,
  'singly-linked-list-delete': remove,
  'singly-linked-list-reverse': listReverse,
  'kth-from-end': kth,
};

export function describeListStep(run, step) {
  if (!listStepPrompt(step)) return null;
  return explain[step.algorithm](step, run.input, run.steps?.[step.stepIndex - 1]);
}
