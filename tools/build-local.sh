#!/usr/bin/env bash
# ==============================================================================
# 本地出包（共享实现；每个 apps/<App>/build-local.sh 是两行的转发壳）
#
#   cd apps/<App>
#   ARCH=arm64 VERSION=<ver> CHANGELOG="…" bash build-local.sh
#
# 流程与 CI（_build-fpk.yml）同序：
#   1) 规范门禁（跑在模板上、注入占位符之前；会加载 apps/<App>/authorship.env）
#   2) 组装工作区（模板 package/ → .build/workspace/<App>）
#   3) 跑 packaging/build.sh 产 payload
#   4) 注入 manifest 占位符（${VERSION} ${PLATFORM} ${CHANGELOG}）并自校验
#   5) fnpack build（1.3.3 默认要求签名证书，这里默认 --nosign；
#      设了 FNPACK_SIGN_KEY + FNPACK_SIGN_CERT 则用证书签名）
#   6) 产物移到 dist/<App>-<version>-<platform>.fpk，打印 sha256
#
# 每应用配置在同目录 build-local.env（可省略）：
#   DEFAULT_CHANGELOG   没传 CHANGELOG 时的默认值
#   PAYLOAD_MODE        app（默认，build.sh 直接写进 package/app）| cache（写 $WORK/payload 再拷）
#   PAYLOAD_COPY        cache 模式下的拷贝表，分号分隔：src => dst；前缀 ? 表示 src 缺失时跳过
#                       src 相对 $WORK/payload（"." 表示整个目录内容），dst 相对工作区的应用目录
#   CHMOD_PATHS         构建后要 chmod 0755 的路径（相对工作区的应用目录，空格分隔）
#   LINT_MODE           strict（默认，失败即停）| warn | skip
# ==============================================================================
set -euo pipefail

if [ "${1:-}" = "" ] || [ ! -d "$1" ]; then
  echo "usage: bash tools/build-local.sh <apps/App 目录>" >&2
  exit 2
fi
APP_DIR="$(cd "$1" && pwd)"
REPO_ROOT="$(cd "$APP_DIR/../.." && pwd)"
APP_KEY="$(basename "$APP_DIR")"

# 每应用配置（只定义变量，不执行动作）
if [ -f "$APP_DIR/build-local.env" ]; then
  # shellcheck disable=SC1091
  . "$APP_DIR/build-local.env"
fi
DEFAULT_CHANGELOG="${DEFAULT_CHANGELOG:-跟随上游版本重新打包}"
PAYLOAD_MODE="${PAYLOAD_MODE:-app}"
PAYLOAD_COPY="${PAYLOAD_COPY:-}"
CHMOD_PATHS="${CHMOD_PATHS:-}"
LINT_MODE="${LINT_MODE:-strict}"

ARCH="${ARCH:-arm64}"
VERSION="${VERSION:?VERSION is required}"
CHANGELOG="${CHANGELOG:-$DEFAULT_CHANGELOG}"

case "$ARCH" in
  arm64) PLATFORM="arm" ;;
  amd64) PLATFORM="x86" ;;
  *) echo "unsupported ARCH=$ARCH" >&2; exit 2 ;;
esac
case "$PAYLOAD_MODE" in
  app|cache) ;;
  *) echo "unsupported PAYLOAD_MODE=$PAYLOAD_MODE（app|cache）" >&2; exit 2 ;;
esac

WORK="$APP_DIR/.build"
WORKSPACE="$WORK/workspace"
log() { printf '\n\033[1m== %s\033[0m\n' "$*"; }

# ── fnpack（走宿主机架构：打包只搬字节，与目标架构无关）──────────────────────
if [ -z "${FNPACK_BIN:-}" ]; then
  case "$(uname -m)" in
    x86_64|amd64) HOST_ARCH="amd64" ;;
    aarch64|arm64) HOST_ARCH="arm64" ;;
    *) echo "unsupported build host $(uname -m)" >&2; exit 2 ;;
  esac
  for candidate in \
    "$REPO_ROOT/../FnFactory/tools/fnpack-linux-$HOST_ARCH" \
    "$REPO_ROOT/../../FnFactory/tools/fnpack-linux-$HOST_ARCH" \
    "/usr/local/bin/fnpack"; do
    [ -x "$candidate" ] && { FNPACK_BIN="$candidate"; break; }
  done
fi
[ -n "${FNPACK_BIN:-}" ] && [ -x "$FNPACK_BIN" ] || {
  echo "找不到 fnpack（可用 FNPACK_BIN=/path/to/fnpack 指定）" >&2; exit 3; }

# ── 1. 规范门禁（跑在源模板上，先于占位符注入）──────────────────────────────
if [ "$LINT_MODE" != "skip" ]; then
  LINT=""
  for candidate in \
    "$REPO_ROOT/../FnFactory/tools/lint-package.sh" \
    "$REPO_ROOT/../../FnFactory/tools/lint-package.sh"; do
    [ -x "$candidate" ] && { LINT="$candidate"; break; }
  done
  if [ -n "$LINT" ]; then
    log "lint-package（模板，注入前）"
    if [ -f "$APP_DIR/authorship.env" ]; then
      # shellcheck disable=SC1091
      . "$APP_DIR/authorship.env"
      export FACTORY_OWNERS="${FACTORY_OWNERS:-}"
    fi
    if ! bash "$LINT" "$APP_DIR/package"; then
      if [ "$LINT_MODE" = "strict" ]; then
        echo "lint 未通过，先别发版" >&2
        exit 3
      fi
      echo "（lint 未全过：见上方逐条判读）"
    fi
  fi
