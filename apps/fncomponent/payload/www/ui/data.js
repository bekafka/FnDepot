/* 数据展示：大卡片、分组行、卡片、统计、表格、描述列表、分页、空状态 */

import { el } from '../core/dom.js';
import { ic } from '../core/icons.js';
import { Button } from './atoms.js';
import { Select } from './form.js';

/**
 * 大卡片：渐变封面铺满 + 左下角标题（对应音乐应用首页那四张）
 * cover 传 CSS 背景（渐变或 url(...)）
 */
export function Tile({ label, cover, glyph, onClick, mini = false, hero = false }) {
  const cls = ['tile', mini ? 'tile-mini' : '', hero ? 'tile-hero' : ''].filter(Boolean).join(' ');
  return el('button', {
    class: cls,
    type: 'button',
    onclick: onClick,
  },
  el('span', { class: 'tile-cover', style: cover ? `background:${cover}` : null }),
  glyph ? el('span', { class: 'tile-glyph' }, ic(glyph)) : null,
  el('span', { class: 'tile-label', text: label }));
}

export function TileGrid(...tiles) {
  return el('div', { class: 'tile-grid' }, ...tiles);
}

/** 一行铺满、不换行的色块组（对应音乐应用首页那四个入口） */
export function TileRow(...tiles) {
  return el('div', { class: 'tile-row' }, ...tiles);
}

/** 设置页那种「一组一张卡、行间 1px 分隔」的容器 */
export function Group(...rows) {
  return el('div', { class: 'group' }, ...rows);
}

export function GroupRow({ title, hint, side }) {
  return el('div', { class: 'group-row' },
    el('div', { class: 'group-row-main' },
      el('div', { class: 'group-row-title', text: title }),
      hint ? el('div', { class: 'group-row-hint', text: hint }) : null),
    side ? el('div', { class: 'group-row-side' }, ...[].concat(side)) : null);
}

export function Card({ title, icon: iconName, children = [], footer, className = '' }) {
  return el('div', { class: `card ${className}`.trim() },
    title ? el('div', { class: 'card-head' },
      iconName ? ic(iconName) : null, el('span', { text: title })) : null,
    el('div', { class: 'card-body' }, ...[].concat(children)),
    footer ? el('div', { class: 'card-foot' }, ...[].concat(footer)) : null);
}

export function Stat({ label, value, hint, icon: iconName }) {
  const card = Card({
    title: label,
    icon: iconName,
    children: [
      el('div', { class: 'stat-value', text: String(value) }),
      hint ? el('div', { class: 'stat-hint', text: hint }) : null,
    ],
  });
  card.classList.add('stat');
  return card;
}

/**
 * columns: [{ key, title, width, align, render(row) }]
 * rows 为空时渲染空状态文案
 */
export function DataTable({ columns, rows = [], empty = '暂无数据', sort, onSort }) {
  if (!rows.length) {
    return el('div', { class: 'empty', style: 'min-height:160px' },
      el('div', { class: 'empty-text', text: empty }));
  }
  /* 可排序表头：sort = { key, dir: 'asc'|'desc' }，点一下把 key 交给 onSort，方向由调用方决定 */
  const headCell = (c) => {
    const sorted = sort && sort.key === c.key;
    const classes = [
      c.align === 'right' ? 'right' : '',
      c.sortable ? 'is-sortable' : '',
      sorted ? 'is-sorted' : '',
    ].filter(Boolean).join(' ');
    const glyph = sorted ? (sort.dir === 'asc' ? 'chevron-up' : 'chevron-down') : 'updown';
    return el('th', {
      class: classes || null,
      style: c.width ? `width:${c.width}` : null,
      'aria-sort': sorted ? (sort.dir === 'asc' ? 'ascending' : 'descending') : null,
      onclick: c.sortable ? () => onSort?.(c.key) : null,
    }, c.sortable
      ? el('span', { class: 'th-sort' }, el('span', { text: c.title }), ic(glyph))
      : c.title);
  };
  return el('div', { class: 'table-wrap' }, el('table', { class: 'table' },
    el('thead', {}, el('tr', {}, ...columns.map(headCell))),
    el('tbody', {}, ...rows.map((row) =>
      el('tr', {}, ...columns.map((c) =>
        el('td', { class: c.align === 'right' ? 'right' : null },
          c.render ? c.render(row) : row[c.key])))))));
}

