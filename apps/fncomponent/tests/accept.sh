#!/bin/bash
# fncomponent 验收阶梯 —— 安装到真机后跑：bash tests/accept.sh all
# 规范见 FnFactory/specs/acceptance.md
# 本应用无鉴权（只读静态页），阶段 3 按规范跳过。
set -u

APPNAME="fncomponent"
PREFIX="FNCOMPONENT"
PKGVAR="/vol1/@appdata/fncomponent"
PORT="28996"
GATEWAY_PREFIX="/app/fncomponent"
LOG_FILE="$PKGVAR/info.log"
STAGE="${1:-all}"
PASS=0; FAIL=0

# 用户可能改过端口：优先读 config.env 里的 PREFIX_*，不要用写包时的快照。
if [ -r "$PKGVAR/config.env" ]; then
  # shellcheck disable=SC1090
  . "$PKGVAR/config.env"
fi
var="${PREFIX}_PORT";     [ -n "${!var:-}" ] && PORT="${!var}"
var="${PREFIX}_GATEWAY_PREFIX"; [ -n "${!var:-}" ] && GATEWAY_PREFIX="${!var}"
BASE="http://127.0.0.1:$PORT"

# target 目录：装到应用中心时 /var/apps/<app>/target 是指向 /vol1/@appcenter/<app> 的软链；
# 命令与向导在 /var/apps/<app>/cmd、/var/apps/<app>/wizard，不在 target 里。
# 注意别用继承来的 TRIM_APPDEST：在飞牛应用里跑这个脚本时它指向调用方应用自己的目录。
APPDEST=""
for cand in "/var/apps/$APPNAME/target" "/vol1/@appcenter/$APPNAME" "/vol1/@appcenter/$APPNAME/target"; do
  if [ -f "$cand/server/serve.py" ]; then APPDEST="$(readlink -f "$cand")"; break; fi
done
CMD_DIR="/var/apps/$APPNAME"
[ -f "$CMD_DIR/cmd/main" ] || CMD_DIR="$APPDEST"
SOCK="${APPDEST:-/nonexistent}/app.sock"

ok()  { PASS=$((PASS + 1)); printf '  [PASS] %s\n' "$1"; }
bad() { FAIL=$((FAIL + 1)); printf '  [FAIL] %s\n' "$1"; }
head2() { printf '\n── %s ──\n' "$1"; }
lan_ip() { ip -4 route get 1.1.1.1 2>/dev/null | sed -n 's/.*src \([0-9.]*\).*/\1/p' | head -n 1; }
http() { curl -s -o /dev/null -m 3 -w '%{http_code}' "$1" 2>/dev/null; }
sock_http() {
  [ -S "$SOCK" ] || { printf 'nosock'; return 0; }
  curl -s -o /dev/null -m 3 -w '%{http_code}' --unix-socket "$SOCK" "http://localhost$1" 2>/dev/null
}

stage_status() {
  head2 "阶段 1：应用状态"
  st="$(appcenter-cli status "$APPNAME" 2>/dev/null)"
  [ "$st" = "running" ] && ok "appcenter status = running" || bad "status = $st"
}

stage_endpoints() {
  head2 "阶段 2：端点"
  code="$(http "$BASE/healthz")"
  [ "$code" = "200" ] && ok "/healthz = 200（TCP $PORT）" || bad "/healthz = $code"
  code="$(sock_http "$GATEWAY_PREFIX/healthz")"
  case "$code" in
    200) ok "网关 socket $SOCK 上 $GATEWAY_PREFIX/healthz = 200" ;;
    nosock) bad "socket 不存在：$SOCK（微应用没握手成功）" ;;
    *) bad "socket healthz = $code" ;;
  esac
  code="$(http "$BASE/")"
  case "$code" in
    200|301|302|303) ok "首页 = $code" ;;
    *)               bad "首页 = $code" ;;
  esac
  code="$(sock_http "$GATEWAY_PREFIX/")"
  [ "$code" = "200" ] && ok "socket 上前缀首页 = 200（PREFIX 剥离正确）" || bad "socket 首页 = $code"
  ip="$(lan_ip)"
  if [ -n "$ip" ]; then
    code="$(http "http://$ip:$PORT/healthz")"
    [ "$code" = "200" ] && ok "局域网 IP 访问 = 200（$ip）" || bad "局域网 $ip = $code"
  else
    echo "  [SKIP] 取不到局域网 IP"
  fi
}

stage_auth() {
  head2 "阶段 3：鉴权"
  echo "  [SKIP] 只读静态组件库，设计上无鉴权（AUTH_MODE=none）"
}

