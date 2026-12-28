# HaoPanU · 好盘友 · 飞牛 fnOS 应用包

把「好盘友」做成飞牛 fnOS 可安装的 `HaoPanU.fpk`：原生进程运行（不用 Docker），
一个端口提供中文网盘聚合搜索页面（默认 10022）。

- 面板：`http://<NAS>:10022/`（端口在安装向导与应用设置页可改）
- 健康端点：`/api/health`
- 数据：只有 `/vol1/@appdata/HaoPanU/` 下的 `sources.yaml`（数据源配置）、`config.env` 与 `info.log`，无数据库

## 作者与来源

| 角色 | 是谁 | manifest 字段 |
| --- | --- | --- |
| 开发者（飞牛适配与打包） | bekafka | `maintainer` / `maintainer_url` |
| 发布者（发布到应用源） | bekafka（[FnDepot](https://github.com/bekafka/FnDepot)） | `distributor` / `distributor_url` |
| 源作者（本项目创造者） | bekafka | `source_author` / `source_author_url` |

口径见 FnFactory 的 [`specs/authorship.md`](https://github.com/bekafka/FnFactory/blob/main/specs/authorship.md)。
好盘友源码在私有仓库，不随本仓库分发；这里只放 fnOS 适配与预编译二进制打包脚本。

## 目录

```
package/                  fnOS 包模板
  manifest                三个作者 + 简介
  cmd/                    生命周期脚本（main / install_* / uninstall_* / upgrade_* / config_*）
  config/                 privilege（run-as package）、resource（/usr/local/bin/haopanu）
  wizard/                 安装 / 设置 / 卸载向导
  app/                    进包内容：ui 入口与图标、apply-config.sh、defaults/sources.yaml
packaging/build.sh        payload 生产线：从 Release 取预编译二进制，校验 sha256 后放进包
build-local.sh            本地出包入口（转发 tools/build-local.sh）
build-local.env           本应用的本地出包配置
tests/accept.sh           真机验收阶梯
```

## 二进制从哪来

源码在私有仓库，FnDepot 只取**预编译二进制**：

- Release tag：`HaoPanU-bin-v<功能版本>`，资产 `haopanu-linux-amd64`、`haopanu-linux-arm64`、`SHA256SUMS`
- `packaging/build.sh` 下载对应架构二进制与 `SHA256SUMS`，核对 sha256、ELF 架构后装入 `app/bin/haopanu`
- 二进制为 `CGO_ENABLED=0` 静态链接，无 glibc 依赖；包内 `app/share/PROVENANCE.json` 记录来源与校验值

发一个新版本：

```bash
# 1. 在源码仓库（私有）交叉编译并发布二进制 Release（tag = HaoPanU-bin-v<ver>，--latest=false）
# 2. 本地出包验证：
cd apps/HaoPanU
ARCH=amd64 VERSION=<ver> CHANGELOG="…" bash build-local.sh
ARCH=arm64 VERSION=<ver> CHANGELOG="…" bash build-local.sh
# 3. 真机验收（见 tests/accept.sh）
# 4. 触发发版流水线：
gh workflow run build-app.yml -f app_key=HaoPanU -f version=<ver> -f changelog="…"
```

## 运行口径

- 以 `package` 低权限用户运行；只读写 `$TRIM_PKGVAR`（`/vol1/@appdata/HaoPanU`），不需要 root
- 无登录口令；默认端口 10022、默认监听 `0.0.0.0`，设为 `127.0.0.1` 则只给本机或反代用
- 网页端开关数据源默认关闭（`-allow-toggle` 不开）；打开后会改写 `sources.yaml`
- 安装/升级只在 `sources.yaml` 不存在时种默认值，之后不覆盖用户配置
- 卸载默认「保留配置」，选「完全卸载」才删配置与日志（`/vol1/@appdata/*` 路径护栏）
