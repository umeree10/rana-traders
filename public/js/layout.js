/*
 * Shared Rana Traders storefront layout:
 * Top showroom bar, sticky header with RT monogram logo, live search suggestions,
 * Light/Dark mode switch, category menu, compare tray, footer, and WhatsApp chat button.
 */

async function initStoreLayout() {
  const headerMount = document.getElementById("site-header-mount");
  const footerMount = document.getElementById("site-footer-mount");
  const currentPath = window.location.pathname;

  if (headerMount) {
    headerMount.innerHTML = `
      <div class="utility-bar">
        <div class="container utility-inner">
          <div class="utility-left">
            <span class="utility-item">${RES.icons.phone} Call / WhatsApp: 0300-7780200</span>
            <span class="utility-item">KallurKot Main Bazaar Showroom • Open Daily 9 AM – 9 PM</span>
          </div>
          <div class="utility-right">
            <a href="/guide.html">Buying Guide</a>
            <a href="/compare.html">Compare Models</a>
            <a href="/account.html#orders">Track Order</a>
            <a href="/support.html">Help &amp; FAQs</a>
          </div>
        </div>
      </div>

      <header class="site-header">
        <div class="container header-main">
          <a href="/index.html" class="brand-logo">
            <div class="brand-mark-svg">${RES.rtLogoSvg(42)}</div>
            <div class="brand-text">
              <span class="brand-name">Rana Traders</span>
              <span class="brand-sub">Genuine Home Appliances</span>
            </div>
          </a>

          <div class="header-search">
            <form class="search-form" id="global-search-form" autocomplete="off">
              <input type="text" id="global-search-input" placeholder="Search inverter ACs, Dawlance fridges, QLED TVs, brands..." />
              <button type="submit" class="search-btn">${RES.icons.search}<span>Search</span></button>
            </form>
            <div class="search-dropdown" id="search-suggestions"></div>
          </div>

          <div class="header-actions" id="header-actions-area">
            <button type="button" class="icon-action theme-toggle-btn" onclick="RES.toggleTheme()" aria-label="Toggle light and dark theme"></button>
            <a href="/account.html#wishlist" class="icon-action" title="Saved Wishlist">
              ${RES.icons.heart}
              <span class="action-label">Wishlist</span>
            </a>
            <a href="/cart.html" class="icon-action" title="Shopping Cart">
              ${RES.icons.cart}
              <span class="action-label">Cart</span>
              <span class="count-pill hidden" id="header-cart-badge">0</span>
            </a>
            <a href="/auth.html" class="icon-action" id="header-user-link">
              ${RES.icons.user}
              <span class="action-label" id="header-user-label">Sign In</span>
            </a>
          </div>
        </div>

        <nav class="category-nav" aria-label="Store departments">
          <div class="container category-nav-inner">
            <a href="/catalog.html" class="nav-link ${currentPath.includes("catalog") && !window.location.search ? "active" : ""}">All Appliances</a>
            <a href="/catalog.html?category=air-conditioners" class="nav-link">Air Conditioners</a>
            <a href="/catalog.html?category=refrigerators" class="nav-link">Refrigerators</a>
            <a href="/catalog.html?category=led-tvs" class="nav-link">LED TVs</a>
            <a href="/catalog.html?category=washing-machines" class="nav-link">Washing Machines</a>
            <a href="/catalog.html?category=kitchen-appliances" class="nav-link">Kitchen</a>
            <a href="/catalog.html?category=geysers-heaters" class="nav-link">Geysers</a>
            <a href="/catalog.html?category=small-appliances" class="nav-link">Small Appliances</a>
            <a href="/guide.html" class="nav-link nav-link-accent ${currentPath.includes("guide") ? "active" : ""}">
              ${RES.icons.spark} Buying Guide
            </a>
          </div>
        </nav>
      </header>
    `;
  }

  if (footerMount) {
    footerMount.innerHTML = `
      <footer class="site-footer">
        <div class="container">
          <div class="footer-grid">
            <div>
              <div class="brand-logo" style="margin-bottom:14px">
                <div class="brand-mark-svg">${RES.rtLogoSvg(40)}</div>
                <div class="brand-text">
                  <span class="brand-name" style="color:#fff">Rana Traders</span>
                  <span class="brand-sub" style="color:#9ca3af">Rana Traders (Private) Ltd</span>
                </div>
              </div>
              <p style="font-size:0.86rem;color:#9ca3af;margin:0 0 14px;max-width:320px">
                Trusted showroom for genuine home appliances across Punjab and Pakistan — official brand warranties, transparent monthly bill estimates, and doorstep delivery.
              </p>
              <div style="font-size:0.83rem;color:#cbd5e1;display:flex;flex-direction:column;gap:5px">
                <span>Showroom: 574C+W49, Main Bazaar, KallurKot, Punjab</span>
                <span>Helpline / WhatsApp: 0300-7780200</span>
                <span>Timings: Monday – Sunday, 9:00 AM – 9:00 PM</span>
              </div>
            </div>

            <div>
              <h4 class="footer-heading">Shop by Category</h4>
              <ul class="footer-links">
                <li><a href="/catalog.html?category=air-conditioners">Inverter Air Conditioners</a></li>
                <li><a href="/catalog.html?category=refrigerators">Refrigerators</a></li>
                <li><a href="/catalog.html?category=led-tvs">4K QLED &amp; Smart TVs</a></li>
                <li><a href="/catalog.html?category=washing-machines">Washing Machines</a></li>
                <li><a href="/catalog.html?category=kitchen-appliances">Kitchen &amp; Microwaves</a></li>
                <li><a href="/catalog.html?category=geysers-heaters">Water Geysers</a></li>
              </ul>
            </div>

            <div>
              <h4 class="footer-heading">Customer Tools</h4>
              <ul class="footer-links">
                <li><a href="/guide.html">Appliance Buying Guide</a></li>
                <li><a href="/compare.html">Compare Appliances</a></li>
                <li><a href="/account.html#loyalty">Loyalty Rewards</a></li>
                <li><a href="/account.html#alerts">Price Drop Alerts</a></li>
                <li><a href="/account.html#orders">Order Tracking</a></li>
              </ul>
            </div>

            <div>
              <h4 class="footer-heading">Customer Care</h4>
              <ul class="footer-links">
                <li><a href="/support.html">Frequently Asked Questions</a></li>
                <li><a href="/support.html#contact">Contact Showroom</a></li>
                <li><a href="/auth.html">Sign In / Create Account</a></li>
                <li><a href="/admin.html">Staff Portal</a></li>
              </ul>
            </div>
          </div>

          <div class="footer-bottom">
            <span>&copy; 2026 Rana Traders (Private) Ltd. All rights reserved.</span>
            <div class="pay-chips">
              <span class="pay-chip">Cash on Delivery</span>
              <span class="pay-chip">JazzCash</span>
              <span class="pay-chip">EasyPaisa</span>
            </div>
          </div>
        </div>
      </footer>

      <div class="compare-tray" id="compare-tray">
        <span id="compare-tray-text" style="font-size:0.86rem;font-weight:600">0 models selected to compare</span>
        <a href="/compare.html" class="btn btn-primary btn-sm">Compare Now</a>
        <button type="button" class="btn btn-ghost btn-sm" style="color:#cbd5e1" onclick="RES.clearCompare()">Clear</button>
      </div>

      <a class="whatsapp-fab" href="https://wa.me/923007780200?text=Assalam-o-Alaikum%20Rana%20Traders!%20I%20would%20like%20help%20choosing%20an%20appliance."
         target="_blank" rel="noopener" title="Message Rana Traders on WhatsApp" aria-label="WhatsApp Support">
        ${RES.icons.whatsapp}
      </a>
    `;
  }

  // Sync light/dark toggle icon right away
  RES.applyTheme(RES.getTheme());
  _bindGlobalSearch();
  window.updateCompareTray();

  try {
    const authRes = await RES.api("/api/auth/me");
    RES.user = authRes.authenticated ? authRes.user : null;
    if (RES.user) {
      const cartRes = await RES.api("/api/cart").catch(() => ({ total_items: 0 }));
      RES.cartCount = cartRes.total_items || 0;
    }
  } catch {
    RES.user = null;
  }

  window.updateHeaderBadges();
  return RES.user;
}

