/*
 * Rana Traders Staff & Store Manager Portal Script (Pure JavaScript, Zero HTML)
 * All views, forms, and table row templates live inside admin.html.
 * Includes the Multi-Picture Product Gallery Manager.
 */

let refCategories = [];
let refBrands = [];
let refDealers = [];

// Tracks which record is being edited in modals
let editingItemId = null;
let itemFormImages = [];
let editingDriverId = null;
let editingUserId = null;
let editingDealerId = null;
let editingCouponId = null;
let editingFaqId = null;
let assignTargetOrderId = null;

document.addEventListener("DOMContentLoaded", async function () {
  RES.applyTheme(RES.getTheme());

  const themeBtn = document.getElementById("theme-toggle-btn");
  if (themeBtn) {
    themeBtn.addEventListener("click", function () {
      RES.toggleTheme();
    });
  }

  try {
    const auth = await RES.api("/api/auth/me");
    if (!auth.authenticated || auth.user.role !== "Admin") {
      window.location.href = "/auth.html?next=/admin.html";
      return;
    }
    RES.user = auth.user;
    document.getElementById("admin-user-pill").textContent = auth.user.full_name + " (Staff)";
  } catch (err) {
    window.location.href = "/auth.html?next=/admin.html";
    return;
  }

  bindAdminEvents();
  await refreshReferenceLists();
  await switchAdminView("dashboard", "Dashboard Summary");
});

function openModal(id) {
  document.getElementById(id).classList.add("open");
}

function closeModal(id) {
  document.getElementById(id).classList.remove("open");
}

// Converts an uploaded image file (JPG/PNG/WEBP, max 5MB) to a base64 Data URI
function readSingleImageFile(file) {
  return new Promise(function (resolve, reject) {
    if (!file) return resolve("");
    const allowed = ["image/jpeg", "image/png", "image/webp"];
    if (!allowed.includes(file.type)) {
      return reject(new Error("Only JPG, PNG, or WEBP image files are allowed."));
    }
    if (file.size > 5 * 1024 * 1024) {
      return reject(new Error("Maximum allowed image size is 5MB per photo."));
    }
    const reader = new FileReader();
    reader.onload = function () { resolve(reader.result); };
    reader.onerror = function () { reject(new Error("Could not read image file.")); };
    reader.readAsDataURL(file);
  });
}

// Connects all sidebar buttons, search/filter controls, print actions, and multi-photo inputs
function bindAdminEvents() {
  document.getElementById("admin-logout-btn").addEventListener("click", async function () {
    await RES.api("/api/auth/logout", { method: "POST" });
    RES.setToken("");
    window.location.href = "/auth.html";
  });

  // Sidebar tab switching
  document.querySelectorAll("#admin-nav button").forEach(function (btn) {
    btn.addEventListener("click", function () {
      switchAdminView(btn.getAttribute("data-view"), btn.textContent.trim());
    });
  });

  // Quick jump buttons on Dashboard
  document.querySelectorAll("[data-jump-view]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      const target = btn.getAttribute("data-jump-view");
      const navBtn = document.querySelector('#admin-nav button[data-view="' + target + '"]');
      switchAdminView(target, navBtn ? navBtn.textContent.trim() : target);
    });
  });

  // Modal close buttons
  document.querySelectorAll("[data-close-modal]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      closeModal(btn.getAttribute("data-close-modal"));
    });
  });

  // Print buttons
  document.getElementById("print-items-btn").addEventListener("click", function () { window.print(); });
  document.getElementById("print-sales-btn").addEventListener("click", function () { window.print(); });

  // Filters & toolbar controls
  document.getElementById("it-filter-btn").addEventListener("click", loadItemsView);
  document.getElementById("ord-status-filter").addEventListener("change", loadOrdersView);
  document.getElementById("usr-search-btn").addEventListener("click", loadUsersView);
  document.getElementById("sales-period-sel").addEventListener("change", loadSalesView);
  document.getElementById("notif-channel-filter").addEventListener("change", loadNotificationsView);

  // Add buttons
  document.getElementById("open-add-item-btn").addEventListener("click", function () { openItemModal(null); });
  document.getElementById("open-add-driver-btn").addEventListener("click", function () { openDriverModal(null); });
  document.getElementById("open-add-user-btn").addEventListener("click", function () { openUserModal(null); });
  document.getElementById("open-add-dealer-btn").addEventListener("click", function () { openDealerModal(null); });
  document.getElementById("open-add-coupon-btn").addEventListener("click", function () { openCouponModal(null); });
  document.getElementById("open-add-cat-btn").addEventListener("click", function () {
    document.getElementById("cat-add-form").reset();
    openModal("modal-cat");
  });
  document.getElementById("open-add-brand-btn").addEventListener("click", function () {
    document.getElementById("br-add-form").reset();
    openModal("modal-brand");
  });
  document.getElementById("open-add-banner-btn").addEventListener("click", function () {
    document.getElementById("banner-form").reset();
    openModal("modal-banner");
  });
  document.getElementById("open-add-faq-btn").addEventListener("click", function () { openFaqModal(null); });

  // Multiple Product Pictures Uploader inside Add/Edit Item Modal
  document.getElementById("f-item-files").addEventListener("change", async function (e) {
    const files = Array.from(e.target.files || []);
    for (let i = 0; i < files.length; i++) {
      try {
        const dataUri = await readSingleImageFile(files[i]);
        if (dataUri) itemFormImages.push(dataUri);
      } catch (err) {
        RES.toast(err.message, "error");
      }
    }
    e.target.value = "";
    renderItemGalleryPreview();
  });

  document.getElementById("add-preset-img-btn").addEventListener("click", function () {
    const path = document.getElementById("f-item-preset").value;
    if (path && !itemFormImages.includes(path)) {
      itemFormImages.push(path);
      renderItemGalleryPreview();
    } else {
      RES.toast("That studio photo is already in this product's gallery.", "info");
    }
  });

  // Form submit handlers
  bindFormSubmits();
}

