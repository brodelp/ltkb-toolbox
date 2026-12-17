DATASET = {"id": "ltkb", "source": "LTKB", "date": "2026-01-15", "files": ["a.db"]}


def test_meta_reports_version_source_and_date(make_data_dir, client_for) -> None:
    body = client_for(make_data_dir([DATASET]), version="1.0.0").get("/api/meta").json()
    assert body == {
        "version": "1.0.0",
        "datasets": [{"id": "ltkb", "source": "LTKB", "date": "2026-01-15", "loaded": True}],
    }


def test_meta_marks_a_dataset_with_a_missing_file_as_not_loaded(make_data_dir, client_for) -> None:
    data = make_data_dir([DATASET], write_files=False)
    assert client_for(data).get("/api/meta").json()["datasets"][0]["loaded"] is False


def test_meta_with_no_datasets_still_reports_the_version(make_data_dir, client_for) -> None:
    body = client_for(make_data_dir(), version="2.3.4").get("/api/meta").json()
    assert body == {"version": "2.3.4", "datasets": []}
