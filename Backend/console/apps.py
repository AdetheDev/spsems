from datetime import datetime, timedelta

from django.apps import AppConfig


def _console_notifications(me, now: datetime) -> list[dict]:
    from core.notifications import RECENT_WINDOW_DAYS, make_item

    from .models import ConsoleAccessRequest, SetupCode, SupportMessage, SupportRequest

    items: list[dict] = []
    is_lead = me.role == "team_lead"
    cutoff = now - timedelta(days=RECENT_WINDOW_DAYS)

    # 1. Message-level support notifications: every reply in a university support thread notifies
    # all related parties (leads, assigned teammate, and thread participants) except the sender.
    recent_replies = (
        SupportMessage.objects.select_related("request", "request__institution")
        .filter(sent_at__gte=cutoff)
        .exclude(author_id=me.user_id)
        .order_by("-sent_at")[:10]
    )
    for msg in recent_replies:
        req = msg.request
        items.append(
            make_item(
                id=f"support-msg:{msg.id}",
                kind="support",
                severity="warning" if req.status != SupportRequest.Status.SOLVED else "info",
                title=f"Support · {req.subject}",
                body=f"{msg.author_name} ({req.institution.short_name}): {msg.body}"[:180],
                href=f"/support/{req.id}",
                at=msg.sent_at,
            )
        )

    # 2. Active support requests from university project offices.
    tickets = (
        SupportRequest.objects.select_related("institution", "assigned_to")
        .exclude(status=SupportRequest.Status.SOLVED)
        .order_by("-opened_at")[:10]
    )
    for t in tickets:
        is_new = t.status == SupportRequest.Status.NEW
        assignee = t.assigned_to.name if t.assigned_to else "Unassigned"
        items.append(
            make_item(
                id=f"support:{t.id}:{t.status}",
                kind="support",
                severity="warning" if is_new else "info",
                title=f"{'New' if is_new else 'Open'} support: {t.subject}",
                body=f"{t.institution.short_name} · {assignee}",
                href=f"/support/{t.id}",
                at=t.opened_at,
            )
        )

    # 2. Pending team access requests & recently redeemed setup codes (leads only).
    if is_lead:
        for req in ConsoleAccessRequest.objects.filter(status=ConsoleAccessRequest.Status.WAITING).order_by(
            "-created_at"
        )[:6]:
            items.append(
                make_item(
                    id=f"console-access:{req.id}",
                    kind="access",
                    severity="warning",
                    title=f"Console access request from {req.name}",
                    body=f"{req.email} requested access to SPSEMS Console.",
                    href="/team",
                    at=req.created_at,
                )
            )

        redeemed = (
            SetupCode.objects.select_related("institution")
            .filter(used_at__isnull=False, used_at__gte=cutoff)
            .order_by("-used_at")[:5]
        )
        for code in redeemed:
            items.append(
                make_item(
                    id=f"setup-code:{code.id}:used",
                    kind="system",
                    severity="success",
                    title=f"{code.institution.short_name} redeemed setup code",
                    body=f"Code ending in {code.last_four} was activated.",
                    href="/setup-codes",
                    at=code.used_at or code.created_at,
                )
            )

    return items


class ConsoleConfig(AppConfig):
    name = "console"
    default_auto_field = "django.db.models.BigAutoField"

    def ready(self) -> None:
        from core.notifications import register_provider

        register_provider("console", _console_notifications)
