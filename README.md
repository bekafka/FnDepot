# FnDepot · 飞牛 fnOS 第三方应用源

一份 fnOS 应用源。装上以后，这里收录的应用在**应用中心**里正常安装、更新、卸载，和官方应用一样。

应用由各自的作者开源，这里做的是打包适配：飞牛的应用包格式、生命周期脚本、目录与权限。不改上游的业务逻辑。

## 添加这个源

应用中心 → 设置 → 应用源 → 添加，填本仓库地址：

```
https://github.com/<owner>/FnDepot
```

本实例地址是 `https://github.com/bekafka/FnDepot`，换人维护时把这两处一起改。

添加后回到应用中心，在「第三方应用」里能看到列表。安装包的下载与校验（SHA-256、体积）由应用中心完成，全部来自本仓库 Releases。

## 应用列表

| 应用 | 键名 | 版本 | 架构 | 原作者 | 说明 |
| --- | --- | --- | --- | --- | --- |
| [Motrix](assets/Motrix/README.md) | `Motrix` | 2.4.8 | arm / x86 | [agalwood/Motrix](https://github.com/agalwood/Motrix) | 全功能下载管理器（HTTP / FTP / BT / 磁力）的服务端 Web 面板，aria2 内核 |
| [Magpie](assets/Magpie/README.md) | `Magpie` | 0.1.5666-3 | arm / x86 | [yetone/magpie](https://github.com/yetone/magpie) | 多模型 API 反代网关 + 编程 Agent 模型切换器：OpenAI Responses / Anthropic Messages / Gemini 双向互译，路由组合、Skills/MCP、脱敏、额度统计、自动签到 |
| [pnpm](assets/pnpm/README.md) | `pnpm` | 12.27.0 | arm / x86 | [pnpm/pnpm](https://github.com/pnpm/pnpm) | Node.js 生态里更快、更省磁盘的包管理器（官方 standalone 单文件版）：装完终端直接可用 `pnpm`，不依赖 nodejs 运行时 |
| [gh cli](assets/gh-cli/README.md) | `gh-cli` | 2.106.1 | arm / x86 | [cli/cli](https://github.com/cli/cli) | GitHub 官方命令行工具（官方静态二进制）：终端里管仓库 / Issue / PR / Actions / Release / API；安装向导可选填 Token，填了之后同机终端用户直接可用 `gh` |
| [uv bin](assets/uvbin/README.md) | `uvbin` | 0.13.13 | arm / x86 | [astral-sh/uv](https://github.com/astral-sh/uv) | Rust 写的 Python 包与项目管理器（官方 standalone 单文件版）：装完终端直接可用 `uv` / `uvx` |
| [Bun](assets/bunjs/README.md) | `bunjs` | 1.4.5 | arm / x86 | [oven-sh/bun](https://github.com/oven-sh/bun) | Oven 用 Zig 写的 JS/TS 一体化工具链（官方 standalone 单文件版）：运行时、包管理器、打包器、测试运行器合一 |
| [Cloudflare 优选](assets/CloudflareIP/README.md) | `CloudflareIP` | 1.0.0 | arm / x86 | [bekafka/FnDepot](https://github.com/bekafka/FnDepot) | 给走 Cloudflare 的域名挑真正可用且落点近的边缘 IP，按页面级首字节耗时排名，结果写进本机 `/etc/hosts` 的受管区块（可一键还原） |
| [PhotoCraft](assets/PhotoCraft/README.md) | `PhotoCraft` | 0.20.1 | arm / x86 | [storytold/photocraft](https://github.com/storytold/photocraft) | 浏览器里运行的图像编辑器（WebAssembly）：图层、蒙版、调整图层、图层样式、文字、矢量与真实 PSD 读写；NAS 只做静态托管 |
| [OES3D](assets/OES3D/README.md) | `OES3D` | 1.0.2 | arm | [bekafka/FnDepot](https://github.com/bekafka/FnDepot) | 网心云 OES 3D 实机模型与指示灯控制面板，arm64 专用 |
| [Pi Web](assets/PiWeb/README.md) | `PiWeb` | 0.21.0 | arm / x86 | [agegr/pi-web](https://github.com/agegr/pi-web) | Pi Coding Agent 的网页界面：浏览器里对话、跑命令、改文件；引擎复用你已装的 Pi，会话与扩展照旧 |
| [fnOS组件库](assets/FnComponent/README.md) | `FnComponent` | 1.0.6 | arm / x86 | [bekafka/FnDepot](https://github.com/bekafka/FnDepot) | 按飞牛音乐观感重做的组件库（外壳/基础/表单/数据/反馈/导航/图标），桌面可交互预览；含宿主能力演示（选文件 / 文件管理器 / 退出确认） |

> 「版本」「架构」两列由发版流水线自动同步；「原作者」列人工维护，指上游项目最初的创造者与权利源头，不随版本变。

## 三个作者

每个应用都标明三个身份，不混写：

| 角色 | 是谁 |
|---|---|
| **开发者** | 做飞牛适配、写生命周期脚本、打包的人 |
| **发布者** | 把 `.fpk` 发出来、维护本应用源的人 |
| **源作者** | 上游项目最初的创造者与权利源头（上表「原作者」列） |

口径与门禁见 [FnFactory `specs/authorship.md`](https://github.com/<owner>/FnFactory/blob/main/specs/authorship.md)。
自研应用的源作者就是本应用源的维护者；前端应展示开发者与发布者，源作者通过应用说明直达上游。

## 自己加一个应用

1. 建 `apps/<App>/`：`package/`（进包的东西）、`packaging/build.sh`（怎么产出）、`tests/`（怎么验收）；目录名要逐字等于 `manifest.appname`。
2. 首次上架跑 `python3 tools/add-app.py …` 建索引节点——**先建节点再发版**。
3. 触发构建（流水线在 [FnFactory](https://github.com/<owner>/FnFactory)），第一版发出来索引才有内容。

细节：撰写见 [`docs/02-收录一个应用.md`](docs/02-收录一个应用.md)，发版见 [`docs/03-版本与发布.md`](docs/03-版本与发布.md)。

## 兼容性

| 项 | 说明 |
| --- | --- |
| 系统版本 | 飞牛 fnOS 1.x（应用包格式 V2） |
| 架构 | x86_64 / arm64；每个应用支持哪些见上表 |
| 运行方式 | 应用以独立低权限用户运行（个别需改系统文件的应用以 root 运行，见应用页）；数据落在应用自己的空间，卸载时可选择是否保留配置 |
| 索引 | 客户端只读 `fnpack.json`，不解析 README 或目录结构 |

## 仓库结构

```
fnpack.json              索引：客户端只读这个文件
categories.json          分类固定表（9 类）
apps/<App>/              应用源码、package/、packaging/、tests/
assets/<App>/            应用页素材：图标、介绍、截图
tools/add-app.py         首次上架：写索引节点
tools/verify.py          校验：索引结构、README 一致性、外链与体积
.github/workflows/       build-app.yml（发一版）、auto-release.yml（跟上游）
```

## 反馈

- 应用本身的问题（功能、上游缺陷）：到对应上游项目反馈。
- 打包 / 安装 / 飞牛适配的问题：在本仓库开 Issue。

## 许可

各应用版权归原作者，遵循上游项目的开源许可；本仓库的索引与打包脚本同样开源。

## 给 AI

读 [`AGENTS.md`](AGENTS.md)：场景 → 文档的路由表，加上不能破的规矩。
