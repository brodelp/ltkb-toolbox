import json
from collections.abc import Callable
from pathlib import Path

from fastapi.testclient import TestClient

from app.tool_ro2 import load_ro2

RO2 = {"id": "ro2", "source": "LTKB", "date": "unknown", "files": ["ro2.json"]}

DRUGS = [
    {
        "LTKBID": 801,
        "LTKBID1": "LT00801",
        "Name": "alpha",
        "DOSE": 45000,
        "ALOGP": -0.531,
        "vDILI": "vNo-DILI-Concern",
        "RM": "NA",
    },
    {
        "LTKBID": 802,
        "LTKBID1": "LT00802",
        "Name": "beta",
        "DOSE": -99999,
        "ALOGP": -99999,
        "vDILI": "vMost-DILI-Concern",
        "RM": "Yes",
    },
]


def ro2_client(
    make_data_dir: Callable[..., Path],
    client_for: Callable[..., TestClient],
    content: str | None,
) -> TestClient:
    """content None leaves the declared file missing."""
    data_dir = make_data_dir([RO2], write_files=False)
    if content is not None:
        (data_dir / "ro2.json").write_text(content, encoding="utf-8")
    return client_for(data_dir)


def test_drugs_returns_every_record_from_the_file(
    make_data_dir: Callable[..., Path], client_for: Callable[..., TestClient]
) -> None:
    client = ro2_client(make_data_dir, client_for, json.dumps({"Drugs": DRUGS}))
    response = client.get("/api/ro2/drugs")
    assert response.status_code == 200
    assert response.json() == {"Drugs": DRUGS}
    assert client.get("/api/health").status_code == 200


def test_missing_file_fails_health_naming_ro2_and_app_keeps_serving(
    make_data_dir: Callable[..., Path], client_for: Callable[..., TestClient]
) -> None:
    client = ro2_client(make_data_dir, client_for, None)
    health = client.get("/api/health")
    assert health.status_code == 503
    assert health.json()["datasets"] == ["ro2"]
    assert client.get("/api/meta").status_code == 200


def test_malformed_file_fails_health_without_a_stack_trace(
    make_data_dir: Callable[..., Path], client_for: Callable[..., TestClient]
) -> None:
    for content in ["{not json", json.dumps({"Drugs": [{"LTKBID": "x"}]}), json.dumps([])]:
        client = ro2_client(make_data_dir, client_for, content)
        health = client.get("/api/health")
        assert health.status_code == 503
        assert health.json() == {"status": "error", "datasets": ["ro2"]}
        assert "Traceback" not in health.text
        assert client.get("/api/meta").status_code == 200
        # A failed dataset serves no records rather than a half-parsed list.
        assert client.get("/api/ro2/drugs").status_code == 503


def test_the_shipped_dataset_fits_the_model() -> None:
    data_dir = Path(__file__).resolve().parents[2] / "data"
    assert len(load_ro2(data_dir).Drugs) == 504
