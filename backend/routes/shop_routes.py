import secrets
from datetime import date

from flask import Blueprint, jsonify, request

from backend.auth import get_current_user, login_required, now_str, send_and_log_notification
from backend.db import execute, insert_and_get_id, query_all, query_one

shop_bp = Blueprint("shop", __name__, url_prefix="/api")

# Every 10 loyalty points = Rs. 100 discount (10 PKR per point) when redeemed at checkout
LOYALTY_PKR_PER_POINT = 10


def _get_or_create_cart(user_id):
    cart = query_one("SELECT cart_id FROM carts WHERE user_id = ?", (user_id,))
    if cart:
        return cart["cart_id"]
    return insert_and_get_id(
        "INSERT INTO carts (user_id, created_at) VALUES (?, ?)",
        (user_id, now_str()),
        pk_col="cart_id",
    )


def _cart_snapshot(user_id):
    cart_id = _get_or_create_cart(user_id)
    rows = query_all(
        """
        SELECT ci.cart_item_id, ci.item_id, ci.quantity, ci.added_at,
               i.item_name, i.price, i.stock_quantity, i.status, i.capacity,
               b.brand_name, c.category_name,
               (SELECT image_path FROM item_images WHERE item_id = i.item_id ORDER BY is_primary DESC LIMIT 1) AS image
        FROM cart_items ci
        JOIN items i ON i.item_id = ci.item_id
        JOIN brands b ON b.brand_id = i.brand_id
        JOIN categories c ON c.category_id = i.category_id
        WHERE ci.cart_id = ?
        ORDER BY ci.cart_item_id DESC
        """,
        (cart_id,),
    )
    items = []
    subtotal = 0.0
    total_qty = 0
    for r in rows:
        item = dict(r)
        item["line_total"] = round(float(item["price"]) * int(item["quantity"]), 2)
        item["available"] = item["status"] == "Active" and int(item["stock_quantity"]) >= int(item["quantity"])
        subtotal += item["line_total"]
        total_qty += int(item["quantity"])
        items.append(item)

    return {
        "cart_id": cart_id,
        "items": items,
        "subtotal": round(subtotal, 2),
        "total_items": total_qty,
    }


def _validate_coupon_code(code, subtotal):
    """Checks coupon existence, active flag, expiry date, usage cap, and minimum spend."""
    clean = (code or "").strip().upper()
    if not clean:
        return None, "Please enter a coupon code."

    coupon = query_one("SELECT * FROM coupons WHERE UPPER(code) = UPPER(?)", (clean,))
    if not coupon or coupon["status"] != "Active":
        return None, "This coupon code is invalid or inactive."

    today_str = date.today().isoformat()
    if coupon["expiry_date"] < today_str:
        return None, "This coupon has expired."

    if int(coupon["usage_count"]) >= int(coupon["usage_limit"]):
        return None, "This coupon has reached its usage limit."

    min_amt = float(coupon["minimum_order_amount"] or 0)
    if subtotal < min_amt:
        return None, f"Minimum order amount for {coupon['code']} is Rs. {int(min_amt):,}."

    discount = round(subtotal * (float(coupon["discount_percent"]) / 100.0), 2)
    return {"coupon": coupon, "discount_amount": discount}, None


def _guest_cart_snapshot(raw_items):
    """Builds a live cart snapshot for guest visitors (not logged in) using real DB prices & stock."""
    clean_map = {}
    for entry in raw_items or []:
        try:
            iid = int(entry.get("item_id"))
            qty = max(1, int(entry.get("quantity") or 1))
            clean_map[iid] = clean_map.get(iid, 0) + qty
        except (TypeError, ValueError, AttributeError):
            continue

    if not clean_map:
        return {
            "cart_id": None,
            "items": [],
            "subtotal": 0.0,
            "total_items": 0,
            "loyalty_points": 0,
            "loyalty_pkr_per_point": LOYALTY_PKR_PER_POINT,
        }

    ids = list(clean_map.keys())
    placeholders = ",".join("?" for _ in ids)
    rows = query_all(
        f"""
        SELECT i.item_id, i.item_name, i.item_code, i.price, i.stock_quantity, i.status, i.capacity,
               b.brand_name, c.category_name,
               (SELECT image_path FROM item_images WHERE item_id = i.item_id ORDER BY is_primary DESC, image_id ASC LIMIT 1) AS image
        FROM items i
        JOIN brands b ON b.brand_id = i.brand_id
        JOIN categories c ON c.category_id = i.category_id
        WHERE i.item_id IN ({placeholders}) AND i.status != 'Deleted'
        """,
        tuple(ids),
    )

    items = []
    subtotal = 0.0
    total_qty = 0
    for r in rows:
        item = dict(r)
        qty = clean_map.get(int(item["item_id"]), 1)
        item["quantity"] = qty
        item["line_total"] = round(float(item["price"]) * qty, 2)
        item["available"] = item["status"] == "Active" and int(item["stock_quantity"]) >= qty
        subtotal += item["line_total"]
        total_qty += qty
        items.append(item)

    return {
        "cart_id": None,
        "items": items,
        "subtotal": round(subtotal, 2),
        "total_items": total_qty,
        "loyalty_points": 0,
        "loyalty_pkr_per_point": LOYALTY_PKR_PER_POINT,
    }


