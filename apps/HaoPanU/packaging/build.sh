#!/usr/bin/env bash
# ==============================================================================
# HaoPanU · payload 生产线（预编译二进制载体，零编译）
#
# 由 FnFactory 的 _build-fpk.yml 或本仓库 build-local.sh 调用，只负责把产物
# 铺进 $PAYLOAD_DIR（= <workspace>/HaoPanU/app）。包里最终长这样：
#
#   app/bin/haopanu                   预编译静态二进制（amd64 / arm64）
#   app/share/PROVENANCE.json         版本 / 来源地址 / 二进制 sha256 / 架构
#   app/defaults/sources.yaml         默认数据源配置（模板自带）
#   app/apply-config.sh               配置落地脚本（模板自带）
#   app/ui/                           桌面入口与图标（模板自带）
#
# 载体选择：**预编译二进制**。好盘友源码在私有仓库，不入 FnDepot；构建好的
# 两个架构二进制与 SHA256SUMS 挂在 FnDepot 自己的 Release：
#   tag  HaoPanU-bin-v<功能版本>
#   asset haopanu-linux-<arch>、SHA256SUMS
#
# 纪律：
#   · 不编译、不 clone 源码；只下载二进制并核对 SHA256SUMS 里的校验值；
#   · 解包后核对 ELF 架构，避免把 amd64 产物塞进 arm 包；
#   · 二进制在包里必须是可执行（0755）。
# ==============================================================================
set -euo pipefail

ARCH="${ARCH:?ARCH is required (arm64|amd64)}"
VERSION="${VERSION:?VERSION is required（包版本，例 1.0.0 或 1.0.0-2）}"
PAYLOAD_DIR="${PAYLOAD_DIR:?PAYLOAD_DIR is required}"
PLATFORM="${PLATFORM:-}"

APP_KEY="HaoPanU"
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
CACHE_DIR="${CACHE_DIR:-$ROOT/.build/cache}"
DL_BASE="${DL_BASE:-https://github.com}"
UPSTREAM_REPO="bekafka/FnDepot"

# 包版本两段：功能版本 + 打包修订号（只改打包时用 -2、-3）。
BASE_VERSION="$(printf '%s' "$VERSION" | sed -E 's/-[0-9]+$//')"
TAG="${APP_KEY}-bin-v${BASE_VERSION}"

log() { printf '\n\033[1m== %s\033[0m\n' "$*"; }

case "$ARCH" in
  arm64|amd64) ;;
  *) echo "unsupported ARCH=$ARCH" >&2; exit 2 ;;
esac
: "${PLATFORM:=$([ "$ARCH" = arm64 ] && echo arm || echo x86)}"

ASSET="haopanu-linux-${ARCH}"
CHECKSUMS="SHA256SUMS"
BASE_URL="$DL_BASE/$UPSTREAM_REPO/releases/download/$TAG"

fetch() { # $1=url $2=dest
  local url="$1" out="$2"
  if [ -s "$out" ]; then log "缓存命中 $(basename "$out")"; return 0; fi
  log "下载 $url"
  curl -fL --retry 3 --retry-delay 2 -o "${out}.part" "$url"
  mv "${out}.part" "$out"
}

mkdir -p "$CACHE_DIR/$TAG"
fetch "$BASE_URL/$CHECKSUMS" "$CACHE_DIR/$TAG/$CHECKSUMS"
fetch "$BASE_URL/$ASSET" "$CACHE_DIR/$TAG/$ASSET"

EXPECTED="$(grep -E "[[:space:]]${ASSET}$" "$CACHE_DIR/$TAG/$CHECKSUMS" | awk '{print $1}' | head -n 1)"
[ -n "$EXPECTED" ] || { echo "$CHECKSUMS 里没有 $ASSET 的校验值（release $TAG 完整吗？）" >&2; exit 3; }
ACTUAL="$(sha256sum "$CACHE_DIR/$TAG/$ASSET" | awk '{print $1}')"
[ "$ACTUAL" = "$EXPECTED" ] || {
  echo "sha256 不符：期望 $EXPECTED，实际 $ACTUAL（下载被截断或 release 被替换？）" >&2; exit 3; }
log "sha256 校验通过：$ACTUAL"

mkdir -p "$PAYLOAD_DIR/bin" "$PAYLOAD_DIR/share"
BIN="$PAYLOAD_DIR/bin/haopanu"
install -m 0755 "$CACHE_DIR/$TAG/$ASSET" "$BIN"
[ -s "$BIN" ] || { echo "构建产物为空：$BIN" >&2; exit 5; }

# ELF e_machine（偏移 18 字节，小端）：0xB7=aarch64，0x3E=x86-64
MACHINE="$(od -An -tx1 -j18 -N2 "$BIN" | tr -d ' \n')"
case "$ARCH:$MACHINE" in
  arm64:b700) ;;
  amd64:3e00) ;;
  *) echo "ELF 架构与 ARCH=$ARCH 不符（e_machine=$MACHINE）" >&2; exit 6 ;;
esac
log "ELF 架构核对通过：$ARCH ($MACHINE)"

BIN_SHA="$(sha256sum "$BIN" | awk '{print $1}')"
cat > "$PAYLOAD_DIR/share/PROVENANCE.json" <<EOF
{
  "app": "${APP_KEY}",
  "project": "https://github.com/bekafka/FnDepot/tree/main/apps/${APP_KEY}",
  "package_version": "${VERSION}",
  "functional_version": "${BASE_VERSION}",
  "source_author": "bekafka",
  "payload": {
    "kind": "prebuilt-binary",
    "release_tag": "${TAG}",
    "download_url": "${BASE_URL}/${ASSET}",
    "asset_sha256": "${ACTUAL}",
    "binary": "bin/haopanu",
    "binary_sha256": "${BIN_SHA}",
    "arch": "${ARCH}",
    "platform": "${PLATFORM}",
    "elf_machine": "${MACHINE}",
    "note": "好盘友源码在私有仓库，不随 FnDepot 分发；本包只含预编译静态二进制（CGO_ENABLED=0），按 Release 内的 SHA256SUMS 校验"
  },
  "packaged_by": "bekafka/FnDepot",
  "packaged_at": "$(date -u '+%Y-%m-%dT%H:%M:%SZ')"
}
EOF

log "payload 就绪"
find "$PAYLOAD_DIR" -type f -printf '  %-52p %10s\n' | sort || true
