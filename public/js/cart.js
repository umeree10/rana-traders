/*
 * Shopping Cart & Checkout Script (Pure JavaScript, Zero HTML)
 * Supports BOTH Guest Checkout (no account needed!) and Signed-in Members,
 * promo codes, loyalty redemption, COD / JazzCash / EasyPaisa, and printable invoices.
 */

let cartData = null;
let activeCoupons = [];
let appliedCoupon = null;
let appliedDiscount = 0;
let selectedPayMethod = "COD";
let redeemPointsChecked = false;
let pendingCheckoutPayload = null;

document.addEventListener("DOMContentLoaded", async function () {
  await initStoreLayout();
  bindCartControls();
  await loadCartPage();
});

// Wires coupon input, loyalty checkbox, COD/JazzCash/EasyPaisa buttons, and wallet popup
function bindCartControls() {
  document.getElementById("apply-coupon-btn").addEventListener("click", applyCouponCode);

  document.getElementById("redeem-pts-cb").addEventListener("change", function (e) {
    redeemPointsChecked = e.target.checked;
    updateSummaryNumbers();
  });

  // Payment method buttons (COD / JazzCash / EasyPaisa)
  const payBtns = document.querySelectorAll("#pay-method-grid .pay-option");
  payBtns.forEach(function (btn) {
    btn.addEventListener("click", function () {
      selectedPayMethod = btn.getAttribute("data-method");
      payBtns.forEach(function (b) {
        b.classList.toggle("selected", b.getAttribute("data-method") === selectedPayMethod);
      });
      document.getElementById("checkout-submit-btn").textContent =
        selectedPayMethod === "COD" ? "Place COD Order" : "Proceed to " + selectedPayMethod + " Payment";
    });
  });

  document.getElementById("checkout-form").addEventListener("submit", handleCheckoutSubmit);
  document.getElementById("close-wallet-btn").addEventListener("click", closeWalletModal);
  document.getElementById("cancel-wallet-btn").addEventListener("click", closeWalletModal);
  document.getElementById("print-invoice-btn").addEventListener("click", function () {
    window.print();
  });

  document.getElementById("wallet-confirm-form").addEventListener("submit", async function (e) {
    e.preventDefault();
    const mobile = document.getElementById("wallet-mobile").value.trim();
    const mpin = document.getElementById("wallet-mpin").value.trim();

    if (mobile.replace(/\D/g, "").length < 11) {
      RES.toast("Please enter a valid 11-digit Pakistani mobile number (03XXXXXXXXX).", "error");
      return;
    }
    if (mpin.length < 4) {
      RES.toast("Please enter your 4-digit wallet MPIN.", "error");
      return;
    }

    pendingCheckoutPayload.account_number = mobile;
    closeWalletModal();
    await finalizeOrder(pendingCheckoutPayload);
  });
}

// Loads cart items from DB (signed-in users) OR live guest summary (visitors without account)
async function loadCartPage() {
  const loading = document.getElementById("cart-loading");
  const empty = document.getElementById("cart-empty");
  const mainView = document.getElementById("cart-main-view");

  try {
    let cartRes;
    if (RES.user) {
      cartRes = await RES.api("/api/cart");
    } else {
      cartRes = await RES.api("/api/cart/guest-summary", {
        method: "POST",
        body: { items: RES.getGuestCart() },
      });
    }

    const cpRes = await RES.api("/api/coupons/active");
    cartData = cartRes;
    activeCoupons = cpRes.coupons || [];
    RES.cartCount = Number(cartRes.total_items || 0);
    window.updateHeaderBadges();

    loading.classList.add("hidden");
    if (!cartData.items || !cartData.items.length) {
      mainView.classList.add("hidden");
      empty.classList.remove("hidden");
      return;
    }

    empty.classList.add("hidden");
    mainView.classList.remove("hidden");
    prefillCheckoutForm();
    renderCartItems();
    renderCouponsBox();
    updateSummaryNumbers();
  } catch (err) {
    loading.classList.add("hidden");
    RES.toast(err.message, "error");
  }
}

