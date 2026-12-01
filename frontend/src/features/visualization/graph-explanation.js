const sequence = list => list.join(' → ') || '空';
const change = (before, after) => before === after ? String(after) : before + ' → ' + after;
const arrayText = values => '[' + (values ?? []).join('、') + ']';
const listChange = (before, after) => change(arrayText(before), arrayText(after));

export function rootOf(parent, vertex) {
  while (Object.hasOwn(parent, vertex) && parent[vertex] !== vertex) vertex = parent[vertex];
  return vertex;
}

function unionFindDetail(run, step, previous) {
  const { event, variables: v } = step;
  const [, x, y] = v.currentOp ?? [];
  const count = '集合数量：' + v.setCount + '。';
  switch (event) {
    case 'init':
    case 'parent-self':
      return count + ' 每个元素先作为自己集合的根，父指针指向自身。';
    case 'find':
      return `从 ${x} 沿父指针向上，直到找到父指针指向自身的根。`;
    case 'find-root':
    case 'path-compress': {
      const root = v.findPath.at(-1);
      // The compression has already occurred at find-root. Use the pre-find snapshot on both frames.
      const before = event === 'path-compress' ? run.steps[step.stepIndex - 2].variables.parent : previous.parent;
      const changed = v.findPath.filter(node => before[node] !== v.parent[node]);
      return `查找路径：${sequence(v.findPath)}。根为 ${root}。` +
        (changed.length ? ` ${changed.join('、')} 的父指针现在直接指向 ${root}。` : ' 这条路径上的父指针无需调整。');
    }
    case 'find-roots':
    case 'check-root': {
      const first = rootOf(v.parent, x), second = rootOf(v.parent, y);
      return `${x} 的根为 ${first}，${y} 的根为 ${second}。${first === second ? '属于同一个集合，集合数不变。' : '属于不同集合，可以合并。'}`;
    }
    case 'merge': {
      const first = rootOf(previous.parent, x), second = rootOf(previous.parent, y);
      const root = rootOf(v.parent, x);
      return `合并前两根的秩为 ${previous.rank[first]} 和 ${previous.rank[second]}，合并后根为 ${root}，秩为 ${v.rank[root]}。集合数 ${previous.setCount} → ${v.setCount}。`;
    }
    case 'end':
      return count + ` 失败操作 ${step.result.failedOps.length} 项。`;
    default:
      return count;
  }
}

function expressionDetail(step) {
  const { event, variables: v, result } = step;
  if (result?.error) return `在输入位置 ${result.index} 停止：${result.error}。`;
  if (event === 'done') return `根节点 #${v.root} 的缓存值为 ${result.value}，代表整个表达式的结果。`;
  const node = v.nodes[v.currentNode];
  if (event === 'add-node' || event === 'reuse') {
    const action = event === 'reuse' ? '复用' : '建立';
    return node.value !== null ? `${action}常量节点 #${node.id}（值 ${node.value}）。`
      : `${action}节点 #${node.id}（${node.token}），左操作数来自 #${node.left}，右操作数来自 #${node.right}。`;
  }
  if (event === 'root') return `节点 #${v.root} 代表整个表达式。接下来按依赖顺序求值并缓存。`;
  if (event === 'literal') return `将常量 ${node.value} 写入节点 #${node.id} 的缓存。`;
  if (event === 'evaluate') return `用左缓存 ${v.cache[node.left]} 和右缓存 ${v.cache[node.right]} 计算 ${node.token}，结果 ${v.cache[node.id]} 写入节点 #${node.id} 的缓存。`;
  if (event === 'lex') return '词元：' + v.tokens.join('、') + '。';
  if (event === 'precedence') return `遇到 ${v.token}，先把优先级较高或同级的 ${v.output.at(-1).text} 加入后缀序列。`;
  if (event === 'close-pop' || event === 'drain') return `本步输出 ${v.output.at(-1).text}，后缀序列共 ${v.output.length} 项。`;
  return (v.token == null ? '' : `当前词元 ${v.token}。`) +
    ' 运算符栈：' + sequence(v.operators.map(token => token.text)) + '。后缀序列：' + sequence(v.output.map(token => token.text)) + '。';
}

