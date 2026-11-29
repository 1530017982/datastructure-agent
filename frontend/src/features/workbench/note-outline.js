export function createNoteOutline(element) {
  const entries = new Map();
  let activeLink;

  function render(unit, article) {
    entries.clear();
    activeLink = null;
    const groups = [];
    for (const heading of article.querySelectorAll(':scope > h3[id], :scope > h4[id]')) {
      const group = groups.at(-1);
      if (heading.tagName === 'H3' || !group) groups.push({ heading, children: [] });
      else group.children.push(heading);
    }

    function linkTo(heading, expand) {
      const link = document.createElement('a');
      const query = new URLSearchParams({ unit, section: heading.id });
      link.href = '#knowledge?' + query;
      link.dataset.noteSection = heading.id;
      link.textContent = heading.textContent;
      entries.set(heading.id, { link, expand });
      return link;
    }

    const list = document.createElement('ul');
    for (const { heading, children } of groups) {
      const item = document.createElement('li');
      list.append(item);
      if (children.length < 2) {
        item.append(linkTo(heading));
        continue;
      }

      const row = document.createElement('div');
      row.className = 'note-outline-row';
      const toggle = document.createElement('button');
      toggle.type = 'button';
      toggle.className = 'note-outline-toggle';
      const sublist = document.createElement('ul');
      sublist.id = 'note-outline-' + heading.id;
      toggle.setAttribute('aria-controls', sublist.id);

      function setExpanded(expanded) {
        sublist.hidden = !expanded;
        toggle.setAttribute('aria-expanded', String(expanded));
        toggle.setAttribute('aria-label', (expanded ? '收起 ' : '展开 ') + heading.textContent);
      }

      const expand = () => setExpanded(true);
      setExpanded(false);
      toggle.addEventListener('click', () => setExpanded(sublist.hidden));
      row.append(linkTo(heading, expand), toggle);
      item.append(row, sublist);
      for (const child of children) {
        const childItem = document.createElement('li');
        childItem.append(linkTo(child, expand));
        sublist.append(childItem);
      }
    }
    element.replaceChildren(list);
    element.scrollTop = 0;
  }

  function select(heading) {
    activeLink?.removeAttribute('aria-current');
    activeLink = null;
    // Some course links target a detail heading below the two outline levels.
    for (let node = heading; node; node = node.previousElementSibling) {
      const entry = entries.get(node.id);
      if (!entry) continue;
      entry.expand?.();
      activeLink = entry.link;
      activeLink.setAttribute('aria-current', 'location');
      activeLink.scrollIntoView({ block: 'nearest' });
      break;
    }
  }

  return { render, select };
}
