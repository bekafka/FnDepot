/* 反馈：提示条、Toast（单例）、Modal（近黑弹窗）、Tooltip、浮动侧面板（Drawer） */

import { el } from '../core/dom.js';
import { ic } from '../core/icons.js';
import { Button } from './atoms.js';

const TONE_ICON = { info: 'info', ok: 'success', warn: 'warning', danger: 'error' };

export function Alert({ tone = 'info', title, text, closable = false }) {
  let node;
  node = el('div', { class: `alert alert-${tone}`, role: 'alert' },
    ic(TONE_ICON[tone] || 'info'),
    el('div', { class: 'alert-body' },
      title ? el('div', { class: 'alert-title', text: title }) : null,
      text ? el('div', { class: 'alert-text', text }) : null),
    closable ? el('button', {
      class: 'alert-close', type: 'button', 'aria-label': '关闭', text: '×',
      onclick: () => node.remove(),
    }) : null);
  return node;
}

/** 页面里只有一个 toast 节点，重复调用只换内容 */
export function createToast(host = document.body) {
  const node = el('div', { class: 'toast', role: 'status', 'aria-live': 'polite' });
  host.append(node);
  let timer = null;
  return function toast(message, tone = 'info', duration = 2200) {
    node.replaceChildren(ic(TONE_ICON[tone] || 'info'), el('span', { text: message }));
    node.dataset.tone = tone;
    node.classList.add('is-visible');
    clearTimeout(timer);
    timer = setTimeout(() => node.classList.remove('is-visible'), duration);
  };
}

/**
 * 弹窗：近黑底、18 圆角、内层再包一层、底部两个胶囊按钮
 * show({title, body, footer, width}) / hide()；支持点遮罩 / Esc / 右上角 × 关闭
 */
export function createModal(host = document.body) {
  let backdrop = null;

  function onKey(e) {
    if (e.key === 'Escape') hide();
  }

  function hide() {
    if (!backdrop) return;
    backdrop.classList.remove('is-open');
    const node = backdrop;
    backdrop = null;
    document.removeEventListener('keydown', onKey);
    window.setTimeout(() => node.remove(), 160);
  }

  function show({ title = '', desc = '', icon, badge, body, footer, width = 520 }) {
    hide();
    const bodyNodes = (Array.isArray(body) ? body : [body]).filter(Boolean);
    /* 传了 icon / desc 就走「图标 + 标题 + 说明」的提示型排版，关闭钮顶到右上角 */
    const hero = Boolean(icon || desc);
    const heroBlock = hero
      ? el('div', { class: 'modal-hero' },
        icon ? el('span', { class: 'modal-icon' }, ic(icon),
          badge ? el('span', { class: 'modal-icon-badge' }, ic(badge)) : null) : null,
        title ? el('div', { class: 'modal-hero-title', text: title }) : null,
        desc ? el('p', { class: 'modal-hero-desc', text: desc }) : null)
      : null;
    backdrop = el('div', {
      class: 'modal-backdrop',
      onclick: (e) => { if (e.target === backdrop) hide(); },
    }, el('div', {
      class: 'modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': title,
      style: `width:min(${width}px,100%)`,
    },
    el('div', { class: hero ? 'modal-head is-bare' : 'modal-head' },
      hero ? null : el('span', { text: title }),
      el('button', { class: 'icon-btn', type: 'button', 'aria-label': '关闭', onclick: hide }, ic('close'))),
    el('div', { class: 'modal-body' }, heroBlock, ...bodyNodes),
    footer && footer.length ? el('div', { class: 'modal-foot' }, ...footer) : null));

    host.append(backdrop);
    /* 下一帧再加 is-open，让 fade/pop 过渡真的跑起来 */
    requestAnimationFrame(() => backdrop && backdrop.classList.add('is-open'));
    document.addEventListener('keydown', onKey);
    return { hide };
  }

  return { show, hide };
}

export function Tooltip({ tip, children }) {
  return el('span', { class: 'tooltip', tabindex: '0' },
    children, el('span', { class: 'tooltip-bubble', text: tip }));
}

/**
 * 浮动侧面板：快捷设置 / 详情 / 队列都往这里塞
 *
 * 照飞牛音乐的「播放列表」面板做：四边各留 16px 的浮动玻璃面板，宽 400、圆角 24、1px 描边、
 * 不投阴影；关着的时候 translateX(calc(100% + 24px)) 滑到屏幕外（多滑 24px 让它彻底出界）。
 * 进场 transform 300ms easeInOut、退场 opacity 200ms；层级靠 backdrop-filter 的
 * 压暗 + 降饱和，所以背后内容一直看得见，不盖黑遮罩。
 * 关着的时候挂 inert，键盘和读屏都不会跑进面板里。
 */
export function createDrawer(host = document.body, { title = '面板', desc = '', footer = null } = {}) {
  let open = false;

  const body = el('div', { class: 'drawer-body' });
  const closeBtn = el('button', {
    class: 'icon-btn', type: 'button', 'aria-label': '关闭面板', onclick: () => setOpen(false),
  }, ic('close'));

  const panel = el('aside', {
    class: 'drawer', role: 'dialog', 'aria-modal': 'false', 'aria-label': title,
  },
  el('div', { class: 'drawer-head' },
    el('div', {},
      el('div', { class: 'drawer-title', text: title }),
      desc ? el('div', { class: 'drawer-desc', text: desc }) : null),
    closeBtn),
  body,
  footer ? el('div', { class: 'drawer-foot' }, ...footer) : null);

  const scrim = el('div', { class: 'drawer-scrim', onclick: () => setOpen(false) });

  const node = el('div', { class: 'drawer-host' }, scrim, panel);
  host.append(node);
  panel.inert = true;
  scrim.hidden = true;

  function onKey(e) {
    if (e.key === 'Escape') setOpen(false);
  }

  function setOpen(next) {
    if (open === next) return;
    open = next;
    scrim.hidden = !next;
    panel.inert = !next;
    panel.setAttribute('aria-hidden', String(!next));
    /* 先挂上节点再切 class，过渡才有起止两帧 */
    if (next) {
      document.addEventListener('keydown', onKey);
      requestAnimationFrame(() => panel.classList.add('is-open'));
      closeBtn.focus({ preventScroll: true });
    } else {
      document.removeEventListener('keydown', onKey);
      panel.classList.remove('is-open');
    }
  }

  return {
    node,
    body,
    open: () => setOpen(true),
    close: () => setOpen(false),
    toggle: () => setOpen(!open),
    get isOpen() { return open; },
  };
}
