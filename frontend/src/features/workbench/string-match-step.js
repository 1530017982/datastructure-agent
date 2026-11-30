function situation(step) {
  const { event, variables: v } = step;
  if (event === 'compare') return v.equal ? 'compare-equal' : 'compare-mismatch';
  if (event === 'init' && step.algorithm === 'kmp') return v.mode === 'nextval' ? 'init-nextval' : 'init-next';
  if (event === 'fallback' && v.jump === -1) return 'fallback-sentinel';
  if (event === 'advance' && v.j === 0) return 'advance-sentinel';
  if (event === 'table' && v.next[v.k] !== v.nextval[v.k]) return 'table-skip';
  return event;
}

const end = {
  empty: ['为什么空模式只返回下标 0？', '解释本项目对空模式的约定。这个结束步骤的结果是 [0]，无字符比较。'],
  done: ['匹配结果里的下标是什么意思？', '按实际 matches 报出匹配起点与数量。下标从 0 开始，重复和重叠匹配保留。'],
};

const naivePrompts = {
  init: ['朴素匹配会检查哪些起点？', '依据本次主串和模式串长度，说明只检查能容纳完整模式串的起点。'],
  align: ['这次把模式串对齐到主串哪里？', '指出 start 和本次对齐范围。每个新起点都从模式串下标 0 开始检查。'],
  'compare-equal': ['这两个字符相等后，接着比较哪里？', '引用 text[i] 与 pattern[j]。相等后在同一次对齐里继续比较，模式串读完则记录匹配。'],
  'compare-mismatch': ['为什么这个起点不能匹配？接下来从哪里试？', '用当前两个字符说明失败。下一个候选起点是 start+1，从模式串下标 0 重来。主串剩余长度不足时结束。'],
  match: ['这次匹配从哪个下标开始？为什么还要检查后面？', '说明匹配区间与起点。继续尝试 start+1，以保留可能重叠的匹配。'],
  ...end,
};

const kmpPrompts = {
  'init-next': ['为什么先构建 next 表？', '说明每个 next 项给出失配后的候选模式下标。此版本从左到右直接构建 next。'],
  'init-nextval': ['为什么先算真前后缀，再算 nextval？', '先从 prefix 得到 next，再根据两个候选字符是否相同决定 nextval，讲清各表用途。'],
  'prefix-fallback': ['构表时，为什么要试更短的前缀？', '此处比较的是模式串内部，j 是原候选长度，jump 取自 prefix[j-1]。用 k、j、jump 解释。'],
  prefix: ['这个位置的真前后缀长度怎么算出来？', '指出模式串前 k+1 项的最长相等真前后缀长度。用实际首尾子串解释，长度 0 表示没有非空公共真前后缀。'],
  'table-init': ['跳转表第一格为什么是 −1？', '解释 −1 是控制值。模式首位失配时，随后推进主串，模式下标回到 0。'],
  'table-next': ['为什么 next 这一项是这个值？', 'next[k] 对应模式串前 k 项的最长相等真前后缀长度，使用 prefix[k-1]，与 prefix[k] 区分。'],
  table: ['为什么这一格的 nextval 和 next 相同？', '比较 pattern[k] 与 pattern[next[k]]。两者不同时，回到 next[k] 可以尝试一个不同的字符。'],
  'table-skip': ['nextval 在这一步跳过了哪次比较？', '如果 pattern[k] 与 pattern[next[k]] 相同，失配后再次比较仍会失败，所以 nextval[k] 取 nextval[next[k]]。引用本步实际字符和下标。'],
  'compare-equal': ['这对字符匹配后，两个下标怎么走？', '用当前 i、j 与两字符解释相等后各加 1。比较帧仍显示更新前下标。'],
  'compare-mismatch': ['为什么要查跳转表？这次查哪张表？', '用本步实际字符和 mode 说明失配。读取所选表的 j 项，按当前提示级别说明回退。'],
  fallback: ['为什么主串下标没动，模式串却滑动了？', '报告实际 mode、i、旧 j 和 jump。剩余的已匹配前缀长度等于 jump，模式串移动 j−jump 格。nextval 跳过相同字符时解释原因。'],
  'fallback-sentinel': ['跳到 −1 后，主串下标在哪一步前进？', '本步 i 保持不动，jump 为 −1。下一次推进时 i 加 1、j 回到 0。−1 代表控制状态。'],
  advance: ['哪个字符刚匹配成功？两个下标现在在哪？', '当前 i 和 j 是匹配后下标，用上一步确认实际比较字符。j 等于模式长度时说明已匹配完整模式。'],
  'advance-sentinel': ['为什么主串前进一位，模式串回到第 0 位？', '对照前一帧的 jump=-1 及当前 i、j，解释从新主串位置重新尝试。'],
  match: ['为什么完整匹配后还要保留一段前缀？', '使用 start=i−模式串长度 和当前 j。j 取模式串末项的 prefix，保留可重叠部分，说明下一次对齐位置。'],
  ...end,
};

