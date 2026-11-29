export function unemittedAfterCycle(nodes, step) {
  if (!step.done) return [];
  const order = step.result === 'Has Cycle' ? step.variables.resultOrder
    : step.algorithm === 'critical-path' && step.lineId === 'cycle' ? step.variables.order : null;
  if (!order) return [];
  const emitted = new Set(order);
  return nodes.filter(node => !emitted.has(node));
}

export function createUnemittedVertices() {
  const element = document.createElement('div');
  element.className = 'topological-unemitted';
  element.setAttribute('role', 'region');
  element.setAttribute('aria-label', '未输出顶点');
  element.hidden = true;
  element.innerHTML = '<h3>未输出顶点</h3><p>红色顶点可能位于环上，也可能被环阻塞。</p><ul tabindex="0" aria-label="未输出的顶点列表"></ul>';
  const list = element.querySelector('ul');

  return {
    element,
    show(vertices) {
      element.hidden = !vertices.length;
      list.replaceChildren(...vertices.map(vertex => {
        const item = document.createElement('li');
        item.textContent = vertex;
        return item;
      }));
      list.scrollTop = 0;
    },
  };
}
