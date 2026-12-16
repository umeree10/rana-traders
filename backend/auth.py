import smtplib
from datetime import datetime, timezone
from email.mime.text import MIMEText
from functools import wraps

from flask import g, jsonify, request
from itsdangerous import BadSignature, SignatureExpired, URLSafeTimedSerializer
from werkzeug.security import check_password_hash, generate_password_hash

from backend.config import Config
from backend.db import insert_and_get_id, query_one

COOKIE_NAME = "res_session"


def _serializer():
    return URLSafeTimedSerializer(Config.SECRET_KEY, salt="rana-electronics-auth")


def hash_password(plain_password):
    """Hash passwords with Werkzeug's PBKDF2-SHA256 so plain text is never stored."""
    return generate_password_hash(plain_password, method="pbkdf2:sha256")


def verify_password(password_hash, plain_password):
    return check_password_hash(password_hash, plain_password)


def create_auth_token(user_id, role):
    """Create a signed stateless token so login survives across Vercel serverless calls."""
    return _serializer().dumps({"uid": user_id, "role": role})


def decode_auth_token(token):
    if not token:
        return None
    try:
        return _serializer().loads(token, max_age=Config.TOKEN_MAX_AGE_SECONDS)
    except (SignatureExpired, BadSignature):
        return None


def set_auth_cookie(response, token):
    response.set_cookie(
        COOKIE_NAME,
        token,
        max_age=Config.TOKEN_MAX_AGE_SECONDS,
        httponly=True,
        samesite="Lax",
        secure=Config.IS_VERCEL,
        path="/",
    )
    return response


def clear_auth_cookie(response):
    response.delete_cookie(COOKIE_NAME, path="/")
    return response


def get_current_user():
    """
    Read token from either HttpOnly cookie or Authorization Bearer header,
    then fetch the latest user record from DB (so blocked accounts are stopped immediately).
    """
    if hasattr(g, "_current_user_loaded"):
        return g._current_user

    token = None
    auth_header = request.headers.get("Authorization", "")
    if auth_header.startswith("Bearer "):
        token = auth_header[7:].strip()
    if not token:
        token = request.cookies.get(COOKIE_NAME)

    payload = decode_auth_token(token)
    user = None
    if payload and payload.get("uid"):
        row = query_one(
            """
            SELECT user_id, full_name, username, role, phone, email, address,
                   loyalty_points, status, created_at
            FROM users
            WHERE user_id = ?
            """,
            (payload["uid"],),
        )
        # Never allow a blocked or inactive account to keep using an old session
        if row and row["status"] == "Active":
            user = row

    g._current_user_loaded = True
    g._current_user = user
    return user


def login_required(fn):
    @wraps(fn)
    def wrapper(*args, **kwargs):
        user = get_current_user()
        if not user:
            return jsonify({"error": "Please sign in to continue."}), 401
        return fn(*args, **kwargs)

    return wrapper


def admin_required(fn):
    @wraps(fn)
    def wrapper(*args, **kwargs):
        user = get_current_user()
        if not user:
            return jsonify({"error": "Admin login required."}), 401
        if user["role"].lower() != "admin":
            return jsonify({"error": "Access denied. Admin privileges required."}), 403
        return fn(*args, **kwargs)

    return wrapper


def now_str():
    """Consistent UTC timestamp string that works smoothly in SQLite and Postgres."""
    return datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S")


def validate_password_strength(password):
    """Simple, clear password rule: at least 6 chars with both letters and numbers."""
    if not password or len(password) < 6:
        return "Password must be at least 6 characters long."
    has_letter = any(c.isalpha() for c in password)
    has_digit = any(c.isdigit() for c in password)
    if not (has_letter and has_digit):
        return "Password should include at least one letter and one number."
    return None


def send_and_log_notification(user_id, notif_type, title, message, channel="Email", recipient_email=None):
    """
    Logs every system notification (Order Confirmation, Status Change, Delivery Alert,
    Price Drop Alert) into the database for the customer inbox & admin log.
    If SMTP credentials are configured in .env, also dispatches a real email.
    """
    status = "Sent"

    if channel == "Email" and recipient_email and Config.SMTP_HOST and Config.SMTP_USER:
        try:
            msg = MIMEText(message, "plain", "utf-8")
            msg["Subject"] = f"[Rana Electronics] {title}"
            msg["From"] = Config.SMTP_FROM
            msg["To"] = recipient_email
            with smtplib.SMTP(Config.SMTP_HOST, Config.SMTP_PORT, timeout=6) as server:
                server.starttls()
                server.login(Config.SMTP_USER, Config.SMTP_PASS)
                server.send_message(msg)
        except Exception:
            # Don't fail checkout or status update if mail server is offline during demo
            status = "Logged"
    else:
        # Offline / demo mode logs cleanly so notifications still appear in-app & in admin history
        status = "Sent"

    return insert_and_get_id(
        """
        INSERT INTO notifications (user_id, type, channel, title, message, is_read, sent_at, status)
        VALUES (?, ?, ?, ?, ?, 0, ?, ?)
        """,
        (user_id, notif_type, channel, title, message, now_str(), status),
        pk_col="notification_id",
    )