function bindFormSubmits() {
  document.getElementById("admin-item-form").addEventListener("submit", async function (e) {
    e.preventDefault();
    const gallery = itemFormImages.length ? itemFormImages.slice() : [document.getElementById("f-item-preset").value];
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
      images: gallery,
    };

    try {
      const res = editingItemId
        ? await RES.api("/api/admin/items/" + editingItemId, { method: "PUT", body: body })
        : await RES.api("/api/admin/items", { method: "POST", body: body });
      RES.toast(res.message, "success");
      closeModal("modal-item");
      await loadItemsView();
    } catch (err) {
      RES.toast(err.message, "error");
    }
  });

  document.getElementById("assign-driver-form").addEventListener("submit", async function (e) {
    e.preventDefault();
    try {
      const res = await RES.api("/api/admin/orders/" + assignTargetOrderId + "/assign-driver", {
        method: "POST",
        body: { driver_id: Number(document.getElementById("assign-driver-sel").value) },
      });
      RES.toast(res.message, "success");
      closeModal("modal-assign-driver");
      await loadOrdersView();
    } catch (err) {
      RES.toast(err.message, "error");
    }
  });

  document.getElementById("driver-form").addEventListener("submit", async function (e) {
    e.preventDefault();
    const body = {
      full_name: document.getElementById("dr-name").value.trim(),
      phone: document.getElementById("dr-phone").value.trim(),
      cnic: document.getElementById("dr-cnic").value.trim(),
      vehicle_number: document.getElementById("dr-veh").value.trim(),
      city: document.getElementById("dr-city").value.trim(),
      status: document.getElementById("dr-status").value,
    };
    try {
      const res = editingDriverId
        ? await RES.api("/api/admin/drivers/" + editingDriverId, { method: "PUT", body: body })
        : await RES.api("/api/admin/drivers", { method: "POST", body: body });
      RES.toast(res.message, "success");
      closeModal("modal-driver");
      await loadDriversView();
    } catch (err) {
      RES.toast(err.message, "error");
    }
  });

  document.getElementById("admin-user-form").addEventListener("submit", async function (e) {
    e.preventDefault();
    const body = {
      full_name: document.getElementById("u-name").value.trim(),
      username: document.getElementById("u-user").value.trim(),
      email: document.getElementById("u-email").value.trim(),
      phone: document.getElementById("u-phone").value.trim(),
      role: document.getElementById("u-role").value,
    };
    if (editingUserId) body.address = document.getElementById("u-addr").value.trim();
    else body.password = document.getElementById("u-pw").value;

    try {
      const res = editingUserId
        ? await RES.api("/api/admin/users/" + editingUserId, { method: "PUT", body: body })
        : await RES.api("/api/admin/users", { method: "POST", body: body });
      RES.toast(res.message, "success");
      closeModal("modal-user");
      await loadUsersView();
    } catch (err) {
      RES.toast(err.message, "error");
    }
  });

  document.getElementById("dealer-form").addEventListener("submit", async function (e) {
    e.preventDefault();
    const checked = document.querySelectorAll(".dl-brand-cb:checked");
    const brandIds = Array.from(checked).map(function (cb) { return Number(cb.value); });
    const body = {
      dealer_name: document.getElementById("dl-name").value.trim(),
      company_name: document.getElementById("dl-comp").value.trim(),
      phone: document.getElementById("dl-phone").value.trim(),
      email: document.getElementById("dl-email").value.trim(),
      city: document.getElementById("dl-city").value.trim(),
      address: document.getElementById("dl-addr").value.trim(),
      brand_ids: brandIds,
    };
    try {
      const res = editingDealerId
        ? await RES.api("/api/admin/dealers/" + editingDealerId, { method: "PUT", body: body })
        : await RES.api("/api/admin/dealers", { method: "POST", body: body });
      RES.toast(res.message, "success");
      closeModal("modal-dealer");
      await loadDealersView();
    } catch (err) {
      RES.toast(err.message, "error");
    }
  });

  document.getElementById("coupon-form").addEventListener("submit", async function (e) {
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
      const res = editingCouponId
        ? await RES.api("/api/admin/coupons/" + editingCouponId, { method: "PUT", body: body })
        : await RES.api("/api/admin/coupons", { method: "POST", body: body });
      RES.toast(res.message, "success");
      closeModal("modal-coupon");
      await loadCouponsView();
    } catch (err) {
      RES.toast(err.message, "error");
    }
  });

  document.getElementById("cat-add-form").addEventListener("submit", async function (e) {
    e.preventDefault();
    try {
      const res = await RES.api("/api/admin/categories", {
        method: "POST",
        body: {
          category_name: document.getElementById("nc-name").value.trim(),
          description: document.getElementById("nc-desc").value.trim(),
        },
      });
      RES.toast(res.message, "success");
      closeModal("modal-cat");
      await loadCatalogSetupView();
    } catch (err) {
      RES.toast(err.message, "error");
    }
  });

  document.getElementById("br-add-form").addEventListener("submit", async function (e) {
    e.preventDefault();
    try {
      const res = await RES.api("/api/admin/brands", {
        method: "POST",
        body: {
          brand_name: document.getElementById("nb-name").value.trim(),
          description: document.getElementById("nb-desc").value.trim(),
        },
      });
      RES.toast(res.message, "success");
      closeModal("modal-brand");
      await loadCatalogSetupView();
    } catch (err) {
      RES.toast(err.message, "error");
    }
  });

  document.getElementById("banner-form").addEventListener("submit", async function (e) {
    e.preventDefault();
    try {
      const file = document.getElementById("bn-file").files[0];
      const uploaded = file ? await readSingleImageFile(file) : "";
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
      closeModal("modal-banner");
      await loadBannersView();
    } catch (err) {
      RES.toast(err.message, "error");
    }
  });

  document.getElementById("tariff-form").addEventListener("submit", async function (e) {
    e.preventDefault();
    try {
      const res = await RES.api("/api/admin/tariff", {
        method: "PUT",
        body: { rate_per_unit: document.getElementById("new-tariff-val").value },
      });
      RES.toast(res.message, "success");
      await loadTariffView();
    } catch (err) {
      RES.toast(err.message, "error");
    }
  });

  document.getElementById("faq-form").addEventListener("submit", async function (e) {
    e.preventDefault();
    const body = {
      topic: document.getElementById("fq-topic").value.trim(),
      question: document.getElementById("fq-q").value.trim(),
      answer: document.getElementById("fq-a").value.trim(),
    };
    try {
      const res = editingFaqId
        ? await RES.api("/api/admin/faqs/" + editingFaqId, { method: "PUT", body: body })
        : await RES.api("/api/admin/faqs", { method: "POST", body: body });
      RES.toast(res.message, "success");
      closeModal("modal-faq");
      await loadSupportView();
    } catch (err) {
      RES.toast(err.message, "error");
    }
  });
}

