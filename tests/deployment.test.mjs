import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import test from 'node:test';
import { createRunStore, RunTooLargeError } from '../backend/src/runs/store.js';

test('运行缓存达到条数上限时淘汰最早创建的运行', () => {
  const store = createRunStore({ maxRuns: 2 });
  const first = store.createRun({ steps: [], result: 1 });
  const second = store.createRun({ steps: [], result: 2 });
  assert.equal(store.getRun(first.runId), first);
  const third = store.createRun({ steps: [], result: 3 });
  assert.equal(store.getRun(first.runId), null);
  assert.equal(store.getRun(second.runId), second);
  assert.equal(store.getRun(third.runId), third);
});

test('运行缓存达到体积上限时回收旧运行，超限单次运行不挤掉已有缓存', () => {
  const store = createRunStore({ maxBytes: 1000 });
  const payload = { steps: [{ description: '练'.repeat(250) }] };
  const first = store.createRun(payload);
  assert.throws(() => store.createRun({ steps: [{ description: '练'.repeat(600) }] }), RunTooLargeError);
  assert.equal(store.getRun(first.runId), first);
  const second = store.createRun(payload);
  assert.equal(store.getRun(first.runId), null);
  assert.equal(store.getRun(second.runId), second);
});

const customRoutes = [
  ['/api/detect/health', { method: 'GET' }],
  ['/api/detect', { method: 'POST', body: 'null' }],
  ['/api/detect/trace', { method: 'POST', body: 'null' }],
  ['/api/algorithms/custom-array/runs', { method: 'POST', body: '' }],
];

for (const [host, optIn] of [['127.0.0.1', undefined], ['0.0.0.0', 'true'], ['127.0.0.1', 'true']]) {
  const enabled = host === '127.0.0.1' && optIn === 'true';
  test(`部署 ${host} ${optIn ?? '默认配置'} 时自定义代码接口${enabled ? '启用' : '关闭'}`, { timeout: 15000 }, async () => {
    const env = { ...process.env, HOST: host, PORT: '0', AGENT_MOCK: 'true', DEEPSEEK_API_KEY: '' };
    if (optIn === undefined) delete env.ENABLE_LOCAL_CUSTOM_CODE;
    else env.ENABLE_LOCAL_CUSTOM_CODE = optIn;
    const child = spawn(process.execPath, ['backend/src/server.js'], {
      cwd: new URL('../', import.meta.url), env, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'],
    });
    const exited = once(child, 'exit');
    try {
      const [output] = await Promise.race([
        once(child.stdout, 'data'),
        exited.then(([code]) => { throw new Error(`服务提前退出 (${code})`); }),
      ]);
      const port = output.toString().match(/Scaffold running at http:\/\/[^:]+:(\d+)/)?.[1];
      assert.ok(port, output.toString());
      const base = `http://127.0.0.1:${port}`;
      for (const [path, options] of customRoutes) {
        const response = await fetch(base + path, options);
        assert.equal(response.status, enabled ? (options.method === 'GET' ? 200 : 400) : 404, path);
        const body = await response.json();
        if (!enabled) assert.equal(body.error.code, 'NOT_FOUND');
      }
      const run = await fetch(base + '/api/algorithms/binary-search/runs', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ array: [1, 2, 3], target: 2 }),
      });
      assert.equal(run.status, 200);
      assert.equal((await run.json()).result, 1);
    } finally {
      child.kill();
      await exited;
    }
  });
}
