/*
 * Side-by-side appliance comparison (up to 3 models) with automatic difference highlighting.
 */

let compareState = { products: [], spec_keys: [] };

document.addEventListener("DOMContentLoaded", async () => {
  await initStoreLayout();
  await populateQuickAdd();
  await renderCompareTable();

  document.getElementById("diff-only-toggle").addEventListener("change", drawTable);
  document.getElementById("quick-add-compare").addEventListener("change", async (e) => {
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

async function populateQuickAdd() {
  try {
    const res = await RES.api("/api/products");
    const sel = document.getElementById("quick-add-compare");
    (res.products || []).forEach((p) => {
      sel.insertAdjacentHTML(
        "beforeend",
        `<option value="${p.item_id}">${RES.escapeHtml(p.brand_name)} — ${RES.escapeHtml(p.item_name)} (${RES.formatPKR(p.price)})</option>`
      );
    });
  } catch {
    // Non-critical dropdown failure
  }
}

async function renderCompareTable() {
  const root = document.getElementById("compare-root");
  const ids = RES.getCompareIds();
  if (!ids.length) {
    root.innerHTML = `
      <div class="empty-state">
        <h3>No Appliances Selected Yet</h3>
        <p>Use the "+ Add an appliance to compare" dropdown above, or click the Compare icon on any product card (up to 3 items).</p>
        <div style="display:flex;justify-content:center;gap:10px;margin-top:14px">
          <button type="button" class="btn btn-primary btn-sm" onclick="loadPopularCompare()">Compare Popular Inverter ACs</button>
          <a href="/catalog.html" class="btn btn-outline btn-sm">Browse Catalog</a>
        </div>
      </div>
    `;
    return;
  }

  try {
    compareState = await RES.api(`/api/products/compare?ids=${ids.join(",")}`);
    drawTable();
  } catch (err) {
    RES.toast(err.message, "error");
  }
}

window.loadPopularCompare = async function () {
  const res = await RES.api("/api/products?category=air-conditioners");
  const top3 = (res.products || []).slice(0, 3).map((p) => p.item_id);
  localStorage.setItem("res_compare_ids", JSON.stringify(top3));
  await renderCompareTable();
};

window.removeComparedItem = async function (id) {
  RES.toggleCompare(id);
  await renderCompareTable();
};

function drawTable() {
  const root = document.getElementById("compare-root");
  const products = compareState.products || [];
  if (!products.length) return;

  const diffOnly = document.getElementById("diff-only-toggle").checked;

  const baseRows = [
    { label: "Brand", values: products.map((p) => p.brand_name) },
    { label: "Category", values: products.map((p) => p.category_name) },
    { label: "Price (PKR)", values: products.map((p) => RES.formatPKR(p.price)) },
    { label: "Stock Status", values: products.map((p) => (p.in_stock ? `In Stock (${p.stock_quantity})` : "Out of Stock")) },
    { label: "Capacity / Size", values: products.map((p) => p.capacity || "—") },
    { label: "Power Consumption", values: products.map((p) => (p.wattage ? `${p.wattage} Watts` : "—")) },
    { label: "Customer Rating", values: products.map((p) => `${p.avg_rating} / 5 (${p.review_count} reviews)`) },
  ];

  const specRows = (compareState.spec_keys || []).map((key) => ({
    label: key,
    values: products.map((p) => (p.specs && p.specs[key]) || "—"),
  }));

  const allRows = [...baseRows, ...specRows];
  const rowsHtml = allRows
    .map((row) => {
      const uniqueVals = new Set(row.values.map((v) => String(v).trim().toLowerCase()));
      const isDiff = products.length > 1 && uniqueVals.size > 1;
      if (diffOnly && !isDiff) return "";
      return `
        <tr class="${isDiff ? "diff-row" : ""}">
          <th>${RES.escapeHtml(row.label)} ${isDiff ? `<span class="badge badge-amber" style="margin-left:6px;font-size:0.65rem">Diff</span>` : ""}</th>
          ${row.values.map((v) => `<td>${RES.escapeHtml(v)}</td>`).join("")}
        </tr>
      `;
    })
    .join("");

  root.innerHTML = `
    <div style="font-size:0.84rem;color:var(--ink-muted);margin-bottom:10px">
      Highlighted rows in soft amber mark specifications that differ between your selected appliances.
    </div>
    <div class="compare-wrap">
      <table class="compare-table">
        <thead>
          <tr>
            <th>Appliance</th>
            ${products
              .map(
                (p) => `
              <td style="text-align:center;background:var(--surface)">
                <div style="background:#fff;border:1px solid var(--border);border-radius:8px;padding:10px;width:140px;height:120px;margin:0 auto 10px;display:grid;place-items:center">
                  <img src="${RES.escapeHtml(p.image)}" alt="" style="max-height:100px;object-fit:contain" />
                </div>
                <a href="/product.html?id=${p.item_id}" style="font-weight:700;display:block;margin-bottom:6px">${RES.escapeHtml(p.item_name)}</a>
                <div style="font-size:1.05rem;font-weight:800;color:var(--brand);margin-bottom:10px">${RES.formatPKR(p.price)}</div>
                <div style="display:flex;justify-content:center;gap:6px">
                  <button type="button" class="btn btn-primary btn-sm" ${!p.in_stock ? "disabled" : ""} onclick="RES.addToCart(${p.item_id})">Add to Cart</button>
                  <button type="button" class="btn btn-outline btn-sm" onclick="removeComparedItem(${p.item_id})">Remove</button>
                </div>
              </td>
            `
              )
              .join("")}
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    </div>
  `;
}
