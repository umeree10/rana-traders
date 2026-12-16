import os
from pathlib import Path
from dotenv import load_dotenv

# Load .env when running locally; on Vercel these come from project env vars
BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env")


class Config:
    """Central place for app configuration so we don't scatter os.getenv calls everywhere."""

    SECRET_KEY = os.getenv("SECRET_KEY", "rana-traders-fyp-dev-secret-2026")

    # If DATABASE_URL is provided, we connect to Supabase PostgreSQL.
    # Otherwise we fall back to a local SQLite database file for offline use.
    DATABASE_URL = os.getenv("DATABASE_URL", "").strip()

    # On Vercel, the project folder is read-only, so if someone deploys without
    # setting DATABASE_URL yet, we safely fall back to /tmp for demo testing.
    IS_VERCEL = os.getenv("VERCEL", "") == "1"
    SQLITE_PATH = (
        "/tmp/rana_electronics.db"
        if IS_VERCEL
        else str(BASE_DIR / "database" / "rana_electronics.db")
    )

    # Session expires after 24 hours of inactivity
    TOKEN_MAX_AGE_SECONDS = 60 * 60 * 24

    # Optional SMTP email config (app works fine without it by logging notifications in DB)
    SMTP_HOST = os.getenv("SMTP_HOST", "").strip()
    SMTP_PORT = int(os.getenv("SMTP_PORT", "587") or 587)
    SMTP_USER = os.getenv("SMTP_USER", "").strip()
    SMTP_PASS = os.getenv("SMTP_PASS", "").strip()
    SMTP_FROM = os.getenv("SMTP_FROM", "support@ranatraders.pk").strip()

    # Store contact info used in invoices and support section
    STORE_NAME = "Rana Electronics"
    STORE_COMPANY = "Rana Traders (Private) Ltd"
    STORE_ADDRESS = "574C+W49, Main Bazaar, KallurKot, Punjab, Pakistan"
    STORE_PHONE = "0300-7780200"
    STORE_WHATSAPP = "923007780200"
    STORE_EMAIL = "support@ranatraders.pk"
