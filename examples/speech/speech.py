"""Register the local Ollama speech example with KUI."""

import argparse
import json
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.error import URLError
from urllib.request import Request, urlopen


class SpeechHandler(BaseHTTPRequestHandler):
    # KUI checks availability here. Audio goes directly from the browser to Ollama.
    def do_HEAD(self):
        self.send_response(200 if self.path == "/events" else 404)
        self.end_headers()

    def log_message(self, format, *args):
        pass


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--kui-url", default="http://127.0.0.1:4173")
    parser.add_argument("--port", type=int, default=4179)
    args = parser.parse_args()
    base = args.kui_url.rstrip("/")
    with ThreadingHTTPServer(("127.0.0.1", args.port), SpeechHandler) as server:
        app = json.loads(Path(__file__).with_suffix(".json").read_text(encoding="utf-8"))
        app["callbackUrl"] = f"http://127.0.0.1:{server.server_port}/events"
        request = Request(f"{base}/api/apps/speech", json.dumps(app).encode(),
                          {"Content-Type": "application/json"}, method="PUT")
        try:
            with urlopen(request, timeout=10):
                print(f"KUI Speech registered at {base}/?app=speech", flush=True)
            server.serve_forever()
        except URLError as exc:
            raise SystemExit(f"Could not register Speech with KUI at {base}. {exc}") from exc
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()
