from contextlib import asynccontextmanager

import logging

from fastapi import FastAPI

from . import config
from .db import Base, SessionLocal, engine
from .routes import router
from .seed import seed


@asynccontextmanager
async def lifespan(_: FastAPI):
    if config.JWT_SECRET.startswith("dev-only"):
        if config.ISOLATION_BACKEND == "aws":
            raise RuntimeError("Set JWT_SECRET before enabling real AWS isolation")
        logging.getLogger("wireghost").warning("Using the built-in dev JWT secret; set JWT_SECRET in .env")
    Base.metadata.create_all(engine)  # TODO: switch to Alembic migrations once the schema settles
    with SessionLocal() as db:
        seed(db)
    yield


app = FastAPI(title="WireGhost NDR API", version="0.1.0", lifespan=lifespan)
app.include_router(router)


@app.get("/api/health")
def health():
    return {"ok": True}
