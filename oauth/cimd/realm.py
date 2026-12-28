"""Compose the demo issuer's realm without resolving its secret placeholders."""

import json
from pathlib import Path

module = Path(__file__).resolve().parent
realm = json.loads((module.parent / "mcp-realm.json").read_text())
policy = json.loads((module / "policy.json").read_text())
if realm.keys() & policy.keys():
    raise ValueError("CIMD must not overwrite existing realm settings")
print(json.dumps({**realm, **policy}, indent=2))
