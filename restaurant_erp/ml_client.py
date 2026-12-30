"""
Frappe → ML service client.

Thin wrapper around the FastAPI ML microservice. Every call is
timeout-bounded and never raises — failures are logged and returned as
``None`` so the caller (hook / scheduled job / report) can decide what
to do.

Configuration (in ``site_config.json``)::

    {
        "ml_service_url": "http://ml-service:8500"
    }

If unset, defaults to ``http://ml-service:8500`` (docker-compose service name).
"""

import frappe
import requests

DEFAULT_ML_URL = "http://ml-service:8500"


def _base_url() -> str:
    """Resolve the ML service base URL (no trailing slash)."""
    url = frappe.conf.get("ml_service_url") or DEFAULT_ML_URL
    return url.rstrip("/")


def _log_failure(operation: str, exc: Exception, url: str) -> None:
    frappe.log_error(
        title=f"ML {operation} failed",
        message=f"URL: {url}\nError: {exc!r}",
    )


# ────────────────────────────────────────────────────────────────────
# health — GET /health
# ────────────────────────────────────────────────────────────────────

def get_health(timeout: int = 5) -> dict | None:
    """
    Return the ML service health payload, or None if unreachable.

    Expected shape: ``{"status": "ok", "model_loaded": true}``
    """
    url = f"{_base_url()}/health"
    try:
        r = requests.get(url, timeout=timeout)
        r.raise_for_status()
        return r.json()
    except requests.RequestException as exc:
        _log_failure("health", exc, url)
        return None


# ────────────────────────────────────────────────────────────────────
# predictions — POST /predict
# ────────────────────────────────────────────────────────────────────

def get_predictions(timeout: int = 30) -> list | None:
    """
    Return per-item demand predictions, or None on failure.

    Expected shape: list of
    ``{"item_code": str, "predicted_daily_usage": float,
       "days_until_stockout": float, "severity": str}``
    """
    url = f"{_base_url()}/predict"
    try:
        r = requests.post(url, timeout=timeout)
        r.raise_for_status()
        return r.json()
    except requests.RequestException as exc:
        _log_failure("predict", exc, url)
        return None


# ────────────────────────────────────────────────────────────────────
# trigger_batch — POST /trigger-batch
# ────────────────────────────────────────────────────────────────────

def trigger_batch(timeout: int = 30) -> int | None:
    """
    Trigger the full ML pipeline (fetch → predict → email → WS broadcast
    → auto-PO). Returns the HTTP status code, or None on network failure.

    Never raises — safe to call from hooks and scheduled jobs.
    """
    url = f"{_base_url()}/trigger-batch"
    try:
        r = requests.post(url, timeout=timeout)
        if r.status_code >= 400:
            frappe.log_error(
                title="ML batch HTTP error",
                message=f"POST {url} → {r.status_code}\n{r.text[:1000]}",
            )
        else:
            frappe.logger("restaurant_erp").info(
                f"ML batch triggered: HTTP {r.status_code}"
            )
        return r.status_code
    except requests.RequestException as exc:
        _log_failure("trigger_batch", exc, url)
        return None
