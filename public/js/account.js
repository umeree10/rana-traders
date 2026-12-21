/*
 * Customer Account, Guest Wishlist & Order Tracking Script (Pure JavaScript, Zero HTML)
 * Guests can view their saved Wishlist and track orders by Order # without signing in.
 * Signed-in members access Profile, Orders, Wishlist, Loyalty Points, Alerts, Inbox & Password.
 */

const ORDER_STAGES = ["Pending", "Processing", "Shipped", "Out for Delivery", "Delivered"];

document.addEventListener("DOMContentLoaded", async function () {
  await initStoreLayout();

  document.getElementById("modal-print-btn").addEventListener("click", function () { window.print(); });
  document.getElementById("modal-close-invoice-btn").addEventListener("click", function () {
    document.getElementById("invoice-modal").classList.remove("open");
  });

  if (!RES.user) {
    await setupGuestHub();
    return;
  }

  setupMemberDashboard();
});

// ==================== GUEST HUB (Wishlist + Track Order) ====================
// Displays Guest Wishlist + Order Number tracker when the visitor is not signed in
async function setupGuestHub() {
  document.getElementById("account-greeting").textContent = "My Wishlist & Order Tracker";
  document.getElementById("account-crumb").textContent = "Wishlist & Tracking";
  document.getElementById("guest-signin-btn").classList.remove("hidden");
  document.getElementById("guest-hub").classList.remove("hidden");

  await renderGuestWishlist();

  document.getElementById("guest-track-form").addEventListener("submit", async function (e) {
    e.preventDefault();
    const orderNum = document.getElementById("gt-order-num").value.trim();
    const phone = document.getElementById("gt-phone").value.trim();
    const wrap = document.getElementById("guest-track-result");
    wrap.replaceChildren();

    try {
      const res = await RES.api(
        "/api/orders/track?order_number=" + encodeURIComponent(orderNum) + "&phone=" + encodeURIComponent(phone)
      );
      wrap.appendChild(buildOrderCard(res.order, true));
    } catch (err) {
      RES.toast(err.message, "error");
    }
  });
}

async function renderGuestWishlist() {
  const listWrap = document.getElementById("guest-wishlist-list");
  const empty = document.getElementById("guest-wishlist-empty");
  const title = document.getElementById("guest-wish-title");
  listWrap.replaceChildren();

  const ids = RES.getGuestWishlist();
  title.textContent = "Saved Wishlist (" + ids.length + ")";
  if (!ids.length) {
    empty.classList.remove("hidden");
    return;
  }

  try {
    const res = await RES.api("/api/products/by-ids", { method: "POST", body: { ids: ids } });
    const items = res.products || [];
    if (!items.length) {
      empty.classList.remove("hidden");
      return;
    }

    empty.classList.add("hidden");
    items.forEach(function (item) {
      listWrap.appendChild(buildWishlistRow(item, true));
    });
  } catch (err) {
    RES.toast(err.message, "error");
  }
}

// ==================== MEMBER DASHBOARD ====================
// Displays the full 7-tab Member Dashboard when signed in
function setupMemberDashboard() {
  document.getElementById("account-greeting").textContent = "Welcome, " + RES.user.full_name;
  document.getElementById("logout-btn").classList.remove("hidden");
  document.getElementById("member-dashboard").classList.remove("hidden");

  document.getElementById("logout-btn").addEventListener("click", async function () {
    await RES.api("/api/auth/logout", { method: "POST" });
    RES.setToken("");
    RES.toast("Logged out safely.", "info");
    setTimeout(function () { window.location.href = "/auth.html"; }, 350);
  });

  document.querySelectorAll("#account-sidebar button").forEach(function (btn) {
    btn.addEventListener("click", function () {
      switchAccountTab(btn.getAttribute("data-tab"));
    });
  });

  document.getElementById("profile-update-form").addEventListener("submit", async function (e) {
    e.preventDefault();
    try {
      const res = await RES.api("/api/auth/profile", {
        method: "PUT",
        body: {
          full_name: document.getElementById("pf-name").value.trim(),
          phone: document.getElementById("pf-phone").value.trim(),
          address: document.getElementById("pf-address").value.trim(),
        },
      });
      RES.user = Object.assign(RES.user, res.user);
      document.getElementById("account-greeting").textContent = "Welcome, " + RES.user.full_name;
      window.updateHeaderBadges();
      RES.toast(res.message, "success");
    } catch (err) {
      RES.toast(err.message, "error");
    }
  });

  document.getElementById("change-pw-form").addEventListener("submit", async function (e) {
    e.preventDefault();
    try {
      const res = await RES.api("/api/auth/change-password", {
        method: "POST",
        body: {
          current_password: document.getElementById("cp-cur").value,
          new_password: document.getElementById("cp-new").value,
        },
      });
      RES.toast(res.message, "success");
      e.target.reset();
    } catch (err) {
      RES.toast(err.message, "error");
    }
  });

  const hashTab = window.location.hash.replace("#", "");
  const validTabs = ["profile", "orders", "wishlist", "loyalty", "alerts", "notifications", "password"];
  switchAccountTab(validTabs.includes(hashTab) ? hashTab : "profile");
}

