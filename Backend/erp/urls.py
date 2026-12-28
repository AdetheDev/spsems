from django.urls import path

from . import views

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
]
