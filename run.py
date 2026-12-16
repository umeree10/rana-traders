"""
Local Launcher for Rana Traders.
Run with: python run.py
"""
from backend.app import create_app
from backend.db import db_mode_label

app = create_app()

if __name__ == "__main__":
    print("=" * 60)
    print("  Rana Traders (Private) Ltd — Local Server")
    print(f"  Database Mode : {db_mode_label()}")
    print("  Storefront    : http://127.0.0.1:5000")
    print("  Staff Portal  : http://127.0.0.1:5000/admin.html")
    print("=" * 60)
    app.run(host="127.0.0.1", port=5000, debug=True)
