#!/usr/bin/env bash
# FnComponent payload producer：把仓里检入的静态组件库 + 只读 Python 服务拷进 fnOS 应用载荷。
# 桌面入口（app/ui/config 与图标）是检入的模板文件，随 package/app 一起进包；
# 这里只产 server/ 与 www/ 两块载荷。
set -euo pipefail

ARCH="${ARCH:?ARCH is required (arm64|amd64)}"
VERSION="${VERSION:?VERSION is required}"
PAYLOAD_DIR="${PAYLOAD_DIR:?PAYLOAD_DIR is required}"
PLATFORM="${PLATFORM:-arm}"
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SRC="$ROOT/payload"
APP_KEY="FnComponent"

case "$ARCH" in
  arm64) [ "$PLATFORM" = "arm" ] || { echo "arch arm64 对应 platform arm（got $PLATFORM）" >&2; exit 2; } ;;
  amd64) [ "$PLATFORM" = "x86" ] || { echo "arch amd64 对应 platform x86（got $PLATFORM）" >&2; exit 2; } ;;
  *)     echo "unsupported ARCH=$ARCH（只出 arm64 / amd64）" >&2; exit 2 ;;
esac

for f in server/serve.py www/index.html www/app.js www/views.js www/fncomponent.css; do
  [ -f "$SRC/$f" ] || { echo "missing payload file: $SRC/$f" >&2; exit 3; }
done

mkdir -p "$PAYLOAD_DIR" "$PAYLOAD_DIR/share"
cp -a "$SRC/." "$PAYLOAD_DIR/"
chmod 0755 "$PAYLOAD_DIR/server/serve.py"

INDEX_SHA="$(sha256sum "$PAYLOAD_DIR/www/index.html" | awk '{print $1}')"
SERVE_SHA="$(sha256sum "$PAYLOAD_DIR/server/serve.py" | awk '{print $1}')"
cat > "$PAYLOAD_DIR/share/PROVENANCE.json" <<JSON
{
  "app": "${APP_KEY}",
  "package_version": "${VERSION}",
  "project": "https://github.com/bekafka/FnDepot/tree/main/apps/${APP_KEY}",
  "source_author": "bekafka",
  "payload": {
    "kind": "checked-in-static-component-library-and-python-service",
    "index": "www/index.html",
    "index_sha256": "${INDEX_SHA}",
    "serve_sha256": "${SERVE_SHA}",
    "arch": "${ARCH}",
    "platform": "${PLATFORM}",
    "runtime": "/usr/bin/python3 (fnOS 自带，不依赖 nodejs 依赖包)",
    "note": "纯静态只读组件库；网关走 ${TRIM_APPDEST:-target}/app.sock，TCP 端口仅调试"
  }
}
JSON
printf 'FnComponent payload ready: %s (%s/%s, index sha256 %s)\n' \
  "$VERSION" "$ARCH" "$PLATFORM" "$INDEX_SHA"
