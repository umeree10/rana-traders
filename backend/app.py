import os
from pathlib import Path
from flask import Flask, jsonify, request, send_from_directory
from flask_cors import CORS

from backend.config import Config
from backend.db import close_request_connection
from backend.schema import init_db
from backend.routes.auth_routes import auth_bp
from backend.routes.catalog_routes import catalog_bp
from backend.routes.shop_routes import shop_bp
from backend.routes.support_routes import support_bp
from backend.routes.admin_routes import admin_bp

PUBLIC_DIR = Path(__file__).resolve().parent.parent / "public"

# Public read-only catalog endpoints safe to cache briefly on Vercel's Edge CDN
PUBLIC_CACHEABLE_PATHS = {
    "/api/home",
    "/api/products",
    "/api/categories",
    "/api/brands",
    "/api/tariff",
    "/api/faqs",
}


def create_app():
    """Creates and configures the Flask app for both local offline use and Vercel serverless."""
    app = Flask(__name__, static_folder=str(PUBLIC_DIR), static_url_path="")
    app.config["SECRET_KEY"] = Config.SECRET_KEY
    app.config["JSON_SORT_KEYS"] = False

    CORS(app, supports_credentials=True)

    # Always close the shared per-request DB connection cleanly when a request finishes
    app.teardown_appcontext(close_request_connection)

    # Make sure all 3NF tables exist and starter data is seeded on first boot
    init_db()

    # Register modular API blueprints
    app.register_blueprint(auth_bp)
    app.register_blueprint(catalog_bp)
    app.register_blueprint(shop_bp)
    app.register_blueprint(support_bp)
    app.register_blueprint(admin_bp)

    @app.after_request
    def apply_cache_headers(response):
        if request.method == "GET" and response.status_code == 200:
            if request.path in PUBLIC_CACHEABLE_PATHS:
                response.headers["Cache-Control"] = "public, max-age=15, s-maxage=60, stale-while-revalidate=300"
        return response

    @app.route("/api/health", methods=["GET"])
    def health():
        return jsonify({"status": "ok", "store": "Rana Traders"}), 200

    # Serve pure HTML/CSS/JS pages cleanly from /public
    @app.route("/", defaults={"path": "index.html"})
    @app.route("/<path:path>")
    def serve_frontend(path):
        if path.startswith("api/"):
            return jsonify({"error": "API route not found."}), 404

        target = PUBLIC_DIR / path
        if target.is_file():
            return send_from_directory(str(PUBLIC_DIR), path)

        # Support clean extensionless URLs like /catalog -> catalog.html
        html_candidate = PUBLIC_DIR / f"{path}.html"
        if html_candidate.is_file():
            return send_from_directory(str(PUBLIC_DIR), f"{path}.html")

        return send_from_directory(str(PUBLIC_DIR), "index.html")

    return app
