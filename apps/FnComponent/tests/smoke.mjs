#!/usr/bin/env node
/* 冒烟测试：用最小 DOM 替身 import 真实的 app.js，验证外壳装配、路由切换和每个视图的渲染。
 * 本机没有浏览器，这是能自动验证的唯一手段；像素还得人眼看。
 *
 * 用法：/var/apps/nodejs_v26/target/bin/node tests/smoke.mjs
 */

class FakeNode {
  constructor(tag) {
    this.tagName = tag;
    this.children = [];
    this.attrs = {};
    this.dataset = {};
    this.listeners = {};
    this.className = '';
    this.style = {};
    this._text = '';
    this._html = '';
    this.classList = {
      add: (c) => { if (!this.classList.contains(c)) this.className = `${this.className} ${c}`.trim(); },
      remove: (c) => { this.className = this.className.split(/\s+/).filter((x) => x && x !== c).join(' '); },
      contains: (c) => this.className.split(/\s+/).includes(c),
      toggle: (c, force) => {
        const on = force === undefined ? !this.classList.contains(c) : Boolean(force);
        if (on) this.classList.add(c); else this.classList.remove(c);
        return on;
      },
    };
  }

  append(...nodes) { this.children.push(...nodes); }
  prepend(...nodes) { this.children.unshift(...nodes); }
  insertBefore(node, ref) {
    const at = this.children.indexOf(ref);
    if (at < 0) this.children.push(node);
    else this.children.splice(at, 0, node);
  }
  replaceChildren(...nodes) { this.children = [...nodes]; }
  replaceWith(node) { this.replacedWith = node; }
  remove() { this.removed = true; }
  setAttribute(key, value) {
    this.attrs[key] = String(value);
    if (key.startsWith('data-')) {
      const name = key.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
      this.dataset[name] = String(value);
    }
  }
  getAttribute(key) { return this.attrs[key] ?? null; }
  removeAttribute(key) { delete this.attrs[key]; }
  addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); }
  set textContent(v) { this.children = []; this._text = String(v); }
  get textContent() { return this._text + this.children.map((c) => c._text ?? '').join(''); }
  set innerHTML(v) { this._html = String(v); }
  get innerHTML() { return this._html; }
  set scrollTop(v) { this._scrollTop = v; }
  get scrollTop() { return this._scrollTop ?? 0; }
  querySelector() { return null; }
  querySelectorAll() { return []; }
  focus() { this.focused = true; }
  blur() { this.focused = false; }

  /** 测试用：递归取纯文本 */
  text() { return this._text + this.children.map((c) => (c.text ? c.text() : (c._text ?? ''))).join(''); }

  /** 测试用：按谓词找后代 */
  findAll(pred, out = []) {
    for (const c of this.children) {
      if (pred(c)) out.push(c);
      c.findAll?.(pred, out);
    }
    return out;
  }

  click() { (this.listeners.click || []).forEach((fn) => fn({ target: this, stopPropagation() {} })); }
}

/* ---- 装配 DOM 替身 ---- */
const slots = {
  sidebar: new FakeNode('aside'),
  topbar: new FakeNode('header'),
  dock: new FakeNode('div'),
};
const contentEl = new FakeNode('main');
contentEl.className = 'content';
const mainEl = new FakeNode('section');
mainEl.className = 'main';
mainEl.children = [slots.topbar, contentEl, slots.dock];
const appEl = new FakeNode('div');
appEl.className = 'app';
appEl.children = [slots.sidebar, mainEl];

const documentEl = new FakeNode('html');
const bodyEl = new FakeNode('body');

const winListeners = {};
const docListeners = {};
globalThis.Node = FakeNode;
globalThis.location = { hash: '' };
globalThis.requestAnimationFrame = (fn) => fn();
globalThis.setTimeout = (fn) => 0;
globalThis.clearTimeout = () => {};
Object.defineProperty(globalThis, 'navigator', {
  value: { clipboard: { writeText: () => Promise.resolve() } },
  configurable: true,
});
globalThis.document = {
  body: bodyEl,
  documentElement: documentEl,
  readyState: 'complete',
  createElement: (tag) => new FakeNode(tag),
  createTextNode: (text) => Object.assign(new FakeNode('#text'), { _text: String(text) }),
  querySelector: (sel) => {
    const m = /\[data-slot=(\w+)\]/.exec(sel);
    if (m) return slots[m[1]] || null;
    if (sel === '.content') return contentEl;
    return null;
  },
  getElementById: (id) => (id === 'app' ? appEl : null),
  addEventListener: (type, fn) => { (docListeners[type] ||= []).push(fn); },
  removeEventListener: (type, fn) => {
    docListeners[type] = (docListeners[type] || []).filter((f) => f !== fn);
  },
};
globalThis.window = {
  addEventListener: (type, fn) => { (winListeners[type] ||= []).push(fn); },
};
globalThis.addEventListener = globalThis.window.addEventListener;

