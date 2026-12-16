/*
 * Help center: loads grouped FAQs and handles showroom contact messages.
 */

document.addEventListener("DOMContentLoaded", async () => {
  await initStoreLayout();
  await loadFaqs();

  if (RES.user) {
    document.getElementById("ct-name").value = RES.user.full_name || "";
    document.getElementById("ct-email").value = RES.user.email || "";
  }

  document.getElementById("contact-form").addEventListener("submit", async (e) => {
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

async function loadFaqs() {
  const wrap = document.getElementById("faqs-container");
  try {
    const res = await RES.api("/api/support/faqs");
    const faqs = res.faqs || [];
    if (!faqs.length) {
      wrap.innerHTML = `<div class="empty-state"><h3>No FAQs Available</h3><p>Check back soon or send us an inquiry directly.</p></div>`;
      return;
    }

    // Group questions cleanly by topic heading
    const grouped = {};
    faqs.forEach((f) => {
      const topic = f.topic || "General";
      grouped[topic] = grouped[topic] || [];
      grouped[topic].push(f);
    });

    wrap.innerHTML = Object.entries(grouped)
      .map(
        ([topic, items]) => `
        <div style="margin-bottom:22px">
          <div style="font-size:0.78rem;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;color:var(--brand);margin-bottom:10px">${RES.escapeHtml(topic)}</div>
          ${items
            .map(
              (f, idx) => `
            <div class="faq-item ${idx === 0 ? "open" : ""}">
              <button type="button" class="faq-q" onclick="this.parentElement.classList.toggle('open')">
                <span>${RES.escapeHtml(f.question)}</span>
                <span style="font-size:1.2rem;color:var(--ink-muted)">+</span>
              </button>
              <div class="faq-a">${RES.escapeHtml(f.answer)}</div>
            </div>
          `
            )
            .join("")}
        </div>
      `
      )
      .join("");
  } catch (err) {
    wrap.innerHTML = `<div class="empty-state">Failed to load FAQs.</div>`;
  }
}
