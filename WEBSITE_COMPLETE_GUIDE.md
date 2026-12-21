# Rana Traders — Complete Website Development, Usage & Database Guide

Welcome to the complete, beginner-friendly guide for **Rana Traders**. Everything is written in simple wording so you can easily read the code, edit any page, run the website offline or online, and open/edit database tables in front of an invigilator.

---

## 1. How the Code Is Structured (Easy Beginner Architecture)

The whole website is intentionally kept **100% pure HTML5, Internal CSS, Vanilla JavaScript, and Python Flask** — zero complicated frontend frameworks and zero external CSS files.

### Clean Separation of HTML, CSS & JavaScript
1. **HTML Files (`d:\rana_traders\public\*.html`) hold 100% of the structure + Internal CSS**:
   - Every one of the 10 pages (`index.html`, `catalog.html`, `product.html`, `compare.html`, `guide.html`, `cart.html`, `account.html`, `auth.html`, `support.html`, `admin.html`) has:
     - **Internal `<style>...</style>`** directly inside `<head>` with clear numbered sections (Colors/Theme Variables, Base Reset, Buttons/Modals, Header/Footer, Product Cards, Page Layout, Responsive Media Queries).
     - **Full Header, Simple `RT` Logo, Navigation, Footer, Modals, and Popup Alert** right inside the HTML — so if you want to change a heading, button text, link, or color, you just open that `.html` file and edit it directly!
     - **HTML5 `<template id="tpl-...">` blocks** at the bottom of each HTML page for repeating items (such as a Product Card, Cart Item Row, Order Card, FAQ Item, or Admin Table Row).
2. **JavaScript Files (`d:\rana_traders\public\js\*.js`) hold ONLY Pure JavaScript (Zero HTML!)**:
   - There is **no HTML markup anywhere inside the `.js` files**.
   - Each `.js` file simply fetches JSON data from Flask, clones the HTML `<template>` using `RES.cloneTemplate("tpl-...")`, fills in `.textContent`, `.src`, and `.href`, and attaches button click handlers.
   - This makes every file short, safe, and super easy for a beginner to read and modify!
