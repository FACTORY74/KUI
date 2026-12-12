"""Application contract validation and event authorization."""

import json
import re
from datetime import date
from pathlib import Path
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[1]
APP_ID = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$")
MANIFEST = json.loads((ROOT / "src" / "control-manifest.json").read_text(encoding="utf-8"))
if MANIFEST["schemaVersion"] != 1:
    raise ValueError("Unsupported KUI control contract version.")
CONTROL_PROPERTIES = MANIFEST["controls"]
FIELD_PROPERTIES = set(MANIFEST["fieldProperties"])
ACTION_PROPERTIES = tuple(MANIFEST["actionProperties"])


def reject_nonfinite(value):
    raise ValueError(f"Invalid JSON number: {value}")


def valid_callback(value):
    if not isinstance(value, str):
        return False
    try:
        url = urlsplit(value)
        return (
            url.scheme == "http" and url.hostname == "127.0.0.1"
            and url.port is not None and url.port > 0 and not url.username and not url.password
            and not url.fragment
        )
    except ValueError:
        return False


def valid_service_url(value):
    if not isinstance(value, str) or not re.match(r"^https?://", value, re.I) or re.search(r"[\s\\]", value):
        return False
    try:
        url = urlsplit(value)
        return bool(url.hostname) and url.username is None and url.password is None and (
            url.port is None or 0 <= url.port <= 65535
        )
    except ValueError:
        return False


def extension_controls(app, app_id=None):
    extension = app.get("uiExtension")
    if extension is None:
        return {}
    if not isinstance(extension, dict) or set(extension) != {"module", "controls"}:
        raise ValueError("uiExtension requires module and controls.")
    module = extension["module"]
    example_module = isinstance(module, str) and re.fullmatch(r"/examples/[a-z0-9-]+/[a-z0-9-]+\.js", module, re.I)
    app_module = isinstance(module, str) and re.fullmatch(r"/apps/[A-Za-z0-9][A-Za-z0-9._-]{0,63}/[^\\/]+\.js", module)
    if not example_module and not app_module:
        raise ValueError("uiExtension.module must be a trusted local JavaScript module.")
    if app_module and app_id is not None and module.split("/")[2] != app_id:
        raise ValueError("uiExtension.module must be mounted for the registered application.")
    definitions = extension["controls"]
    if not isinstance(definitions, dict) or not definitions:
        raise ValueError("uiExtension.controls must be a non-empty object.")
    result = {}
    for kind, definition in definitions.items():
        if (not isinstance(kind, str) or not re.fullmatch(r"[a-z][A-Za-z0-9]*", kind)
                or kind in CONTROL_PROPERTIES or not isinstance(definition, dict)
                or set(definition) != {"properties"}):
            raise ValueError("uiExtension contains an invalid control definition.")
        properties = definition["properties"]
        if (not isinstance(properties, list) or not properties
                or any(not isinstance(item, str) or not item for item in properties)
                or len(set(properties)) != len(properties)):
            raise ValueError(f"uiExtension control {kind} must declare unique properties.")
        result[kind] = set(properties)
    return result


def controls(node, custom_controls=None):
    if not isinstance(node, dict):
        raise ValueError("Each control must be an object.")
    kind = node.get("type")
    if not isinstance(kind, str):
        raise ValueError(f"Unknown control type: {kind}")
    custom_controls = custom_controls or {}
    properties = CONTROL_PROPERTIES.get(kind, custom_controls.get(kind))
    if properties is None:
        raise ValueError(f"Unknown control type: {kind}")
    unknown = set(node) - set(properties) - {"type", "id"}
    if unknown:
        raise ValueError(f"Unsupported {kind} properties: {', '.join(sorted(unknown))}")
    yield node
    children = node.get("children", [])
    if not isinstance(children, list):
        raise ValueError(f"{kind}.children must be an array.")
    for child in children:
        yield from controls(child, custom_controls)
    if kind in {"form", "fieldRow"}:
        fields = node.get("fields")
        if not isinstance(fields, list):
            raise ValueError(f"{kind}.fields must be an array.")
        for field in fields:
            if not isinstance(field, dict) or set(field) - FIELD_PROPERTIES:
                raise ValueError(f"{kind} contains an invalid field.")
            yield field
    if kind == "disclosure":
        yield from controls(node.get("content"), custom_controls)
    if kind in {"tabs", "splitView"}:
        key = "tabs" if kind == "tabs" else "panes"
        entries = node.get(key)
        if not isinstance(entries, list):
            raise ValueError(f"{kind}.{key} must be an array.")
        for entry in entries:
            if not isinstance(entry, dict):
                raise ValueError(f"{kind}.{key} entries must be objects.")
            yield from controls(entry.get("content"), custom_controls)