// Loads Categories, Brands, and Dealers once so every dropdown stays up-to-date
async function refreshReferenceLists() {
  const results = await Promise.all([
    RES.api("/api/categories"),
    RES.api("/api/brands"),
    RES.api("/api/admin/dealers"),
  ]);
  refCategories = results[0].categories || [];
  refBrands = results[1].brands || [];
  refDealers = results[2].dealers || [];

  // Populate item filter dropdowns
  fillSelect("it-cat", refCategories, "category_id", "category_name", "All Categories");
  fillSelect("it-brand", refBrands, "brand_id", "brand_name", "All Brands");
}

function fillSelect(selectId, list, valKey, labelKey, firstLabel) {
  const sel = document.getElementById(selectId);
  if (!sel) return;
  const prev = sel.value;
  sel.replaceChildren();
  if (firstLabel !== null) sel.add(new Option(firstLabel, ""));
  list.forEach(function (item) {
    sel.add(new Option(item[labelKey], item[valKey]));
  });
  sel.value = prev;
}

// Switches the visible Staff Portal section and fetches live data for that tab
async function switchAdminView(view, title) {
  document.getElementById("admin-view-title").textContent = title || view;
  document.querySelectorAll("#admin-nav button").forEach(function (b) {
    b.classList.toggle("active", b.getAttribute("data-view") === view);
  });
  document.querySelectorAll("[data-view-panel]").forEach(function (sec) {
    sec.classList.toggle("hidden", sec.getAttribute("data-view-panel") !== view);
  });

  try {
    if (view === "dashboard") await loadDashboardView();
    else if (view === "items") await loadItemsView();
    else if (view === "orders") await loadOrdersView();
    else if (view === "drivers") await loadDriversView();
    else if (view === "users") await loadUsersView();
    else if (view === "dealers") await loadDealersView();
    else if (view === "sales") await loadSalesView();
    else if (view === "coupons") await loadCouponsView();
    else if (view === "catalog") await loadCatalogSetupView();
    else if (view === "banners") await loadBannersView();
    else if (view === "tariff") await loadTariffView();
    else if (view === "reviews") await loadReviewsView();
    else if (view === "notifications") await loadNotificationsView();
    else if (view === "support") await loadSupportView();
  } catch (err) {
    RES.toast(err.message, "error");
  }
}

// ==================== 1. DASHBOARD ====================
async function loadDashboardView() {
  const data = await RES.api("/api/admin/dashboard");
  const rate = Number((data.tariff && data.tariff.rate_per_unit) || 48.5).toFixed(2);
  document.getElementById("admin-status-line").textContent = "Rana Traders Operations \u2022 Active WAPDA Tariff: Rs. " + rate + "/kWh";

  const k = data.kpis;
  document.getElementById("kpi-rev").textContent = RES.formatPKR(k.total_revenue);
  document.getElementById("kpi-orders").textContent = String(k.total_orders);
  document.getElementById("kpi-prods").textContent = String(k.total_products);
  document.getElementById("kpi-custs").textContent = String(k.total_customers);
  document.getElementById("kpi-dealers").textContent = String(k.active_dealers);
  document.getElementById("kpi-drivers").textContent = String(k.total_drivers);

  const stWrap = document.getElementById("dash-status-boxes");
  stWrap.replaceChildren();
  Object.entries(data.orders_by_status || {}).forEach(function (pair) {
    const box = RES.cloneTemplate("tpl-status-box");
    RES.applyStatusBadge(box.querySelector(".sb-badge"), pair[0]);
    box.querySelector(".sb-count").textContent = String(pair[1]);
    stWrap.appendChild(box);
  });

  const recBody = document.getElementById("dash-recent-tbody");
  recBody.replaceChildren();
  (data.recent_orders || []).forEach(function (o) {
    const row = RES.cloneTemplate("tpl-dash-recent-row");
    row.querySelector(".r-num").textContent = o.order_number;
    row.querySelector(".r-cust").textContent = o.customer_name;
    row.querySelector(".r-total").textContent = RES.formatPKR(o.total_amount);
    row.querySelector(".r-method").textContent = o.payment_method || "COD";
    RES.applyStatusBadge(row.querySelector(".r-status"), o.status);
    recBody.appendChild(row);
  });

  const lowBody = document.getElementById("dash-lowstock-tbody");
  lowBody.replaceChildren();
  const lowList = data.low_stock || [];
  document.getElementById("dash-lowstock-wrap").classList.toggle("hidden", !lowList.length);
  document.getElementById("dash-lowstock-ok").classList.toggle("hidden", lowList.length > 0);
  lowList.forEach(function (i) {
    const row = RES.cloneTemplate("tpl-dash-low-row");
    row.querySelector(".l-code").textContent = i.item_code;
    row.querySelector(".l-name").textContent = i.item_name;
    row.querySelector(".l-stock").textContent = String(i.stock_quantity);
    lowBody.appendChild(row);
  });

  const topBody = document.getElementById("dash-top-tbody");
  topBody.replaceChildren();
  (data.top_products || []).forEach(function (p) {
    const row = RES.cloneTemplate("tpl-dash-top-row");
    row.querySelector(".t-name").textContent = p.item_name;
    row.querySelector(".t-brand").textContent = p.brand_name;
    row.querySelector(".t-price").textContent = RES.formatPKR(p.price);
    row.querySelector(".t-sold").textContent = String(p.units_sold);
    row.querySelector(".t-rev").textContent = RES.formatPKR(p.sales_revenue);
    topBody.appendChild(row);
  });
}

