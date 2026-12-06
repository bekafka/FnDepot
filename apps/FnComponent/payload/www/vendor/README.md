# vendor/trim-app.js

第三方代码，不是本项目源码，未做任何改动。

| 项 | 值 |
|---|---|
| 包 | `@trimjs/web-app` |
| 版本 | 0.7.0 |
| 用途 | 飞牛桌面与 iframe 内网页之间的 RPC 桥（宿主文件选择器 / 文件管理器 / 关窗等） |
| 获取 | `curl https://registry.npmjs.org/@trimjs/web-app/-/web-app-0.7.0.tgz` 解包取 `dist/index.js` |
| 形态 | 压缩单文件（Babel 转译 + 压缩，52128 字节），运行时依赖已全部打进这个文件 |
| 引用位置 | `host.js` 在点「连接宿主」时 `import('./vendor/trim-app.js')` |

只在 `micro_app = true` + 网关 `/app/FnComponent/` 同源入口下才连得上宿主；直连端口是 standalone。
