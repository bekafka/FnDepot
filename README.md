# FnDepot · 飞牛 fnOS 应用源

一份 fnOS 应用源。添加后，收录的应用可在应用中心安装、更新、卸载，使用方式与官方应用一致。

应用由各上游项目开源，本仓库负责飞牛打包适配：包格式、生命周期脚本、目录与权限；不改上游业务逻辑。

## 添加应用源

应用中心 → 设置 → 应用源 → 添加：

```
https://github.com/bekafka/FnDepot
```

包的下载与 SHA-256、体积校验由应用中心完成。

## 应用

| 应用 | 键名 | 版本 | 架构 | 原作者 | 说明 |
| --- | --- | --- | --- | --- | --- |
| [Motrix](assets/Motrix/README.md) | `Motrix` | 2.4.8 | arm / x86 | [agalwood/Motrix](https://github.com/agalwood/Motrix) | 下载管理器，支持 HTTP / FTP / BT / 磁力，Web 面板，aria2 内核 |
| [Magpie](assets/Magpie/README.md) | `Magpie` | 0.1.8055 | arm / x86 | [yetone/magpie](https://github.com/yetone/magpie) | 多模型 API 网关：OpenAI / Anthropic / Gemini 互译，含路由、Skills / MCP、额度统计 |
| [pnpm](assets/pnpm/README.md) | `pnpm` | 12.31.0 | arm / x86 | [pnpm/pnpm](https://github.com/pnpm/pnpm) | Node.js 包管理器，单文件版，装完即可用 `pnpm` |
| [gh cli](assets/gh-cli/README.md) | `gh-cli` | 2.108.0 | arm / x86 | [cli/cli](https://github.com/cli/cli) | GitHub 命令行工具，装完即可用 `gh` |
| [uv bin](assets/uvbin/README.md) | `uvbin` | 0.14.0 | arm / x86 | [astral-sh/uv](https://github.com/astral-sh/uv) | Python 包与项目管理器，装完即可用 `uv` / `uvx` |
| [Bun](assets/bunjs/README.md) | `bunjs` | 1.5.0 | arm / x86 | [oven-sh/bun](https://github.com/oven-sh/bun) | JS / TS 运行时、包管理器、打包器、测试运行器合一 |
| [Cloudflare 优选](assets/CloudflareIP/README.md) | `CloudflareIP` | 1.0.0 | arm / x86 | [bekafka/FnDepot](https://github.com/bekafka/FnDepot) | 为 Cloudflare 域名挑选低延迟边缘 IP，写入 `/etc/hosts` 受管区块，可一键还原 |
| [PhotoCraft](assets/PhotoCraft/README.md) | `PhotoCraft` | 0.20.1 | arm / x86 | [storytold/photocraft](https://github.com/storytold/photocraft) | 浏览器内图像编辑器，支持图层、蒙版、文字、PSD 读写 |
| [OES3D](assets/OES3D/README.md) | `OES3D` | 1.0.2 | arm | [bekafka/FnDepot](https://github.com/bekafka/FnDepot) | 网心云 OES 3D 机箱模型与指示灯面板，仅 arm64 |
| [Pi Web](assets/PiWeb/README.md) | `PiWeb` | 0.27.0 | arm / x86 | [agegr/pi-web](https://github.com/agegr/pi-web) | Pi Coding Agent 的网页界面 |
| [fnOS组件库](assets/FnComponent/README.md) | `FnComponent` | 1.1.1 | arm / x86 | [bekafka/FnDepot](https://github.com/bekafka/FnDepot) | 给 AI 用的飞牛界面参考：约 50 个组件、60 个图标，观感参照飞牛官方音乐应用前端 UI，能看、能抄、能改变量换主题 |
| [好盘友](assets/HaoPanU/README.md) | `HaoPanU` | 1.0.0 | arm / x86 | [bekafka/FnDepot](https://github.com/bekafka/FnDepot) | 网盘资源聚合搜索：一次搜索并发取回多个上游站点结果，去重排序后返回 |

> 「原作者」指上游项目的创造者与权利源头，链到项目主页；「版本」「架构」由发版流水线同步。打包与发布由本仓库维护。

## 兼容性

| 项 | 说明 |
| --- | --- |
| 系统 | fnOS 1.x（应用包格式 V2） |
| 架构 | x86_64 / arm64，各应用支持情况见上表 |
| 运行 | 独立低权限用户；数据存放在应用空间，卸载可选保留配置 |

## 维护与反馈

- 新增应用、发版、排障：见 [docs/](docs/README.md)
- 仓库规则与目录地图：见 [AGENTS.md](AGENTS.md)
- 应用功能、上游缺陷：到对应上游项目反馈
- 打包、安装、飞牛适配：在本仓库开 Issue
- 应用版权归各原作者，遵循上游许可；本仓库的索引与打包脚本同样开源
