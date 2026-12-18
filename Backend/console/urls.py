from django.urls import include, path

from core.teams import set_lead
from core.urls import auth_urls, profile_urls

from . import institutions, people, views

urlpatterns = [
    path("auth/", include(auth_urls("console"))),
    *profile_urls("console"),
    path("me", views.me),
    path("overview", institutions.overview),
    path("institutions", institutions.institutions),
    path("institutions/<str:institution_id>", institutions.institution_detail),
    path("setup-codes", institutions.setup_codes),
    path("setup-codes/<str:code_id>/revoke", institutions.revoke_setup_code),
    path("support", views.support_list),
    path("support/<str:request_id>", views.support_detail),
    path("support/<str:request_id>/assign", views.support_assign),
    path("support/<str:request_id>/solve", views.support_solve),
    path("support/<str:request_id>/replies", views.support_reply),
    path("team", views.team),
    path("team/<str:member_id>/role", people.change_role),
    path("team/<str:member_id>/remove", people.remove),
    path("teams/<str:user_id>/lead", set_lead, {"app": "console"}),
    path("invites", people.invite),
    path("access-requests", people.access_requests),
    path("access-requests/mine", people.my_request),
    path("access-requests/<str:request_id>/decision", people.decide),
    path("audit-log", views.audit_log),
]
