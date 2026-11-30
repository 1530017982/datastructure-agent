const conversionQuestions = {
  lex: '原表达式被拆成了哪些词元？',
  'emit-number': '为什么操作数可以直接写入后缀序列？',
  'push-open': '为什么左括号要压入运算符栈？',
  'push-op': '当前运算符为什么可以入栈等待？',
  precedence: '为什么这一步要先输出栈顶运算符？',
  'close-pop': '读到右括号后，哪些运算符要先输出？',
  'close-pair': '匹配后的两个括号去哪里了？',
  drain: '输入结束后，怎么处理栈里剩下的运算符？',
  'lex-error': '表达式在哪个位置分词失败了？',
  syntax: '这个位置应该是操作数还是运算符？',
  'missing-open': '为什么遇到右括号却找不到配对的左括号？',
  'missing-close': '哪个左括号没有闭合？',
  'missing-operand': '为什么表达式结束时还缺一个操作数？',
};

const questions = {
  'bracket-matching': {
    init: '为什么要用栈来检查括号？',
    skip: '这个字符为什么不用入栈？',
    push: '这个左括号入栈后，要等哪个右括号？',
    pop: '当前右括号与哪个左括号配对？',
    mismatch: '哪个位置的右括号无法配对？',
    unclosed: '读完后，哪个左括号还没配对？',
    done: '为什么扫描结束时栈必须为空？',
  },
  'infix-to-postfix': {
    ...conversionQuestions,
    init: '中缀转后缀为什么需要运算符栈？',
    converted: '怎么读最后得到的后缀序列？',
  },
  'expression-evaluation': {
    ...conversionQuestions,
    init: '中缀和后缀输入分别从哪一步开始？',
    postfix: '后缀求值从哪端开始，遇到运算符时怎么办？',
    'value-push': '当前操作数入栈后，栈顶是什么？',
    compute: '先弹出的是左操作数还是右操作数？',
    underflow: '这个运算符还缺几个操作数？',
    residue: '为什么结束时栈里必须只剩一个值？',
    arithmetic: '本步运算为什么没有得到有效结果？',
    done: '为什么可以把栈顶当作最后结果？',
  },
  'sparse-matrix-transpose': {
    init: '转置后行数和列数怎么变？',
    error: '输入的尺寸、坐标或元素值哪里不符合要求？',
    normalize_sort: '为什么要先按原行号、原列号整理三元组？',
    count_column: '当前三元组让原矩阵哪一列的计数加 1？',
    start_positions: '怎样从各列的计数得到输出起始下标？',
    write_out: '这项的坐标怎样交换，为什么写在这个下标？',
    done: '怎么核对转置后的尺寸、坐标和顺序？',
  },
};

export function stackMatrixStepPrompt(step) {
  if (!step || !Object.hasOwn(questions, step.algorithm)) return null;
  const events = questions[step.algorithm];
  // The stack algorithms use event=done for both success and failure.
  const phase = step.algorithm === 'sparse-matrix-transpose' ? step.event : step.lineId;
  if (!Object.hasOwn(events, phase)) return null;
  if (step.algorithm === 'bracket-matching' && phase === 'mismatch' && step.result.reason === 'unexpected-close') {
    return { question: '栈为空时，为什么这个右括号一定无法配对？' };
  }
  return { question: events[phase] };
}

const closing = { '(': ')', '[': ']', '{': '}' };
const sequence = values => values.length
  ? values.slice(0, 8).join(' ') + (values.length > 8 ? ` …（共 ${values.length} 项）` : '')
  : '空';

function bracket(step, before) {
  const { lineId, variables: v } = step;
  const top = v.stack.at(-1);
  switch (lineId) {
    case 'init': return '从空栈开始。最近读到且尚未配对的左括号在栈顶，右括号只与栈顶配对。';
    case 'skip': return `下标 ${v.i} 的字符 ${v.char === ' ' ? '空格' : JSON.stringify(v.char)} 无需配对，栈中仍有 ${v.stack.length} 个左括号。`;
    case 'push': return `下标 ${v.i} 的「${v.char}」成为栈顶，等待「${closing[v.char]}」。当前栈深 ${v.stack.length}。`;
    case 'pop': {
      const opening = before.variables.stack.at(-1);
      return `下标 ${v.i} 的「${v.char}」与下标 ${opening.i} 的栈顶「${opening.char}」配对，弹出这个左括号，剩余 ${v.stack.length} 个待配对。`;
    }
    case 'mismatch': return top
      ? `下标 ${v.i} 读到「${v.char}」，但栈顶是下标 ${top.i} 的「${top.char}」，需要「${closing[top.char]}」，因此在这里停止。`
      : `下标 ${v.i} 读到「${v.char}」时栈为空，没有可配对的左括号。`;
    case 'unclosed': return `已读完整个字符串，栈顶仍是下标 ${top.i} 的「${top.char}」，缺少「${closing[top.char]}」。`;
    case 'done': return '扫描结束，所有读到的括号均已配对，栈为空。';
  }
}