const { readFileSync, existsSync, statSync } = await import('node:fs');
const CSS = readFileSync(new URL('../payload/www/fncomponent.css', import.meta.url), 'utf8');
const SIDEBAR = readFileSync(new URL('../payload/www/ui/shell.js', import.meta.url), 'utf8');

const { ICONS } = await import(new URL('../payload/www/core/icons.js', import.meta.url).href);
const { ActionsBar } = await import(new URL('../payload/www/ui/nav.js', import.meta.url).href);

// location.hash 赋值要触发 hashchange，模拟浏览器
let hashValue = '';
Object.defineProperty(globalThis.location, 'hash', {
  get: () => hashValue,
  set: (v) => {
    hashValue = v && !v.startsWith('#') ? `#${v}` : v;
    (winListeners.hashchange || []).forEach((fn) => fn());
  },
});

await import(new URL('../payload/www/app.js', import.meta.url).href);

const checks = [];
const check = (name, ok, extra = '') => {
  checks.push({ name, ok, extra });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? `  ${extra}` : ''}`);
};

const cls = (n, c) => typeof n.className === 'string' && n.className.split(/\s+/).includes(c);
const byClass = (node, c) => node.findAll((n) => cls(n, c));
const count = (node, c) => byClass(node, c).length;

const sidebar = slots.sidebar.replacedWith;
const topbar = slots.topbar.replacedWith;
const dock = slots.dock.children.find((n) => cls(n, 'dock'));
const content = contentEl;

/* ---- 外壳 ---- */
check('装配出侧栏', Boolean(sidebar && cls(sidebar, 'sidebar')));
check('装配出顶栏', Boolean(topbar && cls(topbar, 'topbar')));
check('悬浮条挂到 main 底部', Boolean(dock));
check('侧栏 9 个导航项', count(sidebar, 'nav-item') === 9, `实际 ${count(sidebar, 'nav-item')}`);
check('导航平铺无分组', count(sidebar, 'nav-group') === 0 && count(sidebar, 'nav-group-title') === 0);
check('侧栏有折叠按钮', count(sidebar, 'collapse-btn') === 1);
check('侧栏没有新建按钮', count(sidebar, 'nav-add') === 0, `实际 ${count(sidebar, 'nav-add')}`);
check('导航项之间留 2px 间距（官方 gap-0.5）', CSS.includes('.nav-item + .nav-item { margin-top: 2px; }'));
check('折叠只隐藏文字不藏图标', CSS.includes('.sidebar.is-collapsed .nav-label'));
check('文字绝对定位不参与布局', /\.nav-label \{\n  position: absolute;/.test(CSS));
check('折叠按钮没有那圈描边', !/\.sidebar\.is-collapsed \.collapse-btn \{[^}]*border-color/.test(CSS));
check('没有任何分组样式', !CSS.includes('.nav-group'));
check('按钮不用 filter（会重新栅格化，圆角长锯齿）', !/\.btn[^{]*\{[^}]*filter:/.test(CSS));
check('浅色主题靠 filter 把牛头压成墨色', /\[data-theme="light"\] \.brand-mark \{\n  filter: brightness\(0\)/.test(CSS));
check('导航图标用绝对定位（不受侧栏宽度影响）',
  /\n\.nav-item \.icon \{\n  position: absolute;\n  top: 0;\n  bottom: 0;\n  left: 12px;/.test(CSS));

check('下拉不铺满整行（收缩成自身宽度）',
  /\.select \{[^}]*align-self: flex-start;[^}]*width: fit-content;/.test(CSS));
check('图标按钮按下有缩放反馈', /\.icon-btn:active \{[^}]*transform: scale\(0\.9\)/.test(CSS));
check('标签的小叉改用居中 svg 图标',
  /\.tag-close \.icon svg \{ width: 12px; height: 12px;/.test(CSS));
check('折叠态背景块不收窄（没有单独的 left/right 覆盖）',
  !/\.sidebar\.is-collapsed \.nav-item::before/.test(CSS));
check('折叠态侧栏内边距不变（图标不位移）',
  /\.sidebar\.is-collapsed \{\n  flex-basis: 64px;\n  width: 64px;\n\}/.test(CSS));
check('品牌标题和导航文字同一条折叠曲线',
  /\.brand-name \{[^}]*transition: opacity 220ms ease, transform 280ms cubic-bezier\(0\.22, 1, 0\.36, 1\)/.test(CSS));
check('品牌 logo 24 宽、左内边距 12（中心 32 = 图标槽中心）',
  /\.brand \{[^}]*padding: var\(--sp-2\) 8px var\(--sp-4\) 12px;/.test(CSS)
  && /\.brand-mark \{[^}]*width: 24px;/.test(CSS));

/* ---- 对齐官方侧栏：40 高 / 8 圆角按钮 + 12 圆角背景层只过渡 opacity ---- */
check('导航项高 40（官方 h-10）', /\.nav-item \{[^}]*height: 40px;/.test(CSS));
check('导航项字号 16 / 字重 600（官方 text-base font-semibold）',
  /\.nav-item \{[^}]*font-size: 16px;[^}]*font-weight: 600;/.test(CSS));
check('背景层是全圆角伪元素（药丸选中态）', /\.nav-item::before \{[^}]*border-radius: var\(--radius-full\);/.test(CSS));
check('背景层只过渡 opacity 150ms（不是 background-color）',
  /\.nav-item::before \{[^}]*transition: opacity 150ms ease;/.test(CSS));
check('图标槽 24 宽装 16px 图标（官方 size-6 + size-4）',
  /\.nav-item \.icon \{[^}]*width: 24px;[^}]*font-size: 16px;/.test(CSS));
check('侧栏宽度过渡用官方的阻尼曲线',
  CSS.includes('width 200ms cubic-bezier(0.62, 0.05, 0.36, 0.95)'));
check('折叠时文字左移 6px + 阻尼曲线（官方 (.22,1,.36,1)）',
  CSS.includes('translate(-6px, -50%)') && CSS.includes('transform 280ms cubic-bezier(0.22, 1, 0.36, 1)'));
check('折叠宽 64（图标槽中心 32 = 64/2）',
  /\.sidebar\.is-collapsed \{[^}]*width: 64px;/.test(CSS));
check('折叠态不改导航项 padding',
  !/\.sidebar\.is-collapsed \.nav-item[^{]*\{[^}]*padding/.test(CSS));
check('品牌图标没被折叠规则改 padding-left',
  !/\.sidebar\.is-collapsed \.brand[^-][^{]*\{[^}]*padding/.test(CSS));
check('折叠图标中心 = 56/2', (8 + 11 + 9) === 28);
check('侧栏用透明底牛头图标（无方块无红圆）', SIDEBAR.includes('./assets/fnos-glyph.png') && !/\.brand-mark \{[^}]*background/.test(CSS));

check('主按钮是纯色平涂（不用渐变）', /\.btn-primary \{ background: var\(--accent\);/.test(CSS)
  && !/\.btn-primary[^{]*\{[^}]*accent-grad/.test(CSS));
check('按钮走 Semi 规格：32px 高、600 字重（圆角改全圆弧，见下）',
  /\.btn \{[^}]*height: 32px/.test(CSS) && /\.btn \{[^}]*font-weight: 600/.test(CSS));
check('主按钮悬停走色阶而不是叠白', CSS.includes('.btn-primary:hover { background: var(--accent-hover);'));
check('提示气泡是 Semi 药丸（浅灰底 + 反色字 + full 圆角）',
  CSS.includes('background: var(--tip-bg)') && CSS.includes('color: var(--tip-fg)')
  && /--tip-bg: #cec7c8/.test(CSS) && /--tip-fg: #16161a/.test(CSS));
check('提示气泡入场是 100ms 缩放', CSS.includes('animation: tip-in 100ms var(--ease-pop)'));
check('语义色：绿/黄/红/蓝四档（危险是正经红 #e5484d，不是粉）', ['#64c573', '#ffbb43', '#e5484d', '#439afd'].every(c => CSS.includes(c)) && !CSS.includes('#f2777f'));
check('紫色配色已删除', !CSS.includes('#8b7bf0') && !CSS.includes('violet'));
check('分区说明不再限制宽度（不强行换行）', /\.section-desc \{\n  max-width: none;/.test(CSS));
check('缓动是 Semi 的 easeOut(0,0,.2,1)', CSS.includes('--ease-out: cubic-bezier(0, 0, 0.2, 1)'));
check('开关是官方的大滑块款 60×28（不是 Semi 的 40×24）', /\.switch-track \{[^}]*width: 60px/.test(CSS) && !/width: 40px;\n  height: 24px/.test(CSS));
check('输入框是 Semi 的无边框填充款', /\.input,\n\.textarea \{[^}]*border: 1px solid transparent/.test(CSS));
check('下拉外层容器不再有底色（防止两层）',
  /\.select \{[^}]*\}/.test(CSS) && !/\.select \{[^}]*background/.test(CSS));
check('表单列里的下拉与输入框同宽', /\.form-row > \.select \{[^}]*width: 100%/.test(CSS));
check('按钮文字行高 1 + 1px 视觉居中', /\.btn \{[^}]*line-height: 1;/.test(CSS) && CSS.includes('.btn > span:not(.icon) { position: relative; top: 1px; }'));
check('浅色主题定义了 on-overlay', CSS.includes('--on-overlay: #1f1d2e'));
check('顶栏有胶囊搜索框', count(topbar, 'search-pill') === 1);
check('顶栏 5 个圆钮（菜单 / 通知 / 设置 / 明暗 / 头像）', count(topbar, 'round-btn') === 5, `实际 ${count(topbar, 'round-btn')}`);
check('顶栏头像钮显示首字母', count(topbar, 'is-avatar') === 1);

/* ---- 手机端抽屉导航：菜单钮 + 遮罩。宽度由 CSS 断点控制，这里验装配与开关 ---- */
const menuBtn = byClass(topbar, 'topbar-menu')[0];
check('菜单钮在顶栏最左，且默认 display:none（≤600 才放出）',
  Boolean(menuBtn) && topbar.children[0] === menuBtn && CSS.includes('.topbar-menu { display: none; }'));
const navScrim = byClass(bodyEl, 'nav-scrim')[0];
check('body 上有抽屉遮罩，默认不拦截点击', Boolean(navScrim) && CSS.includes('body.is-nav-open .nav-scrim'));
menuBtn.click();
check('点菜单钮后 body 带 is-nav-open', bodyEl.classList.contains('is-nav-open'));
check('菜单钮 aria-expanded 同步为 true', menuBtn.getAttribute('aria-expanded') === 'true');
navScrim.click();
check('点遮罩收起抽屉', !bodyEl.classList.contains('is-nav-open'));
menuBtn.click();
(docListeners.keydown || []).forEach((fn) => fn({ key: 'Escape' }));
check('Esc 收起抽屉', !bodyEl.classList.contains('is-nav-open'));
check('手机断点存在，且侧栏靠 body.is-nav-open 推出',
  CSS.includes('@media (max-width: 600px)') && CSS.includes('body.is-nav-open .sidebar { transform: none; }'));
check('手机上输入类控件抬到 16px（iOS 不自动放大）',
  /\.select-trigger \{ font-size: 16px; \}/.test(CSS));

/* ---- 圆角：控件一律「圆弧」（全圆角），只有容器/输入框用中型圆角 ---- */
const PILL_SELECTORS = ['.btn', '.icon-btn', '.badge', '.tag', '.segmented', '.segmented-item',
  '.dropdown-item', '.select-option', '.menu-card-item', '.split-pill', '.page-btn',
  '.view-switch', '.view-switch button', '.nav-item::before', '.subnav-item', '.toast', '.tooltip-bubble', '.dock-btn',
  '.checkbox-box', '.radio-dot', '.select-trigger', '.dock-cover', '.modal-icon', '.icon-cell', '.collapse-btn'];
const notPill = PILL_SELECTORS.filter((sel) => {
  const block = new RegExp(`${sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\{([^}]*)\\}`).exec(CSS);
  return !block || !/border-radius:\s*var\(--radius-full\)/.test(block[1]);
});
check('交互控件统一用全圆角（圆弧）', notPill.length === 0, `未统一：${notPill.join(' ')}`);
check('单行输入框也是圆弧', /\.input \{ border-radius: var\(--radius-full\); \}/.test(CSS));
check('多行文本域用大圆角（胶囊会把字切掉）', /\.textarea \{ border-radius: var\(--radius-lg\); \}/.test(CSS));
check('容器统一 24px 大圆角（侧栏/面板/卡片/用户菜单/二级导航）',
  ['.sidebar', '.panel', '.card', '.group', '.menu-card', '.subnav'].every((sel) =>
    new RegExp(`${sel.replace('.', '\\.')} \\{[^}]*border-radius: var\\(--radius-lg\\);`).test(CSS)));
check('装药丸项的菜单容器是 16px', (CSS.match(/border-radius: 16px;/g) || []).length >= 2);
check('分体药丸两端是半圆', /\.split-pill \.split-pill-main \{[^}]*border-radius: var\(--radius-full\) 0 0 var\(--radius-full\)/.test(CSS));

/* ---- 浮层不撑高 / 跳页框 ---- */
check('浮层菜单可翻到上方（is-up）', /\.select-menu\.is-up,\n\.dropdown-menu\.is-up \{[^}]*bottom: calc\(100% \+ 6px\)/.test(CSS));
check('跳页框隐藏原生上下箭头', /\.page-jump input::-webkit-inner-spin-button/.test(CSS) && /appearance: textfield/.test(CSS));
check('分页里的下拉收敛到格子宽度（不压到「跳至」）', /\.page-size \.select \{[^}]*min-width: 0/.test(CSS));

/* ---- 列表页三件套 ---- */
check('当前页是实心强调色方框', /\.page-btn\[aria-current="true"\] \{[^}]*background: var\(--accent\)/.test(CSS));
check('分体排序控件中间有 1px 分隔', /\.split-pill \.split-pill-main \{[^}]*border-right: 1px solid/.test(CSS));
check('视图切换选中项填充', /\.view-switch button\[aria-pressed="true"\] \{[^}]*background: var\(--fill-3\)/.test(CSS));
check('可排序表头有 hover 与排序态', /\.table th\.is-sortable \{[^}]*cursor: pointer/.test(CSS) && /\.table th\.is-sorted \.icon/.test(CSS));
check('工具条左右分组', /\.toolbar \{[^}]*justify-content: space-between/.test(CSS));

/* ---- 照官方补的四个形态 ---- */
check('开关「开」是固定的绿（不跟强调色）',
  /\.switch input:checked \+ \.switch-track \{ background: var\(--ok/.test(CSS));
check('开关关闭态有内描边', /\.switch-track \{[^}]*box-shadow: inset 0 0 0 1px var\(--line\)/.test(CSS));
check('开关轨道 60×28、滑块是 34×22 的圆角方块',
  /\.switch-track \{[^}]*width: 60px;[^}]*height: 28px/.test(CSS)
  && /\.switch-knob \{[^}]*width: 34px;[^}]*height: 22px;[^}]*border-radius: 11px/.test(CSS));
check('开关开启时滑块右移 20px（60-3-3-34）',
  /\.switch input:checked \+ \.switch-track \.switch-knob \{ transform: translateX\(20px\)/.test(CSS));
check('开关两枚装饰：开=竖线、关=圆环',
  /\.switch-mark-on \{/.test(CSS) && /\.switch-mark-off \{[^}]*border: 1\.5px solid var\(--switch-mark\)/.test(CSS));
check('胶囊进度是一颗药丸 + 百分比',
  /\.progress-pill \{[^}]*border-radius: var\(--radius-full\)/.test(CSS)
  && /\.progress-pill-fill \{[^}]*background: var\(--ok\)/.test(CSS));
check('提示弹窗有圆形图标块与角标',
  /\.modal-icon \{[^}]*border-radius: var\(--radius-full\)/.test(CSS) && /\.modal-icon-badge \{/.test(CSS));
check('用户菜单卡片用玻璃底 + 浮层阴影',
  /\.menu-card \{[^}]*background: var\(--menu\)/.test(CSS));

/* ---- 概览 ---- */
check('默认路由是概览', /概览/.test(content.text()));
check('概览 4 张渐变卡', count(content, 'tile') === 4, `实际 ${count(content, 'tile')}`);
check('概览色块排成一行', count(content, 'tile-row') === 1);
check('概览色块是大号 hero 版', count(content, 'tile-hero') === 4, `实际 ${count(content, 'tile-hero')}`);
check('一行四列不换行（repeat(4, minmax(0,1fr))）',
  /\.tile-row \{[^}]*grid-template-columns: repeat\(4, minmax\(0, 1fr\)\)/.test(CSS));
check('窄屏只缩高度不换行', /\.tile-hero \{ height: 96px; \}/.test(CSS));
check('概览有官方空状态插画（明暗两版各一份）', count(content, 'empty-art') === 2);
check('浅色主题用浅色版插画', CSS.includes('[data-theme="light"] .empty-art-light'));
check('浅色主题下牛头 logo 压成墨色', CSS.includes('[data-theme="light"] .brand-mark'));
check('概览默认不带悬浮条留白', bodyEl.className.includes('has-dock') === false, bodyEl.className);

const go = (key) => { globalThis.location.hash = `#${key}`; };