window.updateHeaderBadges = function () {
  const badge = document.getElementById("header-cart-badge");
  if (badge) {
    badge.textContent = RES.cartCount;
    badge.classList.toggle("hidden", !RES.cartCount);
  }

  const userLink = document.getElementById("header-user-link");
  const userLabel = document.getElementById("header-user-label");
  const actionsArea = document.getElementById("header-actions-area");

  if (userLink && userLabel) {
    if (RES.user) {
      const firstName = RES.user.full_name.split(" ")[0];
      userLink.href = RES.user.role === "Admin" ? "/admin.html" : "/account.html";
      userLabel.textContent = RES.user.role === "Admin" ? `Staff (${firstName})` : firstName;

      if (actionsArea && !document.getElementById("header-notif-link") && RES.user.role !== "Admin") {
        const unread = RES.user.unread_notifications || 0;
        const a = document.createElement("a");
        a.id = "header-notif-link";
        a.href = "/account.html#notifications";
        a.className = "icon-action";
        a.title = "Notifications";
        a.innerHTML = `${RES.icons.bell}<span class="count-pill ${unread ? "" : "hidden"}">${unread}</span>`;
        actionsArea.insertBefore(a, userLink);
      }
    } else {
      userLink.href = "/auth.html";
      userLabel.textContent = "Sign In";
    }
  }
};

