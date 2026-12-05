#!/usr/bin/env bash
# ==============================================================================
# Pi Web Server payload 生产（零编译）
#
# 入参（CI 由 _build-fpk.yml 传，本地由 build-local.sh 传）：
#   ARCH          amd64 | arm64
#   VERSION       上游 npm/镜像 tag（如 0.20.0，不带 v）
#   PAYLOAD_DIR   产物落点，里面出 server.tar.gz
#
# 这条流水线全是文件操作，不做任何编译：
#   ① 从 ghcr.io/agegr/pi-web:<VERSION> 的 <arch> 层里取出镜像自带的 /app
#      （上游 CI 已经 npm ci 过，node_modules 是现成的、原生件也是预编译的）
#   ② 瘦身：干掉 source map / *.d.ts / 测试与文档——这些运行期一律不读
#   ③ 自检：入口文件在、package.json 版本对、原生件架构对且不超 glibc 2.36
#   ④ 打成 server.tar.gz（FPK 里就是这一个文件，安装时解到 target/server）
#
# 为什么可信：JS 产物来自上游官方镜像（同 tag 的同一套 CI）；平台相关的原生件
#   只有 node-pty（N-API）与 Next 的 SWC（napi-rs），镜像里按架构各存一份，
#   我们只取 arm64 那份，不重新编译。
# ==============================================================================
set -euo pipefail

ARCH="${ARCH:?ARCH is required (amd64|arm64)}"
VERSION="${VERSION:?VERSION is required (upstream tag, e.g. 0.20.0)}"
PAYLOAD_DIR="${PAYLOAD_DIR:?PAYLOAD_DIR is required}"

IMAGE_REPO="${IMAGE_REPO:-agegr/pi-web}"
IMAGE_REGISTRY="${IMAGE_REGISTRY:-ghcr.io}"

case "$ARCH" in
  arm64) IMAGE_ARCH="arm64"; EXPECT_ELF="AArch64" ;;
  amd64) IMAGE_ARCH="amd64"; EXPECT_ELF="x86-64" ;;
  *) echo "unsupported ARCH=$ARCH" >&2; exit 2 ;;
esac

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
APP_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
WORK="${PIWEB_BUILD_WORK:-$APP_ROOT/.build}"
SERVER="$WORK/server"
MAX_GLIBC="${MAX_GLIBC:-2.36}"

log() { printf '\n\033[1m== [%s] %s\033[0m\n' "$(date +%H:%M:%S)" "$*"; }

require() {
  command -v "$1" >/dev/null 2>&1 || { echo "missing required tool: $1" >&2; exit 3; }
}
require python3
require tar
require gzip
require sha256sum

# 镜像层可能是 zstd 压缩（Python 3.13 的 tarfile 不认）。CI runner 不一定自带，
# 拿不到就装一个；装不上就报清楚，不要留一个模糊的 FileNotFoundError。
if ! command -v zstd >/dev/null 2>&1; then
  if command -v apt-get >/dev/null 2>&1; then
    sudo -n apt-get install -y zstd >/dev/null 2>&1 || true
  fi
fi
require zstd

mkdir -p "$WORK" "$PAYLOAD_DIR"

# ── ① 取镜像里的 /app ─────────────────────────────────────────────────────────
if [ ! -f "$SERVER/bin/pi-web.js" ]; then
  log "extracting $IMAGE_REGISTRY/$IMAGE_REPO:$VERSION (linux/$IMAGE_ARCH) prefix app/"
  python3 "$SCRIPT_DIR/tools/oci-extract.py" \
    --registry "$IMAGE_REGISTRY" --repo "$IMAGE_REPO" --tag "$VERSION" \
    --arch "$IMAGE_ARCH" --prefix "app/" --outdir "$SERVER"
else
  log "reusing cached extract at $SERVER"
fi

[ -f "$SERVER/bin/pi-web.js" ] || { echo "extract has no bin/pi-web.js" >&2; exit 4; }
[ -f "$SERVER/package.json" ] || { echo "extract has no package.json" >&2; exit 4; }

IMAGE_VERSION="$(python3 -c 'import json,sys;print(json.load(open(sys.argv[1]))["version"])' "$SERVER/package.json")"
[ "$IMAGE_VERSION" = "$VERSION" ] || {
  echo "version mismatch: image=$IMAGE_VERSION expected=$VERSION" >&2; exit 4; }
log "image app version = $IMAGE_VERSION"

SIZE_RAW="$(du -sm "$SERVER" | cut -f1)"
log "extracted size: ${SIZE_RAW} MiB"

# ── ② 瘦身 ────────────────────────────────────────────────────────────────────
# 只删运行期确定不读的东西。删完要能通过第 ③ 步的自检，过不了就说明删多了。
log "pruning source maps / typings / tests / docs"
BEFORE="$(du -sm "$SERVER" | cut -f1)"
find "$SERVER" -type f \( -name '*.map' -o -name '*.d.ts' -o -name '*.d.mts' -o -name '*.d.cts' \) -delete 2>/dev/null || true
find "$SERVER/node_modules" -type d \( -name 'test' -o -name 'tests' -o -name '__tests__' -o -name 'test-fixtures' \) -prune -exec rm -rf {} + 2>/dev/null || true
find "$SERVER/node_modules" -type f \( -name '*.md' -o -name '*.markdown' -o -name 'CHANGELOG*' -o -name 'LICENSE*' -o -name '*.tsbuildinfo' \) -delete 2>/dev/null || true
rm -rf "$SERVER/node_modules/.cache" 2>/dev/null || true
AFTER="$(du -sm "$SERVER" | cut -f1)"
log "pruned: ${BEFORE} MiB -> ${AFTER} MiB (freed $((BEFORE - AFTER)) MiB)"

