"""
Local Offline Launcher for Rana Electronics System (RES).
Run with: python run.py
"""
from backend.app import create_app
from backend.db import db_mode_label

app = create_app()

if __name__ == "__main__":
    print("=" * 60)
    print("  Rana Electronics System (RES) — Rana Traders (Pvt) Ltd")
    print(f"  Database Mode : {db_mode_label()}")
    print("  Storefront    : http://127.0.0.1:5000")
    print("  Admin Panel   : http://127.0.0.1:5000/admin.html")
    print("  Demo Admin    : admin@ranatraders.pk / admin123")
    print("  Demo Customer : raheel@example.com / customer123")
    print("=" * 60)
    app.run(host="127.0.0.1", port=5000, debug=True)
