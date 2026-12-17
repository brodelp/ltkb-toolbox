import os
from dataclasses import dataclass
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]


@dataclass(frozen=True)
class Settings:
    """Where the data lives and which build is running. Read once at startup."""

    data_dir: Path
    version: str

    @classmethod
    def from_env(cls) -> "Settings":
        return cls(
            data_dir=Path(os.environ.get("LTKB_DATA_DIR", REPO_ROOT / "data")),
            version=os.environ.get("APP_VERSION", "dev"),
        )
