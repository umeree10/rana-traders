-- ============================================================================
-- Rana Electronics System (RES) — Supabase PostgreSQL 3NF Schema (Hardened)
-- Project: Rana Traders (Private) Ltd | Live Supabase Ref: hytfvvtfifoxceqgplrh
-- Includes all 25 3NF tables, 22 foreign-key indexes, and RLS enabled.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.users (
    user_id SERIAL PRIMARY KEY,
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
);

CREATE TABLE IF NOT EXISTS public.categories (
    category_id SERIAL PRIMARY KEY,
    category_name VARCHAR(100) NOT NULL UNIQUE,
    slug VARCHAR(100) NOT NULL UNIQUE,
    parent_category_id INTEGER NULL REFERENCES public.categories(category_id) ON DELETE SET NULL,
    description VARCHAR(255) DEFAULT '',
    status VARCHAR(20) NOT NULL DEFAULT 'Active'
);

CREATE TABLE IF NOT EXISTS public.brands (
    brand_id SERIAL PRIMARY KEY,
    brand_name VARCHAR(100) NOT NULL UNIQUE,
    logo VARCHAR(255) DEFAULT '',
    description TEXT DEFAULT '',
    status VARCHAR(20) NOT NULL DEFAULT 'Active'
);

CREATE TABLE IF NOT EXISTS public.dealers (
    dealer_id SERIAL PRIMARY KEY,
    dealer_name VARCHAR(100) NOT NULL,
    company_name VARCHAR(150) NOT NULL,
    phone VARCHAR(20) NOT NULL,
    email VARCHAR(120) NOT NULL,
    city VARCHAR(60) NOT NULL,
    address VARCHAR(255) NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'Active'
);

CREATE TABLE IF NOT EXISTS public.dealer_brands (
    dealer_id INTEGER NOT NULL REFERENCES public.dealers(dealer_id) ON DELETE CASCADE,
    brand_id INTEGER NOT NULL REFERENCES public.brands(brand_id) ON DELETE CASCADE,
    PRIMARY KEY (dealer_id, brand_id)
);

CREATE TABLE IF NOT EXISTS public.items (
    item_id SERIAL PRIMARY KEY,
    item_code VARCHAR(30) NOT NULL UNIQUE,
    item_name VARCHAR(180) NOT NULL,
    category_id INTEGER NOT NULL REFERENCES public.categories(category_id),
    brand_id INTEGER NOT NULL REFERENCES public.brands(brand_id),
    dealer_id INTEGER NULL REFERENCES public.dealers(dealer_id) ON DELETE SET NULL,
    price NUMERIC(12, 2) NOT NULL,
    original_price NUMERIC(12, 2) NULL,
    stock_quantity INTEGER NOT NULL DEFAULT 0,
    wattage INTEGER NULL,
    capacity VARCHAR(60) DEFAULT '',
    room_size VARCHAR(40) DEFAULT '',
    specs_json TEXT DEFAULT '{}',
    description TEXT DEFAULT '',
    is_featured INTEGER NOT NULL DEFAULT 0,
    status VARCHAR(25) NOT NULL DEFAULT 'Active',
    created_at VARCHAR(30) NOT NULL
);

