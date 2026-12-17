"""
Emails about access requests, sent the moment something happens:

- someone asks for access: everyone who can decide (Labs owners and admins, console team leads);
- a request is decided: the person who asked, with a link to sign in when approved.
"""

from django.conf import settings

from .mail import send
from .models import AuthUser

APP_NAME = {"labs": "Legend Labs", "console": "the SPSEMS console"}
TITLE = {"labs": "Legend Labs", "console": "SPSEMS Console"}
# Where requests are decided in each app.
REQUESTS_PAGE = {"labs": "/access-requests", "console": "/team"}


def _deciders(app: str) -> list[str]:
    if app == "labs":
        from labs.models import LabsMember

        ids = LabsMember.objects.filter(role__in=("owner", "admin")).values("user_id")
    else:
        from console.models import ConsoleMember

        ids = ConsoleMember.objects.filter(role="team_lead").values("user_id")
    return list(AuthUser.objects.filter(id__in=ids).values_list("email", flat=True))


def request_received(app: str, *, name: str, email: str, role_label: str | None = None) -> int:
    asked_for = f"{role_label} access" if role_label else "access"
    who = name if name == email else f"{name} ({email})"
    page = f"{settings.APP_URLS[app]}{REQUESTS_PAGE[app]}"
    body = (
        f"{who} asked for {asked_for} to {APP_NAME[app]}.\n\n"
        f"Approve or decline it here: {page}\n\n"
        "They'll get an email as soon as you decide.\n"
    )
    return send(_deciders(app), f"[{TITLE[app]}] {name} asked for {asked_for}", body)


def request_decided(app: str, *, email: str, name: str, approved: bool, role_label: str | None = None) -> int:
    url = settings.APP_URLS[app]
    if approved:
        as_role = f" as {role_label}" if role_label else ""
        subject = f"[{TITLE[app]}] You're in: your access request was approved"
        body = (
            f"Hi {name},\n\n"
            f"Your request to use {APP_NAME[app]} was approved{as_role}.\n\n"
            f"Sign in now with the same email and password: {url}/sign-in\n\n"
            "If you were already on the waiting screen, sign out and sign in again.\n"
        )
    else:
        subject = f"[{TITLE[app]}] Your access request was declined"
        body = (
            f"Hi {name},\n\n"
            f"Your request to use {APP_NAME[app]} was declined. "
            "If you think that's a mistake, ask the person who runs the team.\n\n"
            f"You can ask again from {url}/sign-in after signing in.\n"
        )
    return send([email], subject, body)
