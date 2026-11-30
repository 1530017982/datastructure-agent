import { stateText } from '../workbench/c-algorithms.js';
import { eVariableText } from '../workbench/e-state.js';
import { gVariableText } from '../workbench/g-state.js';
import { describeStringMatchStep } from '../workbench/string-match-step.js';
import { describeTreeStep } from '../workbench/tree-step.js';
import { describeSearchStep } from '../workbench/search-step.js';
import { describeListStep } from '../workbench/list-step.js';
import { describeStackMatrixStep } from '../workbench/stack-matrix-step.js';
import { describeGraphStep } from './graph-explanation.js';

function short(value) {
  if (Array.isArray(value)) {
    if (!value.length) return '空';
    const items = value.slice(0, 6).map(short).join('、');
    return value.length > 6 ? items + '…（共 ' + value.length + ' 项）' : items;
  }
  const text = stateText(value);
  return text.length > 96 ? text.slice(0, 95) + '…' : text;
}

function fields(pairs) {
  return pairs.flatMap(([label, value]) => {
    if (value == null || value === '—' || value === '') return [];
    return [label + ' ' + short(value)];
  });
}

function dataDetails(run, { variables: v, algorithm, event, stepIndex, result }) {
  switch (algorithm) {
    case 'optimal-merge-tree': {
      if (event === 'merge') {
        const [left, right] = v.selected.map(id => v.nodes[id].weight);
        const parent = v.nodes[v.parent].weight;
        return [`本次合并 ${left} + ${right} = ${parent}`, `累计代价 ${v.cost - parent} + ${parent} = ${v.cost}`];
      }
      if (event === 'done') {
        const root = result.root == null ? null : v.nodes[result.root];
        return [root ? `根节点权重 ${root.weight}` : '没有待归并的段', `总代价 ${v.cost}`,
          v.nodes.length <= 1 ? '无需合并' : '总代价为每次合并权重之和'];
      }
      if (event === 'init') {
        return [`初始候选 ${v.candidates.length} 项`, '每次取出权重最小的两个节点，相同权重按创建顺序选取'];
      }
      const picked = v.selected.map(id => '#' + id + '（权重 ' + v.nodes[id].weight + '）').join('、');
      return fields([['取出', picked], ['剩余候选', v.candidates.length + ' 项'], ['累计代价', v.cost]]);
    }
    case 'multiway-merge': {
      if (event === 'skip-empty') {
        const skipped = run.steps[stepIndex - 1].variables.runs.length - v.runs.length;
        return [`跳过 ${skipped} 个空段`, `剩余 ${v.runs.length} 个非空段`];
      }
      if (event === 'pass-start') {
        return [`本趟有 ${v.runs.length} 段`, `每批最多 ${v.k} 段，共 ${Math.ceil(v.runs.length / v.k)} 批`];
      }
      if (event === 'run-end') {
        return [`本批 ${v.group.length} 段已读完`, `新段共 ${v.output.length} 项`, `本趟已生成 ${v.producedRuns.length} 段`];
      }
      if (event === 'pass-end') {
        return [`第 ${v.pass} 趟生成 ${v.runs.length} 段`, v.runs.length > 1 ? '这些段将进入下一趟' : '已经合成一条有序段'];
      }
      if (event === 'done') {
        return [`共归并 ${v.pass} 趟`, `最终有序序列包含 ${v.output.length} 项`];
      }
      const { selected } = v;
      const position = selected ? v.positions[selected.run - v.groupStart] : null;
      const next = event === 'output' ? (v.runs[selected.run][position] === undefined ? '已读完' : '移到下标 ' + position) : null;
      const details = fields([['输入有序段', event === 'init' ? v.runs.length : null],
        ['归并路数', event === 'init' ? v.k : null], ['归并趟次', v.pass || null],
        ['来源', selected && `段 ${selected.run}，下标 ${selected.index}，值 ${selected.value}`],
        ['来源游标', next], ['写入下标', event === 'output' ? v.output.length - 1 : null]]);
      if (event === 'select') {
        const tied = v.candidates.some(candidate => candidate.run !== selected.run && candidate.value === selected.value);
        details.push(tied ? '候选值相同时先取段号较小的一路' : `比较 ${v.candidates.length} 个未读段首，选取最小值`);
      }
      return details;
    }
    case 'replacement-selection': {
      if (event === 'run-end') return [`活动区已空，本段共输出 ${v.runs.at(-1).length} 项`, `冻结的 ${v.frozen.length} 项留到下一段`];
      if (event === 'new-run') return [`解冻 ${v.active.length} 项，开始下一段（编号 ${v.runIndex}）`, `先从当前最小值 ${v.active[0].value} 开始输出`];
      if (event === 'done') {
        if (!v.runs.length) return ['输入为空，未生成有序段'];
        return [`共生成 ${v.runs.length} 段，各段长度 ${short(v.runs.map(values => values.length))}`,
          v.runs.length > 1 ? '可以继续用多路归并合成一个有序序列' : '结果已是一条有序段'];
      }
      const readValue = v.incoming ? `A[${v.incoming.index}] = ${v.incoming.value}` : null;
      const last = v.incoming ? v.selected.value : null;
      return fields([
        ['当前输出段', v.runIndex],
        ['读入', readValue], ['本段末值', last],
        ['输出来源', event === 'output' ? `A[${v.selected.index}] = ${v.selected.value}` : null],
        ['段内写入下标', event === 'output' ? v.currentRun.length - 1 : null],
        ['缓冲占用', v.active.length + v.frozen.length + ' / ' + v.capacity],
        ['下一读取位置', event === 'load' ? v.readIndex < v.array.length ? `A[${v.readIndex}]` : '输入已读完' : null],
        ['已完成有序段', v.runs.length ? v.runs.length + ' 段' : null],
      ]);
    }
    default: {
      const current = v.nodes.find(node => node.id === v.currentNode);
      return fields([['当前键', v.key], ['当前节点的键', current?.keys],
        ['访问路径', v.path?.length ? v.path : null], ['根节点', v.root == null ? '空' : '#' + v.root]]);
    }
  }
}

