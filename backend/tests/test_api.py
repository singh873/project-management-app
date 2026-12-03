"""API tests through FastAPI's TestClient, against the throwaway database from conftest.py."""
from datetime import datetime, timedelta, timezone

import jwt
import pytest
from sqlalchemy import text

from app.core.config import settings

COMPLETE = {"description": "Full details", "priority": "High", "due_date": "2030-01-31"}


# =========================================================================== auth

class TestAuth:
    def test_register_returns_the_user_without_password(self, api):
        res = api.register(name="Alice", email="alice@example.com", role="developer")
        assert res.status_code == 201
        body = res.json()
        assert body["name"] == "Alice"
        assert body["email"] == "alice@example.com"
        assert body["role"] == "developer"
        assert "password" not in body and "hashed_password" not in body

    def test_role_defaults_to_member(self, api):
        assert api.register().json()["role"] == "member"

    def test_password_is_stored_hashed(self, api, db):
        api.register(email="alice@example.com", password="password123")
        stored = db.execute(text("SELECT hashed_password FROM users WHERE email = 'alice@example.com'")).scalar_one()
        assert stored != "password123" and stored.startswith("$2")

    def test_login_returns_a_bearer_token(self, api):
        api.register(email="alice@example.com")
        res = api.login("alice@example.com")
        assert res.status_code == 200
        assert res.json()["token_type"] == "bearer"
        payload = jwt.decode(res.json()["access_token"], settings.SECRET_KEY, algorithms=[settings.ALGORITHM])
        assert "sub" in payload and "exp" in payload

    def test_me_returns_the_logged_in_user(self, api, client):
        alice = api.user(name="Alice")
        res = client.get("/api/auth/me", headers=alice["headers"])
        assert res.status_code == 200
        assert res.json()["id"] == alice["id"]

    def test_emails_are_case_insensitive(self, api):
        api.register(email="Alice@Example.com")
        assert api.login("ALICE@example.COM").status_code == 200
        duplicate = api.register(email="alice@EXAMPLE.com")
        assert duplicate.status_code == 400
        assert duplicate.json() == {"detail": "Email already registered"}

    def test_duplicate_email_is_400(self, api):
        assert api.register(email="alice@example.com").status_code == 201
        res = api.register(email="alice@example.com")
        assert res.status_code == 400
        assert res.json()["detail"] == "Email already registered"

    @pytest.mark.parametrize(
        "body, field",
        [
            ({"name": "A", "email": "bad-email", "password": "password123"}, "email"),
            ({"name": "A", "email": "a@example.com", "password": "short"}, "password"),
            ({"name": "  ", "email": "a@example.com", "password": "password123"}, "name"),
            ({"email": "a@example.com", "password": "password123"}, "name"),
            ({"name": "A", "email": "a@example.com", "password": "password123", "role": "admin"}, "role"),
        ],
    )
    def test_invalid_registration_is_422_with_field_errors(self, client, body, field):
        res = client.post("/api/auth/register", json=body)
        assert res.status_code == 422
        data = res.json()
        assert isinstance(data["detail"], str)
        assert field in [e["field"] for e in data["errors"]]

    @pytest.mark.parametrize("email, password", [("alice@example.com", "wrong-password"), ("nobody@example.com", "password123")])
    def test_wrong_credentials_get_the_same_401(self, api, email, password):
        api.register(email="alice@example.com")
        res = api.login(email, password)
        assert res.status_code == 401
        assert res.json() == {"detail": "Invalid email or password"}

    def test_logout_revokes_the_token(self, api, client):
        alice = api.user()
        assert client.post("/api/auth/logout", headers=alice["headers"]).status_code == 200
        res = client.get("/api/auth/me", headers=alice["headers"])
        assert res.status_code == 401
        assert res.json()["detail"] == "Token has been logged out"
        # A new login works again
        new_token = api.login(alice["email"]).json()["access_token"]
        assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {new_token}"}).status_code == 200

    def test_missing_token_is_rejected(self, client):
        assert client.get("/api/projects").status_code in (401, 403)

    def test_expired_token_is_401(self, api, client):
        alice = api.user()
        expired = jwt.encode(
            {"sub": str(alice["id"]), "exp": datetime.now(timezone.utc) - timedelta(minutes=1)},
            settings.SECRET_KEY, algorithm=settings.ALGORITHM,
        )
        res = client.get("/api/auth/me", headers={"Authorization": f"Bearer {expired}"})
        assert res.status_code == 401
        assert res.json()["detail"] == "Invalid or expired token"

    @pytest.mark.parametrize("token", ["garbage", jwt.encode({"sub": "1"}, "x" * 32, algorithm="HS256")])
    def test_invalid_token_is_401(self, client, token):
        res = client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
        assert res.status_code == 401

    def test_token_of_a_deleted_user_is_401(self, api, client, db):
        alice = api.user()
        db.execute(text("DELETE FROM users WHERE id = :id"), {"id": alice["id"]})
        db.commit()
        assert client.get("/api/auth/me", headers=alice["headers"]).status_code == 401


