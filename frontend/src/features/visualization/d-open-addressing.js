import { gridLayer } from '../../../vendor/plus/vendor/engine/model.js';
import { createTraceAnimation } from './trace-animation.js';

const PAGE_SIZE = 32;
const PATH_SIZE = 12;

function probePath(v, quadratic) {
  const home = v.hash ?? v.h1;
  return v.visited ?? Array.from({ length: v.probes }, (_, i) =>
    (home + (quadratic ? i * i : i * (v.h2 ?? 1))) % v.capacity);
}

function createProbeState(quadratic, doubleHash) {
  const element = document.createElement('div');
  element.className = 'd-probe-state';
  element.innerHTML = `
    <div class="d-probe-operation">
      <h3>当前操作</h3>
      <strong data-probe-action></strong>
      <dl class="d-probe-hashes" hidden>
        <div>
          <dt>h₁ · 起始槽</dt>
          <dd><strong data-probe-h1></strong><small data-probe-h1-formula></small></dd>
        </div>
        <div>
          <dt>h₂ · 步长</dt>
          <dd><strong data-probe-h2></strong><small data-probe-h2-formula></small></dd>
        </div>
      </dl>
      <p data-probe-formula></p>
      <p class="d-probe-outcome" hidden></p>
    </div>
    <h3>探测路径</h3>
    <p class="d-probe-count"></p>
    <ol class="d-probe-path" aria-label="按探测顺序访问的槽位"></ol>
  `;
  const action = element.querySelector('[data-probe-action]');
  const formula = element.querySelector('[data-probe-formula]');
  const hashes = element.querySelector('.d-probe-hashes');
  const homeValue = hashes.querySelector('[data-probe-h1]');
  const strideValue = hashes.querySelector('[data-probe-h2]');
  const homeFormula = hashes.querySelector('[data-probe-h1-formula]');
  const strideFormula = hashes.querySelector('[data-probe-h2-formula]');
  const outcome = element.querySelector('.d-probe-outcome');
  const count = element.querySelector('.d-probe-count');
  const path = element.querySelector('.d-probe-path');

  return {
    element,
    label: doubleHash ? '双散列探测操作与路径' : quadratic ? '平方探测操作与路径' : '线性探测操作与路径',
    canvasLabel: '哈希槽位画布',
    showStep(step) {
      const v = step.variables;
      const { capacity, h1, h2, key, phase, probeIndex, probes, slot, used } = v;
      const home = v.hash ?? h1;
      const history = probePath(v, quadratic);
      action.textContent = key == null
        ? (step.done ? '建表完成' : '创建空表')
        : `${phase === 'search' ? '查找' : '插入'} ${key}`;
      hashes.hidden = h2 == null;
      if (h2 != null) {
        homeValue.textContent = h1;
        strideValue.textContent = h2;
        homeFormula.textContent = `${key} mod ${capacity}`;
        strideFormula.textContent = `1 + (${key} mod ${capacity - 1})`;
      }
      if (slot != null) {
        const offset = doubleHash ? `${probeIndex} × ${h2}` : quadratic ? `${probeIndex}²` : probeIndex;
        formula.textContent = `槽位 = (${home} + ${offset}) mod ${capacity} = ${slot}`;
      } else if (probes) formula.textContent = quadratic ? `达到探测上限 ${capacity} 次` : `已检查全部 ${capacity} 个槽位`;
      else if (h2 != null) formula.textContent = '槽位 = (h₁ + i × h₂) mod m';
      else if (home != null) formula.textContent = `初始槽 = ${key} mod ${capacity} = ${home}`;
      else formula.textContent = `已占用 ${used.filter(Boolean).length} / ${capacity} 格`;

      const exhausted = step.event === 'probe-exhausted';
      const full = step.event === 'table-full';
      outcome.hidden = !exhausted && !((quadratic || doubleHash) && full);
      outcome.textContent = exhausted ? `本轮探测耗尽 · 仍有 ${v.emptySlots} 个空槽未探测到` : '表已满 · 空槽 0 个';

      const first = Math.max(0, history.length - PATH_SIZE);
      const movement = quadratic ? '偏移按 i² 增长' : `每次后移 ${h2 ?? 1} 格`;
      count.textContent = probes
        ? `已探测 ${probes} 次`
        : (home == null ? '等待选定初始槽' : `从槽 ${home} 开始，${movement}`);
      if (quadratic && probes) count.textContent += ` · 到达 ${new Set(history).size} 个不同槽位`;
      if (!quadratic && !doubleHash && home != null && home + probes > capacity) count.textContent += ' · 表尾回绕到槽 0';
      if (first) count.textContent += ` · 省略前 ${first} 次`;
      const earlier = new Set(history.slice(0, first));
      const items = history.slice(first).map((position, index) => {
        const attempt = first + index;
        const item = document.createElement('li');
        const label = document.createElement('span');
        label.textContent = String(position);
        item.append(label);
        if (quadratic) {
          const offset = document.createElement('small');
          offset.textContent = '+' + attempt * attempt;
          item.append(offset);
          if (earlier.has(position)) {
            item.dataset.repeat = 'true';
            item.title = `再次探测槽 ${position}`;
          }
          earlier.add(position);
        } else if (attempt > 0 && position < history[attempt - 1]) item.dataset.wrap = 'true';
        if (attempt === history.length - 1 && position === slot) item.dataset.state = step.event;
        return item;
      });
      path.replaceChildren(...items);
    },
  };
}

