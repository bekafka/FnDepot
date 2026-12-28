# shellcheck shell=bash
# ==============================================================================
# 共享的 GitHub Release 资产下载 / 校验函数
# 被 apps/{pnpm,uvbin,bunjs,gh-cli}/packaging/build.sh source。
#
# 调用方先设置：GITHUB_TOKEN（可选，提高 api.github.com 配额）；然后调
#   release_curl_init <代理URL可为空> [超时秒数=1200]
# 提供的函数：
#   fetch <url> <dest>                  下载（已有非空缓存则复用），失败返回非零并打印诊断
#   release_asset_digest <meta.json> <资产名>   从 release 元数据取 sha256 摘要（可能为空）
#   verify_sha256 <文件> <期望sha256>   比对失败退出 4；成功打印实际 sha256
#   check_elf_arch <文件> <ARCH>        核对 e_machine；失败退出 6；成功打印 e_machine
# ==============================================================================

release_curl_init() {
  local proxy="${1:-}" timeout="${2:-1200}"
  CURL=(curl -fsSL --retry 3 --retry-delay 2 --retry-connrefused -m "$timeout")
  [ -n "$proxy" ] && CURL+=(--proxy "$proxy")
  # 未认证调 api.github.com 只有 60 次/小时（按出口 IP），共享 NAT 会被打光导致随机 403；
  # CI 由 _build-fpk.yml 注入只读 GITHUB_TOKEN（限额 5000 次/小时）。
  if [ -n "${GITHUB_TOKEN:-}" ]; then
    CURL+=(-H "Authorization: Bearer ${GITHUB_TOKEN}")
  fi
}

fetch() { # $1=url $2=dest
  local url="$1" dest="$2" err rc=0
  if [ -s "$dest" ]; then
    printf '缓存命中：%s\n' "$(basename "$dest")"
    return 0
  fi
  rm -f "$dest.part"
  printf '下载 %s\n' "$url"
  err="$(mktemp)"
  "${CURL[@]}" -o "$dest.part" "$url" 2>"$err" || rc=$?
  if [ "$rc" -ne 0 ]; then
    rm -f "$dest.part"
    cat "$err" >&2
    if [ "$rc" -eq 22 ] && grep -q ' 403' "$err"; then
      printf '%s\n' \
        "下载被拒（HTTP 403）：$url" \
        "  多半是 api.github.com 未认证限流（60 次/小时/IP）；请确认 GITHUB_TOKEN 已注入（限额 5000 次/小时）。" >&2
    elif [ "$rc" -eq 28 ]; then
      printf '下载超时：%s\n' "$url" >&2
    fi
    rm -f "$err"
    return "$rc"
  fi
  rm -f "$err"
  mv -f "$dest.part" "$dest"
}

release_asset_digest() { # $1=release json $2=asset name
  python3 - "$1" "$2" <<'PY'
import json, sys
try:
    data = json.load(open(sys.argv[1], encoding="utf-8"))
except Exception:
    raise SystemExit(0)
asset = sys.argv[2]
for entry in data.get("assets", []) or []:
    if entry.get("name") == asset:
        digest = entry.get("digest") or ""
        if digest.startswith("sha256:"):
            print(digest.split(":", 1)[1])
        break
PY
}

verify_sha256() { # $1=file $2=expected
  local file="$1" expected="$2" actual
  actual="$(sha256sum "$file" | awk '{print $1}')"
  if [ "$actual" != "$expected" ]; then
    printf 'sha256 不符：期望 %s 实际 %s（上游可能重传了资产，删缓存重试）\n' "$expected" "$actual" >&2
    return 4
  fi
  printf '%s' "$actual"
}

check_elf_arch() { # $1=file $2=ARCH (arm64|amd64)
  local file="$1" arch="$2" want machine
  case "$arch" in
    arm64) want="b700" ;;
    amd64) want="3e00" ;;
    *) printf 'unsupported ARCH=%s\n' "$arch" >&2; return 2 ;;
  esac
  # ELF e_machine（偏移 18 字节，小端）：0xB7=aarch64，0x3E=x86-64
  machine="$(od -An -tx1 -j18 -N2 "$file" | tr -d ' \n')"
  if [ "$machine" != "$want" ]; then
    printf 'ELF 架构与 ARCH=%s 不符（e_machine=%s，期望 %s）\n' "$arch" "$machine" "$want" >&2
    return 6
  fi
  printf '%s' "$machine"
}
