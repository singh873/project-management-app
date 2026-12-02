"""Facts about a request that policies.json can combine into rules.

Every condition receives the user, the context (ctx.project and ctx.task, either may be None)
and the loaded policy config, and returns True or False. Conditions only read data: they never
decide who is allowed to do what. That decision lives in policies.json.
"""


def authenticated(user, ctx, config):
    return user is not None


def superuser(user, ctx, config):
    """The user is listed in policies.json "superusers"."""
    return user.email.lower() in {email.lower() for email in config.get("superusers", [])}


def project_owner(user, ctx, config):
    return ctx.project is not None and ctx.project.owner_id == user.id


def project_member(user, ctx, config):
    return ctx.project is not None and any(m.id == user.id for m in ctx.project.members)


def task_creator(user, ctx, config):
    return ctx.task is not None and ctx.task.created_by == user.id


def task_assignee(user, ctx, config):
    return ctx.task is not None and ctx.task.assignee_id == user.id


def task_status_todo(user, ctx, config):
    return ctx.task is not None and ctx.task.status == "Todo"


def task_has_assignee(user, ctx, config):
    return ctx.task is not None and ctx.task.assignee_id is not None


def _filled(value):
    return value is not None and (not isinstance(value, str) or value.strip() != "")


# Details a task needs before it can be Completed, as (field, name shown to users)
REQUIRED_DETAILS = (("title", "title"), ("description", "description"), ("priority", "priority"), ("due_date", "due date"))


def missing_for_completion(task) -> list:
    """What a task still needs before it can be Completed. Empty when nothing is missing.
    The task:complete policy uses the same checks (task_has_assignee + task_details_complete)."""
    missing = [] if task.assignee_id is not None else ["assignee"]
    return missing + [name for field, name in REQUIRED_DETAILS if not _filled(getattr(task, field))]


def task_details_complete(user, ctx, config):
    """Title, description, priority and due date are all filled in."""
    task = ctx.task
    return task is not None and all(_filled(getattr(task, field)) for field, _ in REQUIRED_DETAILS)


CONDITIONS = {
    fn.__name__: fn
    for fn in (
        authenticated, superuser, project_owner, project_member, task_creator,
        task_assignee, task_status_todo, task_has_assignee, task_details_complete,
    )
}