/** items: [[术语, 值], ...] */
export function DescList(items = []) {
  return el('dl', { class: 'desc-list' },
    ...items.flatMap(([term, value]) => [
      el('dt', { text: term }),
      el('dd', {}, value instanceof Node ? value : el('span', { text: String(value) })),
    ]));
}

/**
 * 分页：页数超过 7 时中间折叠成省略号，首末页永远可见
 * pageSizes 传数组就多一个「每页 N 条」，showJump 打开「跳至 N 页」
 */
export function Pagination({
  page = 1, total = 5, pageSize, pageSizes, showJump = false,
  onChange, onSizeChange,
} = {}) {
  let current = Math.min(Math.max(1, page), total);
  let size = pageSize ?? pageSizes?.[0];
  const node = el('div', { class: 'pagination', role: 'navigation', 'aria-label': '分页' });

  /* 1 … 4 5 6 … 20 */
  function pageList(current, total) {
    if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
    const out = [1];
    const from = Math.max(2, current - 1);
    const to = Math.min(total - 1, current + 1);
    if (from > 2) out.push('...');
    for (let n = from; n <= to; n += 1) out.push(n);
    if (to < total - 1) out.push('...');
    out.push(total);
    return out;
  }

  function go(n) {
    const next = Math.min(Math.max(1, n), total);
    if (next === current) return;
    current = next;
    render();
    onChange?.(current);
  }

  function render() {
    const prev = el('button', {
      class: 'page-btn', type: 'button', 'aria-label': '上一页',
      disabled: current === 1 || null,
      onclick: () => go(current - 1),
    }, ic('chevron-left'));

    const next = el('button', {
      class: 'page-btn', type: 'button', 'aria-label': '下一页',
      disabled: current === total || null,
      onclick: () => go(current + 1),
    }, ic('chevron-right'));

    const pages = pageList(current, total).map((n) => (n === '...'
      ? el('span', { class: 'page-ellipsis', text: '…' })
      : el('button', {
        class: 'page-btn',
        type: 'button',
        'aria-current': n === current ? 'true' : null,
        text: String(n),
        onclick: () => go(n),
      })));

    const extras = [];
    if (pageSizes && pageSizes.length) {
      extras.push(el('div', { class: 'page-size' }, Select({
        options: pageSizes.map((v) => ({ value: String(v), label: `每页 ${v} 条` })),
        value: String(size),
        onChange: (v) => { size = Number(v); onSizeChange?.(size); },
      })));
    }
    if (showJump) {
      const input = el('input', {
        type: 'number', min: '1', max: String(total), 'aria-label': '跳至页码',
        onkeydown: (e) => {
          if (e.key !== 'Enter') return;
          const n = Number(input.value);
          if (Number.isFinite(n) && n > 0) go(n);
          input.value = '';
        },
      });
      extras.push(el('label', { class: 'page-jump' }, el('span', { text: '跳至' }), input, el('span', { text: '页' })));
    }

    node.replaceChildren(prev, ...pages, next, ...extras);
  }

  render();
  return node;
}

export function EmptyState({ text = '暂无数据', action }) {
  const box = el('div', { class: 'empty' },
    // 官方插画有明暗两版（白描边给深色底、灰描边给浅色底），按主题切
    el('img', { class: 'empty-art empty-art-dark', src: './assets/no-data.svg', alt: '', width: 150, height: 150 }),
    el('img', { class: 'empty-art empty-art-light', src: './assets/no-data-light.svg', alt: '', width: 150, height: 150 }),
    el('div', { class: 'empty-text', text }));
  if (action) box.append(Button({ ...action, variant: 'primary', pill: true }));
  return box;
}
