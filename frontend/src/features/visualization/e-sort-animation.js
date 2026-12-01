import { countingSnapshot, eVariableText } from '../workbench/e-state.js';
import { animateArrayValue, createArrayAnimationRow } from './array-animation-row.js';
import { createRadixBuckets } from './e-radix-buckets.js';
import { createExplanationPanel } from './explanation-panel.js';
import { windowStart } from './trace-animation.js';

const digitNames = ['个位', '十位', '百位', '千位', '万位', '十万位', '百万位', '千万位', '亿位', '十亿位'];
const COUNT_WINDOW = 21;

function backfillSource(length, output) {
  // Each placement fills one previously empty slot, including when duplicate values are placed.
  return length - output.filter(value => value != null).length;
}

function inputRow(step, title, source, detail, finished = false) {
  return {
    title, detail, values: step.array, focus: source, finished, emptyText: '数组为空',
    roles: source == null ? {} : { focus2: [source] },
  };
}

function outputRow(title, output, destination, detail, emptyText, finished = false) {
  return {
    title, detail, values: output, focus: destination, finished, emptyText,
    roles: destination == null ? {} : { added: [destination] },
  };
}

function radixStepDetail(step, { previous, source, bucket, destination, digitName }) {
  const { array, event, variables: { cnt, exp, maxv } } = step;
  switch (event) {
    case 'init':
      return `共 ${array.length} 项。按个位到高位逐轮稳定排序。`;
    case 'find-max':
      return `以首项 ${maxv} 作为最大值候选。`;
    case 'scan-max':
      return maxv === 0 ? '最大值为 0，所有元素都是 0，无需处理数位。'
        : `最大值为 ${maxv}，因此最多处理 ${String(maxv).length} 位。`;
    case 'digit-loop':
      return `本轮取${digitName}，计算 floor(元素值 / ${exp}) % 10。`;
    case 'count-init':
      return `为${digitName}的数字 0 到 9 分别准备一个计数格，初始都为 0。`;
    case 'count-digit':
      return `A[${source}] = ${array[source]} 的${digitName}是 ${bucket}，cnt[${bucket}] 从 ${previous.cnt[bucket]} 增至 ${cnt[bucket]}。`;
    case 'prefix':
      return `cnt[${bucket}] = ${previous.cnt[bucket]} + ${cnt[bucket - 1]} = ${cnt[bucket]}，表示${digitName}小于或等于 ${bucket} 的元素总数。`;
    case 'fill-tmp':
      return '从右向左读取，用累计计数减 1 得到输出下标，保留同一数位的原有顺序。';
    case 'place':
      return `A[${source}] = ${array[source]} 的${digitName}为 ${bucket}，将 cnt[${bucket}] 从 ${previous.cnt[bucket]} 减至 ${destination}，写入 tmp[${destination}]。`;
    case 'copy':
      return `按${digitName}排好的 ${array.length} 项已写回，${exp === 1 ? '个位相同的元素保持输入顺序' : '当前数位相同的元素保留较低位的顺序'}。`;
    case 'sorted':
      return array.length <= 1 ? '输入至多一项，无需数位排序。' : `最终结果共 ${array.length} 项。`;
    default:
      return '';
  }
}

function countingStepDetail(step, snapshot, source) {
  const { array, event, variables: { min, max, countLength, countDiff } } = step;
  switch (event) {
    case 'init':
      return `共 ${array.length} 项，先确定数值范围，再统计各值出现的次数。`;
    case 'count_init':
      return `最小值 ${min}，最大值 ${max}，计数表共 ${countLength} 格。数值 x 对应下标 x − (${min})。`;
    case 'count_inc':
      return `读取 A[${source}] ｜ ${eVariableText('countDiff', step)}。`;
    case 'prefix_sum': {
      const { index, old, new: total } = countDiff;
      return `cnt[${index}] = ${old} + ${snapshot.counts[index - 1]} = ${total}，表示不大于 ${min + index} 的元素总数。`;
    }
    case 'place_output': {
      const { index, old, new: destination } = countDiff;
      return `从右往左读取 A[${source}] = ${array[source]}，用 cnt[${index}] − 1 = ${old} − 1 = ${destination} 定位输出。计数减至 ${destination}，下次把同值写在它前面。`;
    }
    case 'done':
      return array.length ? `最终结果共 ${array.length} 项，已经按升序排好。` : '输入为空，无需分配计数表。';
    default:
      return '';
  }
}