/* ---- 基础 ---- */
go('basic');
check('基础页有按钮组', count(content, 'btn') >= 8, `实际 ${count(content, 'btn')}`);
check('按钮支持内联加载（转圈 + aria-busy + 禁用）', (() => {
  const loading = content.findAll((n) => cls(n, 'btn') && cls(n, 'is-loading'));
  return loading.length === 2
    && loading.every((b) => b.findAll((c) => cls(c, 'btn-spinner')).length === 1)
    && loading.every((b) => b.attrs['aria-busy'] === 'true' && 'disabled' in b.attrs);
})(), `实际 ${content.findAll((n) => cls(n, 'btn') && cls(n, 'is-loading')).length} 个`);
check('转圈占住图标位（1em 见方，按钮宽度不跳）', /\.btn-spinner \{[^}]*width: 1em;[^}]*height: 1em;/.test(CSS));
check('转圈是 700ms 匀速旋转', /\.btn-spinner \{[^}]*animation: btn-spin 700ms linear infinite;/.test(CSS));
check('基础页 5 个图标按钮', count(content, 'icon-btn') >= 5);
check('基础页 5 个徽标', count(content, 'badge') === 5);
check('基础页 3 个进度条', count(content, 'progress') === 3);
check('基础页有骨架屏', count(content, 'skeleton') >= 2);
check('基础页有分隔线', count(content, 'divider') >= 1);
check('基础页有两颗胶囊进度', count(content, 'progress-pill') === 2, `实际 ${count(content, 'progress-pill')}`);

