import re
from flask import Blueprint, jsonify, request

from backend.auth import now_str
from backend.config import Config
from backend.db import insert_and_get_id, query_all

support_bp = Blueprint("support", __name__, url_prefix="/api/support")


@support_bp.route("/faqs", methods=["GET"])
def list_faqs():
    rows = query_all("SELECT faq_id, topic, question, answer, created_at FROM faqs ORDER BY topic ASC, faq_id ASC")
    return jsonify({"faqs": rows}), 200


@support_bp.route("/contact", methods=["POST"])
def submit_contact():
    data = request.get_json(silent=True) or {}
    name = (data.get("name") or "").strip()
    email = (data.get("email") or "").strip()
    subject = (data.get("subject") or "").strip()
    message = (data.get("message") or "").strip()

    if not name or not email or not subject or not message:
        return jsonify({"error": "Please fill in your name, email, subject, and message."}), 400

    if not re.match(r"^[^@\s]+@[^@\s]+\.[^@\s]+$", email):
        return jsonify({"error": "Please enter a valid email address."}), 400

    inquiry_id = insert_and_get_id(
        """
        INSERT INTO contact_inquiries (name, email, subject, message, status, created_at)
        VALUES (?, ?, ?, ?, 'Open', ?)
        """,
        (name, email, subject, message, now_str()),
        pk_col="inquiry_id",
    )
    return jsonify(
        {
            "message": "Thank you! Your inquiry has been received. Our team at Rana Traders will respond shortly.",
            "inquiry_id": inquiry_id,
        }
    ), 201


@support_bp.route("/store-info", methods=["GET"])
def store_info():
    return jsonify(
        {
            "store_name": Config.STORE_NAME,
            "company": Config.STORE_COMPANY,
            "address": Config.STORE_ADDRESS,
            "phone": Config.STORE_PHONE,
            "whatsapp": Config.STORE_WHATSAPP,
            "email": Config.STORE_EMAIL,
            "hours": "Monday – Sunday, 9:00 AM – 9:00 PM PKT",
        }
    ), 200
