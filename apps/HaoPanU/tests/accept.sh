#!/bin/bash
# ==============================================================================
# HaoPanU 验收阶梯 —— 安装到真机后跑：bash tests/accept.sh all
# 规范见 FnFactory/specs/acceptance.md。
#   1 status      应用在跑
#   2 endpoints   /api/health、首页、局域网 IP 都能通
#   3 auth        本应用无登录口令（AUTH_MODE=none）；改为验证写接口的默认防线
#   4 e2e         真实业务：/api/sources 能列出源，/api/search 返回 items+sources
#   5 lifecycle   stop 后端口释放、无残留进程；start 后就绪
#   6 ops         数据目录权限、日志轮转、卸载向导
# ==============================================================================
set -u

APPNAME="HaoPanU"
PREFIX="HAOPANU"
PKGVAR="${TRIM_PKGVAR:-/vol1/@appdata/$APPNAME}"
APPDEST="${TRIM_APPDEST:-/var/apps/$APPNAME/target}"
CONF="$PKGVAR/config.env"
SOURCES="$PKGVAR/sources.yaml"
LOG_FILE="$PKGVAR/info.log"
STAGE="${1:-all}"
PASS=0; FAIL=0

PORT=10022
ALLOW_TOGGLE=0
if [ -r "$CONF" ]; then
  # shellcheck disable=SC1090
  . "$CONF"
  PORT="${HAOPANU_PORT:-$PORT}"
  ALLOW_TOGGLE="${HAOPANU_ALLOW_TOGGLE:-$ALLOW_TOGGLE}"
fi
BASE="http://127.0.0.1:$PORT"
HEALTH="/api/health"
E2E_KEYWORD="${HAOPANU_E2E_KEYWORD:-三体}"
AUTH_MODE="none"   # 本应用没有登录口令（见 manifest 提示：勿暴露公网）

ok()    { PASS=$((PASS + 1)); printf '  [PASS] %s\n' "$1"; }
bad()   { FAIL=$((FAIL + 1)); printf '  [FAIL] %s\n' "$1"; }
skip()  { printf '  [SKIP] %s\n' "$1"; }
head2() { printf '\n── %s ──\n' "$1"; }
lan_ip() { ip -4 route get 1.1.1.1 2>/dev/null | sed -n 's/.*src \([0-9.]*\).*/\1/p' | head -n 1; }
jget() { python3 -c 'import json,sys;d=json.load(sys.stdin);print(eval(sys.argv[1],{"d":d}))' "$1" 2>/dev/null; }

need_cli() {
  [ "$(id -u)" = "0" ] && return 0
  echo "  [SKIP] $1 需要 root：appcenter-cli 非 root 会 panic（不是权限不足）"
  echo "         用 sudo bash tests/accept.sh $STAGE 重跑这一段；其余阶段可非 root 跑"
  return 1
}

stage_status() {
  head2 "阶段 1：应用状态"
  need_cli "状态查询" || return 0
  for _ in $(seq 1 15); do
    st="$(appcenter-cli status "$APPNAME" 2>/dev/null)"
    [ "$st" = "running" ] && break
    case "$st" in start|starting|start…) sleep 1 ;; *) break ;; esac
  done
  [ "$st" = "running" ] && ok "appcenter status = running" || bad "status = $st"
  pid="$(cat "$PKGVAR/app.pid" 2>/dev/null)"
  if [ -n "${pid:-}" ] && kill -0 "$pid" 2>/dev/null; then
    exe="$(readlink -f "/proc/$pid/exe" 2>/dev/null)"
    [ "$exe" = "$(readlink -f "$APPDEST/bin/haopanu" 2>/dev/null)" ] \
      && ok "pid=$pid 的 /proc/pid/exe 就是包内二进制（身份校验成立）" \
      || bad "pid=$pid 指向的 exe 不是包内二进制：$exe"
  else
    bad "pid 文件缺失或进程不在（$PKGVAR/app.pid）"
  fi
}

stage_endpoints() {
  head2 "阶段 2：端点"
  code="$(curl -s -o /dev/null -w '%{http_code}' "$BASE$HEALTH")"
  [ "$code" = "200" ] && ok "健康端点 $HEALTH = 200" || bad "健康端点 = $code"
  body="$(curl -s -m 5 "$BASE$HEALTH")"
  if [ "$(printf '%s' "$body" | jget 'd.get("ok")')" = "True" ]; then
    ok "/api/health 返回 ok=true（启用源 $(printf '%s' "$body" | jget 'd.get("enabled")') 个）"
  else
    bad "/api/health 返回体缺少 ok=true：$(printf '%s' "$body" | head -c 80)"
  fi
  code="$(curl -s -o /dev/null -w '%{http_code}' "$BASE/")"
  case "$code" in 200|301|302|303) ok "首页 = $code" ;; *) bad "首页 = $code" ;; esac
  code="$(curl -s -o /dev/null -w '%{http_code}' "$BASE/api/sources")"
  [ "$code" = "200" ] && ok "/api/sources = 200" || bad "/api/sources = $code"
  ip="$(lan_ip)"
  if [ -n "$ip" ]; then
    code="$(curl -s -o /dev/null -w '%{http_code}' -m 5 "http://$ip:$PORT$HEALTH")"
    [ "$code" = "200" ] && ok "局域网 IP 访问 = 200（$ip）" || bad "局域网 $ip = $code"
  else
    skip "取不到局域网 IP"
  fi
}