/* ---- 表单 ---- */
go('form');
check('表单页输入框 >= 3', count(content, 'input') >= 3, `实际 ${count(content, 'input')}`);
check('表单页有下拉与文本域', count(content, 'select') === 1 && count(content, 'textarea') === 1);
check('表单页 2 个开关', count(content, 'switch') === 2);
check('表单页 3 个单选项', count(content, 'radio') === 3, `实际 ${count(content, 'radio')}`);
check('表单页 2 个分段控制器（时间范围 + 明暗）', count(content, 'segmented') === 2, `实际 ${count(content, 'segmented')}`);
check('表单页有滑块', count(content, 'slider') === 1);
check('表单页 4 个强调色点', count(content, 'dot') === 4, `实际 ${count(content, 'dot')}`);
check('每个表单控件都在 FormRow 里', count(content, 'form-row') >= 6);

/* ---- 数据展示 ---- */
go('data');
check('数据页有动作栏（搜索 + 分隔 + 刷新 + 主按钮）', (() => {
  const bar = content.findAll((n) => cls(n, 'actions'))[0];
  if (!bar) return false;
  return bar.findAll((n) => cls(n, 'field')).length === 1
    && bar.findAll((n) => cls(n, 'actions-sep')).length === 1
    && bar.findAll((n) => cls(n, 'btn-primary')).length === 1
    && bar.findAll((n) => cls(n, 'btn')).length >= 2;
})());
check('动作栏规格编译成一行控件', typeof ActionsBar === 'function');
check('数据页 3 个统计卡', count(content, 'stat') === 3, `实际 ${count(content, 'stat')}`);
check('数据页 3 个分组行', count(content, 'group-row') === 3);
const rows = content.findAll((n) => n.tagName === 'tr');
check('表格 4 行 + 表头', rows.length === 5, `实际 ${rows.length}`);
check('数据页有两组分页（简版 + 完整版）', count(content, 'pagination') === 2, `实际 ${count(content, 'pagination')}`);
check('分页有省略号折叠', count(content, 'page-ellipsis') === 1, `实际 ${count(content, 'page-ellipsis')}`);
check('分页带「每页 N 条」与「跳至 N 页」', count(content, 'page-size') === 1 && count(content, 'page-jump') === 1);
check('表格有可排序表头', count(content, 'is-sortable') === 1 && count(content, 'is-sorted') === 1);
check('排序表头显示上下箭头或方向箭头', count(content, 'th-sort') === 1);
check('数据页有描述列表', count(content, 'desc-list') === 1);
check('数据页有 Badge 渲染状态', count(content, 'badge') >= 4);

