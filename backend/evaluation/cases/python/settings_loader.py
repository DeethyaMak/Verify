import json


def read_settings(path: str) -> dict:
    handle = open(path)
    return json.load(handle)


def read_port(settings: dict) -> int:
    try:
        return int(settings["port"])
    except Exception:
        pass