function prefillCheckoutForm() {
  const guestNote = document.getElementById("guest-checkout-note");
  const nameInput = document.getElementById("co-name");
  const emailInput = document.getElementById("co-email");
  const addrInput = document.getElementById("co-address");
  const phoneInput = document.getElementById("co-phone");

  if (RES.user) {
    guestNote.classList.add("hidden");
    if (!nameInput.value) nameInput.value = RES.user.full_name || "";
    if (!emailInput.value) emailInput.value = RES.user.email || "";
    if (!addrInput.value) addrInput.value = RES.user.address || "";
    if (!phoneInput.value) phoneInput.value = RES.user.phone || "";
  } else {
    guestNote.classList.remove("hidden");
  }
}

function renderCartItems() {
  document.getElementById("cart-items-heading").textContent = "Cart Items (" + cartData.total_items + ")";
  const list = document.getElementById("cart-items-list");
  list.replaceChildren();

  cartData.items.forEach(function (item) {
    const row = RES.cloneTemplate("tpl-cart-row");
    row.querySelector(".ci-img").src = item.image || "/images/prod-ac-white.png";
    row.querySelector(".ci-brand").textContent = item.brand_name;

    const nameLink = row.querySelector(".ci-name");
    nameLink.href = "/product.html?id=" + item.item_id;
    nameLink.textContent = item.item_name;

    row.querySelector(".ci-unit-price").textContent = "Unit Price: " + RES.formatPKR(item.price);
    row.querySelector(".ci-unavail").classList.toggle("hidden", Boolean(item.available));
    row.querySelector(".ci-line-total").textContent = RES.formatPKR(item.line_total);
    row.querySelector(".ci-qty").textContent = String(item.quantity);

    row.querySelector(".ci-minus").addEventListener("click", function () {
      changeCartQty(item.item_id, item.quantity - 1);
    });
    row.querySelector(".ci-plus").addEventListener("click", function () {
      changeCartQty(item.item_id, item.quantity + 1);
    });
    row.querySelector(".ci-remove").addEventListener("click", function () {
      removeFromCart(item.item_id);
    });

    list.appendChild(row);
  });
}

function renderCouponsBox() {
  const box = document.getElementById("coupons-box");
  const list = document.getElementById("coupons-list");
  list.replaceChildren();

  if (!activeCoupons.length) {
    box.classList.add("hidden");
    return;
  }

  box.classList.remove("hidden");
  activeCoupons.forEach(function (c) {
    const frag = RES.cloneTemplate("tpl-coupon-chip");
    const btn = frag.querySelector("button");
    btn.textContent = c.code + " — " + Number(c.discount_percent) + "% OFF (Min " + RES.formatPKR(c.minimum_order_amount) + ")";
    btn.addEventListener("click", function () {
      document.getElementById("coupon-code-input").value = c.code;
      applyCouponCode();
    });
    list.appendChild(frag);
  });
}

// Computes Subtotal, Coupon Discount, Loyalty Points Discount, and Final Payable Total
function calcTotals() {
  const subtotal = Number((cartData && cartData.subtotal) || 0);
  const couponDisc = Math.min(subtotal, Number(appliedDiscount || 0));
  const afterCoupon = Math.max(0, subtotal - couponDisc);
  const pkrPerPt = Number((cartData && cartData.loyalty_pkr_per_point) || 10);
  const userPts = RES.user ? Number((cartData && cartData.loyalty_points) || 0) : 0;
  const maxPts = Math.min(userPts, Math.floor(afterCoupon / pkrPerPt));
  const pointsUsed = redeemPointsChecked ? maxPts : 0;
  const loyaltyDisc = pointsUsed * pkrPerPt;
  const finalTotal = Math.max(0, afterCoupon - loyaltyDisc);
  return { subtotal, couponDisc, pointsUsed, loyaltyDisc, finalTotal, maxPts, userPts, pkrPerPt };
}