def _fetch_full_order(order_id):
    order = query_one(
        """
        SELECT o.*,
               COALESCE(NULLIF(o.customer_name, ''), u.full_name, 'Guest Customer') AS customer_name,
               COALESCE(NULLIF(o.customer_email, ''), u.email, '') AS customer_email,
               p.payment_method, p.transaction_id, p.account_number, p.status AS payment_status, p.paid_at,
               c.code AS coupon_code,
               d.full_name AS driver_name, d.phone AS driver_phone, d.vehicle_number AS driver_vehicle,
               od.assigned_at, od.delivery_status, od.delivered_at
        FROM orders o
        LEFT JOIN users u ON u.user_id = o.user_id
        LEFT JOIN payments p ON p.order_id = o.order_id
        LEFT JOIN coupons c ON c.coupon_id = o.coupon_id
        LEFT JOIN order_drivers od ON od.order_id = o.order_id
        LEFT JOIN drivers d ON d.driver_id = od.driver_id
        WHERE o.order_id = ?
        """,
        (order_id,),
    )
    if not order:
        return None
    order["items"] = query_all(
        """
        SELECT oi.*, i.item_name, i.item_code, b.brand_name,
               (SELECT image_path FROM item_images WHERE item_id = i.item_id ORDER BY is_primary DESC, image_id ASC LIMIT 1) AS image
        FROM order_items oi
        JOIN items i ON i.item_id = oi.item_id
        JOIN brands b ON b.brand_id = i.brand_id
        WHERE oi.order_id = ?
        """,
        (order_id,),
    )
    return order


@shop_bp.route("/cart/guest-summary", methods=["POST"])
def guest_cart_summary():
    """Returns live prices, stock status, and subtotal for a guest visitor's cart."""
    data = request.get_json(silent=True) or {}
    snap = _guest_cart_snapshot(data.get("items") or [])
    return jsonify(snap), 200


@shop_bp.route("/cart/merge", methods=["POST"])
@login_required
def merge_guest_cart():
    """Merges locally stored guest cart items into a customer's account cart after login."""
    user = get_current_user()
    data = request.get_json(silent=True) or {}
    cart_id = _get_or_create_cart(user["user_id"])
    for entry in data.get("items") or []:
        try:
            item_id = int(entry.get("item_id"))
            qty = max(1, int(entry.get("quantity") or 1))
        except (TypeError, ValueError, AttributeError):
            continue
        item = query_one("SELECT item_id, stock_quantity, status FROM items WHERE item_id = ?", (item_id,))
        if not item or item["status"] != "Active" or int(item["stock_quantity"]) <= 0:
            continue
        existing = query_one("SELECT cart_item_id, quantity FROM cart_items WHERE cart_id = ? AND item_id = ?", (cart_id, item_id))
        if existing:
            new_qty = min(int(item["stock_quantity"]), int(existing["quantity"]) + qty)
            execute("UPDATE cart_items SET quantity = ? WHERE cart_item_id = ?", (new_qty, existing["cart_item_id"]))
        else:
            execute(
                "INSERT INTO cart_items (cart_id, item_id, quantity, added_at) VALUES (?, ?, ?, ?)",
                (cart_id, item_id, min(int(item["stock_quantity"]), qty), now_str()),
            )
    return jsonify({"cart": _cart_snapshot(user["user_id"])}), 200


@shop_bp.route("/wishlist/merge", methods=["POST"])
@login_required
def merge_guest_wishlist():
    """Merges locally stored guest wishlist IDs into the user's account wishlist after login."""
    user = get_current_user()
    data = request.get_json(silent=True) or {}
    for raw_id in data.get("ids") or []:
        try:
            item_id = int(raw_id)
        except (TypeError, ValueError):
            continue
        if not query_one("SELECT item_id FROM items WHERE item_id = ? AND status != 'Deleted'", (item_id,)):
            continue
        if not query_one("SELECT wishlist_id FROM wishlists WHERE user_id = ? AND item_id = ?", (user["user_id"], item_id)):
            execute(
                "INSERT INTO wishlists (user_id, item_id, added_at) VALUES (?, ?, ?)",
                (user["user_id"], item_id, now_str()),
            )
    rows = query_all("SELECT item_id FROM wishlists WHERE user_id = ?", (user["user_id"],))
    ids = [int(r["item_id"]) for r in rows]
    return jsonify({"wishlist_ids": ids, "wishlist_count": len(ids)}), 200


