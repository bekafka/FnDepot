/* 导航：页签、面包屑、步骤条、下拉菜单、二级导航 */

import { el, flipMenu } from '../core/dom.js';
import { ic } from '../core/icons.js';
import { Button, IconButton, LinkButton } from './atoms.js';
import { SearchField } from './form.js';

export function Tabs({ items = [], value, onChange }) {
  const buttons = items.map((item, i) => el('button', {
    class: 'tab-item',
    type: 'button',
    role: 'tab',
    'aria-selected': String(item.value === value),
    text: item.label,
    onclick: () => {
      buttons.forEach((b, j) => b.setAttribute('aria-selected', String(j === i)));
      onChange?.(item.value);
    },
  }));
  return el('div', { class: 'tabs', role: 'tablist' }, ...buttons);
}

export function Breadcrumb({ items = [] }) {
  const nodes = [];
  items.forEach((item, i) => {
    if (i > 0) nodes.push(ic('chevron-right', 'breadcrumb-sep'));
    nodes.push(item.onClick
      ? el('a', { href: 'javascript:void(0)', text: item.label, onclick: item.onClick })
      : el('span', {
        class: i === items.length - 1 ? 'breadcrumb-current' : null,
        text: item.label,
      }));
  });
  return el('nav', { class: 'breadcrumb', 'aria-label': '面包屑' }, ...nodes);
}

/** items: [{ title, desc }] */
export function Steps({ items = [], current = 1 }) {
  const nodes = [];
  items.forEach((item, i) => {
    const n = i + 1;
    const state = n === current ? 'step-active' : n < current ? 'step-done' : '';
    if (i > 0) nodes.push(el('span', { class: 'step-line' }));
    nodes.push(el('div', { class: `step ${state}`.trim() },
      el('span', { class: 'step-dot' }, n < current ? ic('check') : el('span', { text: String(n) })),
      el('div', { class: 'step-text' },
        el('div', { class: 'step-title', text: item.title || item }),
        item.desc ? el('div', { class: 'step-desc', text: item.desc }) : null)));
  });
  return el('div', { class: 'steps' }, ...nodes);
}

export function Dropdown({ label, icon: iconName, items = [], align = 'left' }) {
  const menu = el('div', {
    class: align === 'right' ? 'dropdown-menu is-right' : 'dropdown-menu',
    hidden: true,
  },
    ...items.map((item) => (item === '-'
      ? el('div', { class: 'dropdown-sep' })
      : el('button', {
        class: item.checked ? 'dropdown-item is-checked' : 'dropdown-item',
        type: 'button',
        'aria-checked': item.checked ? 'true' : null,
        onclick: () => { close(); item.onClick?.(); },
      },
      item.checkable ? el('span', { class: 'check' }, item.checked ? ic('check') : null) : null,
      item.icon ? ic(item.icon) : null,
      el('span', { text: item.label })))));
  const trigger = el('button', {
    class: 'btn',
    type: 'button',
    'aria-haspopup': 'menu',
    onclick: (e) => { e.stopPropagation(); toggle(); },
  }, iconName ? ic(iconName) : null, el('span', { text: label }), ic('chevron-down'));

  function close() { menu.hidden = true; }
  function toggle() {
    menu.hidden = !menu.hidden;
    if (menu.hidden) return;
    flipMenu(menu, trigger);
    setTimeout(() => document.addEventListener('click', close, { once: true }), 0);
  }

  return el('div', { class: 'dropdown' }, trigger, menu);
}

/**
 * 用户菜单卡片：头像 + 名称 + 角色徽标 + 副标题，分隔线下面是一串操作项
 * items 里放 '-' 就是一条分隔线
 */
export function MenuCard({ user = {}, items = [] } = {}) {
  const head = el('div', { class: 'menu-card-user' },
    el('span', { class: 'menu-card-avatar', text: user.initial || '?' }),
    el('div', {},
      el('div', { class: 'menu-card-name' },
        el('span', { text: user.name || '' }),
        user.role ? el('span', { class: 'badge', text: user.role }) : null),
      user.sub ? el('div', { class: 'menu-card-sub', text: user.sub }) : null));

  const rows = items.flatMap((item) => (item === '-'
    ? [el('div', { class: 'menu-card-sep' })]
    : [el('button', {
      class: 'menu-card-item',
      type: 'button',
      onclick: item.onClick,
    }, item.icon ? ic(item.icon) : null, el('span', { text: item.label }))]));

  return el('div', { class: 'menu-card' }, head, ...rows);
}