// ==================== 2. ITEMS & MULTI-PICTURE GALLERY ====================
async function loadItemsView() {
  const params = new URLSearchParams();
  const q = document.getElementById("it-q").value.trim();
  const cat = document.getElementById("it-cat").value;
  const brand = document.getElementById("it-brand").value;
  const stock = document.getElementById("it-stock").value;
  if (q) params.set("q", q);
  if (cat) params.set("category_id", cat);
  if (brand) params.set("brand_id", brand);
  if (stock) params.set("stock_status", stock);

  const data = await RES.api("/api/admin/items?" + params.toString());
  const s = data.summary;
  document.getElementById("inv-kpi-total").textContent = String(s.total);
  document.getElementById("inv-kpi-in").textContent = String(s.in_stock);
  document.getElementById("inv-kpi-low").textContent = String(s.low_stock);
  document.getElementById("inv-kpi-out").textContent = String(s.out_of_stock);

  const tbody = document.getElementById("items-tbody");
  tbody.replaceChildren();

  if (!data.items.length) {
    addEmptyTableRow(tbody, 9, "No items found matching your filters.");
    return;
  }

  data.items.forEach(function (i) {
    const frag = RES.cloneTemplate("tpl-item-row");
    const tr = frag.querySelector("tr");
    if (Number(i.stock_quantity) <= 5) tr.classList.add("row-low-stock");

    frag.querySelector(".ir-code").textContent = i.item_code;
    frag.querySelector(".ir-img").src = i.image || "/images/prod-ac-white.png";
    frag.querySelector(".ir-name").textContent = i.item_name;
    frag.querySelector(".ir-cap").textContent = i.capacity || "";
    const picCount = (i.images || []).length || 1;
    frag.querySelector(".ir-photos").textContent = picCount + (picCount === 1 ? " photo" : " photos");
    frag.querySelector(".ir-cat").textContent = i.category_name;
    frag.querySelector(".ir-brand").textContent = i.brand_name;
    frag.querySelector(".ir-price").textContent = RES.formatPKR(i.price);

    const stNum = frag.querySelector(".ir-stock");
    stNum.textContent = String(i.stock_quantity);
    if (Number(i.stock_quantity) <= 5) stNum.style.color = "var(--brand)";
    RES.applyStatusBadge(frag.querySelector(".ir-status"), i.status);

    frag.querySelector(".ir-edit-btn").addEventListener("click", function () { openItemModal(i); });
    frag.querySelector(".ir-del-btn").addEventListener("click", async function () {
      const ok = await RES.confirmDialog("Remove Product?", "Hide this appliance from the store while keeping past order history intact?", "Remove");
      if (!ok) return;
      try {
        const res = await RES.api("/api/admin/items/" + i.item_id, { method: "DELETE" });
        RES.toast(res.message, "success");
        await loadItemsView();
      } catch (err) {
        RES.toast(err.message, "error");
      }
    });

    tbody.appendChild(frag);
  });
}

// Opens the Add/Edit Appliance modal and loads all existing pictures into the gallery preview
function openItemModal(item) {
  editingItemId = item ? item.item_id : null;
  document.getElementById("modal-item-title").textContent = item ? "Edit Appliance (" + item.item_code + ")" : "Add New Appliance";
  document.getElementById("save-item-btn").textContent = item ? "Save Changes" : "Add Appliance";

  fillSelect("f-item-cat", refCategories, "category_id", "category_name", null);
  fillSelect("f-item-brand", refBrands, "brand_id", "brand_name", null);
  fillSelect("f-item-dealer", refDealers, "dealer_id", "dealer_name", "Direct / None");

  document.getElementById("f-item-name").value = item ? item.item_name : "";
  if (item) {
    document.getElementById("f-item-cat").value = String(item.category_id);
    document.getElementById("f-item-brand").value = String(item.brand_id);
    document.getElementById("f-item-dealer").value = item.dealer_id ? String(item.dealer_id) : "";
  }
  document.getElementById("f-item-cap").value = item ? (item.capacity || "") : "";
  document.getElementById("f-item-price").value = item ? item.price : "";
  document.getElementById("f-item-orig").value = item && item.original_price ? item.original_price : "";
  document.getElementById("f-item-stock").value = item ? item.stock_quantity : 10;
  document.getElementById("f-item-watt").value = item && item.wattage ? item.wattage : "";
  document.getElementById("f-item-room").value = item && item.room_size ? item.room_size : "Medium";
  document.getElementById("f-item-desc").value = item ? (item.description || "") : "";
  document.getElementById("f-item-feat").checked = Boolean(item && item.is_featured);
  document.getElementById("f-item-files").value = "";

  // Load all existing pictures for editing, or default starter photo for a new item
  if (item && item.images && item.images.length) {
    itemFormImages = item.images.slice();
  } else if (item && item.image) {
    itemFormImages = [item.image];
  } else {
    itemFormImages = ["/images/prod-ac-white.png"];
  }
  renderItemGalleryPreview();
  openModal("modal-item");
}

// Draws thumbnail tiles for every picture attached to the appliance (supports Set Main & Delete)
function renderItemGalleryPreview() {
  const wrap = document.getElementById("item-gallery-preview");
  wrap.replaceChildren();

  itemFormImages.forEach(function (src, index) {
    const frag = RES.cloneTemplate("tpl-gallery-tile");
    const tile = frag.querySelector(".gallery-tile");
    if (index === 0) tile.classList.add("primary");

    frag.querySelector(".gt-img").src = src;
    const mainBtn = frag.querySelector(".gt-main");
    mainBtn.textContent = index === 0 ? "Primary" : "Set Main";
    mainBtn.disabled = index === 0;
    mainBtn.addEventListener("click", function () {
      const picked = itemFormImages.splice(index, 1)[0];
      itemFormImages.unshift(picked);
      renderItemGalleryPreview();
    });

    frag.querySelector(".gt-del").addEventListener("click", function () {
      itemFormImages.splice(index, 1);
      renderItemGalleryPreview();
    });

    wrap.appendChild(frag);
  });
}