# --- Cart Management ---

@shop_bp.route("/cart", methods=["GET"])
@login_required
def get_cart():
    user = get_current_user()
    snap = _cart_snapshot(user["user_id"])
    snap["loyalty_points"] = int(user["loyalty_points"])
    snap["loyalty_pkr_per_point"] = LOYALTY_PKR_PER_POINT
    return jsonify(snap), 200


@shop_bp.route("/cart/items", methods=["POST"])
@login_required
def add_to_cart():
    user = get_current_user()
    data = request.get_json(silent=True) or {}
    item_id = data.get("item_id")
    qty = int(data.get("quantity") or 1)

    if not item_id or qty < 1:
        return jsonify({"error": "Invalid product or quantity."}), 400

    item = query_one("SELECT item_id, item_name, stock_quantity, status FROM items WHERE item_id = ?", (item_id,))
    if not item or item["status"] != "Active" or int(item["stock_quantity"]) <= 0:
        return jsonify({"error": "Sorry, this product is currently out of stock."}), 400

    cart_id = _get_or_create_cart(user["user_id"])
    existing = query_one(
        "SELECT cart_item_id, quantity FROM cart_items WHERE cart_id = ? AND item_id = ?",
        (cart_id, item_id),
    )

    if existing:
        new_qty = min(int(item["stock_quantity"]), int(existing["quantity"]) + qty)
        execute("UPDATE cart_items SET quantity = ? WHERE cart_item_id = ?", (new_qty, existing["cart_item_id"]))
    else:
        safe_qty = min(int(item["stock_quantity"]), qty)
        insert_and_get_id(
            "INSERT INTO cart_items (cart_id, item_id, quantity, added_at) VALUES (?, ?, ?, ?)",
            (cart_id, item_id, safe_qty, now_str()),
            pk_col="cart_item_id",
        )

    snap = _cart_snapshot(user["user_id"])
    return jsonify({"message": f"Added {item['item_name']} to your cart.", "cart": snap}), 200


@shop_bp.route("/cart/items/<int:item_id>", methods=["PUT"])
@login_required
def update_cart_item(item_id):
    user = get_current_user()
    data = request.get_json(silent=True) or {}
    qty = int(data.get("quantity", 1))
    cart_id = _get_or_create_cart(user["user_id"])

    if qty <= 0:
        execute("DELETE FROM cart_items WHERE cart_id = ? AND item_id = ?", (cart_id, item_id))
        return jsonify({"message": "Item removed from cart.", "cart": _cart_snapshot(user["user_id"])}), 200

    item = query_one("SELECT stock_quantity, status FROM items WHERE item_id = ?", (item_id,))
    if not item or item["status"] != "Active":
        return jsonify({"error": "This item is no longer available."}), 400

    if qty > int(item["stock_quantity"]):
        return jsonify({"error": f"Only {item['stock_quantity']} unit(s) available in stock."}), 400

    execute("UPDATE cart_items SET quantity = ? WHERE cart_id = ? AND item_id = ?", (qty, cart_id, item_id))
    return jsonify({"message": "Cart updated.", "cart": _cart_snapshot(user["user_id"])}), 200


@shop_bp.route("/cart/items/<int:item_id>", methods=["DELETE"])
@login_required
def remove_cart_item(item_id):
    user = get_current_user()
    cart_id = _get_or_create_cart(user["user_id"])
    execute("DELETE FROM cart_items WHERE cart_id = ? AND item_id = ?", (cart_id, item_id))
    return jsonify({"message": "Item removed from cart.", "cart": _cart_snapshot(user["user_id"])}), 200


# --- Coupons (Customer View & Validation) ---

@shop_bp.route("/coupons/active", methods=["GET"])
def active_coupons():
    today_str = date.today().isoformat()
    rows = query_all(
        """
        SELECT coupon_id, code, discount_percent, expiry_date, minimum_order_amount, usage_limit, usage_count
        FROM coupons
        WHERE status = 'Active' AND expiry_date >= ? AND usage_count < usage_limit
        ORDER BY discount_percent DESC
        """,
        (today_str,),
    )
    return jsonify({"coupons": rows}), 200


