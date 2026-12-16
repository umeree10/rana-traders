/*
 * Customer Account Dashboard covering:
 *  - View & Update Profile (FR-006 to FR-011)
 *  - Order History, 5-Stage Tracking Timeline, Invoice Print, Cancel Pending Order (Module 6)
 *  - Wishlist with Move to Cart (Module 9)
 *  - Loyalty Points Ledger (Module 13.4)
 *  - Price Drop Alerts (Module 13.2)
 *  - Notification Inbox (Module 14)
 *  - Change Password (Module 15.2)
 */

const ORDER_STAGES = ["Pending", "Processing", "Shipped", "Out for Delivery", "Delivered"];
let activeTab = "profile";

document.addEventListener("DOMContentLoaded", async () => {
  await initStoreLayout();

  if (!RES.user) {
    window.location.href = "/auth.html?next=/account.html";
    return;
  }

  document.getElementById("account-greeting").textContent = `Welcome, ${RES.user.full_name}`;

  document.getElementById("logout-btn").addEventListener("click", async () => {
    await RES.api("/api/auth/logout", { method: "POST" });
    RES.setToken("");
    RES.toast("Logged out safely.", "info");
    setTimeout(() => (window.location.href = "/auth.html"), 350);
  });

  document.querySelectorAll("#account-sidebar button").forEach((btn) => {
    btn.addEventListener("click", () => switchAccountTab(btn.dataset.tab));
  });

  // Support direct hash navigation like /account.html#orders or #wishlist
  const hashTab = window.location.hash.replace("#", "");
  const validTabs = ["profile", "orders", "wishlist", "loyalty", "alerts", "notifications", "password"];
  switchAccountTab(validTabs.includes(hashTab) ? hashTab : "profile");
});

async function switchAccountTab(tab) {
  activeTab = tab;
  window.location.hash = tab;
  document.querySelectorAll("#account-sidebar button").forEach((b) => b.classList.toggle("active", b.dataset.tab === tab));

  const panel = document.getElementById("account-panel");
  panel.innerHTML = `<div style="padding:36px;text-align:center;color:var(--ink-muted)">Loading...</div>`;

  if (tab === "profile") renderProfileTab(panel);
  else if (tab === "orders") await renderOrdersTab(panel);
  else if (tab === "wishlist") await renderWishlistTab(panel);
  else if (tab === "loyalty") await renderLoyaltyTab(panel);
  else if (tab === "alerts") await renderAlertsTab(panel);
  else if (tab === "notifications") await renderNotificationsTab(panel);
  else if (tab === "password") renderPasswordTab(panel);
}

function renderProfileTab(panel) {
  const u = RES.user;
  panel.innerHTML = `
    <div class="panel-card">
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;margin-bottom:20px">
        <div>
          <h2 style="margin:0">Personal Profile</h2>
          <div style="font-size:0.84rem;color:var(--ink-muted)">Username: @${RES.escapeHtml(u.username)} • Email: ${RES.escapeHtml(u.email)}</div>
        </div>
        <div style="background:var(--brand-soft);color:var(--brand);padding:10px 16px;border-radius:10px;text-align:right">
          <div style="font-size:0.72rem;font-weight:700;text-transform:uppercase">Loyalty Balance</div>
          <div style="font-size:1.3rem;font-weight:800">${u.loyalty_points} pts <small style="font-size:0.76rem">(${RES.formatPKR(u.loyalty_points * 10)})</small></div>
        </div>
      </div>

      <form id="profile-update-form">
        <div class="form-grid-2">
          <div class="form-group">
            <label for="pf-name">Full Name</label>
            <input type="text" class="input" id="pf-name" required value="${RES.escapeHtml(u.full_name)}" />
          </div>
          <div class="form-group">
            <label for="pf-phone">Phone Number</label>
            <input type="text" class="input" id="pf-phone" required value="${RES.escapeHtml(u.phone)}" />
          </div>
        </div>
        <div class="form-group">
          <label for="pf-address">Default Delivery Address</label>
          <input type="text" class="input" id="pf-address" required value="${RES.escapeHtml(u.address)}" />
        </div>
        <button type="submit" class="btn btn-primary">Save Profile Changes</button>
      </form>
    </div>
  `;

  document.getElementById("profile-update-form").addEventListener("submit", async (e) => {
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
      RES.user = res.user;
      document.getElementById("account-greeting").textContent = `Welcome, ${RES.user.full_name}`;
      window.updateHeaderBadges();
      RES.toast(res.message, "success");
    } catch (err) {
      RES.toast(err.message, "error");
    }
  });
}