// Switches visible sidebar tab and fetches fresh data from the backend
async function switchAccountTab(tab) {
  window.location.hash = tab;
  document.querySelectorAll("#account-sidebar button").forEach(function (b) {
    b.classList.toggle("active", b.getAttribute("data-tab") === tab);
  });
  document.querySelectorAll("[data-tab-panel]").forEach(function (panel) {
    panel.classList.toggle("hidden", panel.getAttribute("data-tab-panel") !== tab);
  });

  if (tab === "profile") fillProfileTab();
  else if (tab === "orders") await loadOrdersTab();
  else if (tab === "wishlist") await loadMemberWishlistTab();
  else if (tab === "loyalty") await loadLoyaltyTab();
  else if (tab === "alerts") await loadAlertsTab();
  else if (tab === "notifications") await loadNotificationsTab();
}

function fillProfileTab() {
  const u = RES.user;
  document.getElementById("pf-meta").textContent = "Username: @" + u.username + " \u2022 Email: " + u.email;
  document.getElementById("pf-points").textContent = u.loyalty_points + " pts (" + RES.formatPKR(u.loyalty_points * 10) + ")";
  document.getElementById("pf-name").value = u.full_name || "";
  document.getElementById("pf-phone").value = u.phone || "";
  document.getElementById("pf-address").value = u.address || "";
}

async function loadOrdersTab() {
  const wrap = document.getElementById("orders-list");
  const empty = document.getElementById("orders-empty");
  wrap.replaceChildren();

  try {
    const res = await RES.api("/api/orders");
    const orders = res.orders || [];
    if (!orders.length) {
      empty.classList.remove("hidden");
      return;
    }
    empty.classList.add("hidden");
    orders.forEach(function (o) {
      wrap.appendChild(buildOrderCard(o, false));
    });
  } catch (err) {
    RES.toast(err.message, "error");
  }
}

// Builds an order card with its 5-stage progress timeline, driver info, and Invoice button
function buildOrderCard(order, isGuestView) {
  const card = RES.cloneTemplate("tpl-order-card");
  card.querySelector(".oc-num").textContent = order.order_number;
  RES.applyStatusBadge(card.querySelector(".oc-status"), order.status);
  card.querySelector(".oc-meta").textContent =
    "Placed: " + order.created_at + " \u2022 Payment: " + (order.payment_method || "COD") + " (" + (order.payment_status || "Pending") + ")";
  card.querySelector(".oc-total").textContent = RES.formatPKR(order.total_amount);

  card.querySelector(".oc-invoice-btn").addEventListener("click", function () {
    if (isGuestView) {
      showInvoiceModal(order);
    } else {
      openOrderInvoice(order.order_id);
    }
  });

  const cancelBtn = card.querySelector(".oc-cancel-btn");
  if (!isGuestView && order.status === "Pending") {
    cancelBtn.classList.remove("hidden");
    cancelBtn.addEventListener("click", function () {
      cancelCustomerOrder(order.order_id);
    });
  }

  const timeline = card.querySelector(".oc-timeline");
  const cancelBanner = card.querySelector(".oc-cancel-banner");
  if (order.status === "Cancelled") {
    timeline.classList.add("hidden");
    cancelBanner.textContent = "Order Cancelled" + (order.cancel_reason ? " — " + order.cancel_reason : "");
    cancelBanner.classList.remove("hidden");
  } else {
    const stageIdx = ORDER_STAGES.indexOf(order.status);
    ORDER_STAGES.forEach(function (st, idx) {
      const stepFrag = RES.cloneTemplate("tpl-timeline-step");
      const stepEl = stepFrag.querySelector(".timeline-step");
      if (idx < stageIdx) stepEl.classList.add("done");
      else if (idx === stageIdx) stepEl.classList.add("current");
      stepFrag.querySelector(".timeline-dot").textContent = idx <= stageIdx ? "\u2713" : String(idx + 1);
      stepFrag.querySelector(".tl-label").textContent = st;
      timeline.appendChild(stepFrag);
    });
  }

  if (order.driver_name) {
    const drvEl = card.querySelector(".oc-driver");
    drvEl.textContent = "Delivery Driver: " + order.driver_name + " (" + order.driver_phone + ") \u2022 Vehicle: " + order.driver_vehicle;
    drvEl.classList.remove("hidden");
  }

  const itemsWrap = card.querySelector(".oc-items");
  (order.items || []).forEach(function (i) {
    const itemFrag = RES.cloneTemplate("tpl-order-item-row");
    const link = itemFrag.querySelector(".oi-link");
    link.href = "/product.html?id=" + i.item_id;
    link.textContent = i.item_name + " \u00d7 " + i.quantity;
    itemFrag.querySelector(".oi-amt").textContent = RES.formatPKR(i.unit_price * i.quantity);
    itemsWrap.appendChild(itemFrag);
  });

  return card;
}

