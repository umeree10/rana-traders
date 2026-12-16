/*
 * Authentication page handler: Login, Registration, and 2-step Forgot Password reset.
 */

let resetEmailCache = "";

document.addEventListener("DOMContentLoaded", async () => {
  await initStoreLayout();
  const nextUrl = new URLSearchParams(window.location.search).get("next");

  if (RES.user) {
    window.location.href = nextUrl || (RES.user.role === "Admin" ? "/admin.html" : "/account.html");
    return;
  }

  document.getElementById("login-form").addEventListener("submit", async (e) => {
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
      RES.toast(res.message, "success");
      const target = nextUrl || (res.user.role === "Admin" ? "/admin.html" : "/account.html");
      setTimeout(() => (window.location.href = target), 450);
    } catch (err) {
      RES.toast(err.message, "error");
    }
  });

  document.getElementById("register-form").addEventListener("submit", async (e) => {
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
      RES.toast(res.message, "success");
      setTimeout(() => (window.location.href = nextUrl || "/account.html"), 500);
    } catch (err) {
      RES.toast(err.message, "error");
    }
  });

  document.getElementById("forgot-request-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    resetEmailCache = document.getElementById("fp-email").value.trim();
    try {
      const res = await RES.api("/api/auth/forgot-password", {
        method: "POST",
        body: { email: resetEmailCache },
      });
      RES.toast(res.message, "success");
      document.getElementById("fp-code-banner").innerHTML = `Your 6-digit password reset code is ready: <strong>${RES.escapeHtml(res.verification_code)}</strong> (valid for 20 minutes).`;
      document.getElementById("forgot-reset-form").style.display = "block";
    } catch (err) {
      RES.toast(err.message, "error");
    }
  });

  document.getElementById("forgot-reset-form").addEventListener("submit", async (e) => {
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

window.showAuthTab = function (tab) {
  document.getElementById("login-form").style.display = tab === "login" ? "block" : "none";
  document.getElementById("register-form").style.display = tab === "register" ? "block" : "none";
  document.getElementById("forgot-panel").style.display = tab === "forgot" ? "block" : "none";
  document.getElementById("tab-login").classList.toggle("active", tab === "login");
  document.getElementById("tab-register").classList.toggle("active", tab === "register");
};
