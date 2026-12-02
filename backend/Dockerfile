# FastAPI backend. On start it applies the Alembic migrations, then serves the API on port 8000.
FROM python:3.13-slim

# The SQLite file lives in /data, which docker-compose mounts as a volume so data survives restarts
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1 \
    DATABASE_URL=sqlite:////data/app.db

WORKDIR /app

# Dependencies first, so code changes do not reinstall them
COPY requirements.txt .
RUN pip install -r requirements.txt

COPY alembic.ini .
COPY migrations ./migrations
COPY app ./app

# Run as an unprivileged user that owns only the data folder
RUN useradd --create-home --uid 1000 appuser \
    && mkdir -p /data \
    && chown appuser:appuser /data
USER appuser

EXPOSE 8000

HEALTHCHECK --interval=10s --timeout=5s --start-period=20s --retries=5 \
    CMD python -c "import urllib.request; urllib.request.urlopen('http://localhost:8000/openapi.json', timeout=4)"

# One worker on purpose: the logout list is kept in memory (see README, trade-offs)
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
