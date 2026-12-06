/* 展示辅助：分区、示例行、面板、网格 */

import { el } from '../core/dom.js';

export function Section({ title, desc, children = [] }) {
  const head = title || desc
    ? el('div', { class: 'section-head' },
      title ? el('h2', { class: 'section-title', text: title }) : null,
      desc ? el('p', { class: 'section-desc', text: desc }) : null)
    : null;
  return el('section', { class: 'section' },
    head,
    el('div', { class: 'section-body' }, ...[].concat(children)));
}

/** 一行示例：左边灰字标签，右边组件横排（.demo 是 flex-wrap 行） */
export function Demo({ label, children = [] }) {
  return el('div', { class: 'demo' },
    el('span', { class: 'demo-label', text: label }),
    ...[].concat(children));
}

export function DemoColumn({ children = [] }) {
  return el('div', { class: 'demo-column' }, ...[].concat(children));
}

export function Panel({ children = [], className = '' }) {
  return el('div', { class: `panel ${className}`.trim() }, ...[].concat(children));
}

export function Grid({ cols = 2, children = [] }) {
  const cls = cols === 'auto' ? 'grid grid-auto' : `grid grid-${cols}`;
  return el('div', { class: cls }, ...[].concat(children));
}

export function Stack({ children = [] }) {
  return el('div', { class: 'stack' }, ...[].concat(children));
}

export function Row({ children = [] }) {
  return el('div', { class: 'row' }, ...[].concat(children));
}

/** 设置页那种「左侧二级导航 + 右侧内容」 */
export function Split({ main, side, width = 160 }) {
  const node = el('div', { class: 'split' },
    el('div', { class: 'split-aside' }, ...[].concat(side || [])),
    el('div', { class: 'split-main' }, ...[].concat(main || [])));
  if (width !== 160) node.style.setProperty('--split-aside', `${width}px`);
  return node;
}
