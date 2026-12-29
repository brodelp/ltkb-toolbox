from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.responses import JSONResponse

from app.data import DataState, load_data_state
from app.security import add_security_headers
from app.settings import Settings
from app.static import mount_static
from app.tools import DATASET_VALIDATORS, mount_tool_routers


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or Settings.from_env()

    @asynccontextmanager
    async def lifespan(app: FastAPI) -> AsyncIterator[None]:
        # Data is read once per start. Replacing files needs a restart (TB-14).
        app.state.data = load_data_state(settings.data_dir, DATASET_VALIDATORS)
        yield

    app = FastAPI(
        title="LTKB Toolbox",
        docs_url=None,
        redoc_url=None,
        openapi_url=None,
        lifespan=lifespan,
    )

    @app.get("/api/health")
    def health() -> JSONResponse:
        state: DataState = app.state.data
        if state.healthy:
            return JSONResponse({"status": "ok"})
        body: dict[str, object] = {"status": "error", "datasets": state.failed_ids()}
        if state.manifest_problem:
            body["problem"] = state.manifest_problem
        return JSONResponse(body, status_code=503)

    @app.get("/api/meta")
    def meta() -> dict[str, object]:
        state: DataState = app.state.data
        return {
            "version": settings.version,
            "datasets": [
                {
                    "id": d.declaration.id,
                    "source": d.declaration.source,
                    "date": d.declaration.date,
                    "loaded": d.loaded,
                }
                for d in state.datasets
            ],
        }

    mount_tool_routers(app)
    add_security_headers(app)
    # Registered last so it never shadows an API route.
    if settings.static_dir is not None:
        mount_static(app, settings.static_dir)
    return app


app = create_app()
