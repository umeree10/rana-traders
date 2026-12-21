import json
from flask import Blueprint, jsonify, request

from backend.auth import get_current_user
from backend.db import query_all, query_one

catalog_bp = Blueprint("catalog", __name__, url_prefix="/api")


def _hydrate_products(rows):
    """Attach gallery images, parsed specs dict, and clean rating fields to product rows."""
    if not rows:
        return []

    item_ids = [r["item_id"] for r in rows]
    placeholders = ",".join("?" for _ in item_ids)
    imgs = query_all(
        f"""
        SELECT item_id, image_path, is_primary
        FROM item_images
        WHERE item_id IN ({placeholders})
        ORDER BY is_primary DESC, image_id ASC
        """,
        tuple(item_ids),
    )
    img_map = {}
    for img in imgs:
        img_map.setdefault(img["item_id"], []).append(img["image_path"])

    hydrated = []
    for r in rows:
        item = dict(r)
        gallery = img_map.get(item["item_id"], [])
        item["images"] = gallery
        item["image"] = gallery[0] if gallery else "/images/prod-ac-white.png"
        item["avg_rating"] = round(float(item.get("avg_rating") or 0), 1)
        item["review_count"] = int(item.get("review_count") or 0)
        item["in_stock"] = int(item["stock_quantity"]) > 0 and item["status"] == "Active"
        try:
            item["specs"] = json.loads(item.get("specs_json") or "{}")
        except Exception:
            item["specs"] = {}
        hydrated.append(item)
    return hydrated


@catalog_bp.route("/home", methods=["GET"])
def home_data():
    """Single fast call that loads everything the homepage needs."""
    banners = query_all(
        "SELECT * FROM banners WHERE status = 'Active' ORDER BY banner_id ASC"
    )
    categories = query_all(
        """
        SELECT c.*, COUNT(i.item_id) AS product_count
        FROM categories c
        LEFT JOIN items i ON i.category_id = c.category_id AND i.status != 'Deleted'
        WHERE c.status = 'Active'
        GROUP BY c.category_id
        ORDER BY c.category_id ASC
        """
    )
    brands = query_all(
        """
        SELECT b.*, COUNT(i.item_id) AS product_count
        FROM brands b
        LEFT JOIN items i ON i.brand_id = b.brand_id AND i.status != 'Deleted'
        WHERE b.status = 'Active'
        GROUP BY b.brand_id
        ORDER BY b.brand_name ASC
        """
    )
    featured_rows = query_all(
        """
        SELECT i.*, c.category_name, c.slug AS category_slug, b.brand_name,
               COALESCE(AVG(r.rating), 0) AS avg_rating,
               COUNT(r.review_id) AS review_count
        FROM items i
        JOIN categories c ON i.category_id = c.category_id
        JOIN brands b ON i.brand_id = b.brand_id
        LEFT JOIN reviews r ON r.item_id = i.item_id
        WHERE i.status != 'Deleted' AND i.is_featured = 1
        GROUP BY i.item_id, c.category_name, c.slug, b.brand_name
        ORDER BY i.item_id ASC
        LIMIT 8
        """
    )
    latest_rows = query_all(
        """
        SELECT i.*, c.category_name, c.slug AS category_slug, b.brand_name,
               COALESCE(AVG(r.rating), 0) AS avg_rating,
               COUNT(r.review_id) AS review_count
        FROM items i
        JOIN categories c ON i.category_id = c.category_id
        JOIN brands b ON i.brand_id = b.brand_id
        LEFT JOIN reviews r ON r.item_id = i.item_id
        WHERE i.status != 'Deleted'
        GROUP BY i.item_id, c.category_name, c.slug, b.brand_name
        ORDER BY i.item_id DESC
        LIMIT 8
        """
    )
    tariff = query_one("SELECT rate_per_unit, updated_at FROM tariff_rates ORDER BY rate_id DESC LIMIT 1")

    return jsonify(
        {
            "banners": banners,
            "categories": categories,
            "brands": brands,
            "featured": _hydrate_products(featured_rows),
            "latest": _hydrate_products(latest_rows),
            "tariff_rate": float(tariff["rate_per_unit"]) if tariff else 48.5,
        }
    ), 200


