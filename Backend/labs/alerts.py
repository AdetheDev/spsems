"""
Alerts: a failed deploy, a site going down, a site coming back. Each is kept (the Overview and
project pages list them) and emailed to the people who asked for it:

- owners and admins, for every project; developers, for the projects they're on;
- whose alert setting covers the environment: "production" (the default) or "all".
"""

from django.conf import settings
from django.db.models import Q

from core.mail import send
from core.models import AuthUser

from .models import Alert, Environment, LabsMember, ProjectMember

PRODUCTION_ROLES = ("owner", "admin")


def recipients(project_id: str, environment_kind: str) -> list[str]:
    levels = ["all"] if environment_kind != "production" else ["all", "production"]
    on_project = ProjectMember.objects.filter(project_id=project_id).values("member_id")
    people = LabsMember.objects.filter(alerts__in=levels).filter(
        Q(role__in=PRODUCTION_ROLES) | Q(user_id__in=on_project)
    )
    return list(AuthUser.objects.filter(id__in=people.values("user_id")).values_list("email", flat=True))


def raise_alert(env: Environment, kind: str, title: str, detail: str = "") -> Alert:
    """Keeps the alert and emails it. `env` must have its project loaded."""
    alert = Alert.objects.create(
        project_id=env.project_id, environment=env, kind=kind, title=title, detail=detail
    )
    page = f"{settings.APP_URLS['labs']}/projects/{env.project_id}"
    body = f"{title}\n\n{detail}\n\nOpen the project in Legend Labs: {page}\n".replace("\n\n\n", "\n\n")
    body += "\nYou get this because of your alert setting on your Legend Labs account page.\n"
    emailed = send(recipients(env.project_id, env.kind), f"[Legend Labs] {title}", body)
    if emailed:
        Alert.objects.filter(id=alert.id).update(emailed=emailed)
    return alert


def deploy_failed(env: Environment, *, reported_by: str, link: str | None, log: str | None) -> Alert:
    lines = [f"{reported_by} reported a failed deploy to {env.project.name} {env.name}."]
    if link:
        lines.append(f"See it on the platform: {link}")
    if log:
        tail = "\n".join(log.splitlines()[-20:])
        lines.append(f"The end of the build log:\n\n{tail}")
    return raise_alert(
        env, "deploy_failed", f"{env.project.name} {env.name}: deploy failed", "\n\n".join(lines)
    )


def recent(project_id: str | None = None, limit: int = 10) -> list[dict]:
    rows = Alert.objects.select_related("project", "environment").order_by("-at", "-id")
    if project_id:
        rows = rows.filter(project_id=project_id)
    return [
        {
            "id": a.id,
            "at": a.at,
            "kind": a.kind,
            "title": a.title,
            "detail": a.detail,
            "projectId": a.project_id,
            "projectName": a.project.name,
            "environmentName": a.environment.name if a.environment else None,
            "emailed": a.emailed,
        }
        for a in rows[:limit]
    ]
