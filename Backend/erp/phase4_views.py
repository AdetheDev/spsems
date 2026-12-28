"""
Legend Labs ERP Phase 4 API views:
- Assets, Licenses & 30-Day Renewal Tracking (/labs/erp/assets)
- SLA Policies & Automated 30-Day Uptime Compliance Reports (/labs/erp/projects/<id>/sla)
- One-Click Teammate Offboarding Runbook (/labs/erp/offboarding — Owner only)
- Isolated Client Portal (token-authenticated /labs/erp/portal/<slug> for milestone sign-off,
  change request approval, invoice status, and live uptime SLA certificates)
"""

import hashlib
import hmac
import secrets
from datetime import date, timedelta
from typing import Annotated, Any, Literal

from django.db import transaction
from django.db.models import Count, Q
from django.http import HttpRequest, HttpResponse
from django.utils import timezone
from pydantic import BaseModel, ConfigDict, Field, StringConstraints, model_validator
from pydantic.alias_generators import to_camel

from core import ratelimit
from core.http import ApiError, methods, not_found, ok, parse_slug, parse_uuid, read_json
from core.members import audit
from core.models import AppSession, DeviceNotificationToken, Task
from labs.models import (
    Alert,
    Environment,
    LabsMember,
    Project,
    ProjectMember,
    TeamMember,
    UptimeCheck,
)
from labs.views import APP, require_member

from .models import (
    AssetLicense,
    ChangeRequest,
    Client,
    ClientPortalLink,
    Invoice,
    Milestone,
    SlaPolicy,
)
from .phase3_views import _effective_status
from .views import CurrencyCode

AssetKindCode = Literal["hardware", "software_seat", "domain", "ssl_cert", "api_key"]
BillingCycleCode = Literal["one_time", "monthly", "annual"]
AssetStatusCode = Literal["active", "reclaimed", "retired"]
SlaPriorityCode = Literal["urgent", "high", "normal", "low"]

ASSET_ROLES = ("owner", "admin", "finance")


def _token_hash(raw: str) -> str:
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()


def _client_ip(request: HttpRequest) -> str:
    xff = request.META.get("HTTP_X_FORWARDED_FOR")
    if xff:
        return xff.split(",")[0].strip()
    return request.META.get("REMOTE_ADDR") or "unknown"


def _compute_uptime_summary(project_ids: list[str], days: int = 30) -> dict[str, Any]:
    """Compute 30-day uptime percentage & incident list directly from labs_uptime_checks & labs_alerts."""
    if not project_ids:
        return {}
    since = timezone.now() - timedelta(days=days)
    envs = list(
        Environment.objects.filter(project_id__in=project_ids).order_by("project_id", "kind", "name")
    )
    env_ids = [e.id for e in envs]
    check_stats: dict[str, dict[str, int]] = {}
    if env_ids:
        for row in (
            UptimeCheck.objects.filter(environment_id__in=env_ids, at__gte=since)
            .values("environment_id")
            .annotate(total=Count("id"), up_count=Count("id", filter=Q(up=True)))
        ):
            check_stats[str(row["environment_id"])] = {
                "total": int(row["total"]),
                "up": int(row["up_count"]),
            }

    alerts_by_proj: dict[str, list[dict[str, Any]]] = {}
    for al in Alert.objects.filter(project_id__in=project_ids, at__gte=since).order_by("-at")[:40]:
        alerts_by_proj.setdefault(al.project_id, []).append(
            {
                "id": al.id,
                "kind": al.kind,
                "title": al.title,
                "at": al.at,
            }
        )

    policies_by_proj: dict[str, list[SlaPolicy]] = {}
    for pol in SlaPolicy.objects.filter(project_id__in=project_ids).order_by("priority"):
        policies_by_proj.setdefault(pol.project_id, []).append(pol)

    result: dict[str, Any] = {}
    for pid in project_ids:
        p_envs = [e for e in envs if e.project_id == pid]
        total_checks = 0
        up_checks = 0
        env_rows = []
        for e in p_envs:
            st = check_stats.get(e.id, {"total": 0, "up": 0})
            total_checks += st["total"]
            up_checks += st["up"]
            pct = round((st["up"] / st["total"]) * 100.0, 2) if st["total"] > 0 else None
            env_rows.append(
                {
                    "id": e.id,
                    "name": e.name,
                    "kind": e.kind,
                    "healthy": e.healthy,
                    "siteUp": e.site_up,
                    "uptimePct": pct,
                    "checksCount": st["total"],
                }
            )
        overall_pct = round((up_checks / total_checks) * 100.0, 2) if total_checks > 0 else None
        pols = policies_by_proj.get(pid, [])
        target_bps = max((p.uptime_target_bps for p in pols), default=9990)
        target_pct = round(target_bps / 100.0, 2)
        if overall_pct is None:
            verdict = "no_data"
        elif overall_pct >= target_pct:
            verdict = "passing"
        else:
            verdict = "breached"
        result[pid] = {
            "windowDays": days,
            "uptimePct": overall_pct,
            "targetPct": target_pct,
            "verdict": verdict,
            "checksCount": total_checks,
            "environments": env_rows,
            "incidents": alerts_by_proj.get(pid, [])[:10],
            "policies": [
                {
                    "id": str(pol.id),
                    "priority": pol.priority,
                    "firstResponseMinutes": pol.first_response_minutes,
                    "resolutionMinutes": pol.resolution_minutes,
                    "uptimeTargetBps": pol.uptime_target_bps,
                }
                for pol in pols
            ],
        }
    return result


