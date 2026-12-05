#!/usr/bin/env bash
# ==============================================================================
# 本地出包（等价于 CI 的 _build-fpk.yml + 打包厂工具）
#
#   ARCH=arm64 VERSION=1.0.3 CHANGELOG="..." bash build-local.sh
#   ARCH=amd64 VERSION=1.0.3 bash build-local.sh
#
# 流程：packaging/build.sh 产载荷 → 组装工作区 → 注入 manifest 占位符
#       → fnpack build → dist/fncomponent-<version>-<platform>.fpk
#
# 注意：本地出的包只用于装机自测，不写索引。索引里的 sha256 一律来自 CI 重建的资产。
# ==============================================================================
set -euo pipefail

ARCH="${ARCH:-arm64}"
VERSION="${VERSION:?VERSION is required（如 1.0.3）}"
CHANGELOG="${CHANGELOG:-上架飞牛应用源：组件库改为标准生命周期与卸载向导}"
APP_KEY="fncomponent"

case "$ARCH" in
  arm64) PLATFORM="arm" ;;
  amd64) PLATFORM="x86" ;;
  *) echo "unsupported ARCH=$ARCH" >&2; exit 2 ;;
esac

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$REPO_ROOT"
WORK="$REPO_ROOT/.build"
PAYLOAD_DIR="$WORK/payload"
WORKSPACE="$REPO_ROOT/build_workspace"

log() { printf '\n\033[1m== %s\033[0m\n' "$*"; }

# fnpack 走宿主机架构（构建机 ≠ 打包架构；出包本身是纯文件操作）
case "$(uname -m)" in
  x86_64|amd64) FNPACK_ARCH="amd64" ;;
  aarch64|arm64) FNPACK_ARCH="arm64" ;;
  *) echo "unsupported build host $(uname -m)" >&2; exit 2 ;;
esac
if [ -z "${FNPACK_BIN:-}" ]; then
  for candidate in \
    "$REPO_ROOT/../../FnFactory/tools/fnpack-linux-$FNPACK_ARCH" \
    "$REPO_ROOT/../../../FnFactory/tools/fnpack-linux-$FNPACK_ARCH" \
    "/usr/local/bin/fnpack"; do
    [ -x "$candidate" ] && { FNPACK_BIN="$candidate"; break; }
  done
fi
[ -n "${FNPACK_BIN:-}" ] && [ -x "$FNPACK_BIN" ] || {
  echo "找不到 fnpack（可用 FNPACK_BIN=/path/to/fnpack 指定）" >&2; exit 3; }

# ── 1. payload ────────────────────────────────────────────────────────────────
log "producing payload (ARCH=$ARCH PLATFORM=$PLATFORM VERSION=$VERSION)"
rm -rf "$PAYLOAD_DIR"
ARCH="$ARCH" PLATFORM="$PLATFORM" VERSION="$VERSION" PAYLOAD_DIR="$PAYLOAD_DIR" \
  bash "$REPO_ROOT/packaging/build.sh"

# ── 2. 组装工作区 ─────────────────────────────────────────────────────────────
log "assembling build workspace"
rm -rf "$WORKSPACE"
mkdir -p "$WORKSPACE"
cp -a "$REPO_ROOT/package" "$WORKSPACE/$APP_KEY"
# 载荷必须放进 app/：fnpack 只把 app/ 打成 app.tgz，包根下的其它文件会被丢掉
mkdir -p "$WORKSPACE/$APP_KEY/app"
cp -a "$PAYLOAD_DIR/." "$WORKSPACE/$APP_KEY/app/"
cp "$FNPACK_BIN" "$WORKSPACE/fnpack"; chmod +x "$WORKSPACE/fnpack"

# ── 3. 注入 manifest 占位符 ───────────────────────────────────────────────────
log "injecting manifest placeholders"
MANIFEST="$WORKSPACE/$APP_KEY/manifest"
VERSION="$VERSION" PLATFORM="$PLATFORM" CHANGELOG="$CHANGELOG" MANIFEST="$MANIFEST" \
  python3 - <<'PY'
import os, re

manifest = os.environ["MANIFEST"]
text = open(manifest, encoding="utf-8").read()
for key in ("VERSION", "PLATFORM", "CHANGELOG"):
    value = os.environ[key].replace("\n", " ")
    text = text.replace("${" + key + "}", value)
left = re.findall(r"\$\{[A-Z_]+\}", text)
if left:
    raise SystemExit(f"manifest 里还有未替换的占位符：{left}")
open(manifest, "w", encoding="utf-8").write(text)
PY
grep -E '^(appname|version|platform|micro_app|service_port)' "$MANIFEST"

# ── 4. fnpack build ──────────────────────────────────────────────────────────
log "fnpack build"
mkdir -p "$REPO_ROOT/dist"
( cd "$WORKSPACE" && ./fnpack build "$APP_KEY" )
SRC_FPK="$(ls "$WORKSPACE"/*.fpk | head -n 1)"
OUT="$REPO_ROOT/dist/$APP_KEY-$VERSION-$PLATFORM.fpk"
mv "$SRC_FPK" "$OUT"

log "artifact"
ls -la "$OUT"
sha256sum "$OUT" | tee "$OUT.sha256"