// ==================== 3. ORDERS & DISPATCH ====================
async function loadOrdersView() {
  const statusFilter = document.getElementById("ord-status-filter").value;
  const results = await Promise.all([
    RES.api("/api/admin/orders" + (statusFilter ? "?status=" + encodeURIComponent(statusFilter) : "")),
    RES.api("/api/admin/drivers"),
  ]);
  const orders = results[0].orders || [];
  const availDrivers = (results[1].drivers || []).filter(function (d) { return d.status === "Available"; });

  const tbody = document.getElementById("orders-tbody");
  tbody.replaceChildren();
  if (!orders.length) {
    addEmptyTableRow(tbody, 8, "No orders found.");
    return;
  }

  orders.forEach(function (o) {
    const row = RES.cloneTemplate("tpl-order-row");
    row.querySelector(".or-num").textContent = o.order_number;
    row.querySelector(".or-cust").textContent = o.customer_name + (o.user_id ? "" : " (Guest)");
    row.querySelector(".or-city").textContent = o.city || "";
    row.querySelector(".or-date").textContent = (o.created_at || "").slice(0, 10);
    row.querySelector(".or-total").textContent = RES.formatPKR(o.total_amount);
    row.querySelector(".or-method").textContent = o.payment_method || "COD";
    RES.applyStatusBadge(row.querySelector(".or-pstatus"), o.payment_status || "Pending");

    const sel = row.querySelector(".or-status-sel");
    sel.value = o.status;
    sel.addEventListener("change", async function () {
      try {
        const res = await RES.api("/api/admin/orders/" + o.order_id + "/status", {
          method: "PUT",
          body: { status: sel.value },
        });
        RES.toast(res.message, "success");
        await loadOrdersView();
      } catch (err) {
        RES.toast(err.message, "error");
      }
    });

    const drvSpan = row.querySelector(".or-driver");
    if (o.driver_name) {
      drvSpan.className = "badge badge-blue";
      drvSpan.textContent = o.driver_name;
    } else {
      drvSpan.style.color = "var(--ink-muted)";
      drvSpan.textContent = "Unassigned";
    }

    const assignBtn = row.querySelector(".or-assign-btn");
    if (o.status === "Delivered" || o.status === "Cancelled") {
      assignBtn.classList.add("hidden");
    } else {
      assignBtn.addEventListener("click", function () {
        if (!availDrivers.length) {
          RES.toast("No available drivers right now. Mark a driver Available or add a new driver.", "error");
          return;
        }
        assignTargetOrderId = o.order_id;
        document.getElementById("modal-assign-title").textContent = "Assign Driver — " + o.order_number;
        const dSel = document.getElementById("assign-driver-sel");
        dSel.replaceChildren();
        availDrivers.forEach(function (d) {
          dSel.add(new Option(d.full_name + " — " + d.city + " (" + d.vehicle_number + ")", d.driver_id));
        });
        openModal("modal-assign-driver");
      });
    }

    tbody.appendChild(row);
  });
}

// ==================== 4. DRIVERS ====================
async function loadDriversView() {
  const res = await RES.api("/api/admin/drivers");
  const tbody = document.getElementById("drivers-tbody");
  tbody.replaceChildren();

  (res.drivers || []).forEach(function (d) {
    const row = RES.cloneTemplate("tpl-driver-row");
    row.querySelector(".dr-r-name").textContent = d.full_name;
    row.querySelector(".dr-r-phone").textContent = d.phone;
    row.querySelector(".dr-r-cnic").textContent = d.cnic;
    row.querySelector(".dr-r-veh").textContent = d.vehicle_number;
    row.querySelector(".dr-r-city").textContent = d.city;
    RES.applyStatusBadge(row.querySelector(".dr-r-status"), d.status);
    row.querySelector(".dr-r-order").textContent = d.active_assignment ? d.active_assignment.order_number : "—";

    const confBtn = row.querySelector(".dr-r-confirm");
    if (d.active_assignment) {
      confBtn.classList.remove("hidden");
      confBtn.addEventListener("click", async function () {
        try {
          const r = await RES.api("/api/admin/drivers/" + d.driver_id + "/confirm-delivery", { method: "POST" });
          RES.toast(r.message, "success");
          await loadDriversView();
        } catch (err) {
          RES.toast(err.message, "error");
        }
      });
    }

    row.querySelector(".dr-r-edit").addEventListener("click", function () { openDriverModal(d); });
    row.querySelector(".dr-r-del").addEventListener("click", async function () {
      const ok = await RES.confirmDialog("Delete Driver?", "Remove this delivery driver permanently?", "Delete");
      if (!ok) return;
      try {
        const r = await RES.api("/api/admin/drivers/" + d.driver_id, { method: "DELETE" });
        RES.toast(r.message, "success");
        await loadDriversView();
      } catch (err) {
        RES.toast(err.message, "error");
      }
    });

    tbody.appendChild(row);
  });
}

function openDriverModal(dr) {
  editingDriverId = dr ? dr.driver_id : null;
  document.getElementById("modal-driver-title").textContent = dr ? "Update Driver" : "Add Delivery Driver";
  document.getElementById("dr-name").value = dr ? dr.full_name : "";
  document.getElementById("dr-phone").value = dr ? dr.phone : "";
  const cnicInput = document.getElementById("dr-cnic");
  cnicInput.value = dr ? dr.cnic : "";
  cnicInput.disabled = Boolean(dr);
  document.getElementById("dr-veh").value = dr ? dr.vehicle_number : "";
  document.getElementById("dr-city").value = dr ? dr.city : "";
  document.getElementById("dr-status").value = dr ? dr.status : "Available";
  openModal("modal-driver");
}