# ---- Assets, Licenses & 30-Day Renewals ---------------------------------------------------------


class AssetBody(BaseModel):
    kind: AssetKindCode = "software_seat"
    name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=160)]
    vendor: Annotated[str, StringConstraints(strip_whitespace=True, max_length=120)] = ""
    identifier: Annotated[str, StringConstraints(strip_whitespace=True, max_length=120)] = ""
    assigned_member_id: str | None = None
    project_id: Annotated[str, StringConstraints(strip_whitespace=True, max_length=63)] | None = None
    currency: CurrencyCode = "USD"
    cost_minor: Annotated[int, Field(ge=0, le=10**14)] = 0
    billing_cycle: BillingCycleCode = "monthly"
    renewal_date: date | None = None
    status: AssetStatusCode = "active"
    notes: Annotated[str, StringConstraints(strip_whitespace=True, max_length=1000)] = ""

    model_config = ConfigDict(alias_generator=to_camel)


@methods("GET", "POST")
def assets_view(request: HttpRequest) -> HttpResponse:
    me = require_member(request, *ASSET_ROLES)

    if request.method == "POST":
        ratelimit.hit("erp:asset:write", me.user_id, limit=60, window_seconds=15 * 60)
        body = read_json(request, AssetBody)
        member = None
        if body.assigned_member_id:
            member = LabsMember.objects.filter(user_id=parse_uuid(body.assigned_member_id)).first()
            if member is None:
                raise ApiError(400, "invalid_input", "Assigned teammate doesn't exist.")
        project = None
        if body.project_id:
            project = Project.objects.filter(id=parse_slug(body.project_id)).first()
            if project is None:
                raise not_found("That project")

        row = AssetLicense.objects.create(
            kind=body.kind,
            name=body.name,
            vendor=body.vendor,
            identifier=body.identifier,
            assigned_member=member,
            project=project,
            currency=body.currency,
            cost_minor=body.cost_minor,
            billing_cycle=body.billing_cycle,
            renewal_date=body.renewal_date,
            status=body.status,
            notes=body.notes,
        )
        audit(APP, me, f"Added asset/license {row.name}")
        return ok({"id": str(row.id)}, status=201)

    today = timezone.localdate()
    soon_cutoff = today + timedelta(days=30)
    rows = list(
        AssetLicense.objects.select_related("assigned_member", "project").order_by(
            "renewal_date", "name"
        )
    )

    expiring_soon = 0
    expired_count = 0
    monthly_by_cur: dict[str, int] = {}
    out_rows = []
    for a in rows:
        days_left = (a.renewal_date - today).days if a.renewal_date else None
        renew_state = "none"
        if a.status == AssetLicense.Status.ACTIVE and a.renewal_date:
            if a.renewal_date < today:
                renew_state = "expired"
                expired_count += 1
            elif a.renewal_date <= soon_cutoff:
                renew_state = "soon"
                expiring_soon += 1
            else:
                renew_state = "ok"
        if a.status == AssetLicense.Status.ACTIVE and a.cost_minor > 0:
            if a.billing_cycle == AssetLicense.BillingCycle.MONTHLY:
                monthly_by_cur[a.currency] = monthly_by_cur.get(a.currency, 0) + int(a.cost_minor)
            elif a.billing_cycle == AssetLicense.BillingCycle.ANNUAL:
                monthly_by_cur[a.currency] = monthly_by_cur.get(a.currency, 0) + round(
                    int(a.cost_minor) / 12.0
                )

        out_rows.append(
            {
                "id": str(a.id),
                "kind": a.kind,
                "name": a.name,
                "vendor": a.vendor,
                "identifier": a.identifier,
                "assignedMemberId": str(a.assigned_member_id) if a.assigned_member_id else None,
                "assignedMemberName": a.assigned_member.name if a.assigned_member else None,
                "projectId": a.project_id,
                "projectName": a.project.name if a.project else None,
                "currency": a.currency,
                "costMinor": int(a.cost_minor),
                "billingCycle": a.billing_cycle,
                "renewalDate": a.renewal_date.isoformat() if a.renewal_date else None,
                "daysUntilRenewal": days_left,
                "renewalState": renew_state,
                "status": a.status,
                "notes": a.notes,
            }
        )

    members = [
        {"id": str(uid), "name": name}
        for uid, name in LabsMember.objects.order_by("name").values_list("user_id", "name")
    ]
    projects = [{"id": p.id, "name": p.name} for p in Project.objects.order_by("name")]
    return ok(
        {
            "canDelete": me.role in ("owner", "admin"),
            "assets": out_rows,
            "summary": {
                "total": len(rows),
                "active": sum(1 for a in rows if a.status == AssetLicense.Status.ACTIVE),
                "expiringSoon": expiring_soon,
                "expired": expired_count,
                "monthlyEquivalentByCurrency": monthly_by_cur,
            },
            "members": members,
            "projects": projects,
        }
    )


