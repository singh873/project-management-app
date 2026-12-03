"""Errors raised outside the routes, such as by the policy engine. main.py turns every AppError into
{"detail": message} with its status code, the same shape as FastAPI's HTTPException."""


class AppError(Exception):
    status_code = 400

    def __init__(self, message: str):
        super().__init__(message)
        self.message = message


class BadRequestError(AppError):
    status_code = 400


class UnauthorizedError(AppError):
    status_code = 401


class ForbiddenError(AppError):
    status_code = 403


class NotFoundError(AppError):
    status_code = 404
