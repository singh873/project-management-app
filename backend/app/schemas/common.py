from datetime import datetime, timezone
from typing import Annotated, Generic, List, TypeVar

from pydantic import AfterValidator, BaseModel, StringConstraints


def _not_blank(value: str) -> str:
    if not value.strip():
        raise ValueError("must not be empty")
    return value.strip()


def NonBlank(max_length: int):
    """A string that is trimmed, and rejected (422) when empty or whitespace-only."""
    return Annotated[str, StringConstraints(max_length=max_length), AfterValidator(_not_blank)]


# SQLite stores datetimes without a timezone. They are saved in UTC, so mark them as UTC in responses.
UtcDateTime = Annotated[datetime, AfterValidator(lambda d: d if d.tzinfo else d.replace(tzinfo=timezone.utc))]

# Long free text (descriptions)
LongText = Annotated[str, StringConstraints(max_length=5000)]

T = TypeVar("T")


class Page(BaseModel, Generic[T]):
    """Every paginated list endpoint returns this shape."""
    items: List[T]
    total: int
    page: int
    limit: int
    pages: int


class MessageResponse(BaseModel):
    message: str
