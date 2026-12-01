from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.core.database import engine, Base, SessionLocal
from app.core.security import hash_password
from app.models.models import User
from app.api import routes

Base.metadata.create_all(bind=engine)

with SessionLocal() as db:
    if not db.query(User).filter(User.email == "admin@example.com").first():
        db.add(User(name="Admin", email="admin@example.com", hashed_password=hash_password("admin123")))
        db.commit()

app = FastAPI(title="Project Management Platform API")

app.add_middleware(CORSMiddleware, allow_origins=["http://localhost:5173"], allow_credentials=True, allow_methods=["*"], allow_headers=["*"])
app.include_router(routes.router)