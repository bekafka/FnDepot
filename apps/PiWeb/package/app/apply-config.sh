#!/bin/bash
# ==============================================================================
# PiWeb · 向导值 → 配置文件（install_callback 与 config_callback 共用）
#
#   用法：apply-config.sh <install|config>
#
# 设计要点：
#   · 向导值一律当不可信字符串，用前重新校验；非法值显式失败，不静默用默认。
#   · 字段留空 = 保持当前值（首次安装时用默认值），误保存不会把端口重置回 30141。
#   · 口令落在 ${TRIM_PKGVAR}/piweb-password.txt（0600）+ config.env 里只写
#     PIWEB_PASSWORD_SET 标记，config.env 不含明文口令。
#   · 口令为空 = 不鉴权（允许），但要在日志里说清楚这等于把 root 交出去。
#   · App Center 不会把向导值传给 cmd/main，这是官方契约，所以必须自己转存到
#     config.env，由 cmd/main 读取。
# ==============================================================================
set -u

MODE="${1:-config}"
APPNAME="PiWeb"
PKGVAR="${TRIM_PKGVAR:?TRIM_PKGVAR is required}"
APPDEST="${TRIM_APPDEST:?TRIM_APPDEST is required}"
CONF="$PKGVAR/config.env"
PW_FILE="$PKGVAR/piweb-password.txt"
LOG="$PKGVAR/info.log"

DEFAULT_PORT=30141
DEFAULT_AGENT_DIR="/vol1/@appshare/PiWeb/.pi"

log() { printf '%s - [config] %s\n' "$(date '+%Y-%m-%d %H:%M:%S')" "$*" >> "$LOG"; }

read_conf() { # $1 = key
  [ -f "$CONF" ] || return 1
  sed -n "s/^$1=//p" "$CONF" | tail -n 1
}

resolve() { # $1=向导变量名 $2=config key $3=默认值
  local wizard_value="${!1:-}"
  if [ -n "$wizard_value" ]; then printf '%s' "$wizard_value"; return 0; fi
  local saved
  saved="$(read_conf "$2" || true)"
  if [ -n "$saved" ]; then printf '%s' "$saved"; return 0; fi
  printf '%s' "$3"
}

expand_tilde() { # $1 = 路径；~ 展开成 $HOME（应用以 root 运行 → /root）
  case "$1" in
    "~")   printf '%s' "${HOME:-/root}" ;;
    "~/"*) printf '%s/%s' "${HOME:-/root}" "${1#\~/}" ;;
    *)     printf '%s' "$1" ;;
  esac
}

valid_port() { case "$1" in ''|*[!0-9]*) return 1 ;; esac; [ "$1" -ge 1 ] && [ "$1" -le 65535 ]; }

# ── 收集 ───────────────────────────────────────────────────────────────────────
PORT="$(resolve wizard_port PIWEB_PORT $DEFAULT_PORT)"
AGENT_DIR="$(resolve wizard_agent_dir PIWEB_AGENT_DIR $DEFAULT_AGENT_DIR)"
LAN_ACCESS="$(resolve wizard_lan_access PIWEB_LAN_ACCESS true)"
PASSWORD="${wizard_password:-}"

# 先把 ~ 展开，再做绝对路径校验
if [ "$AGENT_DIR" != "$(expand_tilde "$AGENT_DIR")" ]; then
  EXPANDED="$(expand_tilde "$AGENT_DIR")"
  log "引擎配置目录：$AGENT_DIR → $EXPANDED（~ 指 ${HOME:-/root}）"
  AGENT_DIR="$EXPANDED"
fi

valid_port "$PORT" || { log "非法端口 wizard_port=$PORT"; exit 1; }
case "$AGENT_DIR" in
  /*) ;;
  *) log "引擎配置目录必须是绝对路径：$AGENT_DIR"; exit 1 ;;
esac
# 容忍用户顺手写成 .pi/ 而不是 .pi/agent/
case "$AGENT_DIR" in
  */.pi) log "提示：$AGENT_DIR 看起来是 .pi/ 目录，自动补成 $AGENT_DIR/agent"; AGENT_DIR="$AGENT_DIR/agent" ;;
esac
AGENT_DIR="${AGENT_DIR%/}"
case "$LAN_ACCESS" in true|false) ;; *) log "wizard_lan_access 非法：$LAN_ACCESS"; exit 1 ;; esac

# 口令：只取首行，去掉 CR 与首尾空白
PASSWORD="$(printf '%s' "$PASSWORD" | head -n 1 | tr -d '\r' | sed -e 's/^[[:space:]]*//' -e 's/[[:space:]]*$//')"