async function renderOrdersTab(panel) {
  const res = await RES.api("/api/orders");
  const orders = res.orders || [];
  if (!orders.length) {
    panel.innerHTML = `<div class="empty-state"><h3>No Orders Yet</h3><p>When you place an order, you can track delivery progress and download invoices here.</p><a href="/catalog.html" class="btn btn-primary btn-sm" style="margin-top:12px">Start Shopping</a></div>`;
    return;
  }

  panel.innerHTML = orders
    .map((o) => {
      const isCancelled = o.status === "Cancelled";
      const stageIdx = ORDER_STAGES.indexOf(o.status);

      const timelineHtml = isCancelled
        ? `<div class="badge badge-red" style="margin:10px 0">Order Cancelled${o.cancel_reason ? ` — ${RES.escapeHtml(o.cancel_reason)}` : ""}</div>`
        : `<div class="timeline">
            ${ORDER_STAGES.map((st, idx) => {
              const cls = idx < stageIdx ? "done" : idx === stageIdx ? "current" : "";
              return `<div class="timeline-step ${cls}"><div class="timeline-dot">${idx <= stageIdx ? "✓" : idx + 1}</div><span>${st}</span></div>`;
            }).join("")}
          </div>`;

      return `
        <div class="panel-card">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap;margin-bottom:10px">
            <div>
              <strong style="font-size:1.05rem">${RES.escapeHtml(o.order_number)}</strong>
              <span style="margin-left:8px">${RES.statusBadge(o.status)}</span>
              <div style="font-size:0.82rem;color:var(--ink-muted);margin-top:3px">
                Placed: ${RES.escapeHtml(o.created_at)} • Payment: <strong>${RES.escapeHtml(o.payment_method || "COD")}</strong> (${RES.escapeHtml(o.payment_status || "Pending")})
              </div>
            </div>
            <div style="text-align:right">
              <div style="font-size:1.15rem;font-weight:800">${RES.formatPKR(o.total_amount)}</div>
              <div style="display:flex;gap:8px;margin-top:8px;justify-content:flex-end;flex-wrap:wrap">
                <button type="button" class="btn btn-outline btn-sm" onclick="openOrderInvoice(${o.order_id})">Invoice / Payment Details</button>
                ${o.status === "Pending" ? `<button type="button" class="btn btn-soft btn-sm" onclick="cancelCustomerOrder(${o.order_id})">Cancel Order</button>` : ""}
              </div>
            </div>
          </div>

          ${timelineHtml}

          ${
            o.driver_name
              ? `<div style="padding:10px 14px;background:var(--blue-soft);color:var(--blue);border-radius:8px;font-size:0.84rem;margin-bottom:12px">
                  <strong>Delivery Driver Assigned:</strong> ${RES.escapeHtml(o.driver_name)} (${RES.escapeHtml(o.driver_phone)}) • Vehicle: ${RES.escapeHtml(o.driver_vehicle)}
                </div>`
              : ""
          }

          <div style="border-top:1px solid var(--border);padding-top:12px;display:flex;flex-direction:column;gap:8px">
            ${(o.items || [])
              .map(
                (i) => `
              <div style="display:flex;justify-content:space-between;align-items:center;font-size:0.88rem;gap:10px">
                <a href="/product.html?id=${i.item_id}" style="font-weight:600">${RES.escapeHtml(i.item_name)} × ${i.quantity}</a>
                <span>${RES.formatPKR(i.unit_price * i.quantity)}</span>
              </div>
            `
              )
              .join("")}
          </div>
        </div>
      `;
    })
    .join("");
}

