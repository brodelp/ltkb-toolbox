import json
from collections.abc import Callable, Iterator
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.main import create_app
from app.settings import Settings

DatasetSpec = dict[str, object]


@pytest.fixture
def make_data_dir(tmp_path: Path) -> Callable[..., Path]:
    def make(datasets: list[DatasetSpec] | None = None, *, write_files: bool = True) -> Path:
        datasets = datasets if datasets is not None else []
        (tmp_path / "manifest.json").write_text(json.dumps({"datasets": datasets}))
        if write_files:
            for d in datasets:
                for name in d.get("files", []):  # type: ignore[attr-defined]
                    (tmp_path / name).write_text("data")
        return tmp_path

    return make


@pytest.fixture
def client_for() -> Iterator[Callable[..., TestClient]]:
    clients: list[TestClient] = []

    def make(data_dir: Path, version: str = "1.0.0") -> TestClient:
        client = TestClient(create_app(Settings(data_dir=data_dir, version=version)))
        client.__enter__()  # runs startup, so data is loaded
        clients.append(client)
        return client

    yield make
    for c in clients:
        c.__exit__(None, None, None)
