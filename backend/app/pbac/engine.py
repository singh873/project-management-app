"""Central policy-based authorization (PBAC).

Routes call authorize(user, action, resource) and never check ownership or membership
themselves. The rules live in policies.json and are built from the conditions in conditions.py.
"""
import json
import logging
from pathlib import Path
from types import SimpleNamespace

from app.core.exceptions import ForbiddenError
from app.models.models import Project
from app.pbac.conditions import CONDITIONS

POLICY_FILE = Path(__file__).with_name("policies.json")
logger = logging.getLogger("app.pbac")

# Actions returned to the client as "allowed_actions", so the UI can hide what it may not do
PROJECT_ACTIONS = ("project:update", "project:delete", "project:add_member", "project:remove_member", "task:create")
TASK_ACTIONS = ("task:update", "task:delete", "task:complete")


class AuthorizationError(ForbiddenError):
    """Raised when a policy denies an action. main.py turns it into a 403 response."""


def _validate(rule, action):
    if isinstance(rule, str):
        if rule not in CONDITIONS:
            raise ValueError(f"policies.json, {action}: unknown condition '{rule}'")
        return
    if isinstance(rule, dict) and len(rule) == 1 and next(iter(rule)) in ("any", "all"):
        items = next(iter(rule.values()))
        if not isinstance(items, list) or not items:
            raise ValueError(f"policies.json, {action}: 'any'/'all' needs a non-empty list")
        for item in items:
            _validate(item, action)
        return
    raise ValueError(f"policies.json, {action}: invalid rule {rule!r}")


def load_policies(path: Path = POLICY_FILE) -> dict:
    """Reads and checks the policy file, so a typo fails at startup instead of denying silently."""
    config = json.loads(path.read_text(encoding="utf-8"))
    for action, policy in config["policies"].items():
        _validate(policy["allow_if"], action)
    return config


CONFIG = load_policies()


def _context(resource):
    """A resource is None (nothing yet, e.g. project:create), a Project, or a task.

    A task can be a stored Task or a proposed state (any object with the task's fields and a
    .project), which is how a change is checked before it is saved.
    """
    if resource is None:
        return SimpleNamespace(project=None, task=None)
    if isinstance(resource, Project):
        return SimpleNamespace(project=resource, task=None)
    return SimpleNamespace(project=resource.project, task=resource)


def _evaluate(rule, user, ctx) -> bool:
    if isinstance(rule, str):
        return CONDITIONS[rule](user, ctx, CONFIG)
    (operator, items), = rule.items()
    combine = any if operator == "any" else all
    return combine(_evaluate(item, user, ctx) for item in items)


def is_allowed(user, action: str, resource=None) -> bool:
    policy = CONFIG["policies"].get(action)
    if policy is None:
        return False  # deny by default
    return _evaluate(policy["allow_if"], user, _context(resource))


def authorize(user, action: str, resource=None) -> None:
    if not is_allowed(user, action, resource):
        logger.info("Denied %s for user %s", action, getattr(user, "id", None))
        policy = CONFIG["policies"].get(action, {})
        raise AuthorizationError(policy.get("deny_message", "Permission denied"))


def is_superuser(user) -> bool:
    """True for users listed under "superusers" in policies.json."""
    return CONDITIONS["superuser"](user, _context(None), CONFIG)


def project_actions(user, project) -> list:
    return [a for a in PROJECT_ACTIONS if is_allowed(user, a, project)]


def task_actions(user, task) -> list:
    actions = [a for a in TASK_ACTIONS if is_allowed(user, a, task)]
    # Completing is a kind of update, so it is only offered to users who may update the task
    if "task:update" not in actions and "task:complete" in actions:
        actions.remove("task:complete")
    return actions
