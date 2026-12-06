/* 宿主桥：把 SDK 的连接收敛到一处，宿主能力页和别处的弹窗都能复用。
 *
 * SDK 是第三方代码：npm @trimjs/web-app@0.7.0（单文件压缩），放在 vendor/，本项目未改动。
 * 懒加载——只有真要调宿主时才 import，避免直连端口时白等 1500ms 握手超时。 */

const SDK_PATH = './vendor/trim-app.js';
const APPNAME = 'FnComponent';

/* 演示用的目录：只读跳转，不会改文件 */
export const DEMO_DIR = '/vol1/1000';

let sdkPromise = null;

/* 页面是否跑在宿主窗口里。SDK 自己的判据也是这条（window.parent !== window），
 * 直连端口或在普通浏览器标签里打开时为 false，也就没有宿主桥。 */
export function inFrame() {
  return window.parent !== window;
}

/* 连一次，之后复用同一个实例；连失败允许重试 */
export function connectHost() {
  sdkPromise ||= import(SDK_PATH)
    .then(async (mod) => {
      const inst = new mod.TrimApp({ appName: APPNAME });
      await inst.ready();
      return inst;
    })
    .catch((err) => {
      sdkPromise = null;
      throw err;
    });
  return sdkPromise;
}
