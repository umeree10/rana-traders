import json
from backend.auth import hash_password, now_str
from backend.db import get_connection, is_postgres, query_one


def _ddl_statements():
    """
    Returns table creation SQL tailored to SQLite (offline) or PostgreSQL (Supabase online).
    Every table follows the 3NF normalized schema in the project documentation.
    """
    pk = "SERIAL PRIMARY KEY" if is_postgres() else "INTEGER PRIMARY KEY AUTOINCREMENT"
    num = "NUMERIC(12, 2)" if is_postgres() else "REAL"

    return [
        f"""
        CREATE TABLE IF NOT EXISTS users (
            user_id {pk},
            full_name VARCHAR(100) NOT NULL,
            username VARCHAR(50) NOT NULL UNIQUE,
            password_hash VARCHAR(255) NOT NULL,
            role VARCHAR(20) NOT NULL DEFAULT 'Customer',
            phone VARCHAR(20) NOT NULL,
            email VARCHAR(120) NOT NULL UNIQUE,
            address VARCHAR(255) NOT NULL DEFAULT '',
            loyalty_points INTEGER NOT NULL DEFAULT 0,
            status VARCHAR(20) NOT NULL DEFAULT 'Active',
            created_at VARCHAR(30) NOT NULL
        )
        """,
        f"""
        CREATE TABLE IF NOT EXISTS categories (
            category_id {pk},
            category_name VARCHAR(100) NOT NULL UNIQUE,
            slug VARCHAR(100) NOT NULL UNIQUE,
            parent_category_id INTEGER NULL REFERENCES categories(category_id) ON DELETE SET NULL,
            description VARCHAR(255) DEFAULT '',
            status VARCHAR(20) NOT NULL DEFAULT 'Active'
        )
        """,
        f"""
        CREATE TABLE IF NOT EXISTS brands (
            brand_id {pk},
            brand_name VARCHAR(100) NOT NULL UNIQUE,
            logo VARCHAR(255) DEFAULT '',
            description TEXT DEFAULT '',
            status VARCHAR(20) NOT NULL DEFAULT 'Active'
        )
        """,
        f"""
        CREATE TABLE IF NOT EXISTS dealers (
            dealer_id {pk},
            dealer_name VARCHAR(100) NOT NULL,
            company_name VARCHAR(150) NOT NULL,
            phone VARCHAR(20) NOT NULL,
            email VARCHAR(120) NOT NULL,
            city VARCHAR(60) NOT NULL,
            address VARCHAR(255) NOT NULL,
            status VARCHAR(20) NOT NULL DEFAULT 'Active'
        )
        """,
        """
        CREATE TABLE IF NOT EXISTS dealer_brands (
            dealer_id INTEGER NOT NULL REFERENCES dealers(dealer_id) ON DELETE CASCADE,
            brand_id INTEGER NOT NULL REFERENCES brands(brand_id) ON DELETE CASCADE,
            PRIMARY KEY (dealer_id, brand_id)
        )
        """,
        f"""
        CREATE TABLE IF NOT EXISTS items (
            item_id {pk},
            item_code VARCHAR(30) NOT NULL UNIQUE,
            item_name VARCHAR(180) NOT NULL,
            category_id INTEGER NOT NULL REFERENCES categories(category_id),
            brand_id INTEGER NOT NULL REFERENCES brands(brand_id),
            dealer_id INTEGER NULL REFERENCES dealers(dealer_id) ON DELETE SET NULL,
            price {num} NOT NULL,
            original_price {num} NULL,
            stock_quantity INTEGER NOT NULL DEFAULT 0,
            wattage INTEGER NULL,
            capacity VARCHAR(60) DEFAULT '',
            room_size VARCHAR(40) DEFAULT '',
            specs_json TEXT DEFAULT '{{}}',
            description TEXT DEFAULT '',
            is_featured INTEGER NOT NULL DEFAULT 0,
            status VARCHAR(25) NOT NULL DEFAULT 'Active',
            created_at VARCHAR(30) NOT NULL
        )
        """,
        f"""
        CREATE TABLE IF NOT EXISTS item_images (
            image_id {pk},
            item_id INTEGER NOT NULL REFERENCES items(item_id) ON DELETE CASCADE,
            image_path TEXT NOT NULL,
            is_primary INTEGER NOT NULL DEFAULT 0
        )
        """,
        f"""
        CREATE TABLE IF NOT EXISTS carts (
            cart_id {pk},
            user_id INTEGER NOT NULL UNIQUE REFERENCES users(user_id) ON DELETE CASCADE,
            created_at VARCHAR(30) NOT NULL
        )
        """,
        f"""
        CREATE TABLE IF NOT EXISTS cart_items (
            cart_item_id {pk},
            cart_id INTEGER NOT NULL REFERENCES carts(cart_id) ON DELETE CASCADE,
            item_id INTEGER NOT NULL REFERENCES items(item_id) ON DELETE CASCADE,
            quantity INTEGER NOT NULL DEFAULT 1,
            added_at VARCHAR(30) NOT NULL,
            UNIQUE (cart_id, item_id)
        )
        """,
        f"""
        CREATE TABLE IF NOT EXISTS coupons (
            coupon_id {pk},
            code VARCHAR(50) NOT NULL UNIQUE,
            discount_percent {num} NOT NULL,
            expiry_date VARCHAR(20) NOT NULL,
            minimum_order_amount {num} NOT NULL DEFAULT 0,
            usage_limit INTEGER NOT NULL DEFAULT 100,
            usage_count INTEGER NOT NULL DEFAULT 0,
            status VARCHAR(20) NOT NULL DEFAULT 'Active'
        )
        """,
        f"""
        CREATE TABLE IF NOT EXISTS orders (
            order_id {pk},
            order_number VARCHAR(30) NOT NULL UNIQUE,
            user_id INTEGER NULL REFERENCES users(user_id),
            customer_name VARCHAR(120) NOT NULL DEFAULT '',
            customer_email VARCHAR(120) NOT NULL DEFAULT '',
            coupon_id INTEGER NULL REFERENCES coupons(coupon_id) ON DELETE SET NULL,
            subtotal {num} NOT NULL DEFAULT 0,
            discount_amount {num} NOT NULL DEFAULT 0,
            loyalty_discount {num} NOT NULL DEFAULT 0,
            points_redeemed INTEGER NOT NULL DEFAULT 0,
            points_earned INTEGER NOT NULL DEFAULT 0,
            total_amount {num} NOT NULL,
            status VARCHAR(30) NOT NULL DEFAULT 'Pending',
            cancel_reason VARCHAR(255) DEFAULT '',
            delivery_address VARCHAR(255) NOT NULL,
            city VARCHAR(60) DEFAULT 'KallurKot',
            phone VARCHAR(20) DEFAULT '',
            created_at VARCHAR(30) NOT NULL
        )
        """,
        f"""
        CREATE TABLE IF NOT EXISTS order_items (
            order_item_id {pk},
            order_id INTEGER NOT NULL REFERENCES orders(order_id) ON DELETE CASCADE,
            item_id INTEGER NOT NULL REFERENCES items(item_id),
            quantity INTEGER NOT NULL,
            unit_price {num} NOT NULL
        )
        """,
        f"""
        CREATE TABLE IF NOT EXISTS payments (
            payment_id {pk},
            order_id INTEGER NOT NULL UNIQUE REFERENCES orders(order_id) ON DELETE CASCADE,
            payment_method VARCHAR(30) NOT NULL,
            amount {num} NOT NULL,
            transaction_id VARCHAR(100) NULL,
            account_number VARCHAR(40) DEFAULT '',
            status VARCHAR(25) NOT NULL DEFAULT 'Pending',
            paid_at VARCHAR(30) NULL
        )
        """,
        f"""
        CREATE TABLE IF NOT EXISTS drivers (
            driver_id {pk},
            full_name VARCHAR(100) NOT NULL,
            phone VARCHAR(20) NOT NULL UNIQUE,
            cnic VARCHAR(20) NOT NULL UNIQUE,
            vehicle_number VARCHAR(30) NOT NULL,
            city VARCHAR(60) NOT NULL,
            status VARCHAR(25) NOT NULL DEFAULT 'Available'
        )
        """,
        f"""
        CREATE TABLE IF NOT EXISTS order_drivers (
            assignment_id {pk},
            order_id INTEGER NOT NULL REFERENCES orders(order_id) ON DELETE CASCADE,
            driver_id INTEGER NOT NULL REFERENCES drivers(driver_id),
            assigned_at VARCHAR(30) NOT NULL,
            delivery_status VARCHAR(30) NOT NULL DEFAULT 'Out for Delivery',
            delivered_at VARCHAR(30) NULL
        )
        """,
        f"""
        CREATE TABLE IF NOT EXISTS reviews (
            review_id {pk},
            user_id INTEGER NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
            item_id INTEGER NOT NULL REFERENCES items(item_id) ON DELETE CASCADE,
            rating INTEGER NOT NULL,
            comment TEXT DEFAULT '',
            is_verified_buyer INTEGER NOT NULL DEFAULT 1,
            created_at VARCHAR(30) NOT NULL,
            UNIQUE (user_id, item_id)
        )
        """,
        f"""
        CREATE TABLE IF NOT EXISTS wishlists (
            wishlist_id {pk},
            user_id INTEGER NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
            item_id INTEGER NOT NULL REFERENCES items(item_id) ON DELETE CASCADE,
            added_at VARCHAR(30) NOT NULL,
            UNIQUE (user_id, item_id)
        )
        """,
        f"""
        CREATE TABLE IF NOT EXISTS price_alerts (
            alert_id {pk},
            user_id INTEGER NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
            item_id INTEGER NOT NULL REFERENCES items(item_id) ON DELETE CASCADE,
            target_price {num} NOT NULL,
            is_notified INTEGER NOT NULL DEFAULT 0,
            created_at VARCHAR(30) NOT NULL
        )
        """,
        f"""
        CREATE TABLE IF NOT EXISTS loyalty_transactions (
            points_id {pk},
            user_id INTEGER NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
            order_id INTEGER NULL REFERENCES orders(order_id) ON DELETE SET NULL,
            points_earned INTEGER NOT NULL DEFAULT 0,
            points_redeemed INTEGER NOT NULL DEFAULT 0,
            transaction_type VARCHAR(40) NOT NULL,
            note VARCHAR(255) DEFAULT '',
            created_at VARCHAR(30) NOT NULL
        )
        """,
        f"""
        CREATE TABLE IF NOT EXISTS notifications (
            notification_id {pk},
            user_id INTEGER NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
            type VARCHAR(40) NOT NULL,
            channel VARCHAR(20) NOT NULL DEFAULT 'Email',
            title VARCHAR(150) NOT NULL,
            message TEXT NOT NULL,
            is_read INTEGER NOT NULL DEFAULT 0,
            sent_at VARCHAR(30) NOT NULL,
            status VARCHAR(20) NOT NULL DEFAULT 'Sent'
        )
        """,
        f"""
        CREATE TABLE IF NOT EXISTS banners (
            banner_id {pk},
            title VARCHAR(160) NOT NULL,
            subtitle VARCHAR(255) DEFAULT '',
            badge_text VARCHAR(60) DEFAULT '',
            cta_text VARCHAR(60) DEFAULT 'Shop Now',
            cta_link VARCHAR(200) DEFAULT '/catalog.html',
            image_path TEXT NOT NULL,
            status VARCHAR(20) NOT NULL DEFAULT 'Active',
            created_at VARCHAR(30) NOT NULL
        )
        """,
        f"""
        CREATE TABLE IF NOT EXISTS faqs (
            faq_id {pk},
            topic VARCHAR(60) NOT NULL DEFAULT 'General',
            question TEXT NOT NULL,
            answer TEXT NOT NULL,
            created_at VARCHAR(30) NOT NULL
        )
        """,
        f"""
        CREATE TABLE IF NOT EXISTS tariff_rates (
            rate_id {pk},
            rate_per_unit {num} NOT NULL,
            updated_at VARCHAR(30) NOT NULL,
            updated_by_user_id INTEGER NOT NULL REFERENCES users(user_id)
        )
        """,
        f"""
        CREATE TABLE IF NOT EXISTS contact_inquiries (
            inquiry_id {pk},
            name VARCHAR(100) NOT NULL,
            email VARCHAR(120) NOT NULL,
            subject VARCHAR(160) NOT NULL,
            message TEXT NOT NULL,
            status VARCHAR(25) NOT NULL DEFAULT 'Open',
            created_at VARCHAR(30) NOT NULL
        )
        """,
        f"""
        CREATE TABLE IF NOT EXISTS password_resets (
            reset_id {pk},
            user_id INTEGER NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
            reset_code VARCHAR(20) NOT NULL,
            expires_at VARCHAR(30) NOT NULL,
            used INTEGER NOT NULL DEFAULT 0,
            created_at VARCHAR(30) NOT NULL
        )
        """,
    ]