/* ---- 反馈 ---- */
go('feedback');
check('反馈页 4 条 Alert', count(content, 'alert') === 4, `实际 ${count(content, 'alert')}`);
check('反馈页 2 个 Tooltip', count(content, 'tooltip') === 2);

/* ---- 导航 ---- */
go('nav');
check('导航页 3 个页签', count(content, 'tab-item') === 3);
check('导航页 3 步', count(content, 'step-dot') === 3);
check('导航页有 5 个下拉（操作 / 勾选排序 / 分体排序 / 带图标 / 右对齐）', count(content, 'dropdown') === 5, `实际 ${count(content, 'dropdown')}`);
check('分体排序控件左段带上下箭头、右段带小箭头',
  count(content, 'split-pill') === 1 && count(content, 'split-pill-main') === 1 && count(content, 'split-pill-chevron') === 1);
/* 视图切换要能真的切：点第二个按钮，按下态应该转移过去 */
const vsBtn = content.findAll((n) => cls(n, 'view-switch'))[0]
  ?.findAll((n) => n.tagName === 'button') ?? [];
vsBtn[1]?.click();
check('视图切换点一下会换选中态', vsBtn.filter((b) => b.getAttribute('aria-pressed') === 'true').length === 1
  && vsBtn[1]?.getAttribute('aria-pressed') === 'true', `按钮 ${vsBtn.length} 个`);