stage_auth() {
  head2 "阶段 3：写接口默认防线（无登录口令，网页端改配置默认关闭）"
  if [ "${ALLOW_TOGGLE:-0}" = "1" ]; then
    skip "已允许网页端开关数据源（HAOPANU_ALLOW_TOGGLE=1），跳过 403 负例"
  else
    code="$(curl -s -o /dev/null -w '%{http_code}' -X POST "$BASE/api/sources/ssgo")"
    [ "$code" = "403" ] && ok "未开启开关时 POST /api/sources/ssgo 被拒（403）" || bad "POST /api/sources/ssgo 返回 $code（应为 403）"
  fi
  code="$(curl -s -o /dev/null -w '%{http_code}' "$BASE/api/sources")"
  [ "$code" = "200" ] && ok "GET /api/sources 只读可访问（200）" || bad "GET /api/sources 返回 $code"
}

stage_e2e() {
  head2 "阶段 4：端到端（真实搜索）"
  body="$(curl -s -m 15 "$BASE/api/search?q=$(printf '%s' "$E2E_KEYWORD" | python3 -c 'import sys,urllib.parse;print(urllib.parse.quote(sys.stdin.read()))')")"
  if [ "$(printf '%s' "$body" | jget 'isinstance(d.get("items"), list)')" = "True" ]; then
    ok "/api/search?q=$E2E_KEYWORD 返回 items（$(printf '%s' "$body" | jget 'len(d.get("items") or [])') 条）"
    ok "响应带 sources 可观测字段（$(printf '%s' "$body" | jget 'len(d.get("sources") or [])') 个源）"
    if [ "$(printf '%s' "$body" | jget 'any(s.get("ok") for s in (d.get("sources") or []))')" = "True" ]; then
      ok "至少一个上游源成功返回（上游站点可用）"
    else
      bad "所有上游源都失败（检查 NAS 出网与 sources.yaml）"
    fi
  else
    bad "/api/search 返回体不是预期 JSON：$(printf '%s' "$body" | head -c 120)"
  fi
}

stage_lifecycle() {
  head2 "阶段 5：生命周期"
  need_cli "生命周期" || return 0
  appcenter-cli stop "$APPNAME" >/dev/null 2>&1
  for i in $(seq 1 20); do [ "$(appcenter-cli status "$APPNAME" 2>/dev/null)" = "stopped" ] && break; sleep 1; done
  [ "$(appcenter-cli status "$APPNAME" 2>/dev/null)" = "stopped" ] && ok "stop 后 status = stopped" || bad "stop 后仍不是 stopped"
  ss -ltn 2>/dev/null | grep -qE "[:.]${PORT}[[:space:]]" && bad "端口 $PORT 未释放" || ok "端口 $PORT 已释放"
  left="$(for p in $(ls /proc | grep -E '^[0-9]+$'); do
            e="$(readlink -f "/proc/$p/exe" 2>/dev/null)"
            c="$(readlink -f "/proc/$p/cwd" 2>/dev/null)"
            m="$(tr '\0' ' ' < "/proc/$p/cmdline" 2>/dev/null)"
            case "$e" in */"$APPNAME"/*) echo "$p"; continue ;; esac
            case "$c" in "$APPDEST"|"$APPDEST"/*) echo "$p"; continue ;; esac
            case "$m" in *"$APPDEST"*|*"$PKGVAR"*) echo "$p"; continue ;; esac
          done | head -n 1)"
  [ -z "$left" ] && ok "无残留进程" || bad "仍有残留进程 pid=$left"
  appcenter-cli start "$APPNAME" >/dev/null 2>&1
  for i in $(seq 1 45); do
    curl -fsS -m 1 "$BASE$HEALTH" >/dev/null 2>&1 && break; sleep 1
  done
  curl -fsS -m 2 "$BASE$HEALTH" >/dev/null 2>&1 && ok "start 后就绪" || bad "start 后未就绪"
}

stage_ops() {
  head2 "阶段 6：运维项"
  if [ -f "$SOURCES" ]; then
    mode=$(stat -c '%a' "$SOURCES" 2>/dev/null)
    [ -n "$mode" ] && [ $(( 0$mode & 0004 )) -ne 0 ] && ok "sources.yaml 权限 $mode（可读）" || bad "sources.yaml 权限 ${mode:-?}"
  else
    bad "缺少 $SOURCES"
  fi
  if [ -f "$LOG_FILE" ]; then
    mode=$(stat -c '%a' "$LOG_FILE" 2>/dev/null)
    [ -n "$mode" ] && [ $(( 0$mode & 0004 )) -ne 0 ] && ok "info.log 权限 $mode（可读）" || bad "info.log 权限 ${mode:-?}"
  else
    skip "info.log 尚未生成"
  fi
  grep -q 'info.log.1' "$APPDEST/cmd/main" 2>/dev/null && ok "日志轮转已实现（cmd/main）" || bad "cmd/main 缺少日志轮转"
  wiz="/var/apps/$APPNAME/wizard/uninstall"
  [ -f "$wiz" ] && grep -q wizard_uninstall_mode "$wiz" && ok "卸载向导存在" || bad "缺少卸载向导"
  [ -w "$PKGVAR" ] && ok "数据目录可写（$PKGVAR）" || skip "当前用户对 $PKGVAR 不可写（非应用用户运行属正常）"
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
