/* 基础组件：按钮、徽标、标签、头像、分割线、加载、骨架、进度条 */

import { el } from '../core/dom.js';
import { ic } from '../core/icons.js';

const VARIANTS = ['primary', 'danger', 'ghost'];
const SIZES = ['sm', 'lg'];

export function Button({
  label, icon: iconName, variant = 'default', size, onClick, disabled = false,
  block = false, pill = false, title, type = 'button', loading = false,
}) {
  const cls = ['btn'];
  if (VARIANTS.includes(variant)) cls.push(`btn-${variant}`);
  if (SIZES.includes(size)) cls.push(`btn-${size}`);
  if (block) cls.push('btn-block');
  if (pill) cls.push('btn-pill');
  if (loading) cls.push('is-loading');
  return el('button', {
    class: cls.join(' '),
    type,
    title,
    disabled: disabled || loading || null,
    'aria-busy': loading ? 'true' : null,
    onclick: onClick,
  },
  // 加载时图标位换成同宽转圈，按钮宽度不跳
  loading ? el('span', { class: 'btn-spinner' }) : (iconName ? ic(iconName) : null),
  label ? el('span', { text: label }) : null);
}

export function IconButton({ icon: iconName, label, onClick }) {
  return el('button', {
    class: 'icon-btn', type: 'button', title: label, 'aria-label': label, onclick: onClick,
  }, ic(iconName));
}

export function LinkButton({ label, onClick }) {
  return el('button', { class: 'link', type: 'button', text: label, onclick: onClick });
}

export function Badge({ text, tone = 'default' }) {
  return el('span', { class: `badge badge-${tone}`, text });
}

export function Tag({ text, onClose }) {
  return el('span', { class: onClose ? 'tag tag-closable' : 'tag' },
    el('span', { text }),
    onClose ? el('button', {
      class: 'tag-close', type: 'button', 'aria-label': '移除', onclick: onClose,
    }, ic('close')) : null);
}

export function Divider() {
  return el('hr', { class: 'divider' });
}

export function Avatar({ text, size }) {
  return el('span', { class: size ? `avatar avatar-${size}` : 'avatar', text });
}

export function Spinner({ size = 18 } = {}) {
  return el('span', { class: 'spinner', style: `width:${size}px;height:${size}px` });
}

export function Skeleton({ lines = 1, width = '100%' }) {
  return el('div', { class: 'stack', style: 'gap:8px' },
    ...Array.from({ length: lines }, (_, i) =>
      el('div', {
        class: 'skeleton',
        style: `width:${i === lines - 1 && lines > 1 ? '60%' : width}`,
      })));
}

export function Progress({ value = 0, tone }) {
  const cls = tone ? `progress-bar progress-bar-${tone}` : 'progress-bar';
  return el('div', {
    class: 'progress',
    role: 'progressbar',
    'aria-valuenow': String(value),
    'aria-valuemin': '0',
    'aria-valuemax': '100',
  }, el('div', { class: cls, style: `width:${Math.max(0, Math.min(100, value))}%` }));
}

/** 胶囊进度：一条细进度 + 右侧百分比（官方播放器那种药丸外框） */
export function ProgressPill({ value = 0, tone } = {}) {
  const pct = Math.max(0, Math.min(100, value));
  return el('div', {
    class: 'progress-pill',
    role: 'progressbar',
    'aria-valuenow': String(pct),
    'aria-valuemin': '0',
    'aria-valuemax': '100',
  },
  el('span', { class: 'progress-pill-track' },
    el('span', { class: tone ? `progress-pill-fill is-${tone}` : 'progress-pill-fill', style: `width:${pct}%` })),
  el('span', { class: 'progress-pill-value', text: `${Math.round(pct)}%` }));
}
