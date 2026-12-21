/*
 * Product Detail Page Script (Pure JavaScript, Zero HTML)
 * Handles multi-image gallery, WAPDA bill calculator, cart/wishlist/compare,
 * price drop alerts, verified buyer reviews, and related appliances.
 */

let currentProduct = null;
let currentTariff = 48.5;
let selectedQty = 1;
let selectedRating = 5;

document.addEventListener("DOMContentLoaded", async function () {
  const id = new URLSearchParams(window.location.search).get("id");
  if (!id) {
    window.location.href = "/catalog.html";
    return;
  }

  bindStaticEvents();
  // Load header session and product data in parallel instead of waiting one after another
  const layoutPromise = initStoreLayout();
  await loadProductPage(id, layoutPromise);
});

// Wires up quantity +/- buttons, Add to Cart, Wishlist, Compare, Review form & Price Alert modal
function bindStaticEvents() {
  document.getElementById("qty-minus-btn").addEventListener("click", function () { adjustQty(-1); });
  document.getElementById("qty-plus-btn").addEventListener("click", function () { adjustQty(1); });

  document.getElementById("detail-add-cart-btn").addEventListener("click", function () {
    if (currentProduct) RES.addToCart(currentProduct.item_id, selectedQty, currentProduct.item_name);
  });

  document.getElementById("detail-wishlist-btn").addEventListener("click", function () {
    if (currentProduct) RES.toggleWishlist(currentProduct.item_id, currentProduct.item_name);
  });

  document.getElementById("detail-compare-btn").addEventListener("click", function () {
    if (!currentProduct) return;
    RES.toggleCompare(currentProduct.item_id, currentProduct.item_name);
    const active = RES.getCompareIds().includes(Number(currentProduct.item_id));
    this.textContent = active ? "In Compare List" : "Compare (Max 3)";
  });

  document.getElementById("detail-alert-btn").addEventListener("click", openAlertModal);
  document.getElementById("close-alert-modal-btn").addEventListener("click", closeAlertModal);
  document.getElementById("cancel-alert-modal-btn").addEventListener("click", closeAlertModal);

  // Star rating selector for verified reviews
  const stars = document.querySelectorAll("#star-picker .star-pick");
  stars.forEach(function (btn) {
    btn.addEventListener("click", function () {
      selectedRating = Number(btn.getAttribute("data-val"));
      stars.forEach(function (b) {
        b.classList.toggle("filled", Number(b.getAttribute("data-val")) <= selectedRating);
      });
    });
  });

  document.getElementById("submit-review-form").addEventListener("submit", async function (e) {
    e.preventDefault();
    if (!currentProduct) return;
    try {
      const res = await RES.api("/api/products/" + currentProduct.item_id + "/reviews", {
        method: "POST",
        body: {
          rating: selectedRating,
          comment: document.getElementById("rev-comment").value.trim(),
        },
      });
      RES.toast(res.message, "success");
      document.getElementById("rev-comment").value = "";
      await loadProductPage(currentProduct.item_id);
    } catch (err) {
      RES.toast(err.message, "error");
    }
  });

  document.getElementById("price-alert-form").addEventListener("submit", async function (e) {
    e.preventDefault();
    if (!RES.user) {
      RES.toast("Please sign in so we can send your price drop alert.", "info");
      window.location.href = "/auth.html?next=" + encodeURIComponent(window.location.pathname + window.location.search);
      return;
    }
    const target = Number(document.getElementById("alert-target-input").value);
    try {
      const res = await RES.api("/api/price-alerts", {
        method: "POST",
        body: { item_id: currentProduct.item_id, target_price: target },
      });
      RES.toast(res.message, "success");
      closeAlertModal();
    } catch (err) {
      RES.toast(err.message, "error");
    }
  });
}

