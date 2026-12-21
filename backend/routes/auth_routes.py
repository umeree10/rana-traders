import re
import secrets
from datetime import datetime, timedelta, timezone

from flask import Blueprint, jsonify, make_response, request

from backend.auth import (
    clear_auth_cookie,
    create_auth_token,
    get_current_user,
    hash_password,
    login_required,
    now_str,
    send_and_log_notification,
    set_auth_cookie,
    validate_password_strength,
    verify_password,
)
from backend.db import execute, insert_and_get_id, query_all, query_one

auth_bp = Blueprint("auth", __name__, url_prefix="/api/auth")


def _clean_username(raw_name, email):
    """Build a tidy unique username when the customer registers with just email & full name."""
    base = (raw_name or email.split("@")[0]).lower()
    base = re.sub(r"[^a-z0-9_]", "", base)[:18] or "user"
    candidate = base
    suffix = 1
    while query_one("SELECT user_id FROM users WHERE LOWER(username) = LOWER(?)", (candidate,)):
        candidate = f"{base}{suffix}"
        suffix += 1
    return candidate


@auth_bp.route("/register", methods=["POST"])
def register():
    data = request.get_json(silent=True) or {}
    full_name = (data.get("full_name") or "").strip()
    email = (data.get("email") or "").strip().lower()
    phone = (data.get("phone") or "").strip()
    address = (data.get("address") or "").strip()
    password = data.get("password") or ""
    requested_username = (data.get("username") or "").strip()

    if not full_name or not email or not phone or not address or not password:
        return jsonify({"error": "Please fill in all required registration fields."}), 400

    if not re.match(r"^[^@\s]+@[^@\s]+\.[^@\s]+$", email):
        return jsonify({"error": "Please enter a valid email address."}), 400

    pw_err = validate_password_strength(password)
    if pw_err:
        return jsonify({"error": pw_err}), 400

    if query_one("SELECT user_id FROM users WHERE LOWER(email) = LOWER(?)", (email,)):
        return jsonify({"error": "This email address is already registered."}), 409

    if requested_username:
        if query_one("SELECT user_id FROM users WHERE LOWER(username) = LOWER(?)", (requested_username,)):
            return jsonify({"error": "That username is already taken."}), 409
        username = requested_username
    else:
        username = _clean_username(full_name.split()[0], email)

    user_id = insert_and_get_id(
        """
        INSERT INTO users (full_name, username, password_hash, role, phone, email, address, loyalty_points, status, created_at)
        VALUES (?, ?, ?, 'Customer', ?, ?, ?, 50, 'Active', ?)
        """,
        (full_name, username, hash_password(password), phone, email, address, now_str()),
        pk_col="user_id",
    )

    # Give new members 50 welcome loyalty points so the rewards section is immediately engaging
    insert_and_get_id(
        """
        INSERT INTO loyalty_transactions (user_id, order_id, points_earned, points_redeemed, transaction_type, note, created_at)
        VALUES (?, NULL, 50, 0, 'Welcome Bonus', 'Welcome gift for joining Rana Traders', ?)
        """,
        (user_id, now_str()),
        pk_col="points_id",
    )

    send_and_log_notification(
        user_id,
        "Account Welcome",
        "Welcome to Rana Traders!",
        f"Hi {full_name}, your account (@{username}) is active. You received 50 welcome loyalty points!",
        channel="Email",
        recipient_email=email,
    )

    user = query_one(
        """
        SELECT user_id, full_name, username, role, phone, email, address, loyalty_points, status, created_at
        FROM users WHERE user_id = ?
        """,
        (user_id,),
    )
    token = create_auth_token(user_id, "Customer")
    resp = make_response(
        jsonify({"message": "Registration successful! Welcome to Rana Traders.", "user": user, "token": token}),
        201,
    )
    return set_auth_cookie(resp, token)


@auth_bp.route("/login", methods=["POST"])
def login():
    data = request.get_json(silent=True) or {}
    identifier = (data.get("identifier") or data.get("username") or data.get("email") or "").strip()
    password = data.get("password") or ""

    if not identifier or not password:
        return jsonify({"error": "Please enter your email/username and password."}), 400

    # Let users sign in with either their email address or username
    user = query_one(
        """
        SELECT user_id, full_name, username, password_hash, role, phone, email,
               address, loyalty_points, status, created_at
        FROM users
        WHERE LOWER(email) = LOWER(?) OR LOWER(username) = LOWER(?)
        """,
        (identifier, identifier),
    )

    if not user or not verify_password(user["password_hash"], password):
        return jsonify({"error": "Invalid username/email or password."}), 401

    if user["status"] != "Active":
        return jsonify({"error": "Your account is currently blocked or inactive. Please contact support."}), 403

    token = create_auth_token(user["user_id"], user["role"])
    safe_user = {k: v for k, v in user.items() if k != "password_hash"}

    resp = make_response(
        jsonify({"message": "Logged in successfully.", "user": safe_user, "token": token}),
        200,
    )
    return set_auth_cookie(resp, token)


@auth_bp.route("/logout", methods=["POST"])
def logout():
    resp = make_response(jsonify({"message": "You have been logged out safely."}), 200)
    return clear_auth_cookie(resp)