function createRadixFrame(run) {
  const countStarts = new Map(run.steps.filter(step => step.event === 'count-init')
    .map(step => [step.variables.exp, step.stepIndex]));
  const emptySlots = run.input.list.map(() => null);

  return function radixFrame(step) {
    const { cnt, exp, tmp } = step.variables;
    const previous = run.steps[step.stepIndex - 1]?.variables;
    const { event, array, done } = step;
    const countStart = countStarts.get(exp);
    const counting = event === 'count-digit';
    const summing = event === 'prefix';
    const writing = event === 'place';
    const copying = event === 'copy';
    const source = counting ? step.stepIndex - countStart - 1 : writing ? backfillSource(array.length, tmp) : null;
    const digit = source == null ? null : Math.floor(array[source] / exp) % 10;
    const bucket = summing ? step.stepIndex - countStart - array.length : digit;
    const digitName = exp && digitNames[Math.log10(exp)];
    const destination = writing ? cnt[digit] : null;
    const buckets = copying ? previous?.cnt : cnt;
    const output = copying ? previous?.tmp : tmp;
    const filling = writing || copying || event === 'fill-tmp';
    const bucketTitle = filling ? '回填游标' : summing ? '累计计数' : '数位频次';
    const firstTitle = done ? '排序结果' : '当前数组';
    const firstDetail = source != null ? `A[${source}] 的${digitName}是 ${digit}`
      : copying ? '已写回本轮结果' : digitName ? `处理${digitName} · 位权 ${exp}` : '';
    const bucketDetail = summing ? `cnt[${bucket}] += cnt[${bucket - 1}]`
      : bucket != null ? `数位 ${bucket} · ${previous.cnt[bucket]} → ${cnt[bucket]}`
        : filling && !copying ? '先减 1，再按新值写入' : '';
    const members = Array.from({ length: 10 }, () => []);
    if (buckets && event !== 'count-init') {
      const input = run.steps[countStart].array;
      input.slice(0, counting ? source + 1 : input.length).forEach((value, index) => {
        members[Math.floor(value / exp) % 10].push({ value, index });
      });
    }
    return [
      inputRow(step, firstTitle, source, firstDetail, event === 'sorted'),
      {
        title: bucketTitle, detail: bucketDetail, values: buckets, focus: bucket, members, source,
        explanation: radixStepDetail(step, { previous, source, bucket, destination, digitName }),
        placedFrom: copying ? 0 : writing ? source : null,
        related: summing ? bucket - 1 : null,
        emptyText: done ? '数位处理完毕' : '等待本轮计数',
      },
      outputRow('本轮输出', done ? [] : output ?? emptySlots, destination,
        writing ? `写入下标 ${destination}` : copying ? '本轮输出已写回' : '',
        done ? '结果见上方数组' : '数组为空'),
    ];
  };
}

function createCountingFrame(run, init) {
  const emptySlots = run.input.list.map(() => null);

  return function countingFrame(step, selectedStart) {
    const { countDiff, output } = step.variables;
    const { event, array, done } = step;
    const summing = event === 'prefix_sum';
    const writing = event === 'place_output';
    const source = event === 'count_inc' ? step.stepIndex - init.stepIndex - 1
      : writing ? backfillSource(array.length, output) : null;
    const destination = writing ? countDiff.new : null;
    const snapshot = countingSnapshot(run, step, init);
    const countTitle = writing || (done && snapshot) ? '回填游标' : summing ? '累计计数' : '数值频次';
    const first = snapshot ? (selectedStart ?? windowStart(snapshot.counts.length, COUNT_WINDOW, snapshot.current)) : 0;
    const shown = snapshot?.counts.slice(first, first + COUNT_WINDOW) ?? [];
    const labels = shown.map((_, offset) => snapshot.min + first + offset);
    const visibleIndex = index => index >= first && index < first + shown.length ? index - first : null;
    const focus = snapshot ? visibleIndex(snapshot.current) : null;
    const related = summing ? visibleIndex(snapshot.current - 1) : null;
    const largeRange = snapshot?.counts.length > COUNT_WINDOW;
    const range = largeRange ? `下标 ${first}–${first + shown.length - 1}，共 ${snapshot.counts.length} 项` : '';
    const detail = countDiff ? `数值 ${snapshot.min + countDiff.index} · ${countDiff.old} → ${countDiff.new}` : '格下为数值';

    return [
      inputRow(step, '输入数组', source, source == null ? '' : `读取 A[${source}]`),
      {
        title: [countTitle, range].filter(Boolean).join(' · '), detail, values: shown, labels,
        explanation: countingStepDetail(step, snapshot, source),
        focus: selectedStart == null ? focus : null,
        roles: countDiff ? { swap: focus, focus2: related } : {},
        emptyText: done ? '没有可统计的数值' : '等待确定最小值和最大值',
      },
      outputRow(done ? '排序结果' : '输出数组', event === 'done' ? step.result : output ?? emptySlots, destination,
        writing ? `写入下标 ${destination}` : '', '数组为空', event === 'done'),
    ];
  };
}

