# Rana Traders — Complete Website Development & Usage Guide

Welcome to the complete, easy-to-read guide for the **Rana Traders** online appliance store and management portal. Everything here is explained in simple, everyday language so you can understand how the website works, run it offline on your laptop, connect it to the cloud database, deploy it live on the internet, and customize it whenever you want.

---

## 1. What This Website Is

**Rana Traders** is a full e-commerce web application built for a real home-appliance showroom (**Rana Traders (Private) Ltd**, Main Bazaar, KallurKot, Punjab — Helpline/WhatsApp: `0300-7780200`).

It has two complete sides:
1. **Customer Storefront** (`http://127.0.0.1:5000`) — where shoppers browse appliances, switch between **Light and Dark Mode**, calculate monthly WAPDA electricity bills, compare up to 3 models side-by-side, use the Buying Guide, apply coupons and loyalty points, check out with COD / JazzCash / EasyPaisa, print showroom invoices, and track their delivery in 5 live stages.
2. **Staff / Store Manager Portal** (`http://127.0.0.1:5000/admin.html`) — a 14-section control panel where store management adds products, adjusts prices (which automatically notifies customers who set a Price Drop Alert), dispatches delivery drivers, updates the WAPDA unit tariff, exports CSV/PDF inventory and sales reports, and manages users, dealers, banners, coupons, reviews, and FAQs.

---

## 2. How the Website Was Developed (Simple Architecture)

The website is intentionally built with **zero heavy frontend frameworks** so it stays fast, simple to read, and 100% under your control.

### A. Frontend (What Users See in the Browser)
- **Pure HTML5 + Internal CSS**: All 10 web pages live in `d:\rana_traders\public\`. Each HTML page has its own **Internal CSS** (`<style>...</style>`) directly inside `<head>`. There are **no external `.css` files** and no third-party UI frameworks (no Bootstrap, no Tailwind, no CDN dependencies).
- **Light & Dark Mode Switch**:
  - Every page defines clean CSS variables in `:root` (Light Mode) and `[data-theme="dark"]` (Dark Mode).
  - Clicking the **Dark / Light** button in the header (or in the Staff Portal top bar) toggles the theme and saves your choice in browser `localStorage` (`rt_theme`).
  - A tiny one-line script in `<head>` reads your saved preference *before* the page paints so there is never a white flash when moving between pages in Dark Mode.
  - When printing an invoice or report, `@media print` automatically forces crisp black text on white paper even if you are browsing in Dark Mode.
- **Custom RT Monogram Logo**:
  - Designed as a crisp inline vector SVG (`RES.rtLogoSvg()` in `public/js/api.js`) with crimson `#B92321`, crisp white `RT` lettering, and a subtle gold accent bar.
  - Also embedded directly as the browser tab favicon in every HTML page.
- **Pure Vanilla JavaScript (ES6)**:
  - Twelve lightweight `.js` files inside `public/js/` power all interactivity (live search suggestions, filters, hero slider, WAPDA calculator, cart totals, modals, toasts, and all 14 Staff Portal tabs) using standard browser `fetch()`.

