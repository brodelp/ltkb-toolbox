from fastapi import FastAPI

from app.tools import mount_tool_routers

app = FastAPI(title="LTKB Toolbox", docs_url=None, redoc_url=None, openapi_url=None)


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


mount_tool_routers(app)
