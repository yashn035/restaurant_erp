"""
config.py — Centralized Application Configuration
===================================================
Loads configuration from environment variables or a local .env file.
Never hardcode database credentials, API keys, or secrets in source code.
"""

import os
from typing import List

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Configurable parameters for the Epicurean ML Alert & Forecasting Service."""

    model_config = SettingsConfigDict(
        env_file=os.path.join(os.path.dirname(__file__), ".env"),
        env_file_encoding="utf-8",
        case_sensitive=True,
        extra="allow",
    )

    # ── Application ──────────────────────────────────────────────
    APP_NAME: str = "Epicurean Low-Stock Alert Service"
    APP_VERSION: str = "2.0.0"
    DEBUG: bool = False
    PORT: int = 8500
    CORS_ORIGINS: List[str] = [
        "http://localhost:5173",
        "http://localhost:8000",
        "http://localhost:8080",
    ]

    # Optional shared key to protect ML endpoints (leave empty for local dev)
    ML_API_KEY: str = ""

    # ── Model Path ───────────────────────────────────────────────
    MODEL_PATH: str = Field(
        default=os.path.join(os.path.dirname(__file__), "demand_model.json"),
        description="Path to the serialized XGBoost demand model (.json preferred, .joblib fallback)",
    )

    # ── Legacy MongoDB Database (optional) ───────────────────────
    DATABASE_URL: str = Field(
        default="",
        description="Optional MongoDB connection URI (set via env var)",
    )
    MONGO_DB_NAME: str = "test"

    # ── ERPNext v15 Integration (optional) ───────────────────────
    ERPNEXT_URL: str = Field(
        default="",
        description="Base URL of ERPNext v15 site, e.g. http://localhost:8000",
    )
    ERPNEXT_API_KEY: str = ""
    ERPNEXT_API_SECRET: str = ""
    ERPNEXT_DEFAULT_SUPPLIER: str = ""
    ERPNEXT_COMPANY: str = ""
    ERPNEXT_TIMEOUT: int = 10

    # ── Legacy Node.js PO Endpoint (optional) ────────────────────
    NODE_PO_API_URL: str = ""

    # ── SMTP / Email Settings ────────────────────────────────────
    SMTP_HOST: str = "smtp.gmail.com"
    SMTP_PORT: int = 587
    SMTP_USER: str = ""
    SMTP_PASS: str = ""
    SMTP_USE_TLS: bool = True
    ALERT_RECIPIENTS: List[str] = []
    ALERT_SENDER_NAME: str = "Epicurean Alert System"

    # ── Scheduler ────────────────────────────────────────────────
    ENABLE_SCHEDULER: bool = True
    SCHEDULER_HOUR: int = 6
    SCHEDULER_MINUTE: int = 0

    # ── WebSocket ────────────────────────────────────────────────
    WS_BROADCAST_ENABLED: bool = True


settings = Settings()
