import codecs
import json
import os
import subprocess
import sys
import tempfile
import threading
import unittest
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import Request, urlopen

import kui_server
from examples.notepad import notepad


class NotepadTests(unittest.TestCase):
    def setUp(self):
        self.directory = tempfile.TemporaryDirectory()
        self.root = Path(self.directory.name)
        self.files = notepad.EditorFiles(self.root)

    def tearDown(self):
        self.directory.cleanup()

    def test_application_starts_from_another_working_directory(self):
        script = Path(notepad.__file__).resolve()
        result = subprocess.run([sys.executable, str(script), "--help"], cwd=self.root,
                                capture_output=True, text=True, timeout=10)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn("--kui-url", result.stdout)

    def test_browse_and_open_text_safely(self):
        (self.root / "folder").mkdir()
        (self.root / "folder" / "note.txt").write_text("hello", encoding="utf-8")
        (self.root / "binary.bin").write_bytes(b"\x00\x01")
        entries = self.files.browse("")
        self.assertEqual([(entry["name"], entry["directory"]) for entry in entries],
                         [("folder", True), ("binary.bin", False)])
        self.assertEqual(self.files.browse("folder")[0]["path"], "folder/note.txt")
        self.assertEqual(self.files.open("folder/note.txt")["text"], "hello")
        with self.assertRaisesRegex(ValueError, "binary"):
            self.files.open("binary.bin")
        with self.assertRaises((ValueError, FileNotFoundError)):
            self.files.open("../outside.txt")
        with self.assertRaises(ValueError):
            self.files.open(str(self.root / "binary.bin"))

    def test_selecting_folders_keeps_file_requests_scoped(self):
        first = self.root / "first"
        second = self.root / "second"
        first.mkdir()
        second.mkdir()
        for folder in (first, second):
            (folder / "note.txt").write_text("same", encoding="utf-8")
        listing = self.files.folders(str(self.root))
        self.assertEqual(listing["path"], str(self.root.resolve()))
        self.assertEqual([entry["name"] for entry in listing["entries"]], ["first", "second"])
        self.assertEqual(self.files.folders(str(first))["parent"], str(self.root.resolve()))
        with self.assertRaisesRegex(ValueError, "absolute"):
            self.files.folders("relative")
        with tempfile.TemporaryDirectory() as outside:
            self.assertEqual(self.files.folders(outside)["path"], str(Path(outside).resolve()))
        with self.assertRaises((ValueError, FileNotFoundError)):
            self.files.open("../second/note.txt", str(first))
        first_doc = self.files.open("note.txt", str(first))
        second_doc = self.files.open("note.txt", str(second))
        self.files.save("note.txt", "first changed", first_doc["version"], str(first))
        self.files.save("note.txt", "second changed", second_doc["version"], str(second))
        self.assertEqual((first / "note.txt").read_text(encoding="utf-8"), "first changed")
        self.assertEqual((second / "note.txt").read_text(encoding="utf-8"), "second changed")

    @unittest.skipUnless(os.name == "nt", "Drive navigation is Windows-specific.")
    def test_folder_picker_exposes_local_drives_above_a_drive_root(self):
        drive_root = Path(self.root.anchor)
        listing = self.files.folders(str(drive_root))
        self.assertEqual(listing["parent"], notepad.DRIVES_PATH)
        drives = self.files.folders(notepad.DRIVES_PATH)
        self.assertFalse(drives["selectable"])
        self.assertIn(str(drive_root), [entry["path"] for entry in drives["entries"]])

    def test_save_preserves_encoding_and_line_endings_and_detects_conflicts(self):
        path = self.root / "note.txt"
        path.write_bytes(codecs.BOM_UTF16_LE + "First\r\nSecond\r\n".encode("utf-16-le"))
        opened = self.files.open("note.txt")
        self.assertEqual(opened["text"], "First\nSecond\n")
        version = self.files.save("note.txt", "Changed\nSecond\n", opened["version"])
        self.assertEqual(path.read_bytes(), codecs.BOM_UTF16_LE + "Changed\r\nSecond\r\n".encode("utf-16-le"))
        path.write_bytes(b"external change")
        with self.assertRaisesRegex(ValueError, "changed on disk"):
            self.files.save("note.txt", "overwrite", version)
        self.assertEqual(path.read_bytes(), b"external change")

    def test_rejects_mixed_endings_and_large_files(self):
        path = self.root / "note.txt"
        path.write_bytes(b"one\r\ntwo\n")
        with self.assertRaisesRegex(ValueError, "mixed line endings"):
            self.files.open("note.txt")
        path.write_bytes(b"x" * (notepad.MAX_FILE_BYTES + 1))
        with self.assertRaisesRegex(ValueError, "larger than"):
            self.files.open("note.txt")

    def test_windows_1252_text_is_preserved(self):
        path = self.root / "note.txt"
        path.write_bytes("café".encode("cp1252"))
        document = self.files.open("note.txt")
        self.assertEqual(document["text"], "café")
        self.files.save("note.txt", "café!", document["version"])
        self.assertEqual(path.read_bytes(), "café!".encode("cp1252"))

    def test_links_outside_root_are_not_available(self):
        with tempfile.TemporaryDirectory() as outside:
            target = Path(outside) / "secret.txt"
            target.write_text("outside", encoding="utf-8")
            link = self.root / "link.txt"
            try:
                link.symlink_to(target)
            except OSError as exc:
                self.skipTest(f"Creating a symbolic link is unavailable: {exc}")
            self.assertEqual(self.files.browse(""), [])
            with self.assertRaisesRegex(ValueError, "outside"):
                self.files.open("link.txt")

    def test_registration_and_file_actions_through_kui(self):
        (self.root / "note.txt").write_text("initial", encoding="utf-8")
        callback = notepad.create_server(0, self.root)
        kui = kui_server.create_server(0, self.root / "kui-data")
        for server in (callback, kui):
            threading.Thread(target=server.serve_forever, daemon=True).start()
        base = f"http://127.0.0.1:{kui.server_port}"
        try:
            notepad.register(base, callback)

            def action(name, **values):
                event = {"pageId": "editor", "controlId": "editor", "action": name, **values}
                request = Request(f"{base}/api/apps/notepad/events", json.dumps(event).encode(),
                                  {"Content-Type": "application/json"}, method="POST")
                with urlopen(request) as response:
                    return json.load(response)

            self.assertIn("note.txt", [entry["name"] for entry in action("file.browse", path="")["entries"]])
            self.assertEqual(action("folder.browse", path=str(self.root))["path"], str(self.root.resolve()))
            document = action("file.open", path="note.txt")["document"]
            result = action("file.save", path="note.txt", text="updated", version=document["version"])
            self.assertTrue(result["version"])
            self.assertEqual((self.root / "note.txt").read_text(encoding="utf-8"), "updated")
            hostile = Request(f"http://127.0.0.1:{callback.server_port}/events", b"{}",
                              {"Content-Type": "application/json", "Origin": "https://example.com"}, method="POST")
            with self.assertRaises(HTTPError) as error:
                urlopen(hostile)
            self.assertEqual(error.exception.code, 403)
            error.exception.close()
        finally:
            for server in (kui, callback):
                server.shutdown()
                server.server_close()


if __name__ == "__main__":
    unittest.main()
