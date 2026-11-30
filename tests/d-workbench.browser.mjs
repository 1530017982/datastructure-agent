import { selectWorkbenchAlgorithm } from './select-workbench-algorithm.mjs';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { describeSearchStep } from '../frontend/src/features/workbench/search-step.js';

const { chromium } = await import(process.env.TEST_PLAYWRIGHT_MODULE
  ? pathToFileURL(process.env.TEST_PLAYWRIGHT_MODULE).href : 'playwright');
const server = spawn(process.execPath, ['backend/src/server.js'], {
  cwd: fileURLToPath(new URL('../', import.meta.url)),
  env: { ...process.env, PORT: '0', HOST: '127.0.0.1', AGENT_MOCK: 'true', RATE_LIMIT: 'false' },
  windowsHide: true
});

const primitive = (svg, key) => svg.locator('[data-avc-key="' + key + '"]');
const hasProbeView = id => ['hash-linear-probing', 'hash-quadratic-probing', 'hash-double-hashing'].includes(id);

async function checkFrame(animation, step) {
  const v = step.variables;
  if (hasProbeView(step.algorithm)) {
    const quadratic = step.algorithm === 'hash-quadratic-probing';
    const doubleHash = step.algorithm === 'hash-double-hashing';
    const home = v.hash ?? v.h1;
    const svg = animation.locator('[data-avc-svg="d-probe-slots"]');
    const indices = (await svg.locator('[data-avc-key^="idx-"]').allTextContents()).map(Number);
    assert.deepEqual(await svg.locator('[data-avc-key^="gv-"]').allTextContents(),
      indices.map(slot => v.used[slot] ? String(v.table[slot]) : '空'));
    if (v.capacity <= 32) assert.deepEqual(indices, v.table.map((_, index) => index));
    const first = Math.max(0, v.probes - 12);
    const offsets = Array.from({ length: v.probes }, (_, i) => quadratic ? i * i : i * (v.h2 ?? 1));
    const path = offsets.map(offset => String((home + offset) % v.capacity));
    assert.deepEqual(await animation.locator('.d-probe-path li span').allTextContents(), path.slice(first));
    if (quadratic) {
      const repeats = path.slice(first).filter((slot, index) => path.indexOf(slot) < first + index);
      assert.deepEqual(await animation.locator('.d-probe-path [data-repeat] span').allTextContents(), repeats);
      assert.deepEqual(await animation.locator('.d-probe-path small').allTextContents(), offsets.slice(first).map(offset => '+' + offset));
      const outcome = animation.locator('.d-probe-outcome');
      if (step.event === 'probe-exhausted') {
        assert.ok(await outcome.isVisible());
        assert.match(await outcome.textContent(), new RegExp('本轮探测耗尽.*仍有 ' + v.emptySlots + ' 个空槽'));
        for (const [local, slot] of indices.entries()) {
          const rect = primitive(svg, 'g-' + local).locator('rect');
          const fill = path.includes(String(slot)) ? '#fdeff8' : v.used[slot] ? '#ffffff' : '#fdeaea';
          assert.equal(await rect.getAttribute('fill'), fill);
        }
      } else if (step.event === 'table-full') {
        assert.ok(await outcome.isVisible());
        assert.match(await outcome.textContent(), /表已满.*空槽 0 个/);
      } else assert.ok(await outcome.isHidden());
    } else if (doubleHash && v.h2 != null) {
      assert.ok(await animation.locator('.d-probe-hashes').isVisible());
      assert.equal(await animation.locator('[data-probe-h1]').textContent(), String(v.h1));
      assert.equal(await animation.locator('[data-probe-h2]').textContent(), String(v.h2));
      assert.equal(await animation.locator('[data-probe-h1-formula]').textContent(), `${v.key} mod ${v.capacity}`);
      assert.equal(await animation.locator('[data-probe-h2-formula]').textContent(), `1 + (${v.key} mod ${v.capacity - 1})`);
      const wraps = path.slice(first).filter((slot, index) => Number(slot) < Number(path[first + index - 1]));
      assert.deepEqual(await animation.locator('.d-probe-path [data-wrap] span').allTextContents(), wraps);
    } else if (v.hash != null && v.hash + v.probes > v.capacity) {
      assert.match(await animation.locator('.d-probe-count').textContent(), /回绕到槽 0/);
    }
    if (v.h2 == null) assert.ok(await animation.locator('.d-probe-hashes').isHidden());
    if (v.slot != null) {
      const local = indices.indexOf(v.slot);
      assert.ok(local >= 0, 'the active slot stays on the visible page');
      const offset = doubleHash ? v.probeIndex + ' × ' + v.h2 : quadratic ? v.probeIndex + '²' : v.probeIndex;
      assert.equal(await animation.locator('[data-probe-formula]').textContent(),
        `槽位 = (${home} + ${offset}) mod ${v.capacity} = ${v.slot}`);
      const fills = { found: '#e9f8ef', place: '#e7f1fd' };
      assert.equal(await primitive(svg, 'g-' + local).locator('rect').getAttribute('fill'), fills[step.event] ?? '#fdf1e0');
      assert.equal(await animation.locator('.d-probe-path li[data-state]').count(), 1);
    }
  } else if (Array.isArray(v.nodes)) {
    const svg = animation.locator('[data-avc-svg="d-tree"]');
    assert.equal(await svg.locator('[data-avc-key^="n-k"]').count(), v.nodes.length);
    for (const node of v.nodes) {
      const id = 'k' + node.key;
      assert.equal(await primitive(svg, 'nv-' + id).textContent(), String(node.key));
      for (const [child, side] of [[node.left, 'L'], [node.right, 'R']]) {
        if (child == null) continue;
        assert.equal(await primitive(svg, 'e-' + id + '-k' + child).count(), 1);
        assert.equal(await primitive(svg, 'et-k' + child).textContent(), side);
      }
      if (node.color) {
        assert.equal(await primitive(svg, 'nval-' + id).textContent(), node.color === 'R' ? '红' : '黑');
        assert.equal(await primitive(svg, 'n-' + id).locator('circle').getAttribute('fill'), node.color === 'R' ? '#fdeaea' : '#263047');
      } else {
        assert.equal(await primitive(svg, 'nval-' + id).textContent(), 'h=' + node.height + ' · BF=' + node.bf);
      }
    }
    const positions = await svg.locator('[data-avc-key^="n-k"]').evaluateAll(nodes => nodes.map(node => [
      Number(node.dataset.avcKey.slice(3)), new DOMMatrixReadOnly(node.style.transform).m41,
    ]));
    positions.sort((a, b) => a[0] - b[0]);
    assert.ok(positions.every((position, index) => index === 0 || position[1] > positions[index - 1][1]));
    if (step.algorithm === 'avl-tree') {
      const avl = animation.locator('.d-avl-state');
      const rotation = avl.locator('.d-avl-rotation');
      if (['unbalanced', 'rotate-inner', 'rotate'].includes(step.event)) {
        assert.ok(await rotation.isVisible());
        const complete = rotation.locator('li[data-complete]');
        if (step.event === 'unbalanced') {
          assert.equal(await complete.count(), 0);
          assert.equal(await avl.locator('[data-avl-balance]').getAttribute('data-unbalanced'), '');
          assert.match(await avl.locator('[data-avl-reconnect]').textContent(), /\|BF\| = 2/);
        } else {
          const expected = step.event === 'rotate-inner' ? 1 : ['LR','RL'].includes(v.rotation) ? 2 : 1;
          assert.equal(await complete.count(), expected);
          assert.equal(await rotation.locator('li[data-current][data-complete]').count(), 1);
          assert.equal(await svg.locator('[data-avc-key^="nb-k"]', { hasText: '上升' }).count(), 1);
        }
      } else assert.ok(await rotation.isHidden());
      if (step.event === 'found') {
        assert.deepEqual(await avl.locator('[data-avc-svg="d-avl-path"] [data-avc-key^="gv-"]').allTextContents(), v.path.map(String));
      }
    } else {
      const rb = animation.locator('.d-rb-state');
      const repair = rb.locator('.d-rb-repair');
      const checks = rb.locator('.d-rb-checks');
      assert.equal(await repair.isVisible(), ['insert-red', 'fixup'].includes(step.event));
      assert.equal(await checks.isVisible(), ['root-black', 'done'].includes(step.event));
      if (v.fixupCase) {
        const nil = repair.locator('[data-rb-role="uncle"] dd');
        const title = repair.locator('[data-rb-case]');
        if (v.fixupCase === 'case2-inside') {
          assert.equal(await title.textContent(), '叔黑 · 折线');
          assert.equal(await svg.locator('[data-avc-key^="nb-k"]', { hasText: '上升' }).count(), 1);
          assert.match(await repair.locator('[data-rb-detail]').textContent(), v.relation === 'left' ? /左旋/ : /右旋/);
        }
        if (v.fixupCase === 'case3-outside') {
          assert.equal(await title.textContent(), '叔黑 · 直线');
          assert.match(await repair.locator('[data-rb-detail]').textContent(), v.relation === 'left' ? /右旋/ : /左旋/);
          assert.match(await repair.locator('[data-rb-role="parent"] span').textContent(), /红 → 黑/);
          assert.match(await repair.locator('[data-rb-role="grand"] span').textContent(), /黑 → 红/);
        }
        if (v.fixupCase === 'case1-uncle-red') {
          assert.equal(await title.textContent(), '叔红 · 变色后上移');
          assert.equal(await nil.locator('span').textContent(), '红 → 黑');
        }
      }
      if (step.event === 'root-black') {
        assert.equal(await checks.locator('[data-valid="true"]').count(), 3);
        const root = primitive(svg, 'n-k' + v.root).locator('circle');
        assert.equal(await root.getAttribute('stroke'), '#8a4b00');
        assert.equal(await root.getAttribute('fill'), '#263047');
      }
      if (step.event === 'found') {
        assert.deepEqual(await rb.locator('[data-avc-svg="d-rb-path"] [data-avc-key^="gv-"]').allTextContents(), v.path.map(String));
      }
    }
  } else if (v.buckets) {
    const svg = animation.locator('[data-avc-svg="d-chain"]');
    const selected = v.bucketIndex ?? Math.max(0, v.buckets.findIndex(chain => chain.length));
    const chain = v.buckets[selected];
    assert.equal(await svg.getAttribute('aria-label'), `桶 ${selected} 的链表 · ${chain.length} 个结点`);
    assert.deepEqual(await svg.locator('[data-avc-key^="nv-key-"]').allTextContents(), chain.map(String));
    assert.deepEqual(await animation.locator('.d-bucket-array button strong').allTextContents(),
      v.buckets.map(chain => String(chain.length)));
    assert.equal(await animation.locator('[aria-pressed="true"][data-bucket]').getAttribute('data-bucket'), String(selected));
    if (v.bucketIndex != null) {
      const expected = `桶号 = ${v.key} mod ${v.bucketCount} = ${v.bucketIndex}`;
      assert.equal(await animation.locator('[data-chain-formula]').textContent(), expected);
    }
    for (let index = 1; index < chain.length; index++) {
      const link = primitive(svg, 'link-key-' + chain[index - 1] + '-key-' + chain[index]);
      assert.equal(await link.count(), 1);
      if (step.event === 'insert-tail' && index === v.position) {
        assert.equal(await link.locator('polyline[data-role="arrow"]').getAttribute('stroke'), '#0b5cad');
      }
    }
    if (v.position != null) {
      const fills = { found: '#e9f8ef', 'insert-tail': '#e7f1fd' };
      const node = primitive(svg, 'nfill-key-' + chain[v.position]);
      assert.equal(await node.locator('rect').getAttribute('fill'), fills[step.event] ?? '#fdf1e0');
    } else if (!chain.length) {
      assert.equal(await primitive(svg, 'empty-t').textContent(), '空链表');
    }
  }
}

