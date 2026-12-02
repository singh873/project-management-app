"""Reusable path and query parameter types."""
from typing import Annotated, Optional

from fastapi import Path, Query

# SQLite integers are 64-bit. Larger ids would raise an OverflowError instead of a 422.
MAX_ID = 2**63 - 1
DbId = Annotated[int, Path(le=MAX_ID)]
OptionalId = Annotated[Optional[int], Query(ge=1, le=MAX_ID)]
PageNumber = Annotated[int, Query(ge=1, le=1_000_000, description="1-based page number")]
PageSize = Annotated[int, Query(ge=1, le=100, description="Items per page (max 100)")]
Search = Annotated[Optional[str], Query(max_length=200, description="Case-insensitive text search")]
