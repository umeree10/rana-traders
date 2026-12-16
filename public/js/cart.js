/*
 * Shopping cart, promo codes, loyalty points, checkout (COD / JazzCash / EasyPaisa),
 * and printable store invoice.
 */

let cartData = null;
let activeCoupons = [];
let appliedCoupon = null;
let appliedDiscount = 0;
let selectedPayMethod = "COD";
let redeemPointsChecked = false;
let pendingCheckoutPayload = null;

document.addEventListener("DOMContentLoaded", async () => {
  await initStoreLayout();
  if (!RES.user) {
    document.getElementById("cart-root").innerHTML = `
      <div class="empty-state" style="margin:40px 0">
        <h3>Sign In to View Your Shopping Cart</h3>
        <p>Your shopping bag is saved securely to your Rana Traders account.</p>
        <a href="/auth.html?next=/cart.html" class="btn btn-primary" style="margin-top:12px">Sign In / Register</a>
      </div>
    `;
    return;
  }

  await loadCartPage();

  document.getElementById("wallet-confirm-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const mobile = document.getElementById("wallet-mobile").value.trim();
    const mpin = document.getElementById("wallet-mpin").value.trim();
    if (mobile.replace(/\D/g, "").length < 11) {
      RES.toast("Please enter a valid 11-digit Pakistani mobile number (03XXXXXXXXX).", "error");
      return;
    }
    if (mpin.length < 4) {
      RES.toast("Please enter your 4-digit MPIN.", "error");
      return;
    }
    pendingCheckoutPayload.account_number = mobile;
    closeWalletModal();
    await finalizeOrder(pendingCheckoutPayload);
  });
});

async function loadCartPage() {
  try {
    const [cRes, cpRes] = await Promise.all([RES.api("/api/cart"), RES.api("/api/coupons/active")]);
    cartData = cRes;
    activeCoupons = cpRes.coupons || [];
    RES.cartCount = cRes.total_items || 0;
    window.updateHeaderBadges();
    renderCartView();
  } catch (err) {
    RES.toast(err.message, "error");
  }
}

function calcTotals() {
  const subtotal = Number(cartData?.subtotal || 0);
  const couponDisc = Math.min(subtotal, Number(appliedDiscount || 0));
  const afterCoupon = Math.max(0, subtotal - couponDisc);
  const pkrPerPt = Number(cartData?.loyalty_pkr_per_point || 10);
  const userPts = Number(cartData?.loyalty_points || 0);
  const maxPts = Math.min(userPts, Math.floor(afterCoupon / pkrPerPt));
  const pointsUsed = redeemPointsChecked ? maxPts : 0;
  const loyaltyDisc = pointsUsed * pkrPerPt;
  const finalTotal = Math.max(0, afterCoupon - loyaltyDisc);
  return { subtotal, couponDisc, pointsUsed, loyaltyDisc, finalTotal, maxPts };
}