export function stringMatchStepPrompt(step) {
  const prompts = step?.algorithm === 'kmp' ? kmpPrompts
    : step?.algorithm === 'naive-string-match' ? naivePrompts : null;
  if (!prompts) return null;
  const key = situation(step);
  if (!Object.hasOwn(prompts, key)) return null;
  const [question, guide] = prompts[key];
  return { question, guide };
}

function showCharacter(char) {
  if (char === ' ') return '空格';
  return JSON.stringify(char);
}

function matchingResult(matches) {
  if (!matches.length) return '没有找到匹配起点';
  const positions = matches.slice(0, 8).join('、');
  return `共 ${matches.length} 处匹配，下标从 0 开始 ｜ 匹配起点 ${positions}${matches.length > 8 ? '…' : ''}`;
}

export function describeStringMatchStep(run, step) {
  const kmp = step.algorithm === 'kmp';
  if (!kmp && step.algorithm !== 'naive-string-match') return null;
  const text = Array.from(run.input.text), pattern = Array.from(run.input.pattern);
  const { i, j, k, mode, jump, start, prefix, next, nextval, matches } = step.variables;
  const endOfMatch = start == null ? null : start + pattern.length - 1;
  switch (situation(step)) {
    case 'init':
    case 'init-next':
    case 'init-nextval':
      return [`主串 ${text.length} 个字符，模式串 ${pattern.length} 个字符`,
        kmp ? `本次使用 ${mode} 表` : pattern.length > text.length ? '主串容纳不下完整模式串' : '从每个候选起点重新比较'];
    case 'empty':
      return ['按本项目约定返回起点 0，无需比较字符'];
    case 'align':
      return [`把模式串第 0 位对齐主串下标 ${start}，本次检查范围 [${start}, ${endOfMatch}]`];
    case 'compare-equal':
    case 'compare-mismatch': {
      const equal = step.variables.equal;
      const comparison = `主串[${i}] ${showCharacter(text[i])} 与模式串[${j}] ${showCharacter(pattern[j])}${equal ? '相等' : '不同'}`;
      if (equal) return [comparison, j + 1 === pattern.length ? '模式串最后一个字符也匹配' : '在当前对齐位置继续比较'];
      if (kmp) return [comparison, `查看 ${mode}[${j}] 决定模式串回退位置`];
      return [comparison, endOfMatch + 1 < text.length ? `起点将移到 ${start + 1}，模式串从第 0 位重比` : '这是最后一个可完整对齐的起点'];
    }
    case 'prefix-fallback':
      return [`模式串[${k}] ${showCharacter(pattern[k])} 与模式串[${j}] ${showCharacter(pattern[j])} 不同`,
        `将候选前缀长度从 ${j} 缩短到 prefix[${j - 1}] = ${jump}`];
    case 'prefix': {
      const common = j > 0 ? `相同部分 ${JSON.stringify(pattern.slice(0, j).join(''))}` : '没有非空的相等真前后缀';
      return [`模式串前 ${k + 1} 项的最长相等真前后缀长度为 ${j}`, common];
    }
    case 'table-init':
      return [`${mode}[0] = −1`, '模式首位失配时，随后让主串前进一位，模式下标回到 0'];
    case 'table-next':
      return [`next[${k}] = prefix[${k - 1}] = ${next[k]}`, `失配时保留前 ${k} 项中长度为 ${next[k]} 的已匹配部分`];
    case 'table':
    case 'table-skip': {
      const candidate = next[k];
      const skipped = nextval[k] !== candidate;
      return [`next[${k}] = ${candidate}，nextval[${k}] = ${nextval[k]}`,
        `模式串[${k}] ${showCharacter(pattern[k])} 与模式串[${candidate}] ${showCharacter(pattern[candidate])}${skipped ? '相同，跳过这次重复比较' : '不同，保留该回退位置'}`];
    }
    case 'fallback':
    case 'fallback-sentinel': {
      const old = mode === 'nextval' && next[j] !== jump ? `（跳过普通回退位置 ${next[j]}）` : '';
      return [`主串 i = ${i} 保持不动，模式下标从 ${j} 跳到 ${mode}[${j}] = ${jump}${old}`,
        jump === -1 ? '随后推进主串，模式下标回到 0' : `保留 ${jump} 个已匹配字符，模式串右移 ${j - jump} 格`];
    }
    case 'advance':
      return [`刚匹配主串[${i - 1}] 和模式串[${j - 1}]，更新为 i = ${i}，j = ${j}`,
        j === pattern.length ? '模式串已全部匹配' : i === text.length ? '主串已读完' : '准备比较下一对字符'];
    case 'advance-sentinel':
      return [`主串从下标 ${i - 1} 前进到 ${i}，模式下标回到 0`];
    case 'match': {
      const range = `匹配区间 [${start}, ${endOfMatch}]`;
      if (kmp) return [range, `保留长度为 ${j} 的前缀，${i < text.length ? `从下标 ${i - j} 继续对齐，兼顾重叠匹配` : '主串已读完'}`];
      return [range, endOfMatch + 1 < text.length
        ? `下一候选起点为 ${start + 1}，继续检查可能重叠的匹配` : '已检查最后一个可完整对齐的起点'];
    }
    case 'done':
      return [matchingResult(matches)];
    default:
      return [];
  }
}
