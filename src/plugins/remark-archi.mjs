// Markdown extensions for Archi.notes lessons (plain .md, no MDX needed):
//   ```diagram ... ```      -> React-rendered, role-coloured, step-numbered diagram
//   > [!analogy] / [!tip] / [!tldr] / [!note] / [!warn] / [!example]  -> styled callouts
import { renderDiagram } from '../lib/diagram.mjs';

const CALLOUTS = {
  tldr: 'TL;DR', analogy: 'Real-world analogy', tip: 'Interview tip',
  note: 'Key idea', warn: 'Watch out', example: 'Worked example',
};

function walk(node, fn, parent = null, index = 0) {
  fn(node, parent, index);
  if (node.children) [...node.children].forEach((c, i) => walk(c, fn, node, i));
}

export default function remarkArchi() {
  return (tree) => {
    walk(tree, (node, parent, index) => {
      if (node.type === 'code' && node.lang === 'diagram' && parent) {
        parent.children[parent.children.indexOf(node)] = { type: 'html', value: renderDiagram(node.value) };
      }
      if (node.type === 'blockquote') {
        const p = node.children?.[0];
        const t = p?.type === 'paragraph' ? p.children?.[0] : null;
        const m = t?.type === 'text' && t.value.match(/^\[!(\w+)\]\s*/);
        if (m && CALLOUTS[m[1].toLowerCase()]) {
          const kind = m[1].toLowerCase();
          t.value = t.value.slice(m[0].length);
          if (!t.value && p.children.length === 1) node.children.shift();
          node.data = {
            hName: 'aside',
            hProperties: { className: ['callout', `callout-${kind}`], 'data-title': CALLOUTS[kind] },
          };
        }
      }
    });
  };
}