def control_actions(node):
    actions = [node[key] for key in ACTION_PROPERTIES if key in node]
    collection = MANIFEST["actionCollections"].get(node.get("type"))
    if collection:
        key = collection["property"]
        entries = node.get(key, [])
        if not isinstance(entries, list) or any(not isinstance(item, dict) for item in entries):
            raise ValueError(f"{node['type']}.{key} must be an array of objects.")
        when = collection.get("when", {})
        actions.extend(item.get("action") for item in entries if all(item.get(name) == value for name, value in when.items()))
    return actions


def validate_date_properties(node):
    for key in MANIFEST["dateProperties"]:
        value = node.get(key)
        if value is None or value is False or value == "" or value == 0:
            continue
        if key in MANIFEST["dateBindingProperties"] and isinstance(value, str) and value.startswith("$"):
            continue
        if not isinstance(value, str) or not re.fullmatch(r"[0-9]{4}-[0-9]{2}-[0-9]{2}", value):
            raise ValueError(f"{key} must be a valid YYYY-MM-DD date.")
        try:
            parsed = date.fromisoformat(value)
        except ValueError as exc:
            raise ValueError(f"{key} must be a valid YYYY-MM-DD date.") from exc
        if parsed.year < 100:
            raise ValueError(f"{key} must be a valid YYYY-MM-DD date.")


def validate_value_refs(node, value_targets):
    if "valueRefs" not in node:
        return
    refs = node["valueRefs"]
    if (not isinstance(refs, list) or not refs
            or any(not isinstance(ref, str) or not ref.strip() for ref in refs)
            or len(set(refs)) != len(refs)):
        raise ValueError("valueRefs must be a non-empty array of unique control IDs.")
    payload = node.get("payload")
    if isinstance(payload, dict) and "controlValues" in payload:
        raise ValueError("payload.controlValues conflicts with valueRefs.")
    if any(value_targets.get(ref) not in MANIFEST["valueControlTypes"] for ref in refs):
        raise ValueError("valueRefs must reference value controls on the same page.")


