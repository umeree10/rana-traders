# Rana Electronics System (RES) — Rana Traders (Private) Ltd

Final Year Project — Department of Computer Science, Federal Urdu University of Arts, Sciences & Technology (FUUAST), Islamabad (Session 2023–2027).

- **Developed By:** Muhammad Raheel Ibrar & Muhammad Umar
- **Supervisor:** Ms. Ateya Iram
- **Project Coordinator:** Mr. Khawaja Tahir
- **Client:** Rana Traders (Private) Ltd, KallurKot, Punjab (`0300-7780200`)

---

## Tech Stack (Simple, Clean & Pure)

| Layer | Technology | Why It Was Chosen |
|---|---|---|
| **Frontend** | Pure **HTML5, CSS3 & Vanilla ES6 JavaScript** | Zero external UI libraries (no Bootstrap, Tailwind, Swiper, AOS, or SweetAlert). Fast, clean Afzal Electronics-inspired retail UI. |
| **Backend** | **Python 3 + Flask** REST API | Modular Blueprints (`auth`, `catalog`, `shop`, `support`, `admin`), easy to read and defend in viva. |
| **Offline Database** | **SQLite 3** (`database/rana_electronics.db`) | Zero setup — auto-creates all 25 normalized 3NF tables and seeds Pakistani appliances on first launch. |
| **Online Database** | **Supabase PostgreSQL** | Same exact SQL queries via dual-engine adapter (`backend/db.py`), toggled automatically via `DATABASE_URL`. |
| **Cloud Hosting** | **Vercel Serverless** (`api/index.py` + `vercel.json`) | Live HTTPS deployment directly from GitHub with zero build step. |

---

## 1. Run Completely Offline (SQLite)

1. Open terminal in `d:\rana_traders`.
2. Ensure `DATABASE_URL` is blank (or no `.env` file is present).
3. Start the app:
   ```powershell
   python run.py
   ```
4. Open your browser:
   - **Customer Storefront:** `http://127.0.0.1:5000`
   - **Store Manager Admin Panel:** `http://127.0.0.1:5000/admin.html`

### Demo Viva Accounts
- **Admin:** `admin@ranatraders.pk` (or username `admin`) / `admin123`
- **Customer:** `raheel@example.com` (or username `raheel`) / `customer123`
- **Active Discount Coupons:** `RANA10` (10% off min Rs. 25,000), `SUMMER5` (5% off), `WELCOME15` (15% off min Rs. 80,000)

---

## 2. Connect Online Database (Supabase PostgreSQL)

1. Create a free project at [supabase.com](https://supabase.com).
2. Open **Project Settings → Database → Connection String → URI** (select **Transaction Pooler** or **Session Pooler** for Vercel serverless).
3. Copy the URI and replace `[YOUR-PASSWORD]` with your Supabase database password:
   ```env
   DATABASE_URL=postgresql://postgres.xxxxx:YOUR_PASSWORD@aws-0-ap-south-1.pooler.supabase.com:6543/postgres
   SECRET_KEY=your-strong-random-secret-key
   ```
4. *(Optional)* You can run `database/supabase_schema.sql` in the Supabase SQL Editor, **or** simply deploy/start the app — `backend/schema.py` automatically creates all 25 tables and seeds starter products, brands, dealers, drivers, coupons, FAQs, and WAPDA tariff rate on the first request!

---

## 3. Deploy Live on Vercel

1. Push `d:\rana_traders` to a GitHub repository:
   ```powershell
   git init
   git add .
   git commit -m "Initial commit: Rana Electronics System FYP"
   git branch -M main
   git remote add origin https://github.com/<your-username>/rana-electronics.git
   git push -u origin main
   ```
2. Go to [vercel.com](https://vercel.com) → **Add New Project** → Import your GitHub repository.
3. Leave Build Command and Output Directory empty (`vercel.json` + `api/index.py` + `requirements.txt` handle everything automatically).
4. Under **Environment Variables**, add:
   - `DATABASE_URL` = *(your Supabase PostgreSQL pooler URI)*
   - `SECRET_KEY` = *(any long random string)*
5. Click **Deploy**. Your live HTTPS storefront and Admin Panel will be ready in ~1 minute!

---

## 4. Updated FUUAST Project Documentation (`/docs`)

All 5 official FYP documents have been updated to **Version 2.0** in matching FUUAST format (both editable `.docx` and print-ready `.pdf`), along with all 20 regenerated UML/ER diagrams in `docs/diagrams/`:

1. `docs/01_Project_Proposal_v2.0.docx` & `.pdf`
2. `docs/02_SRS_Rana_Electronics_v2.0.docx` & `.pdf`
3. `docs/03_Use_Case_Diagrams_v2.0.docx` & `.pdf`
4. `docs/04_Fully_Dressed_Use_Cases_v2.0.docx` & `.pdf`
5. `docs/05_Database_Normalization_Relational_Diagrams_v2.0.docx` & `.pdf`
