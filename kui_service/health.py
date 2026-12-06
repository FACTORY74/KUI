"""Monitor connected application callback availability."""

import threading
import time
from dataclasses import dataclass, field
from http.client import HTTPException
from urllib.error import HTTPError, URLError
from urllib.request import Request

from .callbacks import open_callback

CHECK_INTERVAL = 1.0
CHECK_TIMEOUT = 0.8
MISSED_CHECKS = 3


@dataclass
class HealthState:
    url: str
    stop: threading.Event = field(default_factory=threading.Event)
    failures: int = 0


class HealthWatchdog:
    def __init__(self, logger, metrics, retire):
        self.logger = logger
        self.metrics = metrics
        self.retire = retire
        self.lock = threading.Lock()
        self.apps = {}
        self.threads = set()
        self.closed = False

    def track(self, app_id, callback_url):
        with self.lock:
            if self.closed:
                raise RuntimeError("Application watchdog has stopped.")
            previous = self.apps.get(app_id)
            if previous and previous.url == callback_url and previous.failures == 0:
                return
            if previous:
                previous.stop.set()
            state = HealthState(callback_url)
            thread = threading.Thread(target=self._watch, args=(app_id, state), daemon=True)
            self.apps[app_id] = state
            self.threads.add(thread)
            thread.start()

    def remove(self, app_id):
        with self.lock:
            state = self.apps.pop(app_id, None)
            if state:
                state.stop.set()

    def remove_if_current(self, app_id, state):
        with self.lock:
            if self.apps.get(app_id) is not state:
                return False
            del self.apps[app_id]
            state.stop.set()
            return True

    def _watch(self, app_id, state):
        try:
            next_check = time.monotonic() + CHECK_INTERVAL
            while not state.stop.wait(max(0, next_check - time.monotonic())):
                try:
                    request = Request(state.url, method="HEAD")
                    with open_callback(request, CHECK_TIMEOUT, self.metrics, app_id) as response:
                        healthy = 200 <= response.status < 300
                except HTTPError as exc:
                    exc.close()
                    healthy = False
                except (URLError, TimeoutError, OSError, HTTPException):
                    healthy = False
                with self.lock:
                    if self.apps.get(app_id) is not state:
                        return
                    state.failures = 0 if healthy else state.failures + 1
                    failed = state.failures >= MISSED_CHECKS
                if failed:
                    self.logger.warning("Application %s disconnected after %s missed health checks.", app_id, MISSED_CHECKS)
                    self.retire(app_id, state)
                    return
                next_check = max(next_check + CHECK_INTERVAL, time.monotonic())
        except Exception:
            self.logger.exception("Application %s health watchdog failed.", app_id)
            self.retire(app_id, state)
        finally:
            with self.lock:
                self.threads.discard(threading.current_thread())

    def close(self):
        with self.lock:
            self.closed = True
            for state in self.apps.values():
                state.stop.set()
            threads = list(self.threads)
        for thread in threads:
            thread.join()
