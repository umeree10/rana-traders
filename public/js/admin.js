/*
 * Rana Traders Staff & Store Manager Portal
 * Handles dashboard KPIs, inventory, orders, drivers, dealers, sales reports,
 * promo codes, banners, WAPDA tariff, reviews, notifications, and FAQs.
 */

let currentAdminView = "dashboard";
let refCategories = [];
let refBrands = [];
let refDealers = [];

// Built-in appliance photo presets for fast product entry
const STUDIO_IMAGE_PRESETS = [
  { label: "Inverter AC (Matte White)", path: "/images/prod-ac-white.png" },
  { label: "Inverter AC (Pearl Silver)", path: "/images/prod-ac-silver.png" },
  { label: "Refrigerator (Obsidian Glass)", path: "/images/prod-fridge-glass.png" },
  { label: "Refrigerator (Side-by-Side Silver)", path: "/images/prod-fridge-silver.png" },
  { label: "4K QLED Smart LED TV", path: "/images/prod-tv.png" },
  { label: "Front-Load Washing Machine", path: "/images/prod-washer-front.png" },
  { label: "Top-Load Washing Machine", path: "/images/prod-washer-top.png" },
  { label: "Digital Microwave Oven", path: "/images/prod-microwave.png" },
  { label: "Instant Electric Water Geyser", path: "/images/prod-geyser.png" },
  { label: "Digital Air Fryer / Small Appliance", path: "/images/prod-small.png" },
];

document.addEventListener("DOMContentLoaded", async () => {
  RES.applyTheme(RES.getTheme());
  const logoSlot = document.getElementById("admin-logo-slot");
  if (logoSlot) logoSlot.innerHTML = RES.rtLogoSvg(38);

  try {
    const auth = await RES.api("/api/auth/me");
    if (!auth.authenticated || auth.user.role !== "Admin") {
      window.location.href = "/auth.html?next=/admin.html";
      return;
    }
    RES.user = auth.user;
    document.getElementById("admin-user-pill").textContent = `${auth.user.full_name} (Admin)`;
  } catch {
    window.location.href = "/auth.html?next=/admin.html";
    return;
  }

  document.getElementById("admin-logout-btn").addEventListener("click", async () => {
    await RES.api("/api/auth/logout", { method: "POST" });
    RES.setToken("");
    window.location.href = "/auth.html";
  });

  document.querySelectorAll("#admin-nav button").forEach((btn) => {
    btn.addEventListener("click", () => loadAdminView(btn.dataset.view, btn.textContent.trim()));
  });

  await refreshReferenceLists();
  await loadAdminView("dashboard", "Dashboard Summary");
});

async function refreshReferenceLists() {
  const [c, b, d] = await Promise.all([
    RES.api("/api/categories"),
    RES.api("/api/brands"),
    RES.api("/api/admin/dealers"),
  ]);
  refCategories = c.categories || [];
  refBrands = b.brands || [];
  refDealers = d.dealers || [];
}

function openAdminModal(title, html) {
  document.getElementById("admin-modal-title").textContent = title;
  document.getElementById("admin-modal-body").innerHTML = html;
  document.getElementById("admin-modal").classList.add("open");
}

window.closeAdminModal = function () {
  document.getElementById("admin-modal").classList.remove("open");
};

// Read an uploaded JPG/PNG/WEBP image (max 5MB) as a Data URI
function readValidatedImageFile(fileInput) {
  return new Promise((resolve, reject) => {
    const file = fileInput?.files?.[0];
    if (!file) return resolve("");
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      return reject(new Error("Only JPG, PNG, or WEBP image files are allowed."));
    }
    if (file.size > 5 * 1024 * 1024) {
      return reject(new Error("Maximum allowed image size is 5MB."));
    }
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error("Could not read image file."));
    reader.readAsDataURL(file);
  });
}

async function loadAdminView(view, title) {
  currentAdminView = view;
  document.getElementById("admin-view-title").textContent = title || view;
  document.querySelectorAll("#admin-nav button").forEach((b) => b.classList.toggle("active", b.dataset.view === view));
  const box = document.getElementById("admin-content");
  box.innerHTML = `<div style="padding:36px;text-align:center;color:var(--ink-muted)">Loading ${RES.escapeHtml(title || view)}...</div>`;

  try {
    if (view === "dashboard") await renderDashboard(box);
    else if (view === "items") await renderItemsView(box);
    else if (view === "orders") await renderOrdersView(box);
    else if (view === "drivers") await renderDriversView(box);
    else if (view === "users") await renderUsersView(box);
    else if (view === "dealers") await renderDealersView(box);
    else if (view === "sales") await renderSalesView(box);
    else if (view === "coupons") await renderCouponsView(box);
    else if (view === "catalog") await renderCatalogSetupView(box);
    else if (view === "banners") await renderBannersView(box);
    else if (view === "tariff") await renderTariffView(box);
    else if (view === "reviews") await renderReviewsView(box);
    else if (view === "notifications") await renderNotificationsView(box);
    else if (view === "support") await renderSupportView(box);
  } catch (err) {
    RES.toast(err.message, "error");
    box.innerHTML = `<div class="empty-state"><h3>Error</h3><p>${RES.escapeHtml(err.message)}</p></div>`;
  }
}

