"""Load the repo `.env` for app provider configuration.

`app/config.py` reads `os.environ` at import, so load a local `MAPBOX_TOKEN`
before that module is imported. python-dotenv does not override an existing
variable, so tests and explicit exports still win.
"""

from __future__ import annotations

from pathlib import Path

try:  # python-dotenv is a runtime dependency of the swarm venv, optional here
    from dotenv import load_dotenv

    load_dotenv(Path(__file__).resolve().parent.parent / ".env")
except ImportError:  # pragma: no cover - a clean checkout without dotenv
    pass