function createCountingRange(row, { min, countLength }) {
  const select = document.createElement('select');
  select.className = 'e-count-range';
  select.setAttribute('aria-label', '查看计数范围');
  select.hidden = true;
  select.add(new Option('跟随本步', ''));
  for (let first = 0; first < countLength; first += COUNT_WINDOW) {
    const last = Math.min(first + COUNT_WINDOW, countLength) - 1;
    select.add(new Option(`${min + first} 至 ${min + last}`, String(first)));
  }
  row.element.querySelector('.array-animation-label').append(select);
  return select;
}

export function createESortAnimation(host, explainHost, run) {
  const radix = run.algorithm === 'radix-sort';
  const init = radix ? null : run.steps.find(step => step.event === 'count_init');
  const frameFor = radix ? createRadixFrame(run) : createCountingFrame(run, init);
  const middle = radix ? createRadixBuckets() : createArrayAnimationRow('e-counts');
  const ranges = init?.variables.countLength > COUNT_WINDOW ? createCountingRange(middle, init.variables) : null;
  const rows = [createArrayAnimationRow('e-array'), middle, createArrayAnimationRow('e-output')];
  const element = document.createElement('div');
  element.className = 'e-sort-animation';
  element.classList.toggle('e-radix-animation', radix);
  element.dataset.vizEngine = 'plus-e';
  element.append(...rows.map(row => row.element));
  host.append(element);

  const { explain, caption, status } = createExplanationPanel();
  explainHost.replaceChildren(explain);
  let current = null;
  let cancelMove;

  const selectedStart = () => ranges?.value ? Number(ranges.value) : null;
  ranges?.addEventListener('change', () => {
    if (!current || ranges.hidden) return;
    middle.rewind();
    middle.show(frameFor(current, selectedStart())[1]);
  });

  function draw(step) {
    if (ranges) ranges.hidden = step.stepIndex < init.stepIndex;
    const frames = frameFor(step, selectedStart());
    frames.forEach((frame, index) => rows[index].show(frame));
    if (step.stepIndex === 0) rows.forEach(row => row.rewind());
    return frames;
  }

  function slideValue(step, frames) {
    const counting = step.event === 'count-digit';
    if (!counting && step.event !== 'place') return;
    const bucket = middle.activeBounds();
    const source = frames[0].focus;
    const row = counting ? rows[0].visibleCell(source) : rows[2].visibleCell(frames[2].focus);
    if (!bucket || !row) return;
    const chip = box => ({ left: box.left + (box.width - bucket.width) / 2, top: box.top + (box.height - bucket.height) / 2,
      width: bucket.width, height: bucket.height });
    cancelMove = animateArrayValue(element, step.array[source], chip(counting ? row : bucket), chip(counting ? bucket : row));
  }

  return {
    getStep: () => current,
    showStep(step) {
      cancelMove?.();
      const animate = radix && current?.stepIndex + 1 === step.stepIndex && !matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (ranges && current?.stepIndex !== step.stepIndex) ranges.value = '';
      current = step;
      const frames = draw(step);
      if (animate) slideValue(step, frames);
      caption.textContent = step.description;
      const outcome = step.event === 'error' ? '运行终止' : step.done ? '运行结束' : '';
      status.textContent = [`第 ${step.stepIndex + 1} 步`, frames[1].explanation, outcome].filter(Boolean).join(' ｜ ');
    },
    playEnterAnimation() {
      if (!current) return;
      cancelMove?.();
      rows.forEach(row => row.clear?.());
      draw(current);
    },
    destroy() {
      cancelMove?.();
      rows.forEach(row => row.clear?.());
      element.remove();
      explain.remove();
    },
  };
}
