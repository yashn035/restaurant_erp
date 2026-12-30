"""
Background / scheduled jobs for Restaurant ERP.

Delegates HTTP calls to ``restaurant_erp.ml_client`` so URL resolution,
timeouts, and error logging live in one place.
"""

from restaurant_erp.ml_client import trigger_batch


def trigger_ml_batch() -> int | None:
    """
    Scheduled job — runs the ML batch pipeline.

    Wired as a daily cron at 06:00 UTC in ``hooks.py`` (Phase 3).
    Also called after every Sales Order submit via
    ``sales_order.on_sales_order_submit``.

    Delegates to ``ml_client.trigger_batch`` (timeout-bounded, never
    raises). Returns the HTTP status code for ``bench execute`` output.
    """
    return trigger_batch(timeout=30)
