from typing import List, Optional

from pydantic import BaseModel, ConfigDict

from app.schemas.common import NonBlank, UtcDateTime

ProjectName = NonBlank(150)


class ProjectCreate(BaseModel):
    name: ProjectName
    description: Optional[str] = ""


# In the update schemas, "X = None" means the field may be omitted but not sent as null
class ProjectUpdate(BaseModel):
    name: ProjectName = None
    description: Optional[str] = None


class ProjectResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    description: Optional[str]
    owner_id: int
    created_at: Optional[UtcDateTime] = None
    updated_at: Optional[UtcDateTime] = None
    # Actions the current user may take, from the PBAC engine
    allowed_actions: List[str] = []