# =========================================================================== projects

class TestProjects:
    def test_create_makes_the_creator_owner_and_member(self, api, client):
        alice = api.user()
        res = client.post("/api/projects", json={"name": "  Apollo  ", "description": "Moon"}, headers=alice["headers"])
        assert res.status_code == 201
        project = res.json()
        assert project["name"] == "Apollo"  # trimmed
        assert project["owner_id"] == alice["id"]
        assert set(project["allowed_actions"]) >= {"project:update", "project:delete", "task:create"}
        members = client.get(f"/api/projects/{project['id']}/members", headers=alice["headers"]).json()
        assert [m["id"] for m in members] == [alice["id"]]

    @pytest.mark.parametrize("body", [{"name": ""}, {"name": "   "}, {"name": "x" * 151}, {}])
    def test_create_validates_the_name(self, api, client, body):
        alice = api.user()
        assert client.post("/api/projects", json=body, headers=alice["headers"]).status_code == 422

    def test_get_one(self, api, client):
        alice = api.user()
        project = api.project(alice, name="Apollo")
        res = client.get(f"/api/projects/{project['id']}", headers=alice["headers"])
        assert res.status_code == 200
        assert res.json()["name"] == "Apollo"

    def test_unknown_project_is_404(self, api, client):
        alice = api.user()
        res = client.get("/api/projects/9999", headers=alice["headers"])
        assert res.status_code == 404
        assert res.json() == {"detail": "Project not found"}

    def test_only_members_can_view(self, api, client):
        alice, bob = api.user(), api.user()
        project = api.project(alice)
        assert client.get(f"/api/projects/{project['id']}", headers=bob["headers"]).status_code == 403
        assert client.get("/api/projects", headers=bob["headers"]).json()["total"] == 0

    def test_list_shows_only_my_projects(self, api, client):
        alice, bob = api.user(), api.user()
        api.project(alice, name="Alice's")
        api.project(bob, name="Bob's")
        shared = api.project(bob, name="Shared", members=[alice])
        names = [p["name"] for p in client.get("/api/projects", headers=alice["headers"]).json()["items"]]
        assert names == ["Alice's", "Shared"]
        member_view = client.get(f"/api/projects/{shared['id']}", headers=alice["headers"]).json()
        assert member_view["allowed_actions"] == ["task:create"]

    def test_update_by_owner(self, api, client):
        alice = api.user()
        project = api.project(alice, name="Old", description="Keep me")
        res = client.put(f"/api/projects/{project['id']}", json={"name": "New"}, headers=alice["headers"])
        assert res.status_code == 200
        assert res.json()["name"] == "New"
        assert res.json()["description"] == "Keep me"  # untouched fields stay

    def test_update_and_delete_are_owner_only(self, api, client):
        alice, bob = api.user(), api.user()
        project = api.project(alice, members=[bob])
        url = f"/api/projects/{project['id']}"
        res = client.put(url, json={"name": "Hijacked"}, headers=bob["headers"])
        assert res.status_code == 403
        assert res.json() == {"detail": "Only the project owner can update this project"}
        assert client.delete(url, headers=bob["headers"]).status_code == 403

    def test_delete_removes_the_project_and_its_tasks(self, api, client, db):
        alice = api.user()
        project = api.project(alice)
        task = api.task(alice, project["id"])
        res = client.delete(f"/api/projects/{project['id']}", headers=alice["headers"])
        assert res.status_code == 204
        assert res.content == b""
        assert client.get(f"/api/projects/{project['id']}", headers=alice["headers"]).status_code == 404
        assert client.get(f"/api/tasks/{task['id']}", headers=alice["headers"]).status_code == 404
        assert db.execute(text("SELECT COUNT(*) FROM tasks")).scalar_one() == 0

    def test_pagination(self, api, client):
        alice = api.user()
        for i in range(5):
            api.project(alice, name=f"P{i}")
        first = client.get("/api/projects", params={"page": 1, "limit": 2}, headers=alice["headers"]).json()
        assert [p["name"] for p in first["items"]] == ["P0", "P1"]
        assert (first["total"], first["page"], first["limit"], first["pages"]) == (5, 1, 2, 3)
        last = client.get("/api/projects", params={"page": 3, "limit": 2}, headers=alice["headers"]).json()
        assert [p["name"] for p in last["items"]] == ["P4"]
        beyond = client.get("/api/projects", params={"page": 4, "limit": 2}, headers=alice["headers"]).json()
        assert beyond["items"] == [] and beyond["total"] == 5

    def test_default_page_size_is_20(self, api, client):
        alice = api.user()
        body = client.get("/api/projects", headers=alice["headers"]).json()
        assert (body["page"], body["limit"], body["pages"]) == (1, 20, 0)

    @pytest.mark.parametrize("params", [{"page": 0}, {"limit": 0}, {"limit": 101}, {"page": "x"}])
    def test_bad_paging_is_422(self, api, client, params):
        alice = api.user()
        assert client.get("/api/projects", params=params, headers=alice["headers"]).status_code == 422

    def test_search_matches_name_or_description_ignoring_case(self, api, client):
        alice = api.user()
        api.project(alice, name="Website redesign")
        api.project(alice, name="Mobile app", description="New WEBSITE companion")
        api.project(alice, name="Billing")

        def names(q):
            res = client.get("/api/projects", params={"q": q}, headers=alice["headers"]).json()
            return sorted(p["name"] for p in res["items"]), res["total"]

        assert names("website") == (["Mobile app", "Website redesign"], 2)
        assert names("BILL") == (["Billing"], 1)
        assert names("nothing") == ([], 0)
        assert names("%") == ([], 0)  # wildcards are matched literally

    def test_admin_sees_every_project(self, api, client):
        alice = api.user()
        project = api.project(alice, name="Private")
        admin = api.admin()
        assert client.get(f"/api/projects/{project['id']}", headers=admin["headers"]).status_code == 200
        assert client.get("/api/projects", headers=admin["headers"]).json()["total"] == 1