function slotFrame(step, viewport, page, quadratic) {
  const v = step.variables;
  const { capacity, hash, probes, slot, table, used } = v;
  const first = page * PAGE_SIZE;
  const values = table.slice(first, first + PAGE_SIZE).map((value, index) => used[first + index] ? value : '空');
  const indices = values.map((_, index) => first + index);
  const local = position => indices.includes(position) ? [position - first] : [];
  const history = new Set(probePath(v, quadratic));
  const visited = indices.flatMap((position, index) => history.has(position) && position !== slot ? [index] : []);
  const unreached = step.event === 'probe-exhausted'
    ? indices.flatMap((position, index) => !used[position] && !history.has(position) ? [index] : [])
    : [];
  const title = capacity > PAGE_SIZE ? `哈希槽位 ${first}–${indices.at(-1)} / ${capacity} 格` : '哈希槽位';
  const columns = Math.max(1, Math.floor((viewport.clientWidth - 24) / 76));
  const rows = Math.ceil(values.length / columns);

  return [gridLayer({
    id: 'd-probe-slots', title, values: [values], cellLabels: indices.map(String),
    roles: {
      focus1: unreached,
      focus2: visited,
      added: step.event === 'place' ? local(slot) : (probes ? [] : local(hash ?? v.h1)),
      done: step.event === 'found' ? local(slot) : [],
      swap: ['place', 'found'].includes(step.event) ? [] : local(slot),
    },
    props: { indexedArray: true, canvasWidth: 160, canvasHeight: Math.max(160, 32 + rows * 58) },
  })];
}

export function createOpenAddressingAnimation(host, run, config, explainHost) {
  const quadratic = run.algorithm === 'hash-quadratic-probing';
  const doubleHash = run.algorithm === 'hash-double-hashing';
  let page = 0;
  const frame = (step, viewport) => slotFrame(step, viewport, page, quadratic);
  const animation = createTraceAnimation(host, explainHost, createProbeState(quadratic, doubleHash), frame, 'd', { run, config, fillViewport: true });
  const viewport = host.querySelector('.trace-animation-viewport');
  const capacity = run.steps[0].variables.capacity;
  const pane = document.createElement('div');
  pane.className = 'd-probe-slots';
  const header = document.createElement('div');
  header.className = 'd-probe-slots-head';
  header.innerHTML = '<h3>哈希槽位</h3><select aria-label="查看槽位范围" hidden></select>';
  const pages = header.querySelector('select');
  if (capacity > PAGE_SIZE) {
    pages.hidden = false;
    for (let first = 0; first < capacity; first += PAGE_SIZE) {
      const label = `槽 ${first}–${Math.min(first + PAGE_SIZE, capacity) - 1}`;
      pages.add(new Option(label, String(first / PAGE_SIZE)));
    }
    pages.addEventListener('change', () => {
      page = Number(pages.value);
      viewport.scrollTop = 0;
      if (animation.getStep()) animation.showStep(animation.getStep());
    });
  }
  viewport.before(pane);
  pane.append(header, viewport);

  return {
    ...animation,
    showStep(step) {
      const { hash, h1, slot } = step.variables;
      const target = slot ?? probePath(step.variables, quadratic).at(-1) ?? hash ?? h1;
      const nextPage = Math.floor((target ?? 0) / PAGE_SIZE);
      if (nextPage !== page || target == null) viewport.scrollTop = 0;
      page = nextPage;
      pages.value = String(page);
      animation.showStep(step);
      if (target == null) return;
      const cell = viewport.querySelector(`[data-avc-key="g-${target % PAGE_SIZE}"] rect`)?.getBoundingClientRect();
      if (!cell) return;
      const bounds = viewport.getBoundingClientRect();
      if (cell.top < bounds.top || cell.bottom > bounds.top + viewport.clientHeight) {
        viewport.scrollTop += (cell.top + cell.bottom - viewport.clientHeight) / 2 - bounds.top;
      }
    },
  };
}
