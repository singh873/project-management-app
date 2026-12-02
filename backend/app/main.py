import logging
import time

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api.routes import api_router
from app.core.config import settings
from app.core.database import SessionLocal
from app.core.exceptions import AppError
from app.core.logging import setup_logging
from app.core.migrations import upgrade_database
from app.services.auth_service import ensure_admin

setup_logging(settings.LOG_LEVEL)
request_log = logging.getLogger("app.request")
error_log = logging.getLogger("app.error")

upgrade_database()
with SessionLocal() as db:
    ensure_admin(db)

app = FastAPI(
    title="Project Management Platform API",
    description=(
        "Response conventions: a single item is returned as a JSON object; lists are paginated as "
        "{items, total, page, limit, pages}; deletes return 204 with no body; every error is "
        '{"detail": "<message>"}, and validation errors (422) also include "errors": [{field, message}].'
    ),
)


@app.exception_handler(AppError)
def app_error(request: Request, exc: AppError):
    """Errors raised on purpose by services and the policy engine (400, 401, 403, 404)."""
    return JSONResponse(status_code=exc.status_code, content={"detail": exc.message})


@app.exception_handler(RequestValidationError)
def validation_error(request: Request, exc: RequestValidationError):
    errors = [
        {
            "field": ".".join(str(part) for part in e["loc"][1:]) or str(e["loc"][0]),
            "message": e["msg"].removeprefix("Value error, "),
        }
        for e in exc.errors()
    ]
    detail = "; ".join(f"{e['field']}: {e['message']}" for e in errors)
    return JSONResponse(status_code=422, content={"detail": detail, "errors": errors})


# Logs every request, and turns unexpected errors into a JSON 500. The traceback goes to the log,
# never to the client. Added before CORS, so CORS wraps it and the browser can still read the error.
@app.middleware("http")
async def log_requests(request: Request, call_next):
    start = time.perf_counter()
    try:
        response = await call_next(request)
    except Exception:
        error_log.exception("Unhandled error on %s %s", request.method, request.url.path)
        response = JSONResponse(status_code=500, content={"detail": "Internal server error"})
    duration_ms = (time.perf_counter() - start) * 1000
    request_log.info("%s %s -> %s (%.0f ms)", request.method, request.url.path, response.status_code, duration_ms)
    return response


app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.include_router(api_router)
