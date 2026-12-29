"""Server routers for tools that need one.

A tool with a server side adds its router to TOOL_ROUTERS and its id to
api_tools.json. The frontend registry marks the same tool with `hasApi: true`,
and a test checks the two lists agree.
"""

import json
from pathlib import Path

from fastapi import APIRouter, FastAPI

from app.data import DatasetValidator
from app.tool_ro2 import load_ro2
from app.tool_ro2 import router as ro2_router

API_TOOLS_FILE = Path(__file__).with_name("api_tools.json")

TOOL_ROUTERS: dict[str, APIRouter] = {"ro2": ro2_router}

# Tools whose dataset is checked at startup, keyed by dataset id.
DATASET_VALIDATORS: dict[str, DatasetValidator] = {"ro2": load_ro2}


def load_api_tool_ids() -> list[str]:
    return json.loads(API_TOOLS_FILE.read_text(encoding="utf-8"))


def mount_tool_routers(
    app: FastAPI,
    ids: list[str] | None = None,
    routers: dict[str, APIRouter] | None = None,
) -> None:
    ids = load_api_tool_ids() if ids is None else ids
    routers = TOOL_ROUTERS if routers is None else routers
    missing = [i for i in ids if i not in routers]
    if missing:
        raise RuntimeError(f"api_tools.json lists tools with no router: {', '.join(missing)}")
    for tool_id in ids:
        app.include_router(routers[tool_id], prefix=f"/api/{tool_id}")
