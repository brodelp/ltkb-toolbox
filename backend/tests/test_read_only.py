import sqlite3
from pathlib import Path

import pytest
from fastapi.routing import APIRoute

from app.data import open_sqlite_readonly

CHANGING = ["POST", "PUT", "PATCH", "DELETE"]


@pytest.mark.parametrize("method", CHANGING)
def test_no_shipped_route_accepts_a_changing_request(make_data_dir, client_for, method) -> None:
    client = client_for(make_data_dir())
    for route in client.app.routes:  # type: ignore[attr-defined]
        if isinstance(route, APIRoute):
            assert method not in route.methods, f"{route.path} accepts {method}"
            response = client.request(method, route.path)
            assert response.status_code == 405


def test_sqlite_data_is_opened_read_only(tmp_path: Path) -> None:
    path = tmp_path / "x.db"
    with sqlite3.connect(path) as db:
        db.execute("create table t (a)")
    with open_sqlite_readonly(path) as db, pytest.raises(sqlite3.OperationalError):
        db.execute("insert into t values (1)")
