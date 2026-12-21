/*
 * Sign In, Create Account & Password Recovery Script (Pure JavaScript, Zero HTML)
 * Automatically merges any guest cart or wishlist items after sign-in.
 */

let resetEmailCache = "";

document.addEventListener("DOMContentLoaded", async function () {
  await initStoreLayout();
  const nextUrl = new URLSearchParams(window.location.search).get("next");

  if (RES.user) {
    window.location.href = nextUrl || (RES.user.role === "Admin" ? "/admin.html" : "/account.html");
    return;
  }

  document.getElementById("tab-login").addEventListener("click", function () { showAuthTab("login"); });
  document.getElementById("tab-register").addEventListener("click", function () { showAuthTab("register"); });
  document.getElementById("show-forgot-btn").addEventListener("click", function () { showAuthTab("forgot"); });
  document.getElementById("back-to-login-btn").addEventListener("click", function () { showAuthTab("login"); });

  document.getElementById("login-form").addEventListener("submit", async function (e) {
    e.preventDefault();
    try {
      const res = await RES.api("/api/auth/login", {
        method: "POST",
        body: {
          identifier: document.getElementById("login-id").value.trim(),
          password: document.getElementById("login-pw").value,
        },
      });
      RES.setToken(res.token);
      await mergeGuestItemsIntoAccount();
      RES.toast(res.message, "success");
      const target = nextUrl || (res.user.role === "Admin" ? "/admin.html" : "/account.html");
      setTimeout(function () { window.location.href = target; }, 450);
    } catch (err) {
      RES.toast(err.message, "error");
    }
  });

  document.getElementById("register-form").addEventListener("submit", async function (e) {
    e.preventDefault();
    try {
      const res = await RES.api("/api/auth/register", {
        method: "POST",
        body: {
          full_name: document.getElementById("reg-name").value.trim(),
          email: document.getElementById("reg-email").value.trim(),
          phone: document.getElementById("reg-phone").value.trim(),
          address: document.getElementById("reg-address").value.trim(),
          password: document.getElementById("reg-pw").value,
        },
      });
      RES.setToken(res.token);
      await mergeGuestItemsIntoAccount();
      RES.toast(res.message, "success");
      setTimeout(function () { window.location.href = nextUrl || "/account.html"; }, 500);
    } catch (err) {
      RES.toast(err.message, "error");
    }
  });

  document.getElementById("forgot-request-form").addEventListener("submit", async function (e) {
    e.preventDefault();
    resetEmailCache = document.getElementById("fp-email").value.trim();
    try {
      const res = await RES.api("/api/auth/forgot-password", {
        method: "POST",
        body: { email: resetEmailCache },
      });
      RES.toast(res.message, "success");
      document.getElementById("fp-code-banner").textContent =
        "Your 6-digit password reset code is ready: " + res.verification_code + " (valid for 20 minutes).";
      document.getElementById("forgot-reset-form").classList.remove("hidden");
    } catch (err) {
      RES.toast(err.message, "error");
    }
  });

  document.getElementById("forgot-reset-form").addEventListener("submit", async function (e) {
    e.preventDefault();
    try {
      const res = await RES.api("/api/auth/reset-password", {
        method: "POST",
        body: {
          email: resetEmailCache,
          code: document.getElementById("fp-code").value.trim(),
          new_password: document.getElementById("fp-newpw").value,
        },
      });
      RES.toast(res.message, "success");
      showAuthTab("login");
    } catch (err) {
      RES.toast(err.message, "error");
    }
  });
});

// Merges any locally saved guest cart or wishlist items into the user's account right after sign-in
async function mergeGuestItemsIntoAccount() {
  const guestCart = RES.getGuestCart();
  const guestWish = RES.getGuestWishlist();
  try {
    if (guestCart.length) {
      await RES.api("/api/cart/merge", { method: "POST", body: { items: guestCart } });
      RES.saveGuestCart([]);
    }
    if (guestWish.length) {
      await RES.api("/api/wishlist/merge", { method: "POST", body: { ids: guestWish } });
      RES.saveGuestWishlist([]);
    }
  } catch (err) {
    // Merge failure is non-blocking
  }
}

// Switches between Sign In, Create Account, and Forgot Password panels
function showAuthTab(tab) {
  document.getElementById("login-form").classList.toggle("hidden", tab !== "login");
  document.getElementById("register-form").classList.toggle("hidden", tab !== "register");
  document.getElementById("forgot-panel").classList.toggle("hidden", tab !== "forgot");
  document.getElementById("tab-login").classList.toggle("active", tab === "login");
  document.getElementById("tab-register").classList.toggle("active", tab === "register");
}
