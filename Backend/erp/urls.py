from django.urls import path

from . import phase2_views, views

urlpatterns = [
    path("clients", views.clients_view),
    path("clients/<str:client_id>", views.client_detail),
    path("clients/<str:client_id>/remove", views.remove_client),
    path("clients/<str:client_id>/contacts", views.add_contact),
    path("contacts/<str:contact_id>/remove", views.remove_contact),
    path("deals", views.deals_view),
    path("deals/<str:deal_id>", views.update_deal),
    path("deals/<str:deal_id>/remove", views.remove_deal),
    path("deals/<str:deal_id>/convert", views.convert_deal_to_project),
    path("projects/<str:project_id>", views.project_commercial),
    path("projects/<str:project_id>/client", views.set_project_client),
    path("projects/<str:project_id>/contracts", views.create_contract),
    path("contracts/<str:contract_id>", views.update_contract),
    path("projects/<str:project_id>/milestones", views.create_milestone),
    path("milestones/<str:milestone_id>", views.update_milestone),
    path("milestones/<str:milestone_id>/remove", views.remove_milestone),
    path("projects/<str:project_id>/change-requests", views.create_change_request),
    path("change-requests/<str:cr_id>", views.update_change_request),
    path("change-requests/<str:cr_id>/remove", views.remove_change_request),
    # Phase 2: Timesheets, Capacity & Leave, and Executive Overview
    path("timesheets", phase2_views.timesheets_view),
    path("timesheets/<str:entry_id>", phase2_views.update_time_entry),
    path("timesheets/<str:entry_id>/decide", phase2_views.decide_time_entry),
    path("timesheets/<str:entry_id>/remove", phase2_views.remove_time_entry),
    path("capacity", phase2_views.capacity_view),
    path("allocations", phase2_views.upsert_allocation),
    path("leave", phase2_views.create_leave_request),
    path("leave/<str:leave_id>/decide", phase2_views.decide_leave_request),
    path("leave/<str:leave_id>/remove", phase2_views.remove_leave_request),
    path("overview", phase2_views.erp_overview),
]
