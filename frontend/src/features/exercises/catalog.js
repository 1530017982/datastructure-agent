import { algorithmChapters } from '../workbench/algorithm-menu.js';

const unionFind = algorithmChapters.flatMap(([, topics]) => topics.filter(([id]) => id === 'union-find'));
export const exerciseChapters = [
  { chapter: 1, title: '第一章 · 绪论', topics: [['intro', '数据结构概述']] },
  ...algorithmChapters.filter(([, , chapter]) => chapter).map(([title, topics, chapter]) => ({
    chapter,
    title: chapter === 7 ? title + '与并查集' : title,
    topics: chapter === 7 ? [...topics, ...unionFind] : topics.filter(([id]) => id !== 'union-find'),
  })),
];

const byTopic = new Map(exerciseChapters.flatMap(chapter =>
  chapter.topics.map(([id, title]) => [id, { title, chapter }])));

export function exerciseTopic(id) {
  return byTopic.get(id);
}

export function exerciseTopicForRun(context) {
  if (context?.algorithm === 'kmp' && context.step?.variables?.mode === 'nextval') return 'kmp-nextval';
  return context?.algorithm ?? null;
}
