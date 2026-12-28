#!/usr/bin/env python3
"""版本号排序与比较（唯一实现）。

规则（与 FnDepot 发版 / 跟版 / 发布流水线共用）：
  · 数字核心逐段按数值比较（0.10.0 > 0.9.9）；
  · 同核心下：`x.y.z-r`（r 为纯数字）是「打包修订」，排在同核心稳定版之后；
  · 其它后缀（alpha/beta/rc…）是真 prerelease，排在同核心稳定版之前，逐段比较。

被以下三处共用（改这里一处即可）：
  · tools/verify.py                     —— README 最新版本列
  · .github/workflows/auto-release.yml  —— 跟版时判断上游是否比索引新
  · FnFactory 的 _publish-index.yml      —— 写回索引后重算 README 最新版本列

命令行：
  python3 tools/semver.py gt A B     # A 严格大于 B 时退出码 0，否则 1
  python3 tools/semver.py max [V…]   # 打印最大版本（参数或标准输入每行一个）
"""

from __future__ import annotations

import sys


def version_key(value: str):
    base, sep, suf = value.partition("-")
    bkey = [(0, int(p)) if p.isdigit() else (1, p) for p in base.split(".")]
    if not sep:
        return (bkey, 2, ())
    if suf.isdigit():
        return (bkey, 2, (int(suf),))
    skey = [(0, int(p)) if p.isdigit() else (1, p) for p in suf.split(".")]
    return (bkey, 1, skey)


def is_newer(a: str, b: str) -> bool:
    """a 是否严格新于 b。"""
    return version_key(a) > version_key(b)


def max_version(versions) -> str:
    versions = [v for v in versions if v]
    if not versions:
        raise ValueError("no versions to compare")
    return max(versions, key=version_key)


def main(argv: list[str]) -> int:
    if len(argv) >= 2 and argv[1] == "gt":
        if len(argv) != 4:
            print(__doc__, file=sys.stderr)
            return 2
        return 0 if is_newer(argv[2], argv[3]) else 1
    if len(argv) >= 2 and argv[1] == "max":
        versions = argv[2:] or [line.strip() for line in sys.stdin if line.strip()]
        if not versions:
            return 1
        print(max_version(versions))
        return 0
    print(__doc__, file=sys.stderr)
    return 2


if __name__ == "__main__":
    sys.exit(main(sys.argv))