@methods("POST")
def update_asset(request: HttpRequest, asset_id: str) -> HttpResponse:
    me = require_member(request, *ASSET_ROLES)
    row = AssetLicense.objects.filter(id=parse_uuid(asset_id)).first()
    if row is None:
        raise not_found("That asset")
    body = read_json(request, AssetBody)
    member = None
    if body.assigned_member_id:
        member = LabsMember.objects.filter(user_id=parse_uuid(body.assigned_member_id)).first()
        if member is None:
            raise ApiError(400, "invalid_input", "Assigned teammate doesn't exist.")
    project = None
    if body.project_id:
        project = Project.objects.filter(id=parse_slug(body.project_id)).first()

    AssetLicense.objects.filter(id=row.id).update(
        kind=body.kind,
        name=body.name,
        vendor=body.vendor,
        identifier=body.identifier,
        assigned_member=member,
        project=project,
        currency=body.currency,
        cost_minor=body.cost_minor,
        billing_cycle=body.billing_cycle,
        renewal_date=body.renewal_date,
        status=body.status,
        notes=body.notes,
        updated_at=timezone.now(),
    )
    audit(APP, me, f"Updated asset/license {body.name} ({body.status})")
    return ok({"ok": True})


@methods("POST")
def remove_asset(request: HttpRequest, asset_id: str) -> HttpResponse:
    me = require_member(request, "owner", "admin")
    row = AssetLicense.objects.filter(id=parse_uuid(asset_id)).first()
    if row is None:
        raise not_found("That asset")
    name = row.name
    row.delete()
    audit(APP, me, f"Removed asset/license {name}")
    return ok({"ok": True})


# ---- SLA Policies & Uptime Compliance -----------------------------------------------------------


