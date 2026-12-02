"""Unit tests: the PBAC engine and the auth helpers, without HTTP or a database."""
import json
from datetime import date, datetime, timedelta, timezone

import jwt
import pytest
from fastapi import HTTPException
from fastapi.security import HTTPAuthorizationCredentials
from pydantic import ValidationError

from app.core.config import settings
from app.core.security import (
    create_access_token,
    get_current_user,
    hash_password,
    token_blacklist,
    verify_password,
)
from app.models.models import Project, Task, User
from app.pbac.conditions import missing_for_completion
from app.pbac.engine import AuthorizationError, authorize, is_allowed, is_superuser, load_policies, task_actions
from app.schemas.user import UserLogin, UserRegister
from app.services.search import contains

# --------------------------------------------------------------------------- fixtures

OWNER = User(id=1, name="Owner", email="owner@example.com")
MEMBER = User(id=2, name="Member", email="member@example.com")
ASSIGNEE = User(id=3, name="Assignee", email="assignee@example.com")
OUTSIDER = User(id=4, name="Outsider", email="outsider@example.com")
ADMIN = User(id=5, name="Admin", email="admin@example.com")  # listed in policies.json "superusers"


def make_project():
    project = Project(id=10, name="Apollo", owner_id=OWNER.id)
    project.members = [OWNER, MEMBER, ASSIGNEE]
    return project


def make_task(**fields):
    """A task created by MEMBER and assigned to ASSIGNEE, with every required detail filled in."""
    values = dict(
        id=100, title="Write docs", description="All endpoints", status="Todo", priority="High",
        due_date=date(2030, 1, 1), created_by=MEMBER.id, assignee_id=ASSIGNEE.id,
    )
    values.update(fields)
    task = Task(**values)
    task.project = make_project()
    return task


# --------------------------------------------------------------------------- the seven policies

@pytest.mark.parametrize(
    "user, allowed",
    [(OWNER, True), (MEMBER, True), (ASSIGNEE, True), (OUTSIDER, False), (ADMIN, True)],
)
def test_project_view_requires_membership(user, allowed):
    assert is_allowed(user, "project:view", make_project()) is allowed


@pytest.mark.parametrize("action", ["project:update", "project:delete"])
@pytest.mark.parametrize(
    "user, allowed",
    [(OWNER, True), (MEMBER, False), (OUTSIDER, False), (ADMIN, True)],
)
def test_project_update_and_delete_are_owner_only(action, user, allowed):
    assert is_allowed(user, action, make_project()) is allowed


@pytest.mark.parametrize(
    "user, allowed",
    [(OWNER, True), (MEMBER, True), (OUTSIDER, False), (ADMIN, True)],
)
def test_task_create_requires_membership(user, allowed):
    assert is_allowed(user, "task:create", make_project()) is allowed


@pytest.mark.parametrize(
    "user, allowed",
    [
        (MEMBER, True),     # creator
        (ASSIGNEE, True),   # assignee
        (OWNER, False),     # the owner is neither, so may not edit
        (OUTSIDER, False),
        (ADMIN, True),
    ],
)
def test_task_update_is_creator_or_assignee(user, allowed):
    assert is_allowed(user, "task:update", make_task()) is allowed


def test_task_update_denied_once_creator_leaves_the_project():
    task = make_task()
    task.project.members = [OWNER, ASSIGNEE]  # MEMBER (the creator) was removed
    assert not is_allowed(MEMBER, "task:update", task)
    assert is_allowed(ASSIGNEE, "task:update", task)


@pytest.mark.parametrize(
    "user, status, allowed",
    [
        (OWNER, "Todo", True),
        (OWNER, "In Progress", False),
        (OWNER, "Completed", False),
        (MEMBER, "Todo", False),     # the creator is not the owner
        (ASSIGNEE, "Todo", False),
        (ADMIN, "In Progress", True),  # superuser is exempt from the Todo rule
    ],
)
def test_task_delete_is_owner_only_and_todo_only(user, status, allowed):
    assert is_allowed(user, "task:delete", make_task(status=status)) is allowed


@pytest.mark.parametrize(
    "fields, allowed",
    [
        ({}, True),
        ({"assignee_id": None}, False),
        ({"description": None}, False),
        ({"description": "   "}, False),  # whitespace is not a description
        ({"due_date": None}, False),
        ({"priority": None}, False),
        ({"title": ""}, False),
    ],
)
def test_task_complete_needs_assignee_and_details(fields, allowed):
    assert is_allowed(ASSIGNEE, "task:complete", make_task(**fields)) is allowed


def test_superuser_may_complete_an_incomplete_task():
    assert is_allowed(ADMIN, "task:complete", make_task(assignee_id=None, description=None, due_date=None))


# --------------------------------------------------------------------------- engine behaviour

def test_authorize_raises_with_the_policy_message():
    with pytest.raises(AuthorizationError) as error:
        authorize(MEMBER, "project:delete", make_project())
    assert error.value.status_code == 403
    assert error.value.message == "Only the project owner can delete this project"


def test_authorize_passes_silently_when_allowed():
    assert authorize(OWNER, "project:delete", make_project()) is None


def test_unknown_action_is_denied_even_for_superusers():
    assert not is_allowed(ADMIN, "project:launch_rocket", make_project())
    with pytest.raises(AuthorizationError):
        authorize(OWNER, "project:launch_rocket", make_project())


def test_any_logged_in_user_may_create_a_project():
    assert is_allowed(OUTSIDER, "project:create")


