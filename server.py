#!/usr/bin/env python3
"""BroadcastDAW Design Sandbox — Standalone Local HTTP Server (Port 5180)."""
from __future__ import annotations

import argparse
import atexit
import json
import os
import signal
import sys
import threading
from http import HTTPStatus
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse

ROOT_DIR = Path(__file__).resolve().parent
WEB_DIR = ROOT_DIR / "web"
PID_FILE = ROOT_DIR / ".server.pid"


def web_mtime() -> str:
    latest = 0
    if WEB_DIR.exists():
        for p in WEB_DIR.rglob("*"):
            if p.is_file():
                try:
                    latest = max(latest, p.stat().st_mtime_ns)
                except OSError:
                    pass
    return str(latest)


def cleanup_pid() -> None:
    try:
        if PID_FILE.exists() and PID_FILE.read_text(encoding="utf-8").strip() == str(os.getpid()):
            PID_FILE.unlink(missing_ok=True)
    except OSError:
        pass


class Server(ThreadingHTTPServer):
    allow_reuse_address = True
    daemon_threads = True


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(WEB_DIR), **kwargs)

    def end_headers(self) -> None:
        self.send_header("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0")
        super().end_headers()

    def do_GET(self) -> None:
        if urlparse(self.path).path == "/api/mtime":
            raw = json.dumps({"mtime": web_mtime()}).encode("utf-8")
            self.send_response(HTTPStatus.OK)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(raw)))
            self.end_headers()
            self.wfile.write(raw)
            return
        super().do_GET()

    def log_message(self, fmt: str, *args) -> None:
        if args and isinstance(args[0], str) and "/api/mtime" in args[0]:
            return
        super().log_message(fmt, *args)


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--host", default="127.0.0.1")
    ap.add_argument("--port", type=int, default=5180)
    args = ap.parse_args()

    httpd = Server((args.host, args.port), Handler)
    PID_FILE.write_text(f"{os.getpid()}\n", encoding="utf-8")
    atexit.register(cleanup_pid)

    def _stop(_s, _f) -> None:
        cleanup_pid()
        threading.Thread(target=httpd.shutdown, daemon=True).start()

    signal.signal(signal.SIGTERM, _stop)
    signal.signal(signal.SIGINT, _stop)

    print(f"BroadcastDAW Design listening on http://{args.host}:{args.port} (PID {os.getpid()})", flush=True)
    try:
        httpd.serve_forever(poll_interval=0.25)
    finally:
        httpd.server_close()
        cleanup_pid()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
