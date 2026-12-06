"""Example application registering KUI's showcase pages and handling its events."""

import argparse
import copy
import json
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.error import URLError
from urllib.request import Request, urlopen


DEFINITION = Path(__file__).with_name("showcase.json")


def load_definition():
    with DEFINITION.open(encoding="utf-8") as file:
        definition = json.load(file)
    pages = []
    for page_id in definition["pages"]:
        with (DEFINITION.parent / "pages" / f"{page_id}.json").open(encoding="utf-8") as file:
            pages.append(json.load(file))
    definition["pages"] = pages
    return definition


MESSAGES = {
    "record.create": ("success", "Record creation panel opened."),
    "customer.create": ("success", "Customer creation action dispatched."),
    "customer.export": ("info", "Export requested."),
    "calendar.today": ("info", "Calendar returned to today."),
    "calendar.create": ("success", "New delivery action dispatched."),
    "dialog.standard": ("success", "Standard confirmation accepted."),
    "dialog.information": ("info", "Information acknowledged."),
    "dialog.warning": ("warning", "Warning confirmation accepted."),
    "dialog.destructive": ("danger", "Draft removal confirmed."),
    "service.open": ("info", "Customer service selected."),
    "service.health": ("success", "Customer service health check passed."),
    "service.refresh": ("success", "Customer service status refreshed."),
}


def handle_event(event, model):
    action = event["action"]
    if action in MESSAGES:
        state, message = MESSAGES[action]
    elif action == "resource.refresh":
        model["resources"]["customers.search"]["state"] = "ready"
        model["resources"]["customers.search"].pop("message", None)
        return {"state": "success", "message": "Customer resource refreshed.", "model": model}
    elif action == "resource.offline":
        model["resources"]["customers.search"]["state"] = "offline"
        model["resources"]["customers.search"]["message"] = "Customer service is unavailable. Retry when connectivity returns."
        return {"state": "warning", "message": "Offline state simulated.", "model": model}
    elif action == "calendar.select":
        state, message = "info", f"Selected {event['date']}."
    elif action == "file.open":
        state, message = "info", f"Selected {event['item']['label']}."
    elif action == "customer.inspect":
        state, message = "info", f"Inspected {event['item']['name']}."
    elif action == "settings.save":
        values = event["values"]
        state, message = "success", f"Saved preferences for {values['displayName']} at {values['endpoint']}."
    elif action == "settings.pageSize":
        state, message = "info", f"Page size set to {event['value']} rows."
    elif action == "settings.refreshInterval":
        state, message = "info", f"Refresh interval set to {event['value']} minutes."
    elif action == "controls.changed":
        state, message = "info", f"Control value changed to {event['value']}."
    elif action == "controls.search":
        state, message = "info", f"Search requested for {event['value']}."
    elif action == "controls.upload":
        state, message = "success", f"{len(event['files'])} file(s) received."
    else:
        raise ValueError(f"Unknown action: {action}")
    return {"state": state, "message": message}


class ShowcaseHandler(BaseHTTPRequestHandler):
    def do_HEAD(self):
        if self.path != "/events":
            self.send_error(404)
            return
        self.send_response(200)
        self.send_header("Content-Length", "0")
        self.end_headers()

    def log_request(self, code="-", size="-"):
        if self.command != "HEAD":
            super().log_request(code, size)

    def do_POST(self):
        if self.path != "/events":
            self.send_error(404)
            return
        try:
            length = int(self.headers.get("Content-Length", ""))
            if length < 1 or length > 8 * 1024 * 1024:
                raise ValueError("Invalid request length.")
            event = json.loads(self.rfile.read(length))
            if event.get("appId") != "showcase":
                raise ValueError("Unexpected AppID.")
            with self.server.lock:
                result = handle_event(event, self.server.model)
                body = json.dumps(result).encode("utf-8")
        except (ValueError, KeyError, TypeError) as exc:
            self.send_error(400, str(exc))
            return
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)


def create_server(port, model):
    server = ThreadingHTTPServer(("127.0.0.1", port), ShowcaseHandler)
    server.model = copy.deepcopy(model)
    server.lock = threading.Lock()
    return server


def register(kui_url, server, definition):
    app = {**definition, "callbackUrl": f"http://127.0.0.1:{server.server_port}/events"}
    request = Request(
        f"{kui_url.rstrip('/')}/api/apps/showcase",
        json.dumps(app).encode("utf-8"),
        {"Content-Type": "application/json"},
        method="PUT",
    )
    with urlopen(request, timeout=10) as response:
        return json.load(response)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--kui-url", default="http://127.0.0.1:4173")
    parser.add_argument("--port", type=int, default=4174)
    args = parser.parse_args()
    definition = load_definition()
    server = create_server(args.port, definition["model"])
    try:
        register(args.kui_url, server, definition)
        print(f"Showcase registered with {args.kui_url}; callback listening on 127.0.0.1:{server.server_port}.", flush=True)
        server.serve_forever()
    except URLError as exc:
        raise SystemExit(f"Could not register showcase with KUI: {exc}") from exc
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
