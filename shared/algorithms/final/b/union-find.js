import { DSU } from './dsu-util.js';

const SOURCE_VERSION = 'uf-c-v2';
const SOURCE_LINES = [
  { lineId: 'init', text: 'void initDSU(int parent[], int rank[], int n, int *setCount) {' },
  { lineId: 'init-loop', text: '  for (int i = 0; i < n; i++) {' },
  { lineId: 'parent-self', text: '    parent[i] = i;' },
  { lineId: 'rank-zero', text: '    rank[i] = 0;' },
  { lineId: 'init-loop-end', text: '  }' },
  { lineId: 'init-set-count', text: '  *setCount = n;' },
  { lineId: 'init-end', text: '}' },
  { lineId: 'find', text: 'int findRoot(int parent[], int x) {' },
  { lineId: 'find-check-root', text: '  if (parent[x] == x) {' },
  { lineId: 'find-root', text: '    return x;' },
  { lineId: 'find-check-end', text: '  }' },
  { lineId: 'find-recursive', text: '  int root = findRoot(parent, parent[x]);' },
  { lineId: 'path-compress', text: '  parent[x] = root;' },
  { lineId: 'find-return', text: '  return root;' },
  { lineId: 'find-end', text: '}' },
  { lineId: 'union', text: 'void unionSets(int parent[], int rank[], int x, int y, int *setCount) {' },
  { lineId: 'find-root-x', text: '  int rootX = findRoot(parent, x);' },
  { lineId: 'find-roots', text: '  int rootY = findRoot(parent, y);' },
  { lineId: 'check-root', text: '  if (rootX != rootY) {' },
  { lineId: 'check-rank', text: '    if (rank[rootX] < rank[rootY]) {' },
  { lineId: 'merge-x-to-y', text: '      parent[rootX] = rootY;' },
  { lineId: 'check-rank-equal', text: '    } else if (rank[rootX] == rank[rootY]) {' },
  { lineId: 'merge-equal', text: '      parent[rootY] = rootX;' },
  { lineId: 'rank-increase', text: '      rank[rootX]++;' },
  { lineId: 'rank-greater', text: '    } else {' },
  { lineId: 'merge-y-to-x', text: '      parent[rootY] = rootX;' },
  { lineId: 'rank-branch-end', text: '    }' },
  { lineId: 'decrease-set-count', text: '    --*setCount;' },
  { lineId: 'check-root-end', text: '  }' },
  { lineId: 'end', text: '}' }
];

export function generateUnionFindSteps(input) {
  if (input === null || typeof input !== 'object') {
    throw new Error("【并查集】输入必须是一个非空对象。");
  }
  const { elements, operations } = input;
 
  const dsu = new DSU(elements);
  let setCount = dsu.setCount;
  const steps = [];
  const failedOps = []; 

  function record(event, lineId, description, currentOp = null, errorMsg = null, findPath = null) {
    const done = event === 'end';
    const dsuState = dsu.getState();
    
    steps.push({
      schemaVersion: '1.0', algorithm: 'union-find', stepIndex: steps.length,
      sourceVersion: SOURCE_VERSION, event, lineId,
      variables: { parent: dsuState.parent, rank: dsuState.rank, setCount, currentOp, errorMsg, findPath },
      description, done, result: done ? { setCount, failedOps } : null 
    });
  }

  record('init', 'init', `初始化并查集。`);
  record('parent-self', 'parent-self', `每个元素的父节点初始化为自身。共 ${setCount} 个集合。`);

  for (const op of operations) {
    const [type, x, y] = op;
    
    if (type !== 'find' && type !== 'union') {
      failedOps.push({ op, reason: `不支持的操作类型：${type}` });
      continue;
    }

    if (!dsu.parent.has(x) || (type === 'union' && !dsu.parent.has(y))) {
      failedOps.push({ op, reason: `未知元素错误：${!dsu.parent.has(x) ? x : y} 不存在。` });
      continue;
    }

    record('find', 'find', `开始处理 ${type}(${x}${y ? ', ' + y : ''})。查找 ${x} 的根。`, op);
      
    const findPath = [x];
    let curr = x;
    while (dsu.parent.get(curr) !== curr) {
      curr = dsu.parent.get(curr);
      findPath.push(curr);
    }
    const rootX = dsu.find(x);
    record('find-root', 'find-root', `找到 ${x} 的根：${rootX}。路径：${findPath.join(' -> ')}`, op, null, findPath);

    if (type === 'find') {
      record('path-compress', 'path-compress', `${x} 指向根 ${rootX}。`, op, null, findPath);
      continue;
    }

    const rootY = dsu.find(y);
    record('find-roots', 'find-roots', `找到 ${y} 的根：${rootY}。`, op);
    record('check-root', 'check-root', `判断 ${rootX} 和 ${rootY} 是否相同。`, op);

    if (rootX !== rootY) {
      const rankX = dsu.rank.get(rootX);
      const rankY = dsu.rank.get(rootY);
      
      dsu.union(x, y);
      setCount = dsu.setCount;

      if (rankX < rankY) {
        record('merge', 'merge-x-to-y', `rootX 的秩较小，将 ${rootX} 挂到 ${rootY} 下。`, op);
      } else if (rankX > rankY) {
        record('merge', 'merge-y-to-x', `rootY 的秩较小，将 ${rootY} 挂到 ${rootX} 下。`, op);
      } else {
        record('merge', 'merge-equal', `秩相同，将 ${rootY} 挂到 ${rootX} 下，并增加 ${rootX} 的秩。`, op);
      }
    } else {
      record('check-root', 'check-root', `根相同，无需合并。当前集合数：${setCount}。`, op);
    }
  }

  record('end', 'end', `所有操作完成。当前集合数：${setCount}。失败操作数：${failedOps.length}。`);
  return { steps, result: steps[steps.length - 1].result, sourceVersion: SOURCE_VERSION, sourceLines: SOURCE_LINES };
}