function updateSummaryNumbers() {
  const t = calcTotals();
  document.getElementById("sum-subtotal").textContent = RES.formatPKR(t.subtotal);

  const loyaltyBox = document.getElementById("loyalty-box");
  if (RES.user && t.userPts > 0) {
    loyaltyBox.classList.remove("hidden");
    document.getElementById("loyalty-box-text").textContent =
      "Redeem " + t.maxPts + " Loyalty Points for " + RES.formatPKR(t.maxPts * t.pkrPerPt) + " off (Balance: " + t.userPts + " pts)";
  } else {
    loyaltyBox.classList.add("hidden");
  }

  const cpRow = document.getElementById("sum-coupon-row");
  if (t.couponDisc > 0 && appliedCoupon) {
    document.getElementById("sum-coupon-label").textContent = "Coupon (" + appliedCoupon.code + ")";
    document.getElementById("sum-coupon-val").textContent = "\u2212 " + RES.formatPKR(t.couponDisc);
    cpRow.classList.remove("hidden");
  } else {
    cpRow.classList.add("hidden");
  }

  const lyRow = document.getElementById("sum-loyalty-row");
  if (t.loyaltyDisc > 0) {
    document.getElementById("sum-loyalty-label").textContent = "Loyalty Points (" + t.pointsUsed + " pts)";
    document.getElementById("sum-loyalty-val").textContent = "\u2212 " + RES.formatPKR(t.loyaltyDisc);
    lyRow.classList.remove("hidden");
  } else {
    lyRow.classList.add("hidden");
  }

  document.getElementById("sum-total").textContent = RES.formatPKR(t.finalTotal);
}

async function changeCartQty(itemId, qty) {
  try {
    if (RES.user) {
      await RES.api("/api/cart/items/" + itemId, { method: "PUT", body: { quantity: qty } });
    } else {
      let cart = RES.getGuestCart();
      if (qty <= 0) {
        cart = cart.filter(function (x) { return Number(x.item_id) !== Number(itemId); });
      } else {
        cart.forEach(function (x) {
          if (Number(x.item_id) === Number(itemId)) x.quantity = qty;
        });
      }
      RES.saveGuestCart(cart);
    }
    appliedCoupon = null;
    appliedDiscount = 0;
    await loadCartPage();
  } catch (err) {
    RES.toast(err.message, "error");
  }
}

async function removeFromCart(itemId) {
  try {
    if (RES.user) {
      await RES.api("/api/cart/items/" + itemId, { method: "DELETE" });
    } else {
      const cart = RES.getGuestCart().filter(function (x) { return Number(x.item_id) !== Number(itemId); });
      RES.saveGuestCart(cart);
    }
    appliedCoupon = null;
    appliedDiscount = 0;
    RES.toast("Item removed from cart.", "info");
    await loadCartPage();
  } catch (err) {
    RES.toast(err.message, "error");
  }
}

async function applyCouponCode() {
  const code = document.getElementById("coupon-code-input").value.trim();
  try {
    const body = { code: code };
    if (!RES.user) {
      body.items = RES.getGuestCart();
    }
    const res = await RES.api("/api/coupons/apply", { method: "POST", body: body });
    appliedCoupon = res.coupon;
    appliedDiscount = res.discount_amount;
    RES.toast(res.message, "success");
    updateSummaryNumbers();
  } catch (err) {
    appliedCoupon = null;
    appliedDiscount = 0;
    RES.toast(err.message, "error");
    updateSummaryNumbers();
  }
}

// Validates checkout fields — submits COD immediately or opens Wallet MPIN modal for online pay
async function handleCheckoutSubmit(e) {
  e.preventDefault();
  const t = calcTotals();
  const payload = {
    customer_name: document.getElementById("co-name").value.trim(),
    customer_email: document.getElementById("co-email").value.trim(),
    delivery_address: document.getElementById("co-address").value.trim(),
    city: document.getElementById("co-city").value.trim(),
    phone: document.getElementById("co-phone").value.trim(),
    payment_method: selectedPayMethod,
    coupon_code: appliedCoupon ? appliedCoupon.code : "",
    redeem_points: t.pointsUsed,
  };

  if (!RES.user) {
    payload.items = RES.getGuestCart();
  }

  if (selectedPayMethod === "COD") {
    await finalizeOrder(payload);
  } else {
    pendingCheckoutPayload = payload;
    document.getElementById("wallet-modal-title").textContent = selectedPayMethod + " Secure Payment";
    document.getElementById("wallet-banner").textContent = "Payable Amount: " + RES.formatPKR(t.finalTotal) + " via " + selectedPayMethod;
    document.getElementById("wallet-mobile").value = payload.phone;
    document.getElementById("wallet-mpin").value = "";
    document.getElementById("wallet-modal").classList.add("open");
  }
}