class SlaPolicyBody(BaseModel):
    priority: SlaPriorityCode = "high"
    first_response_minutes: Annotated[int, Field(ge=5, le=10080)] = 60
    resolution_minutes: Annotated[int, Field(ge=5, le=43200)] = 240
    uptime_target_bps: Annotated[int, Field(ge=5000, le=10000)] = 9990

    model_config = ConfigDict(alias_generator=to_camel)

    @model_validator(mode="after")
    def _order(self):
        if self.resolution_minutes < self.first_response_minutes:
            raise ValueError("Resolution target can't be shorter than first response target.")
        return self


@methods("GET", "POST")
def project_sla_view(request: HttpRequest, project_id: str) -> HttpResponse:
    slug = parse_slug(project_id)
    proj = Project.objects.filter(id=slug).first()
    if proj is None:
        raise not_found("That project")

    if request.method == "POST":
        me = require_member(request, "owner", "admin")
        body = read_json(request, SlaPolicyBody)
        pol, _ = SlaPolicy.objects.update_or_create(
            project=proj,
            priority=body.priority,
            defaults={
                "first_response_minutes": body.first_response_minutes,
                "resolution_minutes": body.resolution_minutes,
                "uptime_target_bps": body.uptime_target_bps,
                "updated_at": timezone.now(),
            },
        )
        audit(APP, me, f"Saved {body.priority} SLA policy for {proj.name}")
        return ok({"id": str(pol.id)}, status=200)

    require_member(request)
    summary = _compute_uptime_summary([proj.id], days=30).get(proj.id, {})
    return ok({"projectId": proj.id, "projectName": proj.name, **summary})


@methods("POST")
def remove_sla_policy(request: HttpRequest, policy_id: str) -> HttpResponse:
    me = require_member(request, "owner", "admin")
    pol = SlaPolicy.objects.select_related("project").filter(id=parse_uuid(policy_id)).first()
    if pol is None:
        raise not_found("That SLA policy")
    pname, pri = pol.project.name, pol.priority
    pol.delete()
    audit(APP, me, f"Removed {pri} SLA policy from {pname}")
    return ok({"ok": True})


# ---- One-Click Teammate Offboarding Runbook (Owner Only) ----------------------------------------


class OffboardBody(BaseModel):
    reassign_to_id: str | None = None
    reclaim_assets: bool = True

    model_config = ConfigDict(alias_generator=to_camel)


@methods("GET")
def offboarding_view(request: HttpRequest) -> HttpResponse:
    me = require_member(request, "owner")
    members = list(LabsMember.objects.order_by("name"))
    member_ids = [m.user_id for m in members]

    sessions_by_user = dict(
        AppSession.objects.filter(app=APP, user_id__in=member_ids)
        .values_list("user_id")
        .annotate(c=Count("id"))
    )
    tokens_by_user = dict(
        DeviceNotificationToken.objects.filter(app=APP, user_id__in=member_ids)
        .values_list("user_id")
        .annotate(c=Count("id"))
    )
    tasks_by_user = dict(
        Task.objects.filter(app=APP, assignee_id__in=member_ids)
        .exclude(status="done")
        .values_list("assignee_id")
        .annotate(c=Count("id"))
    )
    projects_by_user = dict(
        ProjectMember.objects.filter(member_id__in=member_ids)
        .values_list("member_id")
        .annotate(c=Count("id"))
    )
    assets_by_user: dict[str, list[dict[str, str]]] = {}
    for a in AssetLicense.objects.filter(
        assigned_member_id__in=member_ids, status=AssetLicense.Status.ACTIVE
    ):
        assets_by_user.setdefault(str(a.assigned_member_id), []).append(
            {"id": str(a.id), "name": a.name, "kind": a.kind, "vendor": a.vendor}
        )

    owner_count = sum(1 for m in members if m.role == LabsMember.Role.OWNER)
    rows = []
    for m in members:
        uid = str(m.user_id)
        is_you = uid == me.user_id
        is_last_owner = m.role == LabsMember.Role.OWNER and owner_count <= 1
        rows.append(
            {
                "id": uid,
                "name": m.name,
                "role": m.role,
                "isYou": is_you,
                "canOffboard": not is_you and not is_last_owner,
                "activeSessions": int(sessions_by_user.get(m.user_id, 0)),
                "deviceTokens": int(tokens_by_user.get(m.user_id, 0)),
                "openTasks": int(tasks_by_user.get(m.user_id, 0)),
                "projectCount": int(projects_by_user.get(m.user_id, 0)),
                "activeAssets": assets_by_user.get(uid, []),
            }
        )

    return ok({"members": rows})


