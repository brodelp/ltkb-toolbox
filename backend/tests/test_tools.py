import pytest
from fastapi import APIRouter, FastAPI
from fastapi.testclient import TestClient

from app.tools import TOOL_ROUTERS, load_api_tool_ids, mount_tool_routers


def test_listed_tools_and_routers_agree() -> None:
    assert sorted(load_api_tool_ids()) == sorted(TOOL_ROUTERS)


def test_router_is_mounted_under_its_tool_prefix() -> None:
    router = APIRouter()

    @router.get("/ping")
    def ping() -> dict[str, str]:
        return {"pong": "yes"}

    app = FastAPI()
    mount_tool_routers(app, ids=["example"], routers={"example": router})
    assert TestClient(app).get("/api/example/ping").json() == {"pong": "yes"}


def test_listed_tool_without_router_fails_at_startup() -> None:
    with pytest.raises(RuntimeError, match="example"):
        mount_tool_routers(FastAPI(), ids=["example"], routers={})
