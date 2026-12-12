import base64
import json
import tempfile
import threading
import unittest
from pathlib import Path
from urllib.request import urlopen

import kui_server
from examples.paint import paint


PNG = base64.b64decode(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScL8WAAAAABJRU5ErkJggg=="
)


class PaintTests(unittest.TestCase):
    def setUp(self):
        self.directory = tempfile.TemporaryDirectory()
        self.root      = Path(self.directory.name)
        self.files     = paint.ImageFiles(self.root)

    def tearDown(self):
        self.directory.cleanup()

    def test_image_browser_lists_only_supported_images_and_folders(self):
        (self.root / "assets").mkdir()
        (self.root / "photo.png").write_bytes(PNG)
        (self.root / "notes.txt").write_text("not an image", encoding="utf-8")

        entries = self.files.browse("")

        self.assertEqual([(entry["name"], entry["directory"]) for entry in entries], [
            ("assets", True),
            ("photo.png", False),
        ])

    def test_open_and_save_are_versioned_and_scoped(self):
        image_path = self.root / "photo.png"
        image_path.write_bytes(PNG)

        opened = self.files.open("photo.png")

        self.assertEqual(opened["type"], "image/png")
        self.assertEqual(base64.b64decode(opened["contentBase64"]), PNG)
        version = self.files.save("photo.png", opened["contentBase64"], opened["version"])
        self.assertEqual(version, opened["version"])
        with self.assertRaisesRegex(ValueError, "not a PNG"):
            self.files.save("photo.png", base64.b64encode(b"not an image").decode(), version)
        with self.assertRaises((FileNotFoundError, ValueError)):
            self.files.open("missing.jpg")
        with self.assertRaises((ValueError, FileNotFoundError)):
            self.files.open("../outside.png")

    def test_event_contract_returns_image_document(self):
        (self.root / "photo.webp").write_bytes(PNG)

        result = paint.handle_event(self.files, {
            "appId":    "paint",
            "pageId":   "editor",
            "controlId": "editor",
            "action":   "image.open",
            "path":     "photo.webp",
        })

        self.assertEqual(result["image"]["path"], "photo.webp")
        self.assertEqual(result["image"]["type"], "image/webp")

    def test_registers_the_paint_extension(self):
        callback = paint.create_server(0, self.root)
        kui      = kui_server.create_server(0, self.root / "kui-data")
        for server in (callback, kui):
            threading.Thread(target=server.serve_forever, daemon=True).start()
        try:
            base_url = f"http://127.0.0.1:{kui.server_port}"
            paint.register(base_url, callback)
            with urlopen(f"{base_url}/api/apps/paint") as response:
                definition = json.load(response)
            self.assertEqual(definition["name"], "KUI Paint")
            self.assertEqual(definition["uiExtension"]["module"], "/examples/paint/paint-ui.js")
        finally:
            for server in (kui, callback):
                server.shutdown()
                server.server_close()


if __name__ == "__main__":
    unittest.main()
