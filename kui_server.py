"""Local KUI application server and application registration API."""

import argparse
from pathlib import Path

from kui_service.http import KuiHandler as KuiHandler, create_server
from kui_service.settings import SettingsStore, validate_settings
from kui_service.store import AppStore as AppStore


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--host")
    parser.add_argument("--port", type=int)
    parser.add_argument("--data-dir", type=Path, default=Path.home() / ".kui")
    parser.add_argument(
        "--app-root", action="append", default=[], metavar="APP_ID=PATH",
        help="Trusted local extension directory, served as /apps/APP_ID/.",
    )
    args = parser.parse_args()
    settings = SettingsStore(args.data_dir / "settings.json").get()
    host = args.host if args.host is not None else settings["host"]
    port = args.port if args.port is not None else settings["port"]
    try:
        validate_settings({"host": host, "port": port if port != 0 else 1})
    except ValueError as exc:
        parser.error(str(exc))
    app_roots = {}
    for item in args.app_root:
        app_id, separator, directory = item.partition("=")
        if not separator or not app_id or not directory:
            parser.error("--app-root must use APP_ID=PATH")
        path = Path(directory).resolve()
        if not path.is_dir():
            parser.error(f"--app-root directory does not exist: {path}")
        if app_id in app_roots:
            parser.error(f"--app-root is repeated for {app_id}")
        app_roots[app_id] = path
    server = create_server(port, args.data_dir, host=host, app_roots=app_roots)
    print(f"KUI listening at http://{host}:{server.server_port}", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