// ==================== 5. USERS ====================
async function loadUsersView() {
  const q = document.getElementById("usr-q").value.trim();
  const res = await RES.api("/api/admin/users" + (q ? "?q=" + encodeURIComponent(q) : ""));
  const tbody = document.getElementById("users-tbody");
  tbody.replaceChildren();

  (res.users || []).forEach(function (u) {
    const row = RES.cloneTemplate("tpl-user-row");
    row.querySelector(".ur-name").textContent = u.full_name;
    row.querySelector(".ur-user").textContent = "@" + u.username;
    row.querySelector(".ur-email").textContent = u.email;
    row.querySelector(".ur-phone").textContent = u.phone;

    const roleEl = row.querySelector(".ur-role");
    roleEl.className = "badge " + (u.role === "Admin" ? "badge-blue" : "badge-gray");
    roleEl.textContent = u.role;

    row.querySelector(".ur-pts").textContent = String(u.loyalty_points);
    RES.applyStatusBadge(row.querySelector(".ur-status"), u.status);

    row.querySelector(".ur-edit").addEventListener("click", function () { openUserModal(u); });

    const blockBtn = row.querySelector(".ur-block");
    blockBtn.textContent = u.status === "Active" ? "Block" : "Unblock";
    blockBtn.addEventListener("click", async function () {
      const action = u.status === "Active" ? "Block" : "Unblock";
      const ok = await RES.confirmDialog(action + " Account?", "Change status for " + u.full_name + "?", action);
      if (!ok) return;
      try {
        const r = await RES.api("/api/admin/users/" + u.user_id + "/toggle-block", { method: "POST" });
        RES.toast(r.message, "success");
        await loadUsersView();
      } catch (err) {
        RES.toast(err.message, "error");
      }
    });

    row.querySelector(".ur-del").addEventListener("click", async function () {
      const ok = await RES.confirmDialog("Delete User?", "Permanently remove this account?", "Delete");
      if (!ok) return;
      try {
        const r = await RES.api("/api/admin/users/" + u.user_id, { method: "DELETE" });
        RES.toast(r.message, "success");
        await loadUsersView();
      } catch (err) {
        RES.toast(err.message, "error");
      }
    });

    tbody.appendChild(row);
  });
}

function openUserModal(u) {
  editingUserId = u ? u.user_id : null;
  document.getElementById("modal-user-title").textContent = u ? "Update User" : "Add New User";
  document.getElementById("u-name").value = u ? u.full_name : "";
  const userIn = document.getElementById("u-user");
  userIn.value = u ? u.username : "";
  userIn.disabled = Boolean(u);
  document.getElementById("u-email").value = u ? u.email : "";
  document.getElementById("u-phone").value = u ? u.phone : "";
  document.getElementById("u-role").value = u ? u.role : "Customer";

  const pwWrap = document.getElementById("u-pw-wrap");
  const addrWrap = document.getElementById("u-addr-wrap");
  const pwInput = document.getElementById("u-pw");
  if (u) {
    pwWrap.classList.add("hidden");
    pwInput.required = false;
    addrWrap.classList.remove("hidden");
    document.getElementById("u-addr").value = u.address || "";
  } else {
    pwWrap.classList.remove("hidden");
    pwInput.required = true;
    pwInput.value = "";
    addrWrap.classList.add("hidden");
  }
  openModal("modal-user");
}

// ==================== 6. DEALERS ====================
async function loadDealersView() {
  const res = await RES.api("/api/admin/dealers");
  refDealers = res.dealers || [];
  const tbody = document.getElementById("dealers-tbody");
  tbody.replaceChildren();

  refDealers.forEach(function (d) {
    const row = RES.cloneTemplate("tpl-dealer-row");
    row.querySelector(".dlr-name").textContent = d.dealer_name;
    row.querySelector(".dlr-comp").textContent = d.company_name;
    row.querySelector(".dlr-phone").textContent = d.phone;
    row.querySelector(".dlr-email").textContent = d.email;
    row.querySelector(".dlr-city").textContent = d.city;

    const brandsCell = row.querySelector(".dlr-brands");
    if (d.brands && d.brands.length) {
      d.brands.forEach(function (b) {
        const sp = document.createElement("span");
        sp.className = "badge badge-gray";
        sp.style.margin = "2px";
        sp.textContent = b.brand_name;
        brandsCell.appendChild(sp);
      });
    } else {
      brandsCell.textContent = "—";
    }

    RES.applyStatusBadge(row.querySelector(".dlr-status"), d.status);
    row.querySelector(".dlr-edit").addEventListener("click", function () { openDealerModal(d); });

    const togBtn = row.querySelector(".dlr-toggle");
    togBtn.textContent = d.status === "Active" ? "Deactivate" : "Activate";
    togBtn.addEventListener("click", async function () {
      const r = await RES.api("/api/admin/dealers/" + d.dealer_id + "/toggle-status", { method: "POST" });
      RES.toast(r.message, "success");
      await loadDealersView();
    });

    row.querySelector(".dlr-del").addEventListener("click", async function () {
      const ok = await RES.confirmDialog("Delete Dealer?", "Remove this dealer from the directory?", "Delete");
      if (!ok) return;
      await RES.api("/api/admin/dealers/" + d.dealer_id, { method: "DELETE" });
      RES.toast("Dealer removed.", "info");
      await loadDealersView();
    });

    tbody.appendChild(row);
  });
}

function openDealerModal(d) {
  editingDealerId = d ? d.dealer_id : null;
  document.getElementById("modal-dealer-title").textContent = d ? "Update Dealer" : "Add Authorized Dealer";
  document.getElementById("dl-name").value = d ? d.dealer_name : "";
  document.getElementById("dl-comp").value = d ? d.company_name : "";
  document.getElementById("dl-phone").value = d ? d.phone : "";
  document.getElementById("dl-email").value = d ? d.email : "";
  document.getElementById("dl-city").value = d ? d.city : "";
  document.getElementById("dl-addr").value = d ? d.address : "";

  const linked = (d && d.brands ? d.brands : []).map(function (b) { return b.brand_id; });
  const box = document.getElementById("dealer-brands-box");
  box.replaceChildren();
  refBrands.forEach(function (b) {
    const frag = RES.cloneTemplate("tpl-dealer-brand-cb");
    const cb = frag.querySelector(".dl-brand-cb");
    cb.value = String(b.brand_id);
    cb.checked = linked.includes(b.brand_id);
    frag.querySelector(".dl-brand-label").textContent = b.brand_name;
    box.appendChild(frag);
  });

  openModal("modal-dealer");
}