/* ==================== 1. DASHBOARD SUMMARY ==================== */
async function renderDashboard(box) {
  const data = await RES.api("/api/admin/dashboard");
  document.getElementById("admin-status-line").textContent = `Rana Traders Operations • Active WAPDA Tariff: Rs. ${Number(data.tariff?.rate_per_unit || 48.5).toFixed(2)}/kWh`;

  const k = data.kpis;
  box.innerHTML = `
    <div class="kpi-grid">
      <div class="kpi-card"><div class="kpi-label">Total Revenue</div><div class="kpi-value" style="color:var(--brand)">${RES.formatPKR(k.total_revenue)}</div></div>
      <div class="kpi-card"><div class="kpi-label">Total Orders</div><div class="kpi-value">${k.total_orders}</div></div>
      <div class="kpi-card"><div class="kpi-label">Active Products</div><div class="kpi-value">${k.total_products}</div></div>
      <div class="kpi-card"><div class="kpi-label">Customers</div><div class="kpi-value">${k.total_customers}</div></div>
      <div class="kpi-card"><div class="kpi-label">Active Dealers</div><div class="kpi-value">${k.active_dealers}</div></div>
      <div class="kpi-card"><div class="kpi-label">Delivery Drivers</div><div class="kpi-value">${k.total_drivers}</div></div>
    </div>

    <div class="admin-card">
      <div class="admin-card-head"><h3>Order Breakdown by Status</h3></div>
      <div style="display:flex;gap:12px;flex-wrap:wrap">
        ${Object.entries(data.orders_by_status)
          .map(
            ([st, cnt]) => `
          <div style="flex:1;min-width:125px;background:var(--bg-soft);border:1px solid var(--border);border-radius:8px;padding:12px;text-align:center">
            <div>${RES.statusBadge(st)}</div>
            <div style="font-size:1.35rem;font-weight:800;margin-top:6px">${cnt}</div>
          </div>
        `
          )
          .join("")}
      </div>
    </div>

    <div style="display:grid;grid-template-columns:1.2fr 1fr;gap:20px" class="dash-split">
      <div class="admin-card">
        <div class="admin-card-head">
          <h3>Recent Orders</h3>
          <button type="button" class="btn btn-outline btn-sm" onclick="loadAdminView('orders', 'Orders & Dispatch')">Manage All</button>
        </div>
        <div class="table-scroll">
          <table class="data-table">
            <thead><tr><th>Order #</th><th>Customer</th><th>Total</th><th>Method</th><th>Status</th></tr></thead>
            <tbody>
              ${data.recent_orders
                .map(
                  (o) => `
                <tr>
                  <td><strong>${RES.escapeHtml(o.order_number)}</strong></td>
                  <td>${RES.escapeHtml(o.customer_name)}</td>
                  <td>${RES.formatPKR(o.total_amount)}</td>
                  <td>${RES.escapeHtml(o.payment_method || "COD")}</td>
                  <td>${RES.statusBadge(o.status)}</td>
                </tr>
              `
                )
                .join("")}
            </tbody>
          </table>
        </div>
      </div>

      <div class="admin-card">
        <div class="admin-card-head">
          <h3>Low Stock Alerts (&le; 5 Units)</h3>
          <button type="button" class="btn btn-soft btn-sm" onclick="loadAdminView('items', 'Items & Inventory Report')">Restock</button>
        </div>
        ${
          data.low_stock.length
            ? `<div class="table-scroll"><table class="data-table">
                <thead><tr><th>Code</th><th>Appliance</th><th>Stock</th></tr></thead>
                <tbody>
                  ${data.low_stock
                    .map(
                      (i) => `
                    <tr class="row-low-stock">
                      <td>${RES.escapeHtml(i.item_code)}</td>
                      <td><strong>${RES.escapeHtml(i.item_name)}</strong></td>
                      <td><strong style="color:var(--brand)">${i.stock_quantity}</strong></td>
                    </tr>
                  `
                    )
                    .join("")}
                </tbody>
              </table></div>`
            : `<p style="color:var(--green);font-weight:600">All appliances have healthy stock levels.</p>`
        }
      </div>
    </div>

    <div class="admin-card">
      <div class="admin-card-head"><h3>Top Selling Appliances</h3></div>
      <div class="table-scroll">
        <table class="data-table">
          <thead><tr><th>Appliance</th><th>Brand</th><th>Unit Price</th><th>Units Sold</th><th>Sales Revenue</th></tr></thead>
          <tbody>
            ${data.top_products
              .map(
                (p) => `
              <tr>
                <td><strong>${RES.escapeHtml(p.item_name)}</strong></td>
                <td>${RES.escapeHtml(p.brand_name)}</td>
                <td>${RES.formatPKR(p.price)}</td>
                <td><strong>${p.units_sold}</strong></td>
                <td><strong>${RES.formatPKR(p.sales_revenue)}</strong></td>
              </tr>
            `
              )
              .join("")}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

/* ==================== 2. ITEMS & INVENTORY REPORT ==================== */
async function renderItemsView(box, filters = {}) {
  const params = new URLSearchParams();
  if (filters.q) params.set("q", filters.q);
  if (filters.category_id) params.set("category_id", filters.category_id);
  if (filters.brand_id) params.set("brand_id", filters.brand_id);
  if (filters.stock_status) params.set("stock_status", filters.stock_status);

  const data = await RES.api(`/api/admin/items?${params.toString()}`);
  const s = data.summary;

  box.innerHTML = `
    <div class="kpi-grid">
      <div class="kpi-card"><div class="kpi-label">Total Items</div><div class="kpi-value">${s.total}</div></div>
      <div class="kpi-card"><div class="kpi-label">In Stock</div><div class="kpi-value" style="color:var(--green)">${s.in_stock}</div></div>
      <div class="kpi-card"><div class="kpi-label">Low Stock (&le;5)</div><div class="kpi-value" style="color:var(--amber)">${s.low_stock}</div></div>
      <div class="kpi-card"><div class="kpi-label">Out of Stock</div><div class="kpi-value" style="color:var(--brand)">${s.out_of_stock}</div></div>
    </div>

    <div class="admin-card">
      <div class="admin-card-head">
        <h2>Inventory &amp; Item Report</h2>
        <div class="no-print" style="display:flex;gap:8px;flex-wrap:wrap">
          <a href="/api/admin/items/export.csv" class="btn btn-outline btn-sm">Export CSV</a>
          <button type="button" class="btn btn-outline btn-sm" onclick="window.print()">Print / PDF Report</button>
          <button type="button" class="btn btn-primary btn-sm" onclick="openItemFormModal()">+ Add New Item</button>
        </div>
      </div>

      <div class="toolbar-row no-print">
        <input type="text" class="input" id="it-q" placeholder="Search name, code, brand..." value="${RES.escapeHtml(filters.q || "")}" />
        <select class="select" id="it-cat">
          <option value="">All Categories</option>
          ${refCategories.map((c) => `<option value="${c.category_id}" ${String(filters.category_id) === String(c.category_id) ? "selected" : ""}>${RES.escapeHtml(c.category_name)}</option>`).join("")}
        </select>
        <select class="select" id="it-brand">
          <option value="">All Brands</option>
          ${refBrands.map((b) => `<option value="${b.brand_id}" ${String(filters.brand_id) === String(b.brand_id) ? "selected" : ""}>${RES.escapeHtml(b.brand_name)}</option>`).join("")}
        </select>
        <select class="select" id="it-stock">
          <option value="">All Stock Status</option>
          <option value="in_stock" ${filters.stock_status === "in_stock" ? "selected" : ""}>In Stock</option>
          <option value="low_stock" ${filters.stock_status === "low_stock" ? "selected" : ""}>Low Stock (&le;5)</option>
          <option value="out_of_stock" ${filters.stock_status === "out_of_stock" ? "selected" : ""}>Out of Stock</option>
        </select>
        <button type="button" class="btn btn-dark btn-sm" id="it-filter-btn">Filter</button>
      </div>

      <div class="table-scroll">
        <table class="data-table">
          <thead><tr><th>Code</th><th>Appliance</th><th>Category</th><th>Brand</th><th>Price</th><th>Stock</th><th>Wattage</th><th>Status</th><th class="no-print">Actions</th></tr></thead>
          <tbody>
            ${
              data.items.length
                ? data.items
                    .map(
                      (i) => `
                  <tr class="${Number(i.stock_quantity) <= 5 ? "row-low-stock" : ""}">
                    <td><code>${RES.escapeHtml(i.item_code)}</code></td>
                    <td>
                      <div style="display:flex;align-items:center;gap:10px">
                        <img src="${RES.escapeHtml(i.image || "/images/prod-ac-white.png")}" alt="" style="width:38px;height:38px;object-fit:contain;border:1px solid var(--border);border-radius:5px;background:#fff" />
                        <div><strong>${RES.escapeHtml(i.item_name)}</strong><br><small style="color:var(--ink-muted)">${RES.escapeHtml(i.capacity || "")}</small></div>
                      </div>
                    </td>
                    <td>${RES.escapeHtml(i.category_name)}</td>
                    <td>${RES.escapeHtml(i.brand_name)}</td>
                    <td><strong>${RES.formatPKR(i.price)}</strong></td>
                    <td><strong style="color:${Number(i.stock_quantity) <= 5 ? "var(--brand)" : "inherit"}">${i.stock_quantity}</strong></td>
                    <td>${i.wattage ? `${i.wattage}W` : "—"}</td>
                    <td>${RES.statusBadge(i.status)}</td>
                    <td class="no-print" style="white-space:nowrap">
                      <button type="button" class="btn btn-outline btn-sm" onclick='openItemFormModal(${JSON.stringify(i).replace(/'/g, "&#39;")})'>Edit</button>
                      <button type="button" class="btn btn-soft btn-sm" onclick="deleteAdminItem(${i.item_id})">Delete</button>
                    </td>
                  </tr>
                `
                    )
                    .join("")
                : `<tr><td colspan="9" style="text-align:center;padding:24px;color:var(--ink-muted)">No Item Found matching your filters.</td></tr>`
            }
          </tbody>
        </table>
      </div>
    </div>
  `;

  document.getElementById("it-filter-btn").addEventListener("click", () => {
    renderItemsView(box, {
      q: document.getElementById("it-q").value.trim(),
      category_id: document.getElementById("it-cat").value,
      brand_id: document.getElementById("it-brand").value,
      stock_status: document.getElementById("it-stock").value,
    });
  });
}

window.openItemFormModal = function (item = null) {
  const isEdit = Boolean(item);
  openAdminModal(
    isEdit ? `Edit Item (${item.item_code})` : "Add New Appliance",
    `
    <form id="admin-item-form">
      <div class="form-group">
        <label>Appliance Name</label>
        <input type="text" class="input" id="f-item-name" required value="${RES.escapeHtml(item?.item_name || "")}" />
      </div>
      <div class="form-grid-2">
        <div class="form-group">
          <label>Category</label>
          <select class="select" id="f-item-cat" required>
            ${refCategories.map((c) => `<option value="${c.category_id}" ${item?.category_id === c.category_id ? "selected" : ""}>${RES.escapeHtml(c.category_name)}</option>`).join("")}
          </select>
        </div>
        <div class="form-group">
          <label>Brand</label>
          <select class="select" id="f-item-brand" required>
            ${refBrands.map((b) => `<option value="${b.brand_id}" ${item?.brand_id === b.brand_id ? "selected" : ""}>${RES.escapeHtml(b.brand_name)}</option>`).join("")}
          </select>
        </div>
      </div>
      <div class="form-grid-2">
        <div class="form-group">
          <label>Dealer / Supplier</label>
          <select class="select" id="f-item-dealer">
            <option value="">Direct / None</option>
            ${refDealers.map((d) => `<option value="${d.dealer_id}" ${item?.dealer_id === d.dealer_id ? "selected" : ""}>${RES.escapeHtml(d.dealer_name)} (${RES.escapeHtml(d.company_name)})</option>`).join("")}
          </select>
        </div>
        <div class="form-group">
          <label>Capacity / Size</label>
          <input type="text" class="input" id="f-item-cap" placeholder="e.g. 1.5 Ton, 16 Cu.Ft, 55 Inch" value="${RES.escapeHtml(item?.capacity || "")}" />
        </div>
      </div>
      <div class="form-grid-2">
        <div class="form-group">
          <label>Selling Price (PKR) ${isEdit ? "<small style='color:var(--brand)'>(Lowering triggers Price Alerts!)</small>" : ""}</label>
          <input type="number" class="input" id="f-item-price" required min="1" value="${item?.price || ""}" />
        </div>
        <div class="form-group">
          <label>Original / MRP Price (Optional)</label>
          <input type="number" class="input" id="f-item-orig" min="0" value="${item?.original_price || ""}" />
        </div>
      </div>
      <div class="form-grid-2">
        <div class="form-group">
          <label>Stock Quantity (0 = Out of Stock)</label>
          <input type="number" class="input" id="f-item-stock" required min="0" value="${item?.stock_quantity ?? 10}" />
        </div>
        <div class="form-group">
          <label>Wattage (for WAPDA Bill Estimator)</label>
          <input type="number" class="input" id="f-item-watt" placeholder="e.g. 1250" value="${item?.wattage || ""}" />
        </div>
      </div>
      <div class="form-grid-2">
        <div class="form-group">
          <label>Recommended Room / Family Size</label>
          <select class="select" id="f-item-room">
            ${["Small", "Medium", "Large"].map((r) => `<option value="${r}" ${item?.room_size === r ? "selected" : ""}>${r}</option>`).join("")}
          </select>
        </div>
        <div class="form-group">
          <label>Product Photo Preset</label>
          <select class="select" id="f-item-preset">
            ${STUDIO_IMAGE_PRESETS.map((p) => `<option value="${p.path}" ${item?.image === p.path ? "selected" : ""}>${p.label}</option>`).join("")}
          </select>
        </div>
      </div>
      <div class="form-group">
        <label>Or Upload Custom Image (JPG/PNG, max 5MB)</label>
        <input type="file" class="input" id="f-item-file" accept="image/png,image/jpeg,image/webp" />
      </div>
      <div class="form-group">
        <label>Description</label>
        <textarea class="textarea" id="f-item-desc">${RES.escapeHtml(item?.description || "")}</textarea>
      </div>
      <div class="form-group">
        <label style="display:flex;align-items:center;gap:8px;cursor:pointer">
          <input type="checkbox" id="f-item-feat" ${item?.is_featured ? "checked" : ""} /> Feature on Homepage
        </label>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:10px">
        <button type="button" class="btn btn-outline" onclick="closeAdminModal()">Cancel</button>
        <button type="submit" class="btn btn-primary">${isEdit ? "Save Changes" : "Add Item"}</button>
      </div>
    </form>
  `
  );

  document.getElementById("admin-item-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      const uploaded = await readValidatedImageFile(document.getElementById("f-item-file"));
      const preset = document.getElementById("f-item-preset").value;
      const body = {
        item_name: document.getElementById("f-item-name").value.trim(),
        category_id: Number(document.getElementById("f-item-cat").value),
        brand_id: Number(document.getElementById("f-item-brand").value),
        dealer_id: document.getElementById("f-item-dealer").value || null,
        capacity: document.getElementById("f-item-cap").value.trim(),
        price: Number(document.getElementById("f-item-price").value),
        original_price: document.getElementById("f-item-orig").value ? Number(document.getElementById("f-item-orig").value) : null,
        stock_quantity: Number(document.getElementById("f-item-stock").value),
        wattage: document.getElementById("f-item-watt").value ? Number(document.getElementById("f-item-watt").value) : null,
        room_size: document.getElementById("f-item-room").value,
        description: document.getElementById("f-item-desc").value.trim(),
        is_featured: document.getElementById("f-item-feat").checked,
        images: uploaded ? [uploaded] : [preset],
      };

      const res = isEdit
        ? await RES.api(`/api/admin/items/${item.item_id}`, { method: "PUT", body })
        : await RES.api("/api/admin/items", { method: "POST", body });
      RES.toast(res.message, "success");
      closeAdminModal();
      await renderItemsView(document.getElementById("admin-content"));
    } catch (err) {
      RES.toast(err.message, "error");
    }
  });
};

window.deleteAdminItem = async function (itemId) {
  const ok = await RES.confirmDialog("Remove Product?", "This appliance will be hidden from the store catalog while keeping past customer orders intact.", "Remove Item");
  if (!ok) return;
  try {
    const res = await RES.api(`/api/admin/items/${itemId}`, { method: "DELETE" });
    RES.toast(res.message, "success");
    await renderItemsView(document.getElementById("admin-content"));
  } catch (err) {
    RES.toast(err.message, "error");
  }
};

/* ==================== 3. ORDERS & DISPATCH ==================== */
async function renderOrdersView(box, statusFilter = "") {
  const [ordRes, drvRes] = await Promise.all([
    RES.api(`/api/admin/orders${statusFilter ? `?status=${encodeURIComponent(statusFilter)}` : ""}`),
    RES.api("/api/admin/drivers"),
  ]);
  const availDrivers = (drvRes.drivers || []).filter((d) => d.status === "Available");

  box.innerHTML = `
    <div class="admin-card">
      <div class="admin-card-head">
        <h2>Customer Orders &amp; Driver Dispatch</h2>
        <select class="select" style="width:auto" onchange="renderOrdersView(document.getElementById('admin-content'), this.value)">
          <option value="">All Statuses</option>
          ${["Pending", "Processing", "Shipped", "Out for Delivery", "Delivered", "Cancelled"]
            .map((s) => `<option value="${s}" ${statusFilter === s ? "selected" : ""}>${s}</option>`)
            .join("")}
        </select>
      </div>
      <div class="table-scroll">
        <table class="data-table">
          <thead><tr><th>Order #</th><th>Customer</th><th>Date</th><th>Total</th><th>Payment</th><th>Status</th><th>Assigned Driver</th><th>Actions</th></tr></thead>
          <tbody>
            ${ordRes.orders
              .map(
                (o) => `
              <tr>
                <td><strong>${RES.escapeHtml(o.order_number)}</strong></td>
                <td>${RES.escapeHtml(o.customer_name)}<br><small style="color:var(--ink-muted)">${RES.escapeHtml(o.city || "")}</small></td>
                <td>${RES.escapeHtml((o.created_at || "").slice(0, 10))}</td>
                <td><strong>${RES.formatPKR(o.total_amount)}</strong></td>
                <td>${RES.escapeHtml(o.payment_method || "COD")}<br>${RES.statusBadge(o.payment_status || "Pending")}</td>
                <td>
                  <select class="select" style="padding:5px 8px;font-size:0.8rem" onchange="updateOrderStatus(${o.order_id}, this.value)">
                    ${["Pending", "Processing", "Shipped", "Out for Delivery", "Delivered", "Cancelled"]
                      .map((st) => `<option value="${st}" ${o.status === st ? "selected" : ""}>${st}</option>`)
                      .join("")}
                  </select>
                </td>
                <td>${o.driver_name ? `<span class="badge badge-blue">${RES.escapeHtml(o.driver_name)}</span>` : `<span style="color:var(--ink-muted)">Unassigned</span>`}</td>
                <td>
                  ${
                    o.status !== "Delivered" && o.status !== "Cancelled"
                      ? `<button type="button" class="btn btn-outline btn-sm" onclick='openAssignDriverModal(${o.order_id}, "${RES.escapeHtml(o.order_number)}", ${JSON.stringify(availDrivers).replace(/'/g, "&#39;")})'>Assign Driver</button>`
                      : "—"
                  }
                </td>
              </tr>
            `
              )
              .join("")}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

window.updateOrderStatus = async function (orderId, status) {
  try {
    const res = await RES.api(`/api/admin/orders/${orderId}/status`, { method: "PUT", body: { status } });
    RES.toast(res.message, "success");
    await renderOrdersView(document.getElementById("admin-content"));
  } catch (err) {
    RES.toast(err.message, "error");
  }
};

window.openAssignDriverModal = function (orderId, orderNum, availDrivers) {
  if (!availDrivers.length) {
    RES.toast("No available drivers at this time. Mark a driver Available or add a new driver.", "error");
    return;
  }
  openAdminModal(
    `Assign Delivery Driver — ${orderNum}`,
    `
    <form id="assign-driver-form">
      <div class="form-group">
        <label>Select Available Driver</label>
        <select class="select" id="assign-driver-sel" required>
          ${availDrivers.map((d) => `<option value="${d.driver_id}">${RES.escapeHtml(d.full_name)} — ${RES.escapeHtml(d.city)} (${RES.escapeHtml(d.vehicle_number)})</option>`).join("")}
        </select>
      </div>
      <p style="font-size:0.84rem;color:var(--ink-muted)">Assigning a driver automatically updates the order status to <strong>Out for Delivery</strong> and sends a delivery alert to the customer.</p>
      <div style="display:flex;justify-content:flex-end;gap:10px">
        <button type="button" class="btn btn-outline" onclick="closeAdminModal()">Cancel</button>
        <button type="submit" class="btn btn-primary">Assign &amp; Dispatch</button>
      </div>
    </form>
  `
  );
  document.getElementById("assign-driver-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      const res = await RES.api(`/api/admin/orders/${orderId}/assign-driver`, {
        method: "POST",
        body: { driver_id: Number(document.getElementById("assign-driver-sel").value) },
      });
      RES.toast(res.message, "success");
      closeAdminModal();
      await renderOrdersView(document.getElementById("admin-content"));
    } catch (err) {
      RES.toast(err.message, "error");
    }
  });
};

/* ==================== 4. DELIVERY DRIVERS ==================== */
async function renderDriversView(box) {
  const res = await RES.api("/api/admin/drivers");
  box.innerHTML = `
    <div class="admin-card">
      <div class="admin-card-head">
        <h2>Delivery Drivers &amp; Fleet Status</h2>
        <button type="button" class="btn btn-primary btn-sm" onclick="openDriverModal()">+ Add Driver</button>
      </div>
      <div class="table-scroll">
        <table class="data-table">
          <thead><tr><th>Name</th><th>Phone</th><th>CNIC</th><th>Vehicle</th><th>City</th><th>Status</th><th>Active Order</th><th>Actions</th></tr></thead>
          <tbody>
            ${res.drivers
              .map(
                (d) => `
              <tr>
                <td><strong>${RES.escapeHtml(d.full_name)}</strong></td>
                <td>${RES.escapeHtml(d.phone)}</td>
                <td>${RES.escapeHtml(d.cnic)}</td>
                <td><code>${RES.escapeHtml(d.vehicle_number)}</code></td>
                <td>${RES.escapeHtml(d.city)}</td>
                <td>${RES.statusBadge(d.status)}</td>
                <td>${d.active_assignment ? `<strong>${RES.escapeHtml(d.active_assignment.order_number)}</strong>` : "—"}</td>
                <td style="white-space:nowrap">
                  ${d.active_assignment ? `<button type="button" class="btn btn-primary btn-sm" onclick="confirmDriverDelivery(${d.driver_id})">Confirm Delivered</button>` : ""}
                  <button type="button" class="btn btn-outline btn-sm" onclick='openDriverModal(${JSON.stringify(d).replace(/'/g, "&#39;")})'>Edit</button>
                  <button type="button" class="btn btn-soft btn-sm" onclick="deleteDriver(${d.driver_id})">Delete</button>
                </td>
              </tr>
            `
              )
              .join("")}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

