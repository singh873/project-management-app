from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from sqlalchemy import inspect, text
from fastapi.middleware.cors import CORSMiddleware
from app.core.database import engine, Base, SessionLocal
from app.core.security import hash_password
from app.models.models import User
from app.api import routes
from app.pbac.engine import AuthorizationError

Base.metadata.create_all(bind=engine)

# create_all does not alter existing tables, so add users.role to databases made before it existed
if "role" not in [c["name"] for c in inspect(engine).get_columns("users")]:
    with engine.begin() as conn:
        conn.execute(text("ALTER TABLE users ADD COLUMN role VARCHAR(20) NOT NULL DEFAULT 'member'"))

with SessionLocal() as db:
    if not db.query(User).filter(User.email == "admin@example.com").first():
        db.add(User(name="Admin", email="admin@example.com", hashed_password=hash_password("admin123")))
        db.commit()

app = FastAPI(
    title="Project Management Platform API",
    description=(
        "Response conventions: a single item is returned as a JSON object; lists are paginated as "
        "{items, total, page, limit, pages}; deletes return 204 with no body; every error is "
        '{"detail": "<message>"}, and validation errors (422) also include "errors": [{field, message}].'
    ),
)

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

@app.exception_handler(AuthorizationError)
def authorization_error(request: Request, exc: AuthorizationError):
    return JSONResponse(status_code=403, content={"detail": exc.message})

# Unexpected errors become a JSON 500. This middleware is added before CORS, so CORS wraps it
# and the browser can still read the error.
@app.middleware("http")
async def unexpected_error(request: Request, call_next):
    try:
        return await call_next(request)
    except Exception:
        return JSONResponse(status_code=500, content={"detail": "Internal server error"})

app.add_middleware(CORSMiddleware, allow_origins=["http://localhost:5173"], allow_credentials=True, allow_methods=["*"], allow_headers=["*"])
app.include_router(routes.router)