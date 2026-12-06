/* 各分区视图：每个函数返回一个 DOM 节点，由 app.js 装进内容区。
 * 示例内容一律用通用业务（项目 / 成员 / 文件 / 任务），不绑定音乐。 */

import { el } from './core/dom.js';
import { ic, icon, ICONS } from './core/icons.js';
import {
  Button, IconButton, LinkButton, Badge, Tag, Divider, Avatar, Spinner, Skeleton, Progress,
  ProgressPill,
} from './ui/atoms.js';
import {
  Input, SearchField, Textarea, Select, Switch, Checkbox, RadioGroup, Segmented, Slider,
  ColorDots, FormRow,
} from './ui/form.js';
import {
  Tile, TileGrid, TileRow, Group, GroupRow, Card, Stat, DataTable, DescList, Pagination, EmptyState,
} from './ui/data.js';
import { Alert, Tooltip } from './ui/feedback.js';
import { Tabs, Breadcrumb, Steps, Dropdown, SubNav, MenuCard, SortTrigger, ViewSwitch, ActionsBar } from './ui/nav.js';
import { Section, Demo, DemoColumn, Panel, Grid, Stack, Row, Split } from './ui/demo.js';
import { HostView } from './host.js';
import { createDock } from './ui/shell.js';

/* 四张封面：同明度、同饱和方向的四个色相，放一起不打架 */
/* 四块入口色：用几层径向渐变叠出「模糊照片」的感觉，不依赖图片资源 */
const COVERS = [
  'radial-gradient(120% 95% at 8% 4%, #ffa15c 0%, rgba(255,161,92,0) 55%),'
  + ' radial-gradient(95% 85% at 88% 18%, #f2432c 0%, rgba(242,67,44,0) 62%),'
  + ' radial-gradient(110% 110% at 40% 115%, #6d1524 0%, rgba(109,21,36,0) 68%),'
  + ' linear-gradient(145deg, #d9421f 0%, #a01f28 55%, #5c1220 100%)',

  'radial-gradient(85% 80% at 52% 30%, #ffd968 0%, rgba(255,217,104,0) 62%),'
  + ' radial-gradient(100% 100% at 90% 95%, #f2691c 0%, rgba(242,105,28,0) 70%),'
  + ' linear-gradient(165deg, #ff9f28 0%, #f2721d 60%, #d64f14 100%)',

  'radial-gradient(90% 80% at 12% 8%, #2f9c58 0%, rgba(47,156,88,0) 60%),'
  + ' radial-gradient(100% 100% at 92% 92%, #0a4a2c 0%, rgba(10,74,44,0) 70%),'
  + ' linear-gradient(160deg, #18713f 0%, #145c37 55%, #0d3f28 100%)',

  'radial-gradient(100% 90% at 20% 6%, #d5d9de 0%, rgba(213,217,222,0) 62%),'
  + ' radial-gradient(105% 100% at 85% 95%, #7f8792 0%, rgba(127,135,146,0) 72%),'
  + ' linear-gradient(160deg, #c2c7cd 0%, #a3a9b2 58%, #868d97 100%)',
];

const MEMBERS = [
  { name: '陈一鸣', role: '管理员', state: 'ok', last: '2 分钟前' },
  { name: '林嘉', role: '编辑', state: 'ok', last: '1 小时前' },
  { name: '赵小然', role: '查看者', state: 'warn', last: '昨天' },
  { name: '周迟', role: '编辑', state: 'info', last: '3 天前' },
];

const STATE_TEXT = { ok: '正常', warn: '待确认', info: '只读' };