window.openDriverModal = function (dr = null) {
  const isEdit = Boolean(dr);
  openAdminModal(
    isEdit ? "Update Driver" : "Add Delivery Driver",
    `
    <form id="driver-form">
      <div class="form-grid-2">
        <div class="form-group"><label>Full Name</label><input class="input" id="dr-name" required value="${RES.escapeHtml(dr?.full_name || "")}" /></div>
        <div class="form-group"><label>Phone</label><input class="input" id="dr-phone" required value="${RES.escapeHtml(dr?.phone || "")}" /></div>
      </div>
      <div class="form-grid-2">
        <div class="form-group"><label>CNIC</label><input class="input" id="dr-cnic" required ${isEdit ? "disabled" : ""} value="${RES.escapeHtml(dr?.cnic || "")}" placeholder="38102-XXXXXXX-X" /></div>
        <div class="form-group"><label>Vehicle Number</label><input class="input" id="dr-veh" required value="${RES.escapeHtml(dr?.vehicle_number || "")}" placeholder="ICT-1234" /></div>
      </div>
      <div class="form-grid-2">
        <div class="form-group"><label>City</label><input class="input" id="dr-city" required value="${RES.escapeHtml(dr?.city || "")}" /></div>
        <div class="form-group"><label>Availability Status</label>
          <select class="select" id="dr-status">
            ${["Available", "On Delivery", "Off Duty"].map((s) => `<option value="${s}" ${dr?.status === s ? "selected" : ""}>${s}</option>`).join("")}
          </select>
        </div>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:10px">
        <button type="button" class="btn btn-outline" onclick="closeAdminModal()">Cancel</button>
        <button type="submit" class="btn btn-primary">${isEdit ? "Save Changes" : "Add Driver"}</button>
      </div>
    </form>
  `
  );
  document.getElementById("driver-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      const body = {
        full_name: document.getElementById("dr-name").value.trim(),
        phone: document.getElementById("dr-phone").value.trim(),
        cnic: document.getElementById("dr-cnic").value.trim(),
        vehicle_number: document.getElementById("dr-veh").value.trim(),
        city: document.getElementById("dr-city").value.trim(),
        status: document.getElementById("dr-status").value,
      };
      const res = isEdit
        ? await RES.api(`/api/admin/drivers/${dr.driver_id}`, { method: "PUT", body })
        : await RES.api("/api/admin/drivers", { method: "POST", body });
      RES.toast(res.message, "success");
      closeAdminModal();
      await renderDriversView(document.getElementById("admin-content"));
    } catch (err) {
      RES.toast(err.message, "error");
    }
  });
};

