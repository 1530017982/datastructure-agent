const NUMBER_REPLY = /^(\d+)\s*[.、)?!。…]*$/;
const PUNCTUATION_ONLY = /^[?!.,。！？、，；;…\s]+$/u;
const CHOICE_INVITATION = /(?:回复|输入|发送)[ \t]*(?:对应的[ \t]*)?(?:选项[ \t]*)?(?:编号|数字|\d)|(?:你想|你要|请)(?:先)?(?:看|听|选|了解)(?:哪(?:个|一[个项种]|部分)|一个选项)/;
const CHOICE_LINE = /^[ \t]*(\d+)(?:[.)][ \t]+|、[ \t]*)(\S.*?)[ \t]*$/;

function numberedChoices(answer) {
  const options = new Map();
  if (!CHOICE_INVITATION.test(answer.normalize('NFKC'))) return options;
  for (const line of answer.split(/\r?\n/)) {
    const match = line.match(CHOICE_LINE);
    if (!match) continue;
    if (options.has(match[1])) return new Map();
    options.set(match[1], match[2]);
  }
  return options;
}

export function resolveQuestion(question, previousAnswer = '') {
  const text = question.trim().normalize('NFKC');
  if (PUNCTUATION_ONLY.test(text)) return { clarification: '我没理解你的意思。你想问什么？' };

  const number = text.match(NUMBER_REPLY)?.[1];
  if (number === undefined) return { question };

  const options = numberedChoices(previousAnswer);
  if (options.size >= 2) {
    const selection = options.get(number);
    if (selection) return { question: `我选择上一条回复的第 ${number} 项「${selection}」。` };
    const choices = [...options].map(([id, label]) => `${id}. ${label}`).join('\n');
    return { clarification: `请回复选项编号。\n\n${choices}` };
  }

  return { clarification: '你发的数字是指某一步、提示级别，还是一个数值？你想问哪一部分？' };
}
