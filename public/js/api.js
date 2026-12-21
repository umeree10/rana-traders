/*
 * Rana Traders — Shared Frontend Helper (Pure JavaScript, Zero HTML)
 * Handles API requests, Light/Dark theme, Guest & Member Cart/Wishlist,
 * popup alerts, confirmation dialogs, and cloning HTML templates.
 */

const RES = {
  user: null,
  cartCount: 0,
  wishlistIds: [],

  // --- 1. Template Helper ---
  // Clones a hidden HTML template block by ID so JS never needs raw HTML strings
  cloneTemplate(templateId) {
    const tpl = document.getElementById(templateId);
    if (!tpl) {
      throw new Error("Missing HTML template: " + templateId);
    }
    return tpl.content.cloneNode(true);
  },

  // --- 2. Light / Dark Theme ---
  // Reads saved user theme from browser localStorage (defaults to "light")
  getTheme() {
    return localStorage.getItem("rt_theme") === "dark" ? "dark" : "light";
  },

  applyTheme(theme) {
    const mode = theme === "dark" ? "dark" : "light";
    document.documentElement.setAttribute("data-theme", mode);
    localStorage.setItem("rt_theme", mode);
  },

  toggleTheme() {
    const nextMode = this.getTheme() === "dark" ? "light" : "dark";
    this.applyTheme(nextMode);
  },

  // --- 3. Auth Token & API Fetch ---
  getToken() {
    return localStorage.getItem("res_token") || "";
  },

  setToken(token) {
    if (token) {
      localStorage.setItem("res_token", token);
    } else {
      localStorage.removeItem("res_token");
    }
  },

  // Sends JSON requests to our Flask backend and throws readable error messages
  async api(path, options) {
    const opts = options || {};
    const headers = Object.assign({ "Content-Type": "application/json" }, opts.headers || {});
    const token = this.getToken();
    if (token) {
      headers.Authorization = "Bearer " + token;
    }

    const fetchOpts = {
      method: opts.method || "GET",
      credentials: "same-origin",
      headers: headers,
    };
    if (opts.body !== undefined) {
      fetchOpts.body = typeof opts.body === "string" ? opts.body : JSON.stringify(opts.body);
    }

    const response = await fetch(path, fetchOpts);
    const data = await response.json().catch(function () {
      return {};
    });

    if (!response.ok) {
      throw new Error(data.error || "Request failed (" + response.status + ")");
    }
    return data;
  },

  // --- 4. Simple Formatting Helpers ---
  // Formats numbers into Pakistani Rupees, e.g. 168500 -> "Rs. 168,500"
  formatPKR(amount) {
    const num = Number(amount || 0);
    return "Rs. " + Math.round(num).toLocaleString("en-PK");
  },

  renderStars(avg) {
    const rounded = Math.round(Number(avg || 0));
    let stars = "";
    for (let i = 1; i <= 5; i++) {
      stars += i <= rounded ? "\u2605" : "\u2606";
    }
    return stars;
  },

  badgeClassFor(status) {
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
    return map[status] || "badge-gray";
  },

  applyStatusBadge(element, status) {
    element.className = "badge " + this.badgeClassFor(status);
    element.textContent = status || "";
  },

  // --- 5. Toast Notification & Popup Alert ---
  toast(message, type) {
    const stack = document.getElementById("rt-toast-stack");
    if (!stack) return;
    const item = document.createElement("div");
    item.className = "toast " + (type || "info");
    item.textContent = message;
    stack.appendChild(item);

    setTimeout(function () {
      item.style.opacity = "0";
      item.style.transform = "translateX(20px)";
      item.style.transition = "all 0.25s ease";
      setTimeout(function () {
        item.remove();
      }, 260);
    }, 3200);
  },

  // Opens the Cart/Wishlist confirmation popup modal defined in each HTML page
  showPopupAlert(title, message, linkHref, linkText, kind) {
    const modal = document.getElementById("rt-popup-alert");
    if (!modal) {
      this.toast(message, "success");
      return;
    }

    const iconEl = document.getElementById("rt-popup-icon");
    const titleEl = document.getElementById("rt-popup-title");
    const msgEl = document.getElementById("rt-popup-msg");
    const linkEl = document.getElementById("rt-popup-link");

    iconEl.className = "popup-alert-icon" + (kind === "wish" ? " wish" : "");
    iconEl.textContent = kind === "wish" ? "\u2665" : "\u2713";
    titleEl.textContent = title;
    msgEl.textContent = message;

    if (linkHref && linkText) {
      linkEl.href = linkHref;
      linkEl.textContent = linkText;
      linkEl.classList.remove("hidden");
    } else {
      linkEl.classList.add("hidden");
    }

    modal.classList.add("open");
  },

  closePopupAlert() {
    const modal = document.getElementById("rt-popup-alert");
    if (modal) modal.classList.remove("open");
  },

  confirmDialog(title, message, confirmLabel) {
    const modal = document.getElementById("rt-confirm-modal");
    if (!modal) {
      return Promise.resolve(window.confirm(message));
    }

    return new Promise(function (resolve) {
      document.getElementById("rt-confirm-title").textContent = title;
      document.getElementById("rt-confirm-msg").textContent = message;
      document.getElementById("rt-confirm-ok").textContent = confirmLabel || "Confirm";
      modal.classList.add("open");

      const okBtn = document.getElementById("rt-confirm-ok");
      const cancelBtn = document.getElementById("rt-confirm-cancel");
      const closeBtn = document.getElementById("rt-confirm-close");

      function cleanup(result) {
        modal.classList.remove("open");
        okBtn.removeEventListener("click", onOk);
        cancelBtn.removeEventListener("click", onCancel);
        closeBtn.removeEventListener("click", onCancel);
        modal.removeEventListener("click", onBackdrop);
        resolve(result);
      }

      function onOk() { cleanup(true); }
      function onCancel() { cleanup(false); }
      function onBackdrop(e) {
        if (e.target === modal) cleanup(false);
      }

      okBtn.addEventListener("click", onOk);
      cancelBtn.addEventListener("click", onCancel);
      closeBtn.addEventListener("click", onCancel);
      modal.addEventListener("click", onBackdrop);
    });
  },

  // --- 6. Guest Local Storage Helpers (No Account Required!) ---
  getGuestCart() {
    try {
      const parsed = JSON.parse(localStorage.getItem("rt_guest_cart") || "[]");
      return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
      return [];
    }
  },

  saveGuestCart(items) {
    localStorage.setItem("rt_guest_cart", JSON.stringify(items || []));
  },

  getGuestCartCount() {
    const list = this.getGuestCart();
    let total = 0;
    for (let i = 0; i < list.length; i++) {
      total += Number(list[i].quantity || 0);
    }
    return total;
  },

  getGuestWishlist() {
    try {
      const parsed = JSON.parse(localStorage.getItem("rt_guest_wishlist") || "[]");
      return Array.isArray(parsed) ? parsed.map(Number) : [];
    } catch (e) {
      return [];
    }
  },

  saveGuestWishlist(ids) {
    localStorage.setItem("rt_guest_wishlist", JSON.stringify(ids || []));
  },

  isWishlisted(itemId) {
    return this.wishlistIds.includes(Number(itemId));
  },

  // --- 7. Add to Cart & Wishlist (Works for Guests AND Signed-In Customers) ---
  // Guests save in localStorage; signed-in users sync directly to the database
  async addToCart(itemId, quantity, itemName) {
    const id = Number(itemId);
    const qty = Math.max(1, Number(quantity || 1));

    try {
      if (this.user) {
        const data = await this.api("/api/cart/items", {
          method: "POST",
          body: { item_id: id, quantity: qty },
        });
        this.cartCount = data.cart.total_items;
      } else {
        const cart = this.getGuestCart();
        let found = false;
        for (let i = 0; i < cart.length; i++) {
          if (Number(cart[i].item_id) === id) {
            cart[i].quantity = Number(cart[i].quantity || 0) + qty;
            found = true;
            break;
          }
        }
        if (!found) {
          cart.push({ item_id: id, quantity: qty });
        }
        this.saveGuestCart(cart);
        this.cartCount = this.getGuestCartCount();
      }

      if (window.updateHeaderBadges) window.updateHeaderBadges();

      const label = itemName ? itemName + " was added to your shopping cart." : "Item added to your shopping cart.";
      this.showPopupAlert("Added to Cart", label, "/cart.html", "View Cart (" + this.cartCount + ")", "cart");
    } catch (err) {
      this.toast(err.message, "error");
    }
  },

  // Adds or removes a product from Wishlist, updates header count, and alerts the user
  async toggleWishlist(itemId, itemName) {
    const id = Number(itemId);
    const alreadySaved = this.isWishlisted(id);

    try {
      if (this.user) {
        if (alreadySaved) {
          const res = await this.api("/api/wishlist/" + id, { method: "DELETE" });
          this.wishlistIds = res.wishlist_ids || this.wishlistIds.filter(function (x) { return x !== id; });
          this.syncWishlistButtons();
          if (window.updateHeaderBadges) window.updateHeaderBadges();
          this.toast("Removed from your wishlist.", "info");
          return false;
        } else {
          const res = await this.api("/api/wishlist", { method: "POST", body: { item_id: id } });
          this.wishlistIds = res.wishlist_ids || this.wishlistIds.concat([id]);
          this.syncWishlistButtons();
          if (window.updateHeaderBadges) window.updateHeaderBadges();
          const msg = itemName ? itemName + " has been saved to your wishlist." : "Product saved to your wishlist.";
          this.showPopupAlert("Added to Wishlist", msg, "/account.html#wishlist", "View Wishlist (" + this.wishlistIds.length + ")", "wish");
          return true;
        }
      } else {
        let list = this.getGuestWishlist();
        if (alreadySaved) {
          list = list.filter(function (x) { return x !== id; });
          this.saveGuestWishlist(list);
          this.wishlistIds = list;
          this.syncWishlistButtons();
          if (window.updateHeaderBadges) window.updateHeaderBadges();
          this.toast("Removed from your wishlist.", "info");
          return false;
        } else {
          list.unshift(id);
          this.saveGuestWishlist(list);
          this.wishlistIds = list;
          this.syncWishlistButtons();
          if (window.updateHeaderBadges) window.updateHeaderBadges();
          const msg = itemName ? itemName + " has been saved to your wishlist." : "Product saved to your wishlist.";
          this.showPopupAlert("Added to Wishlist", msg, "/account.html#wishlist", "View Wishlist (" + this.wishlistIds.length + ")", "wish");
          return true;
        }
      }
    } catch (err) {
      this.toast(err.message, "error");
      return alreadySaved;
    }
  },

  syncWishlistButtons() {
    const buttons = document.querySelectorAll("[data-wishlist-id]");
    for (let i = 0; i < buttons.length; i++) {
      const btn = buttons[i];
      const id = Number(btn.getAttribute("data-wishlist-id"));
      btn.classList.toggle("active", this.isWishlisted(id));
    }
  },

  // --- 8. Compare List (Max 3 Appliances) ---
  getCompareIds() {
    try {
      const parsed = JSON.parse(localStorage.getItem("res_compare_ids") || "[]");
      return Array.isArray(parsed) ? parsed.slice(0, 3).map(Number) : [];
    } catch (e) {
      return [];
    }
  },

  toggleCompare(itemId, itemName) {
    let ids = this.getCompareIds();
    const id = Number(itemId);

    if (ids.includes(id)) {
      ids = ids.filter(function (x) { return x !== id; });
      localStorage.setItem("res_compare_ids", JSON.stringify(ids));
      this.toast("Removed from comparison.", "info");
    } else {
      if (ids.length >= 3) {
        this.toast("You can compare up to 3 appliances at one time.", "error");
        return false;
      }
      ids.push(id);
      localStorage.setItem("res_compare_ids", JSON.stringify(ids));
      const msg = itemName
        ? "Added " + itemName + " to compare (" + ids.length + "/3)"
        : "Added to compare (" + ids.length + "/3)";
      this.toast(msg, "success");
    }

    if (window.updateCompareTray) window.updateCompareTray();
    return true;
  },

  clearCompare() {
    localStorage.removeItem("res_compare_ids");
    if (window.updateCompareTray) window.updateCompareTray();
  },

  // --- 9. Product Card Builder (Clones the tpl-product-card template) ---
  // To change how a product card looks, edit #tpl-product-card inside the HTML file
  buildProductCard(product) {
    const node = this.cloneTemplate("tpl-product-card");
    const id = Number(product.item_id);
    const detailUrl = "/product.html?id=" + id;
    const price = Number(product.price || 0);
    const orig = Number(product.original_price || 0);
    const discountPct = orig > price ? Math.round(((orig - price) / orig) * 100) : 0;
    const inStock = product.in_stock !== undefined
      ? Boolean(product.in_stock)
      : (Number(product.stock_quantity) > 0 && product.status === "Active");

    const imgLink = node.querySelector(".product-img-link");
    imgLink.href = detailUrl;

    const img = node.querySelector(".product-img");
    img.src = product.image || "/images/prod-ac-white.png";
    img.alt = product.item_name || "Appliance";

    if (discountPct > 0) {
      const discEl = node.querySelector(".discount-tag");
      discEl.textContent = discountPct + "% OFF";
      discEl.classList.remove("hidden");
    }
    if (!inStock) {
      node.querySelector(".oos-badge").classList.remove("hidden");
    }

    const cmpBtn = node.querySelector(".quick-compare-btn");
    cmpBtn.classList.toggle("active", this.getCompareIds().includes(id));
    cmpBtn.addEventListener("click", function () {
      RES.toggleCompare(id, product.item_name);
      cmpBtn.classList.toggle("active", RES.getCompareIds().includes(id));
    });

    node.querySelector(".product-brand").textContent = product.brand_name || "";
    const stockBadge = node.querySelector(".stock-badge");
    stockBadge.textContent = inStock ? "In Stock" : "Out of Stock";
    stockBadge.className = "badge stock-badge " + (inStock ? "badge-green" : "badge-red");

    const titleLink = node.querySelector(".product-title-link");
    titleLink.href = detailUrl;
    titleLink.textContent = product.item_name || "";

    if (product.capacity) {
      const capEl = node.querySelector(".chip-capacity");
      capEl.textContent = product.capacity;
      capEl.classList.remove("hidden");
    }
    if (product.wattage) {
      const wattEl = node.querySelector(".chip-wattage");
      wattEl.textContent = product.wattage + "W";
      wattEl.classList.remove("hidden");
    }

    node.querySelector(".stars").textContent = this.renderStars(product.avg_rating || 0);
    node.querySelector(".rating-text").textContent = Number(product.review_count) > 0
      ? product.avg_rating + " (" + product.review_count + ")"
      : "New";

    node.querySelector(".price-now").textContent = this.formatPKR(price);
    if (orig > price) {
      const oldEl = node.querySelector(".price-old");
      oldEl.textContent = this.formatPKR(orig);
      oldEl.classList.remove("hidden");
    }

    // Add to Cart button
    const cartBtn = node.querySelector(".add-cart-btn");
    cartBtn.disabled = !inStock;
    cartBtn.textContent = inStock ? "Add to Cart" : "Out of Stock";
    cartBtn.addEventListener("click", function () {
      RES.addToCart(id, 1, product.item_name);
    });

    // Small Wishlist heart button right beside Add to Cart
    const wishBtn = node.querySelector(".wishlist-btn");
    wishBtn.setAttribute("data-wishlist-id", String(id));
    wishBtn.classList.toggle("active", this.isWishlisted(id));
    wishBtn.addEventListener("click", function () {
      RES.toggleWishlist(id, product.item_name);
    });

    // Optional Details link if present inside a custom product card layout
    const viewBtn = node.querySelector(".view-btn");
    if (viewBtn) viewBtn.href = detailUrl;
    return node;
  },
};
