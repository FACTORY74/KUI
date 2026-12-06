"""HTTP byte counters, throughput, and endpoint bandwidth history."""

import io
import threading
import time
from collections import defaultdict, deque
from typing import Optional


ENDPOINTS = (
    "GET /api/apps",
    "GET /api/apps/{appId}",
    "PUT /api/apps/{appId}",
    "DELETE /api/apps/{appId}",
    "POST /api/apps/{appId}/events",
    "GET /api/system/status",
    "PUT /api/system/settings",
)


class TrafficMetrics:
    def __init__(self):
        self.lock = threading.Lock()
        self.totals = defaultdict(lambda: [0, 0])
        self.recent = deque()
        self.endpoint_history = {}
        self.apps = set()

    def add_app(self, app_id):
        with self.lock:
            self.apps.add(app_id)

    def remove_app(self, app_id):
        with self.lock:
            self.apps.discard(app_id)
            key = ("app", app_id)
            self.totals.pop(key, None)
            self.recent = deque(entry for entry in self.recent if entry[1] != key)

    def record(self, endpoint, app_id, received, sent):
        if not received and not sent:
            return
        with self.lock:
            now = time.monotonic()
            keys = []
            if endpoint:
                keys.append(("endpoint", endpoint))
                bucket = self.endpoint_history.setdefault(int(now), defaultdict(int))
                bucket[endpoint] += received + sent
            if app_id in self.apps:
                keys.append(("app", app_id))
            for key in keys:
                totals = self.totals[key]
                totals[0] += received
                totals[1] += sent
                self.recent.append((now, key, received, sent))
            self._prune(now)

    def _prune(self, now):
        while self.recent and self.recent[0][0] <= now - 1:
            self.recent.popleft()
        for second in list(self.endpoint_history):
            if second < int(now) - 60:
                del self.endpoint_history[second]

    def snapshot(self):
        with self.lock:
            now = time.monotonic()
            self._prune(now)
            rates = defaultdict(lambda: [0, 0])
            for _, key, received, sent in self.recent:
                rates[key][0] += received
                rates[key][1] += sent
            keys = set(self.totals) | {("endpoint", endpoint) for endpoint in ENDPOINTS}
            result = {
                kind: {
                    name: {
                        "receivedBytes": self.totals[(kind, name)][0],
                        "sentBytes": self.totals[(kind, name)][1],
                        "receivedBytesPerSecond": rates[(kind, name)][0],
                        "sentBytesPerSecond": rates[(kind, name)][1],
                    }
                    for key_kind, name in sorted(keys) if key_kind == kind
                }
                for kind in ("endpoint", "app")
            }
            endpoint_history = {
                name: [self.endpoint_history.get(second, {}).get(name, 0)
                       for second in range(int(now) - 60, int(now))]
                for name in result["endpoint"]
            }
            return {**result, "endpointHistory": endpoint_history}


class CountingReader(io.BufferedReader):
    def __init__(self, stream, on_read):
        super().__init__(stream)
        self.source = stream
        self.on_read = on_read

    def read(self, size: Optional[int] = -1):
        data = self.source.read(size)
        self.on_read(len(data))
        return data

    def readline(self, size: Optional[int] = -1):
        data = self.source.readline(size)
        self.on_read(len(data))
        return data

    def readinto(self, buffer):
        size = self.source.readinto(buffer)
        if size is None:
            raise BlockingIOError("HTTP stream read would block.")
        self.on_read(size)
        return size


class CountingWriter(io.BufferedIOBase):
    def __init__(self, stream, on_write):
        self.stream = stream
        self.on_write = on_write

    def write(self, data):
        written = self.stream.write(data)
        self.on_write(written)
        return written

    def flush(self):
        self.stream.flush()

    def close(self):
        try:
            super().close()
        finally:
            self.stream.close()