CREATE TABLE IF NOT EXISTS public.item_images (
    image_id SERIAL PRIMARY KEY,
    item_id INTEGER NOT NULL REFERENCES public.items(item_id) ON DELETE CASCADE,
    image_path TEXT NOT NULL,
    is_primary INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS public.carts (
    cart_id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL UNIQUE REFERENCES public.users(user_id) ON DELETE CASCADE,
    created_at VARCHAR(30) NOT NULL
);

CREATE TABLE IF NOT EXISTS public.cart_items (
    cart_item_id SERIAL PRIMARY KEY,
    cart_id INTEGER NOT NULL REFERENCES public.carts(cart_id) ON DELETE CASCADE,
    item_id INTEGER NOT NULL REFERENCES public.items(item_id) ON DELETE CASCADE,
    quantity INTEGER NOT NULL DEFAULT 1,
    added_at VARCHAR(30) NOT NULL,
    UNIQUE (cart_id, item_id)
);

CREATE TABLE IF NOT EXISTS public.coupons (
    coupon_id SERIAL PRIMARY KEY,
    code VARCHAR(50) NOT NULL UNIQUE,
    discount_percent NUMERIC(12, 2) NOT NULL,
    expiry_date VARCHAR(20) NOT NULL,
    minimum_order_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
    usage_limit INTEGER NOT NULL DEFAULT 100,
    usage_count INTEGER NOT NULL DEFAULT 0,
    status VARCHAR(20) NOT NULL DEFAULT 'Active'
);

CREATE TABLE IF NOT EXISTS public.orders (
    order_id SERIAL PRIMARY KEY,
    order_number VARCHAR(30) NOT NULL UNIQUE,
    user_id INTEGER NULL REFERENCES public.users(user_id),
    customer_name VARCHAR(120) NOT NULL DEFAULT '',
    customer_email VARCHAR(120) NOT NULL DEFAULT '',
    coupon_id INTEGER NULL REFERENCES public.coupons(coupon_id) ON DELETE SET NULL,
    subtotal NUMERIC(12, 2) NOT NULL DEFAULT 0,
    discount_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
    loyalty_discount NUMERIC(12, 2) NOT NULL DEFAULT 0,
    points_redeemed INTEGER NOT NULL DEFAULT 0,
    points_earned INTEGER NOT NULL DEFAULT 0,
    total_amount NUMERIC(12, 2) NOT NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'Pending',
    cancel_reason VARCHAR(255) DEFAULT '',
    delivery_address VARCHAR(255) NOT NULL,
    city VARCHAR(60) DEFAULT 'KallurKot',
    phone VARCHAR(20) DEFAULT '',
    created_at VARCHAR(30) NOT NULL
);

CREATE TABLE IF NOT EXISTS public.order_items (
    order_item_id SERIAL PRIMARY KEY,
    order_id INTEGER NOT NULL REFERENCES public.orders(order_id) ON DELETE CASCADE,
    item_id INTEGER NOT NULL REFERENCES public.items(item_id),
    quantity INTEGER NOT NULL,
    unit_price NUMERIC(12, 2) NOT NULL
);

CREATE TABLE IF NOT EXISTS public.payments (
    payment_id SERIAL PRIMARY KEY,
    order_id INTEGER NOT NULL UNIQUE REFERENCES public.orders(order_id) ON DELETE CASCADE,
    payment_method VARCHAR(30) NOT NULL,
    amount NUMERIC(12, 2) NOT NULL,
    transaction_id VARCHAR(100) NULL,
    account_number VARCHAR(40) DEFAULT '',
    status VARCHAR(25) NOT NULL DEFAULT 'Pending',
    paid_at VARCHAR(30) NULL
);

CREATE TABLE IF NOT EXISTS public.drivers (
    driver_id SERIAL PRIMARY KEY,
    full_name VARCHAR(100) NOT NULL,
    phone VARCHAR(20) NOT NULL UNIQUE,
    cnic VARCHAR(20) NOT NULL UNIQUE,
    vehicle_number VARCHAR(30) NOT NULL,
    city VARCHAR(60) NOT NULL,
    status VARCHAR(25) NOT NULL DEFAULT 'Available'
);

CREATE TABLE IF NOT EXISTS public.order_drivers (
    assignment_id SERIAL PRIMARY KEY,
    order_id INTEGER NOT NULL REFERENCES public.orders(order_id) ON DELETE CASCADE,
    driver_id INTEGER NOT NULL REFERENCES public.drivers(driver_id),
    assigned_at VARCHAR(30) NOT NULL,
    delivery_status VARCHAR(30) NOT NULL DEFAULT 'Out for Delivery',
    delivered_at VARCHAR(30) NULL
);

CREATE TABLE IF NOT EXISTS public.reviews (
    review_id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES public.users(user_id) ON DELETE CASCADE,
    item_id INTEGER NOT NULL REFERENCES public.items(item_id) ON DELETE CASCADE,
    rating INTEGER NOT NULL,
    comment TEXT DEFAULT '',
    is_verified_buyer INTEGER NOT NULL DEFAULT 1,
    created_at VARCHAR(30) NOT NULL,
    UNIQUE (user_id, item_id)
);

CREATE TABLE IF NOT EXISTS public.wishlists (
    wishlist_id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES public.users(user_id) ON DELETE CASCADE,
    item_id INTEGER NOT NULL REFERENCES public.items(item_id) ON DELETE CASCADE,
    added_at VARCHAR(30) NOT NULL,
    UNIQUE (user_id, item_id)
);

CREATE TABLE IF NOT EXISTS public.price_alerts (
    alert_id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES public.users(user_id) ON DELETE CASCADE,
    item_id INTEGER NOT NULL REFERENCES public.items(item_id) ON DELETE CASCADE,
    target_price NUMERIC(12, 2) NOT NULL,
    is_notified INTEGER NOT NULL DEFAULT 0,
    created_at VARCHAR(30) NOT NULL
);

CREATE TABLE IF NOT EXISTS public.loyalty_transactions (
    points_id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES public.users(user_id) ON DELETE CASCADE,
    order_id INTEGER NULL REFERENCES public.orders(order_id) ON DELETE SET NULL,
    points_earned INTEGER NOT NULL DEFAULT 0,
    points_redeemed INTEGER NOT NULL DEFAULT 0,
    transaction_type VARCHAR(40) NOT NULL,
    note VARCHAR(255) DEFAULT '',
    created_at VARCHAR(30) NOT NULL
);

CREATE TABLE IF NOT EXISTS public.notifications (
    notification_id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES public.users(user_id) ON DELETE CASCADE,
    type VARCHAR(40) NOT NULL,
    channel VARCHAR(20) NOT NULL DEFAULT 'Email',
    title VARCHAR(150) NOT NULL,
    message TEXT NOT NULL,
    is_read INTEGER NOT NULL DEFAULT 0,
    sent_at VARCHAR(30) NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'Sent'
);

CREATE TABLE IF NOT EXISTS public.banners (
    banner_id SERIAL PRIMARY KEY,
    title VARCHAR(160) NOT NULL,
    subtitle VARCHAR(255) DEFAULT '',
    badge_text VARCHAR(60) DEFAULT '',
    cta_text VARCHAR(60) DEFAULT 'Shop Now',
    cta_link VARCHAR(200) DEFAULT '/catalog.html',
    image_path TEXT NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'Active',
    created_at VARCHAR(30) NOT NULL
);

CREATE TABLE IF NOT EXISTS public.faqs (
    faq_id SERIAL PRIMARY KEY,
    topic VARCHAR(60) NOT NULL DEFAULT 'General',
    question TEXT NOT NULL,
    answer TEXT NOT NULL,
    created_at VARCHAR(30) NOT NULL
);

CREATE TABLE IF NOT EXISTS public.tariff_rates (
    rate_id SERIAL PRIMARY KEY,
    rate_per_unit NUMERIC(12, 2) NOT NULL,
    updated_at VARCHAR(30) NOT NULL,
    updated_by_user_id INTEGER NOT NULL REFERENCES public.users(user_id)
);

CREATE TABLE IF NOT EXISTS public.contact_inquiries (
    inquiry_id SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    email VARCHAR(120) NOT NULL,
    subject VARCHAR(160) NOT NULL,
    message TEXT NOT NULL,
    status VARCHAR(25) NOT NULL DEFAULT 'Open',
    created_at VARCHAR(30) NOT NULL
);

CREATE TABLE IF NOT EXISTS public.password_resets (
    reset_id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES public.users(user_id) ON DELETE CASCADE,
    reset_code VARCHAR(20) NOT NULL,
    expires_at VARCHAR(30) NOT NULL,
    used INTEGER NOT NULL DEFAULT 0,
    created_at VARCHAR(30) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_categories_parent ON public.categories(parent_category_id);
CREATE INDEX IF NOT EXISTS idx_dealer_brands_brand ON public.dealer_brands(brand_id);
CREATE INDEX IF NOT EXISTS idx_items_category ON public.items(category_id);
CREATE INDEX IF NOT EXISTS idx_items_brand ON public.items(brand_id);
CREATE INDEX IF NOT EXISTS idx_items_dealer ON public.items(dealer_id);
CREATE INDEX IF NOT EXISTS idx_item_images_item ON public.item_images(item_id);
CREATE INDEX IF NOT EXISTS idx_cart_items_item ON public.cart_items(item_id);
CREATE INDEX IF NOT EXISTS idx_orders_user ON public.orders(user_id);
CREATE INDEX IF NOT EXISTS idx_orders_coupon ON public.orders(coupon_id);
CREATE INDEX IF NOT EXISTS idx_order_items_order ON public.order_items(order_id);
CREATE INDEX IF NOT EXISTS idx_order_items_item ON public.order_items(item_id);
CREATE INDEX IF NOT EXISTS idx_order_drivers_order ON public.order_drivers(order_id);
CREATE INDEX IF NOT EXISTS idx_order_drivers_driver ON public.order_drivers(driver_id);
CREATE INDEX IF NOT EXISTS idx_reviews_item ON public.reviews(item_id);
CREATE INDEX IF NOT EXISTS idx_wishlists_item ON public.wishlists(item_id);
CREATE INDEX IF NOT EXISTS idx_price_alerts_user ON public.price_alerts(user_id);
CREATE INDEX IF NOT EXISTS idx_price_alerts_item ON public.price_alerts(item_id);
CREATE INDEX IF NOT EXISTS idx_loyalty_user ON public.loyalty_transactions(user_id);
CREATE INDEX IF NOT EXISTS idx_loyalty_order ON public.loyalty_transactions(order_id);
CREATE INDEX IF NOT EXISTS idx_notifications_user ON public.notifications(user_id);
CREATE INDEX IF NOT EXISTS idx_tariff_updated_by ON public.tariff_rates(updated_by_user_id);
CREATE INDEX IF NOT EXISTS idx_password_resets_user ON public.password_resets(user_id);

-- Row-Level Security enabled on all public tables (default-deny for PostgREST Data API;
-- Flask connects over PostgreSQL pooler URI with full backend validation).
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.brands ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dealers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dealer_brands ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.item_images ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.carts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cart_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.coupons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.drivers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_drivers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wishlists ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.price_alerts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.loyalty_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.banners ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.faqs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tariff_rates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contact_inquiries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.password_resets ENABLE ROW LEVEL SECURITY;