window.cancelCustomerOrder = async function (orderId) {
  const ok = await RES.confirmDialog(
    "Cancel Pending Order?",
    "Are you sure you want to cancel this order? Any loyalty points earned on it will be deducted automatically.",
    "Yes, Cancel Order"
  );
  if (!ok) return;
  try {
    const res = await RES.api(`/api/orders/${orderId}/cancel`, { method: "POST", body: {} });
    RES.toast(res.message, "success");
    // Refresh user points & orders list
    const me = await RES.api("/api/auth/me");
    if (me.authenticated) RES.user = me.user;
    await renderOrdersTab(document.getElementById("account-panel"));
  } catch (err) {
    RES.toast(err.message, "error");
  }
};

window.openOrderInvoice = async function (orderId) {
  try {
    const { order } = await RES.api(`/api/orders/${orderId}`);
    document.getElementById("invoice-modal-body").innerHTML = `
      <div style="display:flex;justify-content:space-between;border-bottom:2px solid var(--ink);padding-bottom:12px;margin-bottom:16px">
        <div>
          <strong style="font-size:1.15rem;color:var(--brand)">RANA ELECTRONICS</strong>
          <div style="font-size:0.8rem;color:var(--ink-muted)">Rana Traders (Private) Ltd • KallurKot, Punjab</div>
        </div>
        <div style="text-align:right;font-size:0.84rem">
          <strong>${RES.escapeHtml(order.order_number)}</strong><br />
          ${RES.escapeHtml(order.created_at)}
        </div>
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;font-size:0.86rem;margin-bottom:16px">
        <div>
          <strong>Customer:</strong> ${RES.escapeHtml(order.customer_name)}<br />
          <strong>Address:</strong> ${RES.escapeHtml(order.delivery_address)}, ${RES.escapeHtml(order.city)}<br />
          <strong>Phone:</strong> ${RES.escapeHtml(order.phone)}
        </div>
        <div style="text-align:right">
          <strong>Method:</strong> ${RES.escapeHtml(order.payment_method)}<br />
          <strong>Transaction ID:</strong> ${RES.escapeHtml(order.transaction_id || "—")}<br />
          <strong>Payment Status:</strong> ${RES.escapeHtml(order.payment_status)}
        </div>
      </div>
      <table class="specs-table" style="margin-bottom:14px">
        <thead><tr><th style="width:auto">Item</th><th style="width:70px">Qty</th><th style="width:120px">Subtotal</th></tr></thead>
        <tbody>
          ${order.items.map((i) => `<tr><td>${RES.escapeHtml(i.item_name)}</td><td>${i.quantity}</td><td>${RES.formatPKR(i.unit_price * i.quantity)}</td></tr>`).join("")}
        </tbody>
      </table>
      <div style="text-align:right;font-size:1.1rem;font-weight:800">Total Paid / Payable: ${RES.formatPKR(order.total_amount)}</div>
    `;
    document.getElementById("invoice-modal").classList.add("open");
  } catch (err) {
    RES.toast(err.message, "error");
  }
};

async function renderWishlistTab(panel) {
  const res = await RES.api("/api/wishlist");
  const list = res.wishlist || [];
  if (!list.length) {
    panel.innerHTML = `<div class="empty-state"><h3>Your Wishlist is Empty</h3><p>Click the heart icon on any appliance to save it for later.</p><a href="/catalog.html" class="btn btn-primary btn-sm" style="margin-top:12px">Explore Catalog</a></div>`;
    return;
  }

  panel.innerHTML = `
    <div class="panel-card">
      <h2 style="margin:0 0 16px">Saved Wishlist (${list.length})</h2>
      ${list
        .map(
          (w) => `
        <div class="cart-item-row">
          <img class="cart-thumb" src="${RES.escapeHtml(w.image || "/images/prod-ac-white.png")}" alt="" />
          <div>
            <div style="font-size:0.75rem;color:var(--ink-muted);font-weight:700">${RES.escapeHtml(w.brand_name)}</div>
            <a href="/product.html?id=${w.item_id}" style="font-weight:700">${RES.escapeHtml(w.item_name)}</a>
            <div style="margin-top:4px;font-weight:800;color:var(--brand)">${RES.formatPKR(w.price)} ${Number(w.stock_quantity) > 0 ? `<span class="badge badge-green" style="margin-left:6px">In Stock</span>` : `<span class="badge badge-red" style="margin-left:6px">Out of Stock</span>`}</div>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button type="button" class="btn btn-primary btn-sm" ${Number(w.stock_quantity) <= 0 ? "disabled" : ""} onclick="moveWishlistItem(${w.item_id})">Move to Cart</button>
            <button type="button" class="btn btn-outline btn-sm" onclick="removeWishlistItem(${w.item_id})">Remove</button>
          </div>
        </div>
      `
        )
        .join("")}
    </div>
  `;
}

