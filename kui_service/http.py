"""HTTP routes and static application delivery."""

import json
import logging
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from logging.handlers import RotatingFileHandler
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import unquote, urlsplit

from src.version import VERSION

from .callbacks import send_callback
from .contract import APP_ID, ROOT, event_allowed, reject_nonfinite
from .health import HealthWatchdog
from .metrics import CountingReader, CountingWriter, TrafficMetrics
from .model_patch import apply_model_patch
from .settings import SettingsStore, validate_settings
from .store import AppStore

MAX_BODY = 8 * 1024 * 1024
LOG_MAX_BYTES = 5 * 1024 * 1024
LOG_BACKUPS = 5
LOG_CONTROL_CHARS = str.maketrans({code: f"\\x{code:02x}" for code in (*range(32), *range(127, 160))})


class KuiHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def setup(self):
        super().setup()
        self.received_bytes = 0
        self.sent_bytes = 0
        self.rfile = CountingReader(self.rfile, on_read=self.count_received)
        self.wfile = CountingWriter(self.wfile, on_write=self.count_sent)

    def count_received(self, size):
        self.received_bytes += size

    def count_sent(self, size):
        self.sent_bytes += size

    def handle_one_request(self):
        self.received_bytes = 0
        self.sent_bytes = 0
        self.command = ""
        self.path = ""
        try:
            super().handle_one_request()
        finally:
            endpoint, app_id = self.metric_target()
            self.kui_server.metrics.record(endpoint, app_id, self.received_bytes, self.sent_bytes)

    def metric_target(self):
        path = urlsplit(self.path).path
        parts = path.strip("/").split("/")
        if len(parts) == 3 and parts[:2] == ["api", "apps"] and APP_ID.fullmatch(parts[2]):
            return f"{self.command} /api/apps/{{appId}}", parts[2]
        if len(parts) == 4 and parts[:2] == ["api", "apps"] and parts[3] == "events" and APP_ID.fullmatch(parts[2]):
            return f"{self.command} /api/apps/{{appId}}/events", parts[2]
        if path in {"/api/apps", "/api/system/status", "/api/system/settings"}:
            return f"{self.command} {path}", None
        return None, None

    @property
    def kui_server(self):
        if not isinstance(self.server, KuiHTTPServer):
            raise TypeError("KUI handler requires a KuiHTTPServer.")
        return self.server

    def log_message(self, format, *args):
        message = (format % args).translate(LOG_CONTROL_CHARS)
        self.kui_server.logger.info("%s %s", self.address_string(), message)

    def respond(self, status, value, headers=None):
        if status >= 400 and isinstance(value, dict) and "error" in value:
            error = str(value["error"]).translate(LOG_CONTROL_CHARS)
            self.kui_server.logger.warning("HTTP %s: %s", status, error)
        body = json.dumps(value, ensure_ascii=False, allow_nan=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        for name, header_value in (headers or {}).items():
            self.send_header(name, str(header_value))
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    def not_modified(self, revision):
        self.send_response(304)
        self.send_header("ETag", f'"{revision}"')
        self.send_header("Cache-Control", "no-store")
        self.end_headers()

    def allowed_origin(self):
        host = self.headers.get("Host", "")
        port = self.kui_server.server_port
        allowed = {f"{self.kui_server.server_address[0]}:{port}"}
        if self.kui_server.server_address[0] == "127.0.0.1":
            allowed.add(f"localhost:{port}")
        if host not in allowed:
            return False
        origin = self.headers.get("Origin")
        return origin is None or origin == f"http://{host}"

    def read_json(self):
        if self.headers.get_content_type() != "application/json":
            raise ValueError("Content-Type must be application/json.")
        try:
            length = int(self.headers.get("Content-Length", ""))
        except ValueError as exc:
            raise ValueError("A valid Content-Length is required.") from exc
        if length < 1 or length > MAX_BODY:
            raise ValueError("Request body must be between 1 byte and 8 MiB.")
        try:
            return json.loads(
                self.rfile.read(length),
                parse_constant=reject_nonfinite,
            )
        except (UnicodeDecodeError, json.JSONDecodeError) as exc:
            raise ValueError("Request body must contain valid UTF-8 JSON.") from exc

    def api_parts(self):
        return urlsplit(self.path).path.strip("/").split("/")

    def do_GET(self):
        if not self.allowed_origin():
            self.respond(403, {"error": "Invalid host or origin."})
            return
        path = unquote(urlsplit(self.path).path)
        if path == "/api/system/status":
            with self.kui_server.registration_lock:
                applications = []
                for item in self.kui_server.store.list():
                    app = self.kui_server.store.get(item["appId"])
                    applications.append({**item, "callbackUrl": app["callbackUrl"],
                                         "active": True})
            self.respond(200, {
                "version": VERSION,
                "running": {"host": self.kui_server.server_address[0], "port": self.kui_server.server_port},
                "settings": self.kui_server.settings.get(),
                "applications": applications,
                "traffic": self.kui_server.metrics.snapshot(),
            })
            return
        if path == "/api/apps":
            with self.kui_server.registration_lock:
                apps = self.kui_server.store.list()
            self.respond(200, {"apps": apps})
            return
        parts = self.api_parts()
        if len(parts) == 3 and parts[:2] == ["api", "apps"] and APP_ID.fullmatch(parts[2]):
            app, revision = self.kui_server.store.get_with_revision(parts[2])
            if app is None:
                self.respond(404, {"error": "Unknown AppID."})
            elif self.headers.get("If-None-Match") == f'"{revision}"':
                self.not_modified(revision)
            else:
                self.respond(200, app, {"ETag": f'"{revision}"'})
            return
        app_resource = path.strip("/").split("/")
        if len(app_resource) >= 3 and app_resource[0] == "apps" and APP_ID.fullmatch(app_resource[1]):
            root = self.kui_server.app_roots.get(app_resource[1])
            relative = Path(*app_resource[2:])
            target = (root / relative).resolve() if root is not None else None
            if root is not None and target.is_file() and root in target.parents:
                return self.copyfile_response(target)
            self.respond(404, {"error": "Not found."})
            return
        example_path = path.strip("/").split("/")
        is_example_resource = (
            len(example_path) >= 4 and example_path[0] == "examples" and example_path[2] == "assets"
        ) or (
            len(example_path) == 3 and example_path[0] == "examples" and path.endswith((".css", ".js"))
        )
        if path == "/" or path == "/index.html" or path.startswith(("/src/", "/assets/")) or is_example_resource:
            if ".." not in path.split("/") and "\\" not in path and "\x00" not in path:
                return super().do_GET()
        self.respond(404, {"error": "Not found."})

    def copyfile_response(self, path):
        content_type = self.guess_type(str(path))
        body = path.read_bytes()
        self.send_response(200)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.end_headers()
        self.wfile.write(body)

    def do_HEAD(self):
        self.respond(405, {"error": "HEAD is not supported."})

    def do_PUT(self):
        if not self.allowed_origin():
            self.respond(403, {"error": "Invalid host or origin."})
            return
        parts = self.api_parts()
        if parts == ["api", "system", "settings"]:
            try:
                settings = self.kui_server.settings.put(self.read_json())
            except ValueError as exc:
                self.respond(400, {"error": str(exc)})
                return
            except OSError as exc:
                self.respond(500, {"error": f"Failed to persist settings: {exc}"})
                return
            self.respond(200, settings)
            return
        if len(parts) != 3 or parts[:2] != ["api", "apps"] or not APP_ID.fullmatch(parts[2]):
            self.respond(404, {"error": "Not found."})
            return
        try:
            app = self.read_json()
            self.kui_server.validate_extension_module(parts[2], app)
            with self.kui_server.registration_lock:
                revision = self.kui_server.store.put(parts[2], app)
                self.kui_server.metrics.add_app(parts[2])
                self.kui_server.watchdog.track(parts[2], app["callbackUrl"])
        except ValueError as exc:
            self.respond(400, {"error": str(exc)})
            return
        self.respond(200, {"appId": parts[2], "revision": revision})

    def do_DELETE(self):
        if not self.allowed_origin():
            self.respond(403, {"error": "Invalid host or origin."})
            return
        parts = self.api_parts()
        if len(parts) != 3 or parts[:2] != ["api", "apps"] or not APP_ID.fullmatch(parts[2]):
            self.respond(404, {"error": "Not found."})
            return
        with self.kui_server.registration_lock:
            deleted = self.kui_server.store.delete(parts[2])
            if deleted:
                self.kui_server.watchdog.remove(parts[2])
                self.kui_server.metrics.remove_app(parts[2])
        if deleted:
            self.respond(200, {"appId": parts[2]})
        else:
            self.respond(404, {"error": "Unknown AppID."})

    def do_POST(self):
        if not self.allowed_origin():
            self.respond(403, {"error": "Invalid host or origin."})
            return
        parts = self.api_parts()
        if len(parts) != 4 or parts[:2] != ["api", "apps"] or parts[3] != "events" or not APP_ID.fullmatch(parts[2]):
            self.respond(404, {"error": "Not found."})
            return
        app_id = parts[2]
        app = self.kui_server.store.get(app_id)
        if app is None:
            self.respond(404, {"error": "Unknown AppID."})
            return
        try:
            event = self.read_json()
            if not isinstance(event, dict) or event.get("action") not in app["actions"]:
                raise ValueError("Event must specify a registered action.")
            if not isinstance(event.get("pageId"), str) or not isinstance(event.get("controlId"), str):
                raise ValueError("Event requires pageId and controlId.")
            if not event_allowed(app, event):
                raise ValueError("Action is not registered for this page and control.")
            event["appId"] = app_id
            result = send_callback(app["callbackUrl"], event, MAX_BODY, self.kui_server.metrics, app_id)
            if "model" in result and "modelPatch" in result:
                raise ValueError("Callback cannot return both model and modelPatch.")
            if "model" in result:
                revision = self.kui_server.store.update_model(app_id, app, result["model"])
                result = {**result, "revision": revision}
            elif "modelPatch" in result:
                revision = self.kui_server.store.update_model(
                    app_id, app, apply_model_patch(app["model"], result["modelPatch"])
                )
                result = {**result, "revision": revision}
        except ValueError as exc:
            self.respond(400, {"error": str(exc)})
            return
        except HTTPError as exc:
            with exc:
                self.respond(502, {"error": f"Application callback failed: {exc}"})
            return
        except (URLError, TimeoutError, OSError) as exc:
            self.respond(502, {"error": f"Application callback failed: {exc}"})
            return
        self.respond(200, result)


class KuiHTTPServer(ThreadingHTTPServer):
    def __init__(self, address, store, data_dir, app_roots=None):
        self.store = store
        self.app_roots = {app_id: Path(root).resolve() for app_id, root in (app_roots or {}).items()}
        self.settings = SettingsStore(data_dir / "settings.json")
        log_dir = data_dir / "logs"
        log_dir.mkdir(parents=True, exist_ok=True)
        self.log_handler = RotatingFileHandler(
            log_dir / "kui.log", maxBytes=LOG_MAX_BYTES, backupCount=LOG_BACKUPS, encoding="utf-8"
        )
        self.log_handler.setFormatter(logging.Formatter("%(asctime)s %(levelname)s %(message)s"))
        self.logger = logging.Logger("kui", logging.INFO)
        self.logger.addHandler(self.log_handler)
        self.registration_lock = threading.Lock()
        self.metrics = TrafficMetrics()
        try:
            super().__init__(address, KuiHandler)
        except BaseException:
            self.log_handler.close()
            raise
        self.watchdog = HealthWatchdog(self.logger, self.metrics, self.retire_application)

    def validate_extension_module(self, app_id, app):
        extension = app.get("uiExtension") if isinstance(app, dict) else None
        module = extension.get("module") if isinstance(extension, dict) else None
        if not isinstance(module, str) or not module.startswith("/apps/"):
            return
        parts = module.strip("/").split("/")
        root = self.app_roots.get(app_id)
        target = (root.joinpath(*parts[2:])).resolve() if root is not None else None
        if parts[1] != app_id or root is None or not target.is_file() or root not in target.parents:
            raise ValueError("uiExtension.module is not available from this application's mounted root.")

    def retire_application(self, app_id, state):
        with self.registration_lock:
            if self.watchdog.remove_if_current(app_id, state):
                self.store.delete(app_id)
                self.metrics.remove_app(app_id)

    def handle_error(self, request, client_address):
        self.logger.exception("Unhandled request error from %s", client_address[0])

    def server_close(self):
        try:
            super().server_close()
        finally:
            self.watchdog.close()
            self.logger.removeHandler(self.log_handler)
            self.log_handler.close()


def create_server(port, data_dir, host="127.0.0.1", app_roots=None):
    if type(port) is not int or not 0 <= port <= 65535:
        raise ValueError("Port must be an integer from 0 to 65535.")
    validate_settings({"host": host, "port": port or 1})
    return KuiHTTPServer((host, port), AppStore(), data_dir, app_roots=app_roots)


