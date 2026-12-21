/*
 * Catalog Page Script (Pure JavaScript, Zero HTML)
 * Loads products, filter dropdowns, and header session IN PARALLEL so appliances
 * appear immediately without waiting on multiple sequential requests.
 */

let initialUrlOverrides = null;

document.addEventListener("DOMContentLoaded", async function () {
  const urlParams = new URLSearchParams(window.location.search);
  initialUrlOverrides = {
    q: urlParams.get("q") || "",
    category: urlParams.get("category") || "",
    brand: urlParams.get("brand") || "",
    sort: urlParams.get("sort") || "",
  };
  if (initialUrlOverrides.q) document.getElementById("f-q").value = initialUrlOverrides.q;
  if (initialUrlOverrides.sort) document.getElementById("f-sort").value = initialUrlOverrides.sort;

  // Run layout/session, filter dropdowns, and product list simultaneously!
  const layoutPromise = initStoreLayout();
  const dropdownsPromise = populateFilterDropdowns().then(function () {
    readQueryParamsIntoForm();
    initialUrlOverrides = null;
    updateCatalogHeading();
  });
  const productsPromise = loadCatalog();

  await Promise.all([layoutPromise, dropdownsPromise, productsPromise]);
  RES.syncWishlistButtons();

  // Mobile 3-line hamburger button and slide-out filter drawer controls
  const sidebar = document.getElementById("filter-sidebar");
  const backdrop = document.getElementById("filter-drawer-backdrop");
  const openBtn = document.getElementById("open-filters-btn");
  const closeBtn = document.getElementById("close-filters-btn");

  function openFilterDrawer() {
    if (!sidebar || !backdrop) return;
    sidebar.classList.add("open");
    backdrop.classList.add("open");
    document.body.style.overflow = "hidden";
    if (openBtn) openBtn.setAttribute("aria-expanded", "true");
  }

  function closeFilterDrawer() {
    if (!sidebar || !backdrop) return;
    sidebar.classList.remove("open");
    backdrop.classList.remove("open");
    document.body.style.overflow = "";
    if (openBtn) openBtn.setAttribute("aria-expanded", "false");
  }

  if (openBtn) openBtn.addEventListener("click", openFilterDrawer);
  if (closeBtn) closeBtn.addEventListener("click", closeFilterDrawer);
  if (backdrop) backdrop.addEventListener("click", closeFilterDrawer);
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") closeFilterDrawer();
  });

  const instantIds = ["f-category", "f-brand", "f-capacity", "f-rating", "f-instock", "f-sort"];
  instantIds.forEach(function (id) {
    document.getElementById(id).addEventListener("change", function () {
      initialUrlOverrides = null;
      loadCatalog();
    });
  });

  document.getElementById("apply-filters-btn").addEventListener("click", function () {
    initialUrlOverrides = null;
    loadCatalog();
    closeFilterDrawer();
  });

  document.getElementById("f-q").addEventListener("keydown", function (e) {
    if (e.key === "Enter") {
      initialUrlOverrides = null;
      loadCatalog();
      closeFilterDrawer();
    }
  });

  function resetAllFilters() {
    initialUrlOverrides = null;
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
    closeFilterDrawer();
  }

  document.getElementById("clear-filters-btn").addEventListener("click", resetAllFilters);
  document.getElementById("catalog-empty-reset").addEventListener("click", resetAllFilters);
});

// Loads dropdown lists for Categories and Brands from the backend
async function populateFilterDropdowns() {
  const results = await Promise.all([RES.api("/api/categories"), RES.api("/api/brands")]);
  const catSel = document.getElementById("f-category");
  const brandSel = document.getElementById("f-brand");

  (results[0].categories || []).forEach(function (c) {
    catSel.add(new Option(c.category_name + " (" + c.product_count + ")", c.slug));
  });

  (results[1].brands || []).forEach(function (b) {
    brandSel.add(new Option(b.brand_name + " (" + b.product_count + ")", b.brand_name));
  });
}

