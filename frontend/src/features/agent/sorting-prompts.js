// Each rule pairs the question shown in the workbench with the model's guidance for that step.
const RULES = {
  'bubble-sort': [
    [
      ['compare'],
      '左边比右边大时，这两个数会怎么动？相等时呢？',
      '按本轮 index 读取 A[index] 和 A[index+1]。严格大于才交换，相等时沿用原顺序。',
    ],
    [
      ['swap'],
      '刚才哪个数往右移了？',
      '对照前后两步的同一对下标，报出原值和交换后的值。',
    ],
    [
      ['pass-end'],
      '这一轮结束后，右边哪一段已经就位？',
      '用 sortedFrom 标出已就位后缀，说明本轮未就位部分的最大值如何移动到末端。',
    ],
  ],
  'insertion-sort': [
    [
      ['select'],
      '这次取出哪个数？左边哪段已经有序？',
      '说出暂存值 temp，指出本轮开始时 [0, i-1] 是有序前缀。',
    ],
    [
      ['compare'],
      '左边这个数为什么要右移，或者为什么停下？',
      '比较 A[j] 和 temp。较大者右移，遇到小于或等于的元素时停止。',
    ],
    [
      ['move'],
      '刚才移动的是哪个数？新空位在哪里？',
      '说明元素从 j 复制到 j+1，本帧 j 仍指源位。待插元素继续保存在 temp。',
    ],
    [
      ['insert'],
      '为什么把暂存值放在这里？',
      '指出 insertIndex=j+1 与更新后的有序前缀。j=-1 时插到下标 0。',
    ],
  ],
  'binary-insertion-sort': [
    [
      ['select', 'init-bounds'],
      '为什么只在当前元素左边折半查找？',
      '指出 temp、有序前缀与初始闭区间 [0,i-1]。',
    ],
    [
      ['compare'],
      '中间元素和待插值相比，哪一段还有可能包含插入点？',
      '读 left、right、mid 与两个实际值，按当前比较解释缩小方向。',
    ],
    [
      ['move-right', 'move-left'],
      '这一步为什么改了右边界或左边界？',
      '前者设置 right=mid-1，后者设置 left=mid+1。遇到等值继续向右找，使新值插在已有等值之后。',
    ],
    [
      ['found-pos'],
      '区间交错后，为什么 left 就是插入位置？',
      '解释搜索结束时 left 指向第一个大于 temp 的位置，若前缀全小于等于它，就指向原下标 i。',
    ],
    [
      ['move', 'insert'],
      '位置已经找到了，为什么还要移动元素？',
      '用 j→j+1 说明从右往左腾位置，落位时用 insertIndex 核对。有序前缀查找与后续搬移各讲一步。',
    ],
  ],
  'shell-sort': [
    [
      ['gap'],
      '这轮间隔是多少？哪些下标属于同一组？',
      '用当前 gap 举一组同余下标。gap=1 时整个数组构成一组。',
    ],
    [
      ['select', 'compare'],
      '为什么拿隔着 gap 的数和待插值比？',
      '用 j-gap 和 temp 给出本轮的比较对象。j<gap 表示到达该组最左侧。',
    ],
    [
      ['move'],
      '为什么这个数一次往右移好几格？',
      '指出本帧从 j-gap 移到 j，两格属于同一组。',
    ],
    [
      ['insert'],
      '暂存值插进哪一组的哪个位置？',
      '用 insertIndex、gap 和原下标 i 说明本组的落位。',
    ],
  ],
  'selection-sort': [
    [
      ['init-min'],
      '为什么本轮先记住这个候选？',
      '将未就位区间的起点 i 作为初始 minIndex，报出下标和值。',
    ],
    [
      ['compare', 'update-min'],
      '现在为什么换了最小值候选？',
      '严格小于才更新 minIndex。在更新帧用上一步找旧候选，说明当前数组的位置是否发生变化。',
    ],
    [
      ['check-swap'],
      '这一轮要交换哪两格？还是可以直接结束？',
      '按 minIndex 与 i 是否相同解释是否交换。',
    ],
    [
      ['swap'],
      '交换之后哪一个位置已经就位？',
      '对照前后两步的 i 与 minIndex，指出就位的是下标 i。若询问稳定性，用带身份的等值示例说明长距离交换的影响。',
    ],
  ],
  'quick-sort': [
    [
      ['init-pivot', 'init-pointers'],
      '这轮为什么拿这个数当枢轴？指针从哪开始？',
      '锁定当前递归区间 [low,high]。此版本取区间首项为 pivot，再从两端初始化 i、j。',
    ],
    [
      ['compare-right', 'compare-left'],
      '这次为什么只移动右指针或左指针？',
      '右侧遇到值大于等于枢轴时向左扫描，左侧遇到值小于等于枢轴时向右扫描。点出本步高亮的比较。',
    ],
    [
      ['fill-left', 'fill-right'],
      '现在把哪格填进哪个坑？',
      '读 fillFrom 和 fillTo，用写入前的快照取源值。说明本步是单向赋值，枢轴暂存，动画可在这一帧画出写入效果。',
    ],
    [
      ['place-pivot'],
      '为什么枢轴现在能确定位置？两边还要做什么？',
      '指出 i=j 与枢轴归位下标。左边值不大于枢轴，右边值不小于枢轴。后续分别处理左右子区间。',
    ],
  ],
  'heap-sort': [
    [
      ['build-start', 'heapify-call', 'heapify-init'],
      '为什么从这里建堆？现在在调整哪棵子树？',
      '建堆从 floor(n/2)-1 开始向前检查。按 lineId 区分全量建堆与取出堆顶后对剩余前缀的调整。说明当前根和有效子节点。',
    ],
    [
      ['compare', 'update-largest'],
      '在根和两个孩子之间，当前候选为什么变了？',
      '根据步骤高亮和 heapSize 确认有效孩子，用前后帧解释 largest。',
    ],
    [
      ['check-swap', 'swap:swap-node'],
      '交换子树节点后，为什么可能还要往下调整？',
      '区分交换前和交换后，指出 i 与 largest。小值下沉后，从它落到的位置继续检查。',
    ],
    [
      ['extract-start', 'swap-root', 'swap:swap-root'],
      '为什么把堆顶放到末端？接下来哪段还在堆里？',
      '堆顶是当前有效堆的最大值。根交换前旧堆含 A[i]，交换后 [0,i-1] 仍待调整，A[i] 加入已就位后缀。',
    ],
  ],
  'merge-sort': [
    [
      ['divide', 'merge-start'],
      '当前区间怎么分？现在要合并哪两段？',
      '指出 [low,mid] 与 [mid+1,high]。区分拆分和两段已分别有序后开始归并。',
    ],
    [
      ['compare'],
      '两段都还有数，为什么从这一边取？',
      '比较当前 A[i] 和 A[j]，取小值。相等时先取左段，保留相同键的原顺序。',
    ],
    [
      ['pick'],
      '刚才取的是谁？为什么只移动了那一边的指针？',
      '用 readIndex、pickedValue 与 lineId 确认来源。复制剩余元素时，指出已经读完的一段。',
    ],
    [
      ['copy', 'merge'],
      '临时数组这格写回主数组哪里？这一段现在有序了吗？',
      '写回帧的 p 已自增，本次写入下标是 low+p-1。merge 时总结当前已合并区间，结合 done 判断整表是否结束。',
    ],
  ],
  'radix-sort': [
    [
      ['find-max', 'scan-max', 'digit-loop'],
      '这轮按个位、十位还是百位？一共需要处理到哪位？',
      '从 exp 判断当前位，用 maxv 解释何时结束。数字位按 floor(值/exp)%10 取得。',
    ],
    [
      ['count-init', 'count-digit'],
      '为什么这个数被计进这个格？',
      '说清正在统计数位 0～9。优先对照本步计数增量；本帧缺少源下标时用步骤说明核对。',
    ],
    [
      ['prefix'],
      '频次变成累计计数后，这格表示什么？',
      '给出这一格更新前后含义。前缀累加后它表示当前位小于等于该数字的元素数。',
    ],
    [
      ['fill-tmp', 'place'],
      '为什么从右往左回填？这次写到临时数组哪里？',
      '用写入前的累计计数减 1 算下标，或用本步递减后的计数读取下标。解释同一数位的元素如何保持输入到本轮时的相对顺序。',
    ],
    [
      ['copy'],
      '这轮回填后已经全部有序了吗？',
      '解释数组已按当前位稳定重排，前一轮较低位的顺序在同一当前位内得以保留。是否结束按当前位权和最大值判断。',
    ],
    [
      ['error'],
      '为什么这组输入没有开始排序？',
      '按校验信息说明本版本接受非负整数。工作台入口已拒绝时，显示输入校验结果。',
    ],
  ],
  'counting-sort': [
    [
      ['count_init'],
      '输入有负数，计数数组怎么分配？',
      '用 min、max 算 countLength=max-min+1，解释数值 x 映射到 x-min。',
    ],
    [
      ['count_inc'],
      '这次给哪一个计数格加了 1？',
      '用 value 和 countDiff.index/old/new 给出实际变化。',
    ],
    [
      ['prefix_sum'],
      '这个计数格累加以后表示什么？',
      '用 countDiff 说明该格从本值频次变为截至本值的累计数。需要完整表时从本次运行开始应用到当前步的增量。',
    ],
    [
      ['place_output'],
      '这次把哪个值写到哪里？为什么计数又减了 1？',
      '输出位置为 countDiff.old-1，数值为 min+countDiff.index。用 output 核对写入，解释从右往左回填如何处理等值。',
    ],
    [
      ['error'],
      '是元素类型不对，还是值域太大？',
      '依据实际校验信息讲清失败原因。当前值域跨度上限为 5000。',
    ],
  ],
  'multiway-merge': [
    [
      ['skip-empty', 'pass-start'],
      '这趟还有几段？本批最多能合并几段？',
      '空段被跳过。对照 runs、pass、k 和本批段范围，最后一批可以少于 k 段。',
    ],
    [
      ['select'],
      '为什么从这一段取数？两个段首相等时先取谁？',
      '比较 candidates 中各段当前未读元素，选最小值。相等时选段号较小的一项。',
    ],
    [
      ['output'],
      '刚才输出了哪个值？哪个游标往前走？',
      '用 selected.run/index/value 和前后的 positions，说明只有来源段的读指针推进一格。',
    ],
    [
      ['run-end', 'pass-end'],
      '这是一批归并完了，还是整趟结束了？',
      '本批耗尽后得到一条有序段。整趟结束时 runs 已变成本趟产生的新段，用它判断是否还要下一趟。',
    ],
  ],
  'replacement-selection': [
    [
      ['load'],
      '为什么一开始只读这么多项？',
      '用 capacity 和 readIndex 说明缓冲区装了哪些项，区分已读和未读。',
    ],
    [
      ['output'],
      '为什么选这一项？冻结区里更小的能先出吗？',
      '当前段只能从 active 取最小项。用 selected 与 currentRun 说明此步的输出。',
    ],
    [
      ['freeze', 'activate'],
      '新读到的数为什么进冻结区，或者还能留在活动区？',
      '比较 incoming.value 与刚输出的 selected.value。严格小于时冻结，等于或更大时进入活动区。',
    ],
    [
      ['run-end', 'new-run'],
      '为什么现在换段？',
      '活动区耗尽后结束当前有序段。将冻结区转为下一段的活动区，说明前后两段各自有序。',
    ],
    [
      ['done'],
      '最后生成了几段？接下来怎么得到一条有序序列？',
      '用 result 核对每段。输出是初始有序段，可继续交给多路归并。',
    ],
  ],
  'optimal-merge-tree': [
    [
      ['init'],
      '这些候选节点按什么先后排？',
      '按 nodes 核对各候选权重，说明权重相同时按节点创建顺序。',
    ],
    [
      ['select'],
      '这一步为什么挑这两个节点？',
      '用 selected 取两个节点的权重。选中帧中它们已从 candidates 移出，必要时回看上一步的候选。',
    ],
    [
      ['merge'],
      '合并后的节点多重？总代价为什么又增加了？',
      '说明 parent 的权重是两个子节点权重之和，本步累计代价增加同样的量，然后把新节点放回候选。',
    ],
    [
      ['done'],
      '根节点权重和总代价分别表示什么？',
      '根权重是所有输入权重之和。cost 累加每次合并的权重。空输入根是 null，只有一段时合并代价为 0。',
    ],
  ],
};

