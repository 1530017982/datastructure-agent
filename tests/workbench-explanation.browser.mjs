import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { customCodeEnabled } from '../frontend/src/features/workbench/algorithm-menu.js';

const { chromium } = await import(process.env.TEST_PLAYWRIGHT_MODULE
  ? pathToFileURL(process.env.TEST_PLAYWRIGHT_MODULE).href : 'playwright');
const server = spawn(process.execPath, ['backend/src/server.js'], {
  cwd: fileURLToPath(new URL('../', import.meta.url)),
  env: { ...process.env, PORT: '0', HOST: '127.0.0.1', AGENT_MOCK: 'true', RATE_LIMIT: 'false' },
  windowsHide: true,
});

const panel = page => page.locator('[data-explain-host]');
const status = page => panel(page).locator('.bsviz-status');

function sourcePositioned(page) {
  return page.waitForFunction(() => {
    const list = document.querySelector('#code-lines');
    const current = list.querySelector('[aria-current="step"]');
    if (!current || list.clientHeight === 0) return false;
    const center = list.getBoundingClientRect().top + list.clientTop + list.clientHeight / 2;
    const line = current.getBoundingClientRect();
    const offset = (line.top + line.bottom) / 2 - center;
    return Math.abs(offset) <= 1 || (list.scrollTop <= 1 && offset < 0) ||
      (list.scrollTop >= list.scrollHeight - list.clientHeight - 1 && offset > 0);
  }, null, { timeout: 2000 });
}

async function assertStep(page, position) {
  await page.waitForFunction(expected =>
    document.querySelector('[data-tl-ruler]').getAttribute('aria-valuenow') === String(expected),
  position);
  const action = await panel(page).locator('.bsviz-caption').textContent();
  const detail = await status(page).textContent();
  assert.ok(action.trim());
  assert.match(detail, new RegExp('^第 ' + position + ' 步'));
  assert.ok(detail.length > ('第 ' + position + ' 步').length, await page.locator('#algorithm-trigger').getAttribute('data-algorithm'));
  assert.doesNotMatch(action + detail, /undefined|NaN/);
  await sourcePositioned(page);
  return detail;
}

async function measure(page) {
  return panel(page).evaluate(host => {
    const viewport = host.closest('.viewport');
    const box = host.getBoundingClientRect();
    const bounds = viewport.getBoundingClientRect();
    const scene = viewport.querySelector('[data-viz-body]').getBoundingClientRect();
    const caption = getComputedStyle(host.querySelector('.bsviz-caption'));
    const status = getComputedStyle(host.querySelector('.bsviz-status'));
    return {
      inset: Math.round(box.left - bounds.left),
      top: Math.round(box.top - bounds.top),
      width: Math.round(box.width),
      captionSize: caption.fontSize,
      statusSize: status.fontSize,
      clearOfScene: box.bottom <= scene.top + 1,
    };
  });
}

async function open(page, base, id) {
  await page.goto(base + '/#workbench?algorithm=' + encodeURIComponent(id));
  await page.waitForFunction(algorithm => document.querySelector('#algorithm-trigger').dataset.algorithm === algorithm, id);
}

async function runDemo(page, base, id) {
  await open(page, base, id);
  await page.locator('#fillDemo').click();
  for (const id of ['#tree-next', '#c-next', '#bfs-next', '#uf-next']) {
    const next = page.locator(id);
    if (await next.isVisible()) await next.click();
  }
  await page.locator('#startBtn').click();
  await panel(page).locator('.bsviz-caption').waitFor();
}

const fullResultLayers = new Map([
  ['array-list-reverse', 'e-array'], ['array-list-delete-range', 'e-array'],
  ['radix-sort', 'e-array'], ['counting-sort', 'e-output'], ['multiway-merge', 'c-output'],
  ['sparse-matrix-transpose', 'e-transpose'], ['infix-to-postfix', 'f-postfix'],
]);

