/*
 * Rana Traders — Shared Header & Storefront Behavior (Zero HTML)
 * Binds theme toggle, search suggestions, live Cart & Wishlist counters,
 * compare tray, popup alert closing, and user session status.
 */

// Runs on every storefront page load to connect header buttons, search, and badges
async function initStoreLayout() {
  RES.applyTheme(RES.getTheme());

  // Bind Light / Dark mode button
  const themeBtn = document.getElementById("theme-toggle-btn");
  if (themeBtn) {
    themeBtn.addEventListener("click", function () {
      RES.toggleTheme();
    });
  }

  // Bind Popup Alert close button & backdrop click
  const popupModal = document.getElementById("rt-popup-alert");
  const popupOk = document.getElementById("rt-popup-ok");
  if (popupOk) {
    popupOk.addEventListener("click", function () {
      RES.closePopupAlert();
    });
  }
  if (popupModal) {
    popupModal.addEventListener("click", function (e) {
      if (e.target === popupModal) RES.closePopupAlert();
    });
  }

  // Bind Compare Tray clear button
  const clearCmpBtn = document.getElementById("compare-clear-btn");
  if (clearCmpBtn) {
    clearCmpBtn.addEventListener("click", function () {
      RES.clearCompare();
    });
  }

  bindGlobalSearch();
  window.updateCompareTray();

  // Check if visitor is logged in, or load guest cart & wishlist counts from localStorage
  try {
    const authRes = await RES.api("/api/auth/me");
    RES.user = authRes.authenticated ? authRes.user : null;

    if (RES.user) {
      RES.wishlistIds = (RES.user.wishlist_ids || []).map(Number);
      const cartRes = await RES.api("/api/cart").catch(function () {
        return { total_items: 0 };
      });
      RES.cartCount = Number(cartRes.total_items || 0);
    } else {
      RES.wishlistIds = RES.getGuestWishlist();
      RES.cartCount = RES.getGuestCartCount();
    }
  } catch (err) {
    RES.user = null;
    RES.wishlistIds = RES.getGuestWishlist();
    RES.cartCount = RES.getGuestCartCount();
  }

  window.updateHeaderBadges();
  RES.syncWishlistButtons();
  return RES.user;
}

// Refreshes the live Cart count, Wishlist count, and Sign-In / Account link in the top bar
window.updateHeaderBadges = function () {
  // Update Cart number badge
  const cartBadge = document.getElementById("header-cart-badge");
  if (cartBadge) {
    cartBadge.textContent = String(RES.cartCount || 0);
    cartBadge.classList.toggle("hidden", !RES.cartCount);
  }

  // Update Wishlist number badge
  const wishBadge = document.getElementById("header-wishlist-badge");
  if (wishBadge) {
    const wishCount = RES.wishlistIds ? RES.wishlistIds.length : 0;
    wishBadge.textContent = String(wishCount);
    wishBadge.classList.toggle("hidden", !wishCount);
  }

  // Update Account / Sign In link and Notifications icon
  const userLink = document.getElementById("header-user-link");
  const userLabel = document.getElementById("header-user-label");
  const notifLink = document.getElementById("header-notif-link");
  const notifBadge = document.getElementById("header-notif-badge");

  if (userLink && userLabel) {
    if (RES.user) {
      const firstName = (RES.user.full_name || "Account").split(" ")[0];
      userLink.href = RES.user.role === "Admin" ? "/admin.html" : "/account.html";
      userLabel.textContent = RES.user.role === "Admin" ? "Staff (" + firstName + ")" : firstName;

      if (notifLink && notifBadge && RES.user.role !== "Admin") {
        const unread = Number(RES.user.unread_notifications || 0);
        notifLink.classList.remove("hidden");
        notifBadge.textContent = String(unread);
        notifBadge.classList.toggle("hidden", !unread);
      }
    } else {
      userLink.href = "/auth.html";
      userLabel.textContent = "Sign In";
      if (notifLink) notifLink.classList.add("hidden");
    }
  }
};

// Shows or hides the floating Compare bar at the bottom of the screen
window.updateCompareTray = function () {
  const tray = document.getElementById("compare-tray");
  const text = document.getElementById("compare-tray-text");
  if (!tray || !text) return;

  const ids = RES.getCompareIds();
  const suffix = ids.length === 1 ? " appliance selected" : " appliances selected";
  text.textContent = ids.length + "/3" + suffix;

  const isComparePage = window.location.pathname.indexOf("compare") !== -1;
  tray.classList.toggle("visible", ids.length > 0 && !isComparePage);
};

// Handles typing in the top search bar (waits 240ms after typing before asking the backend)
function bindGlobalSearch() {
  const form = document.getElementById("global-search-form");
  const input = document.getElementById("global-search-input");
  const box = document.getElementById("search-suggestions");
  if (!form || !input || !box) return;

  let debounceTimer = null;

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    const q = input.value.trim();
    window.location.href = q ? "/catalog.html?q=" + encodeURIComponent(q) : "/catalog.html";
  });

  input.addEventListener("input", function () {
    clearTimeout(debounceTimer);
    const q = input.value.trim();
    if (q.length < 2) {
      box.classList.remove("open");
      return;
    }

    debounceTimer = setTimeout(async function () {
      try {
        const data = await RES.api("/api/products/suggest?q=" + encodeURIComponent(q));
        box.replaceChildren();

        if (!data.suggestions || !data.suggestions.length) {
          const empty = document.createElement("div");
          empty.className = "suggest-empty";
          empty.textContent = 'No matching appliances found for "' + q + '"';
          box.appendChild(empty);
        } else {
          data.suggestions.forEach(function (s) {
            const row = RES.cloneTemplate("tpl-suggest-item");
            row.querySelector(".suggest-item").href = "/product.html?id=" + s.item_id;
            row.querySelector(".suggest-thumb").src = s.image || "/images/prod-ac-white.png";
            row.querySelector(".suggest-title").textContent = s.item_name;
            row.querySelector(".suggest-sub").textContent = s.brand_name + " \u2022 " + s.category_name;
            row.querySelector(".suggest-price").textContent = RES.formatPKR(s.price);
            box.appendChild(row);
          });
        }
        box.classList.add("open");
      } catch (err) {
        box.classList.remove("open");
      }
    }, 240);
  });

  document.addEventListener("click", function (e) {
    if (!e.target.closest(".header-search")) {
      box.classList.remove("open");
    }
  });
}
