/*
 * Comparison Page Script (Pure JavaScript, Zero HTML)
 * Compares up to 3 appliances side-by-side and highlights differing rows.
 */

let compareState = { products: [], spec_keys: [] };

document.addEventListener("DOMContentLoaded", async function () {
  await initStoreLayout();
  await populateQuickAdd();
  await renderCompareTable();

  document.getElementById("diff-only-toggle").addEventListener("change", drawTable);

  document.getElementById("load-popular-compare-btn").addEventListener("click", async function () {
    const res = await RES.api("/api/products?category=air-conditioners");
    const top3 = (res.products || []).slice(0, 3).map(function (p) { return p.item_id; });
    localStorage.setItem("res_compare_ids", JSON.stringify(top3));
    await renderCompareTable();
  });

  document.getElementById("quick-add-compare").addEventListener("change", async function (e) {
    const id = Number(e.target.value);
    if (!id) return;
    e.target.value = "";
    const ids = RES.getCompareIds();
    if (ids.includes(id)) {
      RES.toast("That appliance is already in the comparison table.", "info");
      return;
    }
    if (ids.length >= 3) {
      RES.toast("Maximum 3 products can be compared at once. Remove one first.", "error");
      return;
    }
    RES.toggleCompare(id);
    await renderCompareTable();
  });
});

// Fills the "+ Add an appliance to compare" dropdown with all showroom models
async function populateQuickAdd() {
  try {
    const res = await RES.api("/api/products");
    const sel = document.getElementById("quick-add-compare");
    (res.products || []).forEach(function (p) {
      sel.add(new Option(p.brand_name + " — " + p.item_name + " (" + RES.formatPKR(p.price) + ")", p.item_id));
    });
  } catch (err) {
    // Non-critical dropdown failure
  }
}

// Fetches selected model details (max 3) and draws the comparison table
async function renderCompareTable() {
  const empty = document.getElementById("compare-empty");
  const section = document.getElementById("compare-table-section");
  const ids = RES.getCompareIds();

  if (!ids.length) {
    section.classList.add("hidden");
    empty.classList.remove("hidden");
    return;
  }

  try {
    compareState = await RES.api("/api/products/compare?ids=" + ids.join(","));
    empty.classList.add("hidden");
    section.classList.remove("hidden");
    drawTable();
  } catch (err) {
    RES.toast(err.message, "error");
  }
}

// Draws each specification row and highlights rows where models differ
function drawTable() {
  const products = compareState.products || [];
  if (!products.length) return;

  const headRow = document.getElementById("compare-head-row");
  const tbody = document.getElementById("compare-body");
  const diffOnly = document.getElementById("diff-only-toggle").checked;

  // Keep the first "Appliance" header column and rebuild product header cells
  while (headRow.children.length > 1) {
    headRow.removeChild(headRow.lastElementChild);
  }

  products.forEach(function (p) {
    const cellFrag = RES.cloneTemplate("tpl-compare-head-cell");
    cellFrag.querySelector(".cmp-img").src = p.image || "/images/prod-ac-white.png";
    const link = cellFrag.querySelector(".cmp-name");
    link.href = "/product.html?id=" + p.item_id;
    link.textContent = p.item_name;
    cellFrag.querySelector(".cmp-price").textContent = RES.formatPKR(p.price);

    const cartBtn = cellFrag.querySelector(".cmp-cart-btn");
    cartBtn.disabled = !p.in_stock;
    cartBtn.addEventListener("click", function () {
      RES.addToCart(p.item_id, 1, p.item_name);
    });

    cellFrag.querySelector(".cmp-remove-btn").addEventListener("click", async function () {
      RES.toggleCompare(p.item_id);
      await renderCompareTable();
    });

    headRow.appendChild(cellFrag);
  });

  const baseRows = [
    { label: "Brand", values: products.map(function (p) { return p.brand_name; }) },
    { label: "Category", values: products.map(function (p) { return p.category_name; }) },
    { label: "Price (PKR)", values: products.map(function (p) { return RES.formatPKR(p.price); }) },
    { label: "Stock Status", values: products.map(function (p) { return p.in_stock ? "In Stock (" + p.stock_quantity + ")" : "Out of Stock"; }) },
    { label: "Capacity / Size", values: products.map(function (p) { return p.capacity || "—"; }) },
    { label: "Power Consumption", values: products.map(function (p) { return p.wattage ? p.wattage + " Watts" : "—"; }) },
    { label: "Customer Rating", values: products.map(function (p) { return p.avg_rating + " / 5 (" + p.review_count + " reviews)"; }) },
  ];

  const specRows = (compareState.spec_keys || []).map(function (key) {
    return {
      label: key,
      values: products.map(function (p) { return (p.specs && p.specs[key]) || "—"; }),
    };
  });

  tbody.replaceChildren();
  const allRows = baseRows.concat(specRows);

  allRows.forEach(function (row) {
    const unique = new Set(row.values.map(function (v) { return String(v).trim().toLowerCase(); }));
    const isDiff = products.length > 1 && unique.size > 1;
    if (diffOnly && !isDiff) return;

    const trFrag = RES.cloneTemplate("tpl-compare-row");
    const tr = trFrag.querySelector("tr");
    if (isDiff) tr.classList.add("diff-row");
    trFrag.querySelector(".cmp-row-label").textContent = row.label;
    trFrag.querySelector(".cmp-diff-badge").classList.toggle("hidden", !isDiff);

    row.values.forEach(function (val) {
      const td = document.createElement("td");
      td.textContent = String(val);
      tr.appendChild(td);
    });
    tbody.appendChild(trFrag);
  });
}
