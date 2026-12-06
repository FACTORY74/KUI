"""Dependency-free structure and style checks for the KUI source tree."""

import re
import shutil
import subprocess
import sys
import argparse
import json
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
listed = names_between(contract, "const descriptors = {", "};\n\nexport const controlRegistry", r"^  ([A-Za-z]+):")
types  = set(listed)
type_count = len(listed)
if type_count != len(types):
    errors.append("control-registry.js contains duplicate node types.")
schema = (SOURCE / "schema.js").read_text(encoding="utf-8")
kui    = (SOURCE / "kui.js").read_text(encoding="utf-8")
properties = contract.split("const descriptors = {", 1)[1].split("};\n\nexport const controlRegistry", 1)[0]
entries = re.findall(r"^  ([A-Za-z]+):\s*\{\s*\n(.*?)^  \}", properties, re.MULTILINE | re.DOTALL)
if len(entries) != type_count:
    errors.append("Could not inspect every control descriptor in control-registry.js.")
for name, entry in entries:
    if "properties:" not in entry or "render:" not in entry:
        errors.append(f"{name} lacks properties or a renderer in control-registry.js.")
manifest_path = SOURCE / "control-manifest.json"
manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
action_properties = manifest.get("actionProperties")
action_collections = manifest.get("actionCollections")
if (not isinstance(action_properties, list) or not action_properties
        or any(not isinstance(name, str) or not name for name in action_properties)
        or len(action_properties) != len(set(action_properties))):
    errors.append("control-manifest.json must define unique actionProperties.")
if not isinstance(action_collections, dict):
    errors.append("control-manifest.json must define actionCollections.")
else:
    for control, collection in action_collections.items():
        if control not in manifest.get("controls", {}) or not isinstance(collection, dict):
            errors.append(f"Invalid action collection for {control}.")
            continue
        property_name = collection.get("property")
        if property_name not in manifest["controls"][control]:
            errors.append(f"Action collection {control} must reference one of its declared properties.")
registry_manifest = {}
for name, entry in entries:
    match = re.search(r"properties:\s*controlManifest\.controls\.([A-Za-z]+)", entry)
    if match:
        registry_manifest[name] = match.group(1)
if manifest.get("schemaVersion") != 1 or set(manifest.get("controls", {})) != types or any(
    name != target for name, target in registry_manifest.items()
) or len(registry_manifest) != type_count:
    errors.append("control-registry.js must use each versioned manifest control.")
if any(name in {"style", "className", "color", "background", "padding"}
       for values in manifest["controls"].values() for name in values):
    errors.append("Public controls may not expose visual override properties.")
if "controlRegistry[node.type]" not in schema or "controlRegistry[node.type]" not in kui:
    errors.append("Validation and rendering must both use the control registry.")

icon_dir = ROOT / "assets" / "icons"
icon_suffix = "-svgrepo-com.svg"
icons = {path.name[:-len(icon_suffix)] for path in icon_dir.glob(f"*{icon_suffix}")}
catalogue = (ROOT / "docs" / "icons.md").read_text(encoding="utf-8")
catalogue_entries = re.findall(r"^\| `([a-z0-9-]+)` \| (\S.*?) \|$", catalogue, re.MULTILINE)
catalogue_names = [name for name, _ in catalogue_entries]
if len(catalogue_names) != len(set(catalogue_names)):
    errors.append("The icon catalogue contains duplicate names.")
for name in sorted(icons - set(catalogue_names)):
    errors.append(f"Icon is missing from the catalogue: {name}")
for name in sorted(set(catalogue_names) - icons):
    errors.append(f"Icon catalogue entry has no bundled asset: {name}")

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

for suffix in (".bak", ".orig", ".rej"):
    for path in SOURCE.rglob(f"*{suffix}"):
        errors.append(f"Source backup artifact must not be committed: {path.relative_to(ROOT)}")

for path in ROOT.rglob("*.py"):
    if any(part in {".git", "__pycache__"} for part in path.parts):
        continue
    try:
        compile(path.read_text(encoding="utf-8"), str(path), "exec")
    except SyntaxError as error:
        errors.append(f"Python syntax error in {path.relative_to(ROOT)}: {error}")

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
