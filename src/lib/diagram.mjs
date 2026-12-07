// Renders a ```diagram block (tiny text DSL) to static HTML using React.
// Plain .mjs + createElement so astro.config can import it without a JSX build step.
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const ALIASES = {
  user: 'client', browser: 'client', app: 'client', db: 'storage', database: 'storage', disk: 'storage',
  server: 'compute', service: 'compute', lb: 'traffic', gateway: 'traffic', dns: 'network', cdn: 'network',
  mq: 'queue', stream: 'queue', memory: 'cache',
};
const ROLES = ['client', 'network', 'traffic', 'compute', 'cache', 'storage', 'queue', 'down'];

const ICONS = {
  client: [['rect', { x: 3, y: 4, width: 18, height: 12, rx: 2 }], ['path', { d: 'M8 20h8M12 16v4' }]],
  network: [['circle', { cx: 12, cy: 12, r: 9 }], ['path', { d: 'M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18' }]],
  traffic: [['path', { d: 'M3 12h6M15 5h6M15 19h6M9 12l6-7M9 12l6 7' }]],
  compute: [['rect', { x: 4, y: 4, width: 16, height: 7, rx: 1.5 }], ['rect', { x: 4, y: 13, width: 16, height: 7, rx: 1.5 }], ['path', { d: 'M8 7.5h.01M8 16.5h.01' }]],
  cache: [['path', { d: 'M13 2 4 14h7l-1 8 9-12h-7z' }]],
  storage: [['ellipse', { cx: 12, cy: 5, rx: 8, ry: 3 }], ['path', { d: 'M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3' }]],
  queue: [['path', { d: 'M4 7h16M4 12h16M4 17h10' }]],
  down: [['circle', { cx: 12, cy: 12, r: 9 }], ['path', { d: 'm9 9 6 6M15 9l-6 6' }]],
};

const icon = (role) =>
  h('svg', { width: 26, height: 26, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8,
    strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true', className: 'dg-icon' },
    ...ICONS[role].map(([tag, props], i) => h(tag, { key: i, ...props })));

function parse(src) {
  const spec = { items: [], caption: '', layout: 'row' };
  for (const raw of src.split('\n')) {
    const line = raw.trim();
    if (!line) continue;
    const i = line.indexOf(':');
    if (i < 0) continue;
    const key = line.slice(0, i).trim().toLowerCase();
    const val = line.slice(i + 1).trim();
    if (key === 'caption') spec.caption = val;
    else if (key === 'layout') spec.layout = val === 'col' ? 'col' : 'row';
    else if (key === 'tier') {
      const nodes = val.split(';').map((n) => {
        const [name, sub = '', roleRaw = 'compute'] = n.split('|').map((s) => s.trim());
        const r = roleRaw.toLowerCase();
        const role = ROLES.includes(r) ? r : ALIASES[r] || 'compute';
        return { name, sub, role };
      });
      spec.items.push({ type: 'tier', nodes });
    } else if (key === 'step') {
      const m = val.match(/^(\S+)\s*(.*)$/);
      spec.items.push({ type: 'step', num: m ? m[1] : '', label: m ? m[2] : '' });
    }
  }
  return spec;
}

export function renderDiagram(src) {
  const spec = parse(src);
  const parts = spec.items.map((it, i) =>
    it.type === 'tier'
      ? h('div', { key: i, className: 'dg-tier' },
          ...it.nodes.map((n, j) =>
            h('div', { key: j, className: `dg-node dg-role-${n.role}` }, icon(n.role),
              h('span', { className: 'dg-text' }, h('b', null, n.name), n.sub ? h('small', null, n.sub) : null))))
      : h('div', { key: i, className: 'dg-step', role: 'img', 'aria-label': `Step ${it.num}: ${it.label}` },
          h('span', { className: 'dg-num' }, it.num),
          h('span', { className: 'dg-label' }, it.label),
          h('span', { className: 'dg-line', 'aria-hidden': 'true' })));
  const el = h('figure', { className: `dg ${spec.layout === 'col' ? 'dg-col' : ''}` },
    h('div', { className: 'dg-flow' }, ...parts),
    spec.caption ? h('figcaption', null, spec.caption) : null);
  return renderToStaticMarkup(el);
}
