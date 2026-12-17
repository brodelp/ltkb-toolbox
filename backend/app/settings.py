import os
from dataclasses import dataclass
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]


@dataclass(frozen=True)
class Settings:
    """Where the data and built frontend live, and which build is running."""

    data_dir: Path
    version: str
    # Built frontend files. None in development, where Vite serves the frontend.
    static_dir: Path | None = None

    @classmethod
    def from_env(cls) -> "Settings":
        static = os.environ.get("LTKB_STATIC_DIR")
        return cls(
            data_dir=Path(os.environ.get("LTKB_DATA_DIR", REPO_ROOT / "data")),
            version=os.environ.get("APP_VERSION", "dev"),
            static_dir=Path(static) if static else None,
        )
