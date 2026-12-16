/*
 * Product Detail Page:
 *  - Multi-image gallery switcher
 *  - Live Monthly WAPDA Electricity Bill Estimator (FR-236 to FR-240)
 *  - Add to Cart, Wishlist, Compare, and Price Drop Alert modal
 *  - Verified Buyer Reviews & Ratings (FR-169 to FR-177)
 *  - Related Appliances
 */

let currentProduct = null;
let currentTariff = 48.5;
let selectedQty = 1;
let selectedRating = 5;

document.addEventListener("DOMContentLoaded", async () => {
  await initStoreLayout();
  const id = new URLSearchParams(window.location.search).get("id");
  if (!id) {
    window.location.href = "/catalog.html";
    return;
  }
  await loadProductPage(id);

  document.getElementById("price-alert-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!RES.user) {
      RES.toast("Please sign in first to set a price drop alert.", "info");
      window.location.href = `/auth.html?next=${encodeURIComponent(window.location.pathname + window.location.search)}`;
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
});

async function loadProductPage(id) {
  const root = document.getElementById("product-page-root");
  try {
    const data = await RES.api(`/api/products/${id}`);
    currentProduct = data.product;
    currentTariff = Number(data.tariff_rate || 48.5);
    const p = currentProduct;
    document.title = `${p.item_name} — Rana Electronics`;

    document.getElementById("prod-breadcrumb").innerHTML = `
      <a href="/index.html">Home</a> <span>/</span>
      <a href="/catalog.html?category=${encodeURIComponent(p.category_slug)}">${RES.escapeHtml(p.category_name)}</a>
      <span>/</span> <span>${RES.escapeHtml(p.item_name)}</span>
    `;

    const orig = Number(p.original_price || 0);
    const price = Number(p.price);
    const saved = orig > price ? orig - price : 0;
    const isCompared = RES.getCompareIds().includes(Number(p.item_id));
    const gallery = p.images && p.images.length ? p.images : [p.image];

    const specsRows = Object.entries(p.specs || {})
      .map(([k, v]) => `<tr><th>${RES.escapeHtml(k)}</th><td>${RES.escapeHtml(v)}</td></tr>`)
      .join("");

    // Show Electricity Bill Estimator on power-rated appliances (ACs, fridges, washers, geysers, etc.)
    const estimatorHtml = p.wattage
      ? `
      <div class="estimator-card">
        <div class="estimator-head">
          <h3>${RES.icons.bolt} Monthly WAPDA Electricity Bill Estimator</h3>
          <span class="badge badge-red">Tariff: Rs. ${currentTariff.toFixed(2)}/kWh</span>
        </div>
        <p style="margin:0 0 12px;font-size:0.84rem;color:var(--ink-soft)">
          Rated Power: <strong>${p.wattage} Watts</strong>. Adjust your expected daily usage hours to estimate your monthly electricity cost:
        </p>
        <div style="display:flex;align-items:center;gap:14px">
          <input type="range" id="est-hours-range" min="1" max="24" value="8" style="flex:1;accent-color:var(--brand)" />
          <input type="number" id="est-hours-num" class="input" min="1" max="24" value="8" style="width:76px;text-align:center;font-weight:700" />
          <span style="font-size:0.84rem;font-weight:600;color:var(--ink-soft)">hrs / day</span>
        </div>
        <div class="estimator-result">
          <div class="est-stat">
            <div class="est-stat-label">Monthly Units</div>
            <div class="est-stat-val" id="est-units">0 kWh</div>
          </div>
          <div class="est-stat">
            <div class="est-stat-label">Daily Cost</div>
            <div class="est-stat-val" id="est-daily">Rs. 0</div>
          </div>
          <div class="est-stat">
            <div class="est-stat-label">Est. Monthly Bill</div>
            <div class="est-stat-val accent" id="est-monthly">Rs. 0</div>
          </div>
        </div>
        <div style="font-size:0.75rem;color:var(--ink-muted);margin-top:10px">
          Formula: (Wattage × Daily Hours × 30) / 1000 × Current WAPDA Tariff Rate. Admin updates tariff rate live from Admin Panel.
        </div>
      </div>
    `
      : "";

    root.innerHTML = `
      <section class="product-detail-grid">
        <div>
          <div class="gallery-main">
            <img id="main-product-img" src="${RES.escapeHtml(gallery[0])}" alt="${RES.escapeHtml(p.item_name)}" />
          </div>
          ${
            gallery.length > 1
              ? `<div class="gallery-thumbs">
                  ${gallery
                    .map(
                      (img, i) => `
                    <button type="button" class="thumb-btn ${i === 0 ? "active" : ""}" onclick="switchGalleryImg('${RES.escapeHtml(img)}', this)">
                      <img src="${RES.escapeHtml(img)}" alt="" />
                    </button>`
                    )
                    .join("")}
                </div>`
              : ""
          }
        </div>

        <div>
          <div style="display:flex;align-items:center;gap:10px;margin-bottom:8px;flex-wrap:wrap">
            <span class="badge badge-gray">${RES.escapeHtml(p.brand_name)}</span>
            <span class="badge badge-gray">${RES.escapeHtml(p.item_code)}</span>
            ${p.in_stock ? `<span class="badge badge-green">In Stock (${p.stock_quantity} available)</span>` : `<span class="badge badge-red">Out of Stock</span>`}
          </div>

          <h1 style="margin:0 0 10px;font-size:clamp(1.4rem,2.4vw,1.9rem);line-height:1.25;letter-spacing:-0.02em">${RES.escapeHtml(p.item_name)}</h1>

          <div class="rating-row" style="font-size:0.9rem">
            <span class="stars">${RES.renderStars(p.avg_rating)}</span>
            <strong>${p.avg_rating}</strong>
            <span>(${p.review_count} verified buyer review${p.review_count === 1 ? "" : "s"})</span>
          </div>

          <p style="margin:10px 0 0;color:var(--ink-soft);font-size:0.95rem">${RES.escapeHtml(p.description)}</p>

          <div class="detail-price-box">
            <div style="display:flex;align-items:baseline;gap:12px;flex-wrap:wrap">
              <span class="detail-price">${RES.formatPKR(price)}</span>
              ${orig > price ? `<span class="price-old" style="font-size:1rem">${RES.formatPKR(orig)}</span>` : ""}
              ${saved > 0 ? `<span class="badge badge-red">Save ${RES.formatPKR(saved)}</span>` : ""}
            </div>
            <div style="font-size:0.82rem;color:var(--green);margin-top:6px;font-weight:600">
              Earn +${Math.floor(price / 100)} Loyalty Points on this purchase • Official Brand Warranty Included
            </div>
          </div>

          <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:14px">
            <div class="qty-control">
              <button type="button" onclick="adjustDetailQty(-1)">−</button>
              <span id="detail-qty">1</span>
              <button type="button" onclick="adjustDetailQty(1)">+</button>
            </div>
            <button type="button" class="btn btn-primary btn-lg" style="flex:1;min-width:180px" ${!p.in_stock ? "disabled" : ""}
              onclick="RES.addToCart(${p.item_id}, selectedQty)">
              ${RES.icons.cart} ${p.in_stock ? "Add to Shopping Cart" : "Currently Out of Stock"}
            </button>
          </div>

          <div style="display:flex;gap:10px;flex-wrap:wrap">
            <button type="button" class="btn btn-outline btn-sm" onclick="RES.addToWishlist(${p.item_id})">
              ${RES.icons.heart} ${data.in_wishlist ? "Saved in Wishlist" : "Add to Wishlist"}
            </button>
            <button type="button" class="btn btn-outline btn-sm" onclick="RES.toggleCompare(${p.item_id}, '${RES.escapeHtml(p.item_name).replace(/'/g, "")}')">
              ${RES.icons.compare} ${isCompared ? "In Compare List" : "Compare (Max 3)"}
            </button>
            <button type="button" class="btn btn-soft btn-sm" onclick="openAlertModal()">
              ${RES.icons.bell} Set Price Drop Alert
            </button>
          </div>

          ${estimatorHtml}
        </div>
      </section>

      <!-- Technical Specifications -->
      <section style="padding:18px 0 36px">
        <h2 class="section-title" style="margin-bottom:16px">Technical Specifications</h2>
        <table class="specs-table">
          <tbody>
            <tr><th>Brand</th><td>${RES.escapeHtml(p.brand_name)}</td></tr>
            <tr><th>Category</th><td>${RES.escapeHtml(p.category_name)}</td></tr>
            <tr><th>Capacity / Size</th><td>${RES.escapeHtml(p.capacity || "Standard")}</td></tr>
            ${p.wattage ? `<tr><th>Power Consumption</th><td>${p.wattage} Watts</td></tr>` : ""}
            ${specsRows}
          </tbody>
        </table>
      </section>

      <!-- Verified Customer Reviews (Module 8) -->
      <section style="padding:20px 0 42px;border-top:1px solid var(--border)">
        <h2 class="section-title" style="margin-bottom:20px">Verified Customer Reviews</h2>
        <div class="reviews-grid">
          <div class="panel-card" style="margin:0">
            <div style="font-size:2.4rem;font-weight:800;line-height:1">${p.avg_rating}</div>
            <div class="stars" style="font-size:1.2rem;margin:6px 0">${RES.renderStars(p.avg_rating)}</div>
            <div style="font-size:0.86rem;color:var(--ink-muted);margin-bottom:18px">Based on ${p.review_count} verified purchase review${p.review_count === 1 ? "" : "s"}</div>
            ${renderReviewFormBlock(data)}
          </div>
          <div id="reviews-list-wrap">
            ${renderReviewsList(data.reviews || [])}
          </div>
        </div>
      </section>

      <!-- Related Products -->
      ${
        data.related && data.related.length
          ? `<section style="padding:28px 0 48px;border-top:1px solid var(--border)">
              <h2 class="section-title" style="margin-bottom:20px">Related Appliances</h2>
              <div class="product-grid">${data.related.map((rp) => RES.productCardHtml(rp)).join("")}</div>
            </section>`
          : ""
      }
    `;

    if (p.wattage) bindBillEstimator(p.wattage);
    bindReviewForm(p.item_id);
  } catch (err) {
    root.innerHTML = `<div class="empty-state" style="margin:40px 0"><h3>Product Not Found</h3><p>${RES.escapeHtml(err.message)}</p><a href="/catalog.html" class="btn btn-primary btn-sm" style="margin-top:12px">Back to Catalog</a></div>`;
  }
}

window.switchGalleryImg = function (src, btn) {
  document.getElementById("main-product-img").src = src;
  document.querySelectorAll(".thumb-btn").forEach((b) => b.classList.remove("active"));
  btn.classList.add("active");
};

window.adjustDetailQty = function (delta) {
  if (!currentProduct) return;
  const maxStock = Math.max(1, Number(currentProduct.stock_quantity || 1));
  selectedQty = Math.max(1, Math.min(maxStock, selectedQty + delta));
  document.getElementById("detail-qty").textContent = selectedQty;
};

function bindBillEstimator(wattage) {
  const range = document.getElementById("est-hours-range");
  const num = document.getElementById("est-hours-num");

  function compute(hours) {
    const h = Math.max(1, Math.min(24, Number(hours) || 1));
    const monthlyUnits = (wattage * h * 30) / 1000;
    const monthlyCost = monthlyUnits * currentTariff;
    const dailyCost = monthlyCost / 30;

    document.getElementById("est-units").textContent = `${monthlyUnits.toFixed(1)} kWh`;
    document.getElementById("est-daily").textContent = RES.formatPKR(dailyCost);
    document.getElementById("est-monthly").textContent = RES.formatPKR(monthlyCost);
  }

  range.addEventListener("input", () => {
    num.value = range.value;
    compute(range.value);
  });
  num.addEventListener("input", () => {
    const v = Math.max(1, Math.min(24, Number(num.value) || 1));
    range.value = v;
    compute(v);
  });
  compute(range.value);
}

function renderReviewFormBlock(data) {
  if (!RES.user) {
    return `<p style="font-size:0.86rem;color:var(--ink-soft);margin:0">Sign in to write a review after purchasing this product. <a href="/auth.html" style="color:var(--brand);font-weight:700">Sign In &rarr;</a></p>`;
  }
  if (data.already_reviewed) {
    return `<div class="badge badge-green">You have already reviewed this product. Thank you!</div>`;
  }
  if (!data.can_review) {
    return `<p style="font-size:0.84rem;color:var(--ink-muted);margin:0">Only <strong>Verified Buyers</strong> who have ordered this appliance can submit a rating, preventing fake spam reviews.</p>`;
  }
  return `
    <form id="submit-review-form">
      <div class="form-group">
        <label>Your Star Rating</label>
        <div class="star-picker" id="star-picker">
          ${[1, 2, 3, 4, 5].map((n) => `<button type="button" class="star-pick filled" data-val="${n}">★</button>`).join("")}
        </div>
      </div>
      <div class="form-group">
        <label for="rev-comment">Write Your Experience (+25 Bonus Points)</label>
        <textarea class="textarea" id="rev-comment" required placeholder="Share cooling performance, build quality, or delivery experience..."></textarea>
      </div>
      <button type="submit" class="btn btn-primary" style="width:100%">Publish Verified Review</button>
    </form>
  `;
}

function renderReviewsList(reviews) {
  if (!reviews.length) {
    return `<div class="empty-state"><h3>No Reviews Available</h3><p>Be the first verified buyer to review this appliance and earn 25 loyalty points.</p></div>`;
  }
  return reviews
    .map(
      (r) => `
      <div class="review-card">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:6px;flex-wrap:wrap">
          <div style="display:flex;align-items:center;gap:8px">
            <strong>${RES.escapeHtml(r.reviewer_name)}</strong>
            ${r.is_verified_buyer ? `<span class="badge badge-green">✓ Verified Buyer</span>` : ""}
          </div>
          <span style="font-size:0.78rem;color:var(--ink-muted)">${RES.escapeHtml((r.created_at || "").slice(0, 10))}</span>
        </div>
        <div class="stars" style="margin-bottom:6px">${RES.renderStars(r.rating)}</div>
        <p style="margin:0;color:var(--ink-soft);font-size:0.92rem">${RES.escapeHtml(r.comment)}</p>
      </div>
    `
    )
    .join("");
}

function bindReviewForm(itemId) {
  const picker = document.getElementById("star-picker");
  if (picker) {
    picker.querySelectorAll(".star-pick").forEach((btn) => {
      btn.addEventListener("click", () => {
        selectedRating = Number(btn.dataset.val);
        picker.querySelectorAll(".star-pick").forEach((b) => {
          b.classList.toggle("filled", Number(b.dataset.val) <= selectedRating);
        });
      });
    });
  }

  const form = document.getElementById("submit-review-form");
  if (form) {
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      try {
        const res = await RES.api(`/api/products/${itemId}/reviews`, {
          method: "POST",
          body: { rating: selectedRating, comment: document.getElementById("rev-comment").value.trim() },
        });
        RES.toast(res.message, "success");
        await loadProductPage(itemId);
      } catch (err) {
        RES.toast(err.message, "error");
      }
    });
  }
}

window.openAlertModal = function () {
  if (!currentProduct) return;
  document.getElementById("alert-current-price").textContent = RES.formatPKR(currentProduct.price);
  const suggested = Math.max(1000, Math.round(Number(currentProduct.price) * 0.92));
  document.getElementById("alert-target-input").value = suggested;
  document.getElementById("price-alert-modal").classList.add("open");
};

window.closeAlertModal = function () {
  document.getElementById("price-alert-modal").classList.remove("open");
};