/**
 * 分体排序控件：左段是「当前排序字段 + 上下箭头」，右段是一个小箭头，中间 1px 分隔
 * 两段点开的是同一个菜单（官方文件管理器那种），菜单项支持 checkable
 */
export function SortTrigger({ label = '排序', items = [] } = {}) {
  const menu = el('div', { class: 'dropdown-menu', hidden: true },
    ...items.map((item) => (item === '-'
      ? el('div', { class: 'dropdown-sep' })
      : el('button', {
        class: item.checked ? 'dropdown-item is-checked' : 'dropdown-item',
        type: 'button',
        'aria-checked': item.checked ? 'true' : null,
        onclick: () => { close(); item.onClick?.(); },
      },
      item.checkable ? el('span', { class: 'check' }, item.checked ? ic('check') : null) : null,
      el('span', { text: item.label })))));

  const main = el('button', { class: 'split-pill-main', type: 'button', 'aria-haspopup': 'menu' },
    el('span', { text: label }), ic('updown'));
  const chevron = el('button', {
    class: 'split-pill-chevron', type: 'button', 'aria-haspopup': 'menu', 'aria-label': '展开排序菜单',
  }, ic('chevron-down'));

  function close() { menu.hidden = true; }
  function toggle() {
    menu.hidden = !menu.hidden;
    if (!menu.hidden) setTimeout(() => document.addEventListener('click', close, { once: true }), 0);
  }

  const pill = el('span', { class: 'split-pill' }, main, chevron);

  function close() { menu.hidden = true; }
  function toggle() {
    menu.hidden = !menu.hidden;
    if (menu.hidden) return;
    flipMenu(menu, pill);
    setTimeout(() => document.addEventListener('click', close, { once: true }), 0);
  }

  main.addEventListener('click', (e) => { e.stopPropagation(); toggle(); });
  chevron.addEventListener('click', (e) => { e.stopPropagation(); toggle(); });

  return el('div', { class: 'dropdown' }, pill, menu);
}

/** 视图切换：一排图标按钮，同时只有一个按下（列表 / 网格 / 分栏），自己维护选中态 */
export function ViewSwitch({ items = [], value, onChange } = {}) {
  let current = value ?? items[0]?.value;
  const buttons = items.map((it) => el('button', {
    type: 'button',
    title: it.label,
    'aria-label': it.label,
    'aria-pressed': String(it.value === current),
    onclick: () => {
      current = it.value;
      buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(items[i].value === current)));
      onChange?.(current);
    },
  }, ic(it.icon)));
  return el('div', { class: 'view-switch', role: 'group' }, ...buttons);
}

export function SubNav({ items = [], value, onChange }) {
  const buttons = items.map((item, i) => el('button', {
    class: 'subnav-item',
    type: 'button',
    'aria-current': item.value === value ? 'page' : null,
    onclick: () => {
      buttons.forEach((b, j) => b.setAttribute('aria-current', j === i ? 'page' : 'false'));
      onChange?.(item.value);
    },
  }, item.icon ? ic(item.icon) : null, el('span', { text: item.label })));
  return el('div', { class: 'subnav' }, ...buttons);
}


/**
 * 动作栏：把声明式的规格编译成一排控件，页头/工具条用。
 * 规格：'search' | 'refresh' | 'divider' | { type: 'primary' | 'button' | 'icon' | 'link' | 'dropdown' | 'sort', ...props }
 */
export function ActionsBar(specs = [], ctx = {}) {
  const nodes = specs.map((spec) => {
    if (!spec) return null;
    if (spec === 'search') return SearchField({ placeholder: '搜索', onInput: ctx.onSearch });
    if (spec === 'refresh') return Button({ label: '刷新', icon: 'refresh', onClick: ctx.refresh });
    if (spec === 'divider') return el('span', { class: 'actions-sep' });
    if (spec.type === 'primary') return Button({ icon: 'plus', label: '新建', ...spec, variant: 'primary', onClick: spec.onClick || ctx.onCreate });
    if (spec.type === 'icon') return IconButton(spec);
    if (spec.type === 'link') return LinkButton(spec);
    if (spec.type === 'dropdown') return Dropdown(spec);
    if (spec.type === 'sort') return SortTrigger(spec);
    return Button(spec);
  }).filter(Boolean);
  return el('div', { class: 'actions' }, ...nodes);
}