const START_PROMPT = [
  '这个算法从哪里开始？',
  '结合实际输入，说明这个算法先做哪项工作。空输入或单元素时，解释为什么无需比较。归并类按实际输入说明空段、单段或零次合并。',
];
const FINISH_PROMPT = [
  '这次运行结束了吗？结果在哪里？',
  '先根据事件与结果判断是否成功结束。用实际结果说明输出是有序数组、有序段还是归并树。',
];
const FALLBACK_PROMPT = [
  '这一步改变了什么？',
  '对照本步和上一步的实际数值、下标以及高亮源码，解释当前动作和变化。',
];
const COMMON_PROMPTS = {
  init: START_PROMPT,
  sorted: FINISH_PROMPT,
  done: FINISH_PROMPT,
  error: [
    '为什么这组数据不能运行？',
    '根据本步的校验说明解释失败原因与可接受的输入。',
  ],
};

export function sortingStepPrompt(algorithm, step) {
  if (!step || !Object.hasOwn(RULES, algorithm)) return null;

  const exactEvent = step.event + ':' + step.lineId;
  const rule = RULES[algorithm].find(([events]) => events.includes(exactEvent))
    ?? RULES[algorithm].find(([events]) => events.includes(step.event));
  const [question, guide] = rule
    ? rule.slice(1)
    : Object.hasOwn(COMMON_PROMPTS, step.event) ? COMMON_PROMPTS[step.event] : FALLBACK_PROMPT;
  return { question, guide };
}
