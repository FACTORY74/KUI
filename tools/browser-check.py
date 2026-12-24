"""Run the browser smoke page at desktop and narrow viewport widths."""

import html
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import threading
import time
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

import kui_server
from examples import showcase
from examples.notepad import notepad
from src.version import VERSION


def find_browser():
    candidates = [shutil.which(name) for name in ("msedge", "chrome", "chromium", "chromium-browser")]
    if os.name == "nt":
        for base in (os.environ.get("PROGRAMFILES(X86)"), os.environ.get("PROGRAMFILES")):
            if base:
                candidates.extend((
                    str(Path(base) / "Microsoft" / "Edge" / "Application" / "msedge.exe"),
                    str(Path(base) / "Google" / "Chrome" / "Application" / "chrome.exe"),
                ))
    return next((path for path in candidates if path and Path(path).is_file()), None)


def run_page(browser, url, width, height=900):
    with tempfile.TemporaryDirectory(prefix="kui-browser-") as profile:
        command = [
            browser, "--headless", "--disable-gpu", "--no-first-run",
            "--disable-extensions", f"--user-data-dir={profile}",
            f"--window-size={width},{height}", "--virtual-time-budget=15000",
            "--dump-dom", url,
        ]
        return subprocess.run(command, capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=30)


def main():
    browser = find_browser()
    if not browser:
        raise SystemExit("A headless Edge, Chrome, or Chromium installation is required.")

    class Handler(SimpleHTTPRequestHandler):
        def __init__(self, *args, **kwargs):
            super().__init__(*args, directory=str(ROOT), **kwargs)

        def log_message(self, format, *args):
            pass

    server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        for test in ("paint", "speech", "smoke", "controls", "contract"):
            url = f"http://127.0.0.1:{server.server_port}/tests/{test}.html"
            for width in (1100, 540):
                result = run_page(browser, url, width)
                match = re.search(r'<div id="test-result">([^<]*)</div>', result.stdout)
                outcome = html.unescape(match.group(1)) if match else "No browser test result"
                if result.returncode or outcome != "PASS":
                    raise SystemExit(f"{test} {width}px browser check failed: {outcome}\n{result.stderr[-1000:]}")
                print(f"{test} {width}px browser check: PASS")

    finally:
        server.shutdown()
        server.server_close()

    health_available = threading.Event()
    health_available.set()

    class ApplicationTestHandler(kui_server.KuiHandler):
        def do_GET(self):
            if self.path.startswith("/tests/health/wait?active="):
                expected = self.path.endswith("=1")
                deadline = time.monotonic() + 8
                while time.monotonic() < deadline:
                    if (self.kui_server.store.get("showcase") is not None) == expected:
                        return self.respond(200, {"active": expected})
                    time.sleep(0.02)
                return self.respond(504, {"error": "Health transition timed out."})
            if self.path.startswith(("/tests/application.html", "/tests/application-empty.html", "/tests/application-health.html")):
                return SimpleHTTPRequestHandler.do_GET(self)
            return super().do_GET()

        def do_POST(self):
            if self.path in ("/tests/health/off", "/tests/health/on", "/tests/health/register"):
                if self.path.endswith("/register"):
                    showcase.register(f"http://127.0.0.1:{self.kui_server.server_port}", callback, definition)
                    return self.respond(200, {"ok": True})
                if self.path.endswith("/on"):
                    health_available.set()
                else:
                    health_available.clear()
                return self.respond(200, {"ok": True})
            return super().do_POST()

        def log_message(self, format, *args):
            pass

    class HealthCallbackHandler(showcase.ShowcaseHandler):
        def do_HEAD(self):
            if self.path == "/snapshot":
                self.send_response(200)
                self.end_headers()
                return
            if not health_available.is_set():
                self.send_response(503)
                self.end_headers()
                return
            super().do_HEAD()

        def do_POST(self):
            if self.path != "/snapshot":
                return super().do_POST()
            length = int(self.headers["Content-Length"])
            event = json.loads(self.rfile.read(length))
            values = event["controlValues"]
            if event["action"] == "domain.inspect" and event["controlId"] == "endpoint":
                if event.get("columnKey") != "id" or event.get("value") != "Technology" or event.get("item") != {"id": "Technology"}:
                    self.send_error(400, "Incorrect row action")
                    return
                message = f"Inspected {event['value']} for {values['displayName']}"
            elif event["action"] == "domain.rename" and event["controlId"] == "rename":
                if values.get("enabled") is not True or values.get("attachment") != {
                    "name": "example.txt", "type": "text/plain", "size": 7, "contentBase64": "ZXhhbXBsZQ=="
                }:
                    self.send_error(400, "Incorrect referenced values")
                    return
                message = f"Renamed {values['endpoint']} to {values['displayName']}"
            else:
                self.send_error(400, "Unexpected event")
                return
            body = json.dumps({"state": "success", "message": message}).encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

    with tempfile.TemporaryDirectory(prefix="kui-app-test-") as data_dir:
        definition = showcase.load_definition()
        callback = showcase.create_server(0, definition["model"])
        callback.RequestHandlerClass = HealthCallbackHandler
        kui = kui_server.create_server(0, Path(data_dir))
        kui.RequestHandlerClass = ApplicationTestHandler
        for app_server in (callback, kui):
            threading.Thread(target=app_server.serve_forever, daemon=True).start()
        try:
            base_url = f"http://127.0.0.1:{kui.server_port}"
            callback_url = f"http://127.0.0.1:{callback.server_port}/events"
            for width in (1100, 540):
                result = run_page(browser, f"{base_url}/tests/application-empty.html?callback={callback_url}", width)
                match = re.search(r'<div id="test-result">([^<]*)</div>', result.stdout)
                outcome = html.unescape(match.group(1)) if match else "No browser test result"
                if result.returncode or outcome != "PASS":
                    raise SystemExit(f"Application discovery {width}px browser check failed: {outcome}\n{result.stderr[-1000:]}")
                print(f"Application discovery and dashboard {width}px: PASS")
            showcase.register(base_url, callback, definition)
            result = run_page(browser, f"{base_url}/tests/application-health.html?app=showcase", 1100)
            match = re.search(r'<div id="test-result">([^<]*)</div>', result.stdout)
            outcome = html.unescape(match.group(1)) if match else "No browser test result"
            if result.returncode or outcome != "PASS":
                raise SystemExit(f"Application health browser check failed: {outcome}\n{result.stderr[-1000:]}")
            print("Application retirement and recovery: PASS")
            for page in ("home", "customers", "calendar", "files", "dialogs", "settings", "controls"):
                result = run_page(browser, f"{base_url}/?app=showcase&page={page}", 1100)
                if result.returncode or f'id="kui-page-{page}"' not in result.stdout:
                    raise SystemExit(f"Showcase page {page} failed to render.\n{result.stderr[-1000:]}")
                print(f"Showcase {page}: PASS")
            for width in (1100, 540):
                result = run_page(browser, f"{base_url}/tests/application.html?app=showcase&page=home", width)
                match = re.search(r'<div id="test-result">([^<]*)</div>', result.stdout)
                outcome = html.unescape(match.group(1)) if match else "No browser test result"
                if result.returncode or outcome != "PASS":
                    raise SystemExit(f"Application {width}px browser check failed: {outcome}\n{result.stderr[-1000:]}")
                print(f"Application {width}px browser check: PASS")
        finally:
            for app_server in (kui, callback):
                app_server.shutdown()
                app_server.server_close()

    class NotepadTestHandler(kui_server.KuiHandler):
        def do_GET(self):
            if self.path.startswith("/tests/notepad.html"):
                return SimpleHTTPRequestHandler.do_GET(self)
            return super().do_GET()

        def log_message(self, format, *args):
            pass

    with tempfile.TemporaryDirectory(prefix="kui-notepad-test-") as directory:
        root = Path(directory) / "files-with-a-deliberately-long-folder-name-for-truncation"
        root.mkdir()
        (root / "folder").mkdir()
        (root / "long.txt").write_text("long line\n" * 300, encoding="utf-8")
        for index in range(60):
            (root / f"extra-{index:02}.txt").write_text("", encoding="utf-8")
        callback = notepad.create_server(0, root)
        kui = kui_server.create_server(0, Path(directory) / "kui")
        kui.RequestHandlerClass = NotepadTestHandler
        for app_server in (callback, kui):
            threading.Thread(target=app_server.serve_forever, daemon=True).start()
        try:
            base_url = f"http://127.0.0.1:{kui.server_port}"
            for width, height in ((1100, 900), (540, 650), (500, 650)):
                (root / "first.txt").write_text("first\nsecond", encoding="utf-8")
                (root / "folder" / "second.txt").write_text("second file", encoding="utf-8")
                notepad.register(base_url, callback)
                result = run_page(browser, f"{base_url}/?app=notepad", width, height)
                if (result.returncode or
                        f'<span id="kui-version" class="kui-hostbar__version">{html.escape(VERSION)}</span>' not in result.stdout or
                        '<h1 class="kui-appbar__product">KUI Notepad</h1>' not in result.stdout or
                        '<div class="kui-appbar__meta">Simple text editor</div>' not in result.stdout or
                        'class="kui-topbar"' in result.stdout):
                    raise SystemExit(f"Notepad {width}px main page chrome did not render correctly.\n{result.stderr[-1000:]}")
                result = run_page(browser, f"{base_url}/tests/notepad.html?app=notepad", width, height)
                match = re.search(r'<div id="test-result">([^<]*)</div>', result.stdout)
                outcome = html.unescape(match.group(1)) if match else "No browser test result"
                if result.returncode or outcome != "PASS":
                    raise SystemExit(f"Notepad {width}px browser check failed: {outcome}\n{result.stderr[-1000:]}")
                if ((root / "first.txt").read_text(encoding="utf-8") != "- first\n- second" or
                        (root / "folder" / "second.txt").read_text(encoding="utf-8") != "unsaved after update"):
                    raise SystemExit(f"Notepad {width}px did not persist the expected files.")
                print(f"Notepad {width}px browser check: PASS")
        finally:
            for app_server in (kui, callback):
                app_server.shutdown()
                app_server.server_close()


if __name__ == "__main__":
    main()
