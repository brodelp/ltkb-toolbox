"""Server side of the RO2 tool: serves the Rule-of-Two drug list.

The dataset is `ro2.json`, `{"Drugs": [{...}, ...]}`. It is read and checked once
at startup (see `load_ro2`) and the parsed records live on the data state, not in
a module global. `-99999` in DOSE or ALOGP means "not available"; the server
passes it through untouched and the frontend interprets it.
"""

import json
from pathlib import Path

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, ValidationError

from app.data import DatasetInvalid

RO2_FILE = "ro2.json"

router = APIRouter()


class Drug(BaseModel):
    LTKBID: int
    LTKBID1: str
    Name: str
    DOSE: int | float
    ALOGP: int | float
    # Optional: a drug without a DILI class is not classified, and the tool
    # ignores it (RO-04). One such record must not fail the whole file.
    vDILI: str | None = None
    RM: str | None = None


class Ro2Dataset(BaseModel):
    Drugs: list[Drug]


def load_ro2(data_dir: Path) -> Ro2Dataset:
    """Reads and checks the dataset. Raises DatasetInvalid (plain words) if it is not usable."""
    try:
        return Ro2Dataset.model_validate(
            json.loads((data_dir / RO2_FILE).read_text(encoding="utf-8"))
        )
    except (json.JSONDecodeError, ValidationError, UnicodeDecodeError) as error:
        raise DatasetInvalid("The data file is not valid.") from error


# response_model=None: the stored dataset is already validated; serve it as is.
@router.get("/drugs", response_model=None)
def drugs(request: Request) -> Ro2Dataset:
    dataset = request.app.state.data.payloads.get("ro2")
    if not isinstance(dataset, Ro2Dataset):
        raise HTTPException(status_code=503, detail="The RO2 data is not available.")
    return dataset