@shop_bp.route("/coupons/apply", methods=["POST"])
def apply_coupon():
    user = get_current_user()
    data = request.get_json(silent=True) or {}

    if user:
        snap = _cart_snapshot(user["user_id"])
        subtotal = snap["subtotal"]
    else:
        if data.get("items"):
            subtotal = _guest_cart_snapshot(data.get("items"))["subtotal"]
        else:
            try:
                subtotal = float(data.get("subtotal") or 0)
            except (TypeError, ValueError):
                subtotal = 0.0

    if subtotal <= 0:
        return jsonify({"error": "Your cart is empty."}), 400

    res, err = _validate_coupon_code(data.get("code"), subtotal)
    if err:
        return jsonify({"error": err}), 400

    return jsonify(
        {
            "message": f"Coupon {res['coupon']['code']} applied ({int(res['coupon']['discount_percent'])}% off)!",
            "coupon": res["coupon"],
            "discount_amount": res["discount_amount"],
            "new_total": round(subtotal - res["discount_amount"], 2),
        }
    ), 200


# --- Checkout, Payments & Orders ---

@shop_bp.route("/orders", methods=["POST"])
def place_order():
    """
    Handles checkout for BOTH guest visitors (no account required) and signed-in customers:
      - validates items & live stock directly against the database
      - applies optional coupon + optional loyalty points (for signed-in members)
      - records COD, JazzCash, or EasyPaisa payment with transaction ID
      - updates stock, awards points to signed-in buyers, and returns the full invoice payload
    """
    user = get_current_user()
    data = request.get_json(silent=True) or {}

    if user:
        customer_name = (data.get("customer_name") or user["full_name"] or "").strip()
        customer_email = (data.get("customer_email") or user["email"] or "").strip().lower()
        delivery_address = (data.get("delivery_address") or user["address"] or "").strip()
        phone = (data.get("phone") or user["phone"] or "").strip()
        snap = _cart_snapshot(user["user_id"])
    else:
        customer_name = (data.get("customer_name") or "").strip()
        customer_email = (data.get("customer_email") or "").strip().lower()
        delivery_address = (data.get("delivery_address") or "").strip()
        phone = (data.get("phone") or "").strip()
        if not customer_name:
            return jsonify({"error": "Please enter your full name to place the order."}), 400
        snap = _guest_cart_snapshot(data.get("items") or [])

    city = (data.get("city") or "KallurKot").strip()
    payment_method = (data.get("payment_method") or "COD").strip()
    account_number = (data.get("account_number") or "").strip()
    coupon_code = (data.get("coupon_code") or "").strip()
    redeem_points = max(0, int(data.get("redeem_points") or 0)) if user else 0

    if not delivery_address or not phone:
        return jsonify({"error": "Delivery address and contact phone number are required."}), 400

    if payment_method not in ("COD", "JazzCash", "EasyPaisa"):
        return jsonify({"error": "Unsupported payment method. Choose COD, JazzCash, or EasyPaisa."}), 400

    if payment_method in ("JazzCash", "EasyPaisa") and len(account_number) < 10:
        return jsonify({"error": f"Please enter a valid 11-digit {payment_method} mobile account number."}), 400

    if not snap["items"]:
        return jsonify({"error": "Your shopping cart is empty."}), 400

    for ci in snap["items"]:
        if not ci["available"]:
            return jsonify({"error": f"'{ci['item_name']}' is out of stock or exceeds available quantity."}), 400

    subtotal = snap["subtotal"]
    coupon_id = None
    discount_amount = 0.0
    if coupon_code:
        res, err = _validate_coupon_code(coupon_code, subtotal)
        if err:
            return jsonify({"error": err}), 400
        coupon_id = res["coupon"]["coupon_id"]
        discount_amount = res["discount_amount"]

    after_coupon = max(0.0, subtotal - discount_amount)
    if user:
        max_usable_points = min(int(user["loyalty_points"]), int(after_coupon // LOYALTY_PKR_PER_POINT))
        actual_redeemed = min(redeem_points, max_usable_points)
        loyalty_discount = float(actual_redeemed * LOYALTY_PKR_PER_POINT)
    else:
        actual_redeemed = 0
        loyalty_discount = 0.0

    total_amount = round(max(0.0, after_coupon - loyalty_discount), 2)
    points_earned = int(total_amount // 100) if user else 0

    ts = now_str()
    order_number = f"RT-{date.today().strftime('%Y%m%d')}-{secrets.randbelow(9000) + 1000}"

    order_id = insert_and_get_id(
        """
        INSERT INTO orders (
            order_number, user_id, customer_name, customer_email, coupon_id, subtotal, discount_amount,
            loyalty_discount, points_redeemed, points_earned, total_amount, status,
            delivery_address, city, phone, created_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending', ?, ?, ?, ?)
        """,
        (
            order_number,
            user["user_id"] if user else None,
            customer_name,
            customer_email,
            coupon_id,
            subtotal,
            discount_amount,
            loyalty_discount,
            actual_redeemed,
            points_earned,
            total_amount,
            delivery_address,
            city,
            phone,
            ts,
        ),
        pk_col="order_id",
    )

    for ci in snap["items"]:
        execute(
            "INSERT INTO order_items (order_id, item_id, quantity, unit_price) VALUES (?, ?, ?, ?)",
            (order_id, ci["item_id"], ci["quantity"], ci["price"]),
        )
        new_stock = max(0, int(ci["stock_quantity"]) - int(ci["quantity"]))
        new_status = "Out of Stock" if new_stock == 0 else "Active"
        execute(
            "UPDATE items SET stock_quantity = ?, status = ? WHERE item_id = ?",
            (new_stock, new_status, ci["item_id"]),
        )

    if coupon_id:
        execute("UPDATE coupons SET usage_count = usage_count + 1 WHERE coupon_id = ?", (coupon_id,))

    if payment_method == "COD":
        tx_id = f"COD-{order_number}"
        pay_status = "Pending"
        paid_at = None
    else:
        prefix = "JC" if payment_method == "JazzCash" else "EP"
        tx_id = f"{prefix}-{date.today().strftime('%Y%m%d')}-{secrets.randbelow(90000) + 10000}"
        pay_status = "Paid"
        paid_at = ts

    insert_and_get_id(
        """
        INSERT INTO payments (order_id, payment_method, amount, transaction_id, account_number, status, paid_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        """,
        (order_id, payment_method, total_amount, tx_id, account_number, pay_status, paid_at),
        pk_col="payment_id",
    )

    if user:
        new_points = max(0, int(user["loyalty_points"]) - actual_redeemed + points_earned)
        execute("UPDATE users SET loyalty_points = ? WHERE user_id = ?", (new_points, user["user_id"]))

        if actual_redeemed > 0:
            execute(
                """
                INSERT INTO loyalty_transactions (user_id, order_id, points_earned, points_redeemed, transaction_type, note, created_at)
                VALUES (?, ?, 0, ?, 'Checkout Redemption', ?, ?)
                """,
                (user["user_id"], order_id, actual_redeemed, f"Redeemed Rs. {int(loyalty_discount):,} on {order_number}", ts),
            )
        if points_earned > 0:
            execute(
                """
                INSERT INTO loyalty_transactions (user_id, order_id, points_earned, points_redeemed, transaction_type, note, created_at)
                VALUES (?, ?, ?, 0, 'Purchase Earned', ?, ?)
                """,
                (user["user_id"], order_id, points_earned, f"Earned on order {order_number}", ts),
            )

        execute("DELETE FROM cart_items WHERE cart_id = ?", (snap["cart_id"],))

        send_and_log_notification(
            user["user_id"],
            "Order Confirmation",
            f"Order {order_number} Confirmed",
            f"Thank you for ordering from Rana Traders! Order {order_number} (Rs. {int(total_amount):,}, {payment_method}) has been placed. Estimated delivery: 2–4 business days.",
            channel="Email",
            recipient_email=user["email"],
        )

    full_order = _fetch_full_order(order_id)

    return jsonify(
        {
            "message": f"Order {order_number} placed successfully!",
            "order_id": order_id,
            "order_number": order_number,
            "transaction_id": tx_id,
            "payment_status": pay_status,
            "total_amount": total_amount,
            "points_earned": points_earned,
            "order": full_order,
        }
    ), 201


@shop_bp.route("/orders/track", methods=["GET"])
def track_guest_order():
    """Lets any customer (including guests without an account) track an order by Order # and Phone."""
    order_number = (request.args.get("order_number") or "").strip().upper()
    phone_raw = "".join(ch for ch in (request.args.get("phone") or "") if ch.isdigit())
    if not order_number or len(phone_raw) < 4:
        return jsonify({"error": "Please enter your Order Number and contact phone number."}), 400

    row = query_one("SELECT order_id, phone FROM orders WHERE UPPER(order_number) = UPPER(?)", (order_number,))
    if not row:
        return jsonify({"error": "No order found with that Order Number."}), 404

    saved_digits = "".join(ch for ch in (row["phone"] or "") if ch.isdigit())
    if not saved_digits.endswith(phone_raw[-7:]):
        return jsonify({"error": "Phone number does not match this order."}), 403

    return jsonify({"order": _fetch_full_order(row["order_id"])}), 200


@shop_bp.route("/orders", methods=["GET"])
@login_required
def my_orders():
    user = get_current_user()
    orders = query_all(
        """
        SELECT o.*, p.payment_method, p.transaction_id, p.status AS payment_status, p.paid_at,
               d.full_name AS driver_name, d.phone AS driver_phone, d.vehicle_number AS driver_vehicle,
               od.delivery_status
        FROM orders o
        LEFT JOIN payments p ON p.order_id = o.order_id
        LEFT JOIN order_drivers od ON od.order_id = o.order_id
        LEFT JOIN drivers d ON d.driver_id = od.driver_id
        WHERE o.user_id = ?
        ORDER BY o.order_id DESC
        """,
        (user["user_id"],),
    )

    for o in orders:
        o["items"] = query_all(
            """
            SELECT oi.*, i.item_name, i.item_code, b.brand_name,
                   (SELECT image_path FROM item_images WHERE item_id = i.item_id ORDER BY is_primary DESC LIMIT 1) AS image
            FROM order_items oi
            JOIN items i ON i.item_id = oi.item_id
            JOIN brands b ON b.brand_id = i.brand_id
            WHERE oi.order_id = ?
            """,
            (o["order_id"],),
        )

    return jsonify({"orders": orders}), 200


@shop_bp.route("/orders/<int:order_id>", methods=["GET"])
@login_required
def order_detail(order_id):
    user = get_current_user()
    order = _fetch_full_order(order_id)
    if not order:
        return jsonify({"error": "Order not found."}), 404

    if order["user_id"] != user["user_id"] and user["role"].lower() != "admin":
        return jsonify({"error": "You are not authorized to view this order."}), 403

    return jsonify({"order": order}), 200


@shop_bp.route("/orders/<int:order_id>/cancel", methods=["POST"])
@login_required
def cancel_order(order_id):
    """Customers can cancel an order while it is still Pending (FR-139 to FR-142)."""
    user = get_current_user()
    order = query_one("SELECT * FROM orders WHERE order_id = ? AND user_id = ?", (order_id, user["user_id"]))
    if not order:
        return jsonify({"error": "Order not found."}), 404

    if order["status"] != "Pending":
        return jsonify({"error": "Only Pending orders can be cancelled. This order is already being processed."}), 400

    data = request.get_json(silent=True) or {}
    reason = (data.get("reason") or "Cancelled by customer").strip()

    execute("UPDATE orders SET status = 'Cancelled', cancel_reason = ? WHERE order_id = ?", (reason, order_id))
    execute("UPDATE payments SET status = 'Refunded/Cancelled' WHERE order_id = ?", (order_id,))

    # Restore stock quantities back to inventory
    o_items = query_all("SELECT item_id, quantity FROM order_items WHERE order_id = ?", (order_id,))
    for oi in o_items:
        execute(
            "UPDATE items SET stock_quantity = stock_quantity + ?, status = 'Active' WHERE item_id = ? AND status != 'Deleted'",
            (oi["quantity"], oi["item_id"]),
        )

    # Reverse earned points and refund any points the user redeemed (FR-142 / FR-256)
    earned = int(order["points_earned"] or 0)
    redeemed = int(order["points_redeemed"] or 0)
    updated_balance = max(0, int(user["loyalty_points"]) - earned + redeemed)
    execute("UPDATE users SET loyalty_points = ? WHERE user_id = ?", (updated_balance, user["user_id"]))
    if earned > 0:
        execute(
            """
            INSERT INTO loyalty_transactions (user_id, order_id, points_earned, points_redeemed, transaction_type, note, created_at)
            VALUES (?, ?, 0, ?, 'Order Cancelled Deduction', ?, ?)
            """,
            (user["user_id"], order_id, earned, f"Points reversed for cancelled order {order['order_number']}", now_str()),
        )

    send_and_log_notification(
        user["user_id"],
        "Order Status",
        f"Order {order['order_number']} Cancelled",
        f"Your order {order['order_number']} has been cancelled. Reason: {reason}.",
        channel="Email",
        recipient_email=user["email"],
    )
    return jsonify({"message": f"Order {order['order_number']} has been cancelled."}), 200


# --- Wishlist Management (Module 9) ---

@shop_bp.route("/wishlist", methods=["GET"])
@login_required
def get_wishlist():
    user = get_current_user()
    rows = query_all(
        """
        SELECT w.wishlist_id, w.item_id, w.added_at,
               i.item_name, i.price, i.original_price, i.stock_quantity, i.status, i.capacity,
               b.brand_name, c.category_name,
               (SELECT image_path FROM item_images WHERE item_id = i.item_id ORDER BY is_primary DESC LIMIT 1) AS image
        FROM wishlists w
        JOIN items i ON i.item_id = w.item_id
        JOIN brands b ON b.brand_id = i.brand_id
        JOIN categories c ON c.category_id = i.category_id
        WHERE w.user_id = ? AND i.status != 'Deleted'
        ORDER BY w.wishlist_id DESC
        """,
        (user["user_id"],),
    )
    return jsonify({"wishlist": rows}), 200


@shop_bp.route("/wishlist", methods=["POST"])
@login_required
def add_wishlist():
    user = get_current_user()
    data = request.get_json(silent=True) or {}
    item_id = data.get("item_id")
    if not item_id:
        return jsonify({"error": "Product ID is required."}), 400

    existing = query_one("SELECT wishlist_id FROM wishlists WHERE user_id = ? AND item_id = ?", (user["user_id"], item_id))
    if existing:
        rows = query_all("SELECT item_id FROM wishlists WHERE user_id = ?", (user["user_id"],))
        ids = [int(r["item_id"]) for r in rows]
        return jsonify({"message": "This product is already in your wishlist.", "already_saved": True, "wishlist_ids": ids, "wishlist_count": len(ids)}), 200

    insert_and_get_id(
        "INSERT INTO wishlists (user_id, item_id, added_at) VALUES (?, ?, ?)",
        (user["user_id"], item_id, now_str()),
        pk_col="wishlist_id",
    )
    rows = query_all("SELECT item_id FROM wishlists WHERE user_id = ?", (user["user_id"],))
    ids = [int(r["item_id"]) for r in rows]
    return jsonify({"message": "Saved to your wishlist!", "already_saved": False, "wishlist_ids": ids, "wishlist_count": len(ids)}), 201


@shop_bp.route("/wishlist/<int:item_id>", methods=["DELETE"])
@login_required
def remove_wishlist(item_id):
    user = get_current_user()
    execute("DELETE FROM wishlists WHERE user_id = ? AND item_id = ?", (user["user_id"], item_id))
    rows = query_all("SELECT item_id FROM wishlists WHERE user_id = ?", (user["user_id"],))
    ids = [int(r["item_id"]) for r in rows]
    return jsonify({"message": "Removed from wishlist.", "wishlist_ids": ids, "wishlist_count": len(ids)}), 200


@shop_bp.route("/wishlist/<int:item_id>/move-to-cart", methods=["POST"])
@login_required
def move_wishlist_to_cart(item_id):
    user = get_current_user()
    item = query_one("SELECT item_id, item_name, stock_quantity, status FROM items WHERE item_id = ?", (item_id,))
    if not item or item["status"] != "Active" or int(item["stock_quantity"]) <= 0:
        return jsonify({"error": "Product is out of stock and cannot be moved to cart."}), 400

    cart_id = _get_or_create_cart(user["user_id"])
    existing = query_one("SELECT cart_item_id, quantity FROM cart_items WHERE cart_id = ? AND item_id = ?", (cart_id, item_id))
    if existing:
        execute("UPDATE cart_items SET quantity = quantity + 1 WHERE cart_item_id = ?", (existing["cart_item_id"],))
    else:
        execute(
            "INSERT INTO cart_items (cart_id, item_id, quantity, added_at) VALUES (?, ?, 1, ?)",
            (cart_id, item_id, now_str()),
        )

    execute("DELETE FROM wishlists WHERE user_id = ? AND item_id = ?", (user["user_id"], item_id))
    return jsonify({"message": f"Moved {item['item_name']} to your cart."}), 200


# --- Verified Reviews & Ratings (Module 8) ---

@shop_bp.route("/products/<int:item_id>/reviews", methods=["POST"])
@login_required
def submit_review(item_id):
    user = get_current_user()
    data = request.get_json(silent=True) or {}
    rating = int(data.get("rating") or 0)
    comment = (data.get("comment") or "").strip()

    if rating < 1 or rating > 5:
        return jsonify({"error": "Please select a star rating between 1 and 5."}), 400
    if not comment:
        return jsonify({"error": "Please write a brief review comment."}), 400

    # FR-169: Only customers who actually bought the product can leave a verified review
    purchased = query_one(
        """
        SELECT oi.order_item_id
        FROM order_items oi
        JOIN orders o ON o.order_id = oi.order_id
        WHERE o.user_id = ? AND oi.item_id = ? AND o.status != 'Cancelled'
        LIMIT 1
        """,
        (user["user_id"], item_id),
    )
    if not purchased:
        return jsonify({"error": "Only verified buyers who purchased this product can submit a review."}), 403

    if query_one("SELECT review_id FROM reviews WHERE user_id = ? AND item_id = ?", (user["user_id"], item_id)):
        return jsonify({"error": "You have already reviewed this product."}), 409

    ts = now_str()
    insert_and_get_id(
        """
        INSERT INTO reviews (user_id, item_id, rating, comment, is_verified_buyer, created_at)
        VALUES (?, ?, ?, ?, 1, ?)
        """,
        (user["user_id"], item_id, rating, comment, ts),
        pk_col="review_id",
    )

    # FR-252: Award 25 bonus loyalty points for a verified product review
    execute("UPDATE users SET loyalty_points = loyalty_points + 25 WHERE user_id = ?", (user["user_id"],))
    execute(
        """
        INSERT INTO loyalty_transactions (user_id, order_id, points_earned, points_redeemed, transaction_type, note, created_at)
        VALUES (?, NULL, 25, 0, 'Review Bonus', 'Bonus points for verified buyer review', ?)
        """,
        (user["user_id"], ts),
    )

    return jsonify({"message": "Review published with Verified Buyer badge! (+25 loyalty points awarded)"}), 201


# --- Price Drop Alerts (Module 13.2) ---

@shop_bp.route("/price-alerts", methods=["GET"])
@login_required
def my_price_alerts():
    user = get_current_user()
    rows = query_all(
        """
        SELECT pa.*, i.item_name, i.price AS current_price, b.brand_name,
               (SELECT image_path FROM item_images WHERE item_id = i.item_id ORDER BY is_primary DESC LIMIT 1) AS image
        FROM price_alerts pa
        JOIN items i ON i.item_id = pa.item_id
        JOIN brands b ON b.brand_id = i.brand_id
        WHERE pa.user_id = ?
        ORDER BY pa.alert_id DESC
        """,
        (user["user_id"],),
    )
    return jsonify({"alerts": rows}), 200


@shop_bp.route("/price-alerts", methods=["POST"])
@login_required
def create_price_alert():
    user = get_current_user()
    data = request.get_json(silent=True) or {}
    item_id = data.get("item_id")
    try:
        target_price = float(data.get("target_price") or 0)
    except (TypeError, ValueError):
        return jsonify({"error": "Please enter a valid numeric target price."}), 400

    item = query_one("SELECT item_id, item_name, price FROM items WHERE item_id = ? AND status != 'Deleted'", (item_id,))
    if not item:
        return jsonify({"error": "Product not found."}), 404

    if target_price <= 0 or target_price >= float(item["price"]):
        return jsonify(
            {"error": f"Target price must be lower than the current price (Rs. {int(item['price']):,})."}
        ), 400

    # Replace any existing un-notified alert for the same product to keep things tidy
    execute("DELETE FROM price_alerts WHERE user_id = ? AND item_id = ? AND is_notified = 0", (user["user_id"], item_id))
    alert_id = insert_and_get_id(
        """
        INSERT INTO price_alerts (user_id, item_id, target_price, is_notified, created_at)
        VALUES (?, ?, ?, 0, ?)
        """,
        (user["user_id"], item_id, target_price, now_str()),
        pk_col="alert_id",
    )
    return jsonify(
        {
            "message": f"Price alert saved! We will notify you when {item['item_name']} drops to Rs. {int(target_price):,} or below.",
            "alert_id": alert_id,
        }
    ), 201


@shop_bp.route("/price-alerts/<int:alert_id>", methods=["DELETE"])
@login_required
def delete_price_alert(alert_id):
    user = get_current_user()
    execute("DELETE FROM price_alerts WHERE alert_id = ? AND user_id = ?", (alert_id, user["user_id"]))
    return jsonify({"message": "Price alert removed."}), 200


# --- Loyalty History & Notifications Inbox ---

@shop_bp.route("/loyalty", methods=["GET"])
@login_required
def loyalty_history():
    user = get_current_user()
    rows = query_all(
        "SELECT * FROM loyalty_transactions WHERE user_id = ? ORDER BY points_id DESC",
        (user["user_id"],),
    )
    return jsonify(
        {
            "balance": int(user["loyalty_points"]),
            "pkr_value": int(user["loyalty_points"]) * LOYALTY_PKR_PER_POINT,
            "transactions": rows,
        }
    ), 200


@shop_bp.route("/notifications", methods=["GET"])
@login_required
def my_notifications():
    user = get_current_user()
    rows = query_all(
        "SELECT * FROM notifications WHERE user_id = ? ORDER BY notification_id DESC LIMIT 50",
        (user["user_id"],),
    )
    return jsonify({"notifications": rows}), 200


@shop_bp.route("/notifications/read-all", methods=["POST"])
@login_required
def mark_notifications_read():
    user = get_current_user()
    execute("UPDATE notifications SET is_read = 1 WHERE user_id = ?", (user["user_id"],))
    return jsonify({"message": "All notifications marked as read."}), 200
