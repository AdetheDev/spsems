"""Small HTTP helpers: errors the caller may see, JSON bodies and responses, input checks."""

import json
import re
import uuid
from collections.abc import Callable, Iterable
from functools import wraps
from typing import Any

from django.core.serializers.json import DjangoJSONEncoder
from django.http import HttpRequest, HttpResponse, JsonResponse
from pydantic import BaseModel, ValidationError


class ApiError(Exception):
    """An error that is safe to show: a stable `code` for the frontend and a plain message.

    `clear_session` names an app whose session cookies should be removed with the response.
    """

    def __init__(self, status: int, code: str, message: str, clear_session: str | None = None):
        super().__init__(message)
        self.status = status
        self.code = code
        self.message = message
        self.clear_session = clear_session


def not_found(what: str = "That") -> ApiError:
    return ApiError(404, "not_found", f"{what} doesn't exist.")


def forbidden(message: str = "Your role can't do that.") -> ApiError:
    return ApiError(403, "forbidden", message)


def ok(data: Any, status: int = 200) -> JsonResponse:
    return JsonResponse(data, status=status, encoder=DjangoJSONEncoder, safe=False)


def error_response(err: ApiError) -> JsonResponse:
    return JsonResponse({"error": {"code": err.code, "message": err.message}}, status=err.status)


def methods(*allowed: str) -> Callable:
    """Restricts a view to the given HTTP methods (405 with a JSON body otherwise)."""

    def decorate(view: Callable) -> Callable:
        @wraps(view)
        def wrapper(request: HttpRequest, *args: Any, **kwargs: Any) -> HttpResponse:
            if request.method not in allowed:
                raise ApiError(405, "method_not_allowed", "That method isn't allowed here.")
            return view(request, *args, **kwargs)

        return wrapper

    return decorate


def read_json[T: BaseModel](request: HttpRequest, model: type[T]) -> T:
    """Parses a JSON body against a Pydantic model. Anything else is a 4xx."""
    if not request.content_type or request.content_type.lower() != "application/json":
        raise ApiError(415, "unsupported_media_type", "Send the request body as JSON.")
    try:
        raw = json.loads(request.body or b"null")
    except (ValueError, UnicodeDecodeError):
        raise ApiError(400, "invalid_json", "The request body isn't valid JSON.") from None
    try:
        return model.model_validate(raw)
    except ValidationError as exc:
        first = exc.errors()[0]
        field = ".".join(str(p) for p in first["loc"]) or "body"
        message = str(first["msg"]).removeprefix("Value error, ")
        raise ApiError(400, "invalid_input", f"{field}: {message}") from None


def parse_uuid(value: str) -> uuid.UUID:
    """A route id that must be a UUID; anything else is a 404."""
    try:
        return uuid.UUID(value)
    except ValueError:
        raise not_found() from None


SLUG = re.compile(r"^[a-z0-9][a-z0-9-]{0,62}$")


def parse_slug(value: str) -> str:
    if not SLUG.fullmatch(value):
        raise not_found()
    return value


def _camel(key: str) -> str:
    head, *rest = key.split("_")
    return head + "".join(part.capitalize() for part in rest)


def camel(row: dict[str, Any]) -> dict[str, Any]:
    """`{"last_active_at": ...}` -> `{"lastActiveAt": ...}`, the shape the frontends expect."""
    return {_camel(k): v for k, v in row.items()}


def camel_all(rows: Iterable[dict[str, Any]]) -> list[dict[str, Any]]:
    return [camel(r) for r in rows]