// Copies URL parameters like ?category=air-conditioners into the sidebar filter inputs
function readQueryParamsIntoForm() {
  const params = new URLSearchParams(window.location.search);
  if (params.get("q")) document.getElementById("f-q").value = params.get("q");
  if (params.get("category")) document.getElementById("f-category").value = params.get("category");
  if (params.get("brand")) document.getElementById("f-brand").value = params.get("brand");
  if (params.get("sort")) document.getElementById("f-sort").value = params.get("sort");
}

function updateCatalogHeading() {
  const q = document.getElementById("f-q").value.trim();
  const catSel = document.getElementById("f-category");
  const cat = catSel.value || (initialUrlOverrides ? initialUrlOverrides.category : "");
  const brand = document.getElementById("f-brand").value || (initialUrlOverrides ? initialUrlOverrides.brand : "");
  const catText = catSel.selectedOptions[0] && catSel.value
    ? catSel.selectedOptions[0].textContent.split(" (")[0]
    : cat.replace(/-/g, " ").replace(/\b\w/g, function (c) { return c.toUpperCase(); });
  const heading = q ? 'Search Results for "' + q + '"' : brand ? brand + " Appliances" : cat ? catText : "Browse Home Appliances";
  document.getElementById("catalog-heading").textContent = heading;
  document.getElementById("catalog-crumb").textContent = heading;
}

// Updates the small active filter badge shown on the mobile hamburger button
function updateActiveFilterCount(count) {
  const badge = document.getElementById("active-filter-count");
  if (!badge) return;
  badge.textContent = String(count);
  badge.classList.toggle("hidden", count === 0);
}

// Fetches filtered/sorted appliances from /api/products and renders each card
async function loadCatalog() {
  const params = new URLSearchParams();
  const q = document.getElementById("f-q").value.trim();
  const cat = document.getElementById("f-category").value || (initialUrlOverrides ? initialUrlOverrides.category : "");
  const brand = document.getElementById("f-brand").value || (initialUrlOverrides ? initialUrlOverrides.brand : "");
  const cap = document.getElementById("f-capacity").value;
  const minP = document.getElementById("f-min").value.trim();
  const maxP = document.getElementById("f-max").value.trim();
  const minR = document.getElementById("f-rating").value;
  const inStock = document.getElementById("f-instock").checked;
  const sort = document.getElementById("f-sort").value;

  let activeCount = 0;
  if (q) { params.set("q", q); activeCount++; }
  if (cat) { params.set("category", cat); activeCount++; }
  if (brand) { params.set("brand", brand); activeCount++; }
  if (cap) { params.set("capacity", cap); activeCount++; }
  if (minP) { params.set("min_price", minP); activeCount++; }
  if (maxP) { params.set("max_price", maxP); activeCount++; }
  if (minR) { params.set("min_rating", minR); activeCount++; }
  if (inStock) { params.set("in_stock", "1"); activeCount++; }
  if (sort) params.set("sort", sort);
  updateActiveFilterCount(activeCount);
  updateCatalogHeading();

  const grid = document.getElementById("catalog-grid");
  const empty = document.getElementById("catalog-empty");
  const countEl = document.getElementById("catalog-count");

  try {
    const data = await RES.api("/api/products?" + params.toString());

    const capSel = document.getElementById("f-capacity");
    if (capSel.options.length <= 1 && data.capacities) {
      data.capacities.forEach(function (c) {
        capSel.add(new Option(c, c));
      });
    }

    countEl.textContent = "Showing " + data.total + (data.total === 1 ? " appliance" : " appliances");
    grid.replaceChildren();

    if (!data.products || !data.products.length) {
      empty.classList.remove("hidden");
      return;
    }

    empty.classList.add("hidden");
    data.products.forEach(function (p) {
      grid.appendChild(RES.buildProductCard(p));
    });
  } catch (err) {
    RES.toast(err.message, "error");
  }
}
