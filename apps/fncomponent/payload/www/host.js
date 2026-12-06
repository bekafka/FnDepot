/* 宿主能力：调飞牛桌面提供的能力（选文件 / 打开文件管理器 / 关窗）。
 *
 * 只有从飞牛桌面打开时才连得上宿主：宿主按 manifest 的 micro_app 渲染带桥的窗口，
 * 并且只接受网关 /app/fncomponent/ 这个同源入口。直连端口、普通浏览器里是
 * standalone 模式（SDK 自己判出来的），按钮一律提示「未连接宿主」。
 *
 * SDK 是第三方代码：npm @trimjs/web-app@0.7.0（压缩单文件），放在 vendor/，本项目未改动。
 * 懒加载——只有点「连接宿主」才 import，避免直连端口时白等 1500ms 握手超时。 */

import { el } from './core/dom.js';
import { Button } from './ui/atoms.js';
import { Alert } from './ui/feedback.js';
import { Section, Demo, Panel } from './ui/demo.js';

const SDK_PATH = './vendor/trim-app.js';
const APPNAME = 'fncomponent';
const DEMO_DIR = '/vol1/1000';

let sdkPromise = null;
let hostApp = null;

/* 连一次，之后复用同一个实例；连失败允许重试 */
function connectHost() {
  sdkPromise ||= import(SDK_PATH)
    .then(async (mod) => {
      const inst = new mod.TrimApp({ appName: APPNAME });
      await inst.ready();
      hostApp = inst;
      return inst;
    })
    .catch((err) => {
      sdkPromise = null;
      throw err;
    });
  return sdkPromise;
}

export function HostView({ toast }) {
  const status = el('span', { class: 'host-status', text: '未连接' });
  const log = el('pre', { class: 'host-log', text: '点「连接宿主」开始。结果会显示在这里。' });

  const show = (label, value) => {
    const body = typeof value === 'string' ? value : JSON.stringify(value, null, 2);
    log.textContent = `[${new Date().toLocaleTimeString()}] ${label}\n${body}`;
  };
  const setStatus = (kind, text) => {
    status.className = 'host-status is-' + kind;
    status.textContent = text;
  };

  const acts = [
    {
      label: '选文件',
      icon: 'folder',
      run: () => hostApp.pickFile({ accept: ['.png', '.jpg', '.txt', '.md'], title: '选一个文件试试' }),
    },
    {
      label: '打开文件管理器',
      icon: 'grid',
      run: () => hostApp.openFileManager(DEMO_DIR),
    },
    {
      label: '请求关窗',
      icon: 'close',
      run: () => hostApp.close(),
    },
  ];

  const buttons = acts.map((act) => Button({
    label: act.label,
    icon: act.icon,
    pill: true,
    disabled: true,
    onClick: async () => {
      try {
        const out = await act.run();
        show(act.label, out === undefined ? '已调用（宿主无返回值）' : out);
        toast('已调用：' + act.label, 'ok');
      } catch (err) {
        show(act.label + ' 出错', { error: err && err.message ? err.message : String(err) });
        toast(act.label + ' 失败', 'danger');
      }
    },
  }));

  const enable = (on) => buttons.forEach((node) => { node.disabled = !on; });

  const connectBtn = Button({
    label: '连接宿主',
    icon: 'link',
    variant: 'primary',
    pill: true,
    onClick: async () => {
      setStatus('busy', '连接中…');
      try {
        const inst = await connectHost();
        const cfg = await inst.getPlatformConfig().catch(() => null);
        const standalone = Boolean(inst.isStandaloneWeb);
        setStatus(standalone ? 'bad' : 'ok', standalone ? 'standalone：没连上宿主' : '已连上宿主');
        enable(!standalone);
        show('ready', {
          isWeb: inst.isWeb,
          isStandaloneWeb: inst.isStandaloneWeb,
          platformConfig: cfg,
        });
        toast(standalone ? '不在飞牛桌面里，宿主能力不可用' : '已连上宿主', standalone ? 'warn' : 'ok');
      } catch (err) {
        setStatus('bad', '连接失败');
        enable(false);
        show('连接失败', { error: err && err.message ? err.message : String(err) });
        toast('连接宿主失败', 'danger');
      }
    },
  });

  return Section({
    title: '宿主能力',
    desc: '调飞牛桌面提供的三项能力：选文件、打开文件管理器、关闭窗口。它们只在桌面里打开本页时可用，'
      + '直连端口或普通浏览器里是 standalone 模式。',
    children: [
      Alert({
        tone: 'info',
        title: '为什么直连端口不行',
        text: '宿主只接受网关 /app/fncomponent/ 这个同源入口，且要求 manifest 里 micro_app = true。'
          + '裸端口是跨源，宿主不应答，握手 1500ms 后超时。',
      }),
      Panel({
        children: [
          el('div', { class: 'host-bar' },
            el('span', { class: 'demo-label', text: '连接状态' }),
            status,
            connectBtn),
        ],
      }),
      Demo({ label: '宿主 API', children: buttons }),
      Panel({ children: [log] }),
      Demo({
        label: '演示目录',
        children: el('span', { class: 'tiny muted', text: `「打开文件管理器」跳到 ${DEMO_DIR}，只跳转不改文件` }),
      }),
    ],
  });
}
