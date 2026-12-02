from typing import Optional

from sqlalchemy import or_
from sqlalchemy.orm import Query


def contains(text: str) -> str:
    """LIKE pattern for a plain-text search: % and _ in the text are matched literally."""
    escaped = text.strip().replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
    return f"%{escaped}%"


def search(query: Query, q: Optional[str], *columns) -> Query:
    """Keeps rows where any of the columns contains q (case-insensitive). A blank q changes nothing."""
    if q and q.strip():
        pattern = contains(q)
        query = query.filter(or_(*(column.ilike(pattern, escape="\\") for column in columns)))
    return query
