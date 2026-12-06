/* 应用装配：侧栏 + 顶栏 + 内容区 + 悬浮操作条 + Toast / Modal */

import { el, append, clear } from './core/dom.js';
import { ic } from './core/icons.js';
import { createToast, createModal, createDrawer, Alert } from './ui/feedback.js';
import { createSidebar, createTopbar, createDock } from './ui/shell.js';
import { MenuCard } from './ui/nav.js';
import { Input, FormRow, Segmented, Select, Switch, Slider, ColorDots } from './ui/form.js';
import { Button } from './ui/atoms.js';
import { createViews } from './views.js';
import { connectHost, DEMO_DIR } from './host-bridge.js';

/* 平铺的导航项：不分组的同权 Tab，间距一致，折叠时不会有分组标题参与布局 */
const ITEMS = [
  { key: 'overview', label: '概览', icon: 'home' },
  { key: 'basic', label: '基础', icon: 'star' },
  { key: 'form', label: '表单', icon: 'edit' },
  { key: 'data', label: '数据展示', icon: 'table' },
  { key: 'feedback', label: '反馈', icon: 'bell' },
  { key: 'nav', label: '导航', icon: 'globe' },
  { key: 'layout', label: '布局', icon: 'layout' },
  { key: 'icons', label: '图标', icon: 'image' },
  { key: 'host', label: '宿主能力', icon: 'link' },
];

const ALL_ITEMS = ITEMS;
const DEFAULT_ROUTE = 'overview';
const ACCENT_KEY = 'fncomponent.accent';
const THEME_KEY = 'fncomponent.theme';

const toast = createToast();
const modal = createModal();
const readStore = (key, fallback) => {
  try { return localStorage.getItem(key) || fallback; } catch (e) { return fallback; }
};
const writeStore = (key, value) => {
  try { localStorage.setItem(key, value); } catch (e) { /* 沙箱里写不了就只留内存 */ }
};

/* 内存里再存一份：localStorage 不可用时（无痕/沙箱 iframe）切换也不会卡死 */
let accentState = null;
let themeState = null;

const ACCENT_KEYS = ['indigo', 'teal', 'rose', 'amber'];
/* 老版本存过 violet，色板删了之后要落回默认色，否则会得到一个没有变量的空强调色 */
const normalizeAccent = (key) => (ACCENT_KEYS.includes(key) ? key : 'indigo');
const getAccent = () => (accentState ||= normalizeAccent(readStore(ACCENT_KEY, 'indigo')));
const getTheme = () => (themeState ||= readStore(THEME_KEY, 'dark'));

function applyAccent(key) {
  accentState = key;
  document.documentElement.setAttribute('data-accent', key);
  writeStore(ACCENT_KEY, key);
}

function applyTheme(key) {
  themeState = key;
  document.documentElement.setAttribute('data-theme', key);
  writeStore(THEME_KEY, key);
}