@catalog_bp.route("/categories", methods=["GET"])
def get_categories():
    rows = query_all(
        """
        SELECT c.*, COUNT(i.item_id) AS product_count
        FROM categories c
        LEFT JOIN items i ON i.category_id = c.category_id AND i.status != 'Deleted'
        WHERE c.status = 'Active'
        GROUP BY c.category_id
        ORDER BY c.category_id ASC
        """
    )
    return jsonify({"categories": rows}), 200


@catalog_bp.route("/brands", methods=["GET"])
def get_brands():
    rows = query_all(
        """
        SELECT b.*, COUNT(i.item_id) AS product_count
        FROM brands b
        LEFT JOIN items i ON i.brand_id = b.brand_id AND i.status != 'Deleted'
        WHERE b.status = 'Active'
        GROUP BY b.brand_id
        ORDER BY b.brand_name ASC
        """
    )
    return jsonify({"brands": rows}), 200


@catalog_bp.route("/tariff", methods=["GET"])
def get_tariff():
    row = query_one(
        """
        SELECT t.rate_id, t.rate_per_unit, t.updated_at, u.full_name AS updated_by
        FROM tariff_rates t
        LEFT JOIN users u ON u.user_id = t.updated_by_user_id
        ORDER BY t.rate_id DESC LIMIT 1
        """
    )
    return jsonify(
        {
            "rate_per_unit": float(row["rate_per_unit"]) if row else 48.5,
            "updated_at": row["updated_at"] if row else "",
            "updated_by": row["updated_by"] if row else "Admin",
        }
    ), 200


@catalog_bp.route("/products/suggest", methods=["GET"])
def suggest_products():
    """Lightweight live search auto-suggestions as the user types in the header bar."""
    q = (request.args.get("q") or "").strip()
    if len(q) < 2:
        return jsonify({"suggestions": []}), 200

    like = f"%{q}%"
    rows = query_all(
        """
        SELECT i.item_id, i.item_name, i.price, i.capacity, c.category_name, b.brand_name,
               (SELECT image_path FROM item_images WHERE item_id = i.item_id ORDER BY is_primary DESC LIMIT 1) AS image
        FROM items i
        JOIN categories c ON i.category_id = c.category_id
        JOIN brands b ON i.brand_id = b.brand_id
        WHERE i.status != 'Deleted'
          AND (LOWER(i.item_name) LIKE LOWER(?) OR LOWER(b.brand_name) LIKE LOWER(?)
               OR LOWER(c.category_name) LIKE LOWER(?) OR LOWER(i.capacity) LIKE LOWER(?))
        ORDER BY i.is_featured DESC, i.item_id ASC
        LIMIT 6
        """,
        (like, like, like, like),
    )
    return jsonify({"suggestions": rows}), 200