@methods("POST")
def execute_offboarding(request: HttpRequest, member_id: str) -> HttpResponse:
    me = require_member(request, "owner")
    target_uid = parse_uuid(member_id)
    if str(target_uid) == me.user_id:
        raise ApiError(400, "invalid_input", "You cannot offboard your own account.")

    target = LabsMember.objects.filter(user_id=target_uid).first()
    if target is None:
        raise not_found("That teammate")
    if (
        target.role == LabsMember.Role.OWNER
        and LabsMember.objects.filter(role=LabsMember.Role.OWNER).count() <= 1
    ):
        raise ApiError(400, "last_owner", "Legend Labs must keep at least one owner.")

    body = read_json(request, OffboardBody)
    replacement = None
    if body.reassign_to_id:
        rep_uid = parse_uuid(body.reassign_to_id)
        if rep_uid == target_uid:
            raise ApiError(400, "invalid_input", "Pick a different teammate to receive tasks.")
        replacement = LabsMember.objects.filter(user_id=rep_uid).first()
        if replacement is None:
            raise ApiError(400, "invalid_input", "Replacement teammate doesn't exist.")

    t_name = target.name
    with transaction.atomic():
        sessions_revoked, _ = AppSession.objects.filter(app=APP, user_id=target_uid).delete()
        tokens_revoked, _ = DeviceNotificationToken.objects.filter(app=APP, user_id=target_uid).delete()
        tasks_reassigned = 0
        if replacement:
            tasks_reassigned = (
                Task.objects.filter(app=APP, assignee_id=target_uid)
                .exclude(status="done")
                .update(
                    assignee_id=replacement.user_id,
                    assignee_name=replacement.name,
                    updated_at=timezone.now(),
                )
            )
        assets_reclaimed = 0
        if body.reclaim_assets:
            assets_reclaimed = AssetLicense.objects.filter(
                assigned_member_id=target_uid, status=AssetLicense.Status.ACTIVE
            ).update(
                assigned_member=None,
                status=AssetLicense.Status.RECLAIMED,
                updated_at=timezone.now(),
            )
        TeamMember.objects.filter(member_id=target_uid).delete()
        ProjectMember.objects.filter(member_id=target_uid).delete()
        target.delete()

    audit(
        APP,
        me,
        f"Offboarded {t_name}: revoked {sessions_revoked} sessions, {tokens_revoked} device tokens, "
        f"reassigned {tasks_reassigned} tasks, reclaimed {assets_reclaimed} assets",
    )
    return ok(
        {
            "ok": True,
            "name": t_name,
            "sessionsRevoked": sessions_revoked,
            "tokensRevoked": tokens_revoked,
            "tasksReassigned": tasks_reassigned,
            "assetsReclaimed": assets_reclaimed,
        }
    )


# ---- Client Portal Links (Owner/Admin Management) & Isolated Client Portal API ------------------


class PortalLinkCreateBody(BaseModel):
    label: Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=120)] = (
        "Client Portal Link"
    )
    expires_in_days: Annotated[int, Field(ge=1, le=365)] | None = 90

    model_config = ConfigDict(alias_generator=to_camel)


