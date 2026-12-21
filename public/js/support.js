/*
 * Help Center & FAQs Script (Pure JavaScript, Zero HTML)
 * Loads topic-grouped FAQs and submits showroom contact inquiries.
 */

document.addEventListener("DOMContentLoaded", async function () {
  await initStoreLayout();
  await loadFaqs();

  if (RES.user) {
    document.getElementById("ct-name").value = RES.user.full_name || "";
    document.getElementById("ct-email").value = RES.user.email || "";
  }

  document.getElementById("contact-form").addEventListener("submit", async function (e) {
    e.preventDefault();
    try {
      const res = await RES.api("/api/support/contact", {
        method: "POST",
        body: {
          name: document.getElementById("ct-name").value.trim(),
          email: document.getElementById("ct-email").value.trim(),
          subject: document.getElementById("ct-subject").value.trim(),
          message: document.getElementById("ct-msg").value.trim(),
        },
      });
      RES.toast(res.message, "success");
      document.getElementById("ct-subject").value = "";
      document.getElementById("ct-msg").value = "";
    } catch (err) {
      RES.toast(err.message, "error");
    }
  });
});

// Loads FAQs from /api/support/faqs, groups them by topic, and wires expand/collapse clicks
async function loadFaqs() {
  const wrap = document.getElementById("faqs-container");
  const empty = document.getElementById("faqs-empty");
  wrap.replaceChildren();

  try {
    const res = await RES.api("/api/support/faqs");
    const faqs = res.faqs || [];
    if (!faqs.length) {
      empty.classList.remove("hidden");
      return;
    }

    empty.classList.add("hidden");
    const grouped = {};
    faqs.forEach(function (f) {
      const topic = f.topic || "General";
      if (!grouped[topic]) grouped[topic] = [];
      grouped[topic].push(f);
    });

    Object.entries(grouped).forEach(function (pair) {
      const groupFrag = RES.cloneTemplate("tpl-faq-group");
      groupFrag.querySelector(".fq-topic").textContent = pair[0];
      const listEl = groupFrag.querySelector(".fq-list");

      pair[1].forEach(function (f, idx) {
        const itemFrag = RES.cloneTemplate("tpl-faq-item");
        const box = itemFrag.querySelector(".faq-item");
        if (idx === 0) box.classList.add("open");
        itemFrag.querySelector(".fq-question").textContent = f.question;
        itemFrag.querySelector(".faq-a").textContent = f.answer;
        itemFrag.querySelector(".faq-q").addEventListener("click", function () {
          box.classList.toggle("open");
        });
        listEl.appendChild(itemFrag);
      });

      wrap.appendChild(groupFrag);
    });
  } catch (err) {
    empty.classList.remove("hidden");
  }
}
