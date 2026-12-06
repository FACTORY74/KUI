import socket
import threading
import unittest
from urllib.request import Request
from unittest.mock import patch

from kui_service.callbacks import open_callback
from kui_service.metrics import TrafficMetrics


class CallbackTrafficTests(unittest.TestCase):
    def test_endpoint_history_uses_sixty_completed_seconds(self):
        metrics = TrafficMetrics()
        with patch("kui_service.metrics.time.monotonic", return_value=100.25):
            metrics.record("GET /api/apps", "example", 200, 300)
            metrics.record("GET /api/apps", None, 10, 20)
            metrics.record("GET /api/system/status", None, 7, 8)
        with patch("kui_service.metrics.time.monotonic", return_value=101.2):
            metrics.record("GET /api/apps", None, 1000, 0)
            history = metrics.snapshot()["endpointHistory"]
        self.assertEqual(len(history["GET /api/apps"]), 60)
        self.assertEqual(history["GET /api/apps"][-1], 530)
        self.assertEqual(history["GET /api/system/status"][-1], 15)
        self.assertEqual(history["PUT /api/system/settings"], [0] * 60)
        with patch("kui_service.metrics.time.monotonic", return_value=160.5):
            history = metrics.snapshot()["endpointHistory"]
        self.assertEqual(history["GET /api/apps"][0], 530)
        self.assertEqual(history["GET /api/apps"][1], 1000)
        with patch("kui_service.metrics.time.monotonic", return_value=161.1):
            history = metrics.snapshot()["endpointHistory"]
        self.assertEqual(history["GET /api/apps"][0], 1000)
        self.assertEqual(sum(history["GET /api/apps"]), 1000)

    def test_bandwidth_is_a_one_second_window_but_totals_remain(self):
        metrics = TrafficMetrics()
        metrics.add_app("example")
        with patch("kui_service.metrics.time.monotonic", return_value=10.0):
            metrics.record("GET /api/apps", "example", 200, 300)
        with patch("kui_service.metrics.time.monotonic", return_value=10.5):
            current = metrics.snapshot()["app"]["example"]
        self.assertEqual((current["receivedBytesPerSecond"], current["sentBytesPerSecond"]), (200, 300))
        with patch("kui_service.metrics.time.monotonic", return_value=11.0):
            expired = metrics.snapshot()["app"]["example"]
        self.assertEqual((expired["receivedBytesPerSecond"], expired["sentBytesPerSecond"]), (0, 0))
        self.assertEqual((expired["receivedBytes"], expired["sentBytes"]), (200, 300))

    def test_disconnected_app_traffic_is_forgotten_and_not_recreated_by_late_requests(self):
        metrics = TrafficMetrics()
        metrics.add_app("example")
        metrics.record("GET /api/apps", "example", 200, 300)
        metrics.remove_app("example")
        metrics.record("GET /api/apps", "example", 10, 20)
        self.assertNotIn("example", metrics.snapshot()["app"])
        self.assertEqual(metrics.snapshot()["endpoint"]["GET /api/apps"]["receivedBytes"], 210)
        metrics.add_app("example")
        metrics.record(None, "example", 1, 2)
        self.assertEqual(metrics.snapshot()["app"]["example"]["receivedBytes"], 1)

    def test_callback_includes_http_request_and_response_headers(self):
        response = b"HTTP/1.1 200 OK\r\nContent-Length: 0\r\nConnection: close\r\n\r\n"
        received = []
        with socket.socket() as listener:
            listener.bind(("127.0.0.1", 0))
            listener.listen()

            def serve():
                with listener.accept()[0] as connection:
                    request = bytearray()
                    while b"\r\n\r\n" not in request:
                        chunk = connection.recv(4096)
                        if not chunk:
                            break
                        request.extend(chunk)
                    received.append(bytes(request))
                    connection.sendall(response)

            thread = threading.Thread(target=serve)
            thread.start()
            metrics = TrafficMetrics()
            metrics.add_app("example")
            url = f"http://127.0.0.1:{listener.getsockname()[1]}/events"
            with open_callback(Request(url, method="HEAD"), 2, metrics, "example") as result:
                self.assertEqual(result.status, 200)
            thread.join(timeout=2)
            self.assertFalse(thread.is_alive())
        traffic = metrics.snapshot()["app"]["example"]
        self.assertEqual(traffic["sentBytes"], len(received[0]))
        self.assertEqual(traffic["receivedBytes"], len(response))

    def test_callback_includes_post_request_and_response_bodies(self):
        body = b'{"ok":true}'
        response = b"HTTP/1.1 200 OK\r\nContent-Length: 11\r\nConnection: close\r\n\r\n" + body
        received = []
        with socket.socket() as listener:
            listener.bind(("127.0.0.1", 0))
            listener.listen()

            def serve():
                with listener.accept()[0] as connection:
                    request = bytearray()
                    while b"\r\n\r\n" not in request:
                        chunk = connection.recv(4096)
                        if not chunk:
                            return
                        request.extend(chunk)
                    header, payload = bytes(request).split(b"\r\n\r\n", 1)
                    length = next(int(line.split(b":", 1)[1]) for line in header.split(b"\r\n")
                                  if line.lower().startswith(b"content-length:"))
                    while len(payload) < length:
                        chunk = connection.recv(length - len(payload))
                        if not chunk:
                            return
                        payload += chunk
                    received.append(header + b"\r\n\r\n" + payload)
                    connection.sendall(response)

            thread = threading.Thread(target=serve, daemon=True)
            thread.start()
            metrics = TrafficMetrics()
            metrics.add_app("example")
            url = f"http://127.0.0.1:{listener.getsockname()[1]}/events"
            request = Request(url, b'{"action":"test"}', method="POST")
            with open_callback(request, 2, metrics, "example") as result:
                self.assertEqual(result.read(), body)
            thread.join(timeout=2)
            self.assertFalse(thread.is_alive())
        traffic = metrics.snapshot()["app"]["example"]
        self.assertEqual(traffic["sentBytes"], len(received[0]))
        self.assertEqual(traffic["receivedBytes"], len(response))


if __name__ == "__main__":
    unittest.main()
