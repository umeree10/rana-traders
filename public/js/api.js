/*
 * Shared API helper, auth token storage, currency formatting,
 * toast notifications, compare list manager, and inline SVG icon library.
 * Pure vanilla ES6 JavaScript — zero third-party frameworks.
 */

const RES = {
  user: null,
  cartCount: 0,

  // Keep a backup token in localStorage alongside the HttpOnly cookie
  getToken() {
    return localStorage.getItem("res_token") || "";
  },

  setToken(token) {
    if (token) localStorage.setItem("res_token", token);
    else localStorage.removeItem("res_token");
  },

  // Generic JSON fetch wrapper that handles auth headers & clean error messages
  async api(path, options = {}) {
    const headers = { "Content-Type": "application/json", ...(options.headers || {}) };
    const token = this.getToken();
    if (token) headers["Authorization"] = `Bearer ${token}`;

    const res = await fetch(path, {
      credentials: "same-origin",
      ...options,
      headers,
      body: options.body && typeof options.body !== "string" ? JSON.stringify(options.body) : options.body,
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || `Request failed (${res.status})`);
    }
    return data;
  },

  formatPKR(amount) {
    const num = Number(amount || 0);
    return "Rs. " + Math.round(num).toLocaleString("en-PK");
  },

  escapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  },

  renderStars(avg) {
    const rounded = Math.round(Number(avg || 0));
    let out = "";
    for (let i = 1; i <= 5; i++) {
      out += i <= rounded ? "★" : "☆";
    }
    return out;
  },

  statusBadge(status) {
    const map = {
      Active: "badge-green",
      Delivered: "badge-green",
      Paid: "badge-green",
      Available: "badge-green",
      Pending: "badge-amber",
      Processing: "badge-blue",
      Shipped: "badge-blue",
      "Out for Delivery": "badge-blue",
      "On Delivery": "badge-amber",
      Cancelled: "badge-red",
      Blocked: "badge-red",
      "Out of Stock": "badge-red",
      Inactive: "badge-gray",
      "Off Duty": "badge-gray",
    };
    const cls = map[status] || "badge-gray";
    return `<span class="badge ${cls}">${this.escapeHtml(status)}</span>`;
  },

  // Lightweight toast notification queue (replaces SweetAlert2 with pure JS)
  toast(message, type = "info") {
    let stack = document.getElementById("res-toast-stack");
    if (!stack) {
      stack = document.createElement("div");
      stack.id = "res-toast-stack";
      stack.className = "toast-stack";
      document.body.appendChild(stack);
    }
    const el = document.createElement("div");
    el.className = `toast ${type}`;
    el.textContent = message;
    stack.appendChild(el);
    setTimeout(() => {
      el.style.opacity = "0";
      el.style.transform = "translateX(20px)";
      el.style.transition = "all 0.25s ease";
      setTimeout(() => el.remove(), 260);
    }, 3400);
  },

  // Clean custom confirmation modal (returns a Promise<boolean>)
  confirmDialog(title, message, confirmLabel = "Confirm") {
    return new Promise((resolve) => {
      const backdrop = document.createElement("div");
      backdrop.className = "modal-backdrop open";
      backdrop.innerHTML = `
        <div class="modal-box" style="max-width:420px">
          <div class="modal-header">
            <h3>${this.escapeHtml(title)}</h3>
            <button type="button" class="modal-close" data-cancel>&times;</button>
          </div>
          <div class="modal-body">
            <p style="margin:0 0 20px;color:var(--ink-soft)">${this.escapeHtml(message)}</p>
            <div style="display:flex;justify-content:flex-end;gap:10px">
              <button type="button" class="btn btn-outline" data-cancel>Cancel</button>
              <button type="button" class="btn btn-primary" data-ok>${this.escapeHtml(confirmLabel)}</button>
            </div>
          </div>
        </div>
      `;
      const close = (val) => {
        backdrop.remove();
        resolve(val);
      };
      backdrop.querySelectorAll("[data-cancel]").forEach((b) => b.addEventListener("click", () => close(false)));
      backdrop.querySelector("[data-ok]").addEventListener("click", () => close(true));
      backdrop.addEventListener("click", (e) => {
        if (e.target === backdrop) close(false);
      });
      document.body.appendChild(backdrop);
    });
  },

  // --- Compare List (FR-089 to FR-093: max 3 products persisted in localStorage) ---
  getCompareIds() {
    try {
      return JSON.parse(localStorage.getItem("res_compare_ids") || "[]").slice(0, 3);
    } catch {
      return [];
    }
  },

  toggleCompare(itemId, itemName = "") {
    let ids = this.getCompareIds();
    const id = Number(itemId);
    if (ids.includes(id)) {
      ids = ids.filter((x) => x !== id);
      localStorage.setItem("res_compare_ids", JSON.stringify(ids));
      this.toast("Removed from comparison.", "info");
    } else {
      if (ids.length >= 3) {
        this.toast("Maximum 3 products can be compared at one time.", "error");
        return false;
      }
      ids.push(id);
      localStorage.setItem("res_compare_ids", JSON.stringify(ids));
      this.toast(itemName ? `Added ${itemName} to compare (${ids.length}/3)` : `Added to compare (${ids.length}/3)`, "success");
    }
    if (window.updateCompareTray) window.updateCompareTray();
    return true;
  },

  clearCompare() {
    localStorage.removeItem("res_compare_ids");
    if (window.updateCompareTray) window.updateCompareTray();
  },

  // Quick Cart & Wishlist actions shared across all product cards
  async addToCart(itemId, quantity = 1) {
    if (!this.user) {
      this.toast("Please sign in to add products to your cart.", "info");
      setTimeout(() => {
        window.location.href = `/auth.html?next=${encodeURIComponent(window.location.pathname + window.location.search)}`;
      }, 650);
      return;
    }
    try {
      const data = await this.api("/api/cart/items", {
        method: "POST",
        body: { item_id: itemId, quantity },
      });
      this.cartCount = data.cart.total_items;
      if (window.updateHeaderBadges) window.updateHeaderBadges();
      this.toast(data.message, "success");
    } catch (err) {
      this.toast(err.message, "error");
    }
  },

  async addToWishlist(itemId) {
    if (!this.user) {
      this.toast("Please sign in to save items to your wishlist.", "info");
      setTimeout(() => {
        window.location.href = `/auth.html?next=${encodeURIComponent(window.location.pathname + window.location.search)}`;
      }, 650);
      return;
    }
    try {
      const data = await this.api("/api/wishlist", { method: "POST", body: { item_id: itemId } });
      this.toast(data.message, data.already_saved ? "info" : "success");
    } catch (err) {
      this.toast(err.message, "error");
    }
  },

  // Reusable Product Card renderer used on Home, Catalog, Related Products & Buying Guide
  productCardHtml(p) {
    const compareIds = this.getCompareIds();
    const isCompared = compareIds.includes(Number(p.item_id));
    const orig = Number(p.original_price || 0);
    const price = Number(p.price || 0);
    const discountPct = orig > price ? Math.round(((orig - price) / orig) * 100) : 0;
    const inStock = p.in_stock !== undefined ? p.in_stock : (Number(p.stock_quantity) > 0 && p.status === "Active");

    return `
      <article class="product-card">
        <div class="product-media">
          <a href="/product.html?id=${p.item_id}" style="width:100%;height:100%;display:grid;place-items:center">
            <img src="${this.escapeHtml(p.image || "/images/prod-ac-white.png")}" alt="${this.escapeHtml(p.item_name)}" loading="lazy" />
          </a>
          <div class="card-badges">
            ${discountPct > 0 ? `<span class="discount-tag">${discountPct}% OFF</span>` : ""}
            ${!inStock ? `<span class="badge badge-red">Out of Stock</span>` : ""}
          </div>
          <div class="card-quick-actions">
            <button type="button" class="quick-circle" title="Save to Wishlist" onclick="RES.addToWishlist(${p.item_id})">
              ${RES.icons.heart}
            </button>
            <button type="button" class="quick-circle ${isCompared ? "active" : ""}" title="Compare Product"
              onclick="RES.toggleCompare(${p.item_id}, '${this.escapeHtml(p.item_name).replace(/'/g, "")}'); this.classList.toggle('active', RES.getCompareIds().includes(${p.item_id}))">
              ${RES.icons.compare}
            </button>
          </div>
        </div>
        <div class="product-body">
          <div class="product-brand-row">
            <span class="product-brand">${this.escapeHtml(p.brand_name)}</span>
            ${inStock ? `<span class="badge badge-green">In Stock</span>` : `<span class="badge badge-red">Out of Stock</span>`}
          </div>
          <h3 class="product-title">
            <a href="/product.html?id=${p.item_id}">${this.escapeHtml(p.item_name)}</a>
          </h3>
          <div class="product-meta-chips">
            ${p.capacity ? `<span class="meta-chip">${this.escapeHtml(p.capacity)}</span>` : ""}
            ${p.wattage ? `<span class="meta-chip">${p.wattage}W</span>` : ""}
          </div>
          <div class="rating-row">
            <span class="stars">${this.renderStars(p.avg_rating || 0)}</span>
            <span>${p.review_count > 0 ? `${p.avg_rating} (${p.review_count})` : "New"}</span>
          </div>
          <div class="price-block">
            <span class="price-now">${this.formatPKR(price)}</span>
            ${orig > price ? `<span class="price-old">${this.formatPKR(orig)}</span>` : ""}
          </div>
          <div class="card-btn-row">
            <button type="button" class="btn btn-primary btn-sm" ${!inStock ? "disabled" : ""} onclick="RES.addToCart(${p.item_id})">
              ${RES.icons.cart} ${inStock ? "Add to Cart" : "Out of Stock"}
            </button>
            <a href="/product.html?id=${p.item_id}" class="btn btn-outline btn-sm">View</a>
          </div>
        </div>
      </article>
    `;
  },

  // Minimal inline stroke SVG icons (keeps frontend 100% library-free)
  icons: {
    search: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>`,
    cart: `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"/></svg>`,
    user: `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>`,
    heart: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>`,
    compare: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M16 3h5v5"/><path d="M8 21H3v-5"/><path d="M21 3l-7 7"/><path d="M3 21l7-7"/></svg>`,
    bell: `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>`,
    bolt: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>`,
    shield: `<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>`,
    truck: `<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="1" y="3" width="15" height="13"/><polygon points="16 8 20 8 23 11 23 16 16 16 16 8"/><circle cx="5.5" cy="18.5" r="2.5"/><circle cx="18.5" cy="18.5" r="2.5"/></svg>`,
    wallet: `<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="2" y="5" width="20" height="14" rx="2"/><line x1="2" y1="10" x2="22" y2="10"/></svg>`,
    spark: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3L12 3Z"/></svg>`,
    phone: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z"/></svg>`,
    whatsapp: `<svg width="26" height="26" viewBox="0 0 24 24" fill="currentColor"><path d="M20.52 3.48A11.86 11.86 0 0 0 12.06 0C5.49 0 .14 5.35.14 11.92c0 2.1.55 4.15 1.6 5.96L0 24l6.28-1.65a11.9 11.9 0 0 0 5.78 1.47h.01c6.57 0 11.92-5.35 11.92-11.92 0-3.18-1.24-6.17-3.47-8.42ZM12.07 21.8h-.01a9.87 9.87 0 0 1-5.04-1.38l-.36-.21-3.73.98.99-3.64-.24-.37a9.86 9.86 0 0 1-1.52-5.26c0-5.46 4.44-9.9 9.91-9.9 2.65 0 5.13 1.03 7 2.9a9.84 9.84 0 0 1 2.9 7c0 5.46-4.44 9.88-9.9 9.88Zm5.43-7.41c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.64.07-.3-.15-1.26-.46-2.4-1.48-.89-.79-1.49-1.77-1.66-2.07-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.07-.15-.67-1.61-.92-2.21-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48 0 1.46 1.06 2.88 1.21 3.08.15.2 2.09 3.2 5.07 4.48.71.3 1.26.49 1.69.62.71.22 1.36.19 1.87.12.57-.09 1.76-.72 2.01-1.41.25-.7.25-1.29.17-1.41-.07-.12-.27-.2-.57-.35Z"/></svg>`,
  },
};
