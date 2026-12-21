/*
 * Appliance Buying Guide Script (Pure JavaScript, Zero HTML)
 * Recommends matching in-stock appliances by room size, budget, and brand.
 */

const guideAnswers = {
  category: "air-conditioners",
  room_size: "Medium",
};

document.addEventListener("DOMContentLoaded", async function () {
  await initStoreLayout();

  const choiceButtons = document.querySelectorAll(".guide-choice");
  choiceButtons.forEach(function (btn) {
    btn.addEventListener("click", function () {
      const group = btn.getAttribute("data-group");
      guideAnswers[group] = btn.getAttribute("data-val");
      document.querySelectorAll('.guide-choice[data-group="' + group + '"]').forEach(function (b) {
        b.classList.remove("selected");
      });
      btn.classList.add("selected");
    });
  });

  document.getElementById("buying-guide-form").addEventListener("submit", async function (e) {
    e.preventDefault();
    await fetchRecommendations();
  });
});

// Sends the user's 4 answers to /api/buying-guide and renders ranked showroom matches
async function fetchRecommendations() {
  const section = document.getElementById("guide-results-section");
  const grid = document.getElementById("guide-results-grid");
  const empty = document.getElementById("guide-empty");
  const relaxed = document.getElementById("guide-relaxed-note");

  section.classList.remove("hidden");
  grid.replaceChildren();
  empty.classList.add("hidden");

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

    if (res.relaxed_note) {
      relaxed.textContent = res.relaxed_note;
      relaxed.classList.remove("hidden");
    } else {
      relaxed.classList.add("hidden");
    }

    const list = res.recommendations || [];
    if (!list.length) {
      empty.classList.remove("hidden");
      return;
    }

    list.forEach(function (p) {
      const card = RES.cloneTemplate("tpl-guide-card");
      const detailUrl = "/product.html?id=" + p.item_id;

      card.querySelector(".gd-score").textContent = p.match_score + "% Match Score";
      card.querySelector(".gd-brand").textContent = p.brand_name;
      card.querySelector(".gd-img").src = p.image || "/images/prod-ac-white.png";

      const nameLink = card.querySelector(".gd-name");
      nameLink.href = detailUrl;
      nameLink.textContent = p.item_name;
      card.querySelector(".gd-price").textContent = RES.formatPKR(p.price);

      const ul = card.querySelector(".gd-reasons");
      (p.match_reasons || []).forEach(function (reason) {
        const li = document.createElement("li");
        li.textContent = reason;
        ul.appendChild(li);
      });

      card.querySelector(".gd-view-btn").href = detailUrl;
      card.querySelector(".gd-cart-btn").addEventListener("click", function () {
        RES.addToCart(p.item_id, 1, p.item_name);
      });

      const wishBtn = card.querySelector(".gd-wish-btn");
      wishBtn.setAttribute("data-wishlist-id", String(p.item_id));
      wishBtn.classList.toggle("active", RES.isWishlisted(p.item_id));
      wishBtn.addEventListener("click", function () {
        RES.toggleWishlist(p.item_id, p.item_name);
      });

      grid.appendChild(card);
    });

    section.scrollIntoView({ behavior: "smooth", block: "start" });
  } catch (err) {
    RES.toast(err.message, "error");
  }
}