class TestMembers:
    def test_add_by_email_ignoring_case(self, api, client):
        alice, bob = api.user(), api.user(email="bob@example.com")
        project = api.project(alice)
        res = api.add_member(alice, project["id"], email="BOB@Example.com")
        assert res.status_code == 200
        assert res.json()["id"] == bob["id"]
        members = client.get(f"/api/projects/{project['id']}/members", headers=alice["headers"]).json()
        assert {m["id"] for m in members} == {alice["id"], bob["id"]}

    def test_add_by_id(self, api, client):
        alice, bob = api.user(), api.user()
        project = api.project(alice)
        res = api.add_member(alice, project["id"], user_id=bob["id"])
        assert res.status_code == 200
        assert res.json()["email"] == bob["email"]
        assert client.get(f"/api/projects/{project['id']}", headers=bob["headers"]).status_code == 200

    def test_add_by_id_in_path(self, api, client):
        alice, bob = api.user(), api.user()
        project = api.project(alice)
        res = client.post(f"/api/projects/{project['id']}/members/{bob['id']}", headers=alice["headers"])
        assert res.status_code == 200
        assert res.json() == {"message": "Member added"}

    def test_adding_twice_changes_nothing(self, api, client):
        alice, bob = api.user(), api.user()
        project = api.project(alice)
        api.add_member(alice, project["id"], user_id=bob["id"])
        assert api.add_member(alice, project["id"], user_id=bob["id"]).status_code == 200
        assert len(client.get(f"/api/projects/{project['id']}/members", headers=alice["headers"]).json()) == 2

    @pytest.mark.parametrize("body", [{}, {"email": "a@example.com", "user_id": 1}, {"email": "bad"}, {"user_id": 0}])
    def test_add_needs_exactly_one_valid_identifier(self, api, body):
        alice = api.user()
        project = api.project(alice)
        assert api.add_member(alice, project["id"], **body).status_code == 422

    @pytest.mark.parametrize("body", [{"email": "ghost@example.com"}, {"user_id": 9999}])
    def test_unknown_user_is_404(self, api, body):
        alice = api.user()
        project = api.project(alice)
        assert api.add_member(alice, project["id"], **body).status_code == 404

    def test_only_owner_adds_members(self, api):
        alice, bob, carol = api.user(), api.user(), api.user()
        project = api.project(alice, members=[bob])
        res = api.add_member(bob, project["id"], user_id=carol["id"])
        assert res.status_code == 403
        # Checked before the lookup, so non-owners cannot probe which emails exist
        assert api.add_member(bob, project["id"], email="ghost@example.com").status_code == 403

    def test_remove_member_unassigns_their_tasks(self, api, client):
        alice, bob = api.user(), api.user()
        project = api.project(alice, members=[bob])
        task = api.task(alice, project["id"], assignee_id=bob["id"])
        res = client.delete(f"/api/projects/{project['id']}/members/{bob['id']}", headers=alice["headers"])
        assert res.status_code == 204
        assert client.get(f"/api/projects/{project['id']}", headers=bob["headers"]).status_code == 403
        assert client.get(f"/api/tasks/{task['id']}", headers=alice["headers"]).json()["assignee_id"] is None

    def test_remove_rules(self, api, client):
        alice, bob, carol = api.user(), api.user(), api.user()
        project = api.project(alice, members=[bob])
        url = f"/api/projects/{project['id']}/members"
        assert client.delete(f"{url}/{alice['id']}", headers=alice["headers"]).status_code == 400  # owner stays
        assert client.delete(f"{url}/{carol['id']}", headers=alice["headers"]).status_code == 404  # not a member
        assert client.delete(f"{url}/{alice['id']}", headers=bob["headers"]).status_code == 403   # not the owner


