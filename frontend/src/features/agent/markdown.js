import { marked } from '../../../vendor/marked/marked.esm.js';

const elementByToken = {
  paragraph: 'p', strong: 'strong', em: 'em', del: 'del',
  blockquote: 'blockquote', list_item: 'li', codespan: 'code', br: 'br', hr: 'hr'
};

function appendTokens(parent, tokens) {
  for (const token of tokens) {
    if (token.type === 'space') continue;
    if (token.type === 'code') {
      const pre = document.createElement('pre');
      const code = document.createElement('code');
      code.textContent = token.text;
      pre.append(code);
      parent.append(pre);
      continue;
    }
    if (token.type === 'table') {
      const region = document.createElement('div');
      region.className = 'message-table';
      const table = document.createElement('table');
      const head = table.createTHead();
      const body = table.createTBody();
      appendCells(head.insertRow(), token.header, 'th');
      for (const row of token.rows) appendCells(body.insertRow(), row, 'td');
      region.append(table);
      parent.append(region);
      continue;
    }

    let tag = elementByToken[token.type];
    if (token.type === 'heading') tag = 'h' + Math.max(3, token.depth);
    if (token.type === 'list') tag = token.ordered ? 'ol' : 'ul';
    const children = token.items ?? token.tokens;
    if (!tag) {
      // Treat HTML as text and keep the labels of links and images.
      if (children) appendTokens(parent, children);
      else parent.append(token.text ?? token.raw);
      continue;
    }

    const node = document.createElement(tag);
    if (tag === 'ol') node.start = token.start;
    if (children) appendTokens(node, children);
    else if (token.text !== undefined) node.textContent = token.text;
    parent.append(node);
  }
}

function appendCells(row, cells, tag) {
  for (const cell of cells) {
    const node = document.createElement(tag);
    appendTokens(node, cell.tokens);
    row.append(node);
  }
}

export function renderReplyMarkdown(container, answer) {
  const content = document.createDocumentFragment();
  try {
    appendTokens(content, marked.lexer(answer));
  } catch {
    container.textContent = answer;
    return;
  }
  container.classList.add('markdown');
  container.replaceChildren(content);
}
