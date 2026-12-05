/* 表单组件：输入、文本域、下拉、开关、复选、单选、分段、滑块、主题色点 */

import { el, flipMenu } from '../core/dom.js';
import { ic } from '../core/icons.js';

export function Input({
  placeholder = '', value = '', icon: iconName, disabled = false, type = 'text', onInput, onEnter,
}) {
  const input = el('input', {
    class: 'input',
    type,
    value,
    placeholder,
    disabled: disabled || null,
    oninput: onInput ? () => onInput(input.value) : null,
    onkeydown: onEnter ? (e) => { if (e.key === 'Enter') onEnter(input.value); } : null,
  });
  if (!iconName) return input;
  return el('label', { class: 'field' }, ic(iconName), input);
}

export function SearchField({ placeholder = '搜索', onInput } = {}) {
  return Input({ placeholder, icon: 'search', type: 'search', onInput });
}

export function Textarea({ placeholder = '', rows = 3, value = '' }) {
  return el('textarea', { class: 'textarea', placeholder, rows, text: value });
}

/**
 * 下拉：自绘弹层（原生 <select> 的弹层没法改样式，跟整套暗色完全不是一个东西）
 *
 * 触发器跟 .input 同规格（32 高 / 透明描边 / fill 底 / 10 圆角），展开时描边染色、箭头转 180°；
 * 弹层复用 .dropdown-menu 那套玻璃料（--menu 底 + 描边 + blur + pop 动画）。
 * 键盘：↑↓ 移动高亮、Enter/Space 选中、Esc 关闭、点击外部关闭。
 */
export function Select({ options = [], value, disabled = false, onChange }) {
  let current = value ?? options[0]?.value;
  let open = false;
  let focusIndex = Math.max(0, options.findIndex((o) => o.value === current));

  const label = el('span', { class: 'select-value' });
  const trigger = el('button', {
    class: 'select-trigger',
    type: 'button',
    'aria-haspopup': 'listbox',
    'aria-expanded': 'false',
    disabled: disabled || null,
  }, label, ic('chevron-down'));

  const items = options.map((opt, i) => el('button', {
    class: 'select-option',
    type: 'button',
    role: 'option',
    'aria-selected': String(opt.value === current),
    onclick: () => { pick(i); close(); trigger.focus(); },
    onmouseenter: () => setFocus(i),
  }, el('span', { text: opt.label }), ic('check')));

  const menu = el('div', { class: 'select-menu', role: 'listbox', hidden: true }, ...items);
  const node = el('div', { class: disabled ? 'select is-disabled' : 'select' }, trigger, menu);

  function paint() {
    label.textContent = options.find((o) => o.value === current)?.label ?? '';
    items.forEach((item, i) => {
      item.setAttribute('aria-selected', String(options[i].value === current));
      item.classList.toggle('is-focus', i === focusIndex);
    });
  }

  function setFocus(i) {
    focusIndex = (i + options.length) % options.length;
    items.forEach((item, j) => item.classList.toggle('is-focus', j === focusIndex));
  }

  function pick(i) {
    current = options[i].value;
    paint();
    onChange?.(current);
  }

  function onDocDown(e) {
    if (!node.contains?.(e.target)) close();
  }

  function onKey(e) {
    if (e.key === 'Escape') { close(); trigger.focus(); return; }
    if (e.key === 'ArrowDown') { e.preventDefault(); setFocus(focusIndex + 1); }
    if (e.key === 'ArrowUp') { e.preventDefault(); setFocus(focusIndex - 1); }
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(focusIndex); close(); trigger.focus(); }
  }

  function close() {
    if (!open) return;
    open = false;
    menu.setAttribute('hidden', '');
    trigger.setAttribute('aria-expanded', 'false');
    document.removeEventListener('keydown', onKey);
    document.removeEventListener('click', onDocDown);
  }

  trigger.addEventListener('click', (e) => {
    /* 别让这次点击冒到 document，否则刚开就被外点关掉 */
    e.stopPropagation();
    if (disabled) return;
    if (open) { close(); return; }
    open = true;
    menu.removeAttribute('hidden');
    trigger.setAttribute('aria-expanded', 'true');
    flipMenu(menu, trigger);
    setFocus(Math.max(0, options.findIndex((o) => o.value === current)));
    document.addEventListener('keydown', onKey);
    setTimeout(() => document.addEventListener('click', onDocDown), 0);
  });

  paint();
  node.close = close;
  return node;
}

