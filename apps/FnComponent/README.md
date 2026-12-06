# FnComponent · 飞牛 fnOS 应用包

把 FnComponent（给 AI 用的飞牛界面参考：外壳 / 基础 / 表单 / 数据 / 反馈 / 导航 / 布局 / 图标，约 50 个组件、
60 个图标，按飞牛音乐与桌面的观感对齐）做成飞牛 fnOS 可安装的 `FnComponent.fpk`：装完在桌面出现
「fnOS组件库」，点开就是一个可交互的组件预览站。

纯静态页面 + 飞牛自带的 Python 3，**无编译、无 npm、无第三方依赖**，arm64 与 x86 共用同一份载荷。

## 作者与来源

| 角色 | 是谁 | manifest 字段 |
| --- | --- | --- |
| 开发者（飞牛适配与打包） | bekafka | `maintainer` / `maintainer_url` |
| 发布者（发布到应用源） | bekafka（[FnDepot](https://github.com/bekafka/FnDepot)） | `distributor` / `distributor_url` |
| 源作者（本项目的创造者与权利源头） | bekafka（[bekafka/FnDepot](https://github.com/bekafka/FnDepot)） | `source_author` / `source_author_url` |

组件的观感参照**飞牛官方音乐应用的前端 UI 设计**重做；图标来自 Iconoir（MIT）；打包与飞牛适配由本应用源的维护者完成。口径见 FnFactory 的 [`specs/authorship.md`](https://github.com/bekafka/FnFactory/blob/main/specs/authorship.md)。

## 为什么是微应用（micro_app）

桌面图标点开是 `type=iframe` 的入口，飞牛网关把 `/app/FnComponent/...` 原样转发到 target 目录下的 Unix socket
`app.sock`，所以：

- `manifest` 必须 `micro_app = true`；
- `app/ui/config` 里 `gatewaySocket = app.sock`、`gatewayPrefix = /app/FnComponent`；
- `server/serve.py` 必须按 `FNCOMPONENT_GATEWAY_PREFIX` 把前缀剥掉再映射到 `www/`。

TCP 端口（默认 28996）只是 SSH / 直连调试入口，被占用时服务降级为 socket-only，桌面访问不受影响。

`app/ui/config` **不写 `port`**，打开 URL 交给网关决定。写了 `port` 会把打开地址钉死在
`http://<NAS IP>:<port><url>`，端口一顺延桌面点开就打不开（实例见 FnFactory `specs/pitfalls.md` 第 20 条）。

## 宿主能力（可选）

侧栏最后一项「宿主能力」调飞牛桌面给 iframe 内的五项能力：`pickFile`（选文件）、`openFileManager`（打开文件管理器）、
`showFileDetails`（看文件详情）、退出前确认（`createModal` + `close` 组合）、`close`（请求关窗）。

- 只在**桌面里打开**时可用：宿主只接受网关 `/app/FnComponent/` 这个同源入口，manifest 的 `micro_app = true` 已就位。裸端口、普通浏览器里 SDK 自判 `isStandaloneWeb`，按钮保持禁用。
- 结果直接回填页面上的结果面板；不落盘、不改文件（`openFileManager` 只是跳转）。
- SDK 是第三方代码（`@trimjs/web-app@0.7.0`，压缩单文件 52 KB），放在 `payload/www/vendor/`，来源与版本记在 `vendor/README.md`；`host.js` 里**懒加载**——只有点「连接宿主」才 `import`，直连端口时不会白等 1500 ms 握手超时。
- 交互只能人眼验：本机无浏览器，自动测能证到「视图渲染 + 5 个按钮默认禁用 + SDK 随包」这一层（`tests/smoke.mjs`）。

## 目录

```
package/                  fnOS 包模板（进包的东西）
  manifest                三个作者 + 简介；version/platform/changelog 是占位符
  config/{privilege,resource}   run-as package；不申请 data-share
  cmd/main                 生命周期：身份校验、孤儿清扫、就绪探测、日志轮转、status(0=跑/3=停)
  cmd/*_callback           安装落配置 / 改配置重启 / 升级保留配置 / 卸载 keep|purge
  cmd/*_init               安装前建目录、卸载前记录用户选择、升级前后记日志
  wizard/{install,config,uninstall}   端口向导 / 设置页 / 卸载方式
  app/ui/config            桌面入口（iframe + 网关 socket + 端口）
  app/ui/images/icon_*.png 桌面图标（应用中心读包根 ICON.PNG / ICON_256.PNG）
payload/                  由 packaging/build.sh 拷进 app/ 的载荷
  server/serve.py          Unix socket + TCP 双监听，/healthz 就绪探针
  www/                     组件库本体（HTML / CSS / JS 模块）
  www/host.js              「宿主能力」演示页：选文件 / 打开文件管理器 / 关窗
  www/vendor/trim-app.js   第三方 SDK @trimjs/web-app 0.7.0（未改动，点按钮时才加载）
packaging/build.sh        载荷生产线（校验必需文件 → 拷贝 → 写 PROVENANCE.json）
build-local.sh            本地出包：build.sh → 组装工作区 → 注入占位符 → fnpack build
tests/accept.sh           装机后自证：状态 / 端点 / 页面与静态资源 / 生命周期 / 运维项
tests/smoke.mjs           不装机的回归：最小 DOM 替身 import 真 app.js，184 项断言（含手机抽屉导航、宿主能力页）
```

## 响应式断点

手机上是 fnOS 的 iframe 在缩放，媒体查询跟的是 iframe 宽度，所以断点按「侧栏怎么让位」切：

| 宽度 | 侧栏 | 其余 |
|---|---|---|
| > 1024 | 228 固定 | 桌面排版 |
| ≤ 1024 | 200 | 间距收紧，三列降两列 |
| ≤ 900 | 64 图标栏（收起按钮失效，直接隐藏） | 四宫格降两列 |
| ≤ 600 | 抽屉：顶栏菜单钮开合 + 遮罩，Esc / 点遮罩 / 切页都收起 | 网格单列，顶栏 36，弹窗与抽屉贴边，输入框 16px 防 iOS 聚焦缩放，底部留 `env(safe-area-inset-bottom)` |
| ≤ 420 | 同上 | 四宫格再降单列 |

像素效果只能人眼看；结构层面由 `smoke_test.mjs` 兜住（菜单钮、遮罩、Esc 收起、断点存在性）。

## 本地出包

```sh
ARCH=arm64 VERSION=1.0.4 CHANGELOG="..." bash build-local.sh   # → dist/FnComponent-1.0.4-arm.fpk
ARCH=amd64 VERSION=1.0.4 bash build-local.sh                   # → dist/FnComponent-1.0.4-x86.fpk
```

本地包只用于装机自测，**不写索引**：索引里的 sha256 一律来自 CI 重建的资产。

## 生命周期与就绪判据

- `status` 返回 `0`（运行中）/ `3`（未运行），符合 fnOS 契约；
- pid 身份三判据：`/proc/<pid>/exe` 是 `python3`、`cwd` 在 target 内、`cmdline` 含 `server/serve.py`；
- 孤儿清扫遍历 `/proc` 比对入口，不用 `pgrep`（飞牛上进程 comm 会被改写）；
- 就绪判据是网关 socket 上的 `/healthz`（200 + JSON），失败回退 TCP `/healthz`；
- `info.log` 超 5 MB 轮转为 `info.log.1`；
- 卸载默认 `keep`；`purge` 只删 `$TRIM_PKGVAR` 下的配置 / pid / home / tmp / 日志，路径护栏是 `/vol1/@appdata/*`。

## 装机自测

```sh
bash tests/accept.sh all      # 需要 root（读 /proc 与 appcenter-cli）
```
