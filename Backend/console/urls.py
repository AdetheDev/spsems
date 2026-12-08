from django.urls import include, path

from core.urls import auth_urls

from . import views

urlpatterns = [
    path("auth/", include(auth_urls("console"))),
    path("me", views.me),
    path("support", views.support_list),
    path("support/<str:request_id>", views.support_detail),
    path("support/<str:request_id>/assign", views.support_assign),
    path("support/<str:request_id>/solve", views.support_solve),
    path("support/<str:request_id>/replies", views.support_reply),
    path("team", views.team),
    path("audit-log", views.audit_log),
]
