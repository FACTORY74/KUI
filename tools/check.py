"""Dependency-free structure and style checks for the KUI source tree."""

import re
import shutil
import subprocess
import sys
import argparse
from pathlib import Path

ROOT   = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "src"
errors = []
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--consumer", type=Path, help="Check a consuming project's CSS for KUI overrides.")
args = parser.parse_args()


def names_between(source, start, stop, pattern):
    section = source.split(start, 1)[1].split(stop, 1)[0]
    return re.findall(pattern, section, re.MULTILINE)


contract = (SOURCE / "control-registry.js").read_text(encoding="utf-8")
listed = names_between(contract, "Object.freeze({", "});", r"^  ([A-Za-z]+):")
types  = set(listed)
type_count = len(listed)
if type_count != len(types):
    errors.append("control-registry.js contains duplicate node types.")
schema = (SOURCE / "schema.js").read_text(encoding="utf-8")
kui    = (SOURCE / "kui.js").read_text(encoding="utf-8")
properties = contract.split("Object.freeze({", 1)[1].split("});", 1)[0]
if re.search(r'"(?:style|className|color|background|padding)"', properties):
    errors.append("Public controls may not expose visual override properties.")
entries = re.findall(r"^  ([A-Za-z]+):\s*\{\s*\n(.*?)^  \}", properties, re.MULTILINE | re.DOTALL)
if len(entries) != type_count:
    errors.append("Could not inspect every control descriptor in control-registry.js.")
for name, entry in entries:
    if "properties:" not in entry or "render:" not in entry:
        errors.append(f"{name} lacks properties or a renderer in control-registry.js.")
if "controlRegistry[node.type]" not in schema or "controlRegistry[node.type]" not in kui:
    errors.append("Validation and rendering must both use the control registry.")

for path in SOURCE.rglob("*"):
    if not path.is_file() or path.suffix not in {".js", ".css"}:
        continue
    source = path.read_text(encoding="utf-8")
    if path.name != "tokens.css" and re.search(r"#[0-9a-fA-F]{3,8}\b|\brgba?\s*\(", source):
        errors.append(f"Literal colour outside tokens.css: {path.relative_to(ROOT)}")
    if path.suffix == ".js":
        for target in re.findall(r'\bfrom\s+"(\.[^"]+)"', source):
            if not (path.parent / target).is_file():
                errors.append(f"Missing import {target} in {path.relative_to(ROOT)}")
    if path.suffix == ".css":
        for target in re.findall(r'@import\s+url\("(\.[^"]+)"\)', source):
            if not (path.parent / target).is_file():
                errors.append(f"Missing CSS import {target} in {path.relative_to(ROOT)}")

if args.consumer:
    consumer = args.consumer.resolve()
    if not consumer.is_dir():
        errors.append(f"Consumer directory does not exist: {consumer}")
    else:
        for path in consumer.rglob("*.css"):
            if any(part in {"node_modules", "vendor", ".git"} for part in path.parts):
                continue
            content = path.read_text(encoding="utf-8")
            if re.search(r"\.kui-[\w-]+|--kui-[\w-]+\s*:", content):
                errors.append(f"Consumer CSS overrides KUI internals: {path}")

node = shutil.which("node")
if node:
    for path in SOURCE.rglob("*.js"):
        result = subprocess.run([node, "--check", str(path)], capture_output=True, text=True)
        if result.returncode:
            errors.append(result.stderr.strip())
else:
    print("Node unavailable: browser module syntax check skipped.")

if errors:
    print("\n".join(errors), file=sys.stderr)
    raise SystemExit(1)

print(f"KUI checks passed: {len(types)} registered controls, imports and style tokens.")
