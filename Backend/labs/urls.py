from django.urls import include, path

from core.urls import auth_urls, profile_urls

from . import analytics, changes, hosting, jobs, teams, uptime, views

urlpatterns = [
    path("auth/", include(auth_urls("labs"))),
    *profile_urls("labs"),
    path("me", views.me),
    path("members", views.members),
    path("members/<str:member_id>/role", changes.change_role),
    path("members/<str:member_id>/remove", changes.remove_member),
    path("invites", views.invite),
    path("access-requests", views.access_requests),
    path("access-requests/mine", views.my_access_request),
    path("access-requests/<str:request_id>/decision", views.decide_access_request),
    path("projects", views.projects),
    path("projects/new", changes.create_project),
    path("projects/<str:project_id>", views.project_detail),
    path("projects/<str:project_id>/stage", changes.change_stage),
    path("projects/<str:project_id>/console", changes.change_console_link),
    path("projects/<str:project_id>/people", changes.add_person),
    path("projects/<str:project_id>/people/<str:user_id>/remove", changes.remove_person),
    path("projects/<str:project_id>/teams", teams.create),
    path("teams/choices", teams.choices),
    path("teams/mine", teams.choose),
    path("teams/<str:team_id>", teams.rename),
    path("teams/<str:team_id>/remove", teams.remove),
    path("teams/<str:team_id>/people", teams.add_person),
    path("teams/<str:team_id>/people/<str:user_id>/lead", teams.set_lead),
    path("teams/<str:team_id>/people/<str:user_id>/remove", teams.remove_person),
    path("projects/<str:project_id>/hosting", hosting.connect),
    path("hosting/<str:connection_id>/keys", hosting.save_keys),
    path("hosting/<str:connection_id>/new-secret", hosting.new_secret),
    path("hosting/<str:connection_id>/remove", hosting.disconnect),
    # Called by Vercel or GitHub Actions, not a browser: see core/middleware.py.
    path("hooks/deploys/<str:connection_id>", hosting.report),
    path("environments", views.environments),
    path("environments/<str:environment_id>/address", uptime.set_address),
    path("environments/<str:environment_id>/check", uptime.check_now),
    path("alerts", views.alerts_view),
    path("me/alerts", views.alert_setting),
    # Called by the scheduler with CRON_SECRET, not a browser: see core/middleware.py.
    path("jobs/run", jobs.run_view),
    path("projects/<str:project_id>/analytics", analytics.dashboard),
    path("projects/<str:project_id>/analytics/set-up", analytics.set_up),
    path("hooks/site/<str:key>", analytics.collect),
    path("environments/<str:environment_id>/deploys", changes.record_deploy),
    path("deploys", views.deploys),
    path("deploys/sync", hosting.sync_view),
    path("settings", views.settings_view),
    path("audit-log", views.audit_log),
]