// ==================== 7. SALES ANALYTICS ====================
async function loadSalesView() {
  const period = document.getElementById("sales-period-sel").value;
  const res = await RES.api("/api/admin/sales/report?period=" + encodeURIComponent(period));

  document.getElementById("sales-heading").textContent = "Sales Performance Report (" + period.toUpperCase() + ")";
  document.getElementById("sales-kpi-rev").textContent = RES.formatPKR(res.total_revenue);
  document.getElementById("sales-kpi-units").textContent = String(res.total_units);

  const barsWrap = document.getElementById("sales-bars-wrap");
  barsWrap.replaceChildren();
  const cats = res.by_category || [];
  document.getElementById("sales-bars-empty").classList.toggle("hidden", cats.length > 0);

  let maxRev = 1;
  cats.forEach(function (c) {
    if (Number(c.revenue) > maxRev) maxRev = Number(c.revenue);
  });

  cats.forEach(function (c) {
    const bar = RES.cloneTemplate("tpl-sales-bar");
    bar.querySelector(".sb-name").textContent = c.category_name + " (" + c.units_sold + " sold)";
    bar.querySelector(".sb-rev").textContent = RES.formatPKR(c.revenue);
    bar.querySelector(".bar-fill").style.width = Math.round((Number(c.revenue) / maxRev) * 100) + "%";
    barsWrap.appendChild(bar);
  });

  const tbody = document.getElementById("sales-prods-tbody");
  tbody.replaceChildren();
  const prods = res.by_product || [];
  if (!prods.length) {
    addEmptyTableRow(tbody, 6, "No sales data available for this period.");
    return;
  }
  prods.forEach(function (p) {
    const row = RES.cloneTemplate("tpl-sales-prod-row");
    row.querySelector(".sp-code").textContent = p.item_code;
    row.querySelector(".sp-name").textContent = p.item_name;
    row.querySelector(".sp-brand").textContent = p.brand_name;
    row.querySelector(".sp-cat").textContent = p.category_name;
    row.querySelector(".sp-units").textContent = String(p.units_sold);
    row.querySelector(".sp-rev").textContent = RES.formatPKR(p.revenue);
    tbody.appendChild(row);
  });
}

// ==================== 8. COUPONS ====================
async function loadCouponsView() {
  const res = await RES.api("/api/admin/coupons");
  const tbody = document.getElementById("coupons-tbody");
  tbody.replaceChildren();

  (res.coupons || []).forEach(function (c) {
    const row = RES.cloneTemplate("tpl-coupon-row");
    row.querySelector(".cp-r-code").textContent = c.code;
    row.querySelector(".cp-r-pct").textContent = Number(c.discount_percent) + "% OFF";
    row.querySelector(".cp-r-min").textContent = RES.formatPKR(c.minimum_order_amount);
    row.querySelector(".cp-r-exp").textContent = c.expiry_date;
    row.querySelector(".cp-r-use").textContent = c.usage_count + " / " + c.usage_limit;
    RES.applyStatusBadge(row.querySelector(".cp-r-status"), c.status);

    row.querySelector(".cp-r-edit").addEventListener("click", function () { openCouponModal(c); });
    row.querySelector(".cp-r-del").addEventListener("click", async function () {
      const ok = await RES.confirmDialog("Delete Coupon?", "Remove coupon " + c.code + " permanently?", "Delete");
      if (!ok) return;
      await RES.api("/api/admin/coupons/" + c.coupon_id, { method: "DELETE" });
      RES.toast("Coupon deleted.", "info");
      await loadCouponsView();
    });
    tbody.appendChild(row);
  });
}

function openCouponModal(c) {
  editingCouponId = c ? c.coupon_id : null;
  document.getElementById("modal-coupon-title").textContent = c ? "Edit Coupon " + c.code : "Create Discount Coupon";
  const codeIn = document.getElementById("cp-code");
  codeIn.value = c ? c.code : "";
  codeIn.disabled = Boolean(c);
  document.getElementById("cp-pct").value = c ? c.discount_percent : 10;
  document.getElementById("cp-min").value = c ? c.minimum_order_amount : 10000;
  document.getElementById("cp-lim").value = c ? c.usage_limit : 100;
  document.getElementById("cp-exp").value = c ? c.expiry_date : "2027-12-31";
  document.getElementById("cp-st").value = c ? c.status : "Active";
  openModal("modal-coupon");
}

// ==================== 9. CATEGORIES & BRANDS ====================
async function loadCatalogSetupView() {
  await refreshReferenceLists();

  const cBody = document.getElementById("cats-tbody");
  cBody.replaceChildren();
  refCategories.forEach(function (c) {
    const row = RES.cloneTemplate("tpl-simple-cat-row");
    row.querySelector(".sc-name").textContent = c.category_name;
    row.querySelector(".sc-count").textContent = String(c.product_count);
    row.querySelector(".sc-del").addEventListener("click", async function () {
      try {
        const res = await RES.api("/api/admin/categories/" + c.category_id, { method: "DELETE" });
        RES.toast(res.message, "success");
        await loadCatalogSetupView();
      } catch (err) {
        RES.toast(err.message, "error");
      }
    });
    cBody.appendChild(row);
  });

  const bBody = document.getElementById("brands-tbody");
  bBody.replaceChildren();
  refBrands.forEach(function (b) {
    const row = RES.cloneTemplate("tpl-simple-cat-row");
    row.querySelector(".sc-name").textContent = b.brand_name;
    row.querySelector(".sc-count").textContent = String(b.product_count);
    row.querySelector(".sc-del").addEventListener("click", async function () {
      try {
        const res = await RES.api("/api/admin/brands/" + b.brand_id, { method: "DELETE" });
        RES.toast(res.message, "success");
        await loadCatalogSetupView();
      } catch (err) {
        RES.toast(err.message, "error");
      }
    });
    bBody.appendChild(row);
  });
}

