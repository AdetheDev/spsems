from datetime import datetime, timedelta

from django.apps import AppConfig


def _labs_notifications(me, now: datetime) -> list[dict]:
    from core.notifications import RECENT_WINDOW_DAYS, make_item

    from .models import AccessRequest, Alert, Deploy, ProjectMember

    items: list[dict] = []
    is_admin = me.role in ("owner", "admin")
    cutoff = now - timedelta(days=RECENT_WINDOW_DAYS)

    allowed_projects: set[str] | None = None
    if not is_admin:
        allowed_projects = set(
            ProjectMember.objects.filter(member_id=me.user_id).values_list("project_id", flat=True)
        )

    # 1. Live infrastructure alerts (deploy failed, site down, site recovered).
    alert_qs = Alert.objects.select_related("project", "environment").filter(at__gte=cutoff).order_by("-at")
    if allowed_projects is not None:
        alert_qs = alert_qs.filter(project_id__in=allowed_projects)
    for a in alert_qs[:10]:
        severity = "success" if a.kind == Alert.Kind.SITE_UP else "error"
        items.append(
            make_item(
                id=f"alert:{a.id}",
                kind="alert",
                severity=severity,
                title=a.title,
                body=(a.detail.splitlines()[0] if a.detail else f"{a.project.name} alert")[:160],
                href=f"/projects/{a.project_id}",
                at=a.at,
            )
        )

    # 2. Recent automatic deploys synced from Vercel or GitHub Actions.
    deploy_qs = (
        Deploy.objects.select_related("environment", "environment__project")
        .filter(source__in=[Deploy.Source.VERCEL, Deploy.Source.GITHUB], at__gte=cutoff)
        .order_by("-at")
    )
    if allowed_projects is not None:
        deploy_qs = deploy_qs.filter(environment__project_id__in=allowed_projects)
    for d in deploy_qs[:8]:
        ok_result = d.result == Deploy.Result.SUCCEEDED
        source_label = "Vercel" if d.source == Deploy.Source.VERCEL else "GitHub Actions"
        env = d.environment
        items.append(
            make_item(
                id=f"deploy:{d.id}",
                kind="deploy",
                severity="success" if ok_result else "error",
                title=f"{env.project.name} {env.name}: deploy {'succeeded' if ok_result else 'failed'}",
                body=f"Synced from {source_label} ({d.by_name}).",
                href=f"/environments#{env.id}",
                at=d.at,
            )
        )

    # 3. Pending access requests (owners & admins only).
    if is_admin:
        for req in AccessRequest.objects.filter(status=AccessRequest.Status.WAITING).order_by("-created_at")[
            :6
        ]:
            items.append(
                make_item(
                    id=f"labs-access:{req.id}",
                    kind="access",
                    severity="warning",
                    title=f"Access request from {req.name}",
                    body=f"{req.email} requested {req.requested_role.capitalize()} access to Legend Labs.",
                    href="/access-requests",
                    at=req.created_at,
                )
            )

    return items


class LabsConfig(AppConfig):
    name = "labs"
    default_auto_field = "django.db.models.BigAutoField"

    def ready(self) -> None:
        from core.notifications import register_provider

        register_provider("labs", _labs_notifications)
