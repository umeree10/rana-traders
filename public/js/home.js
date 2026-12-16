/*
 * Homepage controller: loads banners, categories, featured/latest appliances,
 * authorized brands, and runs the pure-JS hero banner slider.
 */

let allFeatured = [];
let heroIndex = 0;
let heroTimer = null;

// Clean category SVG icons mapped by slug
const CAT_ICONS = {
  "air-conditioners": `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="2" y="4" width="20" height="9" rx="2"/><line x1="6" y1="9" x2="18" y2="9"/><path d="M7 17c0 1.5-1 2.5-1 3"/><path d="M12 17c0 1.5-1 2.5-1 3"/><path d="M17 17c0 1.5-1 2.5-1 3"/></svg>`,
  refrigerators: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="5" y="2" width="14" height="20" rx="2"/><line x1="5" y1="10" x2="19" y2="10"/><line x1="9" y1="6" x2="9" y2="8"/><line x1="9" y1="13" x2="9" y2="16"/></svg>`,
  "led-tvs": `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="2" y="4" width="20" height="13" rx="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/></svg>`,
  "washing-machines": `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="4" y="2" width="16" height="20" rx="2"/><circle cx="12" cy="13" r="5"/><line x1="4" y1="6" x2="20" y2="6"/></svg>`,
  "kitchen-appliances": `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="2" y="5" width="20" height="14" rx="2"/><rect x="5" y="8" width="10" height="8" rx="1"/><line x1="18" y1="9" x2="18.01" y2="9"/><line x1="18" y1="13" x2="18.01" y2="13"/></svg>`,
  "geysers-heaters": `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="6" y="2" width="12" height="16" rx="3"/><path d="M9 18v4"/><path d="M15 18v4"/><circle cx="12" cy="12" r="2"/></svg>`,
  "small-appliances": `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M6 10h12l-1 10H7L6 10Z"/><path d="M9 10V6a3 3 0 0 1 6 0v4"/></svg>`,
};

document.addEventListener("DOMContentLoaded", async () => {
  await initStoreLayout();

  // Populate trust & smart-tool icons
  document.getElementById("trust-icon-1").innerHTML = RES.icons.shield;
  document.getElementById("trust-icon-2").innerHTML = RES.icons.truck;
  document.getElementById("trust-icon-3").innerHTML = RES.icons.wallet;
  document.getElementById("trust-icon-4").innerHTML = RES.icons.bolt;
  document.getElementById("tool-icon-1").innerHTML = RES.icons.bolt;
  document.getElementById("tool-icon-2").innerHTML = RES.icons.spark;
  document.getElementById("tool-icon-3").innerHTML = RES.icons.compare;

  try {
    const data = await RES.api("/api/home");
    renderHeroBanners(data.banners || []);
    renderCategories(data.categories || []);
    allFeatured = data.featured || [];
    renderFeatured("all");
    renderLatest(data.latest || []);
    renderBrands(data.brands || []);

    const tariffEl = document.getElementById("home-tariff-val");
    if (tariffEl && data.tariff_rate) {
      tariffEl.textContent = `Rs. ${Number(data.tariff_rate).toFixed(2)}/unit`;
    }
  } catch (err) {
    RES.toast("Could not load storefront data: " + err.message, "error");
  }

  // Filter pills above the Featured Appliances grid
  document.querySelectorAll("#featured-tabs .pill-tab").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("#featured-tabs .pill-tab").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      renderFeatured(btn.dataset.cat);
    });
  });
});

function renderHeroBanners(banners) {
  if (!banners.length) return;
  const track = document.getElementById("hero-track");
  const dotsWrap = document.getElementById("hero-dots");

  track.innerHTML = banners
    .map(
      (b, idx) => `
      <div class="hero-slide ${idx === 0 ? "active" : ""}">
        <img class="hero-bg" src="${RES.escapeHtml(b.image_path)}" alt="${RES.escapeHtml(b.title)}" />
        <div class="hero-overlay"></div>
        <div class="hero-content">
          <span class="hero-kicker">${RES.escapeHtml(b.badge_text || "FEATURED")}</span>
          <h1 class="hero-title">${RES.escapeHtml(b.title)}</h1>
          <p class="hero-desc">${RES.escapeHtml(b.subtitle || "")}</p>
          <div class="hero-cta-row">
            <a href="${RES.escapeHtml(b.cta_link || "/catalog.html")}" class="btn btn-primary btn-lg">${RES.escapeHtml(b.cta_text || "Shop Now")}</a>
            <a href="/guide.html" class="btn btn-outline btn-lg">Smart Buying Guide</a>
          </div>
        </div>
      </div>
    `
    )
    .join("");

  dotsWrap.innerHTML = banners
    .map((_, idx) => `<button type="button" class="hero-dot ${idx === 0 ? "active" : ""}" data-idx="${idx}" aria-label="Slide ${idx + 1}"></button>`)
    .join("");

  const slides = track.querySelectorAll(".hero-slide");
  const dots = dotsWrap.querySelectorAll(".hero-dot");

  function goTo(index) {
    heroIndex = (index + slides.length) % slides.length;
    slides.forEach((s, i) => s.classList.toggle("active", i === heroIndex));
    dots.forEach((d, i) => d.classList.toggle("active", i === heroIndex));
  }

  dots.forEach((d) => d.addEventListener("click", () => { goTo(Number(d.dataset.idx)); resetAutoplay(); }));
  document.getElementById("hero-prev").addEventListener("click", () => { goTo(heroIndex - 1); resetAutoplay(); });
  document.getElementById("hero-next").addEventListener("click", () => { goTo(heroIndex + 1); resetAutoplay(); });

  function resetAutoplay() {
    clearInterval(heroTimer);
    if (slides.length > 1) {
      heroTimer = setInterval(() => goTo(heroIndex + 1), 6000);
    }
  }
  resetAutoplay();
}

function renderCategories(categories) {
  const wrap = document.getElementById("home-categories");
  wrap.innerHTML = categories
    .map(
      (c) => `
      <a class="cat-card" href="/catalog.html?category=${encodeURIComponent(c.slug)}">
        <div class="cat-icon-box">${CAT_ICONS[c.slug] || RES.icons.spark}</div>
        <div class="cat-card-name">${RES.escapeHtml(c.category_name)}</div>
        <div class="cat-card-count">${c.product_count} item${c.product_count === 1 ? "" : "s"}</div>
      </a>
    `
    )
    .join("");
}

function renderFeatured(catSlug) {
  const grid = document.getElementById("featured-grid");
  const list = catSlug === "all" ? allFeatured : allFeatured.filter((p) => p.category_slug === catSlug);

  if (!list.length) {
    grid.innerHTML = `<div class="empty-state" style="grid-column:1/-1"><h3>No featured items in this category yet</h3><a href="/catalog.html?category=${encodeURIComponent(catSlug)}" class="btn btn-primary btn-sm" style="margin-top:10px">Browse Full Category</a></div>`;
    return;
  }
  grid.innerHTML = list.map((p) => RES.productCardHtml(p)).join("");
}

function renderLatest(products) {
  const grid = document.getElementById("latest-grid");
  grid.innerHTML = products.map((p) => RES.productCardHtml(p)).join("");
}

function renderBrands(brands) {
  const wrap = document.getElementById("home-brands");
  wrap.innerHTML = brands
    .map(
      (b) => `
      <a class="brand-pill" href="/catalog.html?brand=${encodeURIComponent(b.brand_name)}">
        ${RES.escapeHtml(b.brand_name)}
        <span>${b.product_count} product${b.product_count === 1 ? "" : "s"}</span>
      </a>
    `
    )
    .join("");
}
