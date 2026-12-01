# AGENTS.md

给在这个仓里干活的 AI。人也可以读，规矩是一样的。

**这个仓是一份 fnOS 应用源**：应用源码 + 发布出来的 `.fpk` + 索引 `fnpack.json`。客户端只读索引。

## 场景 → 入口

| 你要做的事 | 去读 |
|---|---|
| 第一次接触，不知道索引长什么样 | [`docs/01-这是什么.md`](docs/01-这是什么.md) |
| 加一个新应用 / 第三方收录 | [`docs/02-收录一个应用.md`](docs/02-收录一个应用.md) |
| 发一版、跟上游、索引怎么变 | [`docs/03-版本与发布.md`](docs/03-版本与发布.md) |
| 校验报错、客户端看不到应用、装了不工作 | [`docs/04-校验与排障.md`](docs/04-校验与排障.md) |
| 写包要遵守的规范 | FnFactory 仓 `specs/{authorship,uninstall,lifecycle,acceptance}.md` |
| 平台契约原文（manifest 字段、`cmd/` 契约、退出码） | FnFactory 仓 `tools/fpk-builder/references/` |
| 构建流水线内部 | FnFactory 仓 `.github/workflows/_build-fpk.yml`、`_publish-index.yml` |

## 目录地图

```
fnpack.json                    索引（客户端只读）
categories.json                9 个固定分类
apps/<App>/                    package/ packaging/ tests/ build-local.sh README.md
assets/<App>/                  应用页素材：图标、介绍、截图
tools/add-app.py               首次上架
tools/verify.py                校验（--no-net 离线 / 全量核对 Content-Length）
.github/workflows/             build-app.yml、auto-release.yml
.github/auto-release-apps.json 跟版清单
docs/                          四篇正文 + 地图
```

## 铁律

1. **键名必须三处一致**：`apps/` 目录名 == `manifest.appname` == `fnpack.json` 的 `apps` 键。改名等于新应用。
2. **索引不手改**。新增走 `add-app.py`，版本走流水线，坏了从 git 恢复。
3. **先建索引节点，再发第一版**。反了会触发首次收录防呆。
4. **历史版本节点不删**。删了等于断掉已装用户的升级路径。
5. **推送前跑 `python3 tools/verify.py --no-net`**，它拦得住结构性问题；外链问题用全量模式。
6. **跟版属内容变更**：默认不把上游新版本自动推给用户，先确认。`enabled: false` 是暂停，不是删除。
7. **Release tag 带应用前缀** `<App>-v<version>`，资产名 `<App>-<version>-<arch>.fpk`。
8. **不自造字段**。客户端对未知字段是忽略，不是报错——写错了会安静失效。
9. **不写个人信息**：文档里不出现具体设备 IP、账号口令、内网主机名。

## 改动收敛顺序

改一个应用 → 先本地 `build-local.sh` 出包、`fpk.py inspect` 验结构 → 再真机验收 → 最后走流水线发版。

改索引相关代码（`tools/*.py`）→ 先跑 `verify.py --no-net` 与一次真实发版，再合。
