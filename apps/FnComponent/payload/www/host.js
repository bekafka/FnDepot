/* 宿主能力：调飞牛桌面提供的能力（选文件 / 打开文件管理器 / 文件详情 / 关窗），
 * 以及用组件库自己的「提示弹窗」做退出确认，确认后调宿主的 close()。
 *
 * 只有从飞牛桌面打开时才连得上宿主：宿主按 manifest 的 micro_app 渲染带桥的窗口，
 * 并且只接受网关 /app/FnComponent/ 这个同源入口。直连端口、普通浏览器里是
 * standalone 模式（SDK 自己判出来的），按钮一律提示「未连接宿主」。
 *
 * 连接逻辑在 host-bridge.js，宿主能力页和别处（比如「设置文件夹访问权限」弹窗）共用同一份。
 * 懒加载——只有真调宿主时才 import，避免直连端口时白等 1500ms 握手超时。 */

import { el } from './core/dom.js';
import { Button } from './ui/atoms.js';
import { Alert, createModal } from './ui/feedback.js';
import { Section, Demo, Panel } from './ui/demo.js';
import { connectHost, inFrame, DEMO_DIR } from './host-bridge.js';

let hostApp = null;
let lastPicked = null; /* 选文件的结果，给「文件详情」复用 */
const modal = createModal(); /* 退出确认用的提示弹窗 */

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

  /* SDK 里有些方法（比如 getWebMethods）是同步的：没连上宿主时它直接 throw，
   * 不会返回 rejected promise。统一包一层，叫「探一下能力」而不是「连接失败」。 */
  const probe = (fn) => {
    try {
      const out = fn();
      return Promise.resolve(out).catch(() => null);
    } catch (err) {
      return Promise.resolve(null);
    }
  };

  const acts = [
    {
      label: '选文件',
      icon: 'folder',
      run: async () => {
        const out = await hostApp.pickFile({ accept: ['.png', '.jpg', '.txt', '.md'], title: '选一个文件试试' });
        const path = typeof out === 'string' ? out : (out && (out.path || out.file || out[0])) || null;
        if (path) lastPicked = path;
        return out;
      },
    },
    {
      label: '打开文件管理器',
      icon: 'grid',
      run: () => hostApp.openFileManager(DEMO_DIR),
    },
    {
      label: '文件详情',
      icon: 'info',
      /* 有选过的文件就看那个，没选过就看演示目录 */
      run: () => hostApp.showFileDetails([lastPicked || DEMO_DIR]),
    },
    {
      label: '退出前确认',
      icon: 'warning',
      /* 用组件库自己的提示弹窗问一句，确认后才请求宿主关窗 */
      run: () => new Promise((resolve, reject) => {
        modal.show({
          title: '退出 fnOS组件库？',
          desc: '这是宿主能力的测试：确认后直接请求宿主把这个窗口关掉。',
          icon: 'warning',
          badge: 'warning',
          width: 440,
          body: [Alert({ tone: 'warn', title: '确认后窗口会关掉', text: '点「取消」不会退出，窗口保留。' })],
          footer: [
            Button({ label: '取消', onClick: () => { modal.hide(); resolve('已取消，窗口保留'); } }),
            Button({
              label: '退出',
              variant: 'danger',
              pill: true,
              onClick: async () => {
                modal.hide();
                try {
                  await hostApp.close();
                  resolve('已请求关窗');
                } catch (err) {
                  reject(err);
                }
              },
            }),
          ],
        });
      }),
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
      const env = {
        href: location.href,
        inFrame: inFrame(),
        referrer: document.referrer || '(空：不是被别的页面嵌进来的)',
        ua: navigator.userAgent.slice(0, 90),
      };
      try {
        const inst = await connectHost();
        hostApp = inst;
        const cfg = await probe(() => inst.getPlatformConfig());
        /* 把宿主自报的能力也列出来：调不通的 API 先看这里有没有 */
        const caps = await probe(() => (typeof inst.getHostCapabilities === 'function'
          ? inst.getHostCapabilities() : null));
        const methods = await probe(() => (typeof inst.getWebMethods === 'function'
          ? inst.getWebMethods() : null));
        const standalone = Boolean(inst.isStandaloneWeb);
        setStatus(standalone ? 'bad' : 'ok', standalone ? 'standalone：没有宿主桥' : '已连上宿主');
        enable(!standalone);
        if (standalone) hostApp = null;
        show('ready', {
          env,
          isWeb: inst.isWeb,
          isStandaloneWeb: inst.isStandaloneWeb,
          platformConfig: cfg,
          hostCapabilities: caps,
          webMethods: methods,
          hint: standalone
            ? (env.inFrame
              ? '在 iframe 里但宿主没应答握手（检查是不是从飞牛桌面打开、manifest 是不是 micro_app = true）'
              : '不在 iframe 里：直连端口或在浏览器标签打开了，没有宿主桥。请回飞牛桌面点开「fnOS组件库」')
            : null,
        });
        toast(standalone ? '没有宿主桥：请从飞牛桌面打开本应用' : '已连上宿主', standalone ? 'warn' : 'ok');
      } catch (err) {
        setStatus('bad', '连接失败');
        enable(false);
        show('连接失败', { env, error: err && err.message ? err.message : String(err) });
        toast('连接宿主失败', 'danger');
      }
    },
  });

  return Section({
    title: '宿主能力',
    desc: '调飞牛桌面提供的四项能力：选文件、打开文件管理器、看文件详情、关闭窗口，'
      + '再加一个用组件库自己的提示弹窗做的退出确认。它们只在桌面里打开本页时可用，'
      + '直连端口或普通浏览器里是 standalone 模式。',
    children: [
      Alert({
        tone: 'info',
        title: '为什么直连端口不行',
        text: '宿主只接受网关 /app/FnComponent/ 这个同源入口，且要求 manifest 里 micro_app = true。'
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
        children: el('span', { class: 'tiny muted', text: `「打开文件管理器」「文件详情」默认用 ${DEMO_DIR}；选文件之后「文件详情」改为看选中的那个文件。全程只读，不改文件。` }),
      }),
      Demo({
        label: '退出前确认',
        children: el('span', { class: 'tiny muted', text: '弹的是组件库自己的提示弹窗（Modal），点「退出」才会调宿主的 close()，点「取消」什么都不做。' }),
      }),
    ],
  });
}
