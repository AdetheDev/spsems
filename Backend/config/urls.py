from django.http import HttpRequest, HttpResponse, JsonResponse
from django.urls import include, path


def health(request: HttpRequest) -> HttpResponse:
    return JsonResponse({"ok": True})


def not_found(request: HttpRequest, exception: Exception | None = None) -> HttpResponse:
    return JsonResponse({"error": {"code": "not_found", "message": "No such endpoint."}}, status=404)


def server_error(request: HttpRequest) -> HttpResponse:
    return JsonResponse(
        {"error": {"code": "internal", "message": "Something went wrong on our side."}}, status=500
    )


def bad_request(request: HttpRequest, exception: Exception | None = None) -> HttpResponse:
    # Includes bodies over the 64 KB limit.
    return JsonResponse(
        {"error": {"code": "invalid_input", "message": "The request couldn't be read."}}, status=400
    )


urlpatterns = [
    path("health", health),
    path("console/", include("console.urls")),
    path("labs/", include("labs.urls")),
]

handler400 = bad_request
handler404 = not_found
handler500 = server_error
