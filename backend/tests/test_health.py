from pathlib import Path


def test_health_answers_when_there_is_nothing_to_load(make_data_dir, client_for) -> None:
    response = client_for(make_data_dir()).get("/api/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_health_ok_when_datasets_loaded(make_data_dir, client_for) -> None:
    data = make_data_dir(
        [{"id": "ltkb", "source": "LTKB", "date": "2026-01-15", "files": ["a.db"]}]
    )
    assert client_for(data).get("/api/health").status_code == 200


def test_health_fails_and_names_dataset_when_a_file_is_missing(
    make_data_dir, client_for, caplog
) -> None:
    data = make_data_dir(
        [{"id": "ltkb", "source": "LTKB", "date": "2026-01-15", "files": ["a.db"]}],
        write_files=False,
    )
    with caplog.at_level("ERROR"):
        response = client_for(data).get("/api/health")
    assert response.status_code == 503
    assert response.json() == {"status": "error", "datasets": ["ltkb"]}
    assert "ltkb" in caplog.text  # the log names which dataset is missing


def test_health_fails_when_manifest_is_missing(tmp_path: Path, client_for) -> None:
    response = client_for(tmp_path).get("/api/health")
    assert response.status_code == 503
    assert response.json()["problem"] == "The data manifest is missing."


def test_health_fails_when_manifest_is_malformed(tmp_path: Path, client_for) -> None:
    (tmp_path / "manifest.json").write_text("{not json")
    response = client_for(tmp_path).get("/api/health")
    assert response.status_code == 503
    assert response.json()["problem"] == "The data manifest is not valid."


def test_failure_responses_expose_no_paths(tmp_path: Path, client_for) -> None:
    (tmp_path / "manifest.json").write_text("{not json")
    body = client_for(tmp_path).get("/api/health").text
    assert str(tmp_path) not in body
    assert "Traceback" not in body
