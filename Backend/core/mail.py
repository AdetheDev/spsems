"""
Plain-text emails from the backend (alerts, summaries, access requests), sent through the SMTP
account in EMAIL_HOST_USER / EMAIL_HOST_PASSWORD (settings.MAILERS). Supabase's own email
settings only cover sign-in emails.
"""

import logging

from django.conf import settings
from django.core.mail import EmailMessage

log = logging.getLogger("spsems")


def can_send() -> bool:
    """False when no email account is set up (alerts then only show in the app)."""
    mailer = settings.MAILERS["default"]
    if mailer["BACKEND"] != "django.core.mail.backends.smtp.EmailBackend":
        return True  # Tests use an in-memory backend.
    options = mailer.get("OPTIONS", {})
    return bool(options.get("username") and options.get("password"))


def send(recipients: list[str], subject: str, body: str) -> int:
    """
    One email to everyone, with the recipients in Bcc so nobody sees the others' addresses.
    Returns how many were addressed; 0 when it couldn't be sent. Never raises: an alert must not
    fail because email is down.
    """
    recipients = sorted({r for r in recipients if r})
    if not recipients or not can_send():
        return 0
    message = EmailMessage(
        subject=subject,
        body=body,
        from_email=settings.DEFAULT_FROM_EMAIL,
        to=[settings.DEFAULT_FROM_EMAIL],
        bcc=recipients,
    )
    try:
        message.send()
    except Exception as exc:
        # Type only: SMTP errors can echo the account name.
        log.error("email not sent: %s", type(exc).__name__)
        return 0
    return len(recipients)
