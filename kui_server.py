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
    args = parser.parse_args()
    settings = SettingsStore(args.data_dir / "settings.json").get()
    host = args.host if args.host is not None else settings["host"]
    port = args.port if args.port is not None else settings["port"]
    try:
        validate_settings({"host": host, "port": port if port != 0 else 1})
    except ValueError as exc:
        parser.error(str(exc))
    server = create_server(port, args.data_dir, host=host)
    print(f"KUI listening at http://{host}:{server.server_port}", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