3. **Backend (`d:\rana_traders\backend\`)**:
   - **Python Flask** split into 5 clean route files (`auth_routes.py`, `catalog_routes.py`, `shop_routes.py`, `support_routes.py`, `admin_routes.py`).
   - **Dual Database (`backend/db.py`)**: Automatically runs on **Offline SQLite 3** (`database/rana_electronics.db`) when `DATABASE_URL` is blank, OR switches automatically to **Online Supabase PostgreSQL** when `DATABASE_URL` is filled in `.env`.

---

## 2. Key Storefront & Staff Features

### Customer Storefront (`http://127.0.0.1:5000`)
- **Simple Sleek `RT` Logo & Light/Dark Mode**: Minimalist crimson `RT` badge + persistent **Dark / Light** button in the header (zero white flash on page reload).
- **Responsive on Every Screen Size**: Cleanly adapts from large desktop monitors down to laptops, tablets, and small mobile phones (`320px+`) with zero horizontal scrolling.
- **No Account Required to Shop (Fast Guest Checkout!)**:
  - Visitors can add items to **Cart** or **Wishlist**, apply promo codes (`RANA10`, `SUMMER5`, `WELCOME15`), complete checkout via **Cash on Delivery**, **JazzCash**, or **EasyPaisa**, print their **Showroom Invoice**, and track their order by **Order Number + Phone** on `/account.html` — all **without creating an account**!
  - If a guest later decides to Sign In or Register, their guest cart and wishlist merge automatically into their account.
- **Small Wishlist Button Right Next to "Add to Cart"**:
  - Every product card has a heart icon button right beside **Add to Cart**, so shoppers never have to open the product page just to wishlist an item.
- **Popup Alert + Live Count Badges on BOTH Cart & Wishlist**:
  - Adding an item to Cart or Wishlist immediately shows a sleek **Popup Alert** confirming what was added and updates the live number badge on the **Cart** and **Wishlist** icons in the top header.
- **Multi-Picture Product Gallery & WAPDA Bill Estimator**:
  - Product detail pages display clickable multi-photo thumbnails, a live **Monthly WAPDA Electricity Bill Estimator**, **Price Drop Alerts**, **Verified Buyer Reviews**, and **Side-by-Side Comparison (up to 3 models)**.

### Staff / Store Manager Portal (`http://127.0.0.1:5000/admin.html`)
- **Multiple Product Pictures Upload**: When adding or editing an appliance in **Items & Inventory Report**, you can select **multiple image files at once** (or add extra studio photos), preview all thumbnails, choose which photo is the **Primary (Main)** picture, or remove individual pictures.
- **14 Management Sections**: Dashboard Summary, Sales & Analytics (PDF/Print), Items & Inventory (CSV Export + automatic Price Drop Alerts when lowering prices), Orders & Driver Dispatch (shows both Member and Guest orders!), Delivery Drivers fleet, Discount Coupons, Categories & Brands, Dealers & Suppliers, Homepage Banners, live WAPDA Tariff Rate, User Management, Reviews Moderation, Notification History, and FAQs & Inquiries.

---

## 3. Private Accounts & Promo Codes (For Your Own Use)

> These are **never** shown on the public website.

- **Staff / Admin Portal (`/admin.html`)**: `admin@ranatraders.pk` (or `admin`) / `admin123`
- **Sample Customer Account**: `raheel@example.com` / `customer123`
- **Active Promo Codes**: `RANA10` (10% off, min Rs. 50,000), `SUMMER5` (5% off, min Rs. 20,000), `WELCOME15` (15% off, min Rs. 100,000)

---

## 4. How to Run the Website OFFLINE vs ONLINE

### Running OFFLINE (Local SQLite — Zero Internet Needed)
1. Open `d:\rana_traders\.env` and leave `DATABASE_URL=` blank:
   ```env
   DATABASE_URL=
   SECRET_KEY=rana-traders-local-secret
   ```
2. Open PowerShell inside `d:\rana_traders` and run:
   ```powershell
   python run.py
   ```
3. Open **http://127.0.0.1:5000** in your browser (press `Ctrl + C` in PowerShell to stop).

### Running ONLINE (Supabase PostgreSQL + Vercel)
1. Reset/confirm your Supabase database password here:
   `https://supabase.com/dashboard/project/hytfvvtfifoxceqgplrh/settings/database`
2. Paste your connection string into `d:\rana_traders\.env`:
   ```env
   DATABASE_URL=postgresql://postgres.hytfvvtfifoxceqgplrh:YOUR_PASSWORD@aws-0-ap-south-1.pooler.supabase.com:6543/postgres
   SECRET_KEY=rana-traders-live-secret-2026
   ```
3. Restart `python run.py` — the terminal will say `Database Mode : Supabase PostgreSQL (Online Cloud)`.
4. To publish live at a public `https://...vercel.app` link, push `d:\rana_traders` to a free GitHub repo and import it in Vercel (`https://vercel.com`) with `DATABASE_URL` and `SECRET_KEY` set in Vercel → Settings → Environment Variables.

---

## 5. How to View & Edit Database Tables (To Show an Invigilator!)

### A. OFFLINE Database (`d:\rana_traders\database\rana_electronics.db` — SQLite 3)

#### Method 1: Visual App — DB Browser for SQLite *(Best & Cleanest for Showing an Invigilator!)*
1. Download the free app **DB Browser for SQLite** (`https://sqlitebrowser.org/dl/`).
2. Open it → click **Open Database** → choose `d:\rana_traders\database\rana_electronics.db`.
3. Click the **Database Structure** tab to show all **25 normalized tables** (`users`, `items`, `item_images`, `orders`, `order_items`, `payments`, `drivers`, `coupons`, `reviews`, etc.).
4. Click the **Browse Data** tab → pick any table from the dropdown (for example `orders` right after placing a guest order on the website, or `item_images` after uploading multiple photos!).
5. **How to make a change**:
   - Double-click any cell (for example, change an appliance's `price` or `stock_quantity` in `items`, or change an order's `status` in `orders`).
   - Click **Write Changes** in the top toolbar to save it to disk!
   - Refresh the website in Chrome and the invigilator immediately sees the updated value live!
6. To run SQL directly, click the **Execute SQL** tab, type a query like:
   ```sql
   SELECT order_number, customer_name, total_amount, status FROM orders;
   ```
   and press the **Play (▶)** button.

#### Method 2: Built-In Terminal Viewer *(Zero Extra Software Needed!)*
Right inside `d:\rana_traders`, we included a simple ready-made tool: **[db_inspector.py](file:///d:/rana_traders/db_inspector.py)**.
1. Open PowerShell in `d:\rana_traders` and run:
   ```powershell
   python db_inspector.py
   ```
2. Choose:
   - **`1`** — Lists all 25 tables with exact row counts.
   - **`2`** — Type a table name (like `orders`, `items`, `item_images`, `users`) to view its rows neatly formatted in columns.
   - **`3`** — Run any SQL command directly! Examples:
     - View data: `SELECT item_code, item_name, price, stock_quantity FROM items;`
     - Update data: `UPDATE items SET price = 160000 WHERE item_code = 'RES-AC-101';`
     - Delete a test row: `DELETE FROM contact_inquiries WHERE inquiry_id = 1;`
3. This tool automatically works on **whichever database is currently active in `.env`** (Offline SQLite OR Online Supabase)!

#### Method 3: Inside VS Code
Install the free **SQLite Viewer** extension in VS Code, then simply click `database/rana_electronics.db` in the Explorer sidebar to inspect all tables right inside your editor.

---

### B. ONLINE Database (Supabase PostgreSQL Cloud)

1. Open your Supabase project dashboard in any browser:
   `https://supabase.com/dashboard/project/hytfvvtfifoxceqgplrh`
2. **To View & Edit Tables Visually (No SQL Required)**:
   - Click **Table Editor** in the left sidebar.
   - Click any table (`items`, `item_images`, `orders`, `order_items`, `payments`, `users`, `drivers`, etc.) to show live cloud records to the invigilator.
   - **Edit a value**: Double-click any cell → type the new value → press **Enter** (saves instantly!).
   - **Add a row**: Click the green **+ Insert → Insert row** button at the top.
   - **Delete a row**: Tick the checkbox next to the row → click **Delete**.
3. **To Run Live SQL Queries Online**:
   - Click **SQL Editor** in the left sidebar → click **+ New query**.
   - Run any query and click **Run**, for example:
     ```sql
     SELECT order_number, customer_name, total_amount, status, created_at
     FROM public.orders
     ORDER BY order_id DESC;
     ```
   - To make a change via SQL:
     ```sql
     UPDATE public.items
     SET stock_quantity = 25
     WHERE item_code = 'RES-AC-101';
     ```
   - Note: If you haven't yet run the guest-order column upgrade on Supabase directly (the Flask app also runs it automatically on first online connection), you can run these 3 lines once in Supabase SQL Editor:
     ```sql
     ALTER TABLE public.orders ALTER COLUMN user_id DROP NOT NULL;
     ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS customer_name VARCHAR(120) NOT NULL DEFAULT '';
     ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS customer_email VARCHAR(120) NOT NULL DEFAULT '';
     ```

---

## 6. How to Easily Edit the Website Yourself

- **Change any text, heading, button, or layout**: Open the matching `.html` file inside `d:\rana_traders\public\` — all HTML and `<template>` cards are right there in plain HTML.
- **Change colors or Dark Mode colors**: Edit the CSS variables at the top of `<style>` inside `:root` and `[data-theme="dark"]`.
- **Change the RT Logo**: Search for `<span class="rt-logo">RT</span>` in the HTML files and adjust `.rt-logo` inside `<style>`.
- **Add/edit appliances, multi-photos, banners, coupons, FAQs, or WAPDA rate**: Just sign in at `/admin.html` — zero coding needed!
