function validScenario(context, topic) {
  if (context?.kind === 'written') {
    return typeof context.title === 'string' && Boolean(context.title.trim()) && typeof context.text === 'string';
  }
  if (!context || !Array.isArray(context.array) || context.array.length > 100 ||
      !context.array.every(Number.isSafeInteger)) return false;
  if (topic === 'bubble-sort') {
    const { array, pass, index, sortedFrom, event } = context;
    return Number.isSafeInteger(pass) && pass >= 0 && Number.isSafeInteger(sortedFrom) &&
      sortedFrom >= 0 && sortedFrom <= array.length && ['init', 'compare', 'swap', 'pass-end', 'sorted'].includes(event) &&
      (index === null || (Number.isSafeInteger(index) && index >= 0 && index + 1 < array.length));
  }
  return Number.isSafeInteger(context.target) && Number.isSafeInteger(context.left) &&
    Number.isSafeInteger(context.right) && (context.mid === null || Number.isSafeInteger(context.mid));
}

export function publicQuestion(raw) {
  if (!raw || !['value', 'choice', 'judgement'].includes(raw.type) ||
      ['id', 'version', 'topicId', 'prompt'].some(key => typeof raw[key] !== 'string' || !raw[key].trim()) ||
      !validScenario(raw.context, raw.topicId) || !Array.isArray(raw.options)) throw new Error('题目数据不完整，请刷新题库。');
  const options = raw.options.map(option => {
    if (!option || typeof option.id !== 'string' || !option.id.trim() || typeof option.text !== 'string') throw new Error('题目选项格式不正确。');
    return { id: option.id, text: option.text };
  });
  if (raw.type === 'choice' && (!options.length || new Set(options.map(o => o.id)).size !== options.length)) throw new Error('题目选项缺失或重复。');
  // Deliberate whitelist: even an erroneous API response cannot preload answers/hints.
  const context = raw.context.kind === 'written'
    ? { kind: 'written', title: raw.context.title, text: raw.context.text }
    : JSON.parse(JSON.stringify(raw.context));
  return { id: raw.id, version: raw.version, topicId: raw.topicId, type: raw.type, prompt: raw.prompt, context, options };
}

export function parseAnswer(question, raw) {
  if (question.type === 'value') {
    const text = String(raw ?? '').trim();
    if (!/^[+-]?\d+$/.test(text) || !Number.isSafeInteger(Number(text))) throw new Error('请输入十进制安全整数答案。');
    return Number(text);
  }
  if (question.type === 'judgement') {
    if (raw !== 'true' && raw !== 'false') throw new Error('请选择“正确”或“错误”。');
    return raw === 'true';
  }
  if (!question.options.some(option => option.id === raw)) throw new Error('请选择一个选项。');
  return raw;
}

export function gradeFeedback(data, level) {
  if (!data || typeof data.correct !== 'boolean') throw new Error('判分响应不完整，请重新提交。');
  if (data.correct) return { correct: true };
  if (level < 3) {
    if (typeof data.hint !== 'string' || !data.hint.trim()) throw new Error('提示响应不完整，请重新提交。');
    return { correct: false, hint: data.hint };
  }
  if (!Object.hasOwn(data, 'correctAnswer') || !['number', 'string', 'boolean'].includes(typeof data.correctAnswer) || typeof data.explanation !== 'string') throw new Error('解析响应不完整，请重新提交。');
  return { correct: false, correctAnswer: data.correctAnswer, explanation: data.explanation };
}

export function answerText(question, answer) {
  if (question.type === 'judgement') return answer ? '正确' : '错误';
  if (question.type === 'choice') {
    const option = question.options.find(item => item.id === answer);
    return option ? `${option.id} · ${exerciseText(option.text, question)}` : String(answer);
  }
  return String(answer);
}

// Translate presentation only; question snapshots and grading values stay unchanged.
const stageNames = {
  init: '查找开始',
  'before-probe': '计算中点前',
  probe: '计算并比较中点',
  'move-left': '已更新左边界',
  'move-right': '已更新右边界',
  found: '已找到目标',
  'not-found': '查找结束，未找到目标'
};
const readingNames = { ...stageNames, probe: '中点比较', 'move-left': '左边界更新', 'move-right': '右边界更新', null: '未计算' };
export function exerciseText(text, question) {
  if (question?.context.kind === 'written') return String(text);
  return String(text).replace(/\b(before-probe|move-left|move-right|not-found|init|probe|found|null)\b/g, name => readingNames[name]).replaceAll('快照', '状态');
}

const sortingStages = { init: '排序开始', compare: '比较相邻元素', swap: '交换完成', 'pass-end': '本轮结束', sorted: '排序完成' };

export function contextText(context, topic) {
  if (context.kind === 'written') return context.text;
  if (topic === 'bubble-sort') {
    const { array, event, pass, index, sortedFrom } = context;
    const comparison = index === null ? '' : `；相邻下标 ${index} 和 ${index + 1}`;
    const settled = sortedFrom < array.length ? `；已就位区间 ${sortedFrom}～${array.length - 1}` : '；暂无已就位元素';
    return `数组 [${array.join(', ')}]；${sortingStages[event]}${pass ? `（第 ${pass} 轮）` : ''}${comparison}${settled}。`;
  }
  return `数组 [${context.array.join(', ')}]，目标 ${context.target}；当前阶段：${Object.hasOwn(stageNames, context.event) ? stageNames[context.event] : '按题目给定状态'}；左边界 left=${context.left}，右边界 right=${context.right}，中点下标 mid=${context.mid == null ? '未计算' : context.mid}。`;
}