@catalog_bp.route("/products", methods=["GET"])
def list_products():
    """Supports search, category, brand, price range, capacity, min rating, and sorting."""
    q = (request.args.get("q") or "").strip()
    category = (request.args.get("category") or "").strip()
    brand = (request.args.get("brand") or "").strip()
    capacity = (request.args.get("capacity") or "").strip()
    min_price = request.args.get("min_price", type=float)
    max_price = request.args.get("max_price", type=float)
    min_rating = request.args.get("min_rating", type=float)
    in_stock_only = request.args.get("in_stock") == "1"
    sort = (request.args.get("sort") or "featured").strip()

    where = ["i.status != 'Deleted'"]
    params = []

    if q:
        like = f"%{q}%"
        where.append(
            "(LOWER(i.item_name) LIKE LOWER(?) OR LOWER(b.brand_name) LIKE LOWER(?) "
            "OR LOWER(c.category_name) LIKE LOWER(?) OR LOWER(i.description) LIKE LOWER(?) "
            "OR LOWER(i.capacity) LIKE LOWER(?))"
        )
        params.extend([like, like, like, like, like])

    if category:
        if category.isdigit():
            where.append("i.category_id = ?")
            params.append(int(category))
        else:
            where.append("LOWER(c.slug) = LOWER(?)")
            params.append(category)

    if brand:
        if brand.isdigit():
            where.append("i.brand_id = ?")
            params.append(int(brand))
        else:
            where.append("LOWER(b.brand_name) = LOWER(?)")
            params.append(brand)

    if capacity:
        where.append("LOWER(i.capacity) LIKE LOWER(?)")
        params.append(f"%{capacity}%")

    if min_price is not None:
        where.append("i.price >= ?")
        params.append(min_price)

    if max_price is not None:
        where.append("i.price <= ?")
        params.append(max_price)

    if in_stock_only:
        where.append("i.stock_quantity > 0 AND i.status = 'Active'")

    order_map = {
        "price_asc": "i.price ASC",
        "price_desc": "i.price DESC",
        "newest": "i.item_id DESC",
        "rating": "avg_rating DESC, review_count DESC",
        "featured": "i.is_featured DESC, i.item_id ASC",
    }
    order_sql = order_map.get(sort, "i.is_featured DESC, i.item_id ASC")

    having_sql = ""
    if min_rating is not None and min_rating > 0:
        having_sql = "HAVING COALESCE(AVG(r.rating), 0) >= ?"
        params.append(min_rating)

    sql = f"""
        SELECT i.*, c.category_name, c.slug AS category_slug, b.brand_name,
               COALESCE(AVG(r.rating), 0) AS avg_rating,
               COUNT(r.review_id) AS review_count
        FROM items i
        JOIN categories c ON i.category_id = c.category_id
        JOIN brands b ON i.brand_id = b.brand_id
        LEFT JOIN reviews r ON r.item_id = i.item_id
        WHERE {' AND '.join(where)}
        GROUP BY i.item_id, c.category_name, c.slug, b.brand_name
        {having_sql}
        ORDER BY {order_sql}
    """
    rows = query_all(sql, tuple(params))

    # Also return available capacities so the catalog sidebar filter stays accurate
    caps = query_all(
        "SELECT DISTINCT capacity FROM items WHERE status != 'Deleted' AND capacity != '' ORDER BY capacity ASC"
    )
    return jsonify(
        {
            "products": _hydrate_products(rows),
            "capacities": [c["capacity"] for c in caps],
            "total": len(rows),
        }
    ), 200


