/*
 * Homepage Script (Pure JavaScript, Zero HTML)
 * Loads hero slides, categories, popular appliances, latest stock, and brands.
 */

let allFeatured = [];
let heroIndex = 0;
let heroTimer = null;

// Runs once the homepage finishes loading: fetches banners, categories, products & brands in parallel with session check
document.addEventListener("DOMContentLoaded", async function () {
  const layoutPromise = initStoreLayout();
  const homePromise = RES.api("/api/home");

  try {
    const data = await homePromise;
    renderHeroBanners(data.banners || []);
    renderCategories(data.categories || []);
    allFeatured = data.featured || [];
    renderFeatured("all");
    renderLatest(data.latest || []);
    renderBrands(data.brands || []);

    const tariffEl = document.getElementById("home-tariff-val");
    if (tariffEl && data.tariff_rate) {
      tariffEl.textContent = "Rs. " + Number(data.tariff_rate).toFixed(2) + "/unit";
    }
  } catch (err) {
    RES.toast("Could not load storefront data: " + err.message, "error");
  }

  await layoutPromise;
  RES.syncWishlistButtons();

  // Category filter pills above Popular Appliances
  const tabs = document.querySelectorAll("#featured-tabs .pill-tab");
  tabs.forEach(function (btn) {
    btn.addEventListener("click", function () {
      tabs.forEach(function (b) { b.classList.remove("active"); });
      btn.classList.add("active");
      renderFeatured(btn.getAttribute("data-cat"));
    });
  });
});

// Builds the split editorial hero slider and starts 6-second auto-slide
function renderHeroBanners(banners) {
  if (!banners.length) return;
  const track = document.getElementById("hero-track");
  const dotsWrap = document.getElementById("hero-dots");
  track.replaceChildren();
  dotsWrap.replaceChildren();

  banners.forEach(function (b, idx) {
    const slideFrag = RES.cloneTemplate("tpl-hero-slide");
    const slide = slideFrag.querySelector(".hero-slide");
    if (idx === 0) slide.classList.add("active");

    const bg = slideFrag.querySelector(".hero-bg");
    bg.src = b.image_path;
    bg.alt = b.title || "Showroom Banner";

    const kicker = slideFrag.querySelector(".hero-kicker");
    if (kicker) kicker.textContent = b.badge_text || "";
    slideFrag.querySelector(".hero-title").textContent = b.title || "";
    const desc = slideFrag.querySelector(".hero-desc");
    if (desc) desc.textContent = b.subtitle || "";

    const cta = slideFrag.querySelector(".hero-cta-link");
    cta.href = b.cta_link || "/catalog.html";
    cta.textContent = b.cta_text || "Shop Now";
    track.appendChild(slideFrag);

    const dotFrag = RES.cloneTemplate("tpl-hero-dot");
    const dot = dotFrag.querySelector(".hero-dot");
    if (idx === 0) dot.classList.add("active");
    dot.setAttribute("aria-label", "Slide " + (idx + 1));
    dot.addEventListener("click", function () {
      goTo(idx);
      resetAutoplay();
    });
    dotsWrap.appendChild(dotFrag);
  });

  const slides = track.querySelectorAll(".hero-slide");
  const dots = dotsWrap.querySelectorAll(".hero-dot");

  function goTo(index) {
    heroIndex = (index + slides.length) % slides.length;
    slides.forEach(function (s, i) { s.classList.toggle("active", i === heroIndex); });
    dots.forEach(function (d, i) { d.classList.toggle("active", i === heroIndex); });
  }

  document.getElementById("hero-prev").addEventListener("click", function () {
    goTo(heroIndex - 1);
    resetAutoplay();
  });
  document.getElementById("hero-next").addEventListener("click", function () {
    goTo(heroIndex + 1);
    resetAutoplay();
  });

  function resetAutoplay() {
    clearInterval(heroTimer);
    if (slides.length > 1) {
      heroTimer = setInterval(function () {
        goTo(heroIndex + 1);
      }, 6000);
    }
  }
  resetAutoplay();
}

// Renders the single-row department bar cleanly without artificial numbering
function renderCategories(categories) {
  const wrap = document.getElementById("home-categories");
  wrap.replaceChildren();

  categories.forEach(function (c) {
    const node = RES.cloneTemplate("tpl-cat-card");
    node.querySelector(".cat-card").href = "/catalog.html?category=" + encodeURIComponent(c.slug);
    node.querySelector(".cat-card-name").textContent = c.category_name;
    node.querySelector(".cat-card-count").textContent = c.product_count + (c.product_count === 1 ? " model" : " models");
    wrap.appendChild(node);
  });
}

// Filters Popular Appliances grid when user clicks a department tab
function renderFeatured(catSlug) {
  const grid = document.getElementById("featured-grid");
  const empty = document.getElementById("featured-empty");
  const emptyLink = document.getElementById("featured-empty-link");

  const list = catSlug === "all"
    ? allFeatured
    : allFeatured.filter(function (p) { return p.category_slug === catSlug; });

  grid.replaceChildren();
  if (!list.length) {
    emptyLink.href = "/catalog.html?category=" + encodeURIComponent(catSlug);
    empty.classList.remove("hidden");
    return;
  }

  empty.classList.add("hidden");
  list.forEach(function (p) {
    grid.appendChild(RES.buildProductCard(p));
  });
}

// Renders Section 04: Latest Arrivals strip
function renderLatest(products) {
  const grid = document.getElementById("latest-grid");
  grid.replaceChildren();
  products.forEach(function (p) {
    grid.appendChild(RES.buildProductCard(p));
  });
}

// Renders Section 05: Authorized Brand Partners wordmark wall
function renderBrands(brands) {
  const wrap = document.getElementById("home-brands");
  wrap.replaceChildren();

  brands.forEach(function (b) {
    const node = RES.cloneTemplate("tpl-brand-pill");
    node.querySelector(".brand-pill").href = "/catalog.html?brand=" + encodeURIComponent(b.brand_name);
    node.querySelector(".brand-pill-name").textContent = b.brand_name;
    node.querySelector(".brand-pill-count").textContent = b.product_count + (b.product_count === 1 ? " product" : " products");
    wrap.appendChild(node);
  });
}