window.moveWishlistItem = async function (itemId) {
  try {
    const res = await RES.api(`/api/wishlist/${itemId}/move-to-cart`, { method: "POST" });
    RES.toast(res.message, "success");
    const cartRes = await RES.api("/api/cart").catch(() => ({ total_items: RES.cartCount }));
    RES.cartCount = cartRes.total_items || 0;
    window.updateHeaderBadges();
    await renderWishlistTab(document.getElementById("account-panel"));
  } catch (err) {
    RES.toast(err.message, "error");
  }
};

window.removeWishlistItem = async function (itemId) {
  await RES.api(`/api/wishlist/${itemId}`, { method: "DELETE" });
  RES.toast("Removed from wishlist.", "info");
  await renderWishlistTab(document.getElementById("account-panel"));
};

async function renderLoyaltyTab(panel) {
  const res = await RES.api("/api/loyalty");
  panel.innerHTML = `
    <div class="panel-card">
      <h2 style="margin:0 0 6px">Loyalty Rewards Program</h2>
      <p style="margin:0 0 18px;font-size:0.88rem;color:var(--ink-soft)">Earn <strong>1 point per Rs. 100 spent</strong> + <strong>25 bonus points</strong> for every verified buyer review. Redeem points directly at checkout (1 point = Rs. 10).</p>
      <div style="display:flex;gap:16px;flex-wrap:wrap;margin-bottom:20px">
        <div style="flex:1;min-width:180px;background:var(--brand-soft);padding:16px;border-radius:10px">
          <div style="font-size:0.75rem;font-weight:700;color:var(--brand);text-transform:uppercase">Available Points</div>
          <div style="font-size:1.8rem;font-weight:800;color:var(--brand)">${res.balance} pts</div>
        </div>
        <div style="flex:1;min-width:180px;background:var(--green-soft);padding:16px;border-radius:10px">
          <div style="font-size:0.75rem;font-weight:700;color:var(--green);text-transform:uppercase">Redeemable Voucher Value</div>
          <div style="font-size:1.8rem;font-weight:800;color:var(--green)">${RES.formatPKR(res.pkr_value)}</div>
        </div>
      </div>

      <h3 style="margin:0 0 10px;font-size:0.98rem">Points Activity History</h3>
      ${
        res.transactions.length
          ? `<table class="specs-table">
              <thead><tr><th style="width:auto">Activity</th><th style="width:110px">Earned</th><th style="width:110px">Redeemed</th><th style="width:150px">Date</th></tr></thead>
              <tbody>
                ${res.transactions
                  .map(
                    (t) => `
                  <tr>
                    <td><strong>${RES.escapeHtml(t.transaction_type)}</strong><br><small style="color:var(--ink-muted)">${RES.escapeHtml(t.note)}</small></td>
                    <td style="color:var(--green);font-weight:700">${t.points_earned ? `+${t.points_earned}` : "—"}</td>
                    <td style="color:var(--brand);font-weight:700">${t.points_redeemed ? `−${t.points_redeemed}` : "—"}</td>
                    <td>${RES.escapeHtml((t.created_at || "").slice(0, 10))}</td>
                  </tr>
                `
                  )
                  .join("")}
              </tbody>
            </table>`
          : `<p style="color:var(--ink-muted)">No points transactions yet.</p>`
      }
    </div>
  `;
}