function keyedDetails(v) {
  if (v.table) {
    const slotValue = v.slot == null ? null : v.used[v.slot] ? v.table[v.slot] : '空槽';
    return fields([['当前键', v.key], ['初始槽', v.hash ?? v.h1], ['探测步长', v.h2],
      ['槽 ' + v.slot + ' 的内容', slotValue], ['探测次数', v.probes]]);
  }
  if (v.buckets) {
    return fields([['当前键', v.key], ['当前桶', v.bucketIndex],
      ['桶内键', v.bucketIndex == null ? null : v.buckets[v.bucketIndex]], ['比较次数', v.compared],
      ['桶数量', v.bucketIndex == null ? v.buckets.length : null]]);
  }
  const current = v.nodes.find(node => node.key === (v.unbalancedAt ?? v.z ?? v.path?.at(-1) ?? v.key));
  return fields([['根键', v.root ?? '空'], ['访问路径', v.path?.length ? v.path : null],
    ['平衡因子', current?.bf], ['旋转类型', v.rotation],
    ['当前节点颜色', current?.color == null ? null : current.color === 'R' ? '红' : '黑']]);
}

function stringDetails(run, step) {
  const v = step.variables;
  switch (step.algorithm) {
    case 'naive-string-match':
    case 'kmp':
      return describeStringMatchStep(run, step);
    case 'critical-path':
    case 'expression-dag':
      return [describeGraphStep(run, step).detail];
    default:
      return fields([['当前词元', v.token], ['左操作数', v.left], ['右操作数', v.right], ['计算结果', v.value],
        ['节点', v.currentNode], ['当前节点缓存值', v.cache?.[v.currentNode]],
        ['运算符栈', v.operators.map(token => token.text)], ['后缀序列', v.output.map(token => token.text)]]);
  }
}

export function describeStructuredStep(run, step, config, packageId) {
  const { variables: v } = step;
  const search = describeSearchStep(step, run.steps?.[step.stepIndex - 1]);
  let details = search ? [search.detail] : null;
  if (packageId === 'c') details ??= dataDetails(run, step);
  if (packageId === 'd') details ??= keyedDetails(v);
  if (packageId === 'e') {
    const previous = run.steps[step.stepIndex - 1];
    const detail = describeListStep(run, step) ?? describeStackMatrixStep(run, step);
    details = detail ? [detail]
      : fields(config.fields.map(([key, label]) => [label, eVariableText(key, step, run.input, previous)]));
    if (!details.length) details = fields([['元素数量', step.array?.length ?? v.nodes?.length ?? 0]]);
  }
  if (packageId === 'f') {
    const detail = describeStackMatrixStep(run, step);
    details = detail ? [detail] : stringDetails(run, step);
  }
  if (packageId === 'g') details ??= describeTreeStep(step)
    ?? fields(config.fields.map(([key, label]) => [label, gVariableText(config, key, v)]));
  const position = '第 ' + (step.stepIndex + 1) + ' 步';
  return [position, ...(details ?? []), ...(step.done ? ['运行结束'] : [])].join(' ｜ ');
}