export function createViews(ctx) {
  const { toast, go } = ctx;

  /* ---------- 概览 ---------- */
  const overview = () => Section({
    title: '概览',
    desc: '这是一个通用组件库：外壳、基础控件、数据展示、反馈、导航、布局各占一个分区，样式和间距都走同一套 token。',
    children: [
      TileRow(...[
        { label: '项目看板', glyph: 'layout' },
        { label: '团队成员', glyph: 'user' },
        { label: '文件库', glyph: 'folder' },
        { label: '数据报表', glyph: 'table' },
      ].map((item, i) => Tile({
        label: item.label,
        cover: COVERS[i],
        glyph: item.glyph,
        hero: true,
        onClick: () => toast(`打开「${item.label}」`),
      }))),
      Section({
        title: '空状态',
        desc: '官方插画 + 一句说明 + 一个胶囊主按钮，缺省时用户知道下一步做什么。',
        children: [Panel({
          children: [EmptyState({
            text: '这里还没有内容，新建一个开始',
            action: { label: '新建项目', icon: 'plus', onClick: () => ctx.openCreate('新建项目', '项目名称', '例如：Q1 增长计划') },
          })],
        })],
      }),
    ],
  });

  /* ---------- 基础 ---------- */
  const basic = () => Section({
    title: '基础',
    desc: '按钮、图标按钮、徽标、标签、头像、加载与进度。全部带 hover / active / focus 三态。',
    children: [
      Demo({
        label: '按钮',
        children: [
          Button({ label: '主按钮', variant: 'primary', pill: true, onClick: () => toast('主操作') }),
          Button({ label: '次按钮', pill: true, onClick: () => toast('次操作') }),
          Button({ label: '幽灵', variant: 'ghost' }),
          Button({ label: '危险', variant: 'danger' }),
          Button({ label: '带图标', icon: 'plus', variant: 'primary' }),
          Button({ label: '小号', size: 'sm' }),
          Button({ label: '大号', size: 'lg' }),
          Button({ label: '禁用', disabled: true }),
          Button({ label: '保存中…', variant: 'primary', loading: true }),
          Button({ label: '刷新中…', icon: 'refresh', loading: true }),
        ],
      }),
      Demo({
        label: '图标按钮',
        children: ['refresh', 'download', 'upload', 'trash', 'more'].map((n) =>
          IconButton({ icon: n, label: n, onClick: () => toast(`点了 ${n}`) })),
      }),
      Demo({
        label: '文字链',
        children: [
          LinkButton({ label: '查看全部', onClick: () => go('data') }),
          LinkButton({ label: '了解详情', onClick: () => go('nav') }),
        ],
      }),
      Demo({
        label: '徽标',
        children: [
          Badge({ text: '默认' }),
          Badge({ text: '正常', tone: 'ok' }),
          Badge({ text: '待确认', tone: 'warn' }),
          Badge({ text: '已停用', tone: 'danger' }),
          Badge({ text: '只读', tone: 'info' }),
        ],
      }),
      Demo({
        label: '标签',
        children: [
          Tag({ text: '设计' }),
          Tag({ text: '前端', onClose: () => toast('移除标签') }),
          Tag({ text: '文档' }),
        ],
      }),
      Demo({
        label: '头像',
        children: [
          Avatar({ text: '陈', size: 'sm' }),
          Avatar({ text: '林' }),
          Avatar({ text: '赵', size: 'lg' }),
        ],
      }),
      Demo({
        label: '加载',
        children: [Spinner(), Spinner({ size: 24 })],
      }),
      Demo({
        label: '骨架屏',
        children: [el('div', { style: 'width:240px' }, Skeleton({ lines: 3 }))],
      }),
      Demo({
        label: '进度',
        children: [
          el('div', { style: 'width:160px' }, Progress({ value: 34 })),
          el('div', { style: 'width:160px' }, Progress({ value: 68, tone: 'ok' })),
          el('div', { style: 'width:160px' }, Progress({ value: 91, tone: 'danger' })),
        ],
      }),
      Demo({
        label: '胶囊进度',
        children: [ProgressPill({ value: 70 }), ProgressPill({ value: 34 })],
      }),
      el('div', { style: 'margin-top:24px' }, Divider()),
    ],
  });

  /* ---------- 表单 ---------- */
  const form = () => Section({
    title: '表单',
    desc: '输入类控件统一 34px 高、8px 圆角、半透明填充；聚焦时描边和光晕都取强调色。',
    children: [
      Grid({
        cols: 2,
        children: [
          FormRow({ label: '输入框', control: Input({ placeholder: '输入名称' }) }),
          FormRow({ label: '带图标', control: Input({ placeholder: '搜索文件', icon: 'search' }) }),
          FormRow({
            label: '下拉',
            control: Select({
              value: 'name',
              options: [{ value: 'name', label: '按名称排序' }, { value: 'time', label: '按更新时间' }],
            }),
          }),
          FormRow({ label: '搜索框', control: SearchField({ placeholder: '搜索成员或项目' }) }),
          FormRow({ label: '文本域', control: Textarea({ placeholder: '补充说明…' }) }),
          FormRow({ label: '禁用', control: Input({ placeholder: '只读字段', disabled: true }) }),
        ],
      }),
      Demo({
        label: '开关',
        children: [
          Switch({ label: '接收邮件通知', checked: true }),
          Switch({ label: '自动归档' }),
        ],
      }),
      Demo({
        label: '勾选',
        children: [
          Checkbox({ label: '记住这次选择', checked: true }),
          Checkbox({ label: '不再提示' }),
        ],
      }),
      Demo({
        label: '单选',
        children: [RadioGroup({
          options: [{ value: 'a', label: '所有人可见' }, { value: 'b', label: '仅团队成员' }, { value: 'c', label: '仅自己' }],
          value: 'b',
        })],
      }),
      Demo({
        label: '分段',
        children: [Segmented({
          options: [{ value: '7d', label: '7 天' }, { value: '30d', label: '30 天' }, { value: 'all', label: '全部' }],
          value: '7d',
          onChange: (v) => toast(`时间范围：${v}`),
        })],
      }),
      Demo({
        label: '滑块',
        children: [el('div', { style: 'width:220px' }, Slider({ value: 40 }))],
      }),
      Demo({
        label: '主题',
        children: [Segmented({
          options: [{ value: 'dark', label: '深色' }, { value: 'light', label: '浅色' }],
          value: ctx.theme(),
          onChange: (v) => ctx.setTheme(v),
        })],
      }),
      Demo({
        label: '强调色',
        children: [ColorDots({ value: ctx.accent(), onChange: (key) => ctx.setAccent(key) })],
      }),
    ],
  });

  /* ---------- 数据展示 ---------- */
  const data = () => Section({
    title: '数据展示',
    desc: '统计卡、设置分组、表格、描述列表、分页与空状态。表格行高 42，分组行高 64。',
    children: [
      Grid({
        cols: 3,
        children: [
          Stat({ label: '本月订单', value: '1,284', hint: '较上月 +12%', icon: 'list' }),
          Stat({ label: '待处理', value: '37', hint: '其中 5 条超时', icon: 'clock' }),
          Stat({ label: '完成率', value: '94%', hint: '目标 90%', icon: 'check' }),
        ],
      }),
      Demo({
        label: '动作栏',
        children: [ActionsBar([
          'search',
          { type: 'sort', label: '最近更新', items: [{ label: '最近更新', onClick: () => toast('最近更新') }, { label: '名称', onClick: () => toast('名称') }] },
          'divider',
          'refresh',
          { type: 'primary', label: '新建项目', onClick: () => toast('新建项目') },
        ], { onSearch: (v) => toast(`搜索：${v || '（空）'}`), refresh: () => toast('已刷新') })],
      }),
      DemoColumn({
        children: [Group(
          GroupRow({ title: '账号与安全', hint: '修改密码、两步验证', side: Button({ label: '管理', size: 'sm' }) }),
          GroupRow({ title: '通知', hint: '邮件、站内信、webhook', side: [Badge({ text: '3 个渠道', tone: 'info' })] }),
          GroupRow({ title: '存储占用', hint: '当前 128 MB / 2 GB', side: [Button({ label: '清理', size: 'sm' })] }),
        )],
      }),
      DemoColumn({
        children: [Card({
          title: '团队成员',
          icon: 'user',
          children: [DataTable({
            sort: { key: 'name', dir: 'asc' },
            onSort: (key) => toast(`按 ${key} 排序`),
            columns: [
              { key: 'name', title: '成员', sortable: true },
              { key: 'role', title: '角色' },
              {
                key: 'state',
                title: '状态',
                render: (row) => Badge({ text: STATE_TEXT[row.state], tone: row.state }),
              },
              { key: 'last', title: '最近活跃', align: 'right', width: '110px' },
            ],
            rows: MEMBERS,
          })],
        })],
      }),
      Grid({
        cols: 2,
        children: [
          Panel({
            children: [DescList([
              ['文件格式', 'PDF / DOCX / MD'],
              ['存储位置', el('span', { class: 'mono tiny', text: '/vol1/docs/2026-q1' })],
              ['最后修改', '3 小时前 · 陈一鸣'],
            ])],
          }),
          Panel({ children: [EmptyState({ text: '没有匹配的结果' })] }),
        ],
      }),
      Demo({
        label: '分页',
        children: [
          Pagination({ page: 1, total: 5, onChange: (p) => toast(`第 ${p} 页`) }),
          Pagination({
            page: 3,
            total: 154,
            pageSizes: [20, 50, 100],
            showJump: true,
            onChange: (p) => toast(`第 ${p} 页`),
            onSizeChange: (n) => toast(`每页 ${n} 条`),
          }),
        ],
      }),
    ],
  });

  /* ---------- 反馈 ---------- */
  const feedback = () => Section({
    title: '反馈',
    desc: '提示条、Toast、弹窗、悬停提示。弹窗做了淡入 + 上浮，按 Esc 或点遮罩都能关。',
    children: [
      Stack({
        children: [
          Alert({ tone: 'info', title: '提示', text: '导入过程大约需要 2 分钟，可以继续浏览其他页面。' }),
          Alert({ tone: 'ok', title: '已完成', text: '成功导入 128 条记录。' }),
          Alert({ tone: 'warn', title: '注意', text: '这个目录不在共享范围内，其他成员可能看不到。' }),
          Alert({ tone: 'danger', title: '失败', text: '连接超时，请检查网络后重试。', closable: true }),
        ],
      }),
      Demo({
        label: 'Toast',
        children: [
          Button({ label: '普通', size: 'sm', onClick: () => toast('已保存') }),
          Button({ label: '成功', size: 'sm', onClick: () => toast('导入完成', 'ok') }),
          Button({ label: '警告', size: 'sm', onClick: () => toast('目录不可写', 'warn') }),
          Button({ label: '错误', size: 'sm', onClick: () => toast('连接失败', 'danger') }),
        ],
      }),
      Demo({
        label: '弹窗',
        children: [
          Button({
            label: '新建项目', variant: 'primary', pill: true,
            onClick: () => ctx.openCreate('新建项目', '项目名称', '例如：Q1 增长计划'),
          }),
          Button({ label: '确认删除', variant: 'danger', pill: true, onClick: () => ctx.openConfirm() }),
          Button({ label: '提示弹窗', pill: true, onClick: () => ctx.openPrompt() }),
        ],
      }),
      Demo({
        label: '悬停提示',
        children: [
          Tooltip({ tip: '刷新列表', children: IconButton({ icon: 'refresh', label: '刷新' }) }),
          Tooltip({ tip: '删除后不可恢复', children: Button({ label: '删除', size: 'sm', variant: 'danger' }) }),
        ],
      }),
    ],
  });

  /* ---------- 导航 ---------- */
  const nav = () => Section({
    title: '导航',
    desc: '页签、面包屑、步骤条、下拉菜单、设置页那种左侧二级导航。',
    children: [
      DemoColumn({ children: [Tabs({
        items: [{ value: 'all', label: '全部' }, { value: 'mine', label: '我创建的' }, { value: 'shared', label: '共享给我' }],
        value: 'all',
        onChange: (v) => toast(`页签：${v}`),
      })] }),
      Demo({
        label: '面包屑',
        children: [Breadcrumb({
          items: [{ label: '工作台' }, { label: '项目' }, { label: 'Q1 增长计划' }],
        })],
      }),
      Panel({
        children: [Steps({
          current: 2,
          items: [
            { title: '填写信息', desc: '名称与描述' },
            { title: '分配成员', desc: '进行中' },
            { title: '确认创建' },
          ],
        })],
      }),
      Demo({
        label: '下拉',
        children: [Dropdown({
          label: '更多操作',
          items: [
            { label: '重命名', icon: 'edit', onClick: () => toast('重命名') },
            { label: '移动到…', icon: 'folder', onClick: () => toast('移动') },
            { label: '导出', icon: 'download', onClick: () => toast('导出') },
            '-',
            { label: '删除', icon: 'trash', onClick: () => toast('删除') },
          ],
        })],
      }),
      Demo({
        label: '排序分体控件',
        children: [SortTrigger({
          label: '更新时间',
          items: [
            { label: '更新时间', checkable: true, checked: true, onClick: () => toast('按更新时间') },
            { label: '创建时间', checkable: true, onClick: () => toast('按创建时间') },
            { label: '名称', checkable: true, onClick: () => toast('按名称') },
            '-',
            { label: '升序', checkable: true, onClick: () => toast('升序') },
            { label: '降序', checkable: true, checked: true, onClick: () => toast('降序') },
          ],
        })],
      }),
      Demo({
        label: '视图切换',
        children: [ViewSwitch({
          value: 'list',
          items: [
            { value: 'list', icon: 'list', label: '列表' },
            { value: 'grid', icon: 'grid', label: '网格' },
            { value: 'columns', icon: 'layers', label: '分栏' },
          ],
          onChange: (v) => toast(`视图：${v}`),
        })],
      }),
      Demo({
        label: '勾选菜单',
        children: [Dropdown({
          label: '排序',
          items: [
            { label: '按更新日期', checkable: true, checked: true, onClick: () => toast('按更新日期') },
            { label: '按名称', checkable: true, onClick: () => toast('按名称') },
            { label: '按创建时间', checkable: true, onClick: () => toast('按创建时间') },
            '-',
            { label: '升序', checkable: true, onClick: () => toast('升序') },
            { label: '降序', checkable: true, checked: true, onClick: () => toast('降序') },
          ],
        })],
      }),
      Demo({
        label: '带图标 / 右对齐',
        children: [
          Dropdown({
            label: '筛选',
            icon: 'filter',
            items: [
              { label: '全部项目', checkable: true, checked: true, onClick: () => toast('全部') },
              { label: '仅我参与', checkable: true, onClick: () => toast('我参与') },
            ],
          }),
          Dropdown({
            label: '导出',
            icon: 'download',
            align: 'right',
            items: [
              { label: '导出 CSV', icon: 'download', onClick: () => toast('CSV') },
              { label: '导出 PDF', icon: 'download', onClick: () => toast('PDF') },
            ],
          }),
        ],
      }),
      Demo({
        label: '用户菜单',
        children: [MenuCard({
          user: { initial: 'K', name: 'kafka', role: '管理员', sub: 'fnOS' },
          items: [
            { icon: 'user', label: '个人设置', onClick: () => toast('个人设置') },
            { icon: 'settings', label: '快捷设置', onClick: () => ctx.openDrawer() },
            '-',
            { icon: 'arrow-right', label: '退出登录', onClick: () => toast('退出登录') },
          ],
        })],
      }),
      Split({
        side: SubNav({
          items: [
            { value: 'profile', label: '个人资料', icon: 'user' },
            { value: 'appearance', label: '外观', icon: 'palette' },
            { value: 'security', label: '安全', icon: 'shield' },
          ],
          value: 'appearance',
          onChange: (v) => toast(`二级导航：${v}`),
        }),
        main: Panel({
          children: [Group(
            GroupRow({ title: '主题', hint: '深色 / 浅色 / 跟随系统', side: [Badge({ text: '深色', tone: 'info' })] }),
            GroupRow({ title: '强调色', hint: '影响按钮、选中态与图表', side: [Badge({ text: '靖蓝' })] }),
            GroupRow({ title: '紧凑模式', hint: '缩小行高，一屏多显示', side: [Switch({ checked: false })] }),
          )],
        }),
      }),
    ],
  });

  /* ---------- 布局 ---------- */
  const layout = () => Section({
    title: '布局',
    desc: '两栏、栅格、竖向堆叠与悬浮条。栅格间距 16，面板内边距 20，窄屏自动折成单列。',
    children: [
      Demo({
        label: '两栏',
        children: [Split({
          side: Panel({ children: [
            el('div', { class: 'section-title', text: '筛选' }),
            el('div', { class: 'stack' },
              ...['全部项目', '我参与的', '本周更新', '已归档'].map((t, i) =>
                el('div', { class: i === 0 ? 'split-item is-active' : 'split-item', text: t })),
            ),
          ] }),
          main: Panel({ children: [
            el('div', { class: 'section-title', text: '主区自适应' }),
            el('p', { class: 'muted tiny', text: '侧栏固定 160px，主区吃掉剩余宽度。窄屏（≤860）折成单列，侧栏铺满。' }),
          ] }),
        })],
      }),
      Demo({
        label: '栅格',
        children: [Stack({ children: [
          Grid({ cols: 2, children: [1, 2].map((n) => Panel({ children: [
            el('div', { class: 'tiny muted', text: `两列 ${n}` })] })) }),
          Grid({ cols: 3, children: [1, 2, 3].map((n) => Panel({ children: [
            el('div', { class: 'tiny muted', text: `三列 ${n}` })] })) }),
          Grid({ cols: 'auto', children: [1, 2, 3, 4].map((n) => Panel({ children: [
            el('div', { class: 'tiny muted', text: `自适应 ${n}` })] })) }),
        ] })],
      }),
      Demo({
        label: '竖向',
        children: [Stack({ children: [
          Panel({ children: [el('div', { class: 'tiny muted', text: '第一块' })] }),
          Panel({ children: [el('div', { class: 'tiny muted', text: '第二块' })] }),
          Panel({ children: [el('div', { class: 'tiny muted', text: '第三块' })] }),
        ] })],
      }),
      Demo({
        label: '卡片网格',
        children: [Grid({ cols: 'auto', children: [
          ['应用状态', '运行中', '正常', 'ok'],
          ['磁盘', '42% 已用', '注意', 'warn'],
          ['内存', '46 MB', '正常', 'ok'],
          ['网络', 'bridge', '信息', 'info'],
        ].map(([label, value, badge, tone]) => Card({
          title: label,
          children: [el('div', { class: 'stat-value', text: value })],
          footer: [Badge({ text: badge, tone })],
        })) })],
      }),
      DemoColumn({
        children: [createDock({
          title: '正在导入 128 个文件',
          sub: '剩余约 40 秒',
          glyph: 'upload',
          progress: 62,
          note: '62%',
          right: '80/128',
          onMain: () => toast('暂停 / 继续'),
        }).node],
      }),
      DemoColumn({
        children: [createDock({
          title: '同步已完成',
          sub: '2 分钟前',
          glyph: 'check',
          progress: 100,
          note: '100%',
          right: '128/128',
          mainIcon: 'refresh',
          onMain: () => toast('重新同步'),
        }).node],
      }),
      Demo({
        label: '浮动面板',
        children: [
          Button({ label: '打开快捷设置', icon: 'settings', onClick: () => ctx.openDrawer() }),
          el('span', { class: 'muted tiny', text: '右侧滑入的玻璃面板：四边留 16、宽 400、圆角 24，靠背景模糊分层。' }),
        ],
      }),
    ],
  });

  /* ---------- 图标 ---------- */
  const icons = () => {
    const keys = Object.keys(ICONS);
    return Section({
      title: '图标',
      desc: `${keys.length} 个 24×24 描边图标，尺寸跟字号（1em）走，点击复制名字。`,
      children: [el('div', { class: 'icon-grid' }, ...keys.map((name) => el('button', {
        class: 'icon-cell',
        type: 'button',
        title: name,
        onclick: () => {
          navigator.clipboard?.writeText(name).catch(() => {});
          toast(`已复制「${name}」`);
        },
      }, el('span', { class: 'icon', html: icon(name) }), el('span', { class: 'tiny muted', text: name }))))],
    });
  };

  return { overview, basic, form, data, feedback, nav, layout, icons, host: () => HostView({ toast }) };
}