async function assertFinalColors(page, id) {
  const step = await page.evaluate(() => window.currentWorkbenchStep);
  assert.equal(step.done, true);
  const green = selector => page.locator(`[data-viz-body] ${selector}[fill="#e9f8ef"]`);
  const greenCells = layer => green(`svg[data-layer="${layer}"] [data-avc-key^="g-"] rect`);
  const layer = fullResultLayers.get(id);
  if (layer) {
    const values = step.result.triples ?? step.result;
    assert.equal(await greenCells(layer).count(), values.length, id);
  } else if (id === 'replacement-selection') {
    assert.equal(await greenCells('c-replacement-result-0').count(), step.result[0].length);
    assert.equal(await greenCells('c-replacement-result-1').count(), step.result[1].length);
  } else if (id === 'b-tree' || id === 'b-plus-tree') {
    const hits = step.result.queries.filter(query => query.found);
    assert.equal(await green('svg[data-layer="c-search-tree"] rect').count(), new Set(hits.map(query => query.node)).size);
    if (id === 'b-plus-tree') assert.deepEqual(await page.locator('.c-b-plus-leaf-keys [data-state="found"]').allTextContents(), hits.map(query => String(query.key)));
  } else if (id === 'naive-string-match') {
    const marked = await greenCells('f-naive-text').evaluateAll(cells => cells.map(cell => cell.closest('[data-avc-key]').dataset.avcKey));
    assert.deepEqual(marked, ['g-0', 'g-1', 'g-2', 'g-3']);
  } else if (id === 'floyd') {
    const reachable = step.variables.matrix.flatMap(row => row.split(', ')).filter(distance => distance !== '∞');
    assert.equal(await page.locator('.b-animation-matrix td[data-active="result"]').count(), reachable.length);
  } else if (['bubble-sort', 'insertion-sort', 'binary-insertion-sort', 'shell-sort', 'selection-sort', 'quick-sort', 'heap-sort', 'merge-sort'].includes(id)) {
    assert.equal(await page.locator('.prototype-array-cell.is-sorted').count(), step.result.length);
  }
}

async function inspectRun(page, expected) {
  const initial = await assertStep(page, 1);
  const layout = await measure(page);
  assert.ok(layout.clearOfScene);
  if (expected) assert.deepEqual(layout, expected);

  const toggle = panel(page).locator('.bsviz-explain-toggle');
  const content = panel(page).locator('.bsviz-explain-content');
  assert.equal(await toggle.getAttribute('aria-controls'), await content.getAttribute('id'));
  await toggle.click();
  assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
  assert.equal(await content.isVisible(), false);
  await page.locator('#nextBtn').click();
  await assertStep(page, 2);
  assert.equal(await content.isVisible(), false);
  await toggle.click();
  assert.equal(await toggle.getAttribute('aria-expanded'), 'true');
  assert.equal(await content.isVisible(), true);
  await page.locator('#prevBtn').click();
  assert.equal(await assertStep(page, 1), initial);

  const ruler = page.locator('[data-tl-ruler]');
  const last = Number(await ruler.getAttribute('aria-valuemax'));
  await ruler.evaluate(element => element.focus({ preventScroll: true }));
  const pageTop = await page.evaluate(() => scrollY);
  await ruler.press('End');
  await assertStep(page, last);
  await assertFinalColors(page, await page.locator('#algorithm-trigger').getAttribute('data-algorithm'));
  assert.equal(await page.evaluate(() => scrollY), pageTop, 'the source list scrolls inside its own panel');
  await ruler.press('Home');
  assert.equal(await assertStep(page, 1), initial);
  return layout;
}

