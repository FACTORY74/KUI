"""A standalone local MS Paint-style image editor application for KUI."""

import argparse
import base64
import ctypes
import hashlib
import json
import os
import stat
import tempfile
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen


APP_ID          = "paint"
DEFINITION      = Path(__file__).with_name("paint.json")
DRIVES_PATH     = "@kui:drives"
MAX_FILE_BYTES  = 5 * 1024 * 1024
MAX_EVENT_BYTES = 8 * 1024 * 1024
IMAGE_TYPES     = {
    ".bmp":  "image/bmp",
    ".jpeg": "image/jpeg",
    ".jpg":  "image/jpeg",
    ".png":  "image/png",
    ".webp": "image/webp",
}


def is_raster_image(data):
    return (data.startswith(b"\x89PNG\r\n\x1a\n") or data.startswith(b"\xff\xd8\xff") or
            data.startswith(b"BM") or (data.startswith(b"RIFF") and data[8:12] == b"WEBP"))


class ImageFiles:
    def __init__(self, root):
        self.root = root.resolve(strict=True)
        if not self.root.is_dir():
            raise ValueError("The image root must be a directory.")
        self.lock = threading.Lock()

    def folder(self, folder=None):
        if folder is None:
            return self.root
        if not isinstance(folder, str) or not Path(folder).is_absolute():
            raise ValueError("An absolute folder path is required.")
        path = Path(folder).resolve(strict=True)
        if not path.is_dir():
            raise ValueError("The selected path is not a folder.")
        return path

    @staticmethod
    def drives():
        if os.name != "nt":
            return [Path("/")]
        bitmask = ctypes.windll.kernel32.GetLogicalDrives()
        return [Path(f"{letter}:\\") for index, letter in enumerate("ABCDEFGHIJKLMNOPQRSTUVWXYZ")
                if bitmask & (1 << index)]

    def folders(self, folder=None):
        if folder == DRIVES_PATH:
            entries = [{"name": str(drive), "path": str(drive)} for drive in self.drives()]
            return {"path": DRIVES_PATH, "parent": None, "entries": entries, "selectable": False}
        path = self.folder(folder)
        with os.scandir(path) as listing:
            entries = [{"name": entry.name, "path": str(path / entry.name)}
                       for entry in listing if not entry.is_symlink() and entry.is_dir(follow_symlinks=False)]
        entries.sort(key=lambda item: (item["name"].casefold(), item["name"]))
        parent = str(path.parent) if path.parent != path else (DRIVES_PATH if os.name == "nt" else None)
        return {"path": str(path), "parent": parent, "entries": entries, "selectable": True}

    def resolve(self, relative, folder=None):
        if not isinstance(relative, str) or Path(relative).is_absolute():
            raise ValueError("A relative image path is required.")
        root      = self.folder(folder)
        candidate = root / relative
        path      = candidate.resolve(strict=True)
        try:
            path.relative_to(root)
        except ValueError as exc:
            raise ValueError("The path is outside the image folder.") from exc
        return path

    def browse(self, relative, folder=None):
        root           = self.folder(folder)
        directory_path = self.resolve(relative, str(root))
        if not directory_path.is_dir():
            raise ValueError("The selected path is not a folder.")
        entries = []
        with os.scandir(directory_path) as listing:
            for entry in listing:
                if entry.is_symlink():
                    continue
                directory = entry.is_dir(follow_symlinks=False)
                if not directory and (not entry.is_file(follow_symlinks=False) or
                                      Path(entry.name).suffix.casefold() not in IMAGE_TYPES):
                    continue
                path = Path(entry.path).relative_to(root).as_posix()
                entries.append({"name": entry.name, "path": path, "directory": directory})
        entries.sort(key=lambda item: (not item["directory"], item["name"].casefold(), item["name"]))
        return entries

    def open(self, relative, folder=None):
        path = self.resolve(relative, folder)
        if not path.is_file() or path.suffix.casefold() not in IMAGE_TYPES:
            raise ValueError("The selected file is not a supported image.")
        with self.lock:
            data = path.read_bytes()
        if len(data) > MAX_FILE_BYTES:
            raise ValueError("The image is larger than 5 MiB.")
        return {
            "path":       relative,
            "name":       path.name,
            "type":       IMAGE_TYPES[path.suffix.casefold()],
            "contentBase64": base64.b64encode(data).decode("ascii"),
            "version":    hashlib.sha256(data).hexdigest(),
        }

    def save(self, relative, content_base64, version, folder=None):
        if not isinstance(content_base64, str) or not isinstance(version, str):
            raise ValueError("Saving requires image data and a file version.")
        path = self.resolve(relative, folder)
        if not path.is_file() or path.suffix.casefold() not in IMAGE_TYPES:
            raise ValueError("The selected file is not a supported image.")
        try:
            data = base64.b64decode(content_base64, validate=True)
        except (ValueError, TypeError) as exc:
            raise ValueError("The image data is not valid Base64.") from exc
        if not data or len(data) > MAX_FILE_BYTES:
            raise ValueError("The saved image must be between 1 byte and 5 MiB.")
        if not is_raster_image(data):
            raise ValueError("The saved data is not a PNG, JPEG, WebP or BMP image.")
        with self.lock:
            current = path.read_bytes()
            if hashlib.sha256(current).hexdigest() != version:
                raise ValueError("The image changed on disk. Reopen it before saving.")
            if not path.stat().st_mode & stat.S_IWUSR:
                raise ValueError("The image is read-only.")
            temporary = None
            try:
                with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as file:
                    temporary = Path(file.name)
                    file.write(data)
                os.chmod(temporary, stat.S_IMODE(path.stat().st_mode))
                if hashlib.sha256(path.read_bytes()).hexdigest() != version:
                    raise ValueError("The image changed on disk. Reopen it before saving.")
                os.replace(temporary, path)
                temporary = None
            finally:
                if temporary is not None:
                    temporary.unlink(missing_ok=True)
        return hashlib.sha256(data).hexdigest()


