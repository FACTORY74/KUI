chaos"""Local application callback transport."""

import json
import http.client
from contextlib import contextmanager
from urllib.request import HTTPHandler, HTTPRedirectHandler, ProxyHandler, Request, build_opener

from .contract import reject_nonfinite
from .metrics import CountingReader


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


@contextmanager
def open_callback(request, timeout, metrics, app_id):
    counts = {"received": 0, "sent": 0}

    def received(size):
        counts["received"] += size

    class CountingResponse(http.client.HTTPResponse):
        def __init__(self, *args, **kwargs):
            super().__init__(*args, **kwargs)
            self.fp = CountingReader(self.fp, on_read=received)

    class CountingConnection(http.client.HTTPConnection):
        response_class = CountingResponse

        def send(self, data):
            if not isinstance(data, (bytes, bytearray, memoryview)):
                raise TypeError("Callback request data must be bytes.")
            super().send(data)
            counts["sent"] += memoryview(data).nbytes

    class CountingHandler(HTTPHandler):
        def http_open(self, req):
            return self.do_open(CountingConnection, req)

    client = build_opener(ProxyHandler({}), NoRedirect(), CountingHandler())
    try:
        with client.open(request, timeout=timeout) as response:
            yield response
    finally:
        metrics.record(None, app_id, counts["received"], counts["sent"])


def send_callback(url, event, max_body, metrics, app_id):
    payload = json.dumps(event, allow_nan=False).encode("utf-8")
    request = Request(url, payload, {"Content-Type": "application/json"}, method="POST")
    with open_callback(request, 10, metrics, app_id) as response:
        content = response.read(max_body + 1)
        if len(content) > max_body:
            raise ValueError("Callback response exceeds 8 MiB.")
        result = json.loads(content, parse_constant=reject_nonfinite)
    if not isinstance(result, dict):
        raise ValueError("Callback must return a JSON object.")
    return result


