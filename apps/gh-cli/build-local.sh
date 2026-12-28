#!/usr/bin/env bash
# 本地出包入口；共享实现见 ../../tools/build-local.sh，应用配置见同目录 build-local.env
APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
exec bash "$APP_DIR/../../tools/build-local.sh" "$APP_DIR"
