/*
 * Smart Appliance Buying Guide controller (FR-246 to FR-250).
 * Accessible to both guest visitors and logged-in customers.
 */

const guideAnswers = {
  category: "air-conditioners",
  room_size: "Medium",
};

document.addEventListener("DOMContentLoaded", async () => {
  await initStoreLayout();

  // Interactive selection buttons for category and room size
  document.querySelectorAll(".guide-choice").forEach((btn) => {
    btn.addEventListener("click", () => {
      const group = btn.dataset.group;
      guideAnswers[group] = btn.dataset.val;
      document.querySelectorAll(`.guide-choice[data-group="${group}"]`).forEach((b) => b.classList.remove("selected"));
      btn.classList.add("selected");
    });
  });

  document.getElementById("buying-guide-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    await fetchRecommendations();
  });
});

async function fetchRecommendations() {
  const wrap = document.getElementById("guide-results-wrap");
  wrap.innerHTML = `<div style="text-align:center;padding:30px;color:var(--ink-muted)">Matching your preferences with live stock...</div>`;

  try {
    const res = await RES.api("/api/buying-guide", {
      method: "POST",
      body: {
        category: guideAnswers.category,
        room_size: guideAnswers.room_size,
        budget: document.getElementById("guide-budget").value,
        brand: document.getElementById("guide-brand").value,
      },
    });

    const list = res.recommendations || [];
    if (!list.length) {
      wrap.innerHTML = `<div class="empty-state"><h3>No matching products available right now</h3><p>Try picking "Show Everything" or increasing your budget.</p></div>`;
      return;
    }

    wrap.innerHTML = `
      <div class="section-head" style="margin-bottom:18px">
        <div>
          <div class="section-eyebrow">Personalized Matches</div>
          <h2 class="section-title">Top Recommended Appliances for You</h2>
          ${res.relaxed_note ? `<p class="section-sub" style="color:var(--amber)">${RES.escapeHtml(res.relaxed_note)}</p>` : ""}
        </div>
      </div>

      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(340px,1fr));gap:20px">
        ${list
          .map(
            (p) => `
          <div class="panel-card" style="margin:0;display:flex;flex-direction:column;gap:14px">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:10px">
              <span class="badge badge-green">${p.match_score}% Match Score</span>
              <span class="badge badge-gray">${RES.escapeHtml(p.brand_name)}</span>
            </div>
            <div style="display:flex;gap:16px;align-items:center">
              <img src="${RES.escapeHtml(p.image)}" alt="" style="width:96px;height:86px;object-fit:contain;border:1px solid var(--border);border-radius:8px;padding:6px;background:#fff" />
              <div style="flex:1">
                <a href="/product.html?id=${p.item_id}" style="font-weight:800;font-size:0.98rem;display:block;margin-bottom:4px">${RES.escapeHtml(p.item_name)}</a>
                <div style="font-size:1.15rem;font-weight:800;color:var(--brand)">${RES.formatPKR(p.price)}</div>
              </div>
            </div>
            <div style="background:var(--bg-soft);border-radius:8px;padding:12px 14px;flex:1">
              <div style="font-size:0.78rem;font-weight:700;text-transform:uppercase;color:var(--ink-muted);margin-bottom:6px">Why this matches your needs</div>
              <ul style="margin:0;padding-left:18px;font-size:0.86rem;color:var(--ink-soft);display:flex;flex-direction:column;gap:4px">
                ${(p.match_reasons || []).map((r) => `<li>${RES.escapeHtml(r)}</li>`).join("")}
              </ul>
            </div>
            <div style="display:flex;gap:8px">
              <a href="/product.html?id=${p.item_id}" class="btn btn-outline btn-sm" style="flex:1">View &amp; Estimate Bill</a>
              <button type="button" class="btn btn-primary btn-sm" style="flex:1" onclick="RES.addToCart(${p.item_id})">Add to Cart</button>
            </div>
          </div>
        `
          )
          .join("")}
      </div>
    `;
    wrap.scrollIntoView({ behavior: "smooth", block: "start" });
  } catch (err) {
    RES.toast(err.message, "error");
  }
}