async function cancelCustomerOrder(orderId) {
  const ok = await RES.confirmDialog(
    "Cancel Pending Order?",
    "Are you sure you want to cancel this order? Any loyalty points earned on it will be reversed.",
    "Yes, Cancel Order"
  );
  if (!ok) return;
  try {
    const res = await RES.api("/api/orders/" + orderId + "/cancel", { method: "POST", body: {} });
    RES.toast(res.message, "success");
    const me = await RES.api("/api/auth/me");
    if (me.authenticated) RES.user = me.user;
    await loadOrdersTab();
  } catch (err) {
    RES.toast(err.message, "error");
  }
}

async function openOrderInvoice(orderId) {
  try {
    const data = await RES.api("/api/orders/" + orderId);
    showInvoiceModal(data.order);
  } catch (err) {
    RES.toast(err.message, "error");
  }
}

function showInvoiceModal(order) {
  document.getElementById("mi-order-num").textContent = order.order_number;
  document.getElementById("mi-date").textContent = order.created_at;
  document.getElementById("mi-cust").textContent = order.customer_name;
  document.getElementById("mi-addr").textContent = order.delivery_address + ", " + order.city;
  document.getElementById("mi-phone").textContent = order.phone;
  document.getElementById("mi-method").textContent = order.payment_method || "COD";
  document.getElementById("mi-tx").textContent = order.transaction_id || "—";
  document.getElementById("mi-status").textContent = order.payment_status || "Pending";

  const tbody = document.getElementById("mi-items-tbody");
  tbody.replaceChildren();
  (order.items || []).forEach(function (i) {
    const row = RES.cloneTemplate("tpl-modal-inv-row");
    row.querySelector(".mir-name").textContent = i.item_name;
    row.querySelector(".mir-qty").textContent = String(i.quantity);
    row.querySelector(".mir-sub").textContent = RES.formatPKR(i.unit_price * i.quantity);
    tbody.appendChild(row);
  });

  document.getElementById("mi-total").textContent = "Total Paid / Payable: " + RES.formatPKR(order.total_amount);
  document.getElementById("invoice-modal").classList.add("open");
}

function buildWishlistRow(w, isGuest) {
  const row = RES.cloneTemplate("tpl-wishlist-row");
  const inStock = Number(w.stock_quantity) > 0;

  row.querySelector(".wl-img").src = w.image || "/images/prod-ac-white.png";
  row.querySelector(".wl-brand").textContent = w.brand_name;
  const nameLink = row.querySelector(".wl-name");
  nameLink.href = "/product.html?id=" + w.item_id;
  nameLink.textContent = w.item_name;
  row.querySelector(".wl-price").textContent = RES.formatPKR(w.price);

  const stEl = row.querySelector(".wl-stock");
  stEl.className = "badge " + (inStock ? "badge-green" : "badge-red");
  stEl.textContent = inStock ? "In Stock" : "Out of Stock";

  const moveBtn = row.querySelector(".wl-move-btn");
  moveBtn.disabled = !inStock;
  moveBtn.addEventListener("click", async function () {
    if (isGuest) {
      await RES.addToCart(w.item_id, 1, w.item_name);
      const next = RES.getGuestWishlist().filter(function (x) { return x !== Number(w.item_id); });
      RES.saveGuestWishlist(next);
      RES.wishlistIds = next;
      window.updateHeaderBadges();
      await renderGuestWishlist();
    } else {
      try {
        const res = await RES.api("/api/wishlist/" + w.item_id + "/move-to-cart", { method: "POST" });
        const cartRes = await RES.api("/api/cart").catch(function () { return { total_items: RES.cartCount }; });
        RES.cartCount = Number(cartRes.total_items || 0);
        RES.wishlistIds = RES.wishlistIds.filter(function (x) { return x !== Number(w.item_id); });
        window.updateHeaderBadges();
        RES.showPopupAlert("Moved to Cart", res.message, "/cart.html", "View Cart (" + RES.cartCount + ")", "cart");
        await loadMemberWishlistTab();
      } catch (err) {
        RES.toast(err.message, "error");
      }
    }
  });

  row.querySelector(".wl-remove-btn").addEventListener("click", async function () {
    await RES.toggleWishlist(w.item_id, w.item_name);
    if (isGuest) await renderGuestWishlist();
    else await loadMemberWishlistTab();
  });

  return row;
}