# =========================================================================== tasks

@pytest.fixture
def team(api):
    """Alice owns a project; Bob and Carol are members."""
    alice, bob, carol = api.user(name="Alice"), api.user(name="Bob"), api.user(name="Carol")
    project = api.project(alice, name="Apollo", members=[bob, carol])
    return {"alice": alice, "bob": bob, "carol": carol, "project": project, "pid": project["id"]}


class TestTasks:
    def test_create_with_defaults(self, api, client, team):
        res = client.post(f"/api/projects/{team['pid']}/tasks", json={"title": "  Design  "}, headers=team["bob"]["headers"])
        assert res.status_code == 201
        task = res.json()
        assert task["title"] == "Design"
        assert (task["status"], task["priority"], task["issue_type"]) == ("Todo", "Medium", "Task")
        assert task["created_by"] == team["bob"]["id"]
        assert task["project_name"] == "Apollo"
        assert task["created_at"] and task["updated_at"]

    def test_outsider_cannot_create(self, api, client, team):
        dave = api.user()
        res = client.post(f"/api/projects/{team['pid']}/tasks", json={"title": "x"}, headers=dave["headers"])
        assert res.status_code == 403
        assert res.json() == {"detail": "Only project members can create tasks"}

    @pytest.mark.parametrize(
        "body",
        [
            {"title": ""},
            {"title": "x" * 201},
            {"title": "x", "status": "Done"},
            {"title": "x", "priority": "Urgent"},
            {"title": "x", "due_date": "31-01-2030"},
            {"title": "x", "due_date": "2030-02-30"},
        ],
    )
    def test_create_validates_fields(self, client, team, body):
        res = client.post(f"/api/projects/{team['pid']}/tasks", json=body, headers=team["bob"]["headers"])
        assert res.status_code == 422

    def test_assignee_must_be_a_member(self, api, client, team):
        dave = api.user()
        res = client.post(
            f"/api/projects/{team['pid']}/tasks", json={"title": "x", "assignee_id": dave["id"]}, headers=team["bob"]["headers"]
        )
        assert res.status_code == 400
        assert res.json() == {"detail": "Assignee must be a member of this project"}

    def test_view_one(self, api, client, team):
        task = api.task(team["bob"], team["pid"], title="Spec")
        res = client.get(f"/api/tasks/{task['id']}", headers=team["carol"]["headers"])
        assert res.status_code == 200
        assert res.json()["title"] == "Spec"
        outsider = api.user()
        assert client.get(f"/api/tasks/{task['id']}", headers=outsider["headers"]).status_code == 403
        assert client.get("/api/tasks/9999", headers=team["bob"]["headers"]).status_code == 404

    def test_update_by_creator_and_assignee_only(self, api, team):
        task = api.task(team["bob"], team["pid"], assignee_id=team["carol"]["id"])
        assert api.update_task(team["bob"], task, title="By creator").status_code == 200
        assert api.update_task(team["carol"], task, priority="Low").status_code == 200
        res = api.update_task(team["alice"], task, title="By owner")  # owner is neither
        assert res.status_code == 403
        assert res.json() == {"detail": "Only the task's creator or assignee can update it"}

    def test_update_changes_only_sent_fields(self, api, team):
        task = api.task(team["bob"], team["pid"], title="Keep", description="Old")
        body = api.update_task(team["bob"], task, description="New").json()
        assert (body["title"], body["description"]) == ("Keep", "New")

    def test_update_rejects_null_for_required_fields(self, api, team):
        task = api.task(team["bob"], team["pid"])
        assert api.update_task(team["bob"], task, status=None).status_code == 422
        assert api.update_task(team["bob"], task, title=None).status_code == 422

    def test_task_in_another_project_is_404(self, api, client, team):
        task = api.task(team["bob"], team["pid"])
        other = api.project(team["bob"])
        res = client.put(f"/api/projects/{other['id']}/tasks/{task['id']}", json={"title": "x"}, headers=team["bob"]["headers"])
        assert res.status_code == 404

    def test_delete_only_by_owner_while_todo(self, api, client, team):
        task = api.task(team["bob"], team["pid"])
        url = f"/api/projects/{team['pid']}/tasks/{task['id']}"
        assert client.delete(url, headers=team["bob"]["headers"]).status_code == 403  # creator, not owner
        api.update_task(team["bob"], task, status="In Progress")
        res = client.delete(url, headers=team["alice"]["headers"])
        assert res.status_code == 403
        assert res.json() == {"detail": "Only the project owner can delete a task, and only while it is in Todo"}
        api.update_task(team["bob"], task, status="Todo")
        assert client.delete(url, headers=team["alice"]["headers"]).status_code == 204
        assert client.get(f"/api/tasks/{task['id']}", headers=team["alice"]["headers"]).status_code == 404

    def test_admin_can_delete_a_task_in_progress(self, api, client, team):
        task = api.task(team["bob"], team["pid"], status="In Progress")
        url = f"/api/projects/{team['pid']}/tasks/{task['id']}"
        assert client.delete(url, headers=api.admin()["headers"]).status_code == 204


