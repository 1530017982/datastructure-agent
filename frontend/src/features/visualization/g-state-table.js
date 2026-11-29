import { createStateTable as table } from './state-table.js';
import { framePhases } from '../workbench/g-state.js';

function stackTable(stack) {
  const columns = ['节点', '层号', '当前阶段'];
  const rows = stack.map(frame => [frame.id, frame.level, framePhases[frame.phase]]);
  return table('递归栈（栈底在上）', columns, rows);
}

function orderTable(order, title = '访问顺序') {
  return table(title, ['顺序', '节点'], order.map((id, index) => [index + 1, id]));
}

export function createGStateTable() {
  const element = document.createElement('div');
  element.className = 'level-order-tables g-state-tables';
  return {
    element,
    showStep({ variables: v }) {
      element.replaceChildren(stackTable(v.stack), orderTable(v.order));
    },
  };
}