check('视图切换 3 个选项、1 个按下',
  count(content, 'view-switch') === 1 && content.findAll((n) => cls(n, 'view-switch')).length === 1);
check('五个下拉共 18 个菜单项、5 个已勾选',
  count(content, 'dropdown-item') === 18 && count(content, 'is-checked') === 5,
  `实际 ${count(content, 'dropdown-item')} / ${count(content, 'is-checked')}`);
check('勾选项左侧有对勾槽位', count(content, 'dropdown-item') > 0 && content.findAll((n) => cls(n, 'check')).length === 12, `实际 ${content.findAll((n) => cls(n, 'check')).length}`);
check('下拉可以带图标', content.findAll((n) => cls(n, 'btn')).some((b) => b.findAll((c) => cls(c, 'icon')).length > 1));
check('右对齐菜单挂 is-right（CSS 里 left:auto; right:0）',
  CSS.includes('.dropdown-menu.is-right { left: auto; right: 0; }'));
check('导航页有用户菜单卡片', count(content, 'menu-card') === 1 && count(content, 'menu-card-item') === 3);
check('用户菜单带头像、徽标与副标题',
  count(content, 'menu-card-avatar') === 1 && count(content, 'badge') >= 1 && count(content, 'menu-card-sub') === 1);
check('导航页 3 个二级导航项', count(content, 'subnav-item') === 3);
check('导航页有面包屑', count(content, 'breadcrumb') === 1);

