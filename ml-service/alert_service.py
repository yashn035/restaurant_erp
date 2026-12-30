"""
alert_service.py — Notification Dispatch Service
===================================================
Isolated service class responsible for sending alerts when
reorder_needed evaluates to True. Supports:

    1. Email alerts via SMTP (smtplib)
    2. WebSocket payloads for real-time frontend dashboard updates

This module has ZERO side effects on import — all dispatch
happens through explicit method calls.
"""

import html
import smtplib
import json
import logging
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart
from datetime import datetime, timezone
from typing import List

from config import settings
from models import (
    PredictionResult,
    AlertPayload,
    AlertSeverity,
    WebSocketNotification,
)

logger = logging.getLogger(__name__)


class AlertService:
    """
    Handles all notification dispatch for low-stock alerts.
    Instantiate once and call methods as needed.
    """

    # ── HTML Email Template ──────────────────────────────────────
    EMAIL_TEMPLATE = """
    <html>
    <head>
        <style>
            body {{ font-family: 'Segoe UI', Arial, sans-serif; color: #333; }}
            .header {{ background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
                        color: white; padding: 20px; border-radius: 8px 8px 0 0; }}
            .header h1 {{ margin: 0; font-size: 22px; }}
            .content {{ padding: 20px; background: #f9fafb; }}
            table {{ width: 100%; border-collapse: collapse; margin-top: 12px; }}
            th {{ background: #4a5568; color: white; padding: 10px 14px;
                  text-align: left; font-size: 13px; }}
            td {{ padding: 10px 14px; border-bottom: 1px solid #e2e8f0; font-size: 13px; }}
            .critical {{ color: #e53e3e; font-weight: 700; }}
            .high {{ color: #dd6b20; font-weight: 600; }}
            .medium {{ color: #d69e2e; }}
            .footer {{ padding: 16px; font-size: 11px; color: #999;
                        text-align: center; background: #f1f1f1;
                        border-radius: 0 0 8px 8px; }}
        </style>
    </head>
    <body>
        <div class="header">
            <h1>⚠️ Epicurean Low-Stock Alert</h1>
            <p>Generated: {timestamp}</p>
        </div>
        <div class="content">
            <p><strong>{critical_count} critical</strong> and
               <strong>{high_count} high-priority</strong> items require
               immediate reorder.</p>
            <table>
                <tr>
                    <th>Ingredient</th>
                    <th>Category</th>
                    <th>Current Stock</th>
                    <th>Predicted Usage/Day</th>
                    <th>Days Until Stockout</th>
                    <th>Severity</th>
                </tr>
                {table_rows}
            </table>
        </div>
        <div class="footer">
            This is an automated alert from the Epicurean Predictive Inventory System.
            Do not reply to this email.
        </div>
    </body>
    </html>
    """

    def _build_table_rows(self, items: List[PredictionResult]) -> str:
        """Generates HTML-escaped table rows from prediction results."""
        rows = []
        for item in items:
            severity_class = html.escape(item.severity.value)
            rows.append(
                f"<tr>"
                f"<td>{html.escape(str(item.name))}</td>"
                f"<td>{html.escape(str(item.category))}</td>"
                f"<td>{item.current_stock} {html.escape(str(item.unit))}</td>"
                f"<td>{item.predicted_daily_usage:.2f} {html.escape(str(item.unit))}/day</td>"
                f"<td>{item.days_until_stockout:.1f} days</td>"
                f'<td class="{severity_class}">{html.escape(item.severity.value.upper())}</td>'
                f"</tr>"
            )
        return "\n".join(rows)

    # ═════════════════════════════════════════════════════════════
    #  1. EMAIL ALERT
    # ═════════════════════════════════════════════════════════════

    def send_email_alert(self, reorder_items: List[PredictionResult]) -> bool:
        """
        Sends an HTML email alert listing all items that need reorder.

        Args:
            reorder_items: List of PredictionResult where reorder_needed=True.

        Returns:
            True if the email was sent successfully, False otherwise.
        """
        if not reorder_items:
            logger.info("No reorder items — skipping email alert.")
            return False

        # Count severities for the summary line
        critical_count = sum(
            1 for i in reorder_items if i.severity == AlertSeverity.CRITICAL
        )
        high_count = sum(
            1 for i in reorder_items if i.severity == AlertSeverity.HIGH
        )

        # Build the email body
        html_body = self.EMAIL_TEMPLATE.format(
            timestamp=datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC"),
            critical_count=critical_count,
            high_count=high_count,
            table_rows=self._build_table_rows(reorder_items),
        )

        subject = (
            f"🚨 Epicurean Alert: {len(reorder_items)} ingredient(s) "
            f"need reorder ({critical_count} critical)"
        )

        # ── Construct MIME message ───────────────────────────────
        msg = MIMEMultipart("alternative")
        msg["Subject"] = subject
        msg["From"] = f"{settings.ALERT_SENDER_NAME} <{settings.SMTP_USER}>"
        msg["To"] = ", ".join(settings.ALERT_RECIPIENTS)
        msg.attach(MIMEText(html_body, "html"))

        # ── Send via SMTP ────────────────────────────────────────
        try:
            logger.info(
                f"Connecting to SMTP server {settings.SMTP_HOST}:{settings.SMTP_PORT}..."
            )
            with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT) as server:
                if settings.SMTP_USE_TLS:
                    server.starttls()
                # Only authenticate if credentials are provided
                if settings.SMTP_USER and settings.SMTP_PASS:
                    server.login(settings.SMTP_USER, settings.SMTP_PASS)
                server.sendmail(
                    settings.SMTP_USER,
                    settings.ALERT_RECIPIENTS,
                    msg.as_string(),
                )
            logger.info(
                f"✅ Email alert sent to {settings.ALERT_RECIPIENTS} — "
                f"{len(reorder_items)} items flagged."
            )
            return True

        except smtplib.SMTPAuthenticationError:
            logger.error(
                "❌ SMTP authentication failed. Check SMTP_USER / SMTP_PASS."
            )
            return False
        except smtplib.SMTPException as e:
            logger.error(f"❌ SMTP error while sending alert: {e}")
            return False
        except Exception as e:
            logger.error(f"❌ Unexpected error sending email: {e}", exc_info=True)
            return False

    # ═════════════════════════════════════════════════════════════
    #  2. WEBSOCKET PAYLOAD
    # ═════════════════════════════════════════════════════════════

    def build_websocket_payload(
        self, reorder_items: List[PredictionResult]
    ) -> WebSocketNotification:
        """
        Constructs a WebSocketNotification payload ready to be broadcast
        to connected frontend 'Context-Aware Dashboard' clients.

        This method is a pure builder — it doesn't send anything.
        The actual broadcast is handled by the WebSocket endpoint in main.py.

        Args:
            reorder_items: Items flagged for reorder.

        Returns:
            WebSocketNotification: Serializable payload.
        """
        critical = sum(
            1 for i in reorder_items if i.severity == AlertSeverity.CRITICAL
        )
        high = sum(
            1 for i in reorder_items if i.severity == AlertSeverity.HIGH
        )

        summary_parts = []
        if critical:
            summary_parts.append(f"{critical} CRITICAL")
        if high:
            summary_parts.append(f"{high} high-priority")
        remaining = len(reorder_items) - critical - high
        if remaining:
            summary_parts.append(f"{remaining} other")

        summary = (
            f"{len(reorder_items)} item(s) need reorder: "
            + ", ".join(summary_parts)
        )

        notification = WebSocketNotification(
            event="low_stock_alert",
            alerts=reorder_items,
            summary=summary,
        )

        logger.info(f"📡 WebSocket payload built: {summary}")
        return notification


# ── Module-level singleton ───────────────────────────────────────
alert_service = AlertService()
