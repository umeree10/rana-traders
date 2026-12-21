import csv
import io
import json
import re
from datetime import date, timedelta

from flask import Blueprint, Response, jsonify, request

from backend.auth import (
    admin_required,
    get_current_user,
    hash_password,
    now_str,
    send_and_log_notification,
    validate_password_strength,
)
from backend.db import db_mode_label, execute, insert_and_get_id, query_all, query_one

admin_bp = Blueprint("admin", __name__, url_prefix="/api/admin")


def _slugify(text):
    slug = re.sub(r"[^a-z0-9]+", "-", (text or "").lower()).strip("-")
    return slug or "category"


def _trigger_price_drop_alerts(item_id, item_name, old_price, new_price):
    """
    Whenever admin reduces an item's price, check all active customer price alerts
    for that item and fire notifications for every matching target price (FR-244 / FR-264).
    """
    if new_price >= old_price:
        return 0

    alerts = query_all(
        """
        SELECT pa.alert_id, pa.user_id, pa.target_price, u.email, u.full_name
        FROM price_alerts pa
        JOIN users u ON u.user_id = pa.user_id
        WHERE pa.item_id = ? AND pa.is_notified = 0 AND pa.target_price >= ?
        """,
        (item_id, new_price),
    )
    for a in alerts:
        send_and_log_notification(
            a["user_id"],
            "Price Drop Alert",
            f"Price Dropped: {item_name}",
            f"Good news {a['full_name']}! {item_name} dropped from Rs. {int(old_price):,} to Rs. {int(new_price):,} (your target: Rs. {int(a['target_price']):,}). View product: /product.html?id={item_id}",
            channel="Email",
            recipient_email=a["email"],
        )
        execute("UPDATE price_alerts SET is_notified = 1 WHERE alert_id = ?", (a["alert_id"],))
    return len(alerts)


# --- Module 16.1: Admin Dashboard Summary ---

@admin_bp.route("/dashboard", methods=["GET"])
@admin_required
def dashboard_summary():
    total_products = query_one("SELECT COUNT(*) AS cnt FROM items WHERE status != 'Deleted'")["cnt"]
    total_orders = query_one("SELECT COUNT(*) AS cnt FROM orders")["cnt"]
    total_customers = query_one("SELECT COUNT(*) AS cnt FROM users WHERE role = 'Customer'")["cnt"]
    revenue_row = query_one("SELECT COALESCE(SUM(total_amount), 0) AS rev FROM orders WHERE status != 'Cancelled'")
    active_dealers = query_one("SELECT COUNT(*) AS cnt FROM dealers WHERE status = 'Active'")["cnt"]
    total_drivers = query_one("SELECT COUNT(*) AS cnt FROM drivers")["cnt"]

    status_counts = query_all("SELECT status, COUNT(*) AS cnt FROM orders GROUP BY status")
    orders_by_status = {
        "Pending": 0,
        "Processing": 0,
        "Shipped": 0,
        "Out for Delivery": 0,
        "Delivered": 0,
        "Cancelled": 0,
    }
    for row in status_counts:
        orders_by_status[row["status"]] = int(row["cnt"])

    recent_orders = query_all(
        """
        SELECT o.order_id, o.order_number, o.total_amount, o.status, o.created_at,
               COALESCE(NULLIF(o.customer_name, ''), u.full_name, 'Guest Customer') AS customer_name,
               p.payment_method
        FROM orders o
        LEFT JOIN users u ON u.user_id = o.user_id
        LEFT JOIN payments p ON p.order_id = o.order_id
        ORDER BY o.order_id DESC
        LIMIT 8
        """
    )

    top_products = query_all(
        """
        SELECT i.item_id, i.item_name, b.brand_name, i.price,
               COALESCE(SUM(oi.quantity), 0) AS units_sold,
               COALESCE(SUM(oi.quantity * oi.unit_price), 0) AS sales_revenue
        FROM items i
        JOIN brands b ON b.brand_id = i.brand_id
        LEFT JOIN order_items oi ON oi.item_id = i.item_id
        LEFT JOIN orders o ON o.order_id = oi.order_id AND o.status != 'Cancelled'
        WHERE i.status != 'Deleted'
        GROUP BY i.item_id, i.item_name, b.brand_name, i.price
        ORDER BY units_sold DESC, sales_revenue DESC
        LIMIT 6
        """
    )

    low_stock = query_all(
        """
        SELECT i.item_id, i.item_code, i.item_name, i.stock_quantity, i.status, b.brand_name
        FROM items i
        JOIN brands b ON b.brand_id = i.brand_id
        WHERE i.status != 'Deleted' AND i.stock_quantity <= 5
        ORDER BY i.stock_quantity ASC
        """
    )

    tariff = query_one(
        """
        SELECT t.rate_per_unit, t.updated_at, u.full_name AS updated_by
        FROM tariff_rates t
        LEFT JOIN users u ON u.user_id = t.updated_by_user_id
        ORDER BY t.rate_id DESC LIMIT 1
        """
    )

    return jsonify(
        {
            "store_name": "Rana Traders",
            "kpis": {
                "total_products": int(total_products),
                "total_orders": int(total_orders),
                "total_customers": int(total_customers),
                "total_revenue": float(revenue_row["rev"] or 0),
                "active_dealers": int(active_dealers),
                "total_drivers": int(total_drivers),
            },
            "orders_by_status": orders_by_status,
            "recent_orders": recent_orders,
            "top_products": top_products,
            "low_stock": low_stock,
            "tariff": tariff,
        }
    ), 200


# --- Module 1 (Admin): User Management ---

@admin_bp.route("/users", methods=["GET"])
@admin_required
def admin_list_users():
    q = (request.args.get("q") or "").strip()
    role = (request.args.get("role") or "").strip()
    status = (request.args.get("status") or "").strip()

    where = ["1=1"]
    params = []
    if q:
        like = f"%{q}%"
        where.append("(LOWER(full_name) LIKE LOWER(?) OR LOWER(email) LIKE LOWER(?) OR LOWER(username) LIKE LOWER(?) OR phone LIKE ?)")
        params.extend([like, like, like, like])
    if role:
        where.append("LOWER(role) = LOWER(?)")
        params.append(role)
    if status:
        where.append("LOWER(status) = LOWER(?)")
        params.append(status)

    rows = query_all(
        f"""
        SELECT user_id, full_name, username, role, phone, email, address, loyalty_points, status, created_at
        FROM users
        WHERE {' AND '.join(where)}
        ORDER BY user_id DESC
        """,
        tuple(params),
    )
    return jsonify({"users": rows}), 200