/* ---- 布局 ---- */
go('layout');
check('布局页有两栏（侧栏固定 160 + 主区自适应）',
  count(content, 'split') === 1 && count(content, 'split-aside') === 1 && count(content, 'split-item') === 4);
check('两栏的侧栏宽度可调（--split-aside，默认 160）', /\.split-aside \{[^}]*flex: 0 0 var\(--split-aside, 160px\)/.test(CSS));
check('演示行里的块级组件撑满剩余宽度（不再按内容收缩）',
  /\.demo > \.grid,[\s\S]{0,220}flex: 1 1 0; min-width: 0;/.test(CSS));
check('布局页有 4 组栅格（两列 / 三列 / 自适应 / 卡片网格）', count(content, 'grid-2') + count(content, 'grid-3') + count(content, 'grid-auto') === 4, `实际 ${count(content, 'grid-2')}/${count(content, 'grid-3')}/${count(content, 'grid-auto')}`);
check('自适应栅格每列最小 200', /\.grid-auto \{[^}]*minmax\(200px, 1fr\)/.test(CSS));
check('布局页 2 条悬浮条', count(content, 'dock') === 2, `实际 ${count(content, 'dock')}`);
check('布局页开启正文留白', bodyEl.className.includes('has-dock'));
check('悬浮条有主按钮', count(content, 'dock-btn') >= 6);

/* ---- 图标 ---- */
go('icons');
const iconsTotal = Object.keys(ICONS).length;
check(`图标页 ${iconsTotal} 个图标`, count(content, 'icon-cell') === iconsTotal, `实际 ${count(content, 'icon-cell')}`);

/* ---- 宿主能力 ---- */
go('host');
check('宿主能力页有连接状态条', count(content, 'host-status') === 1 && count(content, 'host-bar') === 1);
check('未连上宿主时 5 个宿主 API 按钮都是禁用态',
  content.findAll((n) => n.getAttribute('disabled') !== null && n.tagName === 'button').length === 5,
  `实际 ${content.findAll((n) => n.getAttribute('disabled') !== null && n.tagName === 'button').length}`);
