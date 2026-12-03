# Project Management Platform

A Jira/Trello-style project and task tracker built for the Full Stack Engineer assignment. Users can sign up, create projects, invite members and track tasks through Todo → In Progress → Completed. Every permission decision goes through one policy-based access control (PBAC) layer, configured in a JSON file.

**Stack:** FastAPI · SQLAlchemy 2 · Alembic · SQLite · JWT · React 19 · Vite · React Router · Axios · pytest

## Live demo

| | Link |
|---|---|
| App | https://project-management-app-brown-nine.vercel.app |
| API docs (Swagger) | https://project-management-app-qyz9.onrender.com/docs |

Register an account to try it.

**Hosting:**
- The frontend is on Vercel. It is built from `frontend/`, with `VITE_API_URL` pointing at the API.
- The API is a Docker web service on Render. It is built from `backend/`, with `CORS_ORIGINS` set to the Vercel address.

**Limits of the free plans:**
- **Cold start:** the API sleeps after 15 minutes without traffic, so the first request can take about a minute.
- **Data resets:** the SQLite database lives inside the container, so data is reset whenever the service restarts or is redeployed.

## Contents

- [Live demo](#live-demo)
- [Features](#features)
- [Quick start](#quick-start)
- [Configuration](#configuration)
- [Architecture](#architecture)
- [Technology choices](#technology-choices)
- [Authorization (PBAC)](#authorization-pbac)
- [API](#api)
- [Testing](#testing)
- [Assumptions](#assumptions)
- [Design decisions and trade-offs](#design-decisions-and-trade-offs)

## Features

**Authentication**
- Registration, login and logout with JWT bearer tokens. Passwords are hashed with bcrypt.
- Emails are case-insensitive: `Alice@Example.com` and `alice@example.com` are the same account.
- Logged-out and expired tokens are rejected. The frontend sends an expired session back to the login page with a notice.

**Projects and members**
- Create, view, update and delete projects. The creator becomes the owner and its first member.
- Each project has a name, description, priority (Low / Medium / High) and an optional due date. Projects are created and edited in a pop-up form.
- Project cards show the priority, due date, owner, number of members and number of tasks.
- Add members by email or by user ID, and remove them. A removed member's tasks in that project become unassigned.
- Project list with server-side search (name and description) and pagination.

**Tasks**
- Each task has a title, description, status (Todo / In Progress / Completed), priority (Low / Medium / High), issue type (Task / Bug / Story), assignee, due date, creator, and created/updated timestamps.
- Search (title and description), filters (status, priority, assignee) and pagination.
- A task can only be marked Completed once it has an assignee, a description, a priority and a due date. The API returns what is still missing (`missing_for_completion`), and the UI shows it next to the status control.

**Dashboard**
- Five statistics over the projects you can see: Total Projects, Active Projects (projects with at least one task not yet Completed), Total Tasks, Completed Tasks and Pending Tasks (Todo + In Progress).
- "My Tasks": tasks assigned to you or created by you across all projects, with search, filters and pagination.

**Pages and UX**
- Pages: Login, Register, Dashboard (`/`), Project Listing (`/projects`), Project Details (`/projects/:id`) and Task Details (`/tasks/:id`).
- Form validation on the client, mirrored by the API. Registration asks for the password twice.
- Loading states, empty states, error banners, success toasts and confirmation before deletes.
- Responsive layout with a projects sidebar on the left.
- Buttons for actions you are not allowed to take are hidden. The API tells the UI what you may do (`allowed_actions`).

## Quick start

There are two ways to run the app: with Docker (one command, nothing else to install), or locally for development. Both start from a copy of the repository:

```bash
git clone https://github.com/singh873/project-management-app.git
cd project-management-app
```

### Run with Docker

**Requirements:**
- Git.
- Docker with Docker Compose v2.24 or newer. On Windows and macOS, install Docker Desktop and start it ("Engine running"). Open a new terminal after installing, so the `docker` command is found.

From the `project-management-app` folder (the one that contains `docker-compose.yml`):

```bash
docker compose up --build
```

- The first build takes a few minutes. The app is ready when the log shows `Application startup complete`.
- That is the only command needed: no `.env` file has to be created first.
- **Default settings:** Compose reads them from `backend/.env.example`, so the app runs straight after cloning.
- **Admin account:** you can log in with `admin@example.com` / `change-me-admin-password`.
- **Beyond a local demo:** create `backend/.env` with your own `SECRET_KEY` and admin password. Its values override the example file.

| Service | Address |
|---|---|
| App (frontend) | http://localhost:5173 |
| API and Swagger | http://localhost:8000/docs |

**How the containers are set up:**
- **`backend`:**
  - Python 3.13 image.
  - Applies the migrations on start, then runs Uvicorn as a non-root user.
  - Stores the SQLite database in the `db-data` volume, so data survives restarts and rebuilds.
  - The frontend only starts once the backend passes its health check.
- **`frontend`:**
  - The React app is built with Node, then served by nginx.
  - nginx also forwards `/api` to the backend, so the browser talks to a single address and no CORS setup is needed.
- **Settings:**
  - Come from `backend/.env.example`, overridden by `backend/.env` when it exists.
  - Compose sets `DATABASE_URL` to the volume itself, so the same `.env` works both locally and in Docker.
  - `.env` and `*.db` files are never copied into the images.

**Useful commands:**

```bash
docker compose up --build -d     # run in the background
docker compose logs -f backend   # follow the API logs
docker compose down              # stop (data is kept)
docker compose down -v           # stop and delete the database volume
```

### Run locally

**Requirements:** Python 3.13 and Node.js 22.12+. These are the versions the project was developed and tested with.

### 1. Backend (http://localhost:8000)

```bash
cd backend
python -m venv .venv
# Windows:      .venv\Scripts\activate
# macOS/Linux:  source .venv/bin/activate
pip install -r requirements.txt

cp .env.example .env          # Windows: copy .env.example .env
# then set SECRET_KEY in .env (at least 32 characters)

uvicorn app.main:app --reload
```

On startup the server applies all database migrations (`alembic upgrade head`) and creates the admin account if `ADMIN_EMAIL` and `ADMIN_PASSWORD` are set. You do not need to run Alembic by hand.

To manage migrations yourself, run these from `backend/`:

```bash
alembic upgrade head                              # apply all migrations
alembic revision --autogenerate -m "describe it"  # after changing a model
```

### 2. Frontend (http://localhost:5173)

```bash
cd frontend
npm install
npm run dev
```

The frontend calls `http://localhost:8000/api` by default. To use another address, copy `frontend/.env.example` to `frontend/.env` and set `VITE_API_URL`.

Other scripts: `npm run build` (production build in `dist/`), `npm run preview` and `npm run lint`.

### 3. Tests

```bash
cd backend
python -m pytest -v
```

### 4. Try it

1. Open http://localhost:5173 and register two users (for example in two browser profiles).
2. As the first user, create a project and add the second user by email or ID.
3. Create tasks, assign them and move them through the statuses. To see a rule in action, try to complete a task that has no due date, or to delete a task that is In Progress.
4. Log in as the admin from your `.env` to see the superuser behaviour.

## Configuration

**Backend:** set these in `backend/.env`. Environment variables with the same name take priority. See [`backend/.env.example`](backend/.env.example).

| Variable | Default | Purpose |
|---|---|---|
| `SECRET_KEY` | *(required)* | Signs JWTs. At least 32 characters; the server will not start without it. |
| `DATABASE_URL` | `sqlite:///./app.db` | SQLAlchemy database URL |
| `ALGORITHM` | `HS256` | JWT signing algorithm |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | `60` | Token lifetime |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_NAME` | *(empty)*, *(empty)*, `Admin` | Optional admin account, created at startup if missing |
| `CORS_ORIGINS` | `http://localhost:5173` | Comma-separated origins allowed to call the API |
| `LOG_LEVEL` | `INFO` | Log level for the `app.*` loggers |

**Frontend:** see [`frontend/.env.example`](frontend/.env.example).

| Variable | Default | Purpose |
|---|---|---|
| `VITE_API_URL` | `http://localhost:8000/api` | Backend API base URL (read at dev-server start and at build time) |

`.env` files and `*.db` files are git-ignored.

## Architecture

```
project-management-app/
├── backend/
│   ├── app/
│   │   ├── main.py            # app setup: exception handlers, request logging, CORS, routers
│   │   ├── api/
│   │   │   ├── routes/        # endpoints with their logic and queries: auth, projects, tasks, dashboard
│   │   │   ├── helpers.py     # small shared queries: lookups that 404, search, filters, visible projects
│   │   │   ├── params.py      # shared query/path parameter types (paging, search, ids)
│   │   │   └── presenters.py  # model → response, adds allowed_actions and missing_for_completion
│   │   ├── pbac/              # authorization layer: engine.py, conditions.py, policies.json
│   │   ├── models/            # SQLAlchemy models
│   │   ├── schemas/           # Pydantic request/response schemas and validation
│   │   └── core/              # config, database, security (JWT, hashing), admin setup, exceptions, logging, migrations
│   ├── migrations/versions/   # Alembic migrations 0001 to 0006
│   ├── tests/                 # pytest: test_unit.py, test_api.py, conftest.py
│   ├── requirements.txt
│   └── Dockerfile             # Python image; runs migrations, then Uvicorn
├── frontend/
│   ├── Dockerfile             # Node build stage, then nginx
│   ├── nginx.conf             # serves the app, forwards /api to the backend
│   └── src/
│       ├── pages/             # one component per page
│       ├── components/        # layout, sidebar, forms, modal, toasts, status select
│       ├── utils/dates.js     # due-date and timestamp formatting
│       ├── style/             # shared theme (App.css) and page styles
│       └── api.js             # Axios client: adds the token, plain-text errors, expired sessions
├── docs/openapi.json          # API schema (Swagger/OpenAPI), importable into Postman
└── docker-compose.yml         # backend + frontend + database volume
```

### Backend layers

A request passes through these layers in order:

1. **Routes** (`app/api/routes`): each endpoint function holds its own logic and queries.
   - Input is validated by Pydantic schemas before the function runs.
   - The function gets a database session with `db: Session = Depends(get_db)` and the user with `Depends(get_current_user)`.
   - It applies the business rules, such as "an assignee must be a project member" or "removing a member unassigns their tasks", and shapes the response with a presenter.
   - A few small queries that several routes need live in `app/api/helpers.py`, for example "load a project or return 404" and "the projects this user can see".
   - There is no separate service or repository layer: at this size, each would only wrap a handful of queries, and keeping the logic next to the endpoint makes every request readable in one place.
2. **PBAC** (`app/pbac`): decides whether an action is allowed.
   - Routes never check ownership or membership themselves. Before acting on a resource, they call `authorize(user, action, resource)`.
   - Authorization therefore stays in one dedicated layer, separate from the business logic. See [Authorization (PBAC)](#authorization-pbac).
3. **Models** (`app/models`): SQLAlchemy models. The schema itself is owned by Alembic.

**Cross-cutting concerns**

- **Errors:**
  - Routes raise FastAPI's `HTTPException` with the matching status code, such as 400, 401 or 404.
  - The policy engine raises `AuthorizationError`, which a handler in `main.py` turns into a 403.
  - Both produce the same `{"detail": "..."}` body.
  - Validation errors become 422 with the field-level details.
  - Any unexpected exception is logged with its traceback and returned as a plain JSON 500, so no internals leak to the client.
- **Logging:** four loggers, all printed to the console:
  - `app.request`: one line per request with method, path, status and duration.
  - `app.auth`: registrations, failed logins and rejected tokens.
  - `app.pbac`: denied actions.
  - `app.error`: unexpected errors.
- **Configuration:** `pydantic-settings` reads environment variables and `backend/.env`. `SECRET_KEY` has no default on purpose.

### Data model

| Table | Columns |
|---|---|
| `users` | `id`, `name`, `email` (unique, case-insensitive), `hashed_password`, `role` (job-title label only), `created_at` |
| `projects` | `id`, `name`, `description`, `priority`, `due_date` (DATE), `owner_id` → users, `created_at`, `updated_at` |
| `project_members` | `project_id` → projects, `user_id` → users (composite primary key) |
| `tasks` | `id`, `title`, `description`, `issue_type`, `status`, `priority`, `due_date` (DATE), `project_id` → projects, `assignee_id` → users, `created_by` → users, `created_at`, `updated_at` |

- **Foreign keys:**
  - Deleting a project deletes its tasks and memberships.
  - At the database level, deleting a user also deletes the projects they own and the tasks they created, removes their memberships, and leaves tasks assigned to them unassigned. The API has no endpoint for deleting users.
  - SQLite only enforces foreign keys when `PRAGMA foreign_keys=ON` is set, so every connection sets it.
- **Database checks:** `CHECK` constraints keep `status`, `priority` and `issue_type` to the allowed values.
- **Indexes:** on the columns the lists filter by.

### Migrations

| Revision | Change |
|---|---|
| `0001_initial` | users, projects, project_members, tasks |
| `0002_add_user_role` | `users.role` |
| `0003_task_indexes_and_checks` | indexes and `CHECK` constraints on tasks |
| `0004_email_ci_and_issue_type` | case-insensitive unique email, `CHECK` on `tasks.issue_type` |
| `0005_due_date_as_date` | `tasks.due_date` from DATETIME to DATE, keeping existing values |
| `0006_project_priority_and_due_date` | `projects.priority` (with a `CHECK`, default Medium) and `projects.due_date` |

Migrations use Alembic's batch mode, because SQLite cannot alter columns in place.

A database created before Alembic was introduced has no migration history. At startup it is stamped with the revision that matches its schema and then upgraded.

### Frontend

- **Routing:** React Router. Every signed-in page renders inside `AppLayout`, which:
  - loads the current user, and sends you to `/login` without a valid session;
  - loads the shared project list for the sidebar.
- **Signed-in users:** visiting `/login` or `/register` sends you to `/`.
- **Expired sessions:** the Axios client adds the bearer token to every request. On any 401 it clears the session and redirects to `/login?expired=1`.
- **What you can see:** pages show or hide controls from the `allowed_actions` the API returns. The UI never re-implements permission rules. The server enforces them either way.

## Technology choices

| Choice | Why |
|---|---|
| **FastAPI** | Request and response validation comes from the same Pydantic schemas, and the OpenAPI/Swagger documentation is generated from them, so the docs cannot drift from the code. Dependency injection keeps authentication (`get_current_user`) and database sessions out of the route bodies. |
| **SQLAlchemy 2 + Alembic** | The ORM keeps queries readable and database-independent. Alembic gives a versioned history of the schema that upgrades existing databases in place, instead of recreating tables. |
| **SQLite** | Zero setup: the reviewer runs the app without installing or configuring a database server. Foreign keys and `CHECK` constraints are switched on, so it still enforces the data rules. Moving to PostgreSQL is mostly a `DATABASE_URL` change, because the code uses plain SQLAlchemy. |
| **JWT (PyJWT) + bcrypt (passlib)** | Stateless bearer tokens suit a separate frontend and API. bcrypt is a slow, salted hash built for passwords. |
| **PBAC with rules in JSON** | The rules are data: they can be read in one file, reviewed without reading code, and changed without touching the routes. The conditions they combine are plain Python functions, so the file cannot run arbitrary code. It is checked at startup, so a typo fails loudly instead of silently denying. |
| **React 19 + Vite** | React's component model fits a dashboard of reusable pieces (forms, modals, task cards, status select). Vite gives an instant dev server and a simple production build with no custom configuration. |
| **React Router + Axios** | Router: one URL per page, so project and task pages can be bookmarked and shared. Axios interceptors add the token to every request and handle expired sessions in one place. |
| **Plain CSS, one file per page** | No UI framework to learn or ship. Each page's styles are easy to find, and the bundle stays small. |
| **pytest + TestClient** | Tests call the real app, including its middleware, exception handlers and migrations, without starting a server. |

## Authorization (PBAC)

The project does not use role-based access control. There are no roles in any permission check, and the `role` column on users is only a job-title label. Instead, every decision goes through one function:

```python
authorize(user, action, resource)   # raises AuthorizationError (HTTP 403) when denied
is_allowed(user, action, resource)  # the same check, returning True/False
```

### How it works

- **[`policies.json`](backend/app/pbac/policies.json)** maps each action to an `allow_if` rule and a `deny_message`. A rule is either:
  - a condition name, or
  - `{"any": [...]}` / `{"all": [...]}` over other rules, nested as deeply as needed.
- **[`conditions.py`](backend/app/pbac/conditions.py)** defines the conditions. Each one is a small function that only reads facts and never decides access:
  - `authenticated`, `superuser`
  - `project_owner`, `project_member`
  - `task_creator`, `task_assignee`
  - `task_status_todo`, `task_has_assignee`, `task_details_complete`
- **[`engine.py`](backend/app/pbac/engine.py)** loads and validates the file at startup, so a typo in a condition name stops the app instead of silently denying. It then evaluates the rules. **Actions that are not listed are denied.**

Routes call `authorize()` as their first step on a resource. Neither the routes nor the frontend check ownership or membership themselves.

### Policies

| Action | Allowed when | Rule in `policies.json` |
|---|---|---|
| `project:create` | Any logged-in user | `authenticated` |
| `project:view` | The user is a member | `any: [superuser, project_member]` |
| `project:update` | The user is the owner | `any: [superuser, project_owner]` |
| `project:delete` | The user is the owner | `any: [superuser, project_owner]` |
| `project:add_member` / `project:remove_member` | The user is the owner | `any: [superuser, project_owner]` |
| `task:view` | The user is a project member | `any: [superuser, project_member]` |
| `task:create` | The user is a project member | `any: [superuser, project_member]` |
| `task:update` | The user created the task or is its assignee, and is still a member | `any: [superuser, all: [project_member, task_creator], all: [project_member, task_assignee]]` |
| `task:delete` | The user is the project owner **and** the task is in Todo | `any: [superuser, all: [project_owner, task_status_todo]]` |
| `task:complete` | The task has an assignee **and** title, description, priority and due date are filled in | `any: [superuser, all: [task_has_assignee, task_details_complete]]` |

How some of these rules play out:

- **Owners and other people's tasks:** the project owner cannot edit a task unless they created it or are assigned to it. The assignment's policy names exactly two people who may update a task.
- **When completion is checked:** `task:complete` is evaluated on the task as it would be after the change. One request can fill in the missing details and complete the task, but cannot complete it while clearing a required field.
- **Completing counts as updating:** a user must also pass `task:update` to complete a task.
- **Superusers:** emails listed under `"superusers"` in `policies.json` pass every rule, including the Todo-only delete and the completion requirements. This is how the admin account gets its access. It is a policy on the user's identity, not a role.

### Telling the UI what is allowed

Every project and task in an API response carries `allowed_actions`, for example `["task:update", "task:complete"]`. It is computed by the same engine, so the UI hides exactly what the API would refuse.

### Changing a policy

Edit `policies.json` and restart the server. For example, to let any project member delete Todo tasks, change the `task:delete` rule to:

```json
"allow_if": { "any": ["superuser", { "all": ["project_member", "task_status_todo"] }] }
```

A new kind of fact, such as "the project is archived", needs a new function in `conditions.py`. The policy file can then use it.

## API

The FastAPI server documents itself:

- **Swagger UI:** http://localhost:8000/docs, where you can try requests. Click **Authorize** and paste a token from `/api/auth/login`.
- **OpenAPI schema:** http://localhost:8000/openapi.json
- **ReDoc:** http://localhost:8000/redoc

The deployed API serves the same pages (see [Live demo](#live-demo)). The first request after a quiet period can take about a minute while the free instance wakes up.

- **Swagger UI:** https://project-management-app-qyz9.onrender.com/docs
- **OpenAPI schema:** https://project-management-app-qyz9.onrender.com/openapi.json
- **ReDoc:** https://project-management-app-qyz9.onrender.com/redoc

**Without running anything:**
- A copy of the schema is kept in the repository as [`docs/openapi.json`](docs/openapi.json).
- To try the API in Postman, choose **Import** and select that file. Postman builds a collection with every endpoint from it.
- After changing the API, regenerate the file from a running server: `curl http://localhost:8000/openapi.json -o docs/openapi.json`

### Conventions

- All endpoints are under `/api`. Everything except register and login needs `Authorization: Bearer <token>`.
- **Responses:**
  - A single item is returned as a JSON object.
  - A list is returned as `{"items": [...], "total": 42, "page": 1, "limit": 20, "pages": 3}`.
  - A delete returns `204 No Content`.
- **Errors** always have a `detail` message. A 422 also lists the fields:
  ```json
  {"detail": "password: Password must be at least 8 characters", "errors": [{"field": "password", "message": "Password must be at least 8 characters"}]}
  ```
- **Status codes:**

  | Code | Meaning |
  |---|---|
  | 200 | OK |
  | 201 | Created |
  | 204 | Deleted |
  | 400 | Business rule broken (e.g. duplicate email, assignee not a member) |
  | 401 | Missing, invalid, expired or logged-out token |
  | 403 | Denied by a policy |
  | 404 | Not found |
  | 422 | Invalid input |
  | 500 | Unexpected error |
- **Query parameters on lists:**
  - `page` (from 1) and `limit` (1–100, default 20).
  - `q`: case-insensitive search. `%` and `_` are matched literally.
  - Filters: `status`, `priority`, `assignee_id`, `project_id`, where the endpoint supports them.

### Endpoints

| Method | Path | Description |
|---|---|---|
| POST | `/api/auth/register` | Create an account (201) |
| POST | `/api/auth/login` | Get an access token |
| POST | `/api/auth/logout` | Revoke the current token |
| GET | `/api/auth/me` | The current user |
| GET | `/api/dashboard/stats` | The five dashboard statistics |
| GET | `/api/projects` | Projects you can view. `q`, `page`, `limit` |
| POST | `/api/projects` | Create a project (201) |
| GET / PUT / DELETE | `/api/projects/{id}` | View, update (partial) or delete a project |
| GET | `/api/projects/{id}/members` | List members |
| POST | `/api/projects/{id}/members` | Add a member: `{"email": "..."}` or `{"user_id": 3}` |
| DELETE | `/api/projects/{id}/members/{user_id}` | Remove a member (204) |
| GET | `/api/projects/{id}/tasks` | A project's tasks. `q`, `status`, `priority`, `assignee_id`, `page`, `limit` |
| POST | `/api/projects/{id}/tasks` | Create a task (201) |
| PUT / DELETE | `/api/projects/{id}/tasks/{task_id}` | Update (partial) or delete a task |
| GET | `/api/tasks/{task_id}` | One task |
| GET | `/api/tasks/my` | Tasks assigned to or created by you. `q`, `status`, `priority`, `project_id`, `page`, `limit` |

`POST /api/projects/{id}/members/{user_id}` is also still accepted, so that older clients keep working.

## Testing

```bash
cd backend
python -m pytest -v
```

The suite has 161 tests and takes about 25 seconds.

**Isolation from your data:** the tests never touch `backend/app.db`.
- `tests/conftest.py` points the app at a temporary SQLite file before the app is imported.
- The schema is built by running the real Alembic migrations, so the migrations are tested too.
- Every test starts from an empty database that holds only the admin account.
- The temporary database is deleted at the end.

**What is covered:**

- **`tests/test_unit.py`:** no HTTP or database.
  - All seven assignment policies, for owners, members, creators, assignees, outsiders and the superuser.
  - Unknown actions are denied, and invalid policy files fail to load.
  - `missing_for_completion` agrees with the completion policy.
  - Password hashing, token expiry, invalid and logged-out tokens, unique tokens.
  - Email normalization and search escaping.
- **`tests/test_api.py`:** through FastAPI's `TestClient`.
  - **Auth:** case-insensitive emails, duplicate email 400, validation 422, expired, invalid and revoked tokens 401.
  - **Projects:** CRUD, priority and due date, owner name and member/task counts, pagination and search.
  - **Members:** add by email or ID, remove.
  - **Tasks:** CRUD, search, filters, pagination, the `due_date` format in the API and in the database, the completion rule.
  - **Dashboard statistics.**
  - The OpenAPI schema, and the JSON 500 handler.

## Assumptions

Where the assignment left room for interpretation, these are the choices made:

**Permissions**
- **Anyone who is logged in can create a project.** The creator becomes its owner and its first member.
- **Only the owner manages members.** The owner cannot be removed from their own project.
- **An assignee must be a member of the project.** Removing a member unassigns their tasks in that project.
- **The project owner cannot edit other people's tasks.** The update policy names exactly two people, the creator and the assignee, and it is applied literally. Owners can still delete Todo tasks and manage the project.
- **Updating a task also requires still being a project member.** A creator or assignee who is removed from the project loses access to its tasks.
- **Completed tasks cannot be deleted**, because deleting is limited to tasks in Todo.
- **The admin account is a superuser.** It may view and manage every project and task, and is exempt from the Todo-only delete and the completion requirements.

**Task completion**
- **"All required task information"** means a title, a description, a priority and a due date. Together with the assignee, these are the details a task needs before it can be Completed.

**Dashboard**
- **The statistics** cover every project the user can view, not only the user's own tasks.
- **An active project** is one with at least one task that is not Completed. A project with no tasks is not active.
- **Pending tasks** are tasks in Todo or In Progress.

**Accounts and data**
- **Emails are case-insensitive** for registration, login and adding members.
- **A due date is a calendar day**, with no time or time zone.
- **Open registration.** There is no email verification, password reset or refresh token. A session lasts until its token expires (60 minutes by default) or the user logs out.

## Design decisions and trade-offs

- **The logout list is kept in memory.** Logging out adds the token to a list in the server process. That list is cleared when the server restarts, so a logged-out token works again after a restart until it expires (60 minutes by default). This also only works with one server process.
  - *Why:* it is simple and needs no extra infrastructure, and tokens are short-lived.
  - *For production:* store revoked token IDs (`jti`, already in every token) in Redis or a database table with a TTL, or use short-lived access tokens with refresh tokens.
- **The `/api/projects` query assumes `project:view` means membership.** The PBAC engine decides every project's visibility. As a performance shortcut, though, the SQL query first narrows the rows to projects the user is a member of (all projects for superusers), so the engine never checks the whole table.
  - *The catch:* if `project:view` is ever widened, for example to make some projects public, this filter in `visible_projects` (`app/api/helpers.py`) must be updated too. The code comments say so.
- **`/api/tasks/my` paginates in Python.** The engine decides each task's visibility before paging. The candidates are already limited in SQL to the user's own tasks, so the list stays small. Very large task lists would need the visibility rule in SQL as well.
- **Superusers are configured by email in `policies.json`.** The admin's extra access is a policy, not a role. A matching account is created from `ADMIN_EMAIL` / `ADMIN_PASSWORD`. Anyone who controls an account with a listed email has full access, so keep the list short.
- **The `role` field is only a label.** Users can pick a job title such as developer or designer at registration. No permission check reads it, which keeps the project free of RBAC.
- **SQLite.** It needs no setup and fits the assignment.
  - *Limits:* it allows one writer at a time. Its case-insensitive matching covers ASCII letters only, so `É` does not match `é` in search or email comparisons.
  - *Moving databases:* the code uses plain SQLAlchemy, so moving to PostgreSQL is mostly a `DATABASE_URL` change and a new database.
- **Docker falls back to the example settings.** So that `docker compose up --build` works with no setup, Compose reads `backend/.env.example` when there is no `backend/.env`. That file's `SECRET_KEY` and admin password are public, which is fine for a local demo. Any shared or deployed instance must set its own values in `backend/.env`.
- **Migrations run at startup.** It is convenient for a single instance. With several instances, run `alembic upgrade head` as a separate deploy step instead.