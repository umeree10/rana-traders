/*
 * Catalog page logic: syncs URL query params with sidebar filters,
 * fetches dynamic filtered & sorted results, and renders clean empty states.
 */

document.addEventListener("DOMContentLoaded", async () => {
  await initStoreLayout();
  await populateFilterDropdowns();
  readQueryParamsIntoForm();
  await loadCatalog();

  // Trigger instant updates when dropdowns or checkboxes change
  ["f-category", "f-brand", "f-capacity", "f-rating", "f-instock", "f-sort"].forEach((id) => {
    document.getElementById(id).addEventListener("change", () => loadCatalog());
  });

  document.getElementById("apply-filters-btn").addEventListener("click", () => loadCatalog());

  document.getElementById("f-q").addEventListener("keydown", (e) => {
    if (e.key === "Enter") loadCatalog();
  });

  document.getElementById("clear-filters-btn").addEventListener("click", () => {
    document.getElementById("f-q").value = "";
    document.getElementById("f-category").value = "";
    document.getElementById("f-brand").value = "";
    document.getElementById("f-capacity").value = "";
    document.getElementById("f-min").value = "";
    document.getElementById("f-max").value = "";
    document.getElementById("f-rating").value = "";
    document.getElementById("f-instock").checked = false;
    document.getElementById("f-sort").value = "featured";
    window.history.replaceState({}, "", "/catalog.html");
    loadCatalog();
  });
});

async function populateFilterDropdowns() {
  const [catRes, brandRes] = await Promise.all([RES.api("/api/categories"), RES.api("/api/brands")]);
  const catSel = document.getElementById("f-category");
  const brandSel = document.getElementById("f-brand");

  (catRes.categories || []).forEach((c) => {
    catSel.insertAdjacentHTML("beforeend", `<option value="${RES.escapeHtml(c.slug)}">${RES.escapeHtml(c.category_name)} (${c.product_count})</option>`);
  });

  (brandRes.brands || []).forEach((b) => {
    brandSel.insertAdjacentHTML("beforeend", `<option value="${RES.escapeHtml(b.brand_name)}">${RES.escapeHtml(b.brand_name)} (${b.product_count})</option>`);
  });
}

function readQueryParamsIntoForm() {
  const params = new URLSearchParams(window.location.search);
  if (params.get("q")) document.getElementById("f-q").value = params.get("q");
  if (params.get("category")) document.getElementById("f-category").value = params.get("category");
  if (params.get("brand")) document.getElementById("f-brand").value = params.get("brand");
  if (params.get("sort")) document.getElementById("f-sort").value = params.get("sort");
}

async function loadCatalog() {
  const params = new URLSearchParams();
  const q = document.getElementById("f-q").value.trim();
  const cat = document.getElementById("f-category").value;
  const brand = document.getElementById("f-brand").value;
  const cap = document.getElementById("f-capacity").value;
  const minP = document.getElementById("f-min").value.trim();
  const maxP = document.getElementById("f-max").value.trim();
  const minR = document.getElementById("f-rating").value;
  const inStock = document.getElementById("f-instock").checked;
  const sort = document.getElementById("f-sort").value;

  if (q) params.set("q", q);
  if (cat) params.set("category", cat);
  if (brand) params.set("brand", brand);
  if (cap) params.set("capacity", cap);
  if (minP) params.set("min_price", minP);
  if (maxP) params.set("max_price", maxP);
  if (minR) params.set("min_rating", minR);
  if (inStock) params.set("in_stock", "1");
  if (sort) params.set("sort", sort);

  // Update page title based on active filter
  const catText = document.getElementById("f-category").selectedOptions[0]?.textContent.split(" (")[0] || "All Appliances";
  const heading = q ? `Search Results for "${q}"` : brand ? `${brand} Appliances` : cat ? catText : "Browse Home Appliances";
  document.getElementById("catalog-heading").textContent = heading;
  document.getElementById("catalog-crumb").textContent = heading;

  const grid = document.getElementById("catalog-grid");
  const countEl = document.getElementById("catalog-count");

  try {
    const data = await RES.api(`/api/products?${params.toString()}`);

    // Populate capacity dropdown once from real inventory
    const capSel = document.getElementById("f-capacity");
    if (capSel.options.length <= 1 && data.capacities) {
      data.capacities.forEach((c) => {
        capSel.insertAdjacentHTML("beforeend", `<option value="${RES.escapeHtml(c)}">${RES.escapeHtml(c)}</option>`);
      });
    }

    countEl.textContent = `Showing ${data.total} appliance${data.total === 1 ? "" : "s"}`;

    if (!data.products.length) {
      grid.innerHTML = `
        <div class="empty-state" style="grid-column:1/-1">
          <h3>No Products Found</h3>
          <p>Try widening your price range or clearing a filter to see more authentic appliances.</p>
          <button type="button" class="btn btn-primary btn-sm" style="margin-top:10px" onclick="document.getElementById('clear-filters-btn').click()">Clear All Filters</button>
        </div>
      `;
      return;
    }

    grid.innerHTML = data.products.map((p) => RES.productCardHtml(p)).join("");
  } catch (err) {
    RES.toast(err.message, "error");
  }
}
