import { stateText } from '../workbench/c-algorithms.js';
import { createStateTable } from './state-table.js';

export function treeQueryResults(queries) {
  return createStateTable('查询结果', ['查询键', '结果', '节点 ID', '节点内位置', '访问路径'],
    queries.map(query => [query.key, query.found ? '命中' : '未命中', query.node, query.index, query.path].map(stateText)));
}