// ==================== 10. BANNERS ====================
async function loadBannersView() {
  const res = await RES.api("/api/admin/banners");
  const grid = document.getElementById("banners-grid");
  grid.replaceChildren();

  (res.banners || []).forEach(function (b) {
    const card = RES.cloneTemplate("tpl-banner-card");
    card.querySelector(".bc-img").src = b.image_path;
    card.querySelector(".bc-badge").textContent = b.badge_text || "";
    card.querySelector(".bc-title").textContent = b.title;
    card.querySelector(".bc-sub").textContent = b.subtitle || "";
    card.querySelector(".bc-del").addEventListener("click", async function () {
      await RES.api("/api/admin/banners/" + b.banner_id, { method: "DELETE" });
      RES.toast("Banner deleted.", "info");
      await loadBannersView();
    });
    grid.appendChild(card);
  });
}

// ==================== 11. WAPDA TARIFF ====================
async function loadTariffView() {
  const t = await RES.api("/api/tariff");
  const rate = Number(t.rate_per_unit || 48.5).toFixed(2);
  document.getElementById("tariff-current-val").textContent = "Rs. " + rate + " / kWh";
  document.getElementById("tariff-current-meta").textContent = "Last updated: " + (t.updated_at || "—") + " by " + (t.updated_by || "Admin");
  document.getElementById("new-tariff-val").value = rate;
}

// ==================== 12. REVIEWS, NOTIFICATIONS & SUPPORT ====================
async function loadReviewsView() {
  const res = await RES.api("/api/admin/reviews");
  const tbody = document.getElementById("reviews-tbody");
  tbody.replaceChildren();

  (res.reviews || []).forEach(function (r) {
    const row = RES.cloneTemplate("tpl-review-row");
    row.querySelector(".rv-item").textContent = r.item_name;
    row.querySelector(".rv-name").textContent = r.reviewer_name;
    row.querySelector(".rv-ver").classList.toggle("hidden", !r.is_verified_buyer);
    row.querySelector(".rv-stars").textContent = RES.renderStars(r.rating);
    row.querySelector(".rv-comment").textContent = r.comment;
    row.querySelector(".rv-date").textContent = (r.created_at || "").slice(0, 10);
    row.querySelector(".rv-del").addEventListener("click", async function () {
      const ok = await RES.confirmDialog("Delete Review?", "Remove this review and recalculate product rating?", "Delete");
      if (!ok) return;
      const out = await RES.api("/api/admin/reviews/" + r.review_id, { method: "DELETE" });
      RES.toast(out.message, "success");
      await loadReviewsView();
    });
    tbody.appendChild(row);
  });
}

async function loadNotificationsView() {
  const ch = document.getElementById("notif-channel-filter").value;
  const res = await RES.api("/api/admin/notifications" + (ch ? "?channel=" + encodeURIComponent(ch) : ""));
  const tbody = document.getElementById("notifs-tbody");
  tbody.replaceChildren();

  (res.notifications || []).forEach(function (n) {
    const row = RES.cloneTemplate("tpl-notif-row");
    row.querySelector(".nf-r-date").textContent = n.sent_at;
    row.querySelector(".nf-r-type").textContent = n.type;
    row.querySelector(".nf-r-chan").textContent = n.channel;
    row.querySelector(".nf-r-name").textContent = n.recipient_name;
    row.querySelector(".nf-r-email").textContent = n.recipient_email;
    row.querySelector(".nf-r-msg").textContent = n.message;
    RES.applyStatusBadge(row.querySelector(".nf-r-status"), n.status);
    tbody.appendChild(row);
  });
}

async function loadSupportView() {
  const results = await Promise.all([RES.api("/api/support/faqs"), RES.api("/api/admin/inquiries")]);

  const fBody = document.getElementById("faqs-tbody");
  fBody.replaceChildren();
  (results[0].faqs || []).forEach(function (f) {
    const row = RES.cloneTemplate("tpl-faq-row");
    row.querySelector(".fq-r-topic").textContent = f.topic;
    row.querySelector(".fq-r-q").textContent = f.question;
    row.querySelector(".fq-r-a").textContent = f.answer;
    row.querySelector(".fq-r-edit").addEventListener("click", function () { openFaqModal(f); });
    row.querySelector(".fq-r-del").addEventListener("click", async function () {
      await RES.api("/api/admin/faqs/" + f.faq_id, { method: "DELETE" });
      RES.toast("FAQ deleted.", "info");
      await loadSupportView();
    });
    fBody.appendChild(row);
  });

  const iBody = document.getElementById("inquiries-tbody");
  iBody.replaceChildren();
  const inqs = results[1].inquiries || [];
  if (!inqs.length) {
    addEmptyTableRow(iBody, 4, "No customer contact inquiries yet.");
    return;
  }
  inqs.forEach(function (q) {
    const row = RES.cloneTemplate("tpl-inq-row");
    row.querySelector(".iq-date").textContent = q.created_at;
    row.querySelector(".iq-name").textContent = q.name;
    row.querySelector(".iq-email").textContent = q.email;
    row.querySelector(".iq-sub").textContent = q.subject;
    row.querySelector(".iq-msg").textContent = q.message;
    iBody.appendChild(row);
  });
}

function openFaqModal(f) {
  editingFaqId = f ? f.faq_id : null;
  document.getElementById("modal-faq-title").textContent = f ? "Edit FAQ" : "Add FAQ Entry";
  document.getElementById("fq-topic").value = f ? f.topic : "Orders & Delivery";
  document.getElementById("fq-q").value = f ? f.question : "";
  document.getElementById("fq-a").value = f ? f.answer : "";
  openModal("modal-faq");
}

function addEmptyTableRow(tbody, colspan, text) {
  const tr = document.createElement("tr");
  const td = document.createElement("td");
  td.colSpan = colspan;
  td.style.textAlign = "center";
  td.style.padding = "22px";
  td.style.color = "var(--ink-muted)";
  td.textContent = text;
  tr.appendChild(td);
  tbody.appendChild(tr);
}