window.confirmDriverDelivery = async function (driverId) {
  try {
    const res = await RES.api(`/api/admin/drivers/${driverId}/confirm-delivery`, { method: "POST" });
    RES.toast(res.message, "success");
    await renderDriversView(document.getElementById("admin-content"));
  } catch (err) {
    RES.toast(err.message, "error");
  }
};

window.deleteDriver = async function (driverId) {
  const ok = await RES.confirmDialog("Delete Driver?", "Permanently remove this delivery driver from the system?", "Delete");
  if (!ok) return;
  try {
    const res = await RES.api(`/api/admin/drivers/${driverId}`, { method: "DELETE" });
    RES.toast(res.message, "success");
    await renderDriversView(document.getElementById("admin-content"));
  } catch (err) {
    RES.toast(err.message, "error");
  }
};

/* ==================== 5. USER MANAGEMENT ==================== */
async function renderUsersView(box, q = "") {
  const res = await RES.api(`/api/admin/users${q ? `?q=${encodeURIComponent(q)}` : ""}`);
  box.innerHTML = `
    <div class="admin-card">
      <div class="admin-card-head">
        <h2>Registered Users &amp; Roles</h2>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <input type="text" class="input" id="usr-q" placeholder="Search name, email, phone..." value="${RES.escapeHtml(q)}" style="width:220px" />
          <button type="button" class="btn btn-dark btn-sm" onclick="renderUsersView(document.getElementById('admin-content'), document.getElementById('usr-q').value.trim())">Search</button>
          <button type="button" class="btn btn-primary btn-sm" onclick="openUserModal()">+ Add User</button>
        </div>
      </div>
      <div class="table-scroll">
        <table class="data-table">
          <thead><tr><th>Name</th><th>Username</th><th>Email</th><th>Phone</th><th>Role</th><th>Points</th><th>Status</th><th>Actions</th></tr></thead>
          <tbody>
            ${res.users
              .map(
                (u) => `
              <tr>
                <td><strong>${RES.escapeHtml(u.full_name)}</strong></td>
                <td>@${RES.escapeHtml(u.username)}</td>
                <td>${RES.escapeHtml(u.email)}</td>
                <td>${RES.escapeHtml(u.phone)}</td>
                <td><span class="badge ${u.role === "Admin" ? "badge-blue" : "badge-gray"}">${RES.escapeHtml(u.role)}</span></td>
                <td>${u.loyalty_points}</td>
                <td>${RES.statusBadge(u.status)}</td>
                <td style="white-space:nowrap">
                  <button type="button" class="btn btn-outline btn-sm" onclick='openUserModal(${JSON.stringify(u).replace(/'/g, "&#39;")})'>Edit</button>
                  <button type="button" class="btn btn-soft btn-sm" onclick="toggleBlockUser(${u.user_id}, '${u.status}')">${u.status === "Active" ? "Block" : "Unblock"}</button>
                  <button type="button" class="btn btn-ghost btn-sm" style="color:var(--brand)" onclick="deleteAdminUser(${u.user_id})">Delete</button>
                </td>
              </tr>
            `
              )
              .join("")}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

window.openUserModal = function (u = null) {
  const isEdit = Boolean(u);
  openAdminModal(
    isEdit ? "Update User" : "Add New User",
    `
    <form id="admin-user-form">
      <div class="form-grid-2">
        <div class="form-group"><label>Full Name</label><input class="input" id="u-name" required value="${RES.escapeHtml(u?.full_name || "")}" /></div>
        <div class="form-group"><label>Username</label><input class="input" id="u-user" required ${isEdit ? "disabled" : ""} value="${RES.escapeHtml(u?.username || "")}" /></div>
      </div>
      <div class="form-grid-2">
        <div class="form-group"><label>Email</label><input type="email" class="input" id="u-email" required value="${RES.escapeHtml(u?.email || "")}" /></div>
        <div class="form-group"><label>Phone</label><input class="input" id="u-phone" required value="${RES.escapeHtml(u?.phone || "")}" /></div>
      </div>
      <div class="form-grid-2">
        <div class="form-group"><label>Role</label>
          <select class="select" id="u-role">
            <option value="Customer" ${u?.role === "Customer" ? "selected" : ""}>Customer</option>
            <option value="Admin" ${u?.role === "Admin" ? "selected" : ""}>Admin</option>
          </select>
        </div>
        ${!isEdit ? `<div class="form-group"><label>Password</label><input type="password" class="input" id="u-pw" required minlength="6" /></div>` : `<div class="form-group"><label>Address</label><input class="input" id="u-addr" value="${RES.escapeHtml(u?.address || "")}" /></div>`}
      </div>
      <div style="display:flex;justify-content:flex-end;gap:10px">
        <button type="button" class="btn btn-outline" onclick="closeAdminModal()">Cancel</button>
        <button type="submit" class="btn btn-primary">${isEdit ? "Save User" : "Create User"}</button>
      </div>
    </form>
  `
  );
  document.getElementById("admin-user-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      const body = {
        full_name: document.getElementById("u-name").value.trim(),
        username: document.getElementById("u-user").value.trim(),
        email: document.getElementById("u-email").value.trim(),
        phone: document.getElementById("u-phone").value.trim(),
        role: document.getElementById("u-role").value,
      };
      if (!isEdit) body.password = document.getElementById("u-pw").value;
      else body.address = document.getElementById("u-addr").value.trim();

      const res = isEdit
        ? await RES.api(`/api/admin/users/${u.user_id}`, { method: "PUT", body })
        : await RES.api("/api/admin/users", { method: "POST", body });
      RES.toast(res.message, "success");
      closeAdminModal();
      await renderUsersView(document.getElementById("admin-content"));
    } catch (err) {
      RES.toast(err.message, "error");
    }
  });
};

window.toggleBlockUser = async function (userId, currentStatus) {
  const action = currentStatus === "Active" ? "Block" : "Unblock";
  const ok = await RES.confirmDialog(`${action} Account?`, `Are you sure you want to ${action.toLowerCase()} this user account?`, action);
  if (!ok) return;
  try {
    const res = await RES.api(`/api/admin/users/${userId}/toggle-block`, { method: "POST" });
    RES.toast(res.message, "success");
    await renderUsersView(document.getElementById("admin-content"));
  } catch (err) {
    RES.toast(err.message, "error");
  }
};

window.deleteAdminUser = async function (userId) {
  const ok = await RES.confirmDialog("Delete User?", "Permanently remove this user account?", "Delete");
  if (!ok) return;
  try {
    const res = await RES.api(`/api/admin/users/${userId}`, { method: "DELETE" });
    RES.toast(res.message, "success");
    await renderUsersView(document.getElementById("admin-content"));
  } catch (err) {
    RES.toast(err.message, "error");
  }
};

/* ==================== 6. DEALER MANAGEMENT ==================== */
async function renderDealersView(box) {
  const res = await RES.api("/api/admin/dealers");
  refDealers = res.dealers || [];
  box.innerHTML = `
    <div class="admin-card">
      <div class="admin-card-head">
        <h2>Authorized Dealers &amp; Suppliers</h2>
        <button type="button" class="btn btn-primary btn-sm" onclick="openDealerModal()">+ Add Dealer</button>
      </div>
      <div class="table-scroll">
        <table class="data-table">
          <thead><tr><th>Dealer Name</th><th>Company</th><th>Contact</th><th>City</th><th>Linked Brands</th><th>Status</th><th>Actions</th></tr></thead>
          <tbody>
            ${refDealers
              .map(
                (d) => `
              <tr>
                <td><strong>${RES.escapeHtml(d.dealer_name)}</strong></td>
                <td>${RES.escapeHtml(d.company_name)}</td>
                <td>${RES.escapeHtml(d.phone)}<br><small style="color:var(--ink-muted)">${RES.escapeHtml(d.email)}</small></td>
                <td>${RES.escapeHtml(d.city)}</td>
                <td>${(d.brands || []).map((b) => `<span class="badge badge-gray" style="margin:2px">${RES.escapeHtml(b.brand_name)}</span>`).join("") || "—"}</td>
                <td>${RES.statusBadge(d.status)}</td>
                <td style="white-space:nowrap">
                  <button type="button" class="btn btn-outline btn-sm" onclick='openDealerModal(${JSON.stringify(d).replace(/'/g, "&#39;")})'>Edit</button>
                  <button type="button" class="btn btn-soft btn-sm" onclick="toggleDealerStatus(${d.dealer_id})">${d.status === "Active" ? "Deactivate" : "Activate"}</button>
                  <button type="button" class="btn btn-ghost btn-sm" style="color:var(--brand)" onclick="deleteDealer(${d.dealer_id})">Delete</button>
                </td>
              </tr>
            `
              )
              .join("")}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