function renderCartView() {
  const root = document.getElementById("cart-root");
  if (!cartData || !cartData.items.length) {
    root.innerHTML = `
      <div class="empty-state" style="margin:44px 0">
        <h3>Your Cart is Empty</h3>
        <p>Browse our ACs, refrigerators, LED TVs, and washing machines to fill your bag.</p>
        <a href="/catalog.html" class="btn btn-primary" style="margin-top:14px">Continue Shopping</a>
      </div>
    `;
    return;
  }

  const t = calcTotals();

  const itemsHtml = cartData.items
    .map(
      (item) => `
      <div class="cart-item-row">
        <img class="cart-thumb" src="${RES.escapeHtml(item.image || "/images/prod-ac-white.png")}" alt="" />
        <div>
          <div style="font-size:0.74rem;font-weight:700;color:var(--ink-muted);text-transform:uppercase">${RES.escapeHtml(item.brand_name)}</div>
          <a href="/product.html?id=${item.item_id}" style="font-weight:700;font-size:0.96rem;display:block;margin-bottom:4px">${RES.escapeHtml(item.item_name)}</a>
          <div style="font-size:0.86rem;color:var(--ink-soft)">Unit Price: ${RES.formatPKR(item.price)}</div>
          ${!item.available ? `<span class="badge badge-red" style="margin-top:4px">Item out of stock or qty unavailable</span>` : ""}
        </div>
        <div style="display:flex;flex-direction:column;align-items:flex-end;gap:10px">
          <strong style="font-size:1.04rem;font-variant-numeric:tabular-nums">${RES.formatPKR(item.line_total)}</strong>
          <div style="display:flex;align-items:center;gap:8px">
            <div class="qty-control">
              <button type="button" onclick="changeCartQty(${item.item_id}, ${item.quantity - 1})">−</button>
              <span>${item.quantity}</span>
              <button type="button" onclick="changeCartQty(${item.item_id}, ${item.quantity + 1})">+</button>
            </div>
            <button type="button" class="btn btn-ghost btn-sm" style="color:var(--brand)" onclick="removeFromCart(${item.item_id})">Remove</button>
          </div>
        </div>
      </div>
    `
    )
    .join("");

  const couponsHtml = activeCoupons.length
    ? `<div style="margin-top:16px;padding:14px;background:var(--bg-soft);border:1px solid var(--border);border-radius:var(--radius-md)">
        <div style="font-size:0.8rem;font-weight:700;text-transform:uppercase;color:var(--ink-muted);margin-bottom:8px">Active Promo Codes (Click to Apply)</div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          ${activeCoupons
            .map(
              (c) => `
            <button type="button" class="btn btn-outline btn-sm" onclick="quickApplyCoupon('${RES.escapeHtml(c.code)}')">
              <strong>${RES.escapeHtml(c.code)}</strong> — ${Number(c.discount_percent)}% OFF (Min ${RES.formatPKR(c.minimum_order_amount)})
            </button>
          `
            )
            .join("")}
        </div>
      </div>`
    : "";

  root.innerHTML = `
    <div class="cart-layout">
      <section>
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px">
          <h2 style="margin:0;font-size:1.15rem">Cart Items (${cartData.total_items})</h2>
          <a href="/catalog.html" class="btn btn-ghost btn-sm">&larr; Continue Shopping</a>
        </div>
        ${itemsHtml}
        ${couponsHtml}
      </section>

      <aside class="summary-card">
        <h2 style="margin:0 0 14px;font-size:1.15rem">Checkout Summary</h2>

        <!-- Coupon Input -->
        <div style="display:flex;gap:8px;margin-bottom:14px">
          <input type="text" class="input" id="coupon-code-input" placeholder="Enter coupon code (e.g. RANA10)" value="${appliedCoupon ? RES.escapeHtml(appliedCoupon.code) : ""}" />
          <button type="button" class="btn btn-dark btn-sm" onclick="applyCouponCode()">Apply</button>
        </div>

        <!-- Loyalty points redemption option -->
        ${
          cartData.loyalty_points > 0
            ? `<label style="display:flex;align-items:flex-start;gap:10px;padding:10px 12px;background:var(--green-soft);border-radius:8px;margin-bottom:14px;cursor:pointer;font-size:0.84rem">
                <input type="checkbox" id="redeem-pts-cb" ${redeemPointsChecked ? "checked" : ""} onchange="toggleRedeemPoints(this.checked)" style="margin-top:3px" />
                <span>Redeem <strong>${t.maxPts} Loyalty Points</strong> for an extra <strong>${RES.formatPKR(t.maxPts * cartData.loyalty_pkr_per_point)}</strong> discount (Balance: ${cartData.loyalty_points} pts)</span>
              </label>`
            : ""
        }

        <div class="summary-line"><span>Subtotal</span><strong>${RES.formatPKR(t.subtotal)}</strong></div>
        ${t.couponDisc > 0 ? `<div class="summary-line" style="color:var(--green)"><span>Coupon (${RES.escapeHtml(appliedCoupon.code)})</span><strong>− ${RES.formatPKR(t.couponDisc)}</strong></div>` : ""}
        ${t.loyaltyDisc > 0 ? `<div class="summary-line" style="color:var(--green)"><span>Loyalty Points (${t.pointsUsed} pts)</span><strong>− ${RES.formatPKR(t.loyaltyDisc)}</strong></div>` : ""}
        <div class="summary-line"><span>Delivery Charge</span><strong style="color:var(--green)">FREE</strong></div>
        <div class="summary-line total"><span>Total Payable</span><span>${RES.formatPKR(t.finalTotal)}</span></div>

        <hr style="border:none;border-top:1px solid var(--border);margin:18px 0" />

        <form id="checkout-form">
          <div class="form-group">
            <label for="co-address">Delivery Address</label>
            <input type="text" class="input" id="co-address" required value="${RES.escapeHtml(RES.user.address || "")}" />
          </div>
          <div class="form-grid-2">
            <div class="form-group">
              <label for="co-city">City</label>
              <input type="text" class="input" id="co-city" required value="Islamabad" />
            </div>
            <div class="form-group">
              <label for="co-phone">Contact Phone</label>
              <input type="text" class="input" id="co-phone" required value="${RES.escapeHtml(RES.user.phone || "")}" />
            </div>
          </div>

          <div class="form-group">
            <label>Payment Method</label>
            <div class="pay-method-grid">
              <button type="button" class="pay-option ${selectedPayMethod === "COD" ? "selected" : ""}" onclick="pickPayMethod('COD')">Cash on Delivery</button>
              <button type="button" class="pay-option ${selectedPayMethod === "JazzCash" ? "selected" : ""}" onclick="pickPayMethod('JazzCash')">JazzCash</button>
              <button type="button" class="pay-option ${selectedPayMethod === "EasyPaisa" ? "selected" : ""}" onclick="pickPayMethod('EasyPaisa')">EasyPaisa</button>
            </div>
          </div>

          <button type="submit" class="btn btn-primary btn-lg" style="width:100%">
            ${selectedPayMethod === "COD" ? "Place COD Order" : `Proceed to ${selectedPayMethod} Payment`}
          </button>
        </form>
      </aside>
    </div>
  `;

  document.getElementById("checkout-form").addEventListener("submit", handleCheckoutSubmit);
}