// Fetches one appliance by ID and fills the gallery, specs, estimator, reviews & related items
async function loadProductPage(id, layoutPromise) {
  const loading = document.getElementById("product-loading");
  const notFound = document.getElementById("product-not-found");
  const content = document.getElementById("product-content");

  try {
    const data = await RES.api("/api/products/" + id);
    if (layoutPromise) await layoutPromise;
    currentProduct = data.product;
    currentTariff = Number(data.tariff_rate || 48.5);
    selectedQty = 1;
    document.getElementById("detail-qty").textContent = "1";

    const p = currentProduct;
    document.title = p.item_name + " — Rana Traders";

    // Breadcrumb
    const catLink = document.getElementById("prod-crumb-cat");
    catLink.href = "/catalog.html?category=" + encodeURIComponent(p.category_slug);
    catLink.textContent = p.category_name;
    document.getElementById("prod-crumb-name").textContent = p.item_name;

    // Multi-picture gallery
    const gallery = p.images && p.images.length ? p.images : [p.image || "/images/prod-ac-white.png"];
    const mainImg = document.getElementById("main-product-img");
    mainImg.src = gallery[0];
    mainImg.alt = p.item_name;

    const thumbsWrap = document.getElementById("gallery-thumbs");
    thumbsWrap.replaceChildren();
    if (gallery.length > 1) {
      gallery.forEach(function (src, idx) {
        const frag = RES.cloneTemplate("tpl-thumb-btn");
        const btn = frag.querySelector(".thumb-btn");
        if (idx === 0) btn.classList.add("active");
        frag.querySelector("img").src = src;
        btn.addEventListener("click", function () {
          mainImg.src = src;
          thumbsWrap.querySelectorAll(".thumb-btn").forEach(function (b) { b.classList.remove("active"); });
          btn.classList.add("active");
        });
        thumbsWrap.appendChild(frag);
      });
    }

    // Core details
    document.getElementById("prod-brand-badge").textContent = p.brand_name;
    document.getElementById("prod-code-badge").textContent = p.item_code;

    const stockBadge = document.getElementById("prod-stock-badge");
    stockBadge.className = "badge " + (p.in_stock ? "badge-green" : "badge-red");
    stockBadge.textContent = p.in_stock ? "In Stock (" + p.stock_quantity + " available)" : "Out of Stock";

    document.getElementById("prod-title").textContent = p.item_name;
    document.getElementById("prod-stars").textContent = RES.renderStars(p.avg_rating);
    document.getElementById("prod-avg-rating").textContent = String(p.avg_rating);
    document.getElementById("prod-review-count").textContent = "(" + p.review_count + " verified buyer " + (p.review_count === 1 ? "review" : "reviews") + ")";
    document.getElementById("prod-desc").textContent = p.description || "";

    const price = Number(p.price);
    const orig = Number(p.original_price || 0);
    document.getElementById("prod-price").textContent = RES.formatPKR(price);

    const origEl = document.getElementById("prod-orig-price");
    const saveEl = document.getElementById("prod-save-badge");
    if (orig > price) {
      origEl.textContent = RES.formatPKR(orig);
      origEl.classList.remove("hidden");
      saveEl.textContent = "Save " + RES.formatPKR(orig - price);
      saveEl.classList.remove("hidden");
    } else {
      origEl.classList.add("hidden");
      saveEl.classList.add("hidden");
    }

    document.getElementById("prod-loyalty-note").textContent =
      "Official Brand Warranty Included \u2022 Earn +" + Math.floor(price / 100) + " Loyalty Points with an account";

    const cartBtn = document.getElementById("detail-add-cart-btn");
    cartBtn.disabled = !p.in_stock;
    cartBtn.textContent = p.in_stock ? "Add to Shopping Cart" : "Currently Out of Stock";

    const wishBtn = document.getElementById("detail-wishlist-btn");
    wishBtn.setAttribute("data-wishlist-id", String(p.item_id));
    wishBtn.classList.toggle("active", RES.isWishlisted(p.item_id));

    const cmpBtn = document.getElementById("detail-compare-btn");
    cmpBtn.textContent = RES.getCompareIds().includes(Number(p.item_id)) ? "In Compare List" : "Compare (Max 3)";

    // WAPDA Monthly Bill Estimator
    const estCard = document.getElementById("estimator-card");
    if (p.wattage) {
      estCard.classList.remove("hidden");
      document.getElementById("est-tariff-badge").textContent = "Tariff: Rs. " + currentTariff.toFixed(2) + "/kWh";
      document.getElementById("est-wattage").textContent = p.wattage + " Watts";
      bindBillEstimator(Number(p.wattage));
    } else {
      estCard.classList.add("hidden");
    }

    // Technical Specs Table
    const specsBody = document.getElementById("specs-tbody");
    specsBody.replaceChildren();
    addSpecRow(specsBody, "Brand", p.brand_name);
    addSpecRow(specsBody, "Category", p.category_name);
    addSpecRow(specsBody, "Capacity / Size", p.capacity || "Standard");
    if (p.wattage) addSpecRow(specsBody, "Power Consumption", p.wattage + " Watts");
    Object.entries(p.specs || {}).forEach(function (pair) {
      addSpecRow(specsBody, pair[0], pair[1]);
    });

    // Verified Reviews
    document.getElementById("rev-big-score").textContent = String(p.avg_rating);
    document.getElementById("rev-big-stars").textContent = RES.renderStars(p.avg_rating);
    document.getElementById("rev-summary-note").textContent =
      "Based on " + p.review_count + " verified buyer " + (p.review_count === 1 ? "review" : "reviews");

    document.getElementById("rev-guest-note").classList.toggle("hidden", Boolean(RES.user));
    document.getElementById("rev-already-badge").classList.toggle("hidden", !RES.user || !data.already_reviewed);
    document.getElementById("rev-not-buyer-note").classList.toggle("hidden", !RES.user || data.already_reviewed || data.can_review);
    document.getElementById("submit-review-form").classList.toggle("hidden", !RES.user || data.already_reviewed || !data.can_review);

    renderReviewsList(data.reviews || []);

    // Related Products
    const relSection = document.getElementById("related-section");
    const relGrid = document.getElementById("related-grid");
    relGrid.replaceChildren();
    if (data.related && data.related.length) {
      relSection.classList.remove("hidden");
      data.related.forEach(function (rp) {
        relGrid.appendChild(RES.buildProductCard(rp));
      });
    } else {
      relSection.classList.add("hidden");
    }

    loading.classList.add("hidden");
    notFound.classList.add("hidden");
    content.classList.remove("hidden");
  } catch (err) {
    loading.classList.add("hidden");
    content.classList.add("hidden");
    document.getElementById("product-error-text").textContent = err.message;
    notFound.classList.remove("hidden");
  }
}