window.openDealerModal = function (d = null) {
  const isEdit = Boolean(d);
  const linkedIds = (d?.brands || []).map((b) => b.brand_id);
  openAdminModal(
    isEdit ? "Update Dealer" : "Add Authorized Dealer",
    `
    <form id="dealer-form">
      <div class="form-grid-2">
        <div class="form-group"><label>Dealer Name</label><input class="input" id="dl-name" required value="${RES.escapeHtml(d?.dealer_name || "")}" /></div>
        <div class="form-group"><label>Company Name</label><input class="input" id="dl-comp" required value="${RES.escapeHtml(d?.company_name || "")}" /></div>
      </div>
      <div class="form-grid-2">
        <div class="form-group"><label>Phone</label><input class="input" id="dl-phone" required value="${RES.escapeHtml(d?.phone || "")}" /></div>
        <div class="form-group"><label>Email</label><input type="email" class="input" id="dl-email" required value="${RES.escapeHtml(d?.email || "")}" /></div>
      </div>
      <div class="form-grid-2">
        <div class="form-group"><label>City</label><input class="input" id="dl-city" required value="${RES.escapeHtml(d?.city || "")}" /></div>
        <div class="form-group"><label>Address</label><input class="input" id="dl-addr" required value="${RES.escapeHtml(d?.address || "")}" /></div>
      </div>
      <div class="form-group">
        <label>Link Brands Supplied by this Dealer</label>
        <div style="display:flex;gap:10px;flex-wrap:wrap">
          ${refBrands.map((b) => `<label style="display:inline-flex;align-items:center;gap:5px;font-weight:500"><input type="checkbox" class="dl-brand-cb" value="${b.brand_id}" ${linkedIds.includes(b.brand_id) ? "checked" : ""} /> ${RES.escapeHtml(b.brand_name)}</label>`).join("")}
        </div>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:10px">
        <button type="button" class="btn btn-outline" onclick="closeAdminModal()">Cancel</button>
        <button type="submit" class="btn btn-primary">${isEdit ? "Save Dealer" : "Add Dealer"}</button>
      </div>
    </form>
  `
  );
  document.getElementById("dealer-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const brand_ids = Array.from(document.querySelectorAll(".dl-brand-cb:checked")).map((cb) => Number(cb.value));
    const body = {
      dealer_name: document.getElementById("dl-name").value.trim(),
      company_name: document.getElementById("dl-comp").value.trim(),
      phone: document.getElementById("dl-phone").value.trim(),
      email: document.getElementById("dl-email").value.trim(),
      city: document.getElementById("dl-city").value.trim(),
      address: document.getElementById("dl-addr").value.trim(),
      brand_ids,
    };
    try {
      const res = isEdit
        ? await RES.api(`/api/admin/dealers/${d.dealer_id}`, { method: "PUT", body })
        : await RES.api("/api/admin/dealers", { method: "POST", body });
      RES.toast(res.message, "success");
      closeAdminModal();
      await renderDealersView(document.getElementById("admin-content"));
    } catch (err) {
      RES.toast(err.message, "error");
    }
  });
};