async function renderAlertsTab(panel) {
  const res = await RES.api("/api/price-alerts");
  const alerts = res.alerts || [];
  if (!alerts.length) {
    panel.innerHTML = `<div class="empty-state"><h3>No Price Drop Alerts Set</h3><p>Open any appliance detail page and click "Set Price Drop Alert" to track your target price.</p><a href="/catalog.html" class="btn btn-primary btn-sm" style="margin-top:12px">Browse Appliances</a></div>`;
    return;
  }

  panel.innerHTML = `
    <div class="panel-card">
      <h2 style="margin:0 0 16px">Your Price Drop Alerts</h2>
      ${alerts
        .map(
          (a) => `
        <div class="cart-item-row">
          <img class="cart-thumb" src="${RES.escapeHtml(a.image || "/images/prod-ac-white.png")}" alt="" />
          <div>
            <a href="/product.html?id=${a.item_id}" style="font-weight:700">${RES.escapeHtml(a.item_name)}</a>
            <div style="font-size:0.86rem;color:var(--ink-soft);margin-top:4px">
              Current Price: <strong>${RES.formatPKR(a.current_price)}</strong> • Target: <strong style="color:var(--brand)">${RES.formatPKR(a.target_price)}</strong>
            </div>
            <div style="margin-top:6px">${a.is_notified ? `<span class="badge badge-green">✓ Target Reached &amp; Notified</span>` : `<span class="badge badge-amber">Watching for Price Drop</span>`}</div>
          </div>
          <button type="button" class="btn btn-outline btn-sm" onclick="deletePriceAlert(${a.alert_id})">Remove</button>
        </div>
      `
        )
        .join("")}
    </div>
  `;
}

window.deletePriceAlert = async function (alertId) {
  await RES.api(`/api/price-alerts/${alertId}`, { method: "DELETE" });
  RES.toast("Price alert removed.", "info");
  await renderAlertsTab(document.getElementById("account-panel"));
};

async function renderNotificationsTab(panel) {
  const res = await RES.api("/api/notifications");
  const list = res.notifications || [];
  if (list.some((n) => !n.is_read)) {
    await RES.api("/api/notifications/read-all", { method: "POST" });
    RES.user.unread_notifications = 0;
    const pill = document.querySelector("#header-notif-link .count-pill");
    if (pill) pill.classList.add("hidden");
  }

  if (!list.length) {
    panel.innerHTML = `<div class="empty-state"><h3>No Notifications Yet</h3><p>Order confirmations, delivery driver alerts, and price-drop updates appear here.</p></div>`;
    return;
  }

  panel.innerHTML = `
    <div class="panel-card">
      <h2 style="margin:0 0 16px">Notifications Inbox</h2>
      ${list
        .map(
          (n) => `
        <div class="review-card" style="border-left:4px solid var(--brand)">
          <div style="display:flex;justify-content:space-between;gap:10px;margin-bottom:4px;flex-wrap:wrap">
            <strong>${RES.escapeHtml(n.title)}</strong>
            <span class="badge badge-gray">${RES.escapeHtml(n.type)} • ${RES.escapeHtml(n.channel)}</span>
          </div>
          <p style="margin:0 0 6px;font-size:0.88rem;color:var(--ink-soft)">${RES.escapeHtml(n.message)}</p>
          <small style="color:var(--ink-muted)">${RES.escapeHtml(n.sent_at)}</small>
        </div>
      `
        )
        .join("")}
    </div>
  `;
}

function renderPasswordTab(panel) {
  panel.innerHTML = `
    <div class="panel-card" style="max-width:480px">
      <h2 style="margin:0 0 16px">Change Account Password</h2>
      <form id="change-pw-form">
        <div class="form-group">
          <label for="cp-cur">Current Password</label>
          <input type="password" class="input" id="cp-cur" required />
        </div>
        <div class="form-group">
          <label for="cp-new">New Password (min 6 chars, letters + numbers)</label>
          <input type="password" class="input" id="cp-new" required minlength="6" />
        </div>
        <button type="submit" class="btn btn-primary">Update Password</button>
      </form>
    </div>
  `;

  document.getElementById("change-pw-form").addEventListener("submit", async (e) => {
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
}
