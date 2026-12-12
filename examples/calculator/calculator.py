"""A local Windows Calculator-inspired KUI example application."""

import argparse
import copy
import json
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen


APP_ID = "calculator"
DEFINITION = Path(__file__).with_name("calculator.json")


class CalculatorHandler(BaseHTTPRequestHandler):
    def do_HEAD(self):
        if self.path != "/events":
            self.send_error(404)
            return
        self.send_response(200)
        self.send_header("Content-Length", "0")
        self.end_headers()

    def do_POST(self):
        self.send_error(404, "Calculator has no server actions.")

    def log_message(self, format, *args):
        pass


def load_definition():
    with DEFINITION.open(encoding="utf-8") as file:
        return json.load(file)


def create_server(port):
    return ThreadingHTTPServer(("127.0.0.1", port), CalculatorHandler)


def register(kui_url, server):
    definition = copy.deepcopy(load_definition())
    definition["callbackUrl"] = f"http://127.0.0.1:{server.server_port}/events"
    request = Request(
        f"{kui_url.rstrip('/')}/api/apps/{APP_ID}", json.dumps(definition).encode("utf-8"),
        {"Content-Type": "application/json"}, method="PUT",
    )
    with urlopen(request, timeout=10) as response:
        return json.load(response)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--kui-url", default="http://127.0.0.1:4173")
    parser.add_argument("--port", type=int, default=4177)
    args = parser.parse_args()
    server = create_server(args.port)
    try:
        register(args.kui_url, server)
        print(f"KUI Calculator registered with {args.kui_url}.", flush=True)
        server.serve_forever()
    except HTTPError as exc:
        raise SystemExit(f"Could not register Calculator with KUI: {exc}") from exc
    except URLError as exc:
        raise SystemExit(f"Could not register Calculator with KUI: {exc}") from exc
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