class TestTaskCompletion:
    def test_missing_for_completion_is_reported(self, api, team):
        task = api.task(team["bob"], team["pid"], title="Bare")
        assert task["missing_for_completion"] == ["assignee", "description", "due date"]
        assert "task:complete" not in task["allowed_actions"]

    def test_completion_blocked_until_details_are_filled(self, api, team):
        task = api.task(team["bob"], team["pid"])
        res = api.update_task(team["bob"], task, status="Completed")
        assert res.status_code == 403
        assert "assignee" in res.json()["detail"]

        filled = api.update_task(team["bob"], task, assignee_id=team["carol"]["id"], **COMPLETE).json()
        assert filled["missing_for_completion"] == []
        assert "task:complete" in filled["allowed_actions"]

        done = api.update_task(team["carol"], task, status="Completed")
        assert done.status_code == 200
        assert done.json()["status"] == "Completed"

    def test_completion_is_checked_on_the_task_after_the_change(self, api, team):
        task = api.task(team["bob"], team["pid"])
        res = api.update_task(team["bob"], task, status="Completed", assignee_id=team["carol"]["id"], **COMPLETE)
        assert res.status_code == 200

    def test_cannot_create_a_completed_task_without_details(self, client, team):
        res = client.post(
            f"/api/projects/{team['pid']}/tasks", json={"title": "x", "status": "Completed"}, headers=team["bob"]["headers"]
        )
        assert res.status_code == 403

    def test_cannot_clear_details_to_sneak_past_the_rule(self, api, team):
        task = api.task(team["bob"], team["pid"], assignee_id=team["carol"]["id"], **COMPLETE)
        res = api.update_task(team["bob"], task, status="Completed", description="  ")
        assert res.status_code == 403


