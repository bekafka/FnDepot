#!/usr/bin/env python3
"""静态服务器：同时监听飞牛网关的 Unix socket 和直连调试的 TCP 端口。

网关会把 /app/<appname>/... 原样转发给 socket，所以这里要按前缀剥掉。

端口与前缀由 cmd/main 从 $TRIM_PKGVAR/config.env 读出后注入（FNCOMPONENT_PORT /
FNCOMPONENT_GATEWAY_PREFIX）；直接跑脚本时退回 DEMO_* 环境变量与内置默认值。
/healthz 是就绪判据（cmd/main 的 start 会探它），放在静态文件之前处理。
"""

import json
import os
import signal
import socket
import socketserver
import sys
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

BASE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(BASE, "..", "www"))
SOCK = os.path.normpath(os.path.join(BASE, "..", "app.sock"))


def env_int(primary, legacy, default):
    raw = os.environ.get(primary) or os.environ.get(legacy) or ""
    try:
        return int(raw)
    except ValueError:
        return default


PORT = env_int("FNCOMPONENT_PORT", "DEMO_PORT", 28996)
PREFIX = (os.environ.get("FNCOMPONENT_GATEWAY_PREFIX")
          or os.environ.get("DEMO_PREFIX")
          or "")
if PREFIX == "/":
    PREFIX = ""


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT, **kwargs)

    def do_GET(self):
        # 就绪探针：不走静态文件，也不写访问日志（避免被健康检查刷满 info.log）
        if self._strip(self.path.split("?", 1)[0]).rstrip("/") == "/healthz":
            body = json.dumps({
                "ok": True,
                "app": "fncomponent",
                "port": PORT,
                "prefix": PREFIX,
                "root": ROOT,
            }).encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        super().do_GET()

    def _strip(self, path):
        if PREFIX and (path == PREFIX or path.startswith(PREFIX + "/")):
            return path[len(PREFIX):] or "/"
        return path

    def end_headers(self):
        # 本地调试应用：禁掉强缓存，改完刷新就能看到
        self.send_header('Cache-Control', 'no-cache, no-store, must-revalidate')
        self.send_header('Pragma', 'no-cache')
        self.send_header('Expires', '0')
        super().end_headers()

    def translate_path(self, path):
        return super().translate_path(self._strip(path))

    def log_message(self, fmt, *args):
        sys.stdout.write("%s - %s\n" % (self.address_string(), fmt % args))
        sys.stdout.flush()


class UnixHTTPServer(socketserver.ThreadingUnixStreamServer):
    daemon_threads = True
    address_family = socket.AF_UNIX

    def get_request(self):
        request, _ = super().get_request()
        return request, ("unix", 0)


def main():
    if os.path.exists(SOCK):
        os.unlink(SOCK)
    unix_srv = UnixHTTPServer(SOCK, Handler)
    os.chmod(SOCK, 0o666)

    def bye(*_):
        unix_srv.shutdown()
        try:
            os.unlink(SOCK)
        except FileNotFoundError:
            pass
        sys.exit(0)

    signal.signal(signal.SIGTERM, bye)
    signal.signal(signal.SIGINT, bye)

    threading.Thread(target=unix_srv.serve_forever, daemon=True).start()
    print("unix socket: %s (prefix=%s)" % (SOCK, PREFIX or "(none)"), flush=True)
    print("health: %s/healthz" % (PREFIX or ""), flush=True)

    # 直连端口只是调试入口，桌面走 socket；端口被占不能把整个应用拖死
    try:
        http_srv = ThreadingHTTPServer(("0.0.0.0", PORT), Handler)
    except OSError as exc:
        print("http: port %d unavailable (%s), socket-only" % (PORT, exc), flush=True)
    else:
        print("http: http://0.0.0.0:%d/ (root=%s)" % (PORT, ROOT), flush=True)
        threading.Thread(target=http_srv.serve_forever, daemon=True).start()

    threading.Event().wait()


if __name__ == "__main__":
    main()
