"""Dataset manifest: what data exists, where it came from, and whether it loaded.

The manifest is `manifest.json` in the data directory:

    {"datasets": [{"id": "ltkb", "source": "LTKB", "date": "2026-01-15",
                   "files": ["ltkb.sqlite"]}]}

Datasets are read once at startup and are read-only at runtime (TB-14). To
change one, replace the files and restart.
"""

import json
import logging
import sqlite3
from dataclasses import dataclass, field
from pathlib import Path

from pydantic import BaseModel, ValidationError

log = logging.getLogger("ltkb.data")

MANIFEST_NAME = "manifest.json"


class DatasetDeclaration(BaseModel):
    id: str
    source: str
    date: str
    files: list[str] = []


class Manifest(BaseModel):
    datasets: list[DatasetDeclaration]


@dataclass(frozen=True)
class DatasetStatus:
    declaration: DatasetDeclaration
    loaded: bool
    problem: str | None = None  # plain words only: never a path or a stack trace


@dataclass(frozen=True)
class DataState:
    datasets: list[DatasetStatus] = field(default_factory=list)
    manifest_problem: str | None = None

    @property
    def healthy(self) -> bool:
        return self.manifest_problem is None and all(d.loaded for d in self.datasets)

    def failed_ids(self) -> list[str]:
        return [d.declaration.id for d in self.datasets if not d.loaded]


def load_data_state(data_dir: Path) -> DataState:
    """Reads the manifest and checks every declared file exists. Never raises."""
    manifest_path = data_dir / MANIFEST_NAME
    try:
        manifest = Manifest.model_validate(json.loads(manifest_path.read_text(encoding="utf-8")))
    except FileNotFoundError:
        log.error("Data manifest %s is missing.", manifest_path)
        return DataState(manifest_problem="The data manifest is missing.")
    except (json.JSONDecodeError, ValidationError, UnicodeDecodeError):
        log.error("Data manifest %s is malformed.", manifest_path)
        return DataState(manifest_problem="The data manifest is not valid.")

    statuses: list[DatasetStatus] = []
    for declaration in manifest.datasets:
        missing = [f for f in declaration.files if not (data_dir / f).is_file()]
        if missing:
            log.error("Dataset %r is missing files: %s", declaration.id, ", ".join(missing))
            statuses.append(DatasetStatus(declaration, False, "A data file is missing."))
        else:
            statuses.append(DatasetStatus(declaration, True))
    return DataState(datasets=statuses)


def open_sqlite_readonly(path: Path) -> sqlite3.Connection:
    """Opens a SQLite file so it can never be written to."""
    return sqlite3.connect(f"{path.resolve().as_uri()}?mode=ro", uri=True)
