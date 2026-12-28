#!/bin/bash
# ==============================================================================
# HaoPanU · 向导值 → 运行时配置（install_callback / config_callback / upgrade_callback 共用）
#
#   用法：apply-config.sh <install|config|upgrade>
#
# 设计要点：
#   · 应用中心不会把向导值传给 cmd/main（官方契约），所以在这里转存成
#     ${TRIM_PKGVAR}/config.env，cmd/main 启动时 source 它。
#   · 端口/监听地址非法时显式失败，不静默回落默认值；config/upgrade 模式下
#     「留空 / keep = 保持当前值」，设置页误保存不会把端口改回去。
#   · 数据源配置 sources.yaml 只在不存在时从包内 defaults/ 种一份默认值，
#     之后一字不改 —— 用户自己调过的数据源开关不能被升级覆盖。
#   · 桌面入口 app/ui/config 里写「实际端口」而不是 ${wizard_port}：
#     飞牛的入口占位符只在安装时可用，设置页改端口后必须同步重写，否则点图标会 404。
# ==============================================================================
set -u

MODE="${1:-install}"
APPNAME="HaoPanU"
PKGVAR="${TRIM_PKGVAR:?TRIM_PKGVAR is required}"
APPDEST="${TRIM_APPDEST:?TRIM_APPDEST is required}"

CONF="$PKGVAR/config.env"
LOG="$PKGVAR/info.log"
SOURCES="$PKGVAR/sources.yaml"
DEFAULT_SOURCES="$APPDEST/defaults/sources.yaml"
UI_CONFIG="$APPDEST/ui/config"

DEFAULT_PORT=10022
DEFAULT_LISTEN="0.0.0.0"

log() {
  printf '%s - [config:%s] %s\n' "$(date '+%Y-%m-%d %H:%M:%S')" "$MODE" "$*" >> "$LOG" 2>/dev/null || true
  if [ -n "${TRIM_TEMP_LOGFILE:-}" ]; then
    printf '%s - [config:%s] %s\n' "$(date '+%Y-%m-%d %H:%M:%S')" "$MODE" "$*" >> "$TRIM_TEMP_LOGFILE" 2>/dev/null || true
  fi
}

read_conf() { # $1 = key
  [ -f "$CONF" ] || return 1
  sed -n "s/^$1=//p" "$CONF" | tail -n 1
}

valid_port() { case "$1" in ''|*[!0-9]*) return 1 ;; esac; [ "$1" -ge 1 ] && [ "$1" -le 65535 ]; }

normalize_host() { # 只接受两种意图明确的取值；其余视为非法
  case "$(printf '%s' "$1" | tr -d '[:space:]')" in
    0.0.0.0|'*'|any) printf '0.0.0.0' ;;
    127.0.0.1|localhost) printf '127.0.0.1' ;;
    *) return 1 ;;
  esac
}

# ── 端口：install 用向导值/默认；config/upgrade 留空则沿用旧值 ────────────────
if [ "$MODE" = "install" ]; then
  PORT="${wizard_port:-}"
  [ -n "$PORT" ] || PORT="$DEFAULT_PORT"
else
  PORT="${wizard_port:-}"
  if [ -z "$PORT" ]; then
    PORT="$(read_conf HAOPANU_PORT || true)"
    [ -n "$PORT" ] || PORT="$DEFAULT_PORT"
  fi
fi
valid_port "$PORT" || { log "端口非法：'$PORT'（必须是 1-65535 的数字）"; exit 1; }

# ── 监听范围 ────────────────────────────────────────────────────────────────
WIZ_HOST="${wizard_host:-}"
if [ "$MODE" = "install" ]; then
  HOST="$(normalize_host "${WIZ_HOST:-$DEFAULT_LISTEN}")" || { log "监听范围非法：'$WIZ_HOST'"; exit 1; }
else
  case "$WIZ_HOST" in
    ''|keep|KEEP) HOST="$(read_conf HAOPANU_LISTEN || true)"; [ -n "$HOST" ] || HOST="$DEFAULT_LISTEN" ;;
    *) HOST="$(normalize_host "$WIZ_HOST")" || { log "监听范围非法：'$WIZ_HOST'"; exit 1; } ;;
  esac
fi

# ── 网页端开关数据源（默认关；开了才会改写 sources.yaml）────────────────────
WIZ_TOGGLE="${wizard_allow_toggle:-}"
if [ "$MODE" = "install" ]; then
  case "$WIZ_TOGGLE" in
    1|yes|on|true) TOGGLE=1 ;;
    *) TOGGLE=0 ;;
  esac
else
  case "$WIZ_TOGGLE" in
    1|yes|on|true) TOGGLE=1 ;;
    0|no|off|false) TOGGLE=0 ;;
    *) TOGGLE="$(read_conf HAOPANU_ALLOW_TOGGLE || true)"; case "$TOGGLE" in 0|1) ;; *) TOGGLE=0 ;; esac ;;
  esac
fi

# ── 目录 ────────────────────────────────────────────────────────────────────
mkdir -p "$PKGVAR/home" "$PKGVAR/tmp" || { log "创建数据目录失败"; exit 1; }

# ── config.env（cmd/main 只读这一份）────────────────────────────────────────
( umask 022
  {
    printf 'HAOPANU_PORT=%s\n' "$PORT"
    printf 'HAOPANU_LISTEN=%s\n' "$HOST"
    printf 'HAOPANU_ALLOW_TOGGLE=%s\n' "$TOGGLE"
  } > "$CONF" ) || { log "写 $CONF 失败"; exit 1; }
chmod 0644 "$CONF" 2>/dev/null || true

# ── sources.yaml：只在不存在时种默认值，之后不覆盖用户配置 ────────────────────
if [ ! -s "$SOURCES" ]; then
  if [ -r "$DEFAULT_SOURCES" ]; then
    ( umask 022; cp "$DEFAULT_SOURCES" "$SOURCES" ) || { log "写 $SOURCES 失败"; exit 1; }
    chmod 0644 "$SOURCES" 2>/dev/null || true
    log "已生成默认数据源配置 $SOURCES"
  else
    log "缺少默认配置 $DEFAULT_SOURCES（payload 缺失？）"
    exit 1
  fi
else
  log "$SOURCES 已存在，保留用户的数据源配置"
fi

# 端口冲突只告警：用户可能先配好再排障，不该让安装直接失败。
if ss -ltn 2>/dev/null | grep -qE "[:.]${PORT}[[:space:]]"; then
  OWNER="$(ss -ltnp 2>/dev/null | grep -E "[:.]${PORT}[[:space:]]" | sed -n 's/.*users:((\(.*\))).*/\1/p' | head -n 1)"
  case "$OWNER" in
    *haopanu*) : ;;
    *) log "警告：端口 $PORT 已被占用（${OWNER:-未知进程}）" ;;
  esac
fi

# ── 桌面入口：写实际端口（不用 ${wizard_port}，设置页改端口后也跟得上）────────
if [ -d "$(dirname "$UI_CONFIG")" ]; then
  cat > "$UI_CONFIG" <<EOF
{
  ".url": {
    "HaoPanU.main": {
      "title": "好盘友",
      "icon": "images/icon_{0}.png",
      "type": "url",
      "protocol": "http",
      "port": "$PORT",
      "url": "/",
      "allUsers": true
    }
  }
}
EOF
  chmod 0644 "$UI_CONFIG" 2>/dev/null || true
fi

log "配置已写入：端口=$PORT 监听=$HOST 网页开关数据源=$([ "$TOGGLE" = 1 ] && echo 允许 || echo 禁止)"
exit 0