function boot() {
  const sidebarHost = document.querySelector('[data-slot=sidebar]');
  const topbarHost = document.querySelector('[data-slot=topbar]');
  const main = document.querySelector('.content');
  const dockLayer = document.querySelector('[data-slot=dock]');

  applyAccent(getAccent());
  applyTheme(getTheme());

  const nav = createSidebar({
    brand: 'fnOS组件库',
    items: ITEMS,
    onSelect: (key) => { setNav(false); if (location.hash !== '#' + key) location.hash = key; },
  });
  sidebarHost.replaceWith(nav.node);

  const topbar = createTopbar({
    placeholder: '搜索组件、页面或图标',
    onInput: (value) => { if (value) toast('搜索：' + value); },
    actions: [
      { icon: 'bell', label: '通知', onClick: () => toast('没有新通知') },
      { icon: 'settings', label: '快捷设置', onClick: () => openQuickSettings() },
    ],
  });
  topbarHost.replaceWith(topbar.node);

  /* 明暗切换：图标跟着当前主题走，pointer 上一直显示「要切到哪一边」 */
  const themeBtn = el('button', {
    class: 'round-btn', type: 'button', 'aria-label': '切换明暗主题', title: '切换明暗主题',
  });
  const paintThemeBtn = () => {
    const next = getTheme() === 'dark' ? 'light' : 'dark';
    themeBtn.replaceChildren(ic(next === 'dark' ? 'moon' : 'sun'));
    themeBtn.setAttribute('aria-label', next === 'dark' ? '切到深色' : '切到浅色');
  };
  themeBtn.addEventListener('click', () => {
    setTheme(getTheme() === 'dark' ? 'light' : 'dark');
  });
  paintThemeBtn();
  topbar.node.append(themeBtn);

  /* 手机端：侧栏变抽屉，顶栏最左那颗钮开合；遮罩点一下关。
     图标是内联的——icons.js 由 tools/fetch_icons.py 生成，加一条进去会被下次生成冲掉。 */
  const navScrim = el('div', { class: 'nav-scrim', onclick: () => setNav(false) });
  document.body.append(navScrim);

  const menuBtn = el('button', {
    class: 'round-btn topbar-menu',
    type: 'button',
    'aria-label': '打开导航',
    'aria-expanded': 'false',
    html: '<span class="icon"><svg viewBox="0 0 24 24" aria-hidden="true">'
      + '<path d="M3 6h18M3 12h18M3 18h18"/></svg></span>',
    onclick: () => setNav(!document.body.classList.contains('is-nav-open')),
  });
  topbar.node.prepend(menuBtn);

  function setNav(open) {
    document.body.classList.toggle('is-nav-open', open);
    menuBtn.setAttribute('aria-expanded', String(open));
    menuBtn.setAttribute('aria-label', open ? '关闭导航' : '打开导航');
  }

  /* 头像钮 + 用户菜单：官方顶栏那颗「K」，点开是头像 + 名字 + 角色徽标 + 退出登录 */
  const userPop = MenuCard({
    user: { initial: 'K', name: 'kafka', role: '管理员', sub: 'fnOS' },
    items: [
      { icon: 'user', label: '个人设置', onClick: () => { closeUserPop(); go('form'); } },
      { icon: 'settings', label: '快捷设置', onClick: () => { closeUserPop(); openQuickSettings(); } },
      '-',
      { icon: 'arrow-right', label: '退出登录', onClick: () => { closeUserPop(); toast('已退出登录'); } },
    ],
  });
  userPop.classList.add('user-pop');
  document.body.append(userPop);

  const userBtn = el('button', {
    class: 'round-btn is-avatar',
    type: 'button',
    'aria-label': '账户',
    'aria-haspopup': 'menu',
    onclick: (e) => {
      e.stopPropagation();
      userPop.classList.toggle('is-open');
      userBtn.setAttribute('aria-expanded', String(userPop.classList.contains('is-open')));
    },
  }, el('span', { text: 'K' }));
  topbar.node.append(userBtn);

  function closeUserPop() {
    userPop.classList.remove('is-open');
    userBtn.setAttribute('aria-expanded', 'false');
  }
  document.addEventListener('click', (e) => { if (!userPop.contains(e.target)) closeUserPop(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { closeUserPop(); setNav(false); } });

  /* 悬浮任务条：只有 layout 页用，其他页隐藏 */
  const dock = createDock({
    title: '正在导入 128 个文件',
    sub: '剩余约 40 秒',
    glyph: 'upload',
    progress: 62,
    note: '62%',
    right: '80/128',
    onMain: () => toast('暂停 / 继续'),
  });
  dockLayer.append(dock.node);

  /* 快捷设置面板：就是飞牛音乐那个播放列表面板的位置和动效，内容换成通用设置项。
     每次打开时重建内容，主题/强调色才是当下状态。 */
  const drawer = createDrawer(document.body, {
    title: '快捷设置',
    desc: '外观、语言与通知，改完即时生效',
    footer: [
      Button({ label: '完成', variant: 'primary', onClick: () => drawer.close() }),
    ],
  });

  const drawerRow = (label, control) => el('div', { class: 'drawer-row' },
    el('span', { class: 'drawer-row-label', text: label }), control);

  function quickSettingsNodes() {
    return [
      FormRow({
        label: '外观',
        control: Segmented({
          options: [{ label: '深色', value: 'dark' }, { label: '浅色', value: 'light' }],
          value: getTheme(),
          onChange: (key) => setTheme(key),
        }),
      }),
      FormRow({
        label: '强调色',
        control: ColorDots({ value: getAccent(), onChange: (key) => setAccent(key) }),
      }),
      FormRow({
        label: '界面语言',
        control: Select({
          options: [{ label: '简体中文', value: 'zh' }, { label: 'English', value: 'en' }],
          value: 'zh',
          onChange: (v) => toast(v === 'zh' ? '界面语言：简体中文' : 'Interface: English'),
        }),
      }),
      el('hr', { class: 'divider' }),
      drawerRow('桌面通知', Switch({ checked: true, onChange: (v) => toast(v ? '已开启桌面通知' : '已关闭桌面通知') })),
      drawerRow('自动检查更新', Switch({ checked: false, onChange: (v) => toast(v ? '已开启自动更新' : '已关闭自动更新') })),
      FormRow({
        label: '界面缩放',
        hint: '拖动即时预览，仅本机生效',
        control: Slider({ min: 80, max: 120, value: 100, onInput: (v) => toast(`缩放 ${v}%`) }),
      }),
    ];
  }

  function openQuickSettings() {
    drawer.body.replaceChildren(...quickSettingsNodes());
    drawer.open();
  }

  const views = createViews({
    toast,
    go,
    theme: getTheme,
    setTheme,
    accent: getAccent,
    setAccent: (key) => {
      applyAccent(key);
      toast('强调色已切换', 'ok');
      render(currentRoute());
    },
    openCreate,
    openConfirm,
    openPrompt,
    openDrawer: openQuickSettings,
  });

  let current = null;

  function setTheme(key) {
    applyTheme(key);
    paintThemeBtn();
    toast(key === 'light' ? '已切到浅色' : '已切到深色', 'ok');
    render(currentRoute());
  }

  function currentRoute() {
    const key = (location.hash || '').replace('#', '') || DEFAULT_ROUTE;
    return ALL_ITEMS.some((i) => i.key === key) ? key : DEFAULT_ROUTE;
  }

  function render(key) {
    current = key;
    setNav(false);
    clear(main);
    const node = views[key]();
    node.classList.add('view');
    append(main, [node]);
    main.scrollTop = 0;
    nav.setActive(key);
    document.body.classList.toggle('has-dock', key === 'layout');
    document.title = 'fnOS组件库 · ' + (ALL_ITEMS.find((i) => i.key === key)?.label || '组件库');
  }

  function go(key) {
    if (location.hash !== '#' + key) location.hash = key;
    else render(key);
  }

  /* 新建类弹窗：标题 + 一个输入框 + 取消/确定 */
  function openCreate(title, label, placeholder) {
    const field = Input({ placeholder });
    modal.show({
      title,
      body: [FormRow({ label, control: field })],
      footer: [
        Button({ label: '取消', onClick: () => modal.hide() }),
        Button({ label: '创建', variant: 'primary', pill: true, onClick: () => {
          const name = (field.value || '').trim();
          if (!name) { toast('请填写名称', 'warn'); return; }
          modal.hide();
          toast('已创建「' + name + '」', 'ok');
        } }),
      ],
    });
  }

  /* 危险操作确认：说明后果 + 主按钮是危险色 */
  function openConfirm() {
    modal.show({
      title: '删除这个项目？',
      body: [Alert({ tone: 'danger', title: '不可恢复', text: '项目下的 128 个文件会一并删除，且无法还原。' })],
      footer: [
        Button({ label: '取消', onClick: () => modal.hide() }),
        Button({ label: '删除', variant: 'danger', pill: true, onClick: () => {
          modal.hide();
          toast('已删除', 'danger');
        } }),
      ],
    });
  }

  /* 提示型弹窗：圆角图标 + 角标 + 说明 + 两个胶囊按钮（官方「授权文件夹」那种）。
   * 「授权文件夹」不是假按钮：它会连宿主、弹出系统文件管理器落到演示目录。 */
  function openPrompt() {
    const grantBtn = Button({
      label: '授权文件夹',
      variant: 'primary',
      pill: true,
      onClick: async () => {
        modal.hide();
        try {
          const inst = await connectHost();
          if (inst.isStandaloneWeb) {
            toast('不在飞牛桌面里，弹不出系统文件管理器', 'warn');
            return;
          }
          await inst.openFileManager(DEMO_DIR);
          toast('已打开系统文件管理器：' + DEMO_DIR, 'ok');
        } catch (err) {
          toast('调宿主失败：' + (err && err.message ? err.message : String(err)), 'danger');
        }
      },
    });

    modal.show({
      title: '设置文件夹访问权限',
      desc: '请先设置允许组件库访问的文件夹，之后再导入素材。',
      icon: 'folder',
      badge: 'warning',
      width: 420,
      footer: [
        Button({ label: '取消', onClick: () => modal.hide() }),
        grantBtn,
      ],
    });
  }

  window.addEventListener('hashchange', () => render(currentRoute()));
  render(currentRoute());
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
else boot();