@catalog_bp.route("/products/<int:item_id>", methods=["GET"])
def product_detail(item_id):
    row = query_one(
        """
        SELECT i.*, c.category_name, c.slug AS category_slug, b.brand_name,
               COALESCE(AVG(r.rating), 0) AS avg_rating,
               COUNT(r.review_id) AS review_count
        FROM items i
        JOIN categories c ON i.category_id = c.category_id
        JOIN brands b ON i.brand_id = b.brand_id
        LEFT JOIN reviews r ON r.item_id = i.item_id
        WHERE i.item_id = ? AND i.status != 'Deleted'
        GROUP BY i.item_id, c.category_name, c.slug, b.brand_name
        """,
        (item_id,),
    )
    if not row:
        return jsonify({"error": "Product not found."}), 404

    product = _hydrate_products([row])[0]

    reviews = query_all(
        """
        SELECT r.review_id, r.rating, r.comment, r.is_verified_buyer, r.created_at,
               u.full_name AS reviewer_name
        FROM reviews r
        JOIN users u ON u.user_id = r.user_id
        WHERE r.item_id = ?
        ORDER BY r.review_id DESC
        """,
        (item_id,),
    )

    related_rows = query_all(
        """
        SELECT i.*, c.category_name, c.slug AS category_slug, b.brand_name,
               COALESCE(AVG(r.rating), 0) AS avg_rating,
               COUNT(r.review_id) AS review_count
        FROM items i
        JOIN categories c ON i.category_id = c.category_id
        JOIN brands b ON i.brand_id = b.brand_id
        LEFT JOIN reviews r ON r.item_id = i.item_id
        WHERE i.status != 'Deleted' AND i.category_id = ? AND i.item_id != ?
        GROUP BY i.item_id, c.category_name, c.slug, b.brand_name
        ORDER BY i.is_featured DESC
        LIMIT 4
        """,
        (row["category_id"], item_id),
    )

    tariff = query_one("SELECT rate_per_unit FROM tariff_rates ORDER BY rate_id DESC LIMIT 1")

    # Check if the logged-in customer is a verified buyer and whether they already reviewed/wishlisted
    can_review = False
    already_reviewed = False
    in_wishlist = False
    user = get_current_user()
    if user:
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
        existing_rev = query_one(
            "SELECT review_id FROM reviews WHERE user_id = ? AND item_id = ?",
            (user["user_id"], item_id),
        )
        wl = query_one(
            "SELECT wishlist_id FROM wishlists WHERE user_id = ? AND item_id = ?",
            (user["user_id"], item_id),
        )
        already_reviewed = existing_rev is not None
        can_review = (purchased is not None) and (not already_reviewed)
        in_wishlist = wl is not None

    return jsonify(
        {
            "product": product,
            "reviews": reviews,
            "related": _hydrate_products(related_rows),
            "tariff_rate": float(tariff["rate_per_unit"]) if tariff else 48.5,
            "can_review": can_review,
            "already_reviewed": already_reviewed,
            "in_wishlist": in_wishlist,
        }
    ), 200


@catalog_bp.route("/products/compare", methods=["GET"])
def compare_products():
    """Returns up to 3 products side-by-side with a unified specs key list."""
    raw_ids = (request.args.get("ids") or "").strip()
    ids = [int(x) for x in raw_ids.split(",") if x.strip().isdigit()][:3]
    if not ids:
        return jsonify({"products": [], "spec_keys": []}), 200

    placeholders = ",".join("?" for _ in ids)
    rows = query_all(
        f"""
        SELECT i.*, c.category_name, c.slug AS category_slug, b.brand_name,
               COALESCE(AVG(r.rating), 0) AS avg_rating,
               COUNT(r.review_id) AS review_count
        FROM items i
        JOIN categories c ON i.category_id = c.category_id
        JOIN brands b ON i.brand_id = b.brand_id
        LEFT JOIN reviews r ON r.item_id = i.item_id
        WHERE i.item_id IN ({placeholders}) AND i.status != 'Deleted'
        GROUP BY i.item_id, c.category_name, c.slug, b.brand_name
        """,
        tuple(ids),
    )
    products = _hydrate_products(rows)

    # Preserve the order in which the customer added items
    by_id = {p["item_id"]: p for p in products}
    ordered = [by_id[i] for i in ids if i in by_id]

    spec_keys = []
    for p in ordered:
        for k in p.get("specs", {}).keys():
            if k not in spec_keys:
                spec_keys.append(k)

    return jsonify({"products": ordered, "spec_keys": spec_keys}), 200


@catalog_bp.route("/products/by-ids", methods=["POST"])
def products_by_ids():
    """Returns hydrated product records for a list of item IDs (used by guest wishlist)."""
    data = request.get_json(silent=True) or {}
    raw_ids = data.get("ids") or []
    ids = []
    for x in raw_ids:
        try:
            n = int(x)
            if n not in ids:
                ids.append(n)
        except (TypeError, ValueError):
            pass
    if not ids:
        return jsonify({"products": []}), 200

    placeholders = ",".join("?" for _ in ids)
    rows = query_all(
        f"""
        SELECT i.*, c.category_name, c.slug AS category_slug, b.brand_name,
               COALESCE(AVG(r.rating), 0) AS avg_rating,
               COUNT(r.review_id) AS review_count
        FROM items i
        JOIN categories c ON i.category_id = c.category_id
        JOIN brands b ON i.brand_id = b.brand_id
        LEFT JOIN reviews r ON r.item_id = i.item_id
        WHERE i.item_id IN ({placeholders}) AND i.status != 'Deleted'
        GROUP BY i.item_id, c.category_name, c.slug, b.brand_name
        """,
        tuple(ids),
    )
    hydrated = _hydrate_products(rows)
    by_id = {p["item_id"]: p for p in hydrated}
    ordered = [by_id[i] for i in ids if i in by_id]
    return jsonify({"products": ordered}), 200