def validate_app(app, app_id=None):
    if not isinstance(app, dict):
        raise ValueError("Application definition must be an object.")
    if set(app) - {"schemaVersion", "name", "pages", "model", "actions", "callbackUrl", "uiExtension"}:
        raise ValueError("Application contains unsupported properties.")
    if not {"schemaVersion", "name", "pages", "model", "actions", "callbackUrl"} <= set(app):
        raise ValueError("Application requires schemaVersion, name, pages, model, actions and callbackUrl.")
    custom_controls = extension_controls(app, app_id)
    if type(app["schemaVersion"]) is not int or app["schemaVersion"] != 1:
        raise ValueError("Unsupported application schema version.")
    if not isinstance(app["name"], str) or not app["name"].strip():
        raise ValueError("Application name must be non-empty text.")
    if not isinstance(app["pages"], list) or not app["pages"]:
        raise ValueError("Application requires at least one page.")
    if not isinstance(app["model"], dict):
        raise ValueError("Application model must be an object.")
    resources = app["model"].get("resources", {})
    if not isinstance(resources, dict):
        raise ValueError("Application resources must be an object.")
    if not isinstance(app["actions"], list) or any(
        not isinstance(action, str) or not action for action in app["actions"]
    ) or len(set(app["actions"])) != len(app["actions"]):
        raise ValueError("Application actions must be unique non-empty strings.")
    if not valid_callback(app["callbackUrl"]):
        raise ValueError("Callback URL must be an HTTP URL on 127.0.0.1 with an explicit port.")
    page_ids = set()
    control_ids = set()

    for page in app["pages"]:
        if not isinstance(page, dict) or page.get("type") != "page":
            raise ValueError("Each page must be a page definition.")
        page_id = page.get("id")
        if not isinstance(page_id, str) or not page_id.strip() or page_id in page_ids:
            raise ValueError("Page ids must be unique non-empty strings.")
        if "navHidden" in page and not isinstance(page["navHidden"], bool):
            raise ValueError("Page navHidden must be true or false.")
        if page.get("chrome") not in {None, "standard", "minimal"}:
            raise ValueError("Page chrome must be standard or minimal.")
        page_ids.add(page_id)
        page_controls = list(controls(page, custom_controls))
        field_ids = {
            id(field) for control in page_controls if control.get("type") in {"form", "fieldRow"}
            for field in control["fields"]
        }
        value_targets = {
            control["id"]: control.get("control", "textField") if id(control) in field_ids
            else None if control.get("type") == "table" and not (
                isinstance(control.get("selectionKey"), str) and control["selectionKey"].strip()
            )
            else control.get("type")
            for control in page_controls if isinstance(control.get("id"), str)
        }
        for control in page_controls:
            if control is not page:
                control_id = control.get("id")
                if not isinstance(control_id, str) or not control_id.strip():
                    raise ValueError("Every control and field must have a non-empty id.")
                if control_id in control_ids:
                    raise ValueError(f"Duplicate control id: {control_id}")
                control_ids.add(control_id)
            if id(control) in field_ids or control.get("type") == "textField":
                allowed_input_types = {"text", "email", "url", "tel", "password"}
                keys = ("inputType", "type") if id(control) in field_ids else ("inputType",)
                for key in keys:
                    if key in control and (not isinstance(control[key], str) or control[key] not in allowed_input_types):
                        raise ValueError(f"{key} is not supported; use numberStepper for numeric input.")
            if control.get("type") == "datePicker" or control.get("control") == "datePicker":
                validate_date_properties(control)
            for action in control_actions(control):
                if not isinstance(action, str) or action not in app["actions"]:
                    raise ValueError(f"Control references an unregistered action: {action}")
            if control.get("type") == "table":
                selection_key = control.get("selectionKey")
                if "selectionKey" in control and (not isinstance(selection_key, str) or not selection_key.strip()):
                    raise ValueError("Table selectionKey must be a non-empty string.")
                if "onSelect" in control and not selection_key:
                    raise ValueError("Table onSelect requires selectionKey.")
                resource_name = control.get("resource")
                if not isinstance(resource_name, str) or resource_name not in resources:
                    raise ValueError("Table must reference a registered resource.")
                resource = resources[resource_name]
                if (not isinstance(resource, dict) or not isinstance(resource.get("state"), str)
                        or resource["state"] not in {"loading", "ready", "failure", "offline"}):
                    raise ValueError(f"Resource {resource_name} must have a valid state.")
                if resource["state"] == "ready" and (
                    not isinstance(resource.get("items"), list)
                    or any(not isinstance(item, dict) for item in resource["items"])
                ):
                    raise ValueError(f"Resource {resource_name} ready items must be an array of objects.")
                if resource["state"] == "ready" and selection_key:
                    keys = [item.get(selection_key) for item in resource["items"]]
                    if any(not isinstance(key, str) or not key.strip() for key in keys) or len(set(keys)) != len(keys):
                        raise ValueError("Table selectionKey must identify a unique non-empty string in every row.")
                if "message" in resource and not isinstance(resource["message"], str):
                    raise ValueError(f"Resource {resource_name} message must be text.")
                for column in control["columns"]:
                    cell = column.get("cell")
                    if cell == "button":
                        if not isinstance(column.get("label"), str) or not column["label"].strip():
                            raise ValueError("Table button label must be non-empty text.")
                        if "icon" in column and (not isinstance(column["icon"], str) or not re.fullmatch(r"[a-z0-9-]+", column["icon"])):
                            raise ValueError("Table button icon must be a valid icon name.")
                        validate_value_refs(column, value_targets)
                    elif any(key in column for key in ("action", "confirm", "valueRefs")):
                        raise ValueError("Table action properties require a button cell.")
                    if cell == "link":
                        if "appearance" in column and column["appearance"] != "text":
                            raise ValueError("Table link appearance must be text.")
                        href_key = column.get("hrefKey")
                        if not isinstance(href_key, str) or not href_key.strip():
                            raise ValueError("Table link hrefKey must be a non-empty string.")
                        if "label" in column and (not isinstance(column["label"], str) or not column["label"].strip()):
                            raise ValueError("Table link label must be non-empty text.")
                        if "target" in column and column["target"] not in {"_blank", "_self"}:
                            raise ValueError("Table link target must be _blank or _self.")
                        if resource["state"] == "ready" and any(
                            not valid_service_url(item.get(href_key)) for item in resource["items"]
                        ):
                            raise ValueError("Table link hrefKey must identify an absolute HTTP or HTTPS URL without credentials in every row.")
                    elif "hrefKey" in column or "target" in column or ("label" in column and cell != "button"):
                        raise ValueError("Table link properties require a link cell.")
                    if cell != "button" and "icon" in column:
                        raise ValueError("Table icon requires a button cell.")
                    if cell != "link" and "appearance" in column:
                        raise ValueError("Table appearance requires a link cell.")
            validate_value_refs(control, value_targets)
            if control.get("type") in {"menuButton", "signaturePanel"}:
                key = "items" if control["type"] == "menuButton" else "actions"
                for item in control.get(key, []):
                    validate_value_refs(item, value_targets)


def event_allowed(app, event):
    page = next((page for page in app["pages"] if page["id"] == event.get("pageId")), None)
    if page is None:
        return False
    return any(
        control.get("id") == event.get("controlId") and event.get("action") in control_actions(control)
        for control in controls(page, extension_controls(app))
    )


