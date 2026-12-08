"""Auth routes, included once per app with the app name passed to every view."""

from django.urls import path

from . import auth_views as v


def auth_urls(app: str) -> list:
    kw = {"app": app}
    return [
        path("sign-in", v.sign_in, kw),
        path("verify", v.verify, kw),
        path("recover", v.recover, kw),
        path("two-step/enroll", v.enroll, kw),
        path("two-step/enroll/verify", v.enroll_verify, kw),
        path("session", v.session_info, kw),
        path("refresh", v.refresh, kw),
        path("sign-out", v.sign_out, kw),
        path("forgot-password", v.forgot_password, kw),
        path("reset-password", v.reset_password, kw),
    ]
