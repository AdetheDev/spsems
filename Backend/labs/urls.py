from django.urls import include, path

from core.urls import auth_urls

from . import views

urlpatterns = [
    path("auth/", include(auth_urls("labs"))),
    path("me", views.me),
    path("members", views.members),
    path("invites", views.invite),
    path("access-requests", views.access_requests),
    path("access-requests/<str:request_id>/decision", views.decide_access_request),
    path("projects", views.projects),
    path("projects/<str:project_id>", views.project_detail),
    path("environments", views.environments),
    path("deploys", views.deploys),
    path("settings", views.settings_view),
    path("audit-log", views.audit_log),
]
