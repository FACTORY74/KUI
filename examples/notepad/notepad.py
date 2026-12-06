"""A standalone local plain-text editor application for KUI."""

import argparse
import codecs
import ctypes
import hashlib
import json
import os
import stat
import tempfile
import threading
import unicodedata
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.error import URLError
from urllib.request import Request, urlopen


MAX_FILE_BYTES = 1024 * 1024
MAX_EVENT_BYTES = 8 * 1024 * 1024
APP_ID = "notepad"
ACTIONS = ["file.browse", "folder.browse", "file.open", "file.save"]
DRIVES_PATH = "@kui:drives"


class EditorFiles:
    def __init__(self, root):
        self.root = root.resolve(strict=True)
        if not self.root.is_dir():
            raise ValueError("The editor root must be a directory.")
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
            raise ValueError("A relative file path is required.")
        root = self.folder(folder)
        candidate = root / relative
        path = candidate.resolve(strict=True)
        try:
            path.relative_to(root)
        except ValueError as exc:
            raise ValueError("The path is outside the editor folder.") from exc
        return path

    def browse(self, relative, folder=None):
        root = self.folder(folder)
        directory_path = self.resolve(relative, str(root))
        if not directory_path.is_dir():
            raise ValueError("The selected path is not a folder.")
        entries = []
        with os.scandir(directory_path) as listing:
            for entry in listing:
                if entry.is_symlink():
                    continue
                directory = entry.is_dir(follow_symlinks=False)
                if not directory and not entry.is_file(follow_symlinks=False):
                    continue
                path = Path(entry.path).relative_to(root).as_posix()
                entries.append({"name": entry.name, "path": path, "directory": directory})
        entries.sort(key=lambda item: (not item["directory"], item["name"].casefold(), item["name"]))
        return entries

    def read(self, relative, folder=None):
        path = self.resolve(relative, folder)
        if not path.is_file():
            raise ValueError("The selected path is not a file.")
        with path.open("rb") as file:
            data = file.read(MAX_FILE_BYTES + 1)
        if len(data) > MAX_FILE_BYTES:
            raise ValueError("The file is larger than 1 MiB.")
        if data.startswith(codecs.BOM_UTF8):
            encoding, prefix = "utf-8", codecs.BOM_UTF8
        elif data.startswith(codecs.BOM_UTF16_LE):
            encoding, prefix = "utf-16-le", codecs.BOM_UTF16_LE
        elif data.startswith(codecs.BOM_UTF16_BE):
            encoding, prefix = "utf-16-be", codecs.BOM_UTF16_BE
        else:
            encoding, prefix = "utf-8", b""
        try:
            text = data[len(prefix):].decode(encoding)
        except UnicodeDecodeError as exc:
            if prefix:
                raise ValueError("The file has invalid UTF-16 text.") from exc
            try:
                text = data.decode("cp1252")
            except UnicodeDecodeError as fallback:
                raise ValueError("The file is not UTF-8, Windows-1252 or BOM-marked UTF-16 text.") from fallback
            encoding = "cp1252"
        if any(unicodedata.category(char) == "Cc" and char not in "\t\r\n" for char in text):
            raise ValueError("The file contains binary control characters.")
        crlf = text.count("\r\n")
        without_crlf = text.replace("\r\n", "")
        kinds = sum((bool(crlf), "\n" in without_crlf, "\r" in without_crlf))
        if kinds > 1:
            raise ValueError("Files with mixed line endings cannot be edited safely.")
        newline = "\r\n" if crlf else "\r" if "\r" in without_crlf else "\n"
        text = text.replace("\r\n", "\n").replace("\r", "\n")
        return path, data, text, encoding, prefix, newline

    def open(self, relative, folder=None):
        with self.lock:
            _, data, text, _, _, _ = self.read(relative, folder)
        return {"path": relative, "text": text, "version": hashlib.sha256(data).hexdigest()}

    def save(self, relative, text, version, folder=None):
        if not isinstance(text, str) or not isinstance(version, str):
            raise ValueError("Saving requires text and a file version.")
        if any(unicodedata.category(char) == "Cc" and char not in "\t\n" for char in text):
            raise ValueError("The text contains unsupported control characters.")
        with self.lock:
            path, data, _, encoding, prefix, newline = self.read(relative, folder)
            if hashlib.sha256(data).hexdigest() != version:
                raise ValueError("The file changed on disk. Reopen it before saving.")
            if not path.stat().st_mode & stat.S_IWUSR:
                raise ValueError("The file is read-only.")
            encoded = prefix + text.replace("\n", newline).encode(encoding)
            if len(encoded) > MAX_FILE_BYTES:
                raise ValueError("The file would exceed 1 MiB.")
            temporary = None
            try:
                with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as file:
                    temporary = Path(file.name)
                    file.write(encoded)
                os.chmod(temporary, stat.S_IMODE(path.stat().st_mode))
                current = self.resolve(relative, folder)
                if current != path or hashlib.sha256(current.read_bytes()).hexdigest() != version:
                    raise ValueError("The file changed on disk. Reopen it before saving.")
                os.replace(temporary, path)
                temporary = None
            finally:
                if temporary is not None:
                    temporary.unlink(missing_ok=True)
        return hashlib.sha256(encoded).hexdigest()


