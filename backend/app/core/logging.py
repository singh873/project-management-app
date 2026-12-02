"""Logging setup. Loggers used by the app:

- app.request: one line per request (method, path, status, duration)
- app.auth:    registrations, failed logins and rejected tokens
- app.pbac:    authorization denials
- app.error:   unexpected errors, with the traceback (never sent to the client)
"""
import logging

FORMAT = "%(asctime)s %(levelname)-7s %(name)s: %(message)s"


def setup_logging(level: str = "INFO") -> None:
    handler = logging.StreamHandler()
    handler.setFormatter(logging.Formatter(FORMAT))
    app_logger = logging.getLogger("app")
    app_logger.handlers[:] = [handler]
    app_logger.setLevel(level.upper())
    app_logger.propagate = False
