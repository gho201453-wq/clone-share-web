/* CLONE SHARE — Command Palette (Ctrl + K) */
(() => {
  if (window.__CMDK_LOADED__) return;
  window.__CMDK_LOADED__ = true;

  const TOOLS = [
    { name: "Trang chủ CLONE SHARE", desc: "Tải CLONE SHARE .EXE & tổng quan hệ sinh thái", url: "/", icon: "🏠" },
    { name: "Full Info Facebook", desc: "Check Full Info, Bạn bè thật, Follow, lọc khoảng & Copy Sheet", url: "/info/", icon: "🔎" },
    { name: "Get UID Facebook", desc: "Chuyển đổi link / username Facebook sang UID hàng loạt", url: "/uid/", icon: "⚡" },
    { name: "Mail Ảo (Temp Mail)", desc: "Nhận OTP Facebook / Microsoft / Instagram tức thì", url: "/mail/", icon: "📧" },
    { name: "Check FB / IG", desc: "Kiểm tra LIVE / DIE tài khoản Facebook & Instagram", url: "/check/", icon: "✅" },
    { name: "Check BM & Link BM", desc: "Kiểm tra trạng thái Business Manager & Link mời BM", url: "/check-bm/", icon: "💼" },
    { name: "Lấy mã 2FA", desc: "Tạo mã OTP 2FA (TOTP) 6 số tức thì", url: "/2fa/", icon: "🔐" },
    { name: "Notepad Online", desc: "Ghi chú nhanh lưu tự động trên trình duyệt", url: "/note/", icon: "📝" },
    { name: "Lọc & Định dạng Acc", desc: "Tách cột, lọc trùng, đổi định dạng danh sách acc", url: "/format/", icon: "🧹" },
    { name: "Check Proxy", desc: "Kiểm tra Proxy HTTP/SOCKS sống/chết & tốc độ", url: "/proxy/", icon: "🌐" },
    { name: "Chuyển đổi Cookie", desc: "Convert Cookie JSON <-> String nhanh", url: "/cookie/", icon: "🍪" },
    { name: "Tạo Info Ngẫu Nhiên", desc: "Sinh tên, ngày sinh, địa chỉ ngẫu nhiên", url: "/gen/", icon: "🪪" },
    { name: "Spin Text", desc: "Trộn nội dung bài viết / bình luận chống trùng lặp", url: "/spin/", icon: "🎲" },
    { name: "Ghi Chú Tự Hủy", desc: "Tạo link ghi chú đọc 1 lần tự xóa", url: "/burn/", icon: "🔥" },
    { name: "Giờ & Timezone BM", desc: "Tra cứu múi giờ & tiền tệ chuẩn cho TKQC / BM", url: "/time/", icon: "🕒" },
  ];

  const style = document.createElement("style");
  style.textContent = `
    .cmdk-overlay{position:fixed;inset:0;z-index:9999;background:rgba(15,23,42,.55);backdrop-filter:blur(6px);display:none;align-items:flex-start;justify-content:center;padding-top:12vh}
    .cmdk-overlay.open{display:flex}
    .cmdk-box{width:min(560px,92vw);border-radius:16px;background:#0f172a;color:#f8fafc;border:1px solid rgba(148,163,184,.25);box-shadow:0 24px 60px rgba(0,0,0,.45);overflow:hidden;font-family:system-ui,-apple-system,sans-serif}
    .cmdk-head{display:flex;align-items:center;gap:10px;padding:12px 16px;border-bottom:1px solid rgba(148,163,184,.16)}
    .cmdk-input{flex:1;background:transparent;border:0;outline:0;color:#f8fafc;font-size:15px}
    .cmdk-kbd{font-size:11px;padding:2px 6px;border-radius:6px;background:rgba(148,163,184,.18);color:#cbd5e1;font-family:monospace}
    .cmdk-list{max-height:360px;overflow:auto;padding:6px}
    .cmdk-item{display:flex;align-items:center;gap:12px;padding:10px 12px;border-radius:10px;text-decoration:none;color:#e2e8f0;cursor:pointer;transition:background .12s}
    .cmdk-item:hover,.cmdk-item.active{background:rgba(59,130,246,.22);color:#fff}
    .cmdk-ic{font-size:18px;width:26px;text-align:center}
    .cmdk-name{font-weight:700;font-size:13.5px}
    .cmdk-desc{font-size:12px;color:#94a3b8;margin-top:2px}
    .cmdk-foot{display:flex;justify-content:space-between;padding:8px 14px;border-top:1px solid rgba(148,163,184,.14);font-size:11.5px;color:#94a3b8}
  `;
  document.head.appendChild(style);

  const overlay = document.createElement("div");
  overlay.className = "cmdk-overlay";
  overlay.innerHTML = `
    <div class="cmdk-box" role="dialog" aria-modal="true" aria-label="Tìm nhanh công cụ">
      <div class="cmdk-head">
        <span>🔍</span>
        <input class="cmdk-input" id="cmdkInput" type="text" placeholder="Gõ tên công cụ (vd: full info, uid, mail, 2fa, proxy)..." autocomplete="off" />
        <span class="cmdk-kbd">ESC</span>
      </div>
      <div class="cmdk-list" id="cmdkList"></div>
      <div class="cmdk-foot">
        <span>↑↓ di chuyển · Enter mở nhanh</span>
        <span>CLONE SHARE · Ctrl + K</span>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);

  const inp = overlay.querySelector("#cmdkInput");
  const listEl = overlay.querySelector("#cmdkList");
  let activeIdx = 0;
  let filtered = TOOLS;

  const norm = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

  function render() {
    const q = norm(inp.value.trim());
    filtered = q ? TOOLS.filter(t => norm(t.name + " " + t.desc + " " + t.url).includes(q)) : TOOLS;
    if (activeIdx >= filtered.length) activeIdx = 0;
    if (filtered.length === 0) {
      listEl.innerHTML = `<div style="padding:20px;text-align:center;color:#94a3b8;font-size:13px;">Không tìm thấy công cụ nào khớp "${inp.value}".</div>`;
      return;
    }
    listEl.innerHTML = filtered.map((t, i) => `
      <a class="cmdk-item ${i === activeIdx ? "active" : ""}" href="${t.url}" data-i="${i}">
        <span class="cmdk-ic">${t.icon}</span>
        <div>
          <div class="cmdk-name">${t.name}</div>
          <div class="cmdk-desc">${t.desc}</div>
        </div>
      </a>
    `).join("");
  }

  function open() {
    overlay.classList.add("open");
    inp.value = "";
    activeIdx = 0;
    render();
    setTimeout(() => inp.focus(), 10);
  }
  function close() { overlay.classList.remove("open"); }

  overlay.addEventListener("click", (e) => { if (e.target === overlay) close(); });
  inp.addEventListener("input", () => { activeIdx = 0; render(); });
  inp.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown") { e.preventDefault(); activeIdx = (activeIdx + 1) % Math.max(1, filtered.length); render(); }
    else if (e.key === "ArrowUp") { e.preventDefault(); activeIdx = (activeIdx - 1 + Math.max(1, filtered.length)) % Math.max(1, filtered.length); render(); }
    else if (e.key === "Enter" && filtered[activeIdx]) { e.preventDefault(); window.location.href = filtered[activeIdx].url; }
    else if (e.key === "Escape") { e.preventDefault(); close(); }
  });

  document.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      if (overlay.classList.contains("open")) close(); else open();
    } else if (e.key === "Escape" && overlay.classList.contains("open")) {
      close();
    }
  });
})();