fi

# ── 2. 组装工作区 ────────────────────────────────────────────────────────────
log "assembling build workspace"
rm -rf "$WORKSPACE"
mkdir -p "$WORKSPACE"
cp -a "$APP_DIR/package" "$WORKSPACE/$APP_KEY"
if [ "$PAYLOAD_MODE" = "cache" ]; then
  rm -rf "$WORK/payload"
  mkdir -p "$WORK/payload"
  PAYLOAD_DIR="$WORK/payload"
else
  PAYLOAD_DIR="$WORKSPACE/$APP_KEY/app"
  mkdir -p "$PAYLOAD_DIR"
fi

log "producing payload (ARCH=$ARCH VERSION=$VERSION)"
ARCH="$ARCH" PLATFORM="$PLATFORM" VERSION="$VERSION" PAYLOAD_DIR="$PAYLOAD_DIR" \
  bash "$APP_DIR/packaging/build.sh"

# cache 模式：把 build.sh 的产物搬进工作区的应用目录
if [ "$PAYLOAD_MODE" = "cache" ]; then
  IFS=';' read -ra _copies <<< "$PAYLOAD_COPY"
  for entry in "${_copies[@]}"; do
    entry="$(printf '%s' "$entry" | sed -e 's/^[[:space:]]*//' -e 's/[[:space:]]*$//')"
    [ -n "$entry" ] || continue
    src="$(printf '%s' "${entry%%=>*}" | sed -e 's/[[:space:]]*$//')"
    dst="$(printf '%s' "${entry#*=>}" | sed -e 's/^[[:space:]]*//')"
    optional=0
    case "$src" in \?*) optional=1; src="${src#\?}" ;; esac
    if [ ! -e "$PAYLOAD_DIR/$src" ]; then
      [ "$optional" -eq 1 ] && continue
      echo "build.sh 没有产出 $PAYLOAD_DIR/$src" >&2
      exit 4
    fi
    if [ "$src" = "." ]; then
      mkdir -p "$WORKSPACE/$APP_KEY/$dst"
      cp -a "$PAYLOAD_DIR/." "$WORKSPACE/$APP_KEY/$dst/"
    else
      mkdir -p "$(dirname "$WORKSPACE/$APP_KEY/$dst")"
      rm -rf "${WORKSPACE:?}/$APP_KEY/$dst"
      cp -a "$PAYLOAD_DIR/$src" "$WORKSPACE/$APP_KEY/$dst"
    fi
  done
fi

for rel in $CHMOD_PATHS; do
  target="$WORKSPACE/$APP_KEY/$rel"
  [ -e "$target" ] && chmod 0755 "$target" || true
done
chmod 0755 "$WORKSPACE/$APP_KEY"/cmd/* 2>/dev/null || true

cp "$FNPACK_BIN" "$WORKSPACE/fnpack"
chmod +x "$WORKSPACE/fnpack"

# ── 3. 注入 manifest 占位符（不用 sed：changelog 里可能有 / & 中文）──────────
log "injecting manifest placeholders"
export MANIFEST="$WORKSPACE/$APP_KEY/manifest" VERSION PLATFORM CHANGELOG
python3 - <<'PY'
import os, re

path = os.environ["MANIFEST"]
text = open(path, encoding="utf-8").read()
for key in ("VERSION", "PLATFORM", "CHANGELOG"):
    placeholder = "${%s}" % key
    if placeholder not in text:
        raise SystemExit(f"manifest 里没有占位符 {placeholder}，注入会静默落空")
    text = text.replace(placeholder, os.environ[key].replace("\n", " "))
left = sorted(set(re.findall(r"\$\{[A-Z_]+\}", text)))
if left:
    raise SystemExit(f"manifest 里还有未替换的占位符：{left}")
open(path, "w", encoding="utf-8").write(text)
PY
grep -E '^(appname|version|platform|changelog)' "$MANIFEST"

# ── 4. fnpack build ──────────────────────────────────────────────────────────
log "fnpack build"
if [ -n "${FNPACK_SIGN_KEY:-}" ] && [ -n "${FNPACK_SIGN_CERT:-}" ]; then
  SIGN_ARGS=(--key "$FNPACK_SIGN_KEY" --cert "$FNPACK_SIGN_CERT")
else
  # fnpack 1.3.3 默认要求开发者证书签名；没有证书时退回未签名包
  SIGN_ARGS=(--nosign)
fi
mkdir -p "$APP_DIR/dist"
FPK_LOG="$WORK/fnpack.log"
( cd "$WORKSPACE" && ./fnpack build "$APP_KEY" "${SIGN_ARGS[@]}" ) 2>&1 | tee "$FPK_LOG"
grep -q 'Packing successfully' "$FPK_LOG" || { echo "fnpack 未报告 Packing successfully" >&2; exit 5; }
mapfile -t FPK_FILES < <(find "$WORKSPACE" -maxdepth 1 -type f -name '*.fpk')
[ "${#FPK_FILES[@]}" -eq 1 ] || { echo "期望恰好 1 个 .fpk，实际 ${#FPK_FILES[@]} 个" >&2; exit 6; }
OUT="$APP_DIR/dist/$APP_KEY-$VERSION-$PLATFORM.fpk"
mv "${FPK_FILES[0]}" "$OUT"

log "artifact"
ls -la "$OUT"
sha256sum "$OUT" | tee "$OUT.sha256"
