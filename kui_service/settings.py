"""Persist the loopback listener settings for the next KUI startup."""

import ipaddress
import json
import os
import tempfile
import threading


DEFAULTS = {"host": "127.0.0.1", "port": 4173}


def validate_settings(value):
    if not isinstance(value, dict) or set(value) != {"host", "port"}:
        raise ValueError("Settings require host and port.")
    if not isinstance(value["host"], str):
        raise ValueError("Host must be a loopback IPv4 address.")
    try:
        address = ipaddress.IPv4Address(value["host"])
    except (ValueError, TypeError) as exc:
        raise ValueError("Host must be a loopback IPv4 address.") from exc
    if not address.is_loopback:
        raise ValueError("Host must be a loopback IPv4 address.")
    if type(value["port"]) is not int or not 1 <= value["port"] <= 65535:
        raise ValueError("Port must be an integer from 1 to 65535.")
    return {"host": str(address), "port": value["port"]}


class SettingsStore:
    def __init__(self, path):
        self.path = path
        self.lock = threading.RLock()
        if path.exists():
            with path.open(encoding="utf-8") as file:
                self.settings = validate_settings(json.load(file))
        else:
            self.settings = dict(DEFAULTS)

    def get(self):
        with self.lock:
            return dict(self.settings)

    def put(self, value):
        settings = validate_settings(value)
        with self.lock:
            self.path.parent.mkdir(parents=True, exist_ok=True)
            filename = None
            try:
                with tempfile.NamedTemporaryFile(mode="w", encoding="utf-8", dir=self.path.parent, delete=False) as file:
                    filename = file.name
                    json.dump(settings, file, indent=2)
                    file.write("\n")
                os.replace(filename, self.path)
            finally:
                if filename and os.path.exists(filename):
                    os.unlink(filename)
            self.settings = settings
        return dict(settings)