def handle_event(files, event):
    if event.get("appId") != APP_ID or event.get("pageId") != "editor" or event.get("controlId") != "editor":
        raise ValueError("Unexpected editor event.")
    path = event.get("path")
    folder = event.get("folder")
    if event.get("action") == "file.browse":
        root = files.folder(folder)
        return {"folder": str(root), "entries": files.browse(path, str(root))}
    if event.get("action") == "folder.browse":
        return files.folders(path)
    if event.get("action") == "file.open":
        return {"document": files.open(path, folder)}
    if event.get("action") == "file.save":
        return {"version": files.save(path, event.get("text"), event.get("version"), folder)}
    raise ValueError("Unknown editor action.")


class NotepadHandler(BaseHTTPRequestHandler):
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
                raise ValueError("The editor event must be an object.")
            result = handle_event(self.server.files, event)
        except (ValueError, OSError, UnicodeError) as exc:
            result = {"state": "danger", "message": str(exc)}
        body = json.dumps(result, ensure_ascii=False).encode("utf-8")
        self.send_response(200)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)


def create_server(port, root):
    files = EditorFiles(root)
    server = ThreadingHTTPServer(("127.0.0.1", port), NotepadHandler)
    server.files = files
    return server


def register(kui_url, server):
    definition = {
        "schemaVersion": 1, "name": "KUI Notepad",
        "callbackUrl": f"http://127.0.0.1:{server.server_port}/events",
        "actions": ACTIONS, "model": {},
        "pages": [{
            "type": "page", "id": "editor", "title": "Notepad", "subtitle": "Simple text editor",
            "children": [{
                "type": "documentEditor", "id": "editor", "label": "Text editor",
                "onBrowse": "file.browse", "onBrowseFolders": "folder.browse",
                "onOpen": "file.open", "onSave": "file.save"
            }]
        }]
    }
    request = Request(f"{kui_url.rstrip('/')}/api/apps/{APP_ID}", json.dumps(definition).encode("utf-8"),
                      {"Content-Type": "application/json"}, method="PUT")
    with urlopen(request, timeout=10) as response:
        return json.load(response)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--kui-url", default="http://127.0.0.1:4173")
    parser.add_argument("--port", type=int, default=4175)
    parser.add_argument("--directory", type=Path, default=Path.cwd())
    args = parser.parse_args()
    server = create_server(args.port, args.directory)
    try:
        register(args.kui_url, server)
        print(f"KUI Notepad registered; editing {server.files.root}.", flush=True)
        server.serve_forever()
    except URLError as exc:
        raise SystemExit(f"Could not register notepad with KUI: {exc}") from exc
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