port_owner() {
  ss -ltnp 2>/dev/null | grep -E "[:.]${1}[[:space:]]" \
    | sed -n 's/.*users:(("\([^"]*\)".*/\1/p' | head -n 1
}
port_owner_pid() {
  ss -ltnp 2>/dev/null | grep -E "[:.]${1}[[:space:]]" \
    | sed -n 's/.*pid=\([0-9]*\).*/\1/p' | head -n 1
}
# 占端口的会不会就是本应用自己（改配置时不重启、只重写 config.env 的那种）
port_owner_is_self() {
  local opid cwd apex
  opid="$(port_owner_pid "$PORT")"
  [ -n "$opid" ] || return 1
  cwd="$(readlink -f "/proc/$opid/cwd" 2>/dev/null)"
  [ -n "$cwd" ] || return 1
  apex="$(readlink -f "$APPDEST" 2>/dev/null)"
  [ -n "$apex" ] || return 1
  case "$cwd" in "$apex"|"$apex"/*) return 0 ;; esac
  return 1
}
port_free() {
  ss -ltn 2>/dev/null | grep -qE "[:.]${1}[[:space:]]" && return 1
  return 0
}

owner="$(port_owner "$PORT")"
if [ -n "$owner" ]; then
  if port_owner_is_self; then
    : # 自己占着自己，正常（改配置时服务通常还在跑）
  elif [ "$MODE" = "install" ] && [ "$PORT" = "$DEFAULT_PORT" ]; then
    # 默认端口被别的程序占着：装的时候就换一个，别让用户装完点图标只看到「启动失败」
    alt=$((PORT + 1))
    while [ "$alt" -le $((PORT + 30)) ]; do
      if port_free "$alt"; then
        log "提示：默认端口 $PORT 已被占用（$owner），自动改用 $alt（可在应用设置里改回）"
        PORT="$alt"
        owner=""
        break
      fi
      alt=$((alt + 1))
    done
    [ -n "$owner" ] && log "警告：端口 $PORT 已被占用（$owner），应用启动会失败，请换一个端口"
  else
    log "警告：端口 $PORT 已被占用（$owner），应用启动会失败，请换一个端口"
  fi
fi

# ── 口令处理 ───────────────────────────────────────────────────────────────────
PASSWORD_SET="$(read_conf PIWEB_PASSWORD_SET || true)"
if [ -n "$PASSWORD" ]; then
  if [ "${#PASSWORD}" -lt 8 ]; then
    log "警告：口令只有 ${#PASSWORD} 位，建议 8 位以上（已按你填的保存）"
  fi
  umask 077
  printf '%s\n' "$PASSWORD" > "$PW_FILE" || { log "写入口令文件失败：$PW_FILE"; exit 1; }
  chmod 600 "$PW_FILE" 2>/dev/null || true
  PASSWORD_SET="1"
  log "已设置访问口令"
elif [ "$MODE" = "install" ]; then
  rm -f "$PW_FILE"
  PASSWORD_SET="0"
  log "未设置访问口令：打开网页即进入（等同无鉴权，请勿暴露到不可信网络）"
else
  [ -n "$PASSWORD_SET" ] || PASSWORD_SET="0"
  log "口令留空：保持原状态"
fi

# ── 落盘 ───────────────────────────────────────────────────────────────────────
umask 022
mkdir -p "$PKGVAR" "$AGENT_DIR" 2>/dev/null || log "警告：引擎配置目录创建失败 $AGENT_DIR"

{
  printf 'PIWEB_PORT=%s\n' "$PORT"
  printf 'PIWEB_AGENT_DIR=%s\n' "$AGENT_DIR"
  printf 'PIWEB_LAN_ACCESS=%s\n' "$LAN_ACCESS"
  printf 'PIWEB_ALLOWED_HOSTS=%s\n' "$(resolve wizard_allowed_hosts PIWEB_ALLOWED_HOSTS '')"
  printf 'PIWEB_PASSWORD_SET=%s\n' "$PASSWORD_SET"
  printf 'PIWEB_IDLE_TIMEOUT_MS=0\n'
  printf 'PIWEB_MAX_OLD_SPACE=1024\n'
  printf 'PIWEB_CODEMODE_WORKERS=2\n'
  printf 'PIWEB_NODE_MAJOR=26\n'
  printf 'PIWEB_FIX_PERMISSIONS=0\n'
} > "$CONF" || { log "写入 $CONF 失败"; exit 1; }

log "配置已写入：port=$PORT agent_dir=$AGENT_DIR lan=$LAN_ACCESS password_set=$PASSWORD_SET"
exit 0