### B. Backend (The Server Logic)
- Built with **Python 3 + Flask** (`d:\rana_traders\backend\`).
- Organized cleanly into 5 modular API route files:
  - `auth_routes.py` — registration, sign-in, sign-out, profile updates, password change, and 6-digit password reset.
  - `catalog_routes.py` — homepage data, live search suggestions, filtered/sorted catalog, product details, 3-way comparison, Buying Guide recommendations, and WAPDA tariff lookup.
  - `shop_routes.py` — cart, coupons, checkout & invoices, order tracking & cancellation, verified buyer reviews, wishlist, price drop alerts, loyalty points, and customer notifications.
  - `support_routes.py` — customer FAQs and showroom contact messages.
  - `admin_routes.py` — all 14 Staff Portal endpoints (dashboard KPIs, inventory CRUD & CSV export, order status & driver dispatch, driver fleet CRUD, dealers, sales reports, coupons, categories/brands, banners, WAPDA tariff, user management, review moderation, notification history, and FAQs/inquiries).
- **Built-in Security**:
  - Passwords are stored using **salted PBKDF2 hashing** (never plain text).
  - Sessions use signed **HttpOnly cookies** (with Bearer token support).
  - Every database query uses **parameterized placeholders**, preventing SQL injection.
  - Staff endpoints strictly require an authenticated `Admin` role.

### C. Dual Database Engine (Works Both Offline and Online!)
- Handled automatically by `backend/db.py`:
  - **Offline Mode (SQLite 3)**: If `DATABASE_URL` in `.env` is empty, the website automatically creates and uses the local database file `database/rana_electronics.db`. All 25 tables and starter appliances are seeded automatically on first launch — **zero internet required**.
  - **Online Mode (Supabase PostgreSQL)**: If `DATABASE_URL` in `.env` (or Vercel Environment Variables) contains your PostgreSQL connection string, `backend/db.py` automatically switches to **PostgreSQL** (`psycopg2`) and converts SQL placeholders cleanly behind the scenes.

---

## 3. Folder & File Map (What Everything Does)

| Path | What It Does |
| --- | --- |
| `run.py` | Double-click / terminal launcher to start the website on your laptop (`http://127.0.0.1:5000`). |
| `.env` | Your local configuration file (leave `DATABASE_URL=` empty for Offline SQLite; paste Supabase URL for Online mode). |
| `api/index.py` & `vercel.json` | Serverless entry point and routing config that lets Vercel host both the frontend and Flask API online. |
| `requirements.txt` | Lists the Python packages needed (`Flask`, `Flask-CORS`, `psycopg2-binary`, `python-dotenv`, `Werkzeug`). |
| `database/rana_electronics.db` | Offline SQLite database storing all products, users, orders, drivers, dealers, coupons, reviews, and notifications. |
| `database/supabase_schema.sql` | Full PostgreSQL schema (25 normalized tables + indexes) for cloud setup. |
| `backend/app.py` | Creates the Flask web app, registers all API blueprints, and serves the HTML/JS/image files from `public/`. |
| `backend/db.py` | Smart dual-database connector (SQLite offline ↔ PostgreSQL online). |
| `backend/schema.py` | Auto-creates tables and seeds realistic Pakistani appliances, brands, dealers, drivers, coupons, and FAQs. |
| `backend/auth.py` | Password hashing, signed tokens, cookie helpers, and `@login_required` / `@admin_required` checks. |
| `backend/routes/*.py` | All REST API endpoints split cleanly by area (Auth, Catalog, Shop, Support, Admin). |
| `public/*.html` | The 10 self-contained web pages (each includes its own Internal CSS + Light/Dark mode + RT favicon). |
| `public/js/*.js` | Pure Vanilla JS controllers for each page (`api.js`, `layout.js`, `home.js`, `catalog.js`, `product.js`, `compare.js`, `guide.js`, `cart.js`, `account.js`, `auth.js`, `support.js`, `admin.js`). |
| `public/images/*.png` | Studio product photographs and editorial homepage hero banners. |

---

## 4. Complete Feature Walkthrough

### Customer Storefront Pages
1. **Homepage (`index.html`)**: Auto-playing showroom hero slider, store promises strip, category cards, tabbed popular picks, Practical Tools band (Bill Estimator, Buying Guide, Comparison), fresh arrivals, and brand strip.
2. **Appliance Catalog (`catalog.html`)**: Live filtering by keyword, category, brand, capacity/size, min–max PKR price, minimum star rating, in-stock toggle, and 5 sorting options.
3. **Product Details (`product.html`)**: Multi-photo gallery, live stock status, loyalty points preview, **Monthly WAPDA Electricity Bill Estimator** (interactive hours/day slider calculating monthly kWh, daily cost, and monthly PKR bill), **Set Price Drop Alert** modal, full technical specs table, **Verified Buyer Reviews** (only real buyers can review, earning +25 bonus points), and related items.
4. **Side-by-Side Comparison (`compare.html`)**: Compare up to 3 models side by side. Rows where specs differ are automatically highlighted in amber, with a "Show Differences Only" checkbox.
5. **Appliance Buying Guide (`guide.html`)**: 4 quick questions (appliance type, room/family size, maximum budget, preferred brand) return ranked showroom matches with match percentages and plain-English reasons.
6. **Cart & Checkout (`cart.html`)**: Quantity controls, clickable store promo codes, Loyalty Points redemption (1 point = Rs. 10), Cash on Delivery / JazzCash / EasyPaisa checkout, and an instant **Printable Showroom Invoice** with RT logo and transaction ID.
7. **Customer Account (`account.html`)**: 7 tabs — Profile & Settings, Order History with 5-stage visual tracking timeline + assigned driver details + Cancel Pending Order + Invoice viewer, Wishlist (with one-click Move to Cart), Loyalty Points Ledger, Price Drop Alerts tracker, Notifications Inbox, and Change Password.
8. **Sign In / Create Account (`auth.html`)**: Login, new customer signup (+50 welcome loyalty points), and 2-step 6-digit password reset.
9. **Help Center & FAQs (`support.html`)**: Topic-grouped expandable FAQs, direct showroom inquiry form, showroom location/timings, and one-click WhatsApp support (`0300-7780200`).

### Staff / Store Manager Portal (`/admin.html`)
1. **Dashboard Summary**: Live revenue, order count, active products, customers, dealers, drivers, order status breakdown, recent orders, low-stock alerts (≤ 5 units), and top-selling appliances.
2. **Sales & Analytics**: Filter by All Time, Today, Weekly, Monthly, or Yearly with pure-CSS horizontal revenue bars, product sales breakdown, and one-click PDF/Print export.
3. **Items & Inventory Report**: Search/filter inventory, Export CSV, Print/PDF report, Add/Edit appliances (with studio photo presets or custom JPG/PNG upload up to 5MB). **Lowering a product's price automatically triggers matching customer Price Drop Alerts!**
4. **Orders & Dispatch**: Filter orders by status, update order stage (`Pending → Processing → Shipped → Out for Delivery → Delivered`), or assign an available delivery driver.
5. **Delivery Drivers**: Full fleet CRUD + one-click **Confirm Delivered** button (marks the order Delivered, marks COD Paid, and frees the driver automatically).
6. **Discount Coupons**: Create, edit, toggle, or delete percentage promo codes with minimum order and expiry rules.
7. **Categories & Brands**: Add or remove departments and authorized brands.
8. **Dealers & Suppliers**: Manage wholesale suppliers and link which brands each dealer supplies.
9. **Homepage Banners**: Upload or choose banner photos and update hero headlines/buttons live.
10. **WAPDA Tariff Rate**: Update the per-unit PKR electricity rate once and it updates the Bill Estimator across every appliance page instantly.
11. **User Management**: Search users, add staff/customers, edit profiles, block/unblock accounts, or delete accounts.
12. **Customer Reviews**: Moderate reviews (deleting a review automatically recalculates the product's star average).
13. **Notification History**: Audit log of every Email and SMS alert sent by the system.
14. **FAQs & Inquiries**: Add/edit/delete storefront FAQs and read all messages sent via the Contact form.

---

## 5. Private Accounts & Promo Codes (Keep Private)

> **Note:** These starter credentials are intentionally **not** displayed anywhere on the public website. Keep this section for your own use.

- **Store Manager (Staff Portal `/admin.html`)**:
  - Email / Username: `admin@ranatraders.pk` (or simply `admin`)
  - Password: `admin123`
- **Sample Customer Account**:
  - Email: `raheel@example.com`
  - Password: `customer123`
- **Built-In Promo Codes** (can be edited or removed in Staff Portal → Discount Coupons):
  - `RANA10` — 10% OFF (min order Rs. 50,000)
  - `SUMMER5` — 5% OFF (min order Rs. 20,000)
  - `WELCOME15` — 15% OFF (min order Rs. 100,000)

---

## 6. How to Run the Website OFFLINE (No Internet Required)

You only need **Python 3** installed on your computer.

### First-Time Setup (Only Needed Once on a New PC)
1. Open **PowerShell** (or Command Prompt) inside `d:\rana_traders`:
   ```powershell
   cd d:\rana_traders
   ```
2. Install the required Python libraries:
   ```powershell
   pip install -r requirements.txt
   ```

### Running Offline Every Day
1. Open `d:\rana_traders\.env` and make sure `DATABASE_URL=` is empty:
   ```env
   DATABASE_URL=
   SECRET_KEY=rana-traders-local-secret
   ```
2. Start the server:
   ```powershell
   python run.py
   ```
3. Open your browser (Chrome / Edge / Firefox) and visit:
   - **Customer Store**: `http://127.0.0.1:5000`
   - **Staff / Manager Portal**: `http://127.0.0.1:5000/admin.html`
4. To stop the server at any time, click inside the PowerShell window and press **`Ctrl + C`**.

### Backing Up or Resetting Offline Data
- **Backup**: Simply copy `d:\rana_traders\database\rana_electronics.db` to a USB drive or another folder.
- **Fresh Reset**: Stop the server, delete `d:\rana_traders\database\rana_electronics.db`, and run `python run.py` again. The app will recreate a fresh, clean database with all starter items automatically!

---

## 7. How to Use the Website ONLINE (Supabase Cloud DB + Live Vercel Hosting)

When you want your website accessible from any phone or computer anywhere in the world, you connect two free cloud services: **Supabase** (cloud PostgreSQL database) and **Vercel** (live website hosting).

### Step A: Connect Your Live Supabase PostgreSQL Database
Your cloud database project (`hytfvvtfifoxceqgplrh`) already has all 25 tables, indexes, security rules, and starter products installed!

1. Open your Supabase Database Settings page:
   `https://supabase.com/dashboard/project/hytfvvtfifoxceqgplrh/settings/database`
2. Click **Reset database password** and set a clean password (tip: avoid `@` or special symbols if you want it extra simple, though `backend/db.py` handles `@` automatically too).
3. Open `d:\rana_traders\.env` and paste your connection string (replacing `YOUR_NEW_PASSWORD` with the password you just set):
   ```env
   DATABASE_URL=postgresql://postgres.hytfvvtfifoxceqgplrh:YOUR_NEW_PASSWORD@aws-0-ap-south-1.pooler.supabase.com:6543/postgres
   SECRET_KEY=rana-traders-live-secret-2026
   ```
4. Restart the local server (`python run.py`). Your terminal will confirm it connected to **Supabase PostgreSQL (Online Cloud)** — any order placed or product edited now saves directly in the cloud!

### Step B: Publish the Website Live on Vercel (`https://your-store.vercel.app`)
Your project already includes `vercel.json`, `api/index.py`, and `requirements.txt`, and your Vercel project (`rana-electronics`) is already created.

**Easiest Method (Recommended — Free GitHub + 2-Click Vercel Deploy):**
1. Create a free account at `https://github.com` and create a new repository named `rana-traders`.
2. In PowerShell inside `d:\rana_traders`, push your code to GitHub:
   ```powershell
   git remote add origin https://github.com/YOUR_GITHUB_USERNAME/rana-traders.git
   git push -u origin main
   ```
3. Log in to `https://vercel.com`, open your project (or click **Add New → Project**), and import your `rana-traders` GitHub repository.
4. In Vercel → **Settings → Environment Variables**, verify these two variables are set:
   - `DATABASE_URL` = your working Supabase PostgreSQL connection string from Step A
   - `SECRET_KEY` = any long random secret text
5. Click **Deploy**. Within ~60 seconds, Vercel gives you a live HTTPS URL (for example `https://rana-traders.vercel.app`) that works on every phone and laptop in Pakistan!
6. From that point on, whenever you make changes and run `git push`, Vercel automatically updates the live website for you.

---

## 8. How to Customize the Website Easily

- **Add/Edit Products, Prices, Banners, Coupons, FAQs, or WAPDA Rate**:
  No coding needed! Just sign in at `/admin.html` and edit everything visually.
- **Change Brand Colors or Dark Mode Colors**:
  Open any HTML page in `public/`, look at the top of the `<style>` block inside `:root` (Light Mode) and `[data-theme="dark"]` (Dark Mode), and change `--brand: #b92321;` to any color you like.
- **Change Showroom Address, Timings, or WhatsApp Number**:
  Update them in `public/js/layout.js` (header, footer, WhatsApp button), `public/support.html` (showroom contact card), and `backend/config.py`.
- **Change the RT Logo**:
  Edit `rtLogoSvg()` inside `public/js/api.js` (and the favicon in the HTML `<head>`).

---

## 9. Quick Troubleshooting

| Problem | Easy Fix |
| --- | --- |
| **"Address already in use" on port 5000** | Another copy of `python run.py` is already running. Close the old PowerShell window (or visit `http://127.0.0.1:5000` directly). |
| **Changes not showing in browser** | Hard-refresh the page with **`Ctrl + Shift + R`** so the browser reloads updated HTML/JS. |
| **Supabase says `password authentication failed`** | Reset your database password in Supabase Settings → Database, update `DATABASE_URL` in `.env`, and restart `python run.py`. |
| **Want to switch back to Offline mode quickly** | Clear `DATABASE_URL=` in `.env` (leave it blank) and restart `python run.py`. |
| **Admin page redirects to Sign In** | Only `Admin` accounts can open `/admin.html`. Sign out of any customer account and sign in with `admin@ranatraders.pk` / `admin123`. |
