/* 外壳：侧栏（平铺 Tab + 折叠）、顶栏（pill 搜索 + 圆钮）、底部悬浮操作条 */

import { el } from '../core/dom.js';
import { ic } from '../core/icons.js';

/**
 * items: [{ key, label, icon }]  —— 平铺，不分级
 */
export function createSidebar({ brand = 'fnOS组件库', items = [], onSelect }) {
  const node = el('aside', { class: 'sidebar' });

  const nameEl = el('span', { class: 'brand-name', text: brand });
  const brandEl = el('div', { class: 'brand' },
    el('img', { class: 'brand-mark', src: './assets/fnos-glyph.png', alt: '', width: 24, height: 24 }),
    nameEl);

  const navEl = el('div', { class: 'nav-scroll' });
  const buttons = [];

  items.forEach((item) => {
    const btn = el('button', {
      class: 'nav-item',
      type: 'button',
      'aria-current': null,
      onclick: () => {
        setActive(item.key);
        onSelect?.(item.key);
      },
    }, ic(item.icon), el('span', { class: 'nav-label', text: item.label }));
    buttons.push({ key: item.key, btn });
    navEl.append(btn);
  });

  const labelEl = el('span', { class: 'nav-label', text: '收起' });
  const collapseBtn = el('button', {
    class: 'collapse-btn', type: 'button', 'aria-label': '收起侧栏',
    onclick: () => {
      const collapsed = node.classList.toggle('is-collapsed');
      collapseBtn.setAttribute('aria-label', collapsed ? '展开侧栏' : '收起侧栏');
      labelEl.textContent = collapsed ? '展开' : '收起';
    },
  }, ic('chevron-left'), labelEl);

  node.append(brandEl, navEl, el('div', { class: 'sidebar-foot' }, collapseBtn));

  function setActive(key) {
    buttons.forEach((b) => b.btn.setAttribute('aria-current', b.key === key ? 'page' : 'false'));
  }

  return { node, setActive, setBrand: (text) => { nameEl.textContent = text; } };
}

/** 顶栏：一条 pill 搜索框 + 若干 40px 圆钮 */
export function createTopbar({ placeholder = '搜索', onInput, actions = [] } = {}) {
  const input = el('input', {
    type: 'search',
    placeholder,
    oninput: onInput ? (e) => onInput(e.target.value) : null,
  });
  const search = el('label', { class: 'search-pill' }, ic('search'), input);
  const buttons = actions.map((a) => el('button', {
    class: ['round-btn', a.accent ? 'is-accent' : '', a.avatar ? 'is-avatar' : ''].filter(Boolean).join(' '),
    type: 'button',
    title: a.label,
    'aria-label': a.label,
    onclick: a.onClick,
  }, a.avatar ? el('span', { text: a.avatar }) : ic(a.icon)));
  return { node: el('div', { class: 'topbar' }, search, ...buttons) };
}

/**
 * 底部悬浮操作条：一个任务的摘要 + 播放/暂停式主操作 + 进度 + 列表入口
 * 不绑定具体业务，传什么显示什么
 */
export function createDock({
  title = '后台任务', sub = '等待开始', glyph = 'refresh',
  progress = 0, note = '', right = '', onMain, mainIcon = 'play',
} = {}) {
  const bar = el('span', { class: 'dock-bar-fill', style: `width:${Math.max(0, Math.min(100, progress))}%` });

  const node = el('div', { class: 'dock' },
    el('span', { class: 'dock-cover' }, ic(glyph)),
    el('div', { class: 'dock-meta' },
      el('span', { class: 'dock-title', text: title }),
      el('span', { class: 'dock-sub', text: sub })),
    el('div', { class: 'dock-controls' },
      el('button', { class: 'dock-btn', type: 'button', 'aria-label': '上一个' }, ic('chevron-left')),
      el('button', {
        class: 'dock-btn is-main', type: 'button', 'aria-label': '开始',
        onclick: () => onMain?.(),
      }, ic(mainIcon)),
      el('button', { class: 'dock-btn', type: 'button', 'aria-label': '下一个' }, ic('chevron-right'))),
    el('span', { class: 'dock-note', text: note }),
    el('span', { class: 'dock-bar' }, bar),
    el('span', { class: 'dock-note', text: right }),
    el('button', { class: 'dock-btn', type: 'button', 'aria-label': '任务列表' }, ic('list')));

  return { node, setProgress: (v) => { bar.style.width = `${v}%`; } };
}