function addSpecRow(tbody, label, val) {
  const row = RES.cloneTemplate("tpl-spec-row");
  row.querySelector("th").textContent = label;
  row.querySelector("td").textContent = String(val || "—");
  tbody.appendChild(row);
}

function renderReviewsList(reviews) {
  const list = document.getElementById("reviews-list-wrap");
  const empty = document.getElementById("reviews-empty");
  list.replaceChildren();

  if (!reviews.length) {
    empty.classList.remove("hidden");
    return;
  }

  empty.classList.add("hidden");
  reviews.forEach(function (r) {
    const card = RES.cloneTemplate("tpl-review-card");
    card.querySelector(".rev-name").textContent = r.reviewer_name;
    card.querySelector(".rev-verified").classList.toggle("hidden", !r.is_verified_buyer);
    card.querySelector(".rev-date").textContent = (r.created_at || "").slice(0, 10);
    card.querySelector(".rev-stars").textContent = RES.renderStars(r.rating);
    card.querySelector(".rev-body").textContent = r.comment;
    list.appendChild(card);
  });
}

function adjustQty(delta) {
  if (!currentProduct) return;
  const maxStock = Math.max(1, Number(currentProduct.stock_quantity || 1));
  selectedQty = Math.max(1, Math.min(maxStock, selectedQty + delta));
  document.getElementById("detail-qty").textContent = String(selectedQty);
}

// Calculates live monthly WAPDA electricity units & PKR bill as user drags the hours slider
function bindBillEstimator(wattage) {
  const range = document.getElementById("est-hours-range");
  const num = document.getElementById("est-hours-num");

  function compute(hours) {
    const h = Math.max(1, Math.min(24, Number(hours) || 1));
    const monthlyUnits = (wattage * h * 30) / 1000;
    const monthlyCost = monthlyUnits * currentTariff;
    const dailyCost = monthlyCost / 30;

    document.getElementById("est-units").textContent = monthlyUnits.toFixed(1) + " kWh";
    document.getElementById("est-daily").textContent = RES.formatPKR(dailyCost);
    document.getElementById("est-monthly").textContent = RES.formatPKR(monthlyCost);
  }

  range.oninput = function () {
    num.value = range.value;
    compute(range.value);
  };
  num.oninput = function () {
    const v = Math.max(1, Math.min(24, Number(num.value) || 1));
    range.value = v;
    compute(v);
  };
  compute(range.value);
}

function openAlertModal() {
  if (!currentProduct) return;
  document.getElementById("alert-current-price").textContent = RES.formatPKR(currentProduct.price);
  const suggested = Math.max(1000, Math.round(Number(currentProduct.price) * 0.92));
  document.getElementById("alert-target-input").value = suggested;
  document.getElementById("price-alert-modal").classList.add("open");
}

function closeAlertModal() {
  document.getElementById("price-alert-modal").classList.remove("open");
}