function closeWalletModal() {
  document.getElementById("wallet-modal").classList.remove("open");
}

// Sends the final order to /api/orders and displays the printable showroom invoice
async function finalizeOrder(payload) {
  try {
    const res = await RES.api("/api/orders", { method: "POST", body: payload });
    if (!RES.user) {
      RES.saveGuestCart([]);
    }
    RES.cartCount = 0;
    window.updateHeaderBadges();
    RES.toast(res.message, "success");
    renderOrderConfirmationInvoice(res.order);
  } catch (err) {
    RES.toast(err.message, "error");
  }
}

function renderOrderConfirmationInvoice(order) {
  document.getElementById("cart-main-view").classList.add("hidden");
  document.getElementById("cart-empty").classList.add("hidden");
  const invSec = document.getElementById("invoice-section");
  invSec.classList.remove("hidden");

  document.getElementById("inv-confirm-title").textContent = "Order Confirmed! #" + order.order_number;
  document.getElementById("inv-confirm-sub").textContent = order.points_earned > 0
    ? "You earned +" + order.points_earned + " Loyalty Points. Save your Order Number (" + order.order_number + ") to track delivery anytime."
    : "Save your Order Number (" + order.order_number + ") to track your delivery anytime on the Track Order page.";

  document.getElementById("inv-order-num").textContent = order.order_number;
  document.getElementById("inv-date").textContent = "Date: " + order.created_at;
  document.getElementById("inv-cust-name").textContent = order.customer_name;
  document.getElementById("inv-cust-addr").textContent = order.delivery_address + ", " + order.city;
  document.getElementById("inv-cust-phone").textContent = "Phone: " + order.phone;
  document.getElementById("inv-pay-method").textContent = order.payment_method;
  document.getElementById("inv-tx-id").textContent = order.transaction_id || "—";
  RES.applyStatusBadge(document.getElementById("inv-pay-status"), order.payment_status);

  const tbody = document.getElementById("inv-items-tbody");
  tbody.replaceChildren();
  (order.items || []).forEach(function (i) {
    const row = RES.cloneTemplate("tpl-invoice-row");
    row.querySelector(".inv-r-name").textContent = i.item_name;
    row.querySelector(".inv-r-meta").textContent = i.brand_name + " \u2022 " + i.item_code;
    row.querySelector(".inv-r-qty").textContent = String(i.quantity);
    row.querySelector(".inv-r-unit").textContent = RES.formatPKR(i.unit_price);
    row.querySelector(".inv-r-total").textContent = RES.formatPKR(i.unit_price * i.quantity);
    tbody.appendChild(row);
  });

  document.getElementById("inv-subtotal").textContent = RES.formatPKR(order.subtotal);
  const cpRow = document.getElementById("inv-coupon-row");
  if (Number(order.discount_amount) > 0) {
    document.getElementById("inv-coupon-amt").textContent = "\u2212 " + RES.formatPKR(order.discount_amount);
    cpRow.classList.remove("hidden");
  } else {
    cpRow.classList.add("hidden");
  }

  const lyRow = document.getElementById("inv-loyalty-row");
  if (Number(order.loyalty_discount) > 0) {
    document.getElementById("inv-loyalty-amt").textContent = "\u2212 " + RES.formatPKR(order.loyalty_discount);
    lyRow.classList.remove("hidden");
  } else {
    lyRow.classList.add("hidden");
  }

  document.getElementById("inv-grand-total").textContent = RES.formatPKR(order.total_amount);
  window.scrollTo({ top: 0, behavior: "smooth" });
}