@methods("GET", "POST")
def client_portal_links_view(request: HttpRequest, client_id: str) -> HttpResponse:
    me = require_member(request, "owner", "admin")
    client = Client.objects.filter(id=parse_uuid(client_id)).first()
    if client is None:
        raise not_found("That client")

    if request.method == "POST":
        ratelimit.hit("erp:portal:create", me.user_id, limit=30, window_seconds=15 * 60)
        body = read_json(request, PortalLinkCreateBody)
        raw_token = secrets.token_urlsafe(32)
        expires_at = (
            timezone.now() + timedelta(days=body.expires_in_days) if body.expires_in_days else None
        )
        link = ClientPortalLink.objects.create(
            client=client,
            label=body.label,
            token_hash=_token_hash(raw_token),
            expires_at=expires_at,
            created_by_name=me.name,
        )
        audit(APP, me, f'Issued client portal link "{link.label}" for {client.name}')
        return ok(
            {
                "id": str(link.id),
                "slug": client.slug,
                "token": raw_token,
                "path": f"/client/{client.slug}?token={raw_token}",
                "expiresAt": link.expires_at,
            },
            status=201,
        )

    links = list(ClientPortalLink.objects.filter(client=client).order_by("-created_at")[:20])
    return ok(
        {
            "slug": client.slug,
            "links": [
                {
                    "id": str(lk.id),
                    "label": lk.label,
                    "expiresAt": lk.expires_at,
                    "lastAccessedAt": lk.last_accessed_at,
                    "revokedAt": lk.revoked_at,
                    "createdByName": lk.created_by_name,
                    "createdAt": lk.created_at,
                    "active": lk.revoked_at is None
                    and (lk.expires_at is None or lk.expires_at > timezone.now()),
                }
                for lk in links
            ],
        }
    )


@methods("POST")
def revoke_portal_link(request: HttpRequest, link_id: str) -> HttpResponse:
    me = require_member(request, "owner", "admin")
    lk = ClientPortalLink.objects.select_related("client").filter(id=parse_uuid(link_id)).first()
    if lk is None:
        raise not_found("That portal link")
    ClientPortalLink.objects.filter(id=lk.id).update(revoked_at=timezone.now())
    audit(APP, me, f'Revoked client portal link "{lk.label}" for {lk.client.name}')
    return ok({"ok": True})


def _authenticate_portal(request: HttpRequest, slug: str) -> tuple[Client, ClientPortalLink]:
    ip = _client_ip(request)
    ratelimit.hit("erp:portal:access", f"{ip}:{slug}", limit=120, window_seconds=5 * 60)
    raw = (
        request.headers.get("X-Client-Portal-Token")
        or request.GET.get("token")
        or ""
    ).strip()
    if not raw or len(raw) < 20:
        raise ApiError(401, "invalid_portal_token", "A valid client portal link is required.")
    digest = _token_hash(raw)
    client = Client.objects.filter(slug=parse_slug(slug)).first()
    if client is None:
        raise ApiError(401, "invalid_portal_token", "This client portal link is invalid or expired.")

    now = timezone.now()
    candidates = list(ClientPortalLink.objects.filter(client=client, revoked_at__isnull=True))
    matched = None
    for lk in candidates:
        if hmac.compare_digest(lk.token_hash, digest):
            if lk.expires_at is None or lk.expires_at > now:
                matched = lk
            break
    if matched is None:
        raise ApiError(401, "invalid_portal_token", "This client portal link is invalid or expired.")

    ClientPortalLink.objects.filter(id=matched.id).update(last_accessed_at=now)
    return client, matched


