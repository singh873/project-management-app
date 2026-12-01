import json
from pathlib import Path
from fastapi import HTTPException, status

POLICY_FILE = Path(__file__).parent.parent / "pbac" / "policies.json"
POLICIES = json.loads(POLICY_FILE.read_text())

def get_user_roles(user, project=None, task=None):
    roles = []
    if user.email == "admin@example.com":
        roles.append("admin")
    if project:
        if project.owner_id == user.id:
            roles.append("project_owner")
        if user in project.members:
            roles.append("project_member")
    if task:
        if task.created_by == user.id:
            roles.append("task_creator")
        if task.assignee_id == user.id:
            roles.append("task_assignee")
    return roles

def has_permission(user, action: str, project=None, task=None) -> bool:
    roles = get_user_roles(user, project, task)
    for role in roles:
        allowed = POLICIES.get(role, [])
        if "*" in allowed or action in allowed:
            return True
    return False

def check_permission(user, action: str, project=None, task=None):
    if has_permission(user, action, project, task):
        return True
    raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Permission denied")