class TestTaskDueDate:
    def test_due_date_is_a_plain_date(self, api, client, team, db):
        task = api.task(team["bob"], team["pid"], due_date="2030-01-31")
        assert task["due_date"] == "2030-01-31"
        fetched = client.get(f"/api/tasks/{task['id']}", headers=team["bob"]["headers"]).json()
        assert fetched["due_date"] == "2030-01-31"
        stored = db.execute(text("SELECT due_date FROM tasks WHERE id = :id"), {"id": task["id"]}).scalar_one()
        assert stored == "2030-01-31"  # stored as a DATE, with no time part

    def test_due_date_can_be_cleared(self, api, team):
        task = api.task(team["bob"], team["pid"], due_date="2030-01-31")
        assert api.update_task(team["bob"], task, due_date=None).json()["due_date"] is None


class TestTaskLists:
    @pytest.fixture
    def tasks(self, api, team):
        bob, carol, pid = team["bob"], team["carol"], team["pid"]
        api.task(bob, pid, title="Login page", description="Form and validation", priority="High")
        api.task(bob, pid, title="API docs", priority="Low", status="In Progress", assignee_id=carol["id"])
        api.task(carol, pid, title="Fix login bug", priority="High", status="In Progress")
        api.task(carol, pid, title="Deploy", priority="Medium", assignee_id=bob["id"])
        return team

    def _titles(self, client, user, url, **params):
        body = client.get(url, params=params, headers=user["headers"]).json()
        return [t["title"] for t in body["items"]], body["total"]

    def test_project_task_list(self, client, tasks):
        titles, total = self._titles(client, tasks["alice"], f"/api/projects/{tasks['pid']}/tasks")
        assert titles == ["Login page", "API docs", "Fix login bug", "Deploy"]
        assert total == 4

    def test_search_matches_title_or_description(self, client, tasks):
        url = f"/api/projects/{tasks['pid']}/tasks"
        assert self._titles(client, tasks["alice"], url, q="LOGIN") == (["Login page", "Fix login bug"], 2)
        assert self._titles(client, tasks["alice"], url, q="validation") == (["Login page"], 1)

    def test_filter_by_status_and_priority(self, client, tasks):
        url = f"/api/projects/{tasks['pid']}/tasks"
        assert self._titles(client, tasks["alice"], url, status="In Progress")[1] == 2
        assert self._titles(client, tasks["alice"], url, priority="High")[1] == 2
        assert self._titles(client, tasks["alice"], url, status="In Progress", priority="High") == (["Fix login bug"], 1)
        assert self._titles(client, tasks["alice"], url, status="Completed") == ([], 0)

    def test_filter_by_assignee(self, client, tasks):
        url = f"/api/projects/{tasks['pid']}/tasks"
        assert self._titles(client, tasks["alice"], url, assignee_id=tasks["carol"]["id"]) == (["API docs"], 1)

    @pytest.mark.parametrize("params", [{"status": "Done"}, {"priority": "Urgent"}, {"q": "x" * 201}])
    def test_invalid_filters_are_422(self, client, tasks, params):
        res = client.get(f"/api/projects/{tasks['pid']}/tasks", params=params, headers=tasks["alice"]["headers"])
        assert res.status_code == 422

    def test_pagination(self, client, tasks):
        url = f"/api/projects/{tasks['pid']}/tasks"
        body = client.get(url, params={"page": 2, "limit": 3}, headers=tasks["alice"]["headers"]).json()
        assert [t["title"] for t in body["items"]] == ["Deploy"]
        assert (body["total"], body["page"], body["limit"], body["pages"]) == (4, 2, 3, 2)

    def test_outsider_cannot_list(self, api, client, tasks):
        dave = api.user()
        assert client.get(f"/api/projects/{tasks['pid']}/tasks", headers=dave["headers"]).status_code == 403

    def test_my_tasks_are_assigned_or_created(self, client, tasks):
        body = client.get("/api/tasks/my", headers=tasks["bob"]["headers"]).json()
        rows = {t["title"]: (t["assigned_to_me"], t["created_by_me"]) for t in body["items"]}
        assert rows == {"Login page": (False, True), "API docs": (False, True), "Deploy": (True, False)}
        assert body["total"] == 3

    def test_my_tasks_search_filter_and_paging(self, client, tasks):
        carol = tasks["carol"]
        assert self._titles(client, carol, "/api/tasks/my", q="apollo")[1] == 3  # matches the project name
        assert self._titles(client, carol, "/api/tasks/my", priority="High") == (["Fix login bug"], 1)
        assert self._titles(client, carol, "/api/tasks/my", status="Todo") == (["Deploy"], 1)
        body = client.get("/api/tasks/my", params={"limit": 2, "page": 2}, headers=carol["headers"]).json()
        assert (len(body["items"]), body["total"], body["pages"]) == (1, 3, 2)


