"""Run the browser smoke page at desktop and narrow viewport widths."""

import html
import os
import re
import shutil
import subprocess
import tempfile
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]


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


def run_page(browser, url, width):
    with tempfile.TemporaryDirectory(prefix="kui-browser-") as profile:
        command = [
            browser, "--headless", "--disable-gpu", "--no-first-run",
            "--disable-extensions", f"--user-data-dir={profile}",
            f"--window-size={width},900", "--virtual-time-budget=2000",
            "--dump-dom", url,
        ]
        return subprocess.run(command, capture_output=True, text=True, timeout=30)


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
        for test in ("smoke", "controls", "contract"):
            url = f"http://127.0.0.1:{server.server_port}/tests/{test}.html"
            for width in (1100, 540):
                result = run_page(browser, url, width)
                match = re.search(r'<div id="test-result">([^<]*)</div>', result.stdout)
                outcome = html.unescape(match.group(1)) if match else "No browser test result"
                if result.returncode or outcome != "PASS":
                    raise SystemExit(f"{test} {width}px browser check failed: {outcome}\n{result.stderr[-1000:]}")
                print(f"{test} {width}px browser check: PASS")

        for page in ("home", "customers", "calendar", "files", "dialogs", "settings", "controls"):
            page_url = f"http://127.0.0.1:{server.server_port}/?page={page}"
            result = run_page(browser, page_url, 1100)
            if result.returncode or f'id="kui-page-{page}"' not in result.stdout:
                raise SystemExit(f"Showcase page {page} failed to render.\n{result.stderr[-1000:]}")
            print(f"Showcase {page}: PASS")
    finally:
        server.shutdown()
        server.server_close()


if __name__ == "__main__":
    main()