window.changeCartQty = async function (itemId, qty) {
  try {
    await RES.api(`/api/cart/items/${itemId}`, { method: "PUT", body: { quantity: qty } });
    appliedCoupon = null;
    appliedDiscount = 0;
    await loadCartPage();
  } catch (err) {
    RES.toast(err.message, "error");
  }
};

window.removeFromCart = async function (itemId) {
  try {
    await RES.api(`/api/cart/items/${itemId}`, { method: "DELETE" });
    appliedCoupon = null;
    appliedDiscount = 0;
    RES.toast("Item removed from cart.", "info");
    await loadCartPage();
  } catch (err) {
    RES.toast(err.message, "error");
  }
};

window.quickApplyCoupon = function (code) {
  document.getElementById("coupon-code-input").value = code;
  applyCouponCode();
};

window.applyCouponCode = async function () {
  const code = document.getElementById("coupon-code-input").value.trim();
  try {
    const res = await RES.api("/api/coupons/apply", { method: "POST", body: { code } });
    appliedCoupon = res.coupon;
    appliedDiscount = res.discount_amount;
    RES.toast(res.message, "success");
    renderCartView();
  } catch (err) {
    appliedCoupon = null;
    appliedDiscount = 0;
    RES.toast(err.message, "error");
    renderCartView();
  }
};

window.toggleRedeemPoints = function (checked) {
  redeemPointsChecked = checked;
  renderCartView();
};

window.pickPayMethod = function (method) {
  selectedPayMethod = method;
  renderCartView();
};

async function handleCheckoutSubmit(e) {
  e.preventDefault();
  const t = calcTotals();
  const payload = {
    delivery_address: document.getElementById("co-address").value.trim(),
    city: document.getElementById("co-city").value.trim(),
    phone: document.getElementById("co-phone").value.trim(),
    payment_method: selectedPayMethod,
    coupon_code: appliedCoupon ? appliedCoupon.code : "",
    redeem_points: t.pointsUsed,
  };

  if (selectedPayMethod === "COD") {
    await finalizeOrder(payload);
  } else {
    pendingCheckoutPayload = payload;
    document.getElementById("wallet-modal-title").textContent = `${selectedPayMethod} Secure Payment`;
    document.getElementById("wallet-banner").textContent = `Payable Amount: ${RES.formatPKR(t.finalTotal)} via ${selectedPayMethod} Gateway`;
    document.getElementById("wallet-mobile").value = payload.phone;
    document.getElementById("wallet-mpin").value = "";
    document.getElementById("wallet-modal").classList.add("open");
  }
}

window.closeWalletModal = function () {
  document.getElementById("wallet-modal").classList.remove("open");
};

async function finalizeOrder(payload) {
  try {
    const res = await RES.api("/api/orders", { method: "POST", body: payload });
    RES.cartCount = 0;
    window.updateHeaderBadges();
    RES.toast(res.message, "success");

    // Fetch full order record to show confirmation and printable invoice
    const detail = await RES.api(`/api/orders/${res.order_id}`);
    renderOrderConfirmationInvoice(detail.order);
  } catch (err) {
    RES.toast(err.message, "error");
  }
}