# ── ③ 自检 ────────────────────────────────────────────────────────────────────
log "self-check"
[ -f "$SERVER/.next/BUILD_ID" ] || { echo "missing .next/BUILD_ID（不是完整的 next 构建产物）" >&2; exit 5; }
[ -d "$SERVER/node_modules/next" ] || { echo "missing node_modules/next" >&2; exit 5; }

PTY_BIN="$SERVER/node_modules/node-pty/prebuilds/linux-$([ "$ARCH" = "arm64" ] && echo arm64 || echo x64)/pty.node"
[ -f "$PTY_BIN" ] || {
  echo "missing node-pty prebuild for linux/$ARCH: $PTY_BIN" >&2
  ls "$SERVER/node_modules/node-pty/prebuilds" 2>/dev/null >&2 || true
  exit 5
}

python3 - "$PTY_BIN" "$ARCH" "$MAX_GLIBC" <<'PY'
import re, struct, sys

path, arch, max_glibc = sys.argv[1], sys.argv[2], sys.argv[3]
machine_want = 0xB7 if arch == "arm64" else 0x3E  # EM_AARCH64 / EM_X86_64
with open(path, "rb") as handle:
    head = handle.read(20)
if head[:4] != b"\x7fELF":
    sys.exit(f"{path}: not an ELF file")
machine = struct.unpack("<H", head[18:20])[0]
if machine != machine_want:
    sys.exit(f"{path}: ELF machine {machine:#x} != expected {machine_want:#x}")

# glibc 符号版本扫描：飞牛是 glibc 2.36，超过就起不来
blob = open(path, "rb").read()
found = {tuple(map(int, m.split(b"."))) for m in re.findall(rb"GLIBC_(\d+\.\d+)", blob)}
if found:
    worst = max(found)
    worst_s = ".".join(map(str, worst))
    limit = tuple(map(int, max_glibc.split(".")))
    if worst > limit:
        sys.exit(f"{path}: needs GLIBC_{worst_s} > limit {max_glibc}")
    print(f"{path}: ELF machine ok, max GLIBC_{worst_s} <= {max_glibc}")
else:
    print(f"{path}: ELF machine ok, no glibc version pins")
PY

# 敏感文件 / 意外凭据
if grep -rIl -E '(vmh|ghp|gho|github_pat)_[A-Za-z0-9]{20,}|sk-[A-Za-z0-9]{20,}' "$SERVER" 2>/dev/null | head -5 | grep -q .; then
  echo "疑似凭据出现在载荷里，拒绝出包：" >&2
  grep -rIl -E '(vmh|ghp|gho|github_pat)_[A-Za-z0-9]{20,}|sk-[A-Za-z0-9]{20,}' "$SERVER" 2>/dev/null | head -5 >&2
  exit 6
fi

# ── ④ 打包 ────────────────────────────────────────────────────────────────────
log "packing server.tar.gz"
TARBALL="$PAYLOAD_DIR/server.tar.gz"
rm -f "$TARBALL"
# --owner/--group=0：应用以 root 跑，装完别再留构建机的 uid（不然 target 里全是 uid 1000）
tar --owner=0 --group=0 -czf "$TARBALL" -C "$WORK" server
TAR_SIZE="$(du -m "$TARBALL" | cut -f1)"
TAR_SHA="$(sha256sum "$TARBALL" | cut -d' ' -f1)"
log "server.tar.gz = ${TAR_SIZE} MiB sha256=$TAR_SHA"

python3 - "$TARBALL" "$PAYLOAD_DIR/PROVENANCE.json" "$IMAGE_REGISTRY" "$IMAGE_REPO" "$VERSION" "$ARCH" "$TAR_SIZE" "$TAR_SHA" "$SERVER" <<'PY'
import json, os, sys

tarball, out, registry, repo, version, arch, size, sha, server = sys.argv[1:10]
digest_file = os.path.join(os.path.dirname(server), "server.digest")
digest = json.load(open(digest_file)) if os.path.exists(digest_file) else {}
pkg = json.load(open(os.path.join(server, "package.json")))
payload = {
    "app": "PiWeb",
    "upstream_version": version,
    "source": {
        "image": f"{registry}/{repo}:{version}",
        "arch": arch,
        "manifest_digest": digest.get("manifest_digest"),
        "config_digest": digest.get("config_digest"),
        "npm_package": pkg.get("name"),
        "npm_version": pkg.get("version"),
    },
    "engines": pkg.get("engines"),
    "payload": {"file": "server.tar.gz", "size_mib": int(size), "sha256": sha},
    "build": {"produced_by": "FnDepot/apps/PiWeb/packaging/build.sh", "compiled": False},
}
with open(out, "w", encoding="utf-8") as handle:
    json.dump(payload, handle, indent=2, ensure_ascii=False)
    handle.write("\n")
print(json.dumps(payload, indent=2, ensure_ascii=False))
PY

log "done: $TARBALL"