window.toggleDealerStatus = async function (id) {
  const res = await RES.api(`/api/admin/dealers/${id}/toggle-status`, { method: "POST" });
  RES.toast(res.message, "success");
  await renderDealersView(document.getElementById("admin-content"));
};

window.deleteDealer = async function (id) {
  const ok = await RES.confirmDialog("Delete Dealer?", "Remove this dealer from the directory?", "Delete");
  if (!ok) return;
  await RES.api(`/api/admin/dealers/${id}`, { method: "DELETE" });
  RES.toast("Dealer removed.", "info");
  await renderDealersView(document.getElementById("admin-content"));
};

/* ==================== 7. SALES ANALYTICS & REPORTS ==================== */
async function renderSalesView(box, period = "all") {
  const res = await RES.api(`/api/admin/sales/report?period=${encodeURIComponent(period)}`);
  const maxRev = Math.max(1, ...(res.by_category || []).map((c) => Number(c.revenue)));

  box.innerHTML = `
    <div class="admin-card">
      <div class="admin-card-head">
        <h2>Sales Performance Report (${period.toUpperCase()})</h2>
        <div class="no-print" style="display:flex;gap:8px;flex-wrap:wrap">
          <select class="select" style="width:auto" onchange="renderSalesView(document.getElementById('admin-content'), this.value)">
            ${[
              ["all", "All Time"],
              ["daily", "Today (Daily)"],
              ["weekly", "Last 7 Days (Weekly)"],
              ["monthly", "Last 30 Days (Monthly)"],
              ["yearly", "Last 12 Months (Yearly)"],
            ]
              .map(([v, l]) => `<option value="${v}" ${period === v ? "selected" : ""}>${l}</option>`)
              .join("")}
          </select>
          <button type="button" class="btn btn-dark btn-sm" onclick="window.print()">Export PDF / Print Report</button>
        </div>
      </div>

      <div class="kpi-grid">
        <div class="kpi-card"><div class="kpi-label">Filtered Revenue</div><div class="kpi-value" style="color:var(--brand)">${RES.formatPKR(res.total_revenue)}</div></div>
        <div class="kpi-card"><div class="kpi-label">Total Units Sold</div><div class="kpi-value">${res.total_units}</div></div>
      </div>

      <h3 style="margin:0 0 12px">Revenue Breakdown by Category</h3>
      ${
        res.by_category.length
          ? res.by_category
              .map((c) => {
                const pct = Math.round((Number(c.revenue) / maxRev) * 100);
                return `
                <div class="bar-row">
                  <div class="bar-label-line">
                    <span>${RES.escapeHtml(c.category_name)} (${c.units_sold} sold)</span>
                    <span>${RES.formatPKR(c.revenue)}</span>
                  </div>
                  <div class="bar-track"><div class="bar-fill" style="width:${pct}%"></div></div>
                </div>
              `;
              })
              .join("")
          : `<p style="color:var(--ink-muted)">No sales recorded for this period yet.</p>`
      }

      <h3 style="margin:24px 0 12px">Product Sales Table</h3>
      <div class="table-scroll">
        <table class="data-table">
          <thead><tr><th>Code</th><th>Appliance</th><th>Brand</th><th>Category</th><th>Units Sold</th><th>Revenue</th></tr></thead>
          <tbody>
            ${
              res.by_product.length
                ? res.by_product
                    .map(
                      (p) => `
                  <tr>
                    <td><code>${RES.escapeHtml(p.item_code)}</code></td>
                    <td><strong>${RES.escapeHtml(p.item_name)}</strong></td>
                    <td>${RES.escapeHtml(p.brand_name)}</td>
                    <td>${RES.escapeHtml(p.category_name)}</td>
                    <td><strong>${p.units_sold}</strong></td>
                    <td><strong>${RES.formatPKR(p.revenue)}</strong></td>
                  </tr>
                `
                    )
                    .join("")
                : `<tr><td colspan="6" style="text-align:center;color:var(--ink-muted)">No sales data available.</td></tr>`
            }
          </tbody>
        </table>
      </div>
    </div>
  `;
}

/* ==================== 8. COUPONS ==================== */
async function renderCouponsView(box) {
  const res = await RES.api("/api/admin/coupons");
  box.innerHTML = `
    <div class="admin-card">
      <div class="admin-card-head">
        <h2>Discount Coupons</h2>
        <button type="button" class="btn btn-primary btn-sm" onclick="openCouponModal()">+ Create Coupon</button>
      </div>
      <div class="table-scroll">
        <table class="data-table">
          <thead><tr><th>Code</th><th>Discount</th><th>Min Order</th><th>Expiry</th><th>Usage</th><th>Status</th><th>Actions</th></tr></thead>
          <tbody>
            ${res.coupons
              .map(
                (c) => `
              <tr>
                <td><strong>${RES.escapeHtml(c.code)}</strong></td>
                <td>${Number(c.discount_percent)}% OFF</td>
                <td>${RES.formatPKR(c.minimum_order_amount)}</td>
                <td>${RES.escapeHtml(c.expiry_date)}</td>
                <td>${c.usage_count} / ${c.usage_limit}</td>
                <td>${RES.statusBadge(c.status)}</td>
                <td>
                  <button type="button" class="btn btn-outline btn-sm" onclick='openCouponModal(${JSON.stringify(c).replace(/'/g, "&#39;")})'>Edit</button>
                  <button type="button" class="btn btn-soft btn-sm" onclick="deleteCoupon(${c.coupon_id})">Delete</button>
                </td>
              </tr>
            `
              )
              .join("")}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

window.openCouponModal = function (c = null) {
  const isEdit = Boolean(c);
  openAdminModal(
    isEdit ? `Edit Coupon ${c.code}` : "Create Discount Coupon",
    `
    <form id="coupon-form">
      <div class="form-grid-2">
        <div class="form-group"><label>Coupon Code</label><input class="input" id="cp-code" required ${isEdit ? "disabled" : ""} value="${RES.escapeHtml(c?.code || "")}" placeholder="e.g. EID20" /></div>
        <div class="form-group"><label>Discount (%)</label><input type="number" class="input" id="cp-pct" required min="1" max="80" value="${c?.discount_percent || 10}" /></div>
      </div>
      <div class="form-grid-2">
        <div class="form-group"><label>Min Order Amount (PKR)</label><input type="number" class="input" id="cp-min" min="0" value="${c?.minimum_order_amount || 10000}" /></div>
        <div class="form-group"><label>Usage Limit</label><input type="number" class="input" id="cp-lim" required min="1" value="${c?.usage_limit || 100}" /></div>
      </div>
      <div class="form-grid-2">
        <div class="form-group"><label>Expiry Date</label><input type="date" class="input" id="cp-exp" required value="${RES.escapeHtml(c?.expiry_date || "2027-12-31")}" /></div>
        <div class="form-group"><label>Status</label><select class="select" id="cp-st"><option value="Active" ${c?.status === "Active" ? "selected" : ""}>Active</option><option value="Inactive" ${c?.status === "Inactive" ? "selected" : ""}>Inactive</option></select></div>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:10px">
        <button type="button" class="btn btn-outline" onclick="closeAdminModal()">Cancel</button>
        <button type="submit" class="btn btn-primary">${isEdit ? "Save Coupon" : "Create Coupon"}</button>
      </div>
    </form>
  `
  );
  document.getElementById("coupon-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const body = {
      code: document.getElementById("cp-code").value.trim(),
      discount_percent: Number(document.getElementById("cp-pct").value),
      minimum_order_amount: Number(document.getElementById("cp-min").value),
      usage_limit: Number(document.getElementById("cp-lim").value),
      expiry_date: document.getElementById("cp-exp").value,
      status: document.getElementById("cp-st").value,
    };
    try {
      const res = isEdit
        ? await RES.api(`/api/admin/coupons/${c.coupon_id}`, { method: "PUT", body })
        : await RES.api("/api/admin/coupons", { method: "POST", body });
      RES.toast(res.message, "success");
      closeAdminModal();
      await renderCouponsView(document.getElementById("admin-content"));
    } catch (err) {
      RES.toast(err.message, "error");
    }
  });
};

window.deleteCoupon = async function (id) {
  const ok = await RES.confirmDialog("Delete Coupon?", "Permanently remove this coupon code?", "Delete");
  if (!ok) return;
  await RES.api(`/api/admin/coupons/${id}`, { method: "DELETE" });
  RES.toast("Coupon deleted.", "info");
  await renderCouponsView(document.getElementById("admin-content"));
};

/* ==================== 9. CATEGORIES & BRANDS ==================== */
async function renderCatalogSetupView(box) {
  await refreshReferenceLists();
  box.innerHTML = `
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:20px" class="form-grid-2">
      <div class="admin-card">
        <div class="admin-card-head">
          <h3>Product Categories</h3>
          <button type="button" class="btn btn-primary btn-sm" onclick="addCategoryPrompt()">+ Add Category</button>
        </div>
        <table class="data-table">
          <thead><tr><th>Category</th><th>Items</th><th>Action</th></tr></thead>
          <tbody>
            ${refCategories
              .map(
                (c) => `
              <tr>
                <td><strong>${RES.escapeHtml(c.category_name)}</strong></td>
                <td>${c.product_count}</td>
                <td><button type="button" class="btn btn-soft btn-sm" onclick="deleteCategory(${c.category_id})">Delete</button></td>
              </tr>
            `
              )
              .join("")}
          </tbody>
        </table>
      </div>

      <div class="admin-card">
        <div class="admin-card-head">
          <h3>Authorized Brands</h3>
          <button type="button" class="btn btn-primary btn-sm" onclick="addBrandPrompt()">+ Add Brand</button>
        </div>
        <table class="data-table">
          <thead><tr><th>Brand</th><th>Items</th><th>Action</th></tr></thead>
          <tbody>
            ${refBrands
              .map(
                (b) => `
              <tr>
                <td><strong>${RES.escapeHtml(b.brand_name)}</strong></td>
                <td>${b.product_count}</td>
                <td><button type="button" class="btn btn-soft btn-sm" onclick="deleteBrand(${b.brand_id})">Delete</button></td>
              </tr>
            `
              )
              .join("")}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