@admin_bp.route("/users", methods=["POST"])
@admin_required
def admin_add_user():
    data = request.get_json(silent=True) or {}
    full_name = (data.get("full_name") or "").strip()
    username = (data.get("username") or "").strip()
    email = (data.get("email") or "").strip().lower()
    phone = (data.get("phone") or "").strip()
    role = (data.get("role") or "Customer").strip()
    address = (data.get("address") or "").strip()
    password = data.get("password") or ""

    if not full_name or not username or not email or not phone or not password:
        return jsonify({"error": "Full name, username, email, phone, and password are required."}), 400

    pw_err = validate_password_strength(password)
    if pw_err:
        return jsonify({"error": pw_err}), 400

    if query_one("SELECT user_id FROM users WHERE LOWER(email) = LOWER(?) OR LOWER(username) = LOWER(?)", (email, username)):
        return jsonify({"error": "Username or email is already in use."}), 409

    uid = insert_and_get_id(
        """
        INSERT INTO users (full_name, username, password_hash, role, phone, email, address, loyalty_points, status, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, 0, 'Active', ?)
        """,
        (full_name, username, hash_password(password), role, phone, email, address, now_str()),
        pk_col="user_id",
    )
    return jsonify({"message": "User created successfully.", "user_id": uid}), 201


@admin_bp.route("/users/<int:user_id>", methods=["PUT"])
@admin_required
def admin_update_user(user_id):
    existing = query_one("SELECT * FROM users WHERE user_id = ?", (user_id,))
    if not existing:
        return jsonify({"error": "User not found."}), 404

    data = request.get_json(silent=True) or {}
    full_name = (data.get("full_name") or existing["full_name"]).strip()
    role = (data.get("role") or existing["role"]).strip()
    phone = (data.get("phone") or existing["phone"]).strip()
    email = (data.get("email") or existing["email"]).strip().lower()
    address = (data.get("address") if data.get("address") is not None else existing["address"]).strip()

    if (
        full_name == existing["full_name"]
        and role == existing["role"]
        and phone == existing["phone"]
        and email == existing["email"]
        and address == existing["address"]
    ):
        return jsonify({"error": "No changes detected."}), 400

    dup = query_one("SELECT user_id FROM users WHERE LOWER(email) = LOWER(?) AND user_id != ?", (email, user_id))
    if dup:
        return jsonify({"error": "Another user already uses that email."}), 409

    execute(
        "UPDATE users SET full_name = ?, role = ?, phone = ?, email = ?, address = ? WHERE user_id = ?",
        (full_name, role, phone, email, address, user_id),
    )
    return jsonify({"message": "User record updated successfully."}), 200


@admin_bp.route("/users/<int:user_id>/toggle-block", methods=["POST"])
@admin_required
def admin_toggle_block_user(user_id):
    current = get_current_user()
    if current["user_id"] == user_id:
        return jsonify({"error": "You cannot block your own admin account."}), 400

    u = query_one("SELECT status FROM users WHERE user_id = ?", (user_id,))
    if not u:
        return jsonify({"error": "User not found."}), 404

    next_status = "Blocked" if u["status"] == "Active" else "Active"
    execute("UPDATE users SET status = ? WHERE user_id = ?", (next_status, user_id))
    return jsonify({"message": f"User status updated to {next_status}.", "status": next_status}), 200


@admin_bp.route("/users/<int:user_id>", methods=["DELETE"])
@admin_required
def admin_delete_user(user_id):
    current = get_current_user()
    if current["user_id"] == user_id:
        return jsonify({"error": "You cannot delete your own logged-in admin account."}), 400

    has_orders = query_one("SELECT COUNT(*) AS cnt FROM orders WHERE user_id = ?", (user_id,))
    if has_orders and int(has_orders["cnt"]) > 0:
        return jsonify({"error": "Cannot delete a customer who has existing order records. Block the account instead."}), 400

    execute("DELETE FROM users WHERE user_id = ?", (user_id,))
    return jsonify({"message": "User account deleted."}), 200


# --- Module 2: Item Management & Inventory Report ---

@admin_bp.route("/items", methods=["GET"])
@admin_required
def admin_list_items():
    q = (request.args.get("q") or "").strip()
    category_id = request.args.get("category_id", type=int)
    brand_id = request.args.get("brand_id", type=int)
    stock_status = (request.args.get("stock_status") or "").strip()

    where = ["i.status != 'Deleted'"]
    params = []
    if q:
        like = f"%{q}%"
        where.append(
            "(LOWER(i.item_name) LIKE LOWER(?) OR LOWER(i.item_code) LIKE LOWER(?) "
            "OR LOWER(c.category_name) LIKE LOWER(?) OR LOWER(b.brand_name) LIKE LOWER(?))"
        )
        params.extend([like, like, like, like])
    if category_id:
        where.append("i.category_id = ?")
        params.append(category_id)
    if brand_id:
        where.append("i.brand_id = ?")
        params.append(brand_id)
    if stock_status == "in_stock":
        where.append("i.stock_quantity > 5")
    elif stock_status == "low_stock":
        where.append("i.stock_quantity > 0 AND i.stock_quantity <= 5")
    elif stock_status == "out_of_stock":
        where.append("i.stock_quantity = 0")

    rows = query_all(
        f"""
        SELECT i.*, c.category_name, b.brand_name, d.dealer_name, d.company_name AS dealer_company,
               (SELECT image_path FROM item_images WHERE item_id = i.item_id ORDER BY is_primary DESC LIMIT 1) AS image
        FROM items i
        JOIN categories c ON c.category_id = i.category_id
        JOIN brands b ON b.brand_id = i.brand_id
        LEFT JOIN dealers d ON d.dealer_id = i.dealer_id
        WHERE {' AND '.join(where)}
        ORDER BY i.item_id DESC
        """,
        tuple(params),
    )

    for r in rows:
        imgs = query_all("SELECT image_path FROM item_images WHERE item_id = ? ORDER BY is_primary DESC, image_id ASC", (r["item_id"],))
        r["images"] = [im["image_path"] for im in imgs]
        try:
            r["specs"] = json.loads(r.get("specs_json") or "{}")
        except Exception:
            r["specs"] = {}

    total_items = len(rows)
    in_stock = sum(1 for r in rows if int(r["stock_quantity"]) > 0)
    out_of_stock = sum(1 for r in rows if int(r["stock_quantity"]) == 0)
    low_stock_cnt = sum(1 for r in rows if 0 < int(r["stock_quantity"]) <= 5)

    return jsonify(
        {
            "items": rows,
            "summary": {
                "total": total_items,
                "in_stock": in_stock,
                "out_of_stock": out_of_stock,
                "low_stock": low_stock_cnt,
            },
        }
    ), 200


