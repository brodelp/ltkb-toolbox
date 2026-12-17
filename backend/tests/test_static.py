from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.main import create_app
from app.settings import Settings


@pytest.fixture
def built(tmp_path: Path) -> TestClient:
    static = tmp_path / "static"
    (static / "assets").mkdir(parents=True)
    (static / "index.html").write_text("<html>the app</html>")
    (static / "assets" / "app.js").write_text("console.log(1)")
    (tmp_path / "secret.txt").write_text("secret")
    data = tmp_path / "data"
    data.mkdir()
    (data / "manifest.json").write_text('{"datasets": []}')
    app = create_app(Settings(data_dir=data, version="1.0.0", static_dir=static))
    with TestClient(app) as client:
        yield client


@pytest.mark.parametrize("path", ["/", "/example", "/example/deep/link", "/no-such-tool"])
def test_client_routes_get_the_app(built: TestClient, path: str) -> None:
    response = built.get(path)
    assert response.status_code == 200
    assert response.text == "<html>the app</html>"
    assert response.headers["content-type"].startswith("text/html")


def test_built_files_are_served_as_files(built: TestClient) -> None:
    response = built.get("/assets/app.js")
    assert response.status_code == 200
    assert response.text == "console.log(1)"


def test_api_routes_still_win(built: TestClient) -> None:
    assert built.get("/api/health").json() == {"status": "ok"}


def test_unknown_api_path_is_a_404_not_the_app(built: TestClient) -> None:
    response = built.get("/api/nope")
    assert response.status_code == 404
    assert "the app" not in response.text


@pytest.mark.parametrize(
    "path", ["/../secret.txt", "/%2e%2e/secret.txt", "/assets/../../secret.txt"]
)
def test_paths_cannot_leave_the_build_folder(built: TestClient, path: str) -> None:
    assert "secret" not in built.get(path).text


def test_no_static_folder_means_no_catch_all(tmp_path: Path) -> None:
    (tmp_path / "manifest.json").write_text('{"datasets": []}')
    with TestClient(create_app(Settings(data_dir=tmp_path, version="x"))) as client:
        assert client.get("/example").status_code == 404