stage_e2e() {
  head2 "阶段 4：端到端（页面与静态资源）"
  body="$(curl -s -m 5 "$BASE/")"
  case "$body" in
    *"<title>fnOS组件库</title>"*) ok "首页标题正确" ;;
    *) bad "首页标题不对：$(printf '%s' "$body" | grep -o '<title>[^<]*</title>' | head -n 1)" ;;
  esac
  for f in fncomponent.css app.js views.js core/dom.js core/icons.js ui/atoms.js \
           ui/form.js ui/data.js ui/feedback.js ui/nav.js ui/shell.js ui/demo.js; do
    code="$(http "$BASE/$f")"
    [ "$code" = "200" ] || bad "静态资源 /$f = $code"
  done
  [ "$FAIL" -eq 0 ] && ok "12 个静态资源全部 200"
  code="$(sock_http "$GATEWAY_PREFIX/ui/atoms.js")"
  [ "$code" = "200" ] && ok "socket 上带前缀的资源 = 200" || bad "socket 资源 = $code"
  code="$(http "$BASE/no-such-file")"
  [ "$code" = "404" ] && ok "不存在的路径 = 404" || bad "不存在的路径 = $code"
  # 目录穿越：SimpleHTTPRequestHandler 会归一化，确保没有把 target 目录暴露出来
  code="$(http "$BASE/../manifest")"
  [ "$code" = "404" ] && ok "目录穿越被挡住（../manifest = 404）" || bad "目录穿越未挡住（= $code）"
}

stage_lifecycle() {
  head2 "阶段 5：生命周期"
  appcenter-cli stop "$APPNAME" >/dev/null 2>&1
  for _ in $(seq 1 20); do [ "$(appcenter-cli status "$APPNAME" 2>/dev/null)" = "stopped" ] && break; sleep 1; done
  [ "$(appcenter-cli status "$APPNAME" 2>/dev/null)" = "stopped" ] && ok "stop 后 status = stopped" || bad "stop 后仍不是 stopped"
  ss -ltn 2>/dev/null | grep -qE "[:.]${PORT}[[:space:]]" && bad "端口 $PORT 未释放" || ok "端口 $PORT 已释放"
  [ -S "$SOCK" ] && bad "socket 未清理：$SOCK" || ok "socket 已清理"
  left="$(for p in $(ls /proc | grep -E '^[0-9]+$'); do
            c="$( { tr '\0' ' ' < "/proc/$p/cmdline"; } 2>/dev/null )"
            case "$c" in *"${APPDEST}/server/serve.py"*) echo "$p"; break ;; esac
          done)"
  [ -z "$left" ] && ok "无残留进程" || bad "仍有残留进程 pid=$left"
  appcenter-cli start "$APPNAME" >/dev/null 2>&1
  for _ in $(seq 1 45); do curl -fsS -m 1 "$BASE/healthz" >/dev/null 2>&1 && break; sleep 1; done
  curl -fsS -m 2 "$BASE/healthz" >/dev/null 2>&1 && ok "start 后就绪" || bad "start 后未就绪"
  # 再 start 一次必须幂等（不能起第二个进程）
  appcenter-cli start "$APPNAME" >/dev/null 2>&1; sleep 2
  n="$(for p in $(ls /proc | grep -E '^[0-9]+$'); do
         c="$( { tr '\0' ' ' < "/proc/$p/cmdline"; } 2>/dev/null )"
         case "$c" in *"${APPDEST}/server/serve.py"*) echo x ;; esac
       done | wc -l)"
  [ "$n" = "1" ] && ok "重复 start 幂等（进程数 1）" || bad "重复 start 后进程数 $n"
}

stage_ops() {
  head2 "阶段 6：运维项"
  [ -f "$PKGVAR/config.env" ] && ok "config.env 已落盘" || bad "缺少 $PKGVAR/config.env"
  grep -q "^${PREFIX}_PORT=" "$PKGVAR/config.env" 2>/dev/null \
    && ok "config.env 带 ${PREFIX}_PORT" || bad "config.env 缺少 ${PREFIX}_PORT"
  [ -f "$LOG_FILE" ] && ok "info.log 存在" || bad "缺少 $LOG_FILE"
  grep -q "info.log.1" "$CMD_DIR/cmd/main" 2>/dev/null \
    && ok "日志轮转已实现" || bad "cmd/main 里没有 info.log.1 轮转"
  wiz="$CMD_DIR/wizard/uninstall"
  [ -f "$wiz" ] && grep -q wizard_uninstall_mode "$wiz" && ok "卸载向导存在" || bad "缺少卸载向导"
  [ -f "$APPDEST/share/PROVENANCE.json" ] && ok "PROVENANCE.json 在包里" || echo "  [SKIP] 没有 PROVENANCE.json（本地调试包？）"
  grep -q '"ok": true' <<<"$(curl -s -m 3 "$BASE/healthz")" && ok "/healthz 返回 JSON" || bad "/healthz 不是 JSON"
}

case "$STAGE" in
  status)    stage_status ;;
  endpoints) stage_status; stage_endpoints ;;
  auth)      stage_status; stage_auth ;;
  e2e)       stage_status; stage_endpoints; stage_auth; stage_e2e ;;
  lifecycle) stage_status; stage_lifecycle ;;
  ops)       stage_status; stage_ops ;;
  all)       stage_status; stage_endpoints; stage_auth; stage_e2e; stage_lifecycle; stage_ops ;;
  *)         echo "usage: $0 {status|endpoints|auth|e2e|lifecycle|ops|all}"; exit 2 ;;
esac

printf '\n=== 结果：PASS=%d FAIL=%d ===\n' "$PASS" "$FAIL"
[ "$FAIL" -eq 0 ] || exit 1