const timeUnits = value => Math.round(value * 1000);
function criticalPathDetail(run, step, previous) {
  const { event, lineId, variables: v } = step;
  const [from, to, weight] = v.currentEdge ?? [];
  if (lineId === 'cycle') return `队列已空，只输出 ${v.order.length} / ${run.input.nodes.length} 个事件。剩余活动中存在有向环。`;
  switch (event) {
    case 'init':
      return `共 ${run.input.nodes.length} 个事件、${run.input.edges.length} 项活动。边权是活动所需工期。`;
    case 'sources':
      return '零入度起点：' + sequence(v.queue) + '。这些事件可以从时刻 0 开始。';
    case 'visit':
      return `${v.currentNode} 的前置活动已检查完，当前最早时刻为 ${v.earliest[v.currentNode]}。`;
    case 'earliest': {
      const origin = v.earliest[from];
      const candidate = (timeUnits(origin) + timeUnits(weight)) / 1000;
      return `${from} → ${to} 的候选最早时刻为 ${origin} + ${weight} = ${candidate}。与原值 ${previous.earliest[to]} 取最大，得到 ${v.earliest[to]}。`;
    }
    case 'duration':
      return `所有事件的最大最早时刻为 ${v.duration}，因此总工期为 ${v.duration}。`;
    case 'latest': {
      const end = v.latest[to];
      const candidate = (timeUnits(end) - timeUnits(weight)) / 1000;
      return `${from} → ${to} 给起点的最迟时刻上界为 ${end} − ${weight} = ${candidate}。与原值 ${previous.latest[from]} 取最小，得到 ${v.latest[from]}。`;
    }
    case 'slack': {
      const { float } = v.slack.at(-1);
      return `活动 ${from} → ${to} 的时差为 ${v.latest[to]} − ${weight} − ${v.earliest[from]} = ${float}。` +
        (float === 0 ? ' 时差为 0，是关键活动。' : ' 可在时差范围内延迟开始。');
    }
    case 'paths':
      return `从起点沿关键活动到终点，本帧记录了 ${v.criticalPaths.length} 条关键路径。`;
    case 'done':
      return `总工期 ${v.duration}，共有 ${v.criticalEdges.length} 项关键活动。` +
        (step.result.morePaths ? ' 表中仅展示前 8 条关键路径。' : ` 记录 ${v.criticalPaths.length} 条关键路径。`);
    default:
      return '';
  }
}