def _ensure_guest_order_schema():
    """Upgrades older SQLite or PostgreSQL orders tables so guest checkout works without an account."""
    if is_postgres():
        try:
            with get_connection() as conn:
                cur = conn.cursor()
                cur.execute("ALTER TABLE orders ALTER COLUMN user_id DROP NOT NULL")
                cur.execute("ALTER TABLE orders ADD COLUMN IF NOT EXISTS customer_name VARCHAR(120) NOT NULL DEFAULT ''")
                cur.execute("ALTER TABLE orders ADD COLUMN IF NOT EXISTS customer_email VARCHAR(120) NOT NULL DEFAULT ''")
        except Exception:
            pass
        return
    try:
        with get_connection() as conn:
            cur = conn.cursor()
            cols = cur.execute("PRAGMA table_info(orders)").fetchall()
            if not cols:
                return
            col_map = {c[1]: c for c in cols}
            needs_rebuild = ("customer_name" not in col_map) or (col_map.get("user_id") and col_map["user_id"][3] == 1)
            if not needs_rebuild:
                return

            # Safely rebuild orders table in SQLite so user_id becomes nullable and guest name/email exist
            cur.execute("PRAGMA foreign_keys = OFF")
            cur.execute(
                """
                CREATE TABLE orders_new (
                    order_id INTEGER PRIMARY KEY AUTOINCREMENT,
                    order_number VARCHAR(30) NOT NULL UNIQUE,
                    user_id INTEGER NULL REFERENCES users(user_id),
                    customer_name VARCHAR(120) NOT NULL DEFAULT '',
                    customer_email VARCHAR(120) NOT NULL DEFAULT '',
                    coupon_id INTEGER NULL REFERENCES coupons(coupon_id) ON DELETE SET NULL,
                    subtotal REAL NOT NULL DEFAULT 0,
                    discount_amount REAL NOT NULL DEFAULT 0,
                    loyalty_discount REAL NOT NULL DEFAULT 0,
                    points_redeemed INTEGER NOT NULL DEFAULT 0,
                    points_earned INTEGER NOT NULL DEFAULT 0,
                    total_amount REAL NOT NULL,
                    status VARCHAR(30) NOT NULL DEFAULT 'Pending',
                    cancel_reason VARCHAR(255) DEFAULT '',
                    delivery_address VARCHAR(255) NOT NULL,
                    city VARCHAR(60) DEFAULT 'KallurKot',
                    phone VARCHAR(20) DEFAULT '',
                    created_at VARCHAR(30) NOT NULL
                )
                """
            )
            cur.execute(
                """
                INSERT INTO orders_new (
                    order_id, order_number, user_id, customer_name, customer_email, coupon_id,
                    subtotal, discount_amount, loyalty_discount, points_redeemed, points_earned,
                    total_amount, status, cancel_reason, delivery_address, city, phone, created_at
                )
                SELECT o.order_id, o.order_number, o.user_id,
                       COALESCE(u.full_name, 'Guest Customer'),
                       COALESCE(u.email, ''),
                       o.coupon_id, o.subtotal, o.discount_amount, o.loyalty_discount,
                       o.points_redeemed, o.points_earned, o.total_amount, o.status,
                       o.cancel_reason, o.delivery_address, o.city, o.phone, o.created_at
                FROM orders o
                LEFT JOIN users u ON u.user_id = o.user_id
                """
            )
            cur.execute("DROP TABLE orders")
            cur.execute("ALTER TABLE orders_new RENAME TO orders")
            cur.execute("PRAGMA foreign_keys = ON")
    except Exception:
        pass


