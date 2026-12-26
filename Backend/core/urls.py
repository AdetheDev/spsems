"""Auth routes, included once per app with the app name passed to every view."""

from django.urls import path

from . import auth_views as v
from . import handoff, messaging, notifications, profile, tasks


def profile_urls(app: str) -> list:
    kw = {"app": app}
    return [
        path("profile", profile.profile, kw),
        path("profile/avatar", profile.avatar, kw),
        path("profile/avatar/<str:user_id>", profile.avatar_image, kw),
        path("notifications", notifications.feed, kw),
        path("notifications/send", notifications.send_broadcast, kw),
        path("notifications/device", notifications.register_device, kw),
        path("notifications/device-feed", notifications.device_feed, kw),
        path("notifications/device/unlink", notifications.unlink_device, kw),
        path("messages", messaging.list_channels, kw),
        path("messages/channels", messaging.create_channel, kw),
        path("messages/channels/<str:channel_id>", messaging.channel_detail, kw),
        path("messages/channels/<str:channel_id>/send", messaging.send_message, kw),
        path("messages/channels/<str:channel_id>/status", messaging.set_channel_status, kw),
        path("tasks", tasks.tasks, kw),
        path("tasks/approve-all", tasks.approve_all, kw),
        path("tasks/download", tasks.download, kw),
        path("tasks/<str:task_id>", tasks.update, kw),
        path("tasks/<str:task_id>/remove", tasks.remove, kw),
        path("tasks/<str:task_id>/decision", tasks.decide, kw),
    ]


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
        path("change-password", v.change_password, kw),
        path("handoff", handoff.start, kw),
        path("handoff/redeem", handoff.redeem, kw),
        path("two-step/recovery-codes", v.new_recovery_codes, kw),
        path("sign-out-everywhere", v.sign_out_everywhere, kw),
    ]