let browser;
try {
  const base = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Backend startup timed out')), 10000);
    server.once('error', reject);
    server.stdout.on('data', chunk => {
      const match = String(chunk).match(/http:\/\/127\.0\.0\.1:\d+/);
      if (match) { clearTimeout(timer); resolve(match[0]); }
    });
  });
  browser = await chromium.launch({ channel: process.env.TEST_BROWSER_CHANNEL || 'msedge', headless: true });
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(base+'/#workbench?algorithm=hash-linear-probing');
  const ids=['hash-linear-probing','hash-quadratic-probing','hash-double-hashing','hash-chaining','avl-tree','red-black-tree'];
  for(const id of ids){
    await selectWorkbenchAlgorithm(page,id);
    await page.click('#fillDemo');
    const tree=id==='avl-tree'||id==='red-black-tree';
    const avl = id === 'avl-tree';
    const probes = hasProbeView(id);
    const chaining = id === 'hash-chaining';
    if(tree){
      await page.click('#c-next');await page.click('#c-back');await page.click('#c-next');
      assert.equal(await page.inputValue('#c-queries'),id==='avl-tree'?'10':'15');
    }else assert.equal(await page.inputValue('#d-target'),
      { 'hash-linear-probing': '20', 'hash-quadratic-probing': '21', 'hash-double-hashing': '20' }[id] ?? '24');
    const pending=page.waitForResponse(response=>response.url().endsWith('/api/algorithms/'+id+'/runs'));
    await page.click('#startBtn');
    const response=await pending;assert.equal(response.status(),200,id);
    const run=await response.json();
    assert.equal(run.steps.at(-1).event,'found',id);
    if (avl) assert.deepEqual(run.steps.filter(step => step.variables.rotation).map(({ variables }) => variables.rotation),
      ['LR-1','LR','RL-1','RL']);
    if (id === 'red-black-tree') assert.deepEqual(run.steps.filter(step => step.variables.fixupCase).map(({ variables }) => variables.fixupCase),
      ['case2-inside','case3-outside','case1-uncle-red']);
    if(id==='hash-quadratic-probing')assert.equal(run.steps.find(step=>step.event==='probe-exhausted').variables.emptySlots,3);
    if(id==='hash-double-hashing') {
      const placements = run.steps.filter(step=>step.event==='place').map(({ variables: v })=>[v.key,v.h1,v.h2,v.slot]);
      assert.deepEqual(placements, [[6, 6, 1, 6], [13, 6, 2, 1], [20, 6, 3, 2]]);
    }
    await page.locator('#c-edit').waitFor();
    const view=page.locator(probes ? '.d-probe-state' : chaining ? '.d-chain-state' : avl ? '.d-avl-state' : '.d-rb-state');
    await view.waitFor();
    const animation = page.locator('[data-viz-engine="plus-d"]');
    await animation.waitFor();
    if (probes || chaining || tree) {
      for (const full of [false, true]) {
        if (full) await page.locator('[data-viz-full]').click();
        const body = await page.locator('[data-viz-body]').boundingBox();
        const leftLabel = chaining ? '哈希计算与桶数组' : avl ? 'AVL 树操作、平衡因子与旋转'
          : tree ? '红黑树操作与修复过程' : /探测操作与路径/;
        const left = await page.getByRole('region', { name: leftLabel }).boundingBox();
        const right = await animation.locator(chaining ? '.d-chain-pane' : tree ? '.trace-animation-viewport' : '.d-probe-slots').boundingBox();
        assert.ok(Math.abs(left.height - body.height) <= 1 && Math.abs(right.height - body.height) <= 1);
        assert.ok(right.width > left.width && Math.abs(left.x + left.width - right.x) <= 1);
      }
      await page.keyboard.press('Escape');
      assert.equal(await animation.locator('.d-state-tables, .canvas-card').count(), 0);
    }
    await checkFrame(animation, run.steps[0]);
    for(let step=1;step<run.steps.length;step++){
      await page.click('#nextBtn');
      assert.equal(await page.locator('#code-lines .active').getAttribute('data-line-id'),run.steps[step].lineId,id);
      assert.doesNotMatch(await view.innerText(),/undefined|NaN/);
      assert.equal(await page.locator('.bsviz-caption').textContent(), run.steps[step].description);
      const guidance = describeSearchStep(run.steps[step], run.steps[step - 1]);
      assert.equal(await page.locator('#question-input').getAttribute('placeholder'), guidance.question);
      assert.ok((await page.locator('[data-explain-host] .bsviz-status').textContent()).includes(guidance.detail), id);
      await checkFrame(animation, run.steps[step]);
      const avlReconnect = avl && {
        'LR-1': '15 上升为子树根，接到 20 的左侧。',
        LR: '15 上升为子树根，接到 40 的左侧。',
        'RL-1': '65 上升为子树根，接到 60 的右侧。',
        RL: '65 上升为子树根，接到 40 的右侧。',
      }[run.steps[step].variables.rotation];
      if (avlReconnect) assert.equal(await view.locator('[data-avl-reconnect]').textContent(), avlReconnect);
      const rbFamily = id === 'red-black-tree' && {
        'case2-inside': ['20红','10红','NIL黑','30黑'],
        'case3-outside': ['10红','20红 → 黑','NIL黑','30黑 → 红'],
        'case1-uncle-red': ['15红','10红 → 黑','30红 → 黑','20黑 → 红'],
      }[run.steps[step].variables.fixupCase];
      if (rbFamily) assert.deepEqual(await view.locator('.d-rb-family dd').allTextContents(), rbFamily);
    }
    const foundStep = run.steps.at(-1);
    const resultText = await page.locator('[data-explain-host] .bsviz-caption').textContent();
    assert.equal(await view.locator('caption', { hasText: '查询结果' }).count(), 0, id);
    if (tree) {
      assert.deepEqual(await view.locator('caption').allTextContents(), []);
      assert.ok(resultText.includes('找到 ' + foundStep.variables.searchResult), id);
      const found = primitive(animation.locator('[data-avc-svg="d-tree"]'), 'n-k' + foundStep.variables.searchResult);
      assert.equal(await found.locator('circle').getAttribute('stroke'), '#0a6b4a');
    } else {
      assert.ok(resultText.includes((id === 'hash-chaining' ? '返回桶号 ' : '返回 ') + foundStep.variables.searchResult), id);
      if (chaining) {
        assert.ok(run.steps.some(step => step.event === 'duplicate'));
        assert.equal(await view.locator('[data-current="found"]').count(), 1, id);
        await view.getByRole('button', { name: '桶 4，1 个结点', exact: true }).click();
        assert.deepEqual(await animation.locator('[data-avc-svg="d-chain"] [data-avc-key^="nv-key-"]').allTextContents(), ['4']);
        assert.equal(await page.locator('.bsviz-caption').textContent(), foundStep.description);
      }
    }
    await page.click('#prevBtn');
    await checkFrame(animation, run.steps.at(-2));
    await page.locator('[data-viz-replay]').click();
    await checkFrame(animation, run.steps.at(-2));
    await page.click('#resetBtn');await page.click('#nextBtn');
    const answer=await page.request.post(base+'/api/agent/explain',{
      data:{runId:run.runId,stepIndex:1,question:'解释这一步',hintLevel:2}
    });
    assert.equal(answer.status(),200);
    const feedback = await answer.json();
    assert.deepEqual(feedback.stepRefs[0].variables,run.steps[1].variables);
    assert.ok(feedback.answer.includes(describeSearchStep(run.steps[1], run.steps[0]).detail), id);
    await page.click('#c-edit');
    if(tree)await page.fill('#c-queries','');else await page.fill('#d-target','');
    const buildPending=page.waitForResponse(response=>response.url().endsWith('/api/algorithms/'+id+'/runs'));
    await page.click('#startBtn');
    assert.equal((await (await buildPending).json()).steps.at(-1).event,'done');
    await page.locator('#c-edit').waitFor();
    await page.click('#c-edit');
    await page.fill(tree ? '#c-queries' : '#d-target', '12345');
    const missingPending = page.waitForResponse(response => response.url().endsWith('/api/algorithms/' + id + '/runs'));
    await page.click('#startBtn');
    const missing = (await (await missingPending).json()).steps.at(-1);
    assert.equal(missing.event, 'not-found', id);
    await page.locator('#c-edit').waitFor();
    await page.click('[data-t="last"]');
    const missingText = await page.locator('[data-explain-host] .bsviz-caption').textContent();
    assert.ok(missingText.includes(tree ? '未找到 12345' : '返回 -1'), id);
    assert.equal(await view.locator('caption', { hasText: '查询结果' }).count(), 0, id);
  }
  for(const id of ['hash-quadratic-probing','hash-double-hashing']){
    await selectWorkbenchAlgorithm(page,id);await page.click('#fillDemo');await page.fill('#c-param','4');
    await page.click('#startBtn');assert.match(await page.locator('#msgBox').innerText(),/素数/);
  }
  const cases=[
    ['hash-linear-probing',{keys:[0,-7,7],capacity:7,target:0},run=>assert.equal(run.steps.at(-1).variables.searchResult,0)],
    ['hash-quadratic-probing',{keys:[0,7,14,21,28],capacity:7},run=>assert.ok(run.steps.some(step=>step.event==='probe-exhausted'))],
    ['hash-double-hashing',{keys:[0],capacity:2,target:9},run=>assert.equal(run.steps.at(-1).event,'not-found')],
    ['hash-chaining',{keys:[0,7],bucketCount:7,target:7},run=>assert.deepEqual(run.result[0],[0,7])],
    ['avl-tree',{keys:[0],target:0},run=>assert.equal(run.result.found,0)],
    ['red-black-tree',{keys:[],target:0},run=>assert.equal(run.result.found,null)]
  ];
  for(const [id,input,check]of cases){
    const response=await page.request.post(base+'/api/algorithms/'+id+'/runs',{data:input});
    assert.equal(response.status(),200);check(await response.json());
  }
  await selectWorkbenchAlgorithm(page, 'hash-quadratic-probing');
  await page.fill('#c-data', '0, 1, 2, 3');
  await page.fill('#c-param', '3');
  await page.fill('#d-target', '');
  const fullPending = page.waitForResponse(response => response.url().endsWith('/api/algorithms/hash-quadratic-probing/runs'));
  await page.click('#startBtn');
  const full = await (await fullPending).json();
  const fullStep = full.steps.find(step => step.event === 'table-full');
  assert.equal(fullStep.variables.emptySlots, 0);
  await page.locator('[data-tl-ruler]').press('End');
  await page.locator('[data-tl-ruler]').press('ArrowLeft');
  await checkFrame(page.locator('[data-viz-engine="plus-d"]'), fullStep);

  await selectWorkbenchAlgorithm(page, 'hash-double-hashing');
  await page.fill('#c-data', '-3, -1');
  await page.fill('#c-param', '2');
  await page.fill('#d-target', '-1');
  const minimumPending = page.waitForResponse(response => response.url().endsWith('/api/algorithms/hash-double-hashing/runs'));
  await page.click('#startBtn');
  const minimum = await (await minimumPending).json();
  const minimumHit = minimum.steps.at(-1);
  assert.equal(minimumHit.event, 'found');
  assert.deepEqual([minimumHit.variables.h1, minimumHit.variables.h2, minimumHit.variables.slot], [1, 1, 0]);
  await page.locator('[data-tl-ruler]').press('End');
  await checkFrame(page.locator('[data-viz-engine="plus-d"]'), minimumHit);

  await page.setViewportSize({ width: 390, height: 840 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await selectWorkbenchAlgorithm(page, 'hash-linear-probing');
  await page.fill('#c-data', '0, 1023');
  await page.fill('#c-param', '1024');
  await page.fill('#d-target', '1023');
  let pending = page.waitForResponse(response => response.url().endsWith('/api/algorithms/hash-linear-probing/runs'));
  await page.click('#startBtn');
  const hash = await (await pending).json();
  assert.equal(hash.steps.at(-1).variables.slot, 1023);
  await page.click('[data-t="last"]');
  const slots = page.locator('[data-avc-svg="d-probe-slots"]');
  const ranges = page.getByRole('combobox', { name: '查看槽位范围' });
  assert.equal(await ranges.locator('option').count(), 32);
  assert.equal(await ranges.inputValue(), '31');
  assert.equal(await primitive(slots, 'idx-31').textContent(), '1023');
  assert.equal(await primitive(slots, 'gv-31').textContent(), '1023');
  assert.match(await slots.getAttribute('aria-label'), /992–1023/);
  await ranges.selectOption('0');
  assert.equal(await primitive(slots, 'idx-0').textContent(), '0');
  assert.equal(await primitive(slots, 'gv-0').textContent(), '0');
  await page.click('#prevBtn');
  assert.equal(await ranges.inputValue(), '31');
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));

  await selectWorkbenchAlgorithm(page, 'hash-chaining');
  await page.fill('#c-data', '0, 1, 2, 3, 4, 5, 6');
  await page.fill('#c-param', '1');
  await page.fill('#d-target', '6');
  pending = page.waitForResponse(response => response.url().endsWith('/api/algorithms/hash-chaining/runs'));
  await page.click('#startBtn');
  assert.equal((await (await pending).json()).steps.at(-1).variables.position, 6);
  await page.click('[data-t="last"]');
  const chain = page.locator('[data-avc-svg="d-chain"]');
  assert.match(await chain.getAttribute('aria-label'), /桶 0 的链表 · 7 个结点/);
  assert.deepEqual(await chain.locator('[data-avc-key^="nv-key-"]').allTextContents(), ['0','1','2','3','4','5','6']);
  assert.equal(await primitive(chain, 'link-key-5-key-6').count(), 1);
  assert.ok(await page.getByRole('region', { name: '桶链表画布' }).evaluate(pane => {
    const cell = pane.querySelector('[data-avc-key="nfill-key-6"] rect').getBoundingClientRect();
    const frame = pane.getBoundingClientRect();
    return pane.scrollTop > 0 && cell.top >= frame.top && cell.bottom <= frame.bottom;
  }));

  await selectWorkbenchAlgorithm(page, 'avl-tree');
  const keys = Array.from({ length: 64 }, (_, index) => Number.MAX_SAFE_INTEGER - 63 + index);
  await page.fill('#c-data', keys.join(', '));
  await page.click('#c-next');
  await page.fill('#c-queries', String(keys.at(-1)));
  pending = page.waitForResponse(response => response.url().endsWith('/api/algorithms/avl-tree/runs'));
  await page.click('#startBtn');
  const wideTree = await (await pending).json();
  assert.equal(wideTree.steps.at(-1).variables.searchResult, keys.at(-1));
  await page.click('[data-t="last"]');
  const tree = page.locator('[data-avc-svg="d-tree"]');
  await checkFrame(page.locator('[data-viz-engine="plus-d"]'), wideTree.steps.at(-1));
  assert.ok(await tree.evaluate(svg => {
    const bounds = svg.querySelector('.avc-layer').getBBox();
    const view = svg.viewBox.baseVal;
    return bounds.x >= 0 && bounds.y >= 0 && bounds.x + bounds.width <= view.width && bounds.y + bounds.height <= view.height;
  }), 'the full tree fits in its SVG');
  assert.ok(await page.getByRole('region', { name: 'AVL 树整图' }).evaluate(pane => {
    const target = pane.querySelector('[data-avc-key^="n-k"]:has(circle[fill="#e9f8ef"])').getBoundingClientRect();
    const frame = pane.getBoundingClientRect();
    return pane.scrollLeft > 0 && target.left >= frame.left && target.right <= frame.right &&
      document.documentElement.scrollWidth <= innerWidth;
  }), 'the tree scrolls inside the workbench at mobile width');

  const invalid=await page.request.post(base+'/api/algorithms/hash-double-hashing/runs',{data:{keys:[1],capacity:4}});
  assert.equal(invalid.status(),400);
  await selectWorkbenchAlgorithm(page,'binary-search');await page.click('#fillDemo');await page.click('#startBtn');
  await page.locator('#code-lines [data-line-id="init-left"].active').waitFor();
  assert.deepEqual(errors,[]);
  console.log('D package workbench acceptance passed.');
}finally{
  await browser?.close();server.kill();
}