window.updateCompareTray = function () {
  const tray = document.getElementById("compare-tray");
  const text = document.getElementById("compare-tray-text");
  if (!tray || !text) return;
  const ids = RES.getCompareIds();
  text.textContent = `${ids.length}/3 appliance${ids.length === 1 ? "" : "s"} selected to compare`;
  tray.classList.toggle("visible", ids.length > 0 && !window.location.pathname.includes("compare"));
};

function _bindGlobalSearch() {
  const form = document.getElementById("global-search-form");
  const input = document.getElementById("global-search-input");
  const box = document.getElementById("search-suggestions");
  if (!form || !input || !box) return;

  let debounceTimer = null;

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const q = input.value.trim();
    window.location.href = q ? `/catalog.html?q=${encodeURIComponent(q)}` : "/catalog.html";
  });

  input.addEventListener("input", () => {
    clearTimeout(debounceTimer);
    const q = input.value.trim();
    if (q.length < 2) {
      box.classList.remove("open");
      return;
    }
    debounceTimer = setTimeout(async () => {
      try {
        const data = await RES.api(`/api/products/suggest?q=${encodeURIComponent(q)}`);
        if (!data.suggestions.length) {
          box.innerHTML = `<div style="padding:14px;font-size:0.86rem;color:var(--ink-muted)">No matching appliances found for "${RES.escapeHtml(q)}"</div>`;
        } else {
          box.innerHTML = data.suggestions
            .map(
              (s) => `
              <a class="suggest-item" href="/product.html?id=${s.item_id}">
                <img class="suggest-thumb" src="${RES.escapeHtml(s.image || "/images/prod-ac-white.png")}" alt="" />
                <div class="suggest-meta">
                  <div class="suggest-title">${RES.escapeHtml(s.item_name)}</div>
                  <div class="suggest-sub">${RES.escapeHtml(s.brand_name)} • ${RES.escapeHtml(s.category_name)}</div>
                </div>
                <span class="suggest-price">${RES.formatPKR(s.price)}</span>
              </a>
            `
            )
            .join("");
        }
        box.classList.add("open");
      } catch {
        box.classList.remove("open");
      }
    }, 240);
  });

  document.addEventListener("click", (e) => {
    if (!e.target.closest(".header-search")) box.classList.remove("open");
  });
}