window.addCategoryPrompt = function () {
  openAdminModal(
    "Add Product Category",
    `<form id="cat-add-form">
      <div class="form-group"><label>Category Name</label><input class="input" id="nc-name" required placeholder="e.g. Water Dispensers" /></div>
      <div class="form-group"><label>Short Description</label><input class="input" id="nc-desc" /></div>
      <button type="submit" class="btn btn-primary">Save Category</button>
    </form>`
  );
  document.getElementById("cat-add-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      const res = await RES.api("/api/admin/categories", {
        method: "POST",
        body: { category_name: document.getElementById("nc-name").value.trim(), description: document.getElementById("nc-desc").value.trim() },
      });
      RES.toast(res.message, "success");
      closeAdminModal();
      await renderCatalogSetupView(document.getElementById("admin-content"));
    } catch (err) {
      RES.toast(err.message, "error");
    }
  });
};

window.deleteCategory = async function (id) {
  try {
    const res = await RES.api(`/api/admin/categories/${id}`, { method: "DELETE" });
    RES.toast(res.message, "success");
    await renderCatalogSetupView(document.getElementById("admin-content"));
  } catch (err) {
    RES.toast(err.message, "error");
  }
};

window.addBrandPrompt = function () {
  openAdminModal(
    "Add Authorized Brand",
    `<form id="br-add-form">
      <div class="form-group"><label>Brand Name</label><input class="input" id="nb-name" required placeholder="e.g. PEL" /></div>
      <div class="form-group"><label>Description</label><input class="input" id="nb-desc" /></div>
      <button type="submit" class="btn btn-primary">Save Brand</button>
    </form>`
  );
  document.getElementById("br-add-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      const res = await RES.api("/api/admin/brands", {
        method: "POST",
        body: { brand_name: document.getElementById("nb-name").value.trim(), description: document.getElementById("nb-desc").value.trim() },
      });
      RES.toast(res.message, "success");
      closeAdminModal();
      await renderCatalogSetupView(document.getElementById("admin-content"));
    } catch (err) {
      RES.toast(err.message, "error");
    }
  });
};

window.deleteBrand = async function (id) {
  try {
    const res = await RES.api(`/api/admin/brands/${id}`, { method: "DELETE" });
    RES.toast(res.message, "success");
    await renderCatalogSetupView(document.getElementById("admin-content"));
  } catch (err) {
    RES.toast(err.message, "error");
  }
};

/* ==================== 10. BANNERS ==================== */
async function renderBannersView(box) {
  const res = await RES.api("/api/admin/banners");
  box.innerHTML = `
    <div class="admin-card">
      <div class="admin-card-head">
        <h2>Homepage Promotional Banners</h2>
        <button type="button" class="btn btn-primary btn-sm" onclick="openBannerModal()">+ Upload Banner</button>
      </div>
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:16px">
        ${res.banners
          .map(
            (b) => `
          <div style="border:1px solid var(--border);border-radius:10px;overflow:hidden;background:var(--surface)">
            <img src="${RES.escapeHtml(b.image_path)}" alt="" style="width:100%;height:140px;object-fit:cover" />
            <div style="padding:14px">
              <div style="font-size:0.72rem;font-weight:700;color:var(--brand)">${RES.escapeHtml(b.badge_text)}</div>
              <strong>${RES.escapeHtml(b.title)}</strong>
              <p style="font-size:0.82rem;color:var(--ink-muted);margin:4px 0 12px">${RES.escapeHtml(b.subtitle)}</p>
              <button type="button" class="btn btn-soft btn-sm" onclick="deleteBanner(${b.banner_id})">Delete Banner</button>
            </div>
          </div>
        `
          )
          .join("")}
      </div>
    </div>
  `;
}

window.openBannerModal = function () {
  openAdminModal(
    "Add Homepage Banner",
    `
    <form id="banner-form">
      <div class="form-group"><label>Headline Title</label><input class="input" id="bn-title" required /></div>
      <div class="form-group"><label>Subtitle</label><input class="input" id="bn-sub" /></div>
      <div class="form-grid-2">
        <div class="form-group"><label>Badge Label</label><input class="input" id="bn-badge" value="LIMITED DEAL" /></div>
        <div class="form-group"><label>Button Link</label><input class="input" id="bn-link" value="/catalog.html" /></div>
      </div>
      <div class="form-group"><label>Preset Banner Photo</label>
        <select class="select" id="bn-preset">
          <option value="/images/hero-ac.png">Living Room Inverter AC Hero</option>
          <option value="/images/hero-kitchen.png">Modern Kitchen &amp; Fridge Hero</option>
          <option value="/images/hero-tv.png">4K QLED TV Lounge Hero</option>
        </select>
      </div>
      <div class="form-group"><label>Or Upload Custom Banner (JPG/PNG, max 5MB)</label><input type="file" class="input" id="bn-file" accept="image/png,image/jpeg,image/webp" /></div>
      <button type="submit" class="btn btn-primary">Publish Banner</button>
    </form>
  `
  );
  document.getElementById("banner-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      const uploaded = await readValidatedImageFile(document.getElementById("bn-file"));
      const res = await RES.api("/api/admin/banners", {
        method: "POST",
        body: {
          title: document.getElementById("bn-title").value.trim(),
          subtitle: document.getElementById("bn-sub").value.trim(),
          badge_text: document.getElementById("bn-badge").value.trim(),
          cta_link: document.getElementById("bn-link").value.trim(),
          image_path: uploaded || document.getElementById("bn-preset").value,
        },
      });
      RES.toast(res.message, "success");
      closeAdminModal();
      await renderBannersView(document.getElementById("admin-content"));
    } catch (err) {
      RES.toast(err.message, "error");
    }
  });
};

window.deleteBanner = async function (id) {
  await RES.api(`/api/admin/banners/${id}`, { method: "DELETE" });
  RES.toast("Banner deleted.", "info");
  await renderBannersView(document.getElementById("admin-content"));
};