let browser;
try {
  const base = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Backend startup timed out')), 10000);
    server.once('error', reject);
    server.stdout.on('data', chunk => {
      const url = String(chunk).match(/http:\/\/127\.0\.0\.1:\d+/);
      if (url) { clearTimeout(timer); resolve(url[0]); }
    });
  });
  browser = await chromium.launch({ channel: process.env.TEST_BROWSER_CHANNEL || 'msedge', headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' });
  await page.addInitScript(() => {
    document.addEventListener('workbench:step', event => { window.currentWorkbenchStep = event.detail?.step; });
  });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await runDemo(page, base, 'binary-search');
  const desktop = await inspectRun(page);
  const choices = await page.locator('#algorithm-chapters [data-algorithm-choice]').evaluateAll(nodes =>
    nodes.map(node => node.dataset.algorithmChoice).filter(id => id !== 'custom-array'));
  assert.equal(choices.length, 57);
  assert.equal(new Set(choices).size, choices.length);
  assert.ok(choices.includes('kmp') && choices.includes('kmp-nextval'));
  for (const id of choices.filter(id => id !== 'binary-search')) {
    try {
      await runDemo(page, base, id);
      await inspectRun(page, desktop);
    } catch (error) {
      throw new Error('本步解释 · ' + id, { cause: error });
    }
  }
  console.log(choices.length + ' 个内置入口的解释布局、单步切换与首末步代码可见性通过。');

  await runDemo(page, base, 'expression-evaluation');
  await page.locator('#playBtn').click();
  await assertStep(page, 2);
  await page.locator('#playBtn').click();

  await page.setViewportSize({ width: 390, height: 844 });
  await runDemo(page, base, 'binary-search');
  const mobile = await inspectRun(page);
  for (const id of ['heap-sort', 'floyd', 'union-find', 'multiway-merge', 'avl-tree',
    'counting-sort', 'kmp', 'critical-path', 'binary-tree-level-order']) {
    await runDemo(page, base, id);
    await inspectRun(page, mobile);
  }
  await page.locator('[data-tl-ruler]').press('End');
  await page.setViewportSize({ width: 320, height: 720 });
  await sourcePositioned(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, base, 'heap-sort');
  await page.fill('#arrInput', Array.from({ length: 24 }, (_, i) => Number.MAX_SAFE_INTEGER - i).join(', '));
  await page.locator('#startBtn').click();
  await page.locator('[data-t="last"]').click();
  const scrolls = await panel(page).locator('.bsviz-explain-content').evaluate(content => {
    const toggle = content.previousElementSibling.querySelector('button');
    const top = toggle.getBoundingClientRect().top;
    content.scrollTop = content.scrollHeight;
    return content.scrollTop > 0 && toggle.getBoundingClientRect().top === top;
  });
  assert.ok(scrolls, '长解释可以滚动且折叠按钮始终可见');
  await page.locator('#resetBtn').click();
  await assertStep(page, 1);
  assert.equal(await panel(page).locator('.bsviz-explain-content').evaluate(content => content.scrollTop), 0);
  console.log('窄屏解释布局、长文滚动与重置通过。');

  if (customCodeEnabled) {
    await page.setViewportSize({ width: 1440, height: 1000 });
    await open(page, base, 'custom-array');
    await page.fill('#arrInput', '2, 1');
    await page.fill('#code-input', 'void sort(int a[], int n) {\n  a[0] = -8;\n  a[1] = a[0] + 3;\n}');
    await page.locator('#startBtn').click();
    await panel(page).locator('.bsviz-caption').waitFor();
    await inspectRun(page, desktop);

    const program = await readFile(new URL('../drivenengine/base/samples/03_linked_list.c', import.meta.url), 'utf8');
    await page.fill('#code-input', program);
    await page.locator('#startBtn').click();
    await panel(page).locator('.bsviz-caption').waitFor();
    await inspectRun(page, desktop);
    assert.match(await panel(page).locator('.bsviz-caption').textContent(), /追踪到源码第 \d+ 行/);
    console.log('自定义数组函数和链表整程序的本步解释通过。');
  }
  assert.deepEqual(errors, []);
} finally {
  await browser?.close();
  server.kill();
}
