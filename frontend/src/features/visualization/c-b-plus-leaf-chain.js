export function createBPlusLeafChain() {
  const element = document.createElement('div');
  element.className = 'c-b-plus-leaves';
  element.innerHTML = '<h3>叶链</h3><div class="c-b-plus-chain-track" role="region" aria-label="叶链（从左到右）" tabindex="0"><ol></ol><p>叶链为空</p></div>';
  const track = element.querySelector('.c-b-plus-chain-track');
  const list = track.querySelector('ol');
  const empty = track.querySelector('p');

  return {
    element,
    showStep(step, target) {
      const v = step.variables;
      const nodes = new Map(v.nodes.map(node => [node.id, node]));
      let leaf = nodes.get(v.root);
      while (leaf && !leaf.leaf) leaf = nodes.get(leaf.children[0]);
      const items = [];
      let focused;
      const leafSplit = step.event === 'split-leaf';
      const active = leafSplit ? v.split.right : target;
      const matches = step.done ? step.result.queries.filter(query => query.found) : [];
      for (; leaf; leaf = nodes.get(leaf.next)) {
        const item = document.createElement('li');
        item.dataset.node = String(leaf.id);
        const matchedKeys = matches.filter(query => query.node === leaf.id).map(query => query.key);
        if (matchedKeys.length) item.dataset.state = 'found';
        if (leaf.id === active) {
          item.dataset.state = step.event === 'found' ? 'found' : leafSplit ? 'right' : 'active';
          focused = item;
        }
        if (leafSplit && leaf.id === v.split.left) item.dataset.state = 'left';
        if (items.length) {
          const arrow = document.createElement('span');
          arrow.className = 'c-b-plus-leaf-arrow';
          arrow.setAttribute('aria-hidden', 'true');
          arrow.textContent = '→';
          item.append(arrow);
        }
        const keys = document.createElement('div');
        keys.className = 'c-b-plus-leaf-keys';
        for (const key of leaf.keys) {
          const cell = document.createElement('span');
          cell.textContent = key;
          if (leafSplit && leaf.id === v.split.right && key === v.split.promoted) cell.dataset.state = 'copied';
          else if (matchedKeys.includes(key) || (leaf.id === v.currentNode && key === v.key && step.event === 'found')) cell.dataset.state = 'found';
          else if (leaf.id === v.currentNode && key === v.key && ['insert', 'insert-overflow'].includes(step.event)) cell.dataset.state = 'inserted';
          keys.append(cell);
        }
        const label = document.createElement('small');
        label.textContent = `叶 #${leaf.id}`;
        item.append(keys, label);
        items.push(item);
      }
      list.replaceChildren(...items);
      empty.hidden = Boolean(items.length);
      if (!step.stepIndex || step.done) track.scrollLeft = 0;
      if (!focused) return;
      const frame = track.getBoundingClientRect();
      const box = focused.getBoundingClientRect();
      if (box.left < frame.left || box.right > frame.left + track.clientWidth) {
        track.scrollLeft += (box.left + box.right - track.clientWidth) / 2 - frame.left;
      }
    },
  };
}