/* ==================== 11. WAPDA TARIFF RATE ==================== */
async function renderTariffView(box) {
  const t = await RES.api("/api/tariff");
  box.innerHTML = `
    <div class="admin-card" style="max-width:540px">
      <h2 style="margin:0 0 6px">WAPDA Electricity Tariff Rate Settings</h2>
      <p style="margin:0 0 18px;font-size:0.88rem;color:var(--ink-soft)">
        Updates here take effect <strong>immediately</strong> inside the Monthly Electricity Bill Estimator across all AC, refrigerator, washing machine, and geyser product pages.
      </p>
      <div style="background:var(--bg-soft);border:1px solid var(--border);border-radius:10px;padding:16px;margin-bottom:18px">
        <div style="font-size:0.76rem;text-transform:uppercase;font-weight:700;color:var(--ink-muted)">Current Active Rate</div>
        <div style="font-size:2rem;font-weight:800;color:var(--brand)">Rs. ${Number(t.rate_per_unit).toFixed(2)} <small style="font-size:0.9rem;color:var(--ink-soft)">/ kWh unit</small></div>
        <div style="font-size:0.8rem;color:var(--ink-muted);margin-top:4px">Last updated: ${RES.escapeHtml(t.updated_at || "—")} by ${RES.escapeHtml(t.updated_by || "Admin")}</div>
      </div>

      <form id="tariff-form">
        <div class="form-group">
          <label for="new-tariff-val">New WAPDA Per-Unit Rate (PKR)</label>
          <input type="number" step="0.01" min="1" class="input" id="new-tariff-val" required value="${Number(t.rate_per_unit).toFixed(2)}" />
        </div>
        <button type="submit" class="btn btn-primary">Save &amp; Apply Immediately</button>
      </form>
    </div>
  `;
  document.getElementById("tariff-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      const res = await RES.api("/api/admin/tariff", {
        method: "PUT",
        body: { rate_per_unit: document.getElementById("new-tariff-val").value },
      });
      RES.toast(res.message, "success");
      await renderTariffView(box);
    } catch (err) {
      RES.toast(err.message, "error");
    }
  });
}

/* ==================== 12. REVIEWS, NOTIFICATIONS & SUPPORT ==================== */
async function renderReviewsView(box) {
  const res = await RES.api("/api/admin/reviews");
  box.innerHTML = `
    <div class="admin-card">
      <div class="admin-card-head"><h2>Customer Reviews Moderation</h2></div>
      <div class="table-scroll">
        <table class="data-table">
          <thead><tr><th>Product</th><th>Reviewer</th><th>Rating</th><th>Comment</th><th>Date</th><th>Action</th></tr></thead>
          <tbody>
            ${res.reviews
              .map(
                (r) => `
              <tr>
                <td><strong>${RES.escapeHtml(r.item_name)}</strong></td>
                <td>${RES.escapeHtml(r.reviewer_name)} ${r.is_verified_buyer ? `<span class="badge badge-green">Verified</span>` : ""}</td>
                <td><span class="stars">${RES.renderStars(r.rating)}</span></td>
                <td style="max-width:340px">${RES.escapeHtml(r.comment)}</td>
                <td>${RES.escapeHtml((r.created_at || "").slice(0, 10))}</td>
                <td><button type="button" class="btn btn-soft btn-sm" onclick="deleteAdminReview(${r.review_id})">Delete</button></td>
              </tr>
            `
              )
              .join("")}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

window.deleteAdminReview = async function (id) {
  const ok = await RES.confirmDialog("Delete Review?", "Remove this review and recalculate the product's average rating?", "Delete");
  if (!ok) return;
  const res = await RES.api(`/api/admin/reviews/${id}`, { method: "DELETE" });
  RES.toast(res.message, "success");
  await renderReviewsView(document.getElementById("admin-content"));
};

async function renderNotificationsView(box, channel = "") {
  const res = await RES.api(`/api/admin/notifications${channel ? `?channel=${encodeURIComponent(channel)}` : ""}`);
  box.innerHTML = `
    <div class="admin-card">
      <div class="admin-card-head">
        <h2>Sent Notifications History</h2>
        <select class="select" style="width:auto" onchange="renderNotificationsView(document.getElementById('admin-content'), this.value)">
          <option value="">All Channels</option>
          <option value="Email" ${channel === "Email" ? "selected" : ""}>Email</option>
          <option value="SMS" ${channel === "SMS" ? "selected" : ""}>SMS</option>
        </select>
      </div>
      <div class="table-scroll">
        <table class="data-table">
          <thead><tr><th>Date</th><th>Type</th><th>Channel</th><th>Recipient</th><th>Message</th><th>Status</th></tr></thead>
          <tbody>
            ${res.notifications
              .map(
                (n) => `
              <tr>
                <td style="white-space:nowrap">${RES.escapeHtml(n.sent_at)}</td>
                <td><strong>${RES.escapeHtml(n.type)}</strong></td>
                <td><span class="badge badge-blue">${RES.escapeHtml(n.channel)}</span></td>
                <td>${RES.escapeHtml(n.recipient_name)}<br><small style="color:var(--ink-muted)">${RES.escapeHtml(n.recipient_email)}</small></td>
                <td style="max-width:340px">${RES.escapeHtml(n.message)}</td>
                <td>${RES.statusBadge(n.status)}</td>
              </tr>
            `
              )
              .join("")}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

async function renderSupportView(box) {
  const [faqRes, inqRes] = await Promise.all([RES.api("/api/support/faqs"), RES.api("/api/admin/inquiries")]);
  box.innerHTML = `
    <div class="admin-card">
      <div class="admin-card-head">
        <h2>Manage FAQs</h2>
        <button type="button" class="btn btn-primary btn-sm" onclick="openFaqModal()">+ Add FAQ</button>
      </div>
      <div class="table-scroll">
        <table class="data-table">
          <thead><tr><th>Topic</th><th>Question</th><th>Answer</th><th>Actions</th></tr></thead>
          <tbody>
            ${faqRes.faqs
              .map(
                (f) => `
              <tr>
                <td><span class="badge badge-gray">${RES.escapeHtml(f.topic)}</span></td>
                <td><strong>${RES.escapeHtml(f.question)}</strong></td>
                <td style="max-width:340px">${RES.escapeHtml(f.answer)}</td>
                <td style="white-space:nowrap">
                  <button type="button" class="btn btn-outline btn-sm" onclick='openFaqModal(${JSON.stringify(f).replace(/'/g, "&#39;")})'>Edit</button>
                  <button type="button" class="btn btn-soft btn-sm" onclick="deleteFaq(${f.faq_id})">Delete</button>
                </td>
              </tr>
            `
              )
              .join("")}
          </tbody>
        </table>
      </div>
    </div>

    <div class="admin-card">
      <div class="admin-card-head"><h2>Customer Contact Inquiries</h2></div>
      <div class="table-scroll">
        <table class="data-table">
          <thead><tr><th>Date</th><th>From</th><th>Subject</th><th>Message</th></tr></thead>
          <tbody>
            ${
              inqRes.inquiries.length
                ? inqRes.inquiries
                    .map(
                      (q) => `
                  <tr>
                    <td>${RES.escapeHtml(q.created_at)}</td>
                    <td><strong>${RES.escapeHtml(q.name)}</strong><br><small>${RES.escapeHtml(q.email)}</small></td>
                    <td>${RES.escapeHtml(q.subject)}</td>
                    <td>${RES.escapeHtml(q.message)}</td>
                  </tr>
                `
                    )
                    .join("")
                : `<tr><td colspan="4" style="text-align:center;color:var(--ink-muted)">No customer contact inquiries yet.</td></tr>`
            }
          </tbody>
        </table>
      </div>
    </div>
  `;
}

window.openFaqModal = function (f = null) {
  const isEdit = Boolean(f);
  openAdminModal(
    isEdit ? "Edit FAQ" : "Add FAQ Entry",
    `
    <form id="faq-form">
      <div class="form-group"><label>Topic</label><input class="input" id="fq-topic" required value="${RES.escapeHtml(f?.topic || "Orders & Delivery")}" /></div>
      <div class="form-group"><label>Question</label><input class="input" id="fq-q" required value="${RES.escapeHtml(f?.question || "")}" /></div>
      <div class="form-group"><label>Answer</label><textarea class="textarea" id="fq-a" required>${RES.escapeHtml(f?.answer || "")}</textarea></div>
      <button type="submit" class="btn btn-primary">${isEdit ? "Save FAQ" : "Add FAQ"}</button>
    </form>
  `
  );
  document.getElementById("faq-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const body = {
      topic: document.getElementById("fq-topic").value.trim(),
      question: document.getElementById("fq-q").value.trim(),
      answer: document.getElementById("fq-a").value.trim(),
    };
    const res = isEdit
      ? await RES.api(`/api/admin/faqs/${f.faq_id}`, { method: "PUT", body })
      : await RES.api("/api/admin/faqs", { method: "POST", body });
    RES.toast(res.message, "success");
    closeAdminModal();
    await renderSupportView(document.getElementById("admin-content"));
  });
};

window.deleteFaq = async function (id) {
  await RES.api(`/api/admin/faqs/${id}`, { method: "DELETE" });
  RES.toast("FAQ deleted.", "info");
  await renderSupportView(document.getElementById("admin-content"));
};