def handle_event(files, event):
    if event.get("appId") != APP_ID or event.get("pageId") != "editor" or event.get("controlId") != "editor":
        raise ValueError("Unexpected image editor event.")
    path   = event.get("path")
    folder = event.get("folder")
    action = event.get("action")
    if action == "image.browse":
        root = files.folder(folder)
        return {"folder": str(root), "entries": files.browse(path, str(root))}
    if action == "folder.browse":
        return files.folders(path)
    if action == "image.open":
        return {"image": files.open(path, folder)}
    if action == "image.save":
        return {"version": files.save(path, event.get("contentBase64"), event.get("version"), folder)}
    raise ValueError("Unknown image editor action.")


class PaintHandler(BaseHTTPRequestHandler):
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
        if (self.headers.get("Origin") is not None or
                self.headers.get("Host") != f"127.0.0.1:{self.server.server_port}"):
            self.send_error(403)
            return
        try:
            if self.headers.get_content_type() != "application/json":
                raise ValueError("Content-Type must be application/json.")
            length = int(self.headers.get("Content-Length", ""))
            if length < 1 or length > MAX_EVENT_BYTES:
                raise ValueError("Invalid request length.")
            event = json.loads(self.rfile.read(length))
            if not isinstance(event, dict):
                raise ValueError("The image editor event must be an object.")
            result = handle_event(self.server.files, event)
        except (OSError, ValueError) as exc:
            result = {"state": "danger", "message": str(exc)}
        body = json.dumps(result).encode("utf-8")
        self.send_response(200)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)


def load_definition():
    with DEFINITION.open(encoding="utf-8") as file:
        return json.load(file)


def create_server(port, root):
    server       = ThreadingHTTPServer(("127.0.0.1", port), PaintHandler)
    server.files = ImageFiles(root)
    return server


def register(kui_url, server):
    definition                 = load_definition()
    definition["callbackUrl"] = f"http://127.0.0.1:{server.server_port}/events"
    request = Request(f"{kui_url.rstrip('/')}/api/apps/{APP_ID}", json.dumps(definition).encode("utf-8"),
                      {"Content-Type": "application/json"}, method="PUT")
    with urlopen(request, timeout=10) as response:
        return json.load(response)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--kui-url", default="http://127.0.0.1:4173")
    parser.add_argument("--port", type=int, default=4178)
    parser.add_argument("--directory", type=Path, default=Path.cwd())
    args = parser.parse_args()
    server = create_server(args.port, args.directory)
    try:
        register(args.kui_url, server)
        print(f"KUI Paint registered; editing {server.files.root}.", flush=True)
        server.serve_forever()
    except HTTPError as exc:
        raise SystemExit(f"Could not register Paint with KUI: {exc}") from exc
    except URLError as exc:
        raise SystemExit(f"Could not register Paint with KUI: {exc}") from exc
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