@methods("GET")
def client_portal_view(request: HttpRequest, slug: str) -> HttpResponse:
    """Strictly isolated external Client Portal payload (zero internal Legend Labs data)."""
    client, link = _authenticate_portal(request, slug)
    today = timezone.localdate()

    projects = list(Project.objects.filter(client=client).order_by("name"))
    proj_ids = [p.id for p in projects]
    uptime_map = _compute_uptime_summary(proj_ids, days=30)

    milestones = [
        {
            "id": str(m.id),
            "projectId": m.project_id,
            "projectName": m.project.name,
            "title": m.title,
            "description": m.description,
            "dueDate": m.due_date.isoformat() if m.due_date else None,
            "status": m.status,
            "approvedByName": m.approved_by_name,
            "approvedAt": m.approved_at,
            "canSignOff": m.status in (Milestone.Status.IN_PROGRESS, Milestone.Status.CLIENT_REVIEW),
        }
        for m in Milestone.objects.select_related("project")
        .filter(project_id__in=proj_ids)
        .order_by("due_date", "position")
    ]

    change_requests = [
        {
            "id": str(cr.id),
            "projectId": cr.project_id,
            "projectName": cr.project.name,
            "title": cr.title,
            "scopeSummary": cr.scope_summary,
            "extraHours": float(cr.extra_hours),
            "amountMinor": int(cr.amount_minor),
            "currency": cr.currency,
            "timelineDaysDelta": cr.timeline_days_delta,
            "status": cr.status,
            "decidedByName": cr.decided_by_name,
            "decidedAt": cr.decided_at,
            "canDecide": cr.status == ChangeRequest.Status.SENT,
        }
        for cr in ChangeRequest.objects.select_related("project")
        .filter(project_id__in=proj_ids)
        .exclude(status=ChangeRequest.Status.DRAFT)
        .order_by("-created_at")
    ]

    invoices = [
        {
            "id": str(inv.id),
            "invoiceNumber": inv.invoice_number,
            "projectName": inv.project.name if inv.project else None,
            "currency": inv.currency,
            "issueDate": inv.issue_date.isoformat(),
            "dueDate": inv.due_date.isoformat(),
            "totalMinor": int(inv.total_minor),
            "paidMinor": int(inv.paid_minor),
            "balanceMinor": max(0, int(inv.total_minor) - int(inv.paid_minor)),
            "status": _effective_status(inv, today),
            "notes": inv.notes,
            "lines": [
                {
                    "description": ln.description,
                    "quantity": float(ln.quantity),
                    "amountMinor": int(ln.amount_minor),
                }
                for ln in inv.lines.all().order_by("position", "id")
            ],
        }
        for inv in Invoice.objects.select_related("project")
        .prefetch_related("lines")
        .filter(client=client)
        .exclude(status__in=[Invoice.Status.DRAFT, Invoice.Status.VOID])
        .order_by("-issue_date")
    ]

    return ok(
        {
            "portalLabel": link.label,
            "client": {
                "name": client.name,
                "slug": client.slug,
                "status": client.status,
                "currency": client.currency,
            },
            "projects": [
                {
                    "id": p.id,
                    "name": p.name,
                    "summary": p.summary,
                    "stage": p.stage,
                    "targetLaunchDate": p.target_launch_date.isoformat() if p.target_launch_date else None,
                    "sla": uptime_map.get(p.id),
                }
                for p in projects
            ],
            "milestones": milestones,
            "changeRequests": change_requests,
            "invoices": invoices,
        }
    )


class PortalSignOffBody(BaseModel):
    signer_name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=120)]

    model_config = ConfigDict(alias_generator=to_camel)


class PortalChangeDecisionBody(BaseModel):
    signer_name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=120)]
    outcome: Literal["approved", "declined"]

    model_config = ConfigDict(alias_generator=to_camel)


@methods("POST")
def portal_approve_milestone(request: HttpRequest, slug: str, milestone_id: str) -> HttpResponse:
    client, _ = _authenticate_portal(request, slug)
    body = read_json(request, PortalSignOffBody)
    ms = (
        Milestone.objects.select_related("project")
        .filter(id=parse_uuid(milestone_id), project__client=client)
        .first()
    )
    if ms is None:
        raise not_found("That milestone")
    if ms.status not in (Milestone.Status.IN_PROGRESS, Milestone.Status.CLIENT_REVIEW):
        raise ApiError(400, "invalid_input", "This milestone is not awaiting client sign-off.")
    Milestone.objects.filter(id=ms.id).update(
        status=Milestone.Status.APPROVED,
        approved_by_name=f"{body.signer_name} (Client)",
        approved_at=timezone.now(),
        updated_at=timezone.now(),
    )
    return ok({"ok": True, "status": "approved"})


@methods("POST")
def portal_decide_change_request(request: HttpRequest, slug: str, cr_id: str) -> HttpResponse:
    client, _ = _authenticate_portal(request, slug)
    body = read_json(request, PortalChangeDecisionBody)
    cr = (
        ChangeRequest.objects.select_related("project")
        .filter(id=parse_uuid(cr_id), project__client=client)
        .first()
    )
    if cr is None:
        raise not_found("That change request")
    if cr.status != ChangeRequest.Status.SENT:
        raise ApiError(400, "invalid_input", "This change request is no longer awaiting a decision.")
    ChangeRequest.objects.filter(id=cr.id).update(
        status=body.outcome,
        decided_by_name=f"{body.signer_name} (Client)",
        decided_at=timezone.now(),
        updated_at=timezone.now(),
    )
    return ok({"ok": True, "status": body.outcome})
