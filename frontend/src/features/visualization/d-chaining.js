import { linkLayer } from '../../../vendor/plus/vendor/engine/model.js';
import { createTraceAnimation } from './trace-animation.js';

const nodeId = key => 'key-' + key;

function reveal(pane, target) {
  const frame = pane.getBoundingClientRect();
  const box = target.getBoundingClientRect();
  const padding = 8;
  if (box.left < frame.left + padding) pane.scrollLeft += box.left - frame.left - padding;
  else if (box.right > frame.left + pane.clientWidth - padding) {
    pane.scrollLeft += box.right - frame.left - pane.clientWidth + padding;
  }
  if (box.top < frame.top + padding) pane.scrollTop += box.top - frame.top - padding;
  else if (box.bottom > frame.top + pane.clientHeight - padding) {
    pane.scrollTop += box.bottom - frame.top - pane.clientHeight + padding;
  }
}

function createBucketState(bucketCount, selectedBucket, selectBucket) {
  const element = document.createElement('div');
  element.className = 'd-chain-state';
  element.innerHTML = `
    <div class="d-probe-operation">
      <h3>当前操作</h3>
      <strong data-chain-action></strong>
      <p data-chain-formula></p>
      <p data-chain-comparison></p>
    </div>
    <h3>桶数组</h3>
    <p class="d-bucket-hint">每格显示链长，点击桶可查看对应链表。</p>
    <div class="d-bucket-array" role="group" aria-label="哈希桶数组"></div>
  `;
  const action = element.querySelector('[data-chain-action]');
  const formula = element.querySelector('[data-chain-formula]');
  const comparison = element.querySelector('[data-chain-comparison]');
  const list = element.querySelector('.d-bucket-array');
  const counts = Array(bucketCount);
  const buttons = Array.from({ length: bucketCount }, (_, bucket) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.bucket = String(bucket);
    button.setAttribute('aria-pressed', 'false');
    const index = document.createElement('small');
    index.textContent = `桶 ${bucket}`;
    const count = document.createElement('strong');
    button.append(index, count);
    button.addEventListener('click', () => selectBucket(bucket));
    return button;
  });
  list.append(...buttons);
  let displayed;
  let active;

  return {
    element,
    list,
    buttons,
    label: '哈希计算与桶数组',
    canvasLabel: '桶链表画布',
    showStep(step) {
      const { buckets, bucketIndex, chain, compared, key, phase, position } = step.variables;
      action.textContent = key == null ? (step.done ? '建表完成' : '创建空桶')
        : `${phase === 'search' ? '查找' : '插入'} ${key}`;
      formula.textContent = bucketIndex == null ? `共 ${bucketCount} 个桶` : `桶号 = ${key} mod ${bucketCount} = ${bucketIndex}`;
      comparison.textContent = {
        compare: `第 ${compared} 次比较 · ${chain[position]} 与 ${key}`,
        duplicate: `重复键 · 链长仍为 ${chain.length}`,
        'insert-tail': chain.length === 1 ? '空桶接入首结点' : `链尾接入 ${key}`,
        found: `命中第 ${position + 1} 个结点 · 共比较 ${compared} 次`,
        'not-found': compared ? `链已查完 · 共比较 ${compared} 次` : '空桶 · 无需比较',
      }[step.event] ?? '';
      comparison.hidden = !comparison.textContent;

      if (active != null && active !== bucketIndex) delete buttons[active].dataset.current;
      if (bucketIndex != null) buttons[bucketIndex].dataset.current = step.event === 'found' ? 'found' : 'active';
      active = bucketIndex;
      const selected = selectedBucket();
      if (displayed !== selected) {
        buttons[displayed]?.setAttribute('aria-pressed', 'false');
        buttons[selected].setAttribute('aria-pressed', 'true');
        displayed = selected;
      }
      buckets.forEach((chain, index) => {
        const length = chain.length;
        if (counts[index] === length) return;
        counts[index] = length;
        buttons[index].lastElementChild.textContent = length;
        buttons[index].setAttribute('aria-label', `桶 ${index}，${length} 个结点`);
      });
    },
  };
}

function chainFrame(step, viewport, bucket) {
  const v = step.variables;
  const chain = v.buckets[bucket];
  const active = bucket === v.bucketIndex;
  const current = active && v.position != null ? [nodeId(chain[v.position])] : [];
  const visited = active ? chain.slice(0, v.position ?? v.compared).map(nodeId) : [];
  const inserted = step.event === 'insert-tail';
  const found = step.event === 'found';
  const nodes = chain.map((value, index) => ({
    id: nodeId(value), value,
    next: index + 1 === chain.length ? null : nodeId(chain[index + 1]),
  }));
  const tailLink = inserted && active && chain.length > 1
    ? [{ from: nodes.at(-2).id, to: current[0], stroke: '#0b5cad' }] : [];
  const nodeW = Math.max(88, ...chain.map(key => String(key).length * 8 + 14));
  const canvasWidth = 250;
  const columns = Math.max(1, Math.floor((Math.max(canvasWidth, viewport.clientWidth) - 16) / (nodeW + 40)));
  const rows = Math.ceil(chain.length / columns);
  return [linkLayer({
    id: 'd-chain', title: `桶 ${bucket} 的链表 · ${chain.length} 个结点`, nodes, links: tailLink, head: nodes[0]?.id,
    roles: {
      focus2: visited, swap: inserted || found ? [] : current,
      added: inserted ? current : [], done: found ? current : [],
    },
    props: { fitViewport: true, nodeW, canvasWidth, canvasHeight: Math.max(180, 88 + rows * 96) },
  })];
}

export function createChainingAnimation(host, run, config, explainHost) {
  let bucket = 0;
  const state = createBucketState(run.steps[0].variables.bucketCount, () => bucket, index => {
    const current = animation.getStep();
    if (!current || bucket === index) return;
    bucket = index;
    viewport.scrollTo(0, 0);
    animation.showStep(current);
  });
  const frame = (step, viewport) => {
    heading.textContent = `桶 ${bucket} 的链表 · ${step.variables.buckets[bucket].length} 个结点`;
    return chainFrame(step, viewport, bucket);
  };
  const animation = createTraceAnimation(host, explainHost, state, frame, 'd', { run, config, fillViewport: true });
  const viewport = host.querySelector('.trace-animation-viewport');
  const pane = document.createElement('div');
  pane.className = 'd-chain-pane';
  const heading = document.createElement('h3');
  viewport.before(pane);
  pane.append(heading, viewport);

  return {
    ...animation,
    showStep(step) {
      const { buckets, bucketIndex, chain, position, compared } = step.variables;
      const nextBucket = bucketIndex ?? Math.max(0, buckets.findIndex(chain => chain.length));
      if (bucket !== nextBucket || position == null && !compared) viewport.scrollTo(0, 0);
      bucket = nextBucket;
      animation.showStep(step);
      reveal(state.list, state.buttons[bucket]);
      const key = chain[position ?? compared - 1];
      const node = key == null ? null : viewport.querySelector(`[data-avc-key="nfill-${nodeId(key)}"] rect`);
      if (node) reveal(viewport, node);
    },
  };
}