@catalog_bp.route("/buying-guide", methods=["POST"])
def smart_buying_guide():
    """
    Rule-based Smart Appliance Buying Guide (FR-246 to FR-250).
    Scores matching products based on appliance type, room/family size, budget,
    and brand preference, and builds a human-readable match explanation for each.
    """
    data = request.get_json(silent=True) or {}
    category_slug = (data.get("category") or "").strip()
    room_size = (data.get("room_size") or "").strip()
    max_budget = data.get("budget")
    brand_pref = (data.get("brand") or "").strip()

    try:
        max_budget = float(max_budget) if max_budget else None
    except (TypeError, ValueError):
        max_budget = None

    where = ["i.status = 'Active'", "i.stock_quantity > 0"]
    params = []
    if category_slug and category_slug != "any":
        where.append("LOWER(c.slug) = LOWER(?)")
        params.append(category_slug)

    rows = query_all(
        f"""
        SELECT i.*, c.category_name, c.slug AS category_slug, b.brand_name,
               COALESCE(AVG(r.rating), 0) AS avg_rating,
               COUNT(r.review_id) AS review_count
        FROM items i
        JOIN categories c ON i.category_id = c.category_id
        JOIN brands b ON i.brand_id = b.brand_id
        LEFT JOIN reviews r ON r.item_id = i.item_id
        WHERE {' AND '.join(where)}
        GROUP BY i.item_id, c.category_name, c.slug, b.brand_name
        """,
        tuple(params),
    )

    products = _hydrate_products(rows)
    scored = []

    for p in products:
        score = 50
        reasons = []

        if room_size and room_size != "any":
            if (p.get("room_size") or "").lower() == room_size.lower():
                score += 25
                reasons.append(f"Sized right for {room_size.lower()} spaces ({p.get('capacity') or 'ideal capacity'})")
            else:
                reasons.append(f"Alternative capacity option ({p.get('capacity') or 'standard'})")

        if max_budget:
            if float(p["price"]) <= max_budget:
                score += 20
                saving = int(max_budget - float(p["price"]))
                reasons.append(f"Fits comfortably inside your Rs. {int(max_budget):,} budget (Rs. {saving:,} under)")
            elif float(p["price"]) <= max_budget * 1.15:
                score += 5
                reasons.append("Slightly above budget, included as a close value upgrade")
            else:
                score -= 20

        if brand_pref and brand_pref != "any":
            if p["brand_name"].lower() == brand_pref.lower():
                score += 20
                reasons.append(f"Matches your preferred brand ({p['brand_name']})")

        if p.get("wattage"):
            reasons.append(f"Rated at {p['wattage']}W for predictable WAPDA bills")

        if p["avg_rating"] >= 4.0:
            score += 5
            reasons.append(f"Highly rated by verified buyers ({p['avg_rating']}/5)")

        p["match_score"] = min(99, max(35, score))
        p["match_reasons"] = reasons
        scored.append(p)

    scored.sort(key=lambda x: (-x["match_score"], x["price"]))
    exact_exists = any(s["match_score"] >= 70 for s in scored)

    return jsonify(
        {
            "recommendations": scored[:6],
            "relaxed_note": (
                ""
                if exact_exists
                else "No exact match fit all filters, so we relaxed your criteria to show the closest available appliances."
            ),
        }
    ), 200