export function Switch({ label = '', checked = false, onChange }) {
  const input = el('input', {
    type: 'checkbox',
    checked: checked || null,
    onchange: onChange ? () => onChange(input.checked) : null,
  });
  /* 轨道里两枚装饰：开=左侧竖线，关=右侧小圆环；滑块是那颗大号圆角方块 */
  return el('label', { class: 'switch' }, input,
    el('span', { class: 'switch-track' },
      el('span', { class: 'switch-mark-on' }),
      el('span', { class: 'switch-mark-off' }),
      el('span', { class: 'switch-knob' })),
    label ? el('span', { text: label }) : null);
}

export function Checkbox({ label = '', checked = false, onChange }) {
  const input = el('input', {
    type: 'checkbox',
    checked: checked || null,
    onchange: onChange ? () => onChange(input.checked) : null,
  });
  return el('label', { class: 'checkbox' }, input, el('span', { class: 'checkbox-box' }),
    el('span', { text: label }));
}

let radioSeq = 0;

export function RadioGroup({ options = [], value, name, onChange }) {
  const group = name || `radio-${++radioSeq}`;
  const inputs = options.map((opt) => el('input', {
    type: 'radio',
    name: group,
    value: opt.value,
    checked: opt.value === value || null,
    onchange: onChange ? () => onChange(opt.value) : null,
  }));
  return el('div', { class: 'demo', style: 'gap:16px' },
    ...options.map((opt, i) => el('label', { class: 'radio' },
      inputs[i], el('span', { class: 'radio-dot' }), el('span', { text: opt.label }))));
}

export function Segmented({ options = [], value, onChange }) {
  const buttons = options.map((opt, i) => el('button', {
    class: 'segmented-item',
    type: 'button',
    'aria-pressed': String(opt.value === value),
    text: opt.label,
    onclick: () => {
      buttons.forEach((b, j) => b.setAttribute('aria-pressed', String(j === i)));
      onChange?.(opt.value);
    },
  }));
  return el('div', { class: 'segmented' }, ...buttons);
}

export function Slider({ min = 0, max = 100, value = 50, onInput }) {
  const input = el('input', {
    class: 'slider',
    type: 'range',
    min,
    max,
    value,
    oninput: onInput ? () => onInput(Number(input.value)) : null,
  });
  return input;
}

/** 强调色：和 CSS 里 [data-accent] 五套色板一一对应 */
export const ACCENTS = [
  { key: 'indigo', color: '#5d8df2', label: '靖蓝' },
  { key: 'teal', color: '#3ea98b', label: '松绿' },
  { key: 'rose', color: '#de608a', label: '玫红' },
  { key: 'amber', color: '#c99348', label: '琥珀' },
];

export function ColorDots({ value = 'indigo', onChange }) {
  const dots = ACCENTS.map((a) => el('button', {
    class: 'dot',
    type: 'button',
    title: a.label,
    'aria-label': a.label,
    'aria-pressed': String(a.key === value),
    style: `--dot-color:${a.color}`,
    onclick: () => {
      dots.forEach((d, i) => d.setAttribute('aria-pressed', String(ACCENTS[i].key === a.key)));
      onChange?.(a.key);
    },
  }));
  return el('div', { class: 'dots' }, ...dots);
}

/** 表单行：标签 + 控件 + 说明，竖向排列 */
export function FormRow({ label, hint, control }) {
  return el('div', { class: 'form-row' },
    label ? el('span', { class: 'form-label', text: label }) : null,
    control,
    hint ? el('span', { class: 'form-hint', text: hint }) : null);
}