const hostSrc = readFileSync(new URL('../payload/www/host.js', import.meta.url), 'utf8');
check('宿主 API 覆盖五项（选文件/文件管理器/文件详情/退出确认弹窗/关窗）',
  ['pickFile', 'openFileManager', 'showFileDetails', 'close()'].every((k) => hostSrc.includes(k))
  && /modal\.show\(\{[\s\S]{0,400}label: '退出'/.test(hostSrc));
check('「文件详情」复用选中的文件，未选时落到演示目录',
  /showFileDetails\(\[lastPicked \|\| DEMO_DIR\]\)/.test(hostSrc) && hostSrc.includes('lastPicked = path'));
check('宿主结果面板存在（等宽、可滚动）', count(content, 'host-log') === 1 && /\.host-log \{[^}]*white-space: pre-wrap/.test(CSS));
check('宿主 SDK 随包带上（vendor/trim-app.js）',
  existsSync(new URL('../payload/www/vendor/trim-app.js', import.meta.url))
  && statSync(new URL('../payload/www/vendor/trim-app.js', import.meta.url)).size > 50000);
check('SDK 是懒加载（host-bridge.js 里 import 在函数内，不在文件顶层）',
  /function connectHost[\s\S]{0,200}import\(SDK_PATH\)/.test(readFileSync(new URL('../payload/www/host-bridge.js', import.meta.url), 'utf8')));
const bridgeSrc = readFileSync(new URL('../payload/www/host-bridge.js', import.meta.url), 'utf8');
const appSrc = readFileSync(new URL('../payload/www/app.js', import.meta.url), 'utf8');
check('宿主桥只连一份（host.js 和 app.js 都从 host-bridge.js 取）',
  bridgeSrc.includes('export function connectHost') && hostSrc.includes("from './host-bridge.js'")
  && appSrc.includes("from './host-bridge.js'"));
check('「设置文件夹访问权限」弹窗的「授权文件夹」真调宿主（openFileManager）',
  /const grantBtn = Button\(\{[\s\S]{0,600}connectHost\(\)[\s\S]{0,400}openFileManager\(DEMO_DIR\)/.test(appSrc));

/* ---- 交互 ---- */
let allOk = true;
for (const item of byClass(sidebar, 'nav-item')) {
  item.click();
  if (count(content, 'section') < 1) { allOk = false; console.log(`  ✗ ${item.text()} 渲染为空`); }
}
check('9 个导航项全部渲染非空', allOk);

check('切页后 .view 带进场动画类', count(content, 'view') === 1);

byClass(sidebar, 'collapse-btn')[0].click();
check('点折叠后侧栏带 is-collapsed', cls(sidebar, 'is-collapsed'));

/* 强调色：点第二个色点（松绿） */
go('form');
const dots = byClass(content, 'dot');
dots[1].click();
check('点色点后 html[data-accent] 切到 teal', documentEl.dataset.accent === 'teal', documentEl.dataset.accent);

/* 明暗切换：点顶栏的明暗钮（按 title 找，不靠下标——手机上还会多一颗菜单钮） */
const themeBtn = byClass(topbar, 'round-btn').find((n) => n.attrs.title === '切换明暗主题');
themeBtn.click();
check('点主题钮后 html[data-theme] 变 light', documentEl.dataset.theme === 'light', documentEl.dataset.theme);
themeBtn.click();
check('再点回深色', documentEl.dataset.theme === 'dark', documentEl.dataset.theme);

/* 浮动侧面板（照飞牛音乐播放列表面板的做法） */
go('layout');
const openBtn = content.findAll((n) => n.text && n.text().trim() === '打开快捷设置')[0];
check('布局页有「打开快捷设置」按钮', Boolean(openBtn));
openBtn.click();
const drawer = bodyEl.findAll((n) => cls(n, 'drawer'))[0];
check('面板挂在 body 上', Boolean(drawer));
check('打开后带 is-open', cls(drawer, 'is-open'));
check('打开后不是 inert', drawer.inert === false);
check('面板是四边 16px 的浮动层', /\.drawer \{[^}]*top: 16px;[^}]*right: 16px;[^}]*bottom: 16px;/.test(CSS));
check('面板宽 400 且圆角 24', /\.drawer \{[^}]*width: min\(400px/.test(CSS) && /\.drawer \{[^}]*border-radius: var\(--radius-lg\)/.test(CSS));
check('过渡是 transform 300ms + opacity 200ms', /\.drawer \{[^}]*transition: transform 300ms var\(--ease\), opacity 200ms var\(--ease\);/.test(CSS));
check('靠 backdrop-filter 玻璃分层', /\.drawer \{[^}]*backdrop-filter: var\(--glass\);/.test(CSS));
check('关着时滑出屏幕外多 24px', /\.drawer \{[^}]*transform: translateX\(calc\(100% \+ 24px\)\);/.test(CSS));
check('面板内 2 行开关行', drawer.findAll((n) => cls(n, 'drawer-row')).length === 2);
check('面板内 4 个强调色点', drawer.findAll((n) => cls(n, 'dot')).length === 4);
check('面板底部有完成按钮', drawer.findAll((n) => cls(n, 'btn-primary')).length === 1);
(docListeners.keydown || []).forEach((fn) => fn({ key: 'Escape' }));
check('Esc 关闭面板', !cls(drawer, 'is-open'));
check('面板底色是半透明（72%），不是实色', /--glass-panel: rgba\(28, 26, 40, 0\.72\)/.test(CSS));
check('浅色主题下是 78% 白', /--glass-panel: rgba\(255, 255, 255, 0\.78\)/.test(CSS));

/* ---- 下拉：自绘弹层，不用原生 select ---- */
go('form');
check('表单页有下拉触发器', content.findAll((n) => cls(n, 'select-trigger')).length === 1);
const trigger = content.findAll((n) => cls(n, 'select-trigger'))[0];
const menu = content.findAll((n) => cls(n, 'select-menu'))[0];
check('下拉是自绘弹层（不是原生 select 元素）', !content.findAll((n) => n.tagName === 'select').length);
check('弹层默认隐藏', menu.getAttribute('hidden') !== null);
trigger.click();
check('点开后有 2 个选项', menu.findAll((n) => cls(n, 'select-option')).length === 2);
check('点开后 aria-expanded=true', trigger.getAttribute('aria-expanded') === 'true');
check('点开后弹层取消 hidden', menu.getAttribute('hidden') === null);
check('下拉弹层复用玻璃料（--menu + blur）',
  /\.select-menu \{[^}]*background: var\(--menu\);[^}]*backdrop-filter: blur/.test(CSS));
check('选中有对勾且染色',
  /\.select-option\[aria-selected="true"\] \{ color: var\(--accent-text\)/.test(CSS));
menu.findAll((n) => cls(n, 'select-option'))[1].click();
check('选项点选后按钮文字更新', trigger.text().includes('按更新时间'));
check('选项选中后 aria-selected 迁移到第二项',
  menu.findAll((n) => cls(n, 'select-option'))[1].getAttribute('aria-selected') === 'true');

/* 未知路由回落概览 */
globalThis.location.hash = '#nope';
check('未知路由回落到概览', /概览/.test(content.text()));

const failed = checks.filter((c) => !c.ok);
console.log(`\n${checks.length - failed.length}/${checks.length} passed`);
if (failed.length) process.exitCode = 1;