async function loadMemberWishlistTab() {
  const wrap = document.getElementById("member-wishlist-list");
  const empty = document.getElementById("member-wishlist-empty");
  const title = document.getElementById("member-wish-title");
  wrap.replaceChildren();

  const res = await RES.api("/api/wishlist");
  const list = res.wishlist || [];
  RES.wishlistIds = list.map(function (w) { return Number(w.item_id); });
  window.updateHeaderBadges();
  title.textContent = "Saved Wishlist (" + list.length + ")";

  if (!list.length) {
    empty.classList.remove("hidden");
    return;
  }
  empty.classList.add("hidden");
  list.forEach(function (w) {
    wrap.appendChild(buildWishlistRow(w, false));
  });
}

async function loadLoyaltyTab() {
  const res = await RES.api("/api/loyalty");
  document.getElementById("ly-balance").textContent = res.balance + " pts";
  document.getElementById("ly-value").textContent = RES.formatPKR(res.pkr_value);

  const tbody = document.getElementById("loyalty-tbody");
  const table = document.getElementById("loyalty-table");
  const empty = document.getElementById("loyalty-empty");
  tbody.replaceChildren();

  const txs = res.transactions || [];
  if (!txs.length) {
    table.classList.add("hidden");
    empty.classList.remove("hidden");
    return;
  }

  table.classList.remove("hidden");
  empty.classList.add("hidden");
  txs.forEach(function (t) {
    const row = RES.cloneTemplate("tpl-loyalty-row");
    row.querySelector(".ly-type").textContent = t.transaction_type;
    row.querySelector(".ly-note").textContent = t.note || "";
    row.querySelector(".ly-earned").textContent = t.points_earned ? "+" + t.points_earned : "—";
    row.querySelector(".ly-redeemed").textContent = t.points_redeemed ? "\u2212" + t.points_redeemed : "—";
    row.querySelector(".ly-date").textContent = (t.created_at || "").slice(0, 10);
    tbody.appendChild(row);
  });
}

async function loadAlertsTab() {
  const wrap = document.getElementById("alerts-list");
  const empty = document.getElementById("alerts-empty");
  wrap.replaceChildren();

  const res = await RES.api("/api/price-alerts");
  const list = res.alerts || [];
  if (!list.length) {
    empty.classList.remove("hidden");
    return;
  }
  empty.classList.add("hidden");

  list.forEach(function (a) {
    const row = RES.cloneTemplate("tpl-alert-row");
    row.querySelector(".al-img").src = a.image || "/images/prod-ac-white.png";
    const link = row.querySelector(".al-name");
    link.href = "/product.html?id=" + a.item_id;
    link.textContent = a.item_name;
    row.querySelector(".al-prices").textContent =
      "Current: " + RES.formatPKR(a.current_price) + " \u2022 Target: " + RES.formatPKR(a.target_price);

    const st = row.querySelector(".al-status");
    st.className = "badge " + (a.is_notified ? "badge-green" : "badge-amber");
    st.textContent = a.is_notified ? "Target Reached & Notified" : "Watching for Price Drop";

    row.querySelector(".al-remove-btn").addEventListener("click", async function () {
      await RES.api("/api/price-alerts/" + a.alert_id, { method: "DELETE" });
      RES.toast("Price alert removed.", "info");
      await loadAlertsTab();
    });

    wrap.appendChild(row);
  });
}

async function loadNotificationsTab() {
  const wrap = document.getElementById("notifs-list");
  const empty = document.getElementById("notifs-empty");
  wrap.replaceChildren();

  const res = await RES.api("/api/notifications");
  const list = res.notifications || [];

  if (list.some(function (n) { return !n.is_read; })) {
    await RES.api("/api/notifications/read-all", { method: "POST" });
    RES.user.unread_notifications = 0;
    window.updateHeaderBadges();
  }

  if (!list.length) {
    empty.classList.remove("hidden");
    return;
  }
  empty.classList.add("hidden");

  list.forEach(function (n) {
    const card = RES.cloneTemplate("tpl-notif-card");
    card.querySelector(".nf-title").textContent = n.title;
    card.querySelector(".nf-meta").textContent = n.type + " \u2022 " + n.channel;
    card.querySelector(".nf-msg").textContent = n.message;
    card.querySelector(".nf-date").textContent = n.sent_at;
    wrap.appendChild(card);
  });
}