function renderOrderConfirmationInvoice(order) {
  const root = document.getElementById("cart-root");
  root.innerHTML = `
    <div style="max-width:760px;margin:32px auto 64px">
      <div class="panel-card no-print" style="background:var(--green-soft);border-color:rgba(21,128,61,0.25);display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap">
        <div>
          <h2 style="margin:0 0 4px;color:var(--green)">Order Confirmed! #${RES.escapeHtml(order.order_number)}</h2>
          <p style="margin:0;font-size:0.9rem;color:var(--ink-soft)">
            You earned <strong>+${order.points_earned} Loyalty Points</strong>. Your official payment invoice is ready below.
          </p>
        </div>
        <div style="display:flex;gap:8px">
          <button type="button" class="btn btn-dark btn-sm" onclick="window.print()">Print / Save Invoice PDF</button>
          <a href="/account.html#orders" class="btn btn-primary btn-sm">Track Order</a>
        </div>
      </div>

      <div class="invoice-sheet">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid var(--ink);padding-bottom:16px;margin-bottom:18px;flex-wrap:wrap;gap:12px">
          <div style="display:flex;align-items:center;gap:12px">
            <div>${RES.rtLogoSvg(38)}</div>
            <div>
              <h2 style="margin:0;font-size:1.3rem;color:var(--brand)">RANA TRADERS</h2>
              <div style="font-size:0.84rem;color:var(--ink-soft)">Rana Traders (Private) Ltd • KallurKot, Punjab • 0300-7780200</div>
            </div>
          </div>
          <div style="text-align:right">
            <div style="font-size:1.1rem;font-weight:800">PAYMENT INVOICE</div>
            <div style="font-size:0.84rem;color:var(--ink-soft)">Order ID: <strong>${RES.escapeHtml(order.order_number)}</strong></div>
            <div style="font-size:0.82rem;color:var(--ink-muted)">Date: ${RES.escapeHtml(order.created_at)}</div>
          </div>
        </div>

        <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-bottom:18px;font-size:0.88rem">
          <div>
            <div style="font-weight:700;margin-bottom:4px">Billed &amp; Shipped To</div>
            <div>${RES.escapeHtml(order.customer_name)}</div>
            <div>${RES.escapeHtml(order.delivery_address)}, ${RES.escapeHtml(order.city)}</div>
            <div>Phone: ${RES.escapeHtml(order.phone)}</div>
          </div>
          <div style="text-align:right">
            <div style="font-weight:700;margin-bottom:4px">Payment Details</div>
            <div>Method: <strong>${RES.escapeHtml(order.payment_method)}</strong></div>
            <div>Transaction ID: <strong>${RES.escapeHtml(order.transaction_id || "—")}</strong></div>
            <div>Status: ${RES.statusBadge(order.payment_status)}</div>
          </div>
        </div>

        <table class="specs-table" style="margin-bottom:18px">
          <thead>
            <tr>
              <th style="width:auto">Item</th>
              <th style="width:80px">Qty</th>
              <th style="width:130px">Unit Price</th>
              <th style="width:140px">Total</th>
            </tr>
          </thead>
          <tbody>
            ${order.items
              .map(
                (i) => `
              <tr>
                <td><strong>${RES.escapeHtml(i.item_name)}</strong><br><small style="color:var(--ink-muted)">${RES.escapeHtml(i.brand_name)} • ${RES.escapeHtml(i.item_code)}</small></td>
                <td>${i.quantity}</td>
                <td>${RES.formatPKR(i.unit_price)}</td>
                <td><strong>${RES.formatPKR(i.unit_price * i.quantity)}</strong></td>
              </tr>
            `
              )
              .join("")}
          </tbody>
        </table>

        <div style="max-width:300px;margin-left:auto">
          <div class="summary-line"><span>Subtotal</span><span>${RES.formatPKR(order.subtotal)}</span></div>
          ${Number(order.discount_amount) > 0 ? `<div class="summary-line"><span>Coupon Discount</span><span>− ${RES.formatPKR(order.discount_amount)}</span></div>` : ""}
          ${Number(order.loyalty_discount) > 0 ? `<div class="summary-line"><span>Loyalty Redemption</span><span>− ${RES.formatPKR(order.loyalty_discount)}</span></div>` : ""}
          <div class="summary-line total"><span>Grand Total</span><span>${RES.formatPKR(order.total_amount)}</span></div>
        </div>
      </div>
    </div>
  `;
}