@admin_bp.route("/items", methods=["POST"])
@admin_required
def admin_add_item():
    data = request.get_json(silent=True) or {}
    name = (data.get("item_name") or "").strip()
    category_id = data.get("category_id")
    brand_id = data.get("brand_id")
    dealer_id = data.get("dealer_id") or None
    price = data.get("price")
    original_price = data.get("original_price") or None
    stock_quantity = int(data.get("stock_quantity") or 0)
    wattage = data.get("wattage") or None
    capacity = (data.get("capacity") or "").strip()
    room_size = (data.get("room_size") or "Medium").strip()
    description = (data.get("description") or "").strip()
    is_featured = 1 if data.get("is_featured") else 0
    specs = data.get("specs") or {}
    images = data.get("images") or []

    if not name or not category_id or not brand_id or price is None:
        return jsonify({"error": "Item name, category, brand, and price are required."}), 400

    try:
        price = float(price)
        if price <= 0:
            raise ValueError
    except (TypeError, ValueError):
        return jsonify({"error": "Price must be a valid positive number."}), 400

    # Auto-generate unique Item ID code (FR-041)
    cnt = query_one("SELECT COUNT(*) AS cnt FROM items")["cnt"]
    item_code = f"RES-IT-{1001 + int(cnt)}"
    while query_one("SELECT item_id FROM items WHERE item_code = ?", (item_code,)):
        item_code += "X"

    status = "Out of Stock" if stock_quantity <= 0 else "Active"
    specs_str = json.dumps(specs) if isinstance(specs, dict) else str(specs)

    item_id = insert_and_get_id(
        """
        INSERT INTO items (
            item_code, item_name, category_id, brand_id, dealer_id, price, original_price,
            stock_quantity, wattage, capacity, room_size, specs_json, description, is_featured, status, created_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            item_code,
            name,
            int(category_id),
            int(brand_id),
            int(dealer_id) if dealer_id else None,
            price,
            float(original_price) if original_price else None,
            max(0, stock_quantity),
            int(wattage) if wattage else None,
            capacity,
            room_size,
            specs_str,
            description,
            is_featured,
            status,
            now_str(),
        ),
        pk_col="item_id",
    )

    clean_imgs = [im.strip() for im in images if isinstance(im, str) and im.strip()]
    if not clean_imgs:
        clean_imgs = ["/images/prod-ac-white.png"]
    for idx, path in enumerate(clean_imgs):
        execute(
            "INSERT INTO item_images (item_id, image_path, is_primary) VALUES (?, ?, ?)",
            (item_id, path, 1 if idx == 0 else 0),
        )

    return jsonify({"message": f"Item added successfully ({item_code}) and live on storefront!", "item_id": item_id}), 201


@admin_bp.route("/items/<int:item_id>", methods=["PUT"])
@admin_required
def admin_update_item(item_id):
    existing = query_one("SELECT * FROM items WHERE item_id = ? AND status != 'Deleted'", (item_id,))
    if not existing:
        return jsonify({"error": "Item not found."}), 404

    data = request.get_json(silent=True) or {}
    name = (data.get("item_name") or existing["item_name"]).strip()
    category_id = int(data.get("category_id") or existing["category_id"])
    brand_id = int(data.get("brand_id") or existing["brand_id"])
    dealer_id = data.get("dealer_id") if "dealer_id" in data else existing["dealer_id"]
    dealer_id = int(dealer_id) if dealer_id else None
    new_price = float(data.get("price") if data.get("price") is not None else existing["price"])
    orig_price = data.get("original_price") if "original_price" in data else existing["original_price"]
    orig_price = float(orig_price) if orig_price else None
    stock_qty = max(0, int(data.get("stock_quantity") if data.get("stock_quantity") is not None else existing["stock_quantity"]))
    wattage = data.get("wattage") if "wattage" in data else existing["wattage"]
    wattage = int(wattage) if wattage else None
    capacity = (data.get("capacity") if data.get("capacity") is not None else existing["capacity"]).strip()
    room_size = (data.get("room_size") or existing["room_size"] or "Medium").strip()
    description = (data.get("description") if data.get("description") is not None else existing["description"]).strip()
    is_featured = int(bool(data.get("is_featured"))) if "is_featured" in data else existing["is_featured"]
    specs = data.get("specs")
    specs_str = json.dumps(specs) if isinstance(specs, dict) else existing["specs_json"]

    # Auto mark Out of Stock when stock hits 0 (FR-059)
    status = "Out of Stock" if stock_qty == 0 else "Active"

    old_price = float(existing["price"])
    execute(
        """
        UPDATE items
        SET item_name = ?, category_id = ?, brand_id = ?, dealer_id = ?, price = ?, original_price = ?,
            stock_quantity = ?, wattage = ?, capacity = ?, room_size = ?, specs_json = ?,
            description = ?, is_featured = ?, status = ?
        WHERE item_id = ?
        """,
        (
            name,
            category_id,
            brand_id,
            dealer_id,
            new_price,
            orig_price,
            stock_qty,
            wattage,
            capacity,
            room_size,
            specs_str,
            description,
            is_featured,
            status,
            item_id,
        ),
    )

    if isinstance(data.get("images"), list) and data["images"]:
        execute("DELETE FROM item_images WHERE item_id = ?", (item_id,))
        for idx, path in enumerate([im.strip() for im in data["images"] if isinstance(im, str) and im.strip()]):
            execute("INSERT INTO item_images (item_id, image_path, is_primary) VALUES (?, ?, ?)", (item_id, path, 1 if idx == 0 else 0))

    triggered = _trigger_price_drop_alerts(item_id, name, old_price, new_price)
    note = f" ({triggered} price-drop alert(s) triggered!)" if triggered else ""
    return jsonify({"message": f"Item updated successfully.{note}"}), 200


@admin_bp.route("/items/<int:item_id>", methods=["DELETE"])
@admin_required
def admin_delete_item(item_id):
    # FR-066: Block deleting an item that is inside active Pending/Processing orders
    active = query_one(
        """
        SELECT COUNT(*) AS cnt
        FROM order_items oi
        JOIN orders o ON o.order_id = oi.order_id
        WHERE oi.item_id = ? AND o.status IN ('Pending', 'Processing', 'Shipped', 'Out for Delivery')
        """,
        (item_id,),
    )
    if active and int(active["cnt"]) > 0:
        return jsonify({"error": "Cannot delete item with active pending or processing orders."}), 400

    # FR-067: Soft delete keeps past customer order history intact
    execute("UPDATE items SET status = 'Deleted' WHERE item_id = ?", (item_id,))
    return jsonify({"message": "Item removed from storefront (archived in database)."}), 200


@admin_bp.route("/items/export.csv", methods=["GET"])
@admin_required
def export_items_csv():
    rows = query_all(
        """
        SELECT i.item_code, i.item_name, c.category_name, b.brand_name, i.price, i.stock_quantity, i.wattage, i.status
        FROM items i
        JOIN categories c ON c.category_id = i.category_id
        JOIN brands b ON b.brand_id = i.brand_id
        WHERE i.status != 'Deleted'
        ORDER BY i.item_id ASC
        """
    )
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(["Item Code", "Item Name", "Category", "Brand", "Price (PKR)", "Stock Qty", "Wattage (W)", "Status"])
    for r in rows:
        writer.writerow([r["item_code"], r["item_name"], r["category_name"], r["brand_name"], r["price"], r["stock_quantity"], r["wattage"] or "", r["status"]])

    return Response(
        buf.getvalue(),
        mimetype="text/csv",
        headers={"Content-Disposition": "attachment; filename=rana_traders_inventory_report.csv"},
    )


# --- Module 6 (Admin): Order Management ---

@admin_bp.route("/orders", methods=["GET"])
@admin_required
def admin_list_orders():
    status = (request.args.get("status") or "").strip()
    q = (request.args.get("q") or "").strip()
    start_date = (request.args.get("start_date") or "").strip()
    end_date = (request.args.get("end_date") or "").strip()

    where = ["1=1"]
    params = []
    if status:
        where.append("o.status = ?")
        params.append(status)
    if q:
        like = f"%{q}%"
        where.append("(LOWER(o.order_number) LIKE LOWER(?) OR LOWER(COALESCE(NULLIF(o.customer_name, ''), u.full_name, '')) LIKE LOWER(?) OR LOWER(COALESCE(NULLIF(o.customer_email, ''), u.email, '')) LIKE LOWER(?))")
        params.extend([like, like, like])
    if start_date:
        where.append("SUBSTR(o.created_at, 1, 10) >= ?")
        params.append(start_date)
    if end_date:
        where.append("SUBSTR(o.created_at, 1, 10) <= ?")
        params.append(end_date)

    rows = query_all(
        f"""
        SELECT o.*,
               COALESCE(NULLIF(o.customer_name, ''), u.full_name, 'Guest Customer') AS customer_name,
               COALESCE(NULLIF(o.customer_email, ''), u.email, '') AS customer_email,
               p.payment_method, p.transaction_id, p.status AS payment_status,
               od.driver_id, d.full_name AS driver_name, od.delivery_status
        FROM orders o
        LEFT JOIN users u ON u.user_id = o.user_id
        LEFT JOIN payments p ON p.order_id = o.order_id
        LEFT JOIN order_drivers od ON od.order_id = o.order_id
        LEFT JOIN drivers d ON d.driver_id = od.driver_id
        WHERE {' AND '.join(where)}
        ORDER BY o.order_id DESC
        """,
        tuple(params),
    )
    return jsonify({"orders": rows}), 200


@admin_bp.route("/orders/<int:order_id>/status", methods=["PUT"])
@admin_required
def admin_update_order_status(order_id):
    data = request.get_json(silent=True) or {}
    new_status = (data.get("status") or "").strip()
    reason = (data.get("cancel_reason") or "").strip()
    valid = ("Pending", "Processing", "Shipped", "Out for Delivery", "Delivered", "Cancelled")
    if new_status not in valid:
        return jsonify({"error": "Invalid order status."}), 400

    order = query_one(
        """
        SELECT o.*,
               COALESCE(NULLIF(o.customer_email, ''), u.email, '') AS customer_email,
               COALESCE(NULLIF(o.customer_name, ''), u.full_name, 'Guest Customer') AS customer_name
        FROM orders o LEFT JOIN users u ON u.user_id = o.user_id
        WHERE o.order_id = ?
        """,
        (order_id,),
    )
    if not order:
        return jsonify({"error": "Order not found."}), 404

    execute("UPDATE orders SET status = ?, cancel_reason = ? WHERE order_id = ?", (new_status, reason, order_id))

    if new_status == "Delivered":
        execute("UPDATE payments SET status = 'Paid', paid_at = COALESCE(paid_at, ?) WHERE order_id = ?", (now_str(), order_id))
        assign = query_one("SELECT driver_id FROM order_drivers WHERE order_id = ?", (order_id,))
        if assign:
            execute(
                "UPDATE order_drivers SET delivery_status = 'Delivered', delivered_at = ? WHERE order_id = ?",
                (now_str(), order_id),
            )
            execute("UPDATE drivers SET status = 'Available' WHERE driver_id = ?", (assign["driver_id"],))

    if order["user_id"]:
        send_and_log_notification(
            order["user_id"],
            "Order Status",
            f"Order {order['order_number']} is now {new_status}",
            f"Hello {order['customer_name']}, your Rana Traders order {order['order_number']} status was updated to '{new_status}'.",
            channel="Email",
            recipient_email=order["customer_email"],
        )
        if new_status in ("Out for Delivery", "Delivered"):
            send_and_log_notification(
                order["user_id"],
                "Delivery Alert",
                f"SMS Alert: Order {order['order_number']} {new_status}",
                f"Rana Traders SMS: Order {order['order_number']} is {new_status}. Helpline: 0300-7780200.",
                channel="SMS",
            )

    return jsonify({"message": f"Order {order['order_number']} updated to {new_status}."}), 200


# --- Module 7: Delivery & Shipment Management (Drivers) ---

@admin_bp.route("/drivers", methods=["GET"])
@admin_required
def admin_list_drivers():
    q = (request.args.get("q") or "").strip()
    where = ["1=1"]
    params = []
    if q:
        like = f"%{q}%"
        where.append("(LOWER(full_name) LIKE LOWER(?) OR phone LIKE ? OR LOWER(city) LIKE LOWER(?))")
        params.extend([like, like, like])

    drivers = query_all(f"SELECT * FROM drivers WHERE {' AND '.join(where)} ORDER BY driver_id DESC", tuple(params))
    for dr in drivers:
        active_order = query_one(
            """
            SELECT od.assignment_id, od.order_id, o.order_number, o.delivery_address, od.delivery_status
            FROM order_drivers od
            JOIN orders o ON o.order_id = od.order_id
            WHERE od.driver_id = ? AND od.delivery_status != 'Delivered'
            ORDER BY od.assignment_id DESC LIMIT 1
            """,
            (dr["driver_id"],),
        )
        dr["active_assignment"] = active_order
    return jsonify({"drivers": drivers}), 200


@admin_bp.route("/drivers", methods=["POST"])
@admin_required
def admin_add_driver():
    data = request.get_json(silent=True) or {}
    full_name = (data.get("full_name") or "").strip()
    phone = (data.get("phone") or "").strip()
    cnic = (data.get("cnic") or "").strip()
    vehicle = (data.get("vehicle_number") or "").strip()
    city = (data.get("city") or "").strip()

    if not full_name or not phone or not cnic or not vehicle or not city:
        return jsonify({"error": "All driver fields (name, phone, CNIC, vehicle number, city) are required."}), 400

    if query_one("SELECT driver_id FROM drivers WHERE phone = ? OR cnic = ?", (phone, cnic)):
        return jsonify({"error": "A driver with this CNIC or phone number is already registered."}), 409

    did = insert_and_get_id(
        "INSERT INTO drivers (full_name, phone, cnic, vehicle_number, city, status) VALUES (?, ?, ?, ?, ?, 'Available')",
        (full_name, phone, cnic, vehicle, city),
        pk_col="driver_id",
    )
    return jsonify({"message": "Delivery driver added successfully.", "driver_id": did}), 201


@admin_bp.route("/drivers/<int:driver_id>", methods=["PUT"])
@admin_required
def admin_update_driver(driver_id):
    dr = query_one("SELECT * FROM drivers WHERE driver_id = ?", (driver_id,))
    if not dr:
        return jsonify({"error": "Driver not found."}), 404

    data = request.get_json(silent=True) or {}
    full_name = (data.get("full_name") or dr["full_name"]).strip()
    phone = (data.get("phone") or dr["phone"]).strip()
    vehicle = (data.get("vehicle_number") or dr["vehicle_number"]).strip()
    city = (data.get("city") or dr["city"]).strip()
    status = (data.get("status") or dr["status"]).strip()

    execute(
        "UPDATE drivers SET full_name = ?, phone = ?, vehicle_number = ?, city = ?, status = ? WHERE driver_id = ?",
        (full_name, phone, vehicle, city, status, driver_id),
    )
    return jsonify({"message": "Driver updated successfully."}), 200


@admin_bp.route("/drivers/<int:driver_id>", methods=["DELETE"])
@admin_required
def admin_delete_driver(driver_id):
    # FR-160: Do not allow deleting a driver who currently has an active assigned order
    busy = query_one(
        "SELECT COUNT(*) AS cnt FROM order_drivers WHERE driver_id = ? AND delivery_status != 'Delivered'",
        (driver_id,),
    )
    if busy and int(busy["cnt"]) > 0:
        return jsonify({"error": "Cannot delete driver with active assigned orders."}), 400

    execute("DELETE FROM drivers WHERE driver_id = ?", (driver_id,))
    return jsonify({"message": "Driver deleted successfully."}), 200


@admin_bp.route("/orders/<int:order_id>/assign-driver", methods=["POST"])
@admin_required
def admin_assign_driver(order_id):
    data = request.get_json(silent=True) or {}
    driver_id = data.get("driver_id")
    if not driver_id:
        return jsonify({"error": "Please select an available driver."}), 400

    order = query_one(
        """
        SELECT o.*,
               COALESCE(NULLIF(o.customer_email, ''), u.email, '') AS customer_email,
               COALESCE(NULLIF(o.customer_name, ''), u.full_name, 'Guest Customer') AS customer_name
        FROM orders o LEFT JOIN users u ON u.user_id = o.user_id WHERE o.order_id = ?
        """,
        (order_id,),
    )
    driver = query_one("SELECT * FROM drivers WHERE driver_id = ?", (driver_id,))
    if not order or not driver:
        return jsonify({"error": "Order or driver not found."}), 404

    execute("DELETE FROM order_drivers WHERE order_id = ?", (order_id,))
    insert_and_get_id(
        """
        INSERT INTO order_drivers (order_id, driver_id, assigned_at, delivery_status)
        VALUES (?, ?, ?, 'Out for Delivery')
        """,
        (order_id, driver_id, now_str()),
        pk_col="assignment_id",
    )
    execute("UPDATE drivers SET status = 'On Delivery' WHERE driver_id = ?", (driver_id,))
    execute("UPDATE orders SET status = 'Out for Delivery' WHERE order_id = ?", (order_id,))

    if order["user_id"]:
        send_and_log_notification(
            order["user_id"],
            "Delivery Alert",
            f"Driver Assigned to Order {order['order_number']}",
            f"Your order {order['order_number']} is Out for Delivery with driver {driver['full_name']} ({driver['phone']}, Vehicle {driver['vehicle_number']}).",
            channel="SMS",
            recipient_email=order["customer_email"],
        )
    return jsonify({"message": f"Order {order['order_number']} assigned to {driver['full_name']} (Out for Delivery)."}), 200


@admin_bp.route("/drivers/<int:driver_id>/confirm-delivery", methods=["POST"])
@admin_required
def admin_confirm_delivery(driver_id):
    """Confirms delivery from driver, sets order to Delivered and frees driver back to Available (FR-168)."""
    assign = query_one(
        "SELECT * FROM order_drivers WHERE driver_id = ? AND delivery_status != 'Delivered' ORDER BY assignment_id DESC LIMIT 1",
        (driver_id,),
    )
    if not assign:
        return jsonify({"error": "This driver has no active delivery to confirm."}), 400

    order = query_one(
        "SELECT o.*, COALESCE(NULLIF(o.customer_email, ''), u.email, '') AS customer_email FROM orders o LEFT JOIN users u ON u.user_id = o.user_id WHERE o.order_id = ?",
        (assign["order_id"],),
    )
    ts = now_str()
    execute("UPDATE order_drivers SET delivery_status = 'Delivered', delivered_at = ? WHERE assignment_id = ?", (ts, assign["assignment_id"]))
    execute("UPDATE drivers SET status = 'Available' WHERE driver_id = ?", (driver_id,))
    execute("UPDATE orders SET status = 'Delivered' WHERE order_id = ?", (assign["order_id"],))
    execute("UPDATE payments SET status = 'Paid', paid_at = COALESCE(paid_at, ?) WHERE order_id = ?", (ts, assign["order_id"]))

    if order and order["user_id"]:
        send_and_log_notification(
            order["user_id"],
            "Delivery Alert",
            f"Order {order['order_number']} Delivered!",
            f"Your order {order['order_number']} has been delivered successfully. Thank you for choosing Rana Traders!",
            channel="SMS",
            recipient_email=order["customer_email"],
        )

    return jsonify({"message": "Delivery confirmed! Order marked as Delivered and driver is now Available."}), 200


# --- Module 10: Dealer Management ---

@admin_bp.route("/dealers", methods=["GET"])
@admin_required
def admin_list_dealers():
    q = (request.args.get("q") or "").strip()
    status = (request.args.get("status") or "").strip()
    where = ["1=1"]
    params = []
    if q:
        like = f"%{q}%"
        where.append("(LOWER(dealer_name) LIKE LOWER(?) OR LOWER(company_name) LIKE LOWER(?) OR LOWER(city) LIKE LOWER(?))")
        params.extend([like, like, like])
    if status:
        where.append("LOWER(status) = LOWER(?)")
        params.append(status)

    dealers = query_all(f"SELECT * FROM dealers WHERE {' AND '.join(where)} ORDER BY dealer_id DESC", tuple(params))
    for d in dealers:
        brands = query_all(
            """
            SELECT b.brand_id, b.brand_name
            FROM dealer_brands db JOIN brands b ON b.brand_id = db.brand_id
            WHERE db.dealer_id = ?
            """,
            (d["dealer_id"],),
        )
        d["brands"] = brands
    return jsonify({"dealers": dealers}), 200


@admin_bp.route("/dealers", methods=["POST"])
@admin_required
def admin_add_dealer():
    data = request.get_json(silent=True) or {}
    dealer_name = (data.get("dealer_name") or "").strip()
    company_name = (data.get("company_name") or "").strip()
    phone = (data.get("phone") or "").strip()
    email = (data.get("email") or "").strip()
    city = (data.get("city") or "").strip()
    address = (data.get("address") or "").strip()
    brand_ids = data.get("brand_ids") or []

    if not dealer_name or not company_name or not phone or not email or not city or not address:
        return jsonify({"error": "All dealer details are required."}), 400

    did = insert_and_get_id(
        """
        INSERT INTO dealers (dealer_name, company_name, phone, email, city, address, status)
        VALUES (?, ?, ?, ?, ?, ?, 'Active')
        """,
        (dealer_name, company_name, phone, email, city, address),
        pk_col="dealer_id",
    )
    for bid in brand_ids:
        execute("INSERT INTO dealer_brands (dealer_id, brand_id) VALUES (?, ?)", (did, int(bid)))
    return jsonify({"message": "Dealer added successfully.", "dealer_id": did}), 201


@admin_bp.route("/dealers/<int:dealer_id>", methods=["PUT"])
@admin_required
def admin_update_dealer(dealer_id):
    d = query_one("SELECT * FROM dealers WHERE dealer_id = ?", (dealer_id,))
    if not d:
        return jsonify({"error": "Dealer not found."}), 404

    data = request.get_json(silent=True) or {}
    execute(
        """
        UPDATE dealers SET dealer_name = ?, company_name = ?, phone = ?, email = ?, city = ?, address = ?
        WHERE dealer_id = ?
        """,
        (
            (data.get("dealer_name") or d["dealer_name"]).strip(),
            (data.get("company_name") or d["company_name"]).strip(),
            (data.get("phone") or d["phone"]).strip(),
            (data.get("email") or d["email"]).strip(),
            (data.get("city") or d["city"]).strip(),
            (data.get("address") or d["address"]).strip(),
            dealer_id,
        ),
    )
    if isinstance(data.get("brand_ids"), list):
        execute("DELETE FROM dealer_brands WHERE dealer_id = ?", (dealer_id,))
        for bid in data["brand_ids"]:
            execute("INSERT INTO dealer_brands (dealer_id, brand_id) VALUES (?, ?)", (dealer_id, int(bid)))
    return jsonify({"message": "Dealer updated successfully."}), 200


@admin_bp.route("/dealers/<int:dealer_id>/toggle-status", methods=["POST"])
@admin_required
def admin_toggle_dealer(dealer_id):
    d = query_one("SELECT status FROM dealers WHERE dealer_id = ?", (dealer_id,))
    if not d:
        return jsonify({"error": "Dealer not found."}), 404
    nxt = "Inactive" if d["status"] == "Active" else "Active"
    execute("UPDATE dealers SET status = ? WHERE dealer_id = ?", (nxt, dealer_id))
    return jsonify({"message": f"Dealer marked as {nxt}.", "status": nxt}), 200


@admin_bp.route("/dealers/<int:dealer_id>", methods=["DELETE"])
@admin_required
def admin_delete_dealer(dealer_id):
    execute("DELETE FROM dealers WHERE dealer_id = ?", (dealer_id,))
    return jsonify({"message": "Dealer deleted."}), 200


# --- Module 11: Sales Management & Reports ---

@admin_bp.route("/sales/report", methods=["GET"])
@admin_required
def admin_sales_report():
    period = (request.args.get("period") or "all").strip().lower()
    category_id = request.args.get("category_id", type=int)
    brand_id = request.args.get("brand_id", type=int)

    where = ["o.status != 'Cancelled'"]
    params = []

    today = date.today()
    if period == "daily":
        where.append("SUBSTR(o.created_at, 1, 10) = ?")
        params.append(today.isoformat())
    elif period == "weekly":
        where.append("SUBSTR(o.created_at, 1, 10) >= ?")
        params.append((today - timedelta(days=7)).isoformat())
    elif period == "monthly":
        where.append("SUBSTR(o.created_at, 1, 10) >= ?")
        params.append((today - timedelta(days=30)).isoformat())
    elif period == "yearly":
        where.append("SUBSTR(o.created_at, 1, 10) >= ?")
        params.append((today - timedelta(days=365)).isoformat())

    if category_id:
        where.append("i.category_id = ?")
        params.append(category_id)
    if brand_id:
        where.append("i.brand_id = ?")
        params.append(brand_id)

    where_sql = " AND ".join(where)

    by_category = query_all(
        f"""
        SELECT c.category_name,
               COUNT(DISTINCT o.order_id) AS order_count,
               COALESCE(SUM(oi.quantity), 0) AS units_sold,
               COALESCE(SUM(oi.quantity * oi.unit_price), 0) AS revenue
        FROM order_items oi
        JOIN orders o ON o.order_id = oi.order_id
        JOIN items i ON i.item_id = oi.item_id
        JOIN categories c ON c.category_id = i.category_id
        WHERE {where_sql}
        GROUP BY c.category_name
        ORDER BY revenue DESC
        """,
        tuple(params),
    )

    by_product = query_all(
        f"""
        SELECT i.item_code, i.item_name, b.brand_name, c.category_name,
               COALESCE(SUM(oi.quantity), 0) AS units_sold,
               COALESCE(SUM(oi.quantity * oi.unit_price), 0) AS revenue
        FROM order_items oi
        JOIN orders o ON o.order_id = oi.order_id
        JOIN items i ON i.item_id = oi.item_id
        JOIN brands b ON b.brand_id = i.brand_id
        JOIN categories c ON c.category_id = i.category_id
        WHERE {where_sql}
        GROUP BY i.item_code, i.item_name, b.brand_name, c.category_name
        ORDER BY revenue DESC
        """,
        tuple(params),
    )

    total_rev = sum(float(r["revenue"]) for r in by_category)
    total_units = sum(int(r["units_sold"]) for r in by_category)

    return jsonify(
        {
            "period": period,
            "total_revenue": round(total_rev, 2),
            "total_units": total_units,
            "by_category": by_category,
            "by_product": by_product,
        }
    ), 200


# --- Module 12: Coupon Management ---

@admin_bp.route("/coupons", methods=["GET"])
@admin_required
def admin_list_coupons():
    rows = query_all("SELECT * FROM coupons ORDER BY coupon_id DESC")
    return jsonify({"coupons": rows}), 200


@admin_bp.route("/coupons", methods=["POST"])
@admin_required
def admin_add_coupon():
    data = request.get_json(silent=True) or {}
    code = (data.get("code") or "").strip().upper()
    discount_percent = data.get("discount_percent")
    expiry_date = (data.get("expiry_date") or "").strip()
    min_amount = float(data.get("minimum_order_amount") or 0)
    usage_limit = int(data.get("usage_limit") or 100)

    if not code or not discount_percent or not expiry_date:
        return jsonify({"error": "Coupon code, discount percentage, and expiry date are required."}), 400

    if query_one("SELECT coupon_id FROM coupons WHERE UPPER(code) = UPPER(?)", (code,)):
        return jsonify({"error": "Coupon code already in use."}), 409

    cid = insert_and_get_id(
        """
        INSERT INTO coupons (code, discount_percent, expiry_date, minimum_order_amount, usage_limit, usage_count, status)
        VALUES (?, ?, ?, ?, ?, 0, 'Active')
        """,
        (code, float(discount_percent), expiry_date, min_amount, usage_limit),
        pk_col="coupon_id",
    )
    return jsonify({"message": f"Coupon {code} created.", "coupon_id": cid}), 201


@admin_bp.route("/coupons/<int:coupon_id>", methods=["PUT"])
@admin_required
def admin_update_coupon(coupon_id):
    c = query_one("SELECT * FROM coupons WHERE coupon_id = ?", (coupon_id,))
    if not c:
        return jsonify({"error": "Coupon not found."}), 404

    data = request.get_json(silent=True) or {}
    execute(
        """
        UPDATE coupons
        SET discount_percent = ?, expiry_date = ?, minimum_order_amount = ?, usage_limit = ?, status = ?
        WHERE coupon_id = ?
        """,
        (
            float(data.get("discount_percent", c["discount_percent"])),
            (data.get("expiry_date") or c["expiry_date"]).strip(),
            float(data.get("minimum_order_amount", c["minimum_order_amount"])),
            int(data.get("usage_limit", c["usage_limit"])),
            (data.get("status") or c["status"]).strip(),
            coupon_id,
        ),
    )
    return jsonify({"message": "Coupon updated."}), 200


@admin_bp.route("/coupons/<int:coupon_id>", methods=["DELETE"])
@admin_required
def admin_delete_coupon(coupon_id):
    execute("DELETE FROM coupons WHERE coupon_id = ?", (coupon_id,))
    return jsonify({"message": "Coupon deleted."}), 200


# --- Module 16.2 / 16.3 / 16.4: Banners, Categories, Brands, Tariff Rate ---

@admin_bp.route("/banners", methods=["GET"])
@admin_required
def admin_list_banners():
    return jsonify({"banners": query_all("SELECT * FROM banners ORDER BY banner_id DESC")}), 200


@admin_bp.route("/banners", methods=["POST"])
@admin_required
def admin_add_banner():
    data = request.get_json(silent=True) or {}
    title = (data.get("title") or "").strip()
    image_path = (data.get("image_path") or "").strip()
    if not title or not image_path:
        return jsonify({"error": "Banner title and image are required."}), 400

    bid = insert_and_get_id(
        """
        INSERT INTO banners (title, subtitle, badge_text, cta_text, cta_link, image_path, status, created_at)
        VALUES (?, ?, ?, ?, ?, ?, 'Active', ?)
        """,
        (
            title,
            (data.get("subtitle") or "").strip(),
            (data.get("badge_text") or "FEATURED").strip(),
            (data.get("cta_text") or "Shop Now").strip(),
            (data.get("cta_link") or "/catalog.html").strip(),
            image_path,
            now_str(),
        ),
        pk_col="banner_id",
    )
    return jsonify({"message": "Promotional banner added to homepage.", "banner_id": bid}), 201


@admin_bp.route("/banners/<int:banner_id>", methods=["DELETE"])
@admin_required
def admin_delete_banner(banner_id):
    execute("DELETE FROM banners WHERE banner_id = ?", (banner_id,))
    return jsonify({"message": "Banner removed."}), 200


@admin_bp.route("/categories", methods=["POST"])
@admin_required
def admin_add_category():
    data = request.get_json(silent=True) or {}
    name = (data.get("category_name") or "").strip()
    desc = (data.get("description") or "").strip()
    if not name:
        return jsonify({"error": "Category name is required."}), 400
    if query_one("SELECT category_id FROM categories WHERE LOWER(category_name) = LOWER(?)", (name,)):
        return jsonify({"error": "Category already exists."}), 409

    cid = insert_and_get_id(
        "INSERT INTO categories (category_name, slug, description, status) VALUES (?, ?, ?, 'Active')",
        (name, _slugify(name), desc),
        pk_col="category_id",
    )
    return jsonify({"message": "Category added.", "category_id": cid}), 201


@admin_bp.route("/categories/<int:category_id>", methods=["PUT"])
@admin_required
def admin_update_category(category_id):
    data = request.get_json(silent=True) or {}
    name = (data.get("category_name") or "").strip()
    if not name:
        return jsonify({"error": "Category name is required."}), 400
    execute(
        "UPDATE categories SET category_name = ?, slug = ?, description = ? WHERE category_id = ?",
        (name, _slugify(name), (data.get("description") or "").strip(), category_id),
    )
    return jsonify({"message": "Category updated."}), 200


@admin_bp.route("/categories/<int:category_id>", methods=["DELETE"])
@admin_required
def admin_delete_category(category_id):
    # FR-296 / FR-297: Prevent deleting a category that still has products attached
    linked = query_one("SELECT COUNT(*) AS cnt FROM items WHERE category_id = ? AND status != 'Deleted'", (category_id,))
    if linked and int(linked["cnt"]) > 0:
        return jsonify({"error": "Cannot delete category because products are associated with it."}), 400
    execute("DELETE FROM categories WHERE category_id = ?", (category_id,))
    return jsonify({"message": "Category deleted."}), 200


@admin_bp.route("/brands", methods=["POST"])
@admin_required
def admin_add_brand():
    data = request.get_json(silent=True) or {}
    name = (data.get("brand_name") or "").strip()
    desc = (data.get("description") or "").strip()
    if not name:
        return jsonify({"error": "Brand name is required."}), 400
    if query_one("SELECT brand_id FROM brands WHERE LOWER(brand_name) = LOWER(?)", (name,)):
        return jsonify({"error": "Brand already exists."}), 409

    bid = insert_and_get_id(
        "INSERT INTO brands (brand_name, description, status) VALUES (?, ?, 'Active')",
        (name, desc),
        pk_col="brand_id",
    )
    return jsonify({"message": "Brand added.", "brand_id": bid}), 201


@admin_bp.route("/brands/<int:brand_id>", methods=["PUT"])
@admin_required
def admin_update_brand(brand_id):
    data = request.get_json(silent=True) or {}
    name = (data.get("brand_name") or "").strip()
    if not name:
        return jsonify({"error": "Brand name is required."}), 400
    execute("UPDATE brands SET brand_name = ?, description = ? WHERE brand_id = ?", (name, (data.get("description") or "").strip(), brand_id))
    return jsonify({"message": "Brand updated."}), 200


@admin_bp.route("/brands/<int:brand_id>", methods=["DELETE"])
@admin_required
def admin_delete_brand(brand_id):
    linked = query_one("SELECT COUNT(*) AS cnt FROM items WHERE brand_id = ? AND status != 'Deleted'", (brand_id,))
    if linked and int(linked["cnt"]) > 0:
        return jsonify({"error": "Cannot delete brand because products are associated with it."}), 400
    execute("DELETE FROM brands WHERE brand_id = ?", (brand_id,))
    return jsonify({"message": "Brand deleted."}), 200


@admin_bp.route("/tariff", methods=["PUT"])
@admin_required
def admin_update_tariff():
    user = get_current_user()
    data = request.get_json(silent=True) or {}
    raw = data.get("rate_per_unit")
    if raw is None or str(raw).strip() == "":
        return jsonify({"error": "Tariff rate cannot be empty."}), 400
    try:
        rate = float(raw)
        if rate <= 0:
            raise ValueError
    except (TypeError, ValueError):
        return jsonify({"error": "Please enter a valid positive numeric value."}), 400

    ts = now_str()
    insert_and_get_id(
        "INSERT INTO tariff_rates (rate_per_unit, updated_at, updated_by_user_id) VALUES (?, ?, ?)",
        (rate, ts, user["user_id"]),
        pk_col="rate_id",
    )
    return jsonify({"message": "Tariff rate updated successfully.", "rate_per_unit": rate, "updated_at": ts}), 200


# --- Reviews Moderation, Notification History, FAQs & Inquiries ---

@admin_bp.route("/reviews", methods=["GET"])
@admin_required
def admin_list_reviews():
    rows = query_all(
        """
        SELECT r.*, u.full_name AS reviewer_name, i.item_name
        FROM reviews r
        JOIN users u ON u.user_id = r.user_id
        JOIN items i ON i.item_id = r.item_id
        ORDER BY r.review_id DESC
        """
    )
    return jsonify({"reviews": rows}), 200


@admin_bp.route("/reviews/<int:review_id>", methods=["DELETE"])
@admin_required
def admin_delete_review(review_id):
    execute("DELETE FROM reviews WHERE review_id = ?", (review_id,))
    return jsonify({"message": "Review deleted and product average rating updated."}), 200


@admin_bp.route("/notifications", methods=["GET"])
@admin_required
def admin_list_notifications():
    channel = (request.args.get("channel") or "").strip()
    where = ["1=1"]
    params = []
    if channel:
        where.append("LOWER(n.channel) = LOWER(?)")
        params.append(channel)

    rows = query_all(
        f"""
        SELECT n.*, u.full_name AS recipient_name, u.email AS recipient_email
        FROM notifications n
        JOIN users u ON u.user_id = n.user_id
        WHERE {' AND '.join(where)}
        ORDER BY n.notification_id DESC
        LIMIT 100
        """,
        tuple(params),
    )
    return jsonify({"notifications": rows}), 200


@admin_bp.route("/faqs", methods=["POST"])
@admin_required
def admin_add_faq():
    data = request.get_json(silent=True) or {}
    topic = (data.get("topic") or "General").strip()
    q = (data.get("question") or "").strip()
    a = (data.get("answer") or "").strip()
    if not q or not a:
        return jsonify({"error": "Both question and answer are required."}), 400
    fid = insert_and_get_id(
        "INSERT INTO faqs (topic, question, answer, created_at) VALUES (?, ?, ?, ?)",
        (topic, q, a, now_str()),
        pk_col="faq_id",
    )
    return jsonify({"message": "FAQ added.", "faq_id": fid}), 201


@admin_bp.route("/faqs/<int:faq_id>", methods=["PUT"])
@admin_required
def admin_update_faq(faq_id):
    data = request.get_json(silent=True) or {}
    execute(
        "UPDATE faqs SET topic = ?, question = ?, answer = ? WHERE faq_id = ?",
        ((data.get("topic") or "General").strip(), (data.get("question") or "").strip(), (data.get("answer") or "").strip(), faq_id),
    )
    return jsonify({"message": "FAQ updated."}), 200


@admin_bp.route("/faqs/<int:faq_id>", methods=["DELETE"])
@admin_required
def admin_delete_faq(faq_id):
    execute("DELETE FROM faqs WHERE faq_id = ?", (faq_id,))
    return jsonify({"message": "FAQ deleted."}), 200


@admin_bp.route("/inquiries", methods=["GET"])
@admin_required
def admin_list_inquiries():
    rows = query_all("SELECT * FROM contact_inquiries ORDER BY inquiry_id DESC")
    return jsonify({"inquiries": rows}), 200
