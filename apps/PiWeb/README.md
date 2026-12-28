# Pi Web · 飞牛 fnOS 应用包

把 [agegr/pi-web](https://github.com/agegr/pi-web) 做成飞牛 fnOS 可安装的 `PiWeb.fpk`：装完在浏览器里打开 Pi Coding Agent 的网页界面。

## 这是什么形态

Pi Web 上游是一个 Next.js 应用（`bin/pi-web.js` + 现成的 `node_modules`）。本包**不做任何编译**：

- 从上游官方镜像 `ghcr.io/agegr/pi-web:<版本>` 的 `<arch>` 层里取出镜像自带的 `/app`；
- 删掉运行期不读的 source map / 类型声明 / 测试与文档；
- 自检：入口文件在、`package.json` 版本与镜像 tag 一致、原生件（`node-pty`、Next SWC）架构与 glibc 2.36 基线合规；
- 打成 `server.tar.gz` 随包分发，安装时解到 `target/server`。

所以 JS 产物与原生件都来自上游同一 tag 的 CI，行为与上游一致。

## 前置依赖

manifest 声明了 `install_dep_apps = nodejs_v26`：应用中心会自动装上官方 **nodejs_v26** 运行时，本包使用它的 Node 运行 `bin/pi-web.js`。
没有其它依赖应用。

## 安装向导

| 字段 | 默认 | 说明 |
|---|---|---|
| `wizard_agent_dir` | `/vol1/@appshare/PiWeb/.pi` | Pi 配置目录（会自动补成 `…/.pi/agent`）；目录里已有引擎时优先复用 |
| `wizard_port` | `30141` | 面板端口（1–65535） |
| `wizard_lan_access` | `true` | 是否允许局域网访问 |
| `wizard_password` | 空 | 访问口令（建议设置） |

应用以 **root** 运行（manifest `install_type=root` / `run_as=root`），能读写 NAS 上任意文件——请按需设置访问口令。
改配置走「设置」，卸载走应用中心：卸载向导给「保留配置 / 完全卸载」两档，两种都不碰你指定的 Pi 配置目录。

## 目录

```
package/                  fnOS 包模板（manifest / config / cmd / wizard / app）
packaging/build.sh        payload 生产线（oci-extract 抽镜像 /app → 瘦身 → 自检 → server.tar.gz）
packaging/tools/oci-extract.py  纯 Python 的 OCI 拉取与按层解包（不依赖 docker；zstd 层需系统 zstd）
tests/accept.sh           设备上的验收阶梯
build-local.sh            本地出包入口（共享实现：FnDepot/tools/build-local.sh；配置：build-local.env）
```

## 构建

```bash
ARCH=arm64 VERSION=0.26.1 CHANGELOG="…" bash build-local.sh
ARCH=amd64 VERSION=0.26.1 bash build-local.sh
```

需要能访问 `ghcr.io`；私有限流时可用 `GHCR_TOKEN` 带读包凭据，`zstd` 缺失时 build.sh 会尝试 `apt-get install zstd`。
包版本必须等于上游版本：`VERSION` 同时用作镜像 tag 与 git tag；安全修订（如 `.1` 后缀）须走本地 `build-local.sh`。

## 来源

- 源作者：[agegr/pi-web](https://github.com/agegr/pi-web)（上游项目最初的创造者）
- 开发者 / 发布者：bekafka（`bekafka/FnDepot`）
- 载荷内 provenance：`app/PROVENANCE.json`（镜像 digest、层、抽取范围、自检结果）