function expression(step, before) {
  const { algorithm, lineId, variables: v, result } = step;
  const emitted = v.output.at(-1)?.text;
  switch (lineId) {
    case 'init': return algorithm === 'infix-to-postfix'
      ? '输出序列和运算符栈都为空。读到的操作数直接输出，运算符等到优先级和括号关系确定后再输出。'
      : v.mode === 'postfix' ? '按后缀序列求值，先清空操作数栈。' : '先将中缀表达式转换为后缀序列，再用操作数栈求值。';
    case 'lex': return `分出 ${v.tokens.length} 个词元。${v.tokens.length ? '当前词元序列为 ' + sequence(v.tokens) + '。连续数字按一个整数读入。' : '没有可用词元。'}`;
    case 'emit-number': return `原串下标 ${v.index} 的操作数 ${v.token} 已写入后缀序列下标 ${v.output.length - 1}，运算符栈保持原状。`;
    case 'push-open': return `下标 ${v.index} 的左括号入栈，隔开括号内外的运算。括号内的运算符只在这层里比较优先级。`;
    case 'push-op': {
      const top = v.operators.at(-2)?.text;
      const reason = top == null ? '入栈前运算符栈为空'
        : top === '(' ? '此前栈顶是左括号，本层没有要先弹的运算符' : `此前栈顶 ${top} 的优先级较低`;
      return `${reason}，运算符 ${v.token} 已压栈等待。`;
    }
    case 'precedence': {
      const equal = '+-'.includes(emitted) === '+-'.includes(v.token);
      return equal ? `栈顶 ${emitted} 与当前 ${v.token} 优先级相同。按从左到右结合，先把更早读到的 ${emitted} 写入后缀序列。`
        : `栈顶 ${emitted} 的优先级高于当前 ${v.token}，所以先弹出并输出 ${emitted}。`;
    }
    case 'close-pop': return `读到原串下标 ${v.index} 的右括号，本步输出栈顶运算符 ${emitted}。继续弹出直到遇到左括号，栈空时报告缺少左括号。`;
    case 'close-pair': return `右括号匹配到运算符栈顶的左括号。左括号已弹出，两个括号都留在后缀序列之外。`;
    case 'drain': return `输入已读完，本步弹出并输出 ${emitted}，栈中还剩 ${v.operators.length} 项。`;
    case 'converted': return `运算符栈已清空，得到后缀序列 ${sequence(result)}。每个运算符出现在其操作数之后。`;
    case 'postfix': return `后缀序列为 ${sequence(v.output.map(token => token.text))}。从左向右读取，操作数入栈，运算符取栈顶的两个值。`;
    case 'value-push': return `把操作数 ${v.stack.at(-1)} 压到栈顶。当前栈中有 ${v.stack.length} 个值。`;
    case 'compute': {
      const right = v.right < 0 ? '(' + v.right + ')' : v.right;
      return `${v.left} ${v.token} ${right} = ${v.value}。先弹出右操作数 ${v.right}，再弹出左操作数 ${v.left}，结果 ${v.value} 已压回栈顶。`;
    }
    case 'underflow': return `${result.error}。栈中只有 ${v.stack.length} 个值，还缺 ${2 - v.stack.length} 个操作数。`;
    case 'residue': return `已经读完后缀序列，栈中剩 ${v.stack.length} 个值。必须恰好剩一个才有最终结果。`;
    case 'arithmetic': {
      const operator = v.output.find(token => token.index === v.index).text;
      const [left, right] = before.variables.stack.slice(-2);
      return `运算符 ${operator} 取到左操作数 ${left}、右操作数 ${right}。${result.error}，没有将结果压回栈。`;
    }
    case 'done': return `后缀序列已读完，栈中唯一的值 ${result.value} 就是最后结果。`;
    default: return `${result.error}。本步停止处理，未生成完整结果。`;
  }
}

function matrix(step) {
  const { event, lineId, variables: v, result } = step;
  const triple = v.triples[v.k];
  switch (event) {
    case 'init': return `输入尺寸 ${v.rows} × ${v.cols}，共有 ${v.triples.length} 个三元组。转置交换行数和列数，再把每个坐标 (i, j) 改为 (j, i)。`;
    case 'error': return lineId === 'duplicate-check' ? '快速转置要求每个原矩阵坐标只出现一次，已在建立列计数前停止。'
      : '请按输入校验信息检查尺寸、三元组坐标和元素值。本步没有写入转置输出。';
    case 'normalize_sort': return v.triples.length
      ? '按原行号 i 升序排列，同一行内按原列号 j 升序排列。之后同一原列的元素会按原行号依次写入转置后的同一行。'
      : '输入没有三元组，无需排序，转置结果也没有三元组。';
    case 'count_column': return `读取当前三元组下标 ${v.k} 的 (${triple.i}, ${triple.j}, ${triple.e})，原列 ${v.col} 的计数 num[${v.col}] 从 ${v.num[v.col] - 1} 增至 ${v.num[v.col]}。`;
    case 'start_positions':
      if (v.cpos.length === 0) return '原矩阵没有列，起始下标表为空，无需写入。';
      if (v.cpos.length === 1) return '只有原列 0，其输出从 cpos[0] = 0 开始。';
      return `cpos[0] = 0。每列起始下标等于前面各列的项数之和，例如 cpos[1] = cpos[0] + num[0] = 0 + ${v.num[0]} = ${v.cpos[1]}。`;
    case 'write_out': {
      const placed = v.out[v.pos];
      return `原三元组 (${triple.i}, ${triple.j}, ${triple.e}) 变为 (${placed.i}, ${placed.j}, ${placed.e})。用 cpos[${v.col}] = ${v.pos} 定位 out[${v.pos}]，写入后游标移到 ${v.cpos[v.col]}。`;
    }
    case 'done': return `转置结果为 ${result.rows} × ${result.cols}。${result.triples.length
      ? `输出 ${result.triples.length} 个三元组，按转置后的行号、列号依次排列。` : '没有三元组需要写入。'}`;
  }
}

export function describeStackMatrixStep(run, step) {
  if (!stackMatrixStepPrompt(step)) return null;
  const before = run.steps[step.stepIndex - 1];
  if (step.algorithm === 'sparse-matrix-transpose') return matrix(step);
  if (step.algorithm === 'bracket-matching') return bracket(step, before);
  return expression(step, before);
}
