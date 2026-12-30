# Copyright (c) 2026, Epicurean Restaurant ERP Team and contributors
# For license information, please see license.txt

"""Shared authentication, validation, and structured JSON helpers for REST APIs."""

import json
from typing import Any, Iterable, Optional

import frappe
from frappe import _


def set_http_status(status_code: int) -> None:
    """Set the HTTP status code on Frappe's response object."""
    if not hasattr(frappe, "local") or not hasattr(frappe.local, "response"):
        return
    frappe.local.response["http_status_code"] = int(status_code)


def json_response(
    success: bool,
    status_code: int,
    message: str,
    data: Any = None,
    error_code: Optional[str] = None,
    extra: Optional[dict] = None,
) -> dict:
    """Return a consistent JSON envelope with an explicit HTTP status code."""
    set_http_status(status_code)
    payload = {
        "success": success,
        "status_code": int(status_code),
        "message": message,
        "data": data,
    }
    if error_code:
        payload["error_code"] = error_code
    if extra:
        payload.update(extra)
    return payload


def require_authenticated_user(required_roles: Optional[Iterable[str]] = None) -> Optional[dict]:
    """
    Enforce Frappe token / session authentication and optional RBAC roles.

    Frappe validates ``Authorization: token <api_key>:<api_secret>`` automatically
    before invoking whitelisted methods. If the session resolves to Guest,
    respond with HTTP 401.
    """
    user = getattr(getattr(frappe, "session", None), "user", "Guest")
    if not user or user == "Guest":
        return json_response(
            success=False,
            status_code=401,
            message=_("Authentication required. Provide a valid Frappe token header."),
            error_code="UNAUTHORIZED",
        )

    if required_roles:
        user_roles = set(frappe.get_roles(user))
        allowed = set(required_roles) | {"System Manager", "Administrator"}
        if not user_roles.intersection(allowed):
            return json_response(
                success=False,
                status_code=403,
                message=_("User '{0}' lacks permission for this endpoint.").format(user),
                error_code="FORBIDDEN",
            )

    return None


def parse_json_payload(raw_payload=None) -> dict:
    """Safely extract a JSON dict from explicit argument or Frappe request body."""
    if isinstance(raw_payload, dict):
        return raw_payload
    if isinstance(raw_payload, str) and raw_payload.strip():
        return json.loads(raw_payload)

    request = getattr(frappe, "request", None)
    if request is not None:
        if hasattr(request, "get_json"):
            data = request.get_json(silent=True)
            if isinstance(data, dict):
                return data
        raw_bytes = getattr(request, "data", None)
        if raw_bytes:
            decoded = raw_bytes.decode("utf-8") if isinstance(raw_bytes, bytes) else raw_bytes
            if decoded.strip():
                parsed = json.loads(decoded)
                if isinstance(parsed, dict):
                    return parsed

    form_dict = getattr(getattr(frappe, "local", None), "form_dict", None) or {}
    return {k: v for k, v in form_dict.items() if k != "cmd"}


def get_request_header(header_name: str) -> Optional[str]:
    """Read an HTTP request header case-insensitively when running inside Frappe."""
    request = getattr(frappe, "request", None)
    if request is None or not getattr(request, "headers", None):
        return None
    return request.headers.get(header_name)
