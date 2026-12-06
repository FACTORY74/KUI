import copy
import contextlib
import http.client
import io
import json
import socket
import tempfile
import threading
import time
import unittest
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import Request, urlopen
from unittest.mock import patch

import kui_server
from examples import showcase
from kui_service.contract import event_allowed
from kui_service.model_patch import apply_model_patch
from src.version import VERSION


class ApplicationApiTests(unittest.TestCase):
    def setUp(self):
        self.directory = tempfile.TemporaryDirectory()
        self.store_path = Path(self.directory.name) / "applications.json"
        self.definition = showcase.load_definition()
        self.callback = showcase.create_server(0, self.definition["model"])
        self.kui = kui_server.create_server(0, self.store_path.parent)
        for server in (self.callback, self.kui):
            threading.Thread(target=server.serve_forever, daemon=True).start()
        self.url = f"http://127.0.0.1:{self.kui.server_port}"
        showcase.register(self.url, self.callback, self.definition)

    def tearDown(self):
        for server in (self.kui, self.callback):
            server.shutdown()
            server.server_close()
        self.directory.cleanup()

    def request(self, path, method="GET", body=None):
        data = json.dumps(body).encode() if body is not None else None
        headers = {"Content-Type": "application/json"} if data is not None else {}
        with urlopen(Request(self.url + path, data=data, headers=headers, method=method)) as response:
            return json.load(response)

    def test_requests_and_server_errors_are_logged_not_printed(self):
        stderr = io.StringIO()
        with contextlib.redirect_stderr(stderr):
            self.request("/api/apps")
            with self.assertRaises(HTTPError) as error:
                self.request("/api/missing")
            error.exception.close()
            with patch.object(self.kui.store, "list", side_effect=RuntimeError("test request failure")):
                with self.assertRaises(http.client.RemoteDisconnected):
                    self.request("/api/apps")
        self.assertEqual(stderr.getvalue(), "")
        log = (self.store_path.parent / "logs" / "kui.log").read_text(encoding="utf-8")
        self.assertIn('"GET /api/apps HTTP/1.1" 200', log)
        self.assertIn("HTTP 404: Not found.", log)
        self.assertIn("RuntimeError: test request failure", log)

    def test_log_rotates_at_size_limit(self):
        handler = self.kui.log_handler
        handler.acquire()
        try:
            assert handler.stream is not None
            handler.stream.write("x" * (5 * 1024 * 1024))
            handler.flush()
        finally:
            handler.release()
        self.request("/api/apps")
        log_dir = self.store_path.parent / "logs"
        self.assertGreaterEqual((log_dir / "kui.log.1").stat().st_size, 5 * 1024 * 1024)
        self.assertIn('"GET /api/apps HTTP/1.1" 200', (log_dir / "kui.log").read_text(encoding="utf-8"))
        handler.maxBytes = 256
        for _ in range(24):
            self.request("/api/apps")
        self.assertTrue((log_dir / "kui.log.5").exists())
        self.assertFalse((log_dir / "kui.log.6").exists())

    def test_http_metrics_include_request_and_response_headers(self):
        request = (
            f"GET /api/apps HTTP/1.1\r\nHost: 127.0.0.1:{self.kui.server_port}\r\n"
            "Connection: close\r\n\r\n"
        ).encode("ascii")
        with socket.create_connection(("127.0.0.1", self.kui.server_port)) as connection:
            connection.sendall(request)
            response = bytearray()
            while True:
                data = connection.recv(65536)
                if not data:
                    break
                response.extend(data)
        status = self.request("/api/system/status")
        endpoint = status["traffic"]["endpoint"]["GET /api/apps"]
        self.assertEqual(endpoint["receivedBytes"], len(request))
        self.assertEqual(endpoint["sentBytes"], len(response))
        self.assertGreater(endpoint["receivedBytesPerSecond"], 0)
        self.assertGreater(endpoint["sentBytesPerSecond"], 0)
        history = status["traffic"]["endpointHistory"]
        self.assertEqual(len(history["GET /api/apps"]), 60)
        self.assertTrue(all(isinstance(value, int) and value >= 0 for value in history["GET /api/apps"]))
        self.assertGreater(status["traffic"]["app"]["showcase"]["receivedBytes"], 0)
        self.assertGreater(status["traffic"]["app"]["showcase"]["sentBytes"], 0)

    def test_application_revisions_support_conditional_reads(self):
        listing = self.request("/api/apps")["apps"]
        item = next(app for app in listing if app["appId"] == "showcase")
        self.assertIsInstance(item["revision"], int)
        request = Request(self.url + "/api/apps/showcase", headers={"If-None-Match": f'"{item["revision"]}"'})
        with self.assertRaises(HTTPError) as error:
            urlopen(request)
        self.assertEqual(error.exception.code, 304)
        error.exception.close()
        definition = self.request("/api/apps/showcase")
        definition["name"] = "Revised showcase"
        updated = self.request("/api/apps/showcase", "PUT", definition)
        self.assertGreater(updated["revision"], item["revision"])

    def test_model_patch_preserves_unmentioned_model_values(self):
        model = {"settings": {"theme": "dark", "density": "dense"}, "temporary": True}
        patched = apply_model_patch(model, {"settings": {"density": "comfortable"}, "temporary": None})
        self.assertEqual(patched, {"settings": {"theme": "dark", "density": "comfortable"}})
        self.assertEqual(model["settings"]["density"], "dense")

    def test_network_settings_are_validated_and_persisted_for_restart(self):
        settings = {"host": "127.0.0.2", "port": 4180}
        self.assertEqual(self.request("/api/system/settings", "PUT", settings), settings)
        status = self.request("/api/system/status")
        self.assertEqual(status["version"], VERSION)
        self.assertEqual(status["settings"], settings)
        self.assertEqual(status["running"], {"host": "127.0.0.1", "port": self.kui.server_port})
        for invalid in (
            {"host": "0.0.0.0", "port": 4180}, {"host": "127.0.0.1", "port": 0},
            {"host": "127.0.0.1", "port": True}, {"host": "localhost", "port": 4180},
        ):
            with self.subTest(invalid=invalid):
                with self.assertRaises(HTTPError) as error:
                    self.request("/api/system/settings", "PUT", invalid)
                self.assertEqual(error.exception.code, 400)
                error.exception.close()
        from kui_service.settings import SettingsStore
        self.assertEqual(SettingsStore(self.store_path.parent / "settings.json").get(), settings)

    def test_watchdog_removes_after_three_misses_until_explicit_registration(self):
        condition = threading.Condition()
        checks = []
        health = {"healthy": False}

        class HealthHandler(BaseHTTPRequestHandler):
            def do_HEAD(self):
                with condition:
                    checks.append(time.monotonic())
                    self.send_response(200 if health["healthy"] else 503)
                    self.end_headers()
                    condition.notify_all()

            def log_message(self, format, *args):
                pass

        callback = ThreadingHTTPServer(("127.0.0.1", 0), HealthHandler)
        threading.Thread(target=callback.serve_forever, daemon=True).start()

        def wait_for_checks(count):
            with condition:
                self.assertTrue(condition.wait_for(lambda: len(checks) >= count, timeout=5))

        def wait_for_app(expected):
            deadline = time.monotonic() + 2
            while time.monotonic() < deadline:
                ids = {app["appId"] for app in self.request("/api/apps")["apps"]}
                if ("watched" in ids) == expected:
                    return ids
                time.sleep(0.02)
            self.fail(f"Application availability did not become {expected}.")

        try:
            app = self.request("/api/apps/showcase")
            app["callbackUrl"] = f"http://127.0.0.1:{callback.server_port}/events"
            self.request("/api/apps/watched", "PUT", app)
            wait_for_checks(2)
            self.assertIn("watched", wait_for_app(True))
            with condition:
                health["healthy"] = True
            wait_for_checks(3)
            time.sleep(0.1)
            with condition:
                health["healthy"] = False
            wait_for_checks(5)
            self.assertIn("watched", wait_for_app(True))
            wait_for_checks(6)
            ids = wait_for_app(False)
            self.assertIn("showcase", ids)
            status = self.request("/api/system/status")
            self.assertNotIn("watched", {item["appId"] for item in status["applications"]})
            self.assertNotIn("watched", status["traffic"]["app"])
            with self.assertRaises(HTTPError) as error:
                self.request("/api/apps/watched")
            self.assertEqual(error.exception.code, 404)
            error.exception.close()
            self.assertGreaterEqual(checks[5] - checks[3], 1.8)
            with condition:
                health["healthy"] = True
            time.sleep(1.2)
            self.assertNotIn("watched", wait_for_app(False))
            self.request("/api/apps/watched", "PUT", app)
            wait_for_checks(7)
            self.assertIn("watched", wait_for_app(True))
            status = self.request("/api/system/status")
            watched = next(app for app in status["applications"] if app["appId"] == "watched")
            self.assertTrue(watched["active"])
        finally:
            callback.shutdown()
            callback.server_close()

    def test_stale_health_failure_cannot_remove_a_new_registration(self):
        reached_retirement = threading.Event()
        continue_retirement = threading.Event()
        retired = threading.Event()
        retire = self.kui.watchdog.retire

        def delayed_retire(app_id, state):
            if app_id == "watched":
                reached_retirement.set()
                if not continue_retirement.wait(5):
                    raise TimeoutError("Test did not release health retirement.")
            retire(app_id, state)
            if app_id == "watched":
                retired.set()

        self.kui.watchdog.retire = delayed_retire
        app = self.request("/api/apps/showcase")
        app["callbackUrl"] = f"http://127.0.0.1:{self.callback.server_port}/missing"
        try:
            self.request("/api/apps/watched", "PUT", app)
            self.assertTrue(reached_retirement.wait(6))
            self.request("/api/apps/watched", "PUT", app)
            continue_retirement.set()
            self.assertTrue(retired.wait(2))
            self.assertEqual(self.request("/api/apps/watched")["name"], app["name"])
        finally:
            continue_retirement.set()

    def test_registration_is_in_memory_and_rejects_missing_ids_and_custom_controls(self):
        self.assertEqual(self.request("/api/apps")["apps"][0]["appId"], "showcase")
        self.assertFalse(self.store_path.exists())
        app = self.request("/api/apps/showcase")
        self.assertEqual(app["name"], "KUI Workbench")
        self.store_path.write_text(json.dumps({"showcase": app}), encoding="utf-8")
        restarted = kui_server.create_server(0, self.store_path.parent)
        try:
            self.assertEqual(restarted.store.list(), [])
            self.assertTrue(self.store_path.exists())
        finally:
            restarted.server_close()
        app = copy.deepcopy(self.request("/api/apps/showcase"))
        app["pages"][0]["children"][0].pop("id")
        with self.assertRaises(HTTPError) as error:
            self.request("/api/apps/other", "PUT", app)
        self.assertEqual(error.exception.code, 400)
        error.exception.close()
        app = copy.deepcopy(self.request("/api/apps/showcase"))
        app["pages"][0]["children"][0]["type"] = "custom"
        with self.assertRaises(HTTPError) as error:
            self.request("/api/apps/other", "PUT", app)
        self.assertEqual(error.exception.code, 400)
        error.exception.close()
        app = copy.deepcopy(self.request("/api/apps/showcase"))
        app["pages"][0]["children"][0]["style"] = "color:red"
        with self.assertRaises(HTTPError) as error:
            self.request("/api/apps/other", "PUT", app)
        self.assertEqual(error.exception.code, 400)
        error.exception.close()
        app = copy.deepcopy(self.request("/api/apps/showcase"))
        app["schemaVersion"] = 2
        with self.assertRaises(HTTPError) as error:
            self.request("/api/apps/other", "PUT", app)
        self.assertEqual(error.exception.code, 400)
        error.exception.close()

    def test_button_value_references_are_validated_on_registration(self):
        app = self.request("/api/apps/showcase")
        app["pages"] = [{"type": "page", "id": "home", "children": [
            {"type": "select", "id": "domain", "label": "Domain", "options": ["News"]},
            {"type": "fieldRow", "id": "fields", "fields": [
                {"id": "name", "name": "newName", "label": "Name", "type": "text",
                 "onChange": "refresh", "valueRefs": ["domain"]}
            ]},
            {"type": "button", "id": "rename", "label": "Rename", "action": "refresh",
             "valueRefs": ["domain", "name"]},
            {"type": "menuButton", "id": "menu", "label": "Actions", "items": [
                {"label": "Rename", "action": "refresh", "valueRefs": ["name"]}
            ]},
        ]}]
        app["actions"] = ["refresh"]
        self.request("/api/apps/value-test", "PUT", app)
        button = app["pages"][0]["children"][2]
        for refs in ([], ["missing"], ["domain", "domain"], ["rename"], [123]):
            with self.subTest(refs=refs):
                button["valueRefs"] = refs
                with self.assertRaises(HTTPError) as error:
                    self.request("/api/apps/value-test", "PUT", app)
                self.assertEqual(error.exception.code, 400)
                error.exception.close()
        button["valueRefs"] = ["domain"]
        button["payload"] = {"controlValues": {}}
        with self.assertRaises(HTTPError) as error:
            self.request("/api/apps/value-test", "PUT", app)
        self.assertEqual(error.exception.code, 400)
        error.exception.close()
        del button["payload"]
        app["pages"][0]["children"][3]["items"][0]["valueRefs"] = ["missing"]
        with self.assertRaises(HTTPError) as error:
            self.request("/api/apps/value-test", "PUT", app)
        self.assertEqual(error.exception.code, 400)
        error.exception.close()

    def test_selectable_table_contract(self):
        app = self.request("/api/apps/showcase")
        app["pages"] = [{"type": "page", "id": "home", "children": [
            {"type": "table", "id": "domains", "label": "Domains", "resource": "domains",
             "columns": [{"key": "id"}], "selectionKey": "id", "onSelect": "refresh"},
            {"type": "button", "id": "delete", "label": "Delete", "action": "refresh",
             "valueRefs": ["domains"]},
        ]}]
        app["actions"] = ["refresh"]
        app["model"]["resources"]["domains"] = {"state": "ready", "items": [{"id": "one"}, {"id": "two"}]}
        self.request("/api/apps/table-test", "PUT", app)
        self.assertTrue(event_allowed(app, {"pageId": "home", "controlId": "domains", "action": "refresh"}))
        self.assertFalse(event_allowed(app, {"pageId": "home", "controlId": "domains", "action": "other"}))
        table = app["pages"][0]["children"][0]
        for items in ([{"id": "one"}, {"id": "one"}], [{"id": ""}], [{}], [{"id": 5}]):
            with self.subTest(items=items):
                app["model"]["resources"]["domains"]["items"] = items
                with self.assertRaises(HTTPError) as error:
                    self.request("/api/apps/table-test", "PUT", app)
                self.assertEqual(error.exception.code, 400)
                error.exception.close()
        app["model"]["resources"]["domains"]["items"] = [{"id": "one"}]
        del table["selectionKey"]
        with self.assertRaises(HTTPError) as error:
            self.request("/api/apps/table-test", "PUT", app)
        self.assertEqual(error.exception.code, 400)
        error.exception.close()
        del table["onSelect"]
        with self.assertRaises(HTTPError) as error:
            self.request("/api/apps/table-test", "PUT", app)
        self.assertEqual(error.exception.code, 400)
        error.exception.close()

    def test_table_links_and_row_actions(self):
        app = self.request("/api/apps/showcase")
        app["pages"] = [{"type": "page", "id": "home", "children": [
            {"type": "table", "id": "services", "label": "Services", "resource": "services", "columns": [
                {"key": "name", "header": "Service"},
                {"key": "name", "header": "Open", "cell": "link", "hrefKey": "url", "label": "Open", "target": "_self"},
                {"key": "name", "header": "Inspect", "cell": "button", "label": "Inspect", "action": "inspect"},
            ]},
        ]}]
        app["actions"] = ["inspect"]
        rows = [{"name": "First", "url": "http://127.0.0.1:8080/"}, {"name": "Second", "url": "https://example.com/"}]
        app["model"]["resources"]["services"] = {"state": "ready", "items": rows}
        self.request("/api/apps/services-test", "PUT", app)
        self.assertTrue(event_allowed(app, {"pageId": "home", "controlId": "services", "action": "inspect"}))
        self.assertFalse(event_allowed(app, {"pageId": "home", "controlId": "services", "action": "other"}))
        for url in ("javascript:alert(1)", "//example.com", "https://user:pass@example.com/",
                    "http://example.com:99999/", "http://example.com\\@evil.com/", ""):
            with self.subTest(url=url):
                rows[1]["url"] = url
                with self.assertRaises(HTTPError) as error:
                    self.request("/api/apps/services-test", "PUT", app)
                self.assertEqual(error.exception.code, 400)
                error.exception.close()
        rows[1]["url"] = "https://example.com/"
        app["pages"][0]["children"][0]["columns"][1]["target"] = "_popup"
        with self.assertRaises(HTTPError) as error:
            self.request("/api/apps/services-test", "PUT", app)
        self.assertEqual(error.exception.code, 400)
        error.exception.close()
        app["pages"][0]["children"][0]["columns"][1]["target"] = "_self"
        column = app["pages"][0]["children"][0]["columns"][2]
        column["action"] = "not-registered"
        with self.assertRaises(HTTPError) as error:
            self.request("/api/apps/services-test", "PUT", app)
        self.assertEqual(error.exception.code, 400)
        error.exception.close()
        column["action"] = "inspect"
        column["valueRefs"] = ["missing"]
        with self.assertRaises(HTTPError) as error:
            self.request("/api/apps/services-test", "PUT", app)
        self.assertEqual(error.exception.code, 400)
        error.exception.close()

    def test_multiple_applications_can_register_and_unregister_independently(self):
        app = self.request("/api/apps/showcase")
        app["name"] = "Second application"
        self.request("/api/apps/second", "PUT", app)
        self.assertEqual({item["appId"] for item in self.request("/api/apps")["apps"]}, {"showcase", "second"})
        self.request("/api/apps/second", "DELETE")
        self.assertEqual([item["appId"] for item in self.request("/api/apps")["apps"]], ["showcase"])
        self.assertIsNone(self.kui.store.get("second"))
        self.assertNotIn("second", self.request("/api/system/status")["traffic"]["app"])

    def test_bad_resources_and_unavailable_callbacks_report_errors(self):
        app = self.request("/api/apps/showcase")
        app["model"]["resources"]["customers.search"]["items"] = None
        with self.assertRaises(HTTPError) as error:
            self.request("/api/apps/other", "PUT", app)
        self.assertEqual(error.exception.code, 400)
        error.exception.close()
        app = self.request("/api/apps/showcase")
        app["callbackUrl"] = f"http://127.0.0.1:{self.callback.server_port}/missing"
        self.request("/api/apps/showcase", "PUT", app)
        button = app["pages"][0]["children"][0]["children"][0]
        with self.assertRaises(HTTPError) as error:
            self.request("/api/apps/showcase/events", "POST", {
                "pageId": "home", "controlId": button["id"], "action": "record.create"
            })
        self.assertEqual(error.exception.code, 502)
        error.exception.close()

    def test_date_contract_for_controls_and_fields(self):
        cases = json.loads((Path(__file__).parent / "date-contract.json").read_text(encoding="utf-8"))
        for case in cases:
            for is_field in (False, True):
                with self.subTest(case=case, is_field=is_field):
                    app = copy.deepcopy(self.definition)
                    node = {"id": "test-date", "label": "Date", **case["properties"]}
                    if is_field:
                        node.update({"name": "date", "control": "datePicker"})
                        app["pages"][0]["children"].append({
                            "type": "fieldRow", "id": "test-field-row", "fields": [node]
                        })
                    else:
                        node["type"] = "datePicker"
                        app["pages"][0]["children"].append(node)
                    app["callbackUrl"] = f"http://127.0.0.1:{self.callback.server_port}/events"
                    if case["valid"]:
                        self.request("/api/apps/date-test", "PUT", app)
                    else:
                        with self.assertRaises(HTTPError) as error:
                            self.request("/api/apps/date-test", "PUT", app)
                        self.assertEqual(error.exception.code, 400)
                        error.exception.close()

    def test_callback_routes_app_and_control_and_updates_live_model(self):
        app = self.request("/api/apps/showcase")
        button = app["pages"][0]["children"][0]["children"][2]
        event = {"pageId": "home", "controlId": button["id"], "action": "resource.offline"}
        result = self.request("/api/apps/showcase/events", "POST", event)
        self.assertEqual(result["state"], "warning")
        self.assertEqual(self.request("/api/apps/showcase")["model"]["resources"]["customers.search"]["state"], "offline")
        event["controlId"] = "not-a-control"
        with self.assertRaises(HTTPError) as error:
            self.request("/api/apps/showcase/events", "POST", event)
        self.assertEqual(error.exception.code, 400)
        error.exception.close()
        with self.assertRaises(HTTPError) as error:
            self.request("/api/apps/other/events", "POST", event)
        self.assertEqual(error.exception.code, 404)
        error.exception.close()


if __name__ == "__main__":
    unittest.main()