# =========================================================================== dashboard

class TestDashboard:
    URL = "/api/dashboard/stats"

    def test_empty(self, api, client):
        alice = api.user()
        assert client.get(self.URL, headers=alice["headers"]).json() == {
            "total_projects": 0, "active_projects": 0, "total_tasks": 0, "completed_tasks": 0, "pending_tasks": 0,
        }

    def test_counts_only_projects_the_user_can_see(self, api, client):
        alice, bob = api.user(), api.user()
        apollo = api.project(alice, members=[bob])
        api.project(alice)  # no tasks: not active
        done = api.project(alice)
        hidden = api.project(bob)

        api.task(alice, apollo["id"])
        api.task(alice, apollo["id"], status="In Progress")
        api.task(alice, apollo["id"], status="Completed", assignee_id=alice["id"], **COMPLETE)
        api.task(alice, done["id"], status="Completed", assignee_id=alice["id"], **COMPLETE)  # all done: not active
        api.task(bob, hidden["id"])

        assert client.get(self.URL, headers=alice["headers"]).json() == {
            "total_projects": 3, "active_projects": 1, "total_tasks": 4, "completed_tasks": 2, "pending_tasks": 2,
        }
        assert client.get(self.URL, headers=bob["headers"]).json() == {
            "total_projects": 2, "active_projects": 2, "total_tasks": 4, "completed_tasks": 1, "pending_tasks": 3,
        }

    def test_requires_login(self, client):
        assert client.get(self.URL).status_code in (401, 403)


# =========================================================================== general API behaviour

def test_openapi_schema_is_published(client):
    res = client.get("/openapi.json")
    assert res.status_code == 200
    paths = res.json()["paths"]
    assert {"/api/auth/login", "/api/projects", "/api/projects/{project_id}/tasks", "/api/dashboard/stats"} <= set(paths)
    assert client.get("/docs").status_code == 200


def test_unexpected_errors_become_a_json_500(api, client, monkeypatch):
    from app.api.routes import dashboard

    def boom(db, user, q=None):
        raise RuntimeError("database exploded")

    monkeypatch.setattr(dashboard, "visible_projects", boom)
    alice = api.user()
    res = client.get("/api/dashboard/stats", headers=alice["headers"])
    assert res.status_code == 500
    assert res.json() == {"detail": "Internal server error"}  # no traceback leaks to the client


def test_project_shows_owner_name_member_count_and_task_count(api, client):
    owner, member = api.user(name="Olivia"), api.user()
    project = api.project(owner, members=[member])
    api.task(owner, project["id"])
    api.task(member, project["id"])
    api.project(owner, name="Empty")

    listed = client.get("/api/projects", headers=owner["headers"]).json()["items"]
    counts = {p["name"]: (p["owner_name"], p["member_count"], p["task_count"]) for p in listed}
    assert counts == {"Project": ("Olivia", 2, 2), "Empty": ("Olivia", 1, 0)}

    single = client.get(f"/api/projects/{project['id']}", headers=member["headers"]).json()
    assert (single["owner_name"], single["member_count"], single["task_count"]) == ("Olivia", 2, 2)


def test_project_priority_and_due_date(api, client):
    owner = api.user()
    plain = api.project(owner)
    assert (plain["priority"], plain["due_date"]) == ("Medium", None)

    res = client.post("/api/projects", json={"name": "Launch", "priority": "High", "due_date": "2027-01-15"}, headers=owner["headers"])
    assert res.status_code == 201
    assert (res.json()["priority"], res.json()["due_date"]) == ("High", "2027-01-15")

    pid = res.json()["id"]
    updated = client.put(f"/api/projects/{pid}", json={"priority": "Low", "due_date": None}, headers=owner["headers"]).json()
    assert (updated["priority"], updated["due_date"]) == ("Low", None)

    bad = client.post("/api/projects", json={"name": "X", "priority": "Urgent"}, headers=owner["headers"])
    assert bad.status_code == 422
