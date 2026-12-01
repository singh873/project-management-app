from fastapi import FastAPI
from sqlalchemy import inspect, text
from fastapi.middleware.cors import CORSMiddleware
from app.core.database import engine, Base, SessionLocal
from app.core.security import hash_password
from app.models.models import User
from app.api import routes

Base.metadata.create_all(bind=engine)

# create_all does not alter existing tables, so add users.role to databases made before it existed
if "role" not in [c["name"] for c in inspect(engine).get_columns("users")]:
    with engine.begin() as conn:
        conn.execute(text("ALTER TABLE users ADD COLUMN role VARCHAR(20) NOT NULL DEFAULT 'member'"))

with SessionLocal() as db:
    if not db.query(User).filter(User.email == "admin@example.com").first():
        db.add(User(name="Admin", email="admin@example.com", hashed_password=hash_password("admin123")))
        db.commit()

app = FastAPI(title="Project Management Platform API")

app.add_middleware(CORSMiddleware, allow_origins=["http://localhost:5173"], allow_credentials=True, allow_methods=["*"], allow_headers=["*"])
app.include_router(routes.router)