"""In-memory registrations for connected applications."""

import threading

from .contract import validate_app


class AppStore:
    def __init__(self):
        self.lock = threading.RLock()
        self.apps = {}
        self.revisions = {}

    def put(self, app_id, app):
        validate_app(app, app_id)
        with self.lock:
            self.apps[app_id] = app
            self.revisions[app_id] = self.revisions.get(app_id, 0) + 1
            return self.revisions[app_id]

    def delete(self, app_id):
        with self.lock:
            if app_id not in self.apps:
                return False
            del self.apps[app_id]
            self.revisions.pop(app_id, None)
            return True

    def get(self, app_id):
        with self.lock:
            return self.apps.get(app_id)

    def get_with_revision(self, app_id):
        with self.lock:
            return self.apps.get(app_id), self.revisions.get(app_id)

    def list(self):
        with self.lock:
            return [
                {"appId": key, "name": value["name"], "revision": self.revisions[key]}
                for key, value in self.apps.items()
            ]

    def update_model(self, app_id, original, model):
        if not isinstance(model, dict):
            raise ValueError("Callback model must be an object.")
        with self.lock:
            if self.apps.get(app_id) is not original:
                raise ValueError("Application changed while its callback was running.")
            return self.put(app_id, {**original, "model": model})