def test_superuser_matching_ignores_email_case():
    assert is_superuser(User(id=9, email="ADMIN@Example.com"))
    assert not is_superuser(OWNER)


def test_complete_is_not_offered_to_users_who_cannot_update():
    # The owner may not update another member's task, so "complete" is hidden from them too
    assert task_actions(OWNER, make_task()) == ["task:delete"]
    assert task_actions(ASSIGNEE, make_task()) == ["task:update", "task:complete"]


def test_policy_file_with_unknown_condition_fails_to_load(tmp_path):
    path = tmp_path / "policies.json"
    path.write_text(json.dumps({"policies": {"project:view": {"allow_if": {"any": ["is_wizard"]}}}}))
    with pytest.raises(ValueError, match="unknown condition 'is_wizard'"):
        load_policies(path)


def test_policy_file_with_empty_any_fails_to_load(tmp_path):
    path = tmp_path / "policies.json"
    path.write_text(json.dumps({"policies": {"project:view": {"allow_if": {"any": []}}}}))
    with pytest.raises(ValueError, match="non-empty list"):
        load_policies(path)


# --------------------------------------------------------------------------- missing_for_completion

def test_nothing_missing_for_a_complete_task():
    assert missing_for_completion(make_task()) == []


def test_missing_lists_assignee_first_then_details_in_order():
    task = make_task(assignee_id=None, description="", due_date=None)
    assert missing_for_completion(task) == ["assignee", "description", "due date"]


def test_missing_treats_whitespace_as_empty():
    assert missing_for_completion(make_task(description="  \n ")) == ["description"]


def test_missing_matches_the_completion_policy():
    for fields in ({}, {"assignee_id": None}, {"due_date": None}, {"description": " "}):
        task = make_task(**fields)
        assert (missing_for_completion(task) == []) == is_allowed(ASSIGNEE, "task:complete", task)


# --------------------------------------------------------------------------- passwords

def test_password_hash_is_salted_and_verifies():
    first, second = hash_password("s3cret-pass"), hash_password("s3cret-pass")
    assert first != "s3cret-pass"
    assert first != second  # a new salt each time
    assert verify_password("s3cret-pass", first)
    assert verify_password("s3cret-pass", second)


def test_wrong_password_does_not_verify():
    assert not verify_password("wrong-pass", hash_password("s3cret-pass"))


def test_password_over_bcrypt_limit_never_verifies():
    assert not verify_password("x" * 73, hash_password("x" * 72))


# --------------------------------------------------------------------------- tokens

def _credentials(token):
    return HTTPAuthorizationCredentials(scheme="Bearer", credentials=token)


def test_access_token_carries_subject_and_expiry():
    before = datetime.now(timezone.utc)
    token = create_access_token({"sub": "42"})
    payload = jwt.decode(token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM])
    assert payload["sub"] == "42"
    expires = datetime.fromtimestamp(payload["exp"], timezone.utc)
    expected = before + timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    assert abs((expires - expected).total_seconds()) < 5


def test_every_token_is_unique():
    # Two logins in the same second must not share a token, or logging out one ends both
    assert create_access_token({"sub": "42"}) != create_access_token({"sub": "42"})


def test_expired_token_is_rejected():
    token = jwt.encode(
        {"sub": "1", "exp": datetime.now(timezone.utc) - timedelta(seconds=1)},
        settings.SECRET_KEY, algorithm=settings.ALGORITHM,
    )
    with pytest.raises(jwt.ExpiredSignatureError):
        jwt.decode(token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM])
    with pytest.raises(HTTPException) as error:
        get_current_user(_credentials(token), db=None)
    assert error.value.status_code == 401


@pytest.mark.parametrize(
    "token",
    [
        "not-a-jwt",
        jwt.encode({"sub": "1"}, "a-different-secret-that-is-also-32-chars", algorithm="HS256"),  # wrong signature
        create_access_token({"user": "1"}),       # no subject
        create_access_token({"sub": "abc"}),      # subject is not a user id
    ],
)
def test_invalid_tokens_are_rejected(token):
    with pytest.raises(HTTPException) as error:
        get_current_user(_credentials(token), db=None)
    assert error.value.status_code == 401


def test_logged_out_token_is_rejected():
    token = create_access_token({"sub": "1"})
    token_blacklist.add(token)
    with pytest.raises(HTTPException) as error:
        get_current_user(_credentials(token), db=None)
    assert error.value.detail == "Token has been logged out"


# --------------------------------------------------------------------------- input rules

def test_email_domain_is_normalized_to_lower_case():
    data = UserRegister(name="Alice", email="Alice@Example.COM", password="password123")
    assert data.email == "Alice@example.com"
    assert UserLogin(email="BOB@EXAMPLE.COM", password="x").email == "BOB@example.com"


@pytest.mark.parametrize(
    "fields",
    [
        {"email": "not-an-email"},
        {"password": "short"},
        {"password": "é" * 37},  # 74 bytes: over bcrypt's 72-byte limit
        {"name": "   "},
        {"role": "admin"},       # not one of the allowed job titles
    ],
)
def test_invalid_registration_is_rejected(fields):
    with pytest.raises(ValidationError):
        UserRegister(**{"name": "Alice", "email": "alice@example.com", "password": "password123", **fields})


def test_search_pattern_escapes_like_wildcards():
    assert contains("  50%_off\\ ") == "%50\\%\\_off\\\\%"
