import json

DATASET = {"id": "ltkb", "source": "LTKB", "date": "2026-01-15", "files": ["a.db"]}


def test_replaced_data_shows_after_a_restart_not_before(make_data_dir, client_for) -> None:
    data = make_data_dir([DATASET])
    running = client_for(data)
    assert running.get("/api/meta").json()["datasets"][0]["date"] == "2026-01-15"

    # Replace the dataset on disk.
    newer = {**DATASET, "date": "2026-06-01"}
    (data / "manifest.json").write_text(json.dumps({"datasets": [newer]}))

    # No restart: still the old date.
    assert running.get("/api/meta").json()["datasets"][0]["date"] == "2026-01-15"

    # Restart: a new app instance reads the new manifest.
    restarted = client_for(data)
    assert restarted.get("/api/meta").json()["datasets"][0]["date"] == "2026-06-01"
