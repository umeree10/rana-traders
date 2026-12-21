"""
Local Launcher for Rana Traders.
Run with: python run.py
"""
import os
from backend.app import create_app
from backend.db import db_mode_label

app = create_app()

if __name__ == "__main__":
    port = int(os.getenv("PORT", "8000"))
    print("=" * 60)
    print("  Rana Traders (Private) Ltd — Local Server")
    print(f"  Database Mode : {db_mode_label()}")
    print(f"  Storefront    : http://127.0.0.1:{port}")
    print(f"  Staff Portal  : http://127.0.0.1:{port}/admin.html")
    print("=" * 60)
    app.run(host="127.0.0.1", port=port, debug=False, use_reloader=False, threaded=True)