export function describeGraphStep(run, step) {
  const { variables: state, event, description: action, done } = step;
  const previous = run.steps[step.stepIndex - 1]?.variables ?? {};
  const [, neighbor, weight] = state.currentEdge ?? [];
  const node = state.currentNode;
  const start = run.graph?.start;
  let detail;

  switch (run.algorithm) {
    case 'bfs': {
      const queue = '队列（队首到队尾）：' + listChange(previous.queue, state.queue) + '。';
      if (done) detail = '队列已空，从 ' + start + ' 可达的顶点已遍历完毕。发现顺序为 ' + sequence(state.discoveryOrder) + '。';
      else if (event === 'dequeue') detail = queue + ' 从队首取出 ' + node + '，接下来检查它的邻点。';
      else if (event.startsWith('enqueue-')) detail = queue + ' 新发现的顶点排在队尾，已在队列中的顶点先处理。';
      else if (event === 'skip-neighbor') detail = neighbor + ' 已标记，跳过它可避免重复入队。' + queue;
      else if (event.startsWith('mark-')) detail = '发现顺序变为 ' + sequence(state.discoveryOrder) + '。先标记，再入队。';
      else if (event === 'check-neighbor') detail = `检查 ${node} → ${neighbor}。${state.visited.includes(neighbor) ? '该邻点已经标记。' : '该邻点尚未标记。'}` + queue;
      else detail = queue + ' 已发现：' + sequence(state.discoveryOrder) + '。';
      break;
    }
    case 'dfs': {
      const stack = '栈（栈底到栈顶）：' + listChange(previous.stack, state.stack) + '。';
      if (done) detail = '栈已空，从 ' + start + ' 出发的探索结束。发现顺序为 ' + sequence(state.discoveryOrder) + '。';
      else if (event === 'pop') detail = stack + (state.stack.length
        ? ' 回到栈顶 ' + state.stack.at(-1) + '，继续找尚未访问的邻点。' : ' 已退回到空栈。');
      else if (event.startsWith('push-')) detail = stack + ' 接下来从新的栈顶继续向深处探索。';
      else if (event === 'peek') detail = stack + ` 保留 ${node} 的栈帧，先找它尚未访问的邻点。`;
      else if (event === 'find-neighbor') detail = `${neighbor} 已记入发现顺序，下一步将它压栈。 ` + stack;
      else detail = stack + ' 发现顺序：' + sequence(state.discoveryOrder) + '。';
      break;
    }
    case 'prim':
      if (done) detail = '从 ' + start + ' 纳入树的顶点有 ' + state.inMST.length + ' 个，树边总权重为 ' + state.totalWeight + '。' +
        (step.result.isDisconnected ? ' 结果覆盖起点所在的连通分量。' : '');
      else if (event === 'update-key') detail = neighbor + ' 的候选连边权重由 ' + previous.key[neighbor] + ' 更新为 ' + state.key[neighbor] + '，连接到 ' + state.parent[neighbor] + '。';
      else if (event === 'check-relax') detail = '比较边权 ' + weight + ' 与 ' + neighbor + ' 的当前候选权重 ' + state.key[neighbor] + '。只保留更轻的连边。';
      else if (event === 'find-min') detail = node + ' 的候选权重 ' + state.key[node] + ' 最小，本轮优先把它纳入树。';
      else if (event === 'mark-mst') detail = node == null ? '树外顶点都没有能连入当前树的候选边。'
        : state.parent[node] == null ? `起点 ${node} 加入树，总权重仍为 ${state.totalWeight}。`
          : `选入 ${state.parent[node]} 与 ${node} 的连边，权重为 ${state.key[node]}。总权重 ${change(previous.totalWeight, state.totalWeight)}。`;
      else if (event === 'start-key') detail = `把起点 ${start} 的 key 置为 0，便于先纳入树。`;
      else detail = '树中顶点：' + sequence(state.inMST) + '。树边总权重 ' + change(previous.totalWeight ?? 0, state.totalWeight) + '。';
      break;
    case 'kruskal': {
      const [from, to] = state.currentEdge ?? [];
      if (done) detail = `得到${step.result.isForest ? '最小生成森林' : '最小生成树'}，共选入 ${state.selectedEdges.length} 条边，总权重 ${state.totalWeight}。`;
      else if (event === 'union') detail = `两端原来的根为 ${rootOf(previous.parent, from)} 和 ${rootOf(previous.parent, to)}，合并后根为 ${rootOf(state.parent, from)}。总权重 ${change(previous.totalWeight, state.totalWeight)}。`;
      else if (event === 'sort') detail = '先检查轻边，再用并查集判断选入后是否会成环。';
      else if (event === 'check-root') {
        const first = rootOf(state.parent, from), second = rootOf(state.parent, to);
        detail = `${from} 的根为 ${first}，${to} 的根为 ${second}。${first === second ? '同一集合内已有路径相连，加入这条边会成环。' : '两者属于不同集合，选入不会成环。'}`;
      } else if (state.currentEdge) {
        const endpoint = event === 'find-u' ? from : to;
        detail = `当前边权为 ${weight}，正在沿 ${endpoint} 的父指针查找所在集合。`;
      }
      else detail = '已选 ' + state.selectedEdges.length + ' 条边，总权重为 ' + state.totalWeight + '。';
      break;
    }
    case 'dijkstra':
      if (done) detail = '从 ' + start + ' 可达的顶点距离已确定。标为 ∞ 的顶点从起点不可达。';
      else if (event === 'check-relax' || event === 'update-dist') {
        const oldDistance = (previous.dist ?? state.dist)[neighbor];
        const candidate = state.candidateDistance ?? (Number(state.dist[node]) + weight);
        detail = '经 ' + node + ' 到 ' + neighbor + ' 的候选距离为 ' + state.dist[node] + ' + ' + weight + ' = ' + candidate + '。' +
          (event === 'update-dist' ? '距离由 ' + oldDistance + ' 更新为 ' + state.dist[neighbor] + '，前驱改为 ' + node + '。'
            : '当前记录为 ' + state.dist[neighbor] + '，只有候选距离更小时才更新。');
      } else if (event === 'find-min') detail = node + ' 的暂定距离 ' + state.dist[node] + ' 最小，接下来确定它的最短距离。';
      else if (event === 'mark-visited') detail = node == null ? '剩余顶点的暂定距离都是 ∞，从起点无法到达。'
        : `${node} 的最短距离已确定为 ${state.dist[node]}。`;
      else detail = '起点为 ' + start + '。已确定的顶点：' + sequence(state.visited) + '。';
      break;
    case 'floyd': {
      const { currentI: i, currentJ: j, currentK: k } = state;
      if (done) detail = step.result === 'Has Negative Cycle'
        ? '对角线为负的顶点：' + sequence(run.graph.nodes.filter((_, index) => Number(state.matrix[index].split(', ')[index]) < 0)) + '。这些顶点能以负权绕回自身。'
        : '所有中转点均已检查。距离矩阵的行是起点、列是终点，∞ 表示不可达。';
      else if (j !== null) {
        const nodes = run.graph.nodes;
        const matrix = event === 'update' ? previous.matrix : state.matrix;
        const distance = (from, to) => matrix[nodes.indexOf(from)].split(', ')[nodes.indexOf(to)];
        const left = distance(i, k), right = distance(k, j), old = distance(i, j);
        const candidate = state.candidateDistance ?? (Number(left) + Number(right));
        detail = left === '∞' || right === '∞' ? '至少有一段不可达，不能经 ' + k + ' 从 ' + i + ' 到 ' + j + '。'
          : '经 ' + k + ' 的候选距离为 ' + left + ' + ' + right + ' = ' + candidate +
            '，原距离为 ' + old + '。' + (event === 'update' ? '候选更短，已更新矩阵。' : '只有候选更短时才更新矩阵。');
      } else detail = k === null ? '距离矩阵记录顶点之间的距离，∞ 表示目前没有可达路径。'
        : '本轮检查经过 ' + k + ' 的路线，看看能否缩短原距离。';
      break;
    }
    case 'topological-sort':
      if (done) detail = step.result === 'Has Cycle' ? '零入度队列已空，但只输出了 ' + state.resultOrder.length + ' / ' + run.graph.nodes.length + ' 个顶点。剩余顶点中存在环。'
        : '拓扑顺序为 ' + sequence(state.resultOrder) + '。每条有向边的起点均排在终点之前。';
      else if (state.currentEdge) {
        const degree = state.inDegree[neighbor];
        const oldDegree = previous.inDegree[neighbor];
        detail = neighbor + ' 的入度' + (degree === oldDegree ? '当前为 ' + degree + '，接下来减 1。'
          : '由 ' + oldDegree + ' 减为 ' + degree + (degree === 0 ? '，它已加入零入度队列。' : '，仍有前置顶点。'));
      } else if (event === 'pop') detail = `${node} 作为零入度队首已输出。剩余队列：${sequence(state.queue)}。已输出：${sequence(state.resultOrder)}。`;
      else detail = '零入度队列：' + sequence(state.queue) + '。已输出：' + sequence(state.resultOrder) + '。';
      break;
    case 'union-find':
      detail = unionFindDetail(run, step, previous);
      break;
    case 'expression-dag':
      detail = expressionDetail(step);
      break;
    case 'critical-path':
      detail = criticalPathDetail(run, step, previous);
      break;
  }
  return { action, detail };
}