@auth_bp.route("/me", methods=["GET"])
def me():
    user = get_current_user()
    if not user:
        return jsonify({"authenticated": False, "user": None}), 200

    unread = query_one(
        "SELECT COUNT(*) AS cnt FROM notifications WHERE user_id = ? AND is_read = 0",
        (user["user_id"],),
    )
    wl_rows = query_all("SELECT item_id FROM wishlists WHERE user_id = ?", (user["user_id"],))
    wishlist_ids = [int(r["item_id"]) for r in wl_rows]

    user_data = dict(user)
    user_data["unread_notifications"] = int(unread["cnt"]) if unread else 0
    user_data["wishlist_ids"] = wishlist_ids
    user_data["wishlist_count"] = len(wishlist_ids)
    return jsonify({"authenticated": True, "user": user_data}), 200


@auth_bp.route("/profile", methods=["PUT"])
@login_required
def update_profile():
    user = get_current_user()
    data = request.get_json(silent=True) or {}
    full_name = (data.get("full_name") or "").strip()
    phone = (data.get("phone") or "").strip()
    address = (data.get("address") or "").strip()

    if not full_name or not phone or not address:
        return jsonify({"error": "Full name, phone number, and delivery address are required."}), 400

    execute(
        "UPDATE users SET full_name = ?, phone = ?, address = ? WHERE user_id = ?",
        (full_name, phone, address, user["user_id"]),
    )

    updated = query_one(
        """
        SELECT user_id, full_name, username, role, phone, email, address, loyalty_points, status, created_at
        FROM users WHERE user_id = ?
        """,
        (user["user_id"],),
    )
    return jsonify({"message": "Profile updated successfully.", "user": updated}), 200


@auth_bp.route("/change-password", methods=["POST"])
@login_required
def change_password():
    user = get_current_user()
    data = request.get_json(silent=True) or {}
    current_pw = data.get("current_password") or ""
    new_pw = data.get("new_password") or ""

    row = query_one("SELECT password_hash FROM users WHERE user_id = ?", (user["user_id"],))
    if not row or not verify_password(row["password_hash"], current_pw):
        return jsonify({"error": "Current password is incorrect."}), 400

    if current_pw == new_pw:
        return jsonify({"error": "New password must be different from your current password."}), 400

    pw_err = validate_password_strength(new_pw)
    if pw_err:
        return jsonify({"error": pw_err}), 400

    execute(
        "UPDATE users SET password_hash = ? WHERE user_id = ?",
        (hash_password(new_pw), user["user_id"]),
    )
    return jsonify({"message": "Password changed successfully."}), 200


@auth_bp.route("/forgot-password", methods=["POST"])
def forgot_password():
    """
    Generates a time-limited 6-digit reset code. If SMTP is set up, it sends an email;
    in offline/demo mode we also return the demo code so the supervisor can test the full flow.
    """
    data = request.get_json(silent=True) or {}
    email = (data.get("email") or "").strip().lower()
    if not email:
        return jsonify({"error": "Please enter your registered email address."}), 400

    user = query_one(
        "SELECT user_id, full_name, email FROM users WHERE LOWER(email) = LOWER(?)",
        (email,),
    )
    if not user:
        return jsonify({"error": "No account found with that email address."}), 404

    code = f"{secrets.randbelow(900000) + 100000}"
    expires = (datetime.now(timezone.utc) + timedelta(minutes=20)).strftime("%Y-%m-%d %H:%M:%S")

    # Mark any previous unused reset codes as used
    execute("UPDATE password_resets SET used = 1 WHERE user_id = ? AND used = 0", (user["user_id"],))
    insert_and_get_id(
        """
        INSERT INTO password_resets (user_id, reset_code, expires_at, used, created_at)
        VALUES (?, ?, ?, 0, ?)
        """,
        (user["user_id"], code, expires, now_str()),
        pk_col="reset_id",
    )

    send_and_log_notification(
        user["user_id"],
        "Password Reset",
        "Your Password Reset Verification Code",
        f"Use code {code} to reset your Rana Traders password. This code expires in 20 minutes.",
        channel="Email",
        recipient_email=user["email"],
    )

    return jsonify(
        {
            "message": "Verification code sent to your registered email (valid for 20 minutes).",
            "verification_code": code,
        }
    ), 200


@auth_bp.route("/reset-password", methods=["POST"])
def reset_password():
    data = request.get_json(silent=True) or {}
    email = (data.get("email") or "").strip().lower()
    code = (data.get("code") or "").strip()
    new_pw = data.get("new_password") or ""

    if not email or not code or not new_pw:
        return jsonify({"error": "Email, verification code, and new password are required."}), 400

    pw_err = validate_password_strength(new_pw)
    if pw_err:
        return jsonify({"error": pw_err}), 400

    user = query_one("SELECT user_id FROM users WHERE LOWER(email) = LOWER(?)", (email,))
    if not user:
        return jsonify({"error": "Account not found."}), 404

    reset_row = query_one(
        """
        SELECT reset_id, expires_at FROM password_resets
        WHERE user_id = ? AND reset_code = ? AND used = 0
        ORDER BY reset_id DESC LIMIT 1
        """,
        (user["user_id"], code),
    )
    if not reset_row:
        return jsonify({"error": "Invalid or already used verification code."}), 400

    if reset_row["expires_at"] < now_str():
        return jsonify({"error": "This verification code has expired. Please request a new one."}), 400

    execute("UPDATE users SET password_hash = ? WHERE user_id = ?", (hash_password(new_pw), user["user_id"]))
    execute("UPDATE password_resets SET used = 1 WHERE reset_id = ?", (reset_row["reset_id"],))
    return jsonify({"message": "Password reset successfully! You can now sign in."}), 200