def init_db():
    """Creates all tables if missing, then seeds realistic store data once."""
    # Fast-path on serverless cold starts: 1 lightweight query confirms tables & data exist
    try:
        existing = query_one("SELECT COUNT(*) AS cnt FROM users")
        if existing and int(existing["cnt"]) > 0:
            if not is_postgres():
                _ensure_guest_order_schema()
            return
    except Exception:
        pass

    with get_connection() as conn:
        cur = conn.cursor()
        for stmt in _ddl_statements():
            cur.execute(stmt)

    _ensure_guest_order_schema()

    # Only seed when the users table is completely empty
    existing = query_one("SELECT COUNT(*) AS cnt FROM users")
    if existing and int(existing["cnt"]) > 0:
        return

    _seed_initial_data()


def _seed_initial_data():
    """
    Populates Rana Electronics with realistic Pakistani appliances, brands,
    dealers, drivers, coupons, FAQs, sample orders, and verified reviews
    so the storefront and admin panel are immediately demo-ready for viva.
    """
    from backend.db import execute, insert_and_get_id

    ts = now_str()

    # 1. Seed Users (Admin + Demo Customers)
    admin_id = insert_and_get_id(
        """
        INSERT INTO users (full_name, username, password_hash, role, phone, email, address, loyalty_points, status, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            "Rana Imran",
            "admin",
            hash_password("admin123"),
            "Admin",
            "0300-7780200",
            "admin@ranatraders.pk",
            "574C+W49, Main Bazaar, KallurKot, Punjab",
            0,
            "Active",
            ts,
        ),
        pk_col="user_id",
    )

    cust1_id = insert_and_get_id(
        """
        INSERT INTO users (full_name, username, password_hash, role, phone, email, address, loyalty_points, status, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            "Muhammad Raheel Ibrar",
            "raheel",
            hash_password("customer123"),
            "Customer",
            "0301-5541290",
            "raheel@example.com",
            "House 14, Sector G-10/2, Islamabad",
            1450,
            "Active",
            ts,
        ),
        pk_col="user_id",
    )

    cust2_id = insert_and_get_id(
        """
        INSERT INTO users (full_name, username, password_hash, role, phone, email, address, loyalty_points, status, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            "Muhammad Umar",
            "umar",
            hash_password("customer123"),
            "Customer",
            "0333-8824510",
            "umar@example.com",
            "Street 8, Satellite Town, Rawalpindi",
            820,
            "Active",
            ts,
        ),
        pk_col="user_id",
    )

    cust3_id = insert_and_get_id(
        """
        INSERT INTO users (full_name, username, password_hash, role, phone, email, address, loyalty_points, status, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            "Ayesha Siddiqui",
            "ayesha",
            hash_password("customer123"),
            "Customer",
            "0321-4479012",
            "ayesha@example.com",
            "Model Town Block C, Lahore",
            640,
            "Active",
            ts,
        ),
        pk_col="user_id",
    )

    # 2. Seed Categories
    categories_data = [
        ("Air Conditioners", "air-conditioners", "Energy-efficient T3 & Full DC Inverter split ACs"),
        ("Refrigerators", "refrigerators", "Glass door, digital inverter & side-by-side refrigerators"),
        ("LED TVs", "led-tvs", "4K UHD, QLED & Google Smart LED televisions"),
        ("Washing Machines", "washing-machines", "Front-load & top-load fully automatic inverter washers"),
        ("Kitchen Appliances", "kitchen-appliances", "Microwaves, air fryers & built-in kitchen essentials"),
        ("Geysers & Heaters", "geysers-heaters", "Instant electric & dual gas-electric water geysers"),
        ("Small Appliances", "small-appliances", "Air fryers, blenders, irons & everyday home tools"),
    ]
    cat_ids = {}
    for name, slug, desc in categories_data:
        cat_ids[slug] = insert_and_get_id(
            "INSERT INTO categories (category_name, slug, description, status) VALUES (?, ?, ?, 'Active')",
            (name, slug, desc),
            pk_col="category_id",
        )

    # 3. Seed Brands
    brands_data = [
        ("Haier", "Global #1 major appliances brand in Pakistan with nationwide warranty."),
        ("Dawlance", "Trusted Pakistani home appliances engineered for local voltage & climate."),
        ("Gree", "World-leading air conditioning specialist famous for T3 tropical compressors."),
        ("TCL", "Innovative 4K QLED & Mini-LED Google TVs and inverter air conditioners."),
        ("Samsung", "Flagship consumer electronics, Crystal UHD TVs & Digital Inverter appliances."),
        ("Orient", "Smart Pakistani home appliances with eComfort inverter technology."),
        ("Kenwood", "Precision kitchen appliances and reliable DC inverter cooling solutions."),
        ("Philips", "Premium personal care, air fryers, and small domestic appliances."),
    ]
    brand_ids = {}
    for bname, bdesc in brands_data:
        brand_ids[bname] = insert_and_get_id(
            "INSERT INTO brands (brand_name, description, status) VALUES (?, ?, 'Active')",
            (bname, bdesc),
            pk_col="brand_id",
        )

    # 4. Seed Dealers & Brand Links
    dealers_data = [
        (
            "Tariq Mehmood",
            "Al-Fatah Cooling Distributors",
            "0300-4120987",
            "tariq@alfatahdist.pk",
            "Lahore",
            "Hall Road Electronics Plaza, Lahore",
            ["Haier", "Gree", "Orient"],
        ),
        (
            "Kamran Qureshi",
            "Capital Appliances Supply Co.",
            "0333-5112345",
            "kamran@capitalappliances.pk",
            "Islamabad",
            "Plot 18, I-9 Industrial Area, Islamabad",
            ["Dawlance", "Samsung", "TCL"],
        ),
        (
            "Bilal Chaudhry",
            "Punjab Kitchen & Home Wholesale",
            "0321-7765432",
            "bilal@punjabwholesale.pk",
            "Faisalabad",
            "Karkhana Bazaar, Faisalabad",
            ["Kenwood", "Philips", "Dawlance"],
        ),
    ]
    dealer_ids = []
    for dname, comp, phone, email, city, addr, blist in dealers_data:
        did = insert_and_get_id(
            """
            INSERT INTO dealers (dealer_name, company_name, phone, email, city, address, status)
            VALUES (?, ?, ?, ?, ?, ?, 'Active')
            """,
            (dname, comp, phone, email, city, addr),
            pk_col="dealer_id",
        )
        dealer_ids.append(did)
        for bname in blist:
            execute(
                "INSERT INTO dealer_brands (dealer_id, brand_id) VALUES (?, ?)",
                (did, brand_ids[bname]),
            )

    # 5. Seed Products (14 realistic Pakistani electronics items across all categories)
    products = [
        {
            "code": "RES-AC-101",
            "name": "Haier 1.5 Ton Thunder T3 DC Inverter AC (HSU-18HFTCD)",
            "cat": "air-conditioners",
            "brand": "Haier",
            "dealer": dealer_ids[0],
            "price": 168500,
            "orig": 182000,
            "stock": 14,
            "wattage": 1250,
            "capacity": "1.5 Ton",
            "room_size": "Medium",
            "featured": 1,
            "img": "/images/prod-ac-white.png",
            "gallery": ["/images/prod-ac-white.png", "/images/prod-ac-silver.png"],
            "desc": "Built for extreme Pakistani summers up to 52°C with Full DC T3 Inverter compressor, UPS enabled operation, and 1-minute turbo cooling.",
            "specs": {
                "Capacity": "1.5 Ton (18,000 BTU)",
                "Compressor": "T3 Tropical Full DC Inverter",
                "Power Input": "1250W (Up to 60% Energy Saving)",
                "Cooling & Heating": "Heat & Cool",
                "Voltage Range": "130V - 260V Low Voltage Start",
                "Warranty": "10 Years Compressor / 4 Years PCB",
            },
        },
        {
            "code": "RES-AC-102",
            "name": "Gree 1.5 Ton Fairy T3 Inverter AC (GS-18FITH11S)",
            "cat": "air-conditioners",
            "brand": "Gree",
            "dealer": dealer_ids[0],
            "price": 179900,
            "orig": 195000,
            "stock": 9,
            "wattage": 1180,
            "capacity": "1.5 Ton",
            "room_size": "Medium",
            "featured": 1,
            "img": "/images/prod-ac-silver.png",
            "gallery": ["/images/prod-ac-silver.png", "/images/prod-ac-white.png"],
            "desc": "Signature curved silver design with G10 inverter technology, built-in Wi-Fi smart control, and ultra-quiet 22dB night mode.",
            "specs": {
                "Capacity": "1.5 Ton (18,000 BTU)",
                "Compressor": "G10 T3 Inverter",
                "Power Input": "1180W (A++ Energy Class)",
                "Cooling & Heating": "Heat & Cool",
                "Smart Control": "Built-in Wi-Fi App Control",
                "Warranty": "10 Years Compressor / 1 Year Parts",
            },
        },
        {
            "code": "RES-AC-103",
            "name": "Orient 1.0 Ton Ultron eComfort DC Inverter AC",
            "cat": "air-conditioners",
            "brand": "Orient",
            "dealer": dealer_ids[0],
            "price": 129500,
            "orig": 139000,
            "stock": 18,
            "wattage": 890,
            "capacity": "1.0 Ton",
            "room_size": "Small",
            "featured": 0,
            "img": "/images/prod-ac-white.png",
            "gallery": ["/images/prod-ac-white.png"],
            "desc": "Ideal for bedrooms up to 140 sq.ft. Features Japanese PCB kit, gold-fin anti-rust condenser, and real-time wattage tracking.",
            "specs": {
                "Capacity": "1.0 Ton (12,000 BTU)",
                "Compressor": "Full DC Inverter",
                "Power Input": "890W",
                "Cooling & Heating": "Heat & Cool",
                "Voltage Range": "140V - 260V",
                "Warranty": "10 Years Compressor / 3 Years PCB",
            },
        },
        {
            "code": "RES-AC-104",
            "name": "Kenwood 2.0 Ton eLuxury Pro T3 Inverter AC",
            "cat": "air-conditioners",
            "brand": "Kenwood",
            "dealer": dealer_ids[2],
            "price": 224000,
            "orig": 242000,
            "stock": 4,
            "wattage": 1680,
            "capacity": "2.0 Ton",
            "room_size": "Large",
            "featured": 0,
            "img": "/images/prod-ac-silver.png",
            "gallery": ["/images/prod-ac-silver.png", "/images/prod-ac-white.png"],
            "desc": "Heavy-duty 2-ton cooling designed for lounges, drawing rooms, and offices with 4D long-distance airflow up to 50 feet.",
            "specs": {
                "Capacity": "2.0 Ton (24,000 BTU)",
                "Compressor": "Heavy-Duty T3 DC Inverter",
                "Power Input": "1680W",
                "Cooling & Heating": "Heat & Cool",
                "Air Throw": "50 Feet 4D Airflow",
                "Warranty": "10 Years Compressor / 4 Years PCB",
            },
        },
        {
            "code": "RES-RF-201",
            "name": "Dawlance 9191 Avante+ Glass Door Inverter Refrigerator (16 Cu.Ft)",
            "cat": "refrigerators",
            "brand": "Dawlance",
            "dealer": dealer_ids[1],
            "price": 134500,
            "orig": 146000,
            "stock": 11,
            "wattage": 145,
            "capacity": "16 Cu.Ft",
            "room_size": "Medium",
            "featured": 1,
            "img": "/images/prod-fridge-glass.png",
            "gallery": ["/images/prod-fridge-glass.png", "/images/prod-fridge-silver.png"],
            "desc": "Pakistan's favorite glass-door inverter refrigerator featuring Vitamin Fresh technology, 55% energy savings, and low-voltage start at 135V.",
            "specs": {
                "Capacity": "16 Cu.Ft (440 Liters)",
                "Technology": "Hybrid Cooling Inverter",
                "Power Input": "145W",
                "Door Finish": "Tempered Obsidian Black Glass",
                "Shelves": "Toughened Glass (5 Shelves)",
                "Warranty": "12 Years Compressor",
            },
        },
        {
            "code": "RES-RF-202",
            "name": "Haier HRF-622ICG Side-by-Side Twin Inverter Refrigerator (22 Cu.Ft)",
            "cat": "refrigerators",
            "brand": "Haier",
            "dealer": dealer_ids[0],
            "price": 269000,
            "orig": 289000,
            "stock": 5,
            "wattage": 185,
            "capacity": "22 Cu.Ft",
            "room_size": "Large",
            "featured": 1,
            "img": "/images/prod-fridge-silver.png",
            "gallery": ["/images/prod-fridge-silver.png", "/images/prod-fridge-glass.png"],
            "desc": "Spacious twin-inverter side-by-side fridge with external touch display, multi-air flow No-Frost cooling, and Deo Fresh odor filter.",
            "specs": {
                "Capacity": "22 Cu.Ft (622 Liters)",
                "Technology": "Twin Inverter No-Frost",
                "Power Input": "185W",
                "Door Finish": "Brushed Inox Stainless Steel",
                "Control Panel": "External Digital Touch LED",
                "Warranty": "10 Years Compressor",
            },
        },
        {
            "code": "RES-RF-203",
            "name": "Orient Grand 350L Crystal Glass Inverter Fridge (12 Cu.Ft)",
            "cat": "refrigerators",
            "brand": "Orient",
            "dealer": dealer_ids[0],
            "price": 98500,
            "orig": 107000,
            "stock": 12,
            "wattage": 120,
            "capacity": "12 Cu.Ft",
            "room_size": "Small",
            "featured": 0,
            "img": "/images/prod-fridge-glass.png",
            "gallery": ["/images/prod-fridge-glass.png"],
            "desc": "Compact, ultra-efficient refrigerator ideal for couples and small families with roll-bond fast freezing and 100% copper tubing.",
            "specs": {
                "Capacity": "12 Cu.Ft (350 Liters)",
                "Technology": "ECM DC Inverter",
                "Power Input": "120W",
                "Door Finish": "Glossy Charcoal Glass",
                "Cooling Retention": "Up to 18 Hours Power Outage",
                "Warranty": "10 Years Compressor",
            },
        },
        {
            "code": "RES-TV-301",
            "name": "TCL 55-Inch C655 4K QLED Google Smart TV",
            "cat": "led-tvs",
            "brand": "TCL",
            "dealer": dealer_ids[1],
            "price": 154900,
            "orig": 169000,
            "stock": 10,
            "wattage": 135,
            "capacity": "55 Inch",
            "room_size": "Medium",
            "featured": 1,
            "img": "/images/prod-tv.png",
            "gallery": ["/images/prod-tv.png"],
            "desc": "Quantum Dot 4K HDR10+ display with Dolby Vision, ONKYO 2.1ch built-in subwoofer, 120Hz Game Accelerator, and hands-free Google TV.",
            "specs": {
                "Screen Size": "55 Inch (Bezel-Less Metallic)",
                "Resolution": "4K Ultra HD QLED (3840x2160)",
                "Power Input": "135W",
                "Operating System": "Google TV (Netflix, YouTube, Prime)",
                "Audio": "35W ONKYO Dolby Atmos",
                "Warranty": "2 Years Official Brand Warranty",
            },
        },
        {
            "code": "RES-TV-302",
            "name": "Samsung 65-Inch DU8000 Crystal UHD 4K Smart TV",
            "cat": "led-tvs",
            "brand": "Samsung",
            "dealer": dealer_ids[1],
            "price": 238000,
            "orig": 255000,
            "stock": 3,
            "wattage": 165,
            "capacity": "65 Inch",
            "room_size": "Large",
            "featured": 1,
            "img": "/images/prod-tv.png",
            "gallery": ["/images/prod-tv.png"],
            "desc": "AirSlim cinema-grade 65-inch panel powered by Crystal Processor 4K, Dynamic Crystal Color, and Tizen Smart Hub.",
            "specs": {
                "Screen Size": "65 Inch AirSlim",
                "Resolution": "4K Crystal UHD (3840x2160)",
                "Power Input": "165W",
                "Operating System": "Samsung Tizen OS",
                "Connectivity": "3x HDMI, 2x USB, Wi-Fi 5, BT 5.2",
                "Warranty": "2 Years Official Warranty",
            },
        },
        {
            "code": "RES-WM-401",
            "name": "Haier 8KG Direct Drive Front-Load Inverter Washer (HW80-BP12929)",
            "cat": "washing-machines",
            "brand": "Haier",
            "dealer": dealer_ids[0],
            "price": 124900,
            "orig": 135000,
            "stock": 8,
            "wattage": 480,
            "capacity": "8 KG",
            "room_size": "Medium",
            "featured": 1,
            "img": "/images/prod-washer-front.png",
            "gallery": ["/images/prod-washer-front.png", "/images/prod-washer-top.png"],
            "desc": "Quiet BLDC inverter front-load washing machine with Steam Refresh, 15-minute Quick Wash, and Antibacterial ABT gasket.",
            "specs": {
                "Capacity": "8 KG Front Load",
                "Motor": "Direct Drive BLDC Inverter",
                "Power Input": "480W (Wash Average)",
                "Spin Speed": "1200 RPM",
                "Programs": "15 Smart Wash Programs + Steam",
                "Warranty": "10 Years Motor / 1 Year Parts",
            },
        },
        {
            "code": "RES-WM-402",
            "name": "Dawlance 10KG Top-Load Fully Automatic Washer (DWT-260)",
            "cat": "washing-machines",
            "brand": "Dawlance",
            "dealer": dealer_ids[1],
            "price": 84500,
            "orig": 92000,
            "stock": 15,
            "wattage": 420,
            "capacity": "10 KG",
            "room_size": "Large",
            "featured": 0,
            "img": "/images/prod-washer-top.png",
            "gallery": ["/images/prod-washer-top.png"],
            "desc": "Built for large family laundry loads with Extreme Plus water-pressure pulsator, soft-close tempered glass lid, and tub clean cycle.",
            "specs": {
                "Capacity": "10 KG Top Load",
                "Motor": "Pro-Fabric Inverter",
                "Power Input": "420W",
                "Lid Material": "Soft-Close Tempered Glass",
                "Programs": "10 Automatic Cycles",
                "Warranty": "10 Years Motor Warranty",
            },
        },
        {
            "code": "RES-KA-501",
            "name": "Dawlance DW-136G 30L Digital Grill Microwave Oven",
            "cat": "kitchen-appliances",
            "brand": "Dawlance",
            "dealer": dealer_ids[1],
            "price": 32900,
            "orig": 36500,
            "stock": 20,
            "wattage": 1000,
            "capacity": "30 Liters",
            "room_size": "Small",
            "featured": 1,
            "img": "/images/prod-microwave.png",
            "gallery": ["/images/prod-microwave.png"],
            "desc": "30-liter mirror-finish digital microwave with built-in grill, 50 pre-programmed Pakistani & continental recipes, and child safety lock.",
            "specs": {
                "Capacity": "30 Liters",
                "Type": "Microwave + Grill",
                "Power Input": "1000W",
                "Built-in Recipes": "50 Pakistani & Bakery Presets",
                "Control": "Digital Touch + LED Display",
                "Warranty": "2 Years Official Warranty",
            },
        },
        {
            "code": "RES-GY-601",
            "name": "Haier ES30V-F1 30L Shock-Proof Electric Water Geyser",
            "cat": "geysers-heaters",
            "brand": "Haier",
            "dealer": dealer_ids[0],
            "price": 38500,
            "orig": 42000,
            "stock": 12,
            "wattage": 1500,
            "capacity": "30 Liters",
            "room_size": "Medium",
            "featured": 0,
            "img": "/images/prod-geyser.png",
            "gallery": ["/images/prod-geyser.png"],
            "desc": "Patented SafeCare shock-proof technology with 3D rapid heating, titanium enamel inner tank, and precise digital thermostat.",
            "specs": {
                "Capacity": "30 Liters",
                "Safety": "Shock-Proof SafeCare System",
                "Power Input": "1500W / 2000W Dual Mode",
                "Inner Tank": "UMC Titanium Enamel Anti-Rust",
                "Max Temperature": "75°C Digital Thermostat",
                "Warranty": "7 Years Tank / 4 Years Element",
            },
        },
        {
            "code": "RES-SA-701",
            "name": "Philips Essential 6.2L Digital RapidAir XL Air Fryer",
            "cat": "small-appliances",
            "brand": "Philips",
            "dealer": dealer_ids[2],
            "price": 44500,
            "orig": 49900,
            "stock": 7,
            "wattage": 1700,
            "capacity": "6.2 Liters",
            "room_size": "Small",
            "featured": 1,
            "img": "/images/prod-small.png",
            "gallery": ["/images/prod-small.png"],
            "desc": "Cook crispy, healthy meals with up to 90% less fat using RapidAir starfish technology, 7 touch presets, and dishwasher-safe basket.",
            "specs": {
                "Capacity": "6.2 Liters (Family XL)",
                "Technology": "RapidAir Hot Air Circulation",
                "Power Input": "1700W",
                "Controls": "Digital Touchscreen (7 Presets)",
                "Cleaning": "QuickClean Non-Stick Basket",
                "Warranty": "2 Years International Warranty",
            },
        },
        {
            "code": "RT-AC-105",
            "name": "Haier 2.0 Ton Floor Standing Cabinet Inverter AC (HPU-24HF)",
            "cat": "air-conditioners",
            "brand": "Haier",
            "dealer": dealer_ids[0],
            "price": 319000,
            "orig": 345000,
            "stock": 5,
            "wattage": 1850,
            "capacity": "2.0 Ton",
            "room_size": "Large",
            "featured": 1,
            "img": "/images/prod-ac-standing.jpg",
            "gallery": ["/images/prod-ac-standing.jpg", "/images/prod-ac-white.png"],
            "desc": "Powerful floor-standing T3 DC inverter tower built for large halls, lounges, and offices with 60-foot air throw and rapid 30-second turbo cooling.",
            "specs": {
                "Capacity": "2.0 Ton (24,000 BTU Floor Standing)",
                "Compressor": "Heavy-Duty T3 DC Inverter",
                "Power Input": "1850W",
                "Air Throw": "60 Feet 3D Wide Airflow",
                "Cooling & Heating": "Heat & Cool",
                "Warranty": "10 Years Compressor / 1 Year Parts",
            },
        },
        {
            "code": "RT-AC-106",
            "name": "Dawlance 1.5 Ton Mega T3 Pro DC Inverter AC (DWP-18T3)",
            "cat": "air-conditioners",
            "brand": "Dawlance",
            "dealer": dealer_ids[1],
            "price": 162500,
            "orig": 176000,
            "stock": 14,
            "wattage": 1220,
            "capacity": "1.5 Ton",
            "room_size": "Medium",
            "featured": 0,
            "img": "/images/prod-ac-white.png",
            "gallery": ["/images/prod-ac-white.png", "/images/prod-ac-silver.png"],
            "desc": "Engineered for extreme Pakistani summers up to 55°C with self-cleaning evaporator, gold-fin condenser, and low-voltage start at 145V.",
            "specs": {
                "Capacity": "1.5 Ton (18,000 BTU)",
                "Compressor": "T3 Tropicalized DC Inverter",
                "Power Input": "1220W",
                "Voltage Range": "145V - 265V",
                "Cooling & Heating": "Heat & Cool",
                "Warranty": "12 Years Compressor / 4 Years PCB",
            },
        },
        {
            "code": "RT-RF-204",
            "name": "Dawlance 91999 Double-Door Inverter Deep Freezer (15 Cu.Ft)",
            "cat": "refrigerators",
            "brand": "Dawlance",
            "dealer": dealer_ids[1],
            "price": 119500,
            "orig": 129000,
            "stock": 9,
            "wattage": 155,
            "capacity": "15 Cu.Ft",
            "room_size": "Large",
            "featured": 1,
            "img": "/images/prod-deep-freezer.jpg",
            "gallery": ["/images/prod-deep-freezer.jpg"],
            "desc": "Dual-compartment inverter deep freezer offering up to 55% electricity savings, 5-way cooling coils, and up to 72 hours of cooling retention during outages.",
            "specs": {
                "Capacity": "15 Cu.Ft (425 Liters)",
                "Technology": "Hybrid Inverter Deep Freeze",
                "Power Input": "155W",
                "Doors": "Twin Flip-Up Sealed Lids",
                "Cooling Retention": "Up to 72 Hours",
                "Warranty": "12 Years Compressor",
            },
        },
        {
            "code": "RT-RF-205",
            "name": "Samsung 18 Cu.Ft Twin Cooling Plus Digital Inverter Fridge",
            "cat": "refrigerators",
            "brand": "Samsung",
            "dealer": dealer_ids[1],
            "price": 218000,
            "orig": 236000,
            "stock": 6,
            "wattage": 160,
            "capacity": "18 Cu.Ft",
            "room_size": "Large",
            "featured": 0,
            "img": "/images/prod-fridge-silver.png",
            "gallery": ["/images/prod-fridge-silver.png", "/images/prod-fridge-glass.png"],
            "desc": "Independent fridge and freezer evaporators keep vegetables fresh twice as long without odor mixing, with 5 convertible Smart Modes.",
            "specs": {
                "Capacity": "18 Cu.Ft (510 Liters)",
                "Technology": "Twin Cooling Plus No-Frost",
                "Power Input": "160W",
                "Door Finish": "Brushed Silver Metallic",
                "Smart Modes": "5-in-1 Convertible Freezer",
                "Warranty": "20 Years Digital Inverter Compressor",
            },
        },
        {
            "code": "RT-TV-303",
            "name": "TCL 43-Inch P655 4K UHD Google Smart LED TV",
            "cat": "led-tvs",
            "brand": "TCL",
            "dealer": dealer_ids[1],
            "price": 92500,
            "orig": 102000,
            "stock": 13,
            "wattage": 85,
            "capacity": "43 Inch",
            "room_size": "Small",
            "featured": 1,
            "img": "/images/prod-tv-43.jpg",
            "gallery": ["/images/prod-tv-43.jpg", "/images/prod-tv.png"],
            "desc": "Crisp 4K HDR10 frameless bedroom & lounge Smart TV powered by AiPQ Processor, Dolby Audio, and Google Assistant voice remote.",
            "specs": {
                "Screen Size": "43 Inch Metallic Bezel-Less",
                "Resolution": "4K Ultra HD (3840x2160)",
                "Power Input": "85W",
                "Operating System": "Google TV (YouTube, Netflix, Prime)",
                "Audio": "20W Dolby Audio",
                "Warranty": "2 Years Official Brand Warranty",
            },
        },
        {
            "code": "RT-TV-304",
            "name": "Haier 50-Inch K800UX 4K HDR Android Smart LED TV",
            "cat": "led-tvs",
            "brand": "Haier",
            "dealer": dealer_ids[0],
            "price": 118900,
            "orig": 129000,
            "stock": 8,
            "wattage": 115,
            "capacity": "50 Inch",
            "room_size": "Medium",
            "featured": 0,
            "img": "/images/prod-tv-43.jpg",
            "gallery": ["/images/prod-tv-43.jpg", "/images/prod-tv.png"],
            "desc": "Direct-LED 50-inch 4K UHD panel with MEMC smooth motion for cricket & sports, built-in Chromecast, and Bluetooth 5.1.",
            "specs": {
                "Screen Size": "50 Inch Frameless",
                "Resolution": "4K HDR10 (3840x2160)",
                "Power Input": "115W",
                "Operating System": "Android TV + Chromecast",
                "Connectivity": "3x HDMI, 2x USB, Dual-Band Wi-Fi",
                "Warranty": "2 Years Official Warranty",
            },
        },
        {
            "code": "RT-WM-403",
            "name": "Haier 10KG Twin-Tub Semi-Automatic Washing Machine (HWM-100-35S)",
            "cat": "washing-machines",
            "brand": "Haier",
            "dealer": dealer_ids[0],
            "price": 46900,
            "orig": 51500,
            "stock": 16,
            "wattage": 380,
            "capacity": "10 KG",
            "room_size": "Large",
            "featured": 1,
            "img": "/images/prod-washer-twintub.jpg",
            "gallery": ["/images/prod-washer-twintub.jpg"],
            "desc": "Heavy-duty shock-proof double-body twin-tub washer with deep-clean vortex pulsator, powerful air-dry spin tub, and rust-free cabinet.",
            "specs": {
                "Capacity": "10 KG Wash / 6 KG Spin",
                "Type": "Twin-Tub Semi-Automatic",
                "Power Input": "380W",
                "Lid Material": "Smoked Tempered Glass",
                "Body": "Rust-Free Double Layer Polymer",
                "Warranty": "10 Years Motor Warranty",
            },
        },
        {
            "code": "RT-KA-502",
            "name": "Orient Crystal Glass Door Hot & Cold Water Dispenser (3 Taps)",
            "cat": "kitchen-appliances",
            "brand": "Orient",
            "dealer": dealer_ids[0],
            "price": 39500,
            "orig": 44000,
            "stock": 11,
            "wattage": 520,
            "capacity": "3 Taps + Mini Fridge",
            "room_size": "Medium",
            "featured": 1,
            "img": "/images/prod-dispenser.jpg",
            "gallery": ["/images/prod-dispenser.jpg"],
            "desc": "Elegant black glass-door freestanding dispenser with hot, normal, and chilled water taps, stainless-steel food-grade tanks, and lower cooling cabinet.",
            "specs": {
                "Taps": "3 Taps (Hot, Normal & Cold)",
                "Cooling Cabinet": "16L Built-In Refrigerator Compartment",
                "Power Input": "520W Heating / 90W Cooling",
                "Safety": "Hot Water Child Safety Lock",
                "Tank Material": "SUS304 Food-Grade Stainless Steel",
                "Warranty": "3 Years Compressor / 1 Year Parts",
            },
        },
        {
            "code": "RT-KA-503",
            "name": "Kenwood 3-in-1 Stainless Steel Juicer, Blender & Grinder (BLP41)",
            "cat": "kitchen-appliances",
            "brand": "Kenwood",
            "dealer": dealer_ids[2],
            "price": 18900,
            "orig": 21500,
            "stock": 19,
            "wattage": 650,
            "capacity": "1.5 Liters",
            "room_size": "Small",
            "featured": 0,
            "img": "/images/prod-blender.jpg",
            "gallery": ["/images/prod-blender.jpg"],
            "desc": "Everyday kitchen essential with heavy-duty 650W copper motor, thick thermal-shock glass blender jar, spice mill, and stainless-steel ice-crushing blades.",
            "specs": {
                "Capacity": "1.5L Glass Jar + Spice Grinder",
                "Power Input": "650W Copper Motor",
                "Speed Settings": "3 Speeds + Pulse",
                "Blades": "Detachable Stainless Steel",
                "Safety": "Interlock Lid & Non-Slip Feet",
                "Warranty": "2 Years Official Warranty",
            },
        },
        {
            "code": "RT-GY-602",
            "name": "Orient 2000W Oscillating Ceramic Tower Room Heater",
            "cat": "geysers-heaters",
            "brand": "Orient",
            "dealer": dealer_ids[0],
            "price": 16500,
            "orig": 19000,
            "stock": 14,
            "wattage": 2000,
            "capacity": "2000W PTC",
            "room_size": "Medium",
            "featured": 0,
            "img": "/images/prod-heater.jpg",
            "gallery": ["/images/prod-heater.jpg"],
            "desc": "Instant 3-second PTC ceramic heating with 70° wide oscillation, digital thermostat, remote control, and automatic tip-over & overheat shutoff.",
            "specs": {
                "Heating Element": "Safe PTC Ceramic (1000W / 2000W)",
                "Power Input": "2000W Max",
                "Oscillation": "70° Wide-Angle Sweep",
                "Controls": "Touch LED Display + Remote Control",
                "Safety": "Tip-Over & Thermal Auto-Cutoff",
                "Warranty": "1 Year Official Warranty",
            },
        },
        {
            "code": "RT-SA-702",
            "name": "Philips PowerPro Compact 1900W Bagless Cyclonic Vacuum Cleaner",
            "cat": "small-appliances",
            "brand": "Philips",
            "dealer": dealer_ids[2],
            "price": 36900,
            "orig": 41000,
            "stock": 10,
            "wattage": 1900,
            "capacity": "1.5L Dust Bin",
            "room_size": "Medium",
            "featured": 1,
            "img": "/images/prod-vacuum.jpg",
            "gallery": ["/images/prod-vacuum.jpg"],
            "desc": "PowerCyclone 5 technology separates dust from air in one pass, capturing 99.9% of fine allergens with washable HEPA H13 filter and one-hand dust emptying.",
            "specs": {
                "Suction Technology": "PowerCyclone 5 Bagless",
                "Power Input": "1900W Motor",
                "Filtration": "Allergy H13 Washable Filter",
                "Dust Capacity": "1.5 Liters Transparent Bin",
                "Action Radius": "9 Meters with Telescopic Wand",
                "Warranty": "2 Years International Warranty",
            },
        },
        {
            "code": "RT-SA-703",
            "name": "Kenwood 5.5L Digital Healthy Air Fryer (HFP50)",
            "cat": "small-appliances",
            "brand": "Kenwood",
            "dealer": dealer_ids[2],
            "price": 29500,
            "orig": 33500,
            "stock": 12,
            "wattage": 1550,
            "capacity": "5.5 Liters",
            "room_size": "Small",
            "featured": 0,
            "img": "/images/prod-small.png",
            "gallery": ["/images/prod-small.png"],
            "desc": "Oil-free family air fryer with 8 one-touch cooking presets, 60-minute timer, adjustable 80°C–200°C temperature control, and non-stick crisp tray.",
            "specs": {
                "Capacity": "5.5 Liters",
                "Power Input": "1550W Rapid Hot Air",
                "Programs": "8 Digital Cooking Presets",
                "Temperature": "80°C to 200°C Digital Control",
                "Basket": "Detachable Non-Stick Easy Clean",
                "Warranty": "2 Years Official Warranty",
            },
        },
    ]

    item_ids = []
    for p in products:
        iid = insert_and_get_id(
            """
            INSERT INTO items (
                item_code, item_name, category_id, brand_id, dealer_id,
                price, original_price, stock_quantity, wattage, capacity, room_size,
                specs_json, description, is_featured, status, created_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Active', ?)
            """,
            (
                p["code"],
                p["name"],
                cat_ids[p["cat"]],
                brand_ids[p["brand"]],
                p["dealer"],
                p["price"],
                p["orig"],
                p["stock"],
                p["wattage"],
                p["capacity"],
                p["room_size"],
                json.dumps(p["specs"]),
                p["desc"],
                p["featured"],
                ts,
            ),
            pk_col="item_id",
        )
        item_ids.append(iid)
        for idx, img_path in enumerate(p["gallery"]):
            execute(
                "INSERT INTO item_images (item_id, image_path, is_primary) VALUES (?, ?, ?)",
                (iid, img_path, 1 if idx == 0 else 0),
            )

    # 6. Seed Homepage Promotional Banners
    banners_data = [
        (
            "Summer Cooling, Smart Savings.",
            "Explore T3 Full DC Inverter ACs from Haier, Gree & Orient — estimate your monthly WAPDA bill right on every product page.",
            "SEASONAL COLLECTION 2026",
            "Shop Air Conditioners",
            "/catalog.html?category=air-conditioners",
            "/images/hero-ac.png",
        ),
        (
            "Upgrade Your Modern Kitchen",
            "Glass-door inverter refrigerators, digital microwaves & Philips Air Fryers with official brand warranties across Pakistan.",
            "OFFICIAL WARRANTY",
            "Explore Kitchen & Fridges",
            "/catalog.html?category=refrigerators",
            "/images/hero-kitchen.png",
        ),
        (
            "Cinema-Grade 4K QLED TVs",
            "Compare up to 3 appliances side-by-side or try our Smart Buying Guide to pick the ideal screen for your lounge.",
            "NEW ARRIVALS",
            "Browse LED TVs",
            "/catalog.html?category=led-tvs",
            "/images/hero-tv.png",
        ),
    ]
    for title, sub, badge, cta_t, cta_l, img in banners_data:
        execute(
            """
            INSERT INTO banners (title, subtitle, badge_text, cta_text, cta_link, image_path, status, created_at)
            VALUES (?, ?, ?, ?, ?, ?, 'Active', ?)
            """,
            (title, sub, badge, cta_t, cta_l, img, ts),
        )

    # 7. Seed Active Discount Coupons
    coupons_data = [
        ("RANA10", 10, "2027-12-31", 25000, 100, 3, "Active"),
        ("SUMMER5", 5, "2027-09-30", 15000, 200, 7, "Active"),
        ("WELCOME15", 15, "2027-06-30", 80000, 50, 1, "Active"),
    ]
    for code, disc, exp, min_amt, ulimit, ucnt, st in coupons_data:
        execute(
            """
            INSERT INTO coupons (code, discount_percent, expiry_date, minimum_order_amount, usage_limit, usage_count, status)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            (code, disc, exp, min_amt, ulimit, ucnt, st),
        )

    # 8. Seed Delivery Drivers
    drivers_data = [
        ("Imran Abbas", "0302-6612340", "38102-4451290-1", "ICT-4920", "Islamabad", "Available"),
        ("Waseem Akram", "0306-7789123", "38101-8892341-5", "BKR-2281", "KallurKot", "Available"),
        ("Zeeshan Malik", "0312-9904321", "35202-1123456-7", "LEA-8145", "Lahore", "Available"),
    ]
    driver_ids = []
    for fname, phone, cnic, veh, city, st in drivers_data:
        dr_id = insert_and_get_id(
            """
            INSERT INTO drivers (full_name, phone, cnic, vehicle_number, city, status)
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            (fname, phone, cnic, veh, city, st),
            pk_col="driver_id",
        )
        driver_ids.append(dr_id)

    # 9. Seed WAPDA Electricity Tariff Rate (PKR per kWh unit — admin editable!)
    execute(
        "INSERT INTO tariff_rates (rate_per_unit, updated_at, updated_by_user_id) VALUES (?, ?, ?)",
        (48.50, ts, admin_id),
    )

    # 10. Seed Realistic Past Orders (so Sales Dashboard, Verified Reviews & Order History look alive)
    ord1 = insert_and_get_id(
        """
        INSERT INTO orders (
            order_number, user_id, subtotal, discount_amount, loyalty_discount,
            points_redeemed, points_earned, total_amount, status, delivery_address, city, phone, created_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            "RES-2026-1001",
            cust1_id,
            168500,
            0,
            0,
            0,
            1685,
            168500,
            "Delivered",
            "House 14, Sector G-10/2, Islamabad",
            "Islamabad",
            "0301-5541290",
            "2026-11-20 11:30:00",
        ),
        pk_col="order_id",
    )
    execute(
        "INSERT INTO order_items (order_id, item_id, quantity, unit_price) VALUES (?, ?, 1, ?)",
        (ord1, item_ids[0], 168500),
    )
    execute(
        """
        INSERT INTO payments (order_id, payment_method, amount, transaction_id, account_number, status, paid_at)
        VALUES (?, 'JazzCash', ?, 'JC-20261120-88421', '0301-5541290', 'Paid', '2026-11-20 11:30:12')
        """,
        (ord1, 168500),
    )
    execute(
        """
        INSERT INTO order_drivers (order_id, driver_id, assigned_at, delivery_status, delivered_at)
        VALUES (?, ?, '2026-11-21 09:00:00', 'Delivered', '2026-11-22 15:40:00')
        """,
        (ord1, driver_ids[0]),
    )
    execute(
        """
        INSERT INTO loyalty_transactions (user_id, order_id, points_earned, points_redeemed, transaction_type, note, created_at)
        VALUES (?, ?, 1685, 0, 'Purchase Earned', 'Earned on Order RES-2026-1001', '2026-11-20 11:30:00')
        """,
        (cust1_id, ord1),
    )

    ord2 = insert_and_get_id(
        """
        INSERT INTO orders (
            order_number, user_id, subtotal, discount_amount, loyalty_discount,
            points_redeemed, points_earned, total_amount, status, delivery_address, city, phone, created_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            "RES-2026-1002",
            cust2_id,
            134500,
            0,
            0,
            0,
            1345,
            134500,
            "Delivered",
            "Street 8, Satellite Town, Rawalpindi",
            "Rawalpindi",
            "0333-8824510",
            "2026-11-28 16:15:00",
        ),
        pk_col="order_id",
    )
    execute(
        "INSERT INTO order_items (order_id, item_id, quantity, unit_price) VALUES (?, ?, 1, ?)",
        (ord2, item_ids[4], 134500),
    )
    execute(
        """
        INSERT INTO payments (order_id, payment_method, amount, transaction_id, account_number, status, paid_at)
        VALUES (?, 'EasyPaisa', ?, 'EP-20261128-55109', '0333-8824510', 'Paid', '2026-11-28 16:15:18')
        """,
        (ord2, 134500),
    )

    ord3 = insert_and_get_id(
        """
        INSERT INTO orders (
            order_number, user_id, subtotal, discount_amount, loyalty_discount,
            points_redeemed, points_earned, total_amount, status, delivery_address, city, phone, created_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            "RES-2026-1003",
            cust3_id,
            187800,
            0,
            0,
            0,
            1878,
            187800,
            "Processing",
            "Model Town Block C, Lahore",
            "Lahore",
            "0321-4479012",
            "2026-12-10 10:05:00",
        ),
        pk_col="order_id",
    )
    execute(
        "INSERT INTO order_items (order_id, item_id, quantity, unit_price) VALUES (?, ?, 1, ?)",
        (ord3, item_ids[7], 154900),
    )
    execute(
        "INSERT INTO order_items (order_id, item_id, quantity, unit_price) VALUES (?, ?, 1, ?)",
        (ord3, item_ids[11], 32900),
    )
    execute(
        """
        INSERT INTO payments (order_id, payment_method, amount, transaction_id, status, paid_at)
        VALUES (?, 'COD', ?, 'COD-20261210-1003', 'Pending', NULL)
        """,
        (ord3, 187800),
    )

    # 11. Seed Verified Buyer Reviews
    reviews_seed = [
        (
            cust1_id,
            item_ids[0],
            5,
            "Cools my 14x16 bedroom in under 5 minutes even in peak afternoon heat. The electricity bill estimator on this site matched my monthly bill closely!",
        ),
        (
            cust2_id,
            item_ids[4],
            5,
            "Original Dawlance sealed pack delivered right on time. Glossy glass finish looks very classy in our kitchen.",
        ),
        (
            cust3_id,
            item_ids[7],
            4,
            "Vibrant QLED colors and great sound from the built-in ONKYO speaker. Smooth Google TV interface.",
        ),
    ]
    for uid, iid, rating, comment in reviews_seed:
        execute(
            """
            INSERT INTO reviews (user_id, item_id, rating, comment, is_verified_buyer, created_at)
            VALUES (?, ?, ?, ?, 1, ?)
            """,
            (uid, iid, rating, comment, ts),
        )

    # 12. Seed Notifications
    execute(
        """
        INSERT INTO notifications (user_id, type, channel, title, message, is_read, sent_at, status)
        VALUES (?, 'Order Confirmation', 'Email', 'Order RES-2026-1001 Delivered',
                'Your Haier 1.5 Ton Inverter AC has been delivered. Thank you for shopping with Rana Traders!', 1, '2026-11-22 15:40:00', 'Sent')
        """,
        (cust1_id,),
    )
    execute(
        """
        INSERT INTO notifications (user_id, type, channel, title, message, is_read, sent_at, status)
        VALUES (?, 'Order Status', 'Email', 'Order RES-2026-1003 Processing',
                'Your order RES-2026-1003 is packed and ready for driver dispatch.', 0, '2026-12-10 12:00:00', 'Sent')
        """,
        (cust3_id,),
    )

    # 13. Seed FAQs grouped by topic
    faqs_data = [
        (
            "Orders & Delivery",
            "Which cities does Rana Traders deliver to?",
            "We deliver across KallurKot, Bhakkar, Mianwali, Islamabad, Rawalpindi, Lahore, Faisalabad, and major cities across Punjab and Pakistan via our dedicated delivery fleet.",
        ),
        (
            "Orders & Delivery",
            "How can I track my order after checkout?",
            "Go to My Account > Orders and click Track on any order. You will see the live 5-step progress timeline: Pending, Processing, Shipped, Out for Delivery, and Delivered.",
        ),
        (
            "Payments & Warranty",
            "Are all appliances covered by official brand warranties?",
            "Yes. Every item sold by Rana Traders (Private) Ltd is 100% genuine, brand-sealed, and comes with an official Pakistani brand warranty card.",
        ),
        (
            "Payments & Warranty",
            "What payment methods do you support?",
            "We accept Cash on Delivery (COD), JazzCash, and EasyPaisa. Every completed order automatically generates a downloadable invoice.",
        ),
        (
            "Smart Tools & Rewards",
            "How accurate is the Monthly Electricity Bill Estimator?",
            "The estimator calculates monthly kWh usage using the appliance's rated wattage, your daily usage hours, and the current Pakistani WAPDA per-unit tariff rate updated by our store admin.",
        ),
        (
            "Smart Tools & Rewards",
            "How does the Loyalty Rewards Program work?",
            "Registered customers earn 1 loyalty point for every Rs. 100 spent plus 25 bonus points for posting a verified product review. Points can be redeemed directly as an instant discount at checkout.",
        ),
    ]
    for topic, q, a in faqs_data:
        execute(
            "INSERT INTO faqs (topic, question, answer, created_at) VALUES (?, ?, ?, ?)",
            (topic, q, a, ts),
        )
