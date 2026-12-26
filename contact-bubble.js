(() => {
  if (document.getElementById("csContactFab")) return;

  // P1-06: Single shared support configuration (only verified channels)
  const SUPPORT_CONFIG = {
    telegram: "https://t.me/Phobo889222",
    telegramLabel: "Telegram @Phobo889222",
    zalo: "",
    facebook: ""
  };
  window.CS_SUPPORT_CONFIG = SUPPORT_CONFIG;

  // P1-05: Single source of truth for public utility catalog (23 items)
  const PUBLIC_CATALOG = [
    { href: "/mail/", name: "Mail Ảo @ledinhlinh.cv", group: "Tiện ích" },
    { href: "/check/", name: "Check Live/Die FB & IG", group: "Tiện ích" },
    { href: "/check-bm/", name: "Check Live BM & Soi BM", group: "Tiện ích" },
    { href: "/check-token/", name: "Check Live Token FB", group: "Tiện ích" },
    { href: "/uid/", name: "Get UID Facebook", group: "Tiện ích" },
    { href: "/2fa/", name: "Lấy Mã 2FA (TOTP)", group: "Tiện ích" },
    { href: "/note/", name: "Notepad Online Đa Tab", group: "Văn bản" },
    { href: "/diff/", name: "So Sánh 2 Danh Sách", group: "Văn bản" },
    { href: "/format/", name: "Lọc & Format Acc", group: "Văn bản" },
    { href: "/spin/", name: "Spin Nội Dung Seeding", group: "Văn bản" },
    { href: "/burn/", name: "Ghi Chú Tự Hủy AES-256", group: "Văn bản" },
    { href: "/qr/", name: "Tạo QR Code Gắn Logo", group: "Hình ảnh" },
    { href: "/resize/", name: "Nén & Cắt Ảnh Hàng Loạt", group: "Hình ảnh" },
    { href: "/ai-image/", name: "AI Tạo Ảnh", group: "Hình ảnh" },
    { href: "/short/", name: "Rút Gọn Link Thương Hiệu", group: "Liên kết" },
    { href: "/tiktok/", name: "TikTok Không Logo", group: "Liên kết" },
    { href: "/proxy/", name: "Check Proxy Live/Die", group: "Tiện ích" },
    { href: "/cookie/", name: "Chuyển Đổi Cookie", group: "Tiện ích" },
    { href: "/gen/", name: "Tạo Info Reg Acc", group: "Tiện ích" },
    { href: "/time/", name: "Giờ Thế Giới & Timezone BM", group: "Tiện ích" },
    { href: "/workspace/", name: "Chia Màn Hình Đa Công Cụ", group: "Tiện ích" },
    { href: "/room/", name: "Phòng Chat Bí Mật", group: "Tiện ích" },
    { href: "/api-docs/", name: "Tài Liệu API Công Khai", group: "Tài liệu" }
  ];
  window.CS_PUBLIC_CATALOG = PUBLIC_CATALOG;

  // P1-11: Unified theme sync across all pages (default to OS preference if unset)
  const THEME_KEY = "cs_theme";
  function getPreferredTheme() {
    const saved = localStorage.getItem(THEME_KEY) || localStorage.getItem("theme");
    if (saved === "light" || saved === "dark") return saved;
    return window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }
  function applyUnifiedTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem(THEME_KEY, theme);
    localStorage.setItem("theme", theme);
    const btn = document.getElementById("themeToggle");
    if (btn) {
      const isDark = theme === "dark";
      const label = isDark ? "Chuyển sang giao diện Sáng" : "Chuyển sang giao diện Tối";
      btn.setAttribute("aria-label", label);
      btn.setAttribute("title", label);
      const sunSvg = '<svg id="themeIcon" class="cs-ico" style="width:16px;height:16px;" viewBox="0 0 24 24"><circle cx="12" cy="12" r="5"></circle><line x1="12" y1="1" x2="12" y2="3"></line><line x1="12" y1="21" x2="12" y2="23"></line><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"></line><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"></line><line x1="1" y1="12" x2="3" y2="12"></line><line x1="21" y1="12" x2="23" y2="12"></line><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"></line><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"></line></svg>';
      const moonSvg = '<svg id="themeIcon" class="cs-ico" style="width:16px;height:16px;" viewBox="0 0 24 24"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path></svg>';
      btn.innerHTML = isDark ? sunSvg : moonSvg;
    }
  }
  applyUnifiedTheme(getPreferredTheme());
  const themeBtn = document.getElementById("themeToggle");
  if (themeBtn) {
    const freshBtn = themeBtn.cloneNode(true);
    themeBtn.parentNode.replaceChild(freshBtn, themeBtn);
    freshBtn.addEventListener("click", () => {
      const cur = document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
      applyUnifiedTheme(cur === "dark" ? "light" : "dark");
    });
    applyUnifiedTheme(getPreferredTheme());
  }

  const style = document.createElement("style");
  style.textContent = `
    .cs-mobile-menu-btn { display: none; }
    .cs-mobile-drawer-backdrop {
      position: fixed; inset: 0; z-index: 10020;
      background: rgba(10, 20, 40, 0.48);
      opacity: 0; pointer-events: none; transition: opacity 0.2s ease;
    }
    .cs-mobile-drawer-backdrop.open { opacity: 1; pointer-events: auto; }
    .cs-mobile-drawer {
      position: fixed; top: 0; right: 0; bottom: 0; width: min(320px, 88vw); z-index: 10021;
      background: var(--surface, #fff); color: var(--text, #0a2540);
      border-left: 1px solid var(--border, rgba(15,23,42,0.1));
      box-shadow: -12px 0 36px rgba(15,23,42,0.18);
      display: flex; flex-direction: column;
      transform: translateX(100%); transition: transform 0.22s ease;
    }
    .cs-mobile-drawer.open { transform: translateX(0); }
    .cs-drawer-head {
      display: flex; align-items: center; justify-content: space-between;
      padding: 14px 16px; border-bottom: 1px solid var(--border, rgba(15,23,42,0.1));
      font-weight: 800; font-size: 15px;
    }
    .cs-drawer-close {
      width: 36px; height: 36px; border-radius: 10px;
      border: 1px solid var(--border-strong, rgba(15,23,42,0.16));
      background: var(--surface2, #f8fafc); color: var(--text, #0a2540);
      font-size: 18px; cursor: pointer; display: grid; place-items: center;
    }
    .cs-drawer-body {
      flex: 1; overflow-y: auto; padding: 12px 14px 24px;
      display: flex; flex-direction: column; gap: 6px;
    }
    .cs-drawer-link {
      display: flex; align-items: center; justify-content: space-between;
      padding: 10px 12px; border-radius: 10px; text-decoration: none;
      color: var(--text, #0a2540); font-size: 14px; font-weight: 600;
      border: 1px solid transparent;
    }
    .cs-drawer-link:hover, .cs-drawer-link:focus-visible {
      background: var(--accent-soft, rgba(0,113,227,0.09));
      color: var(--accent, #0071e3);
      outline: 2px solid var(--accent, #0071e3); outline-offset: -2px;
    }
    .cs-drawer-section {
      font-size: 11px; font-weight: 800; text-transform: uppercase;
      letter-spacing: 0.06em; color: var(--text-muted, #697386);
      padding: 10px 6px 4px;
    }
    .cs-fab-wrap {
      position: fixed;
      right: 20px;
      bottom: 20px;
      z-index: 9990;
      font-family: "Plus Jakarta Sans", system-ui, -apple-system, sans-serif;
    }
    .cs-fab-btn {
      position: relative;
      width: 50px;
      height: 50px;
      border-radius: 999px;
      border: none;
      background: var(--accent, #0071e3);
      color: #fff;
      font-size: 20px;
      display: grid;
      place-items: center;
      cursor: pointer;
      box-shadow: 0 8px 24px rgba(0, 113, 227, 0.35);
      transition: transform 0.2s ease, box-shadow 0.2s ease;
    }
    .cs-fab-btn:hover { transform: scale(1.06) translateY(-2px); }
    .cs-fab-dot {
      position: absolute; top: 3px; right: 3px;
      width: 10px; height: 10px; border-radius: 50%;
      background: #10b981; border: 2px solid #fff;
    }
    .cs-fab-menu {
      position: absolute; right: 0; bottom: 62px; width: 260px; padding: 12px;
      border-radius: 16px; background: var(--surface, #fff);
      border: 1px solid var(--border, rgba(15,23,42,0.1));
      box-shadow: 0 18px 45px rgba(15, 23, 42, 0.18);
      display: flex; flex-direction: column; gap: 8px;
      opacity: 0; transform: translateY(10px) scale(0.95);
      pointer-events: none; transition: all 0.2s cubic-bezier(0.22, 1, 0.36, 1);
    }
    .cs-fab-wrap.open .cs-fab-menu { opacity: 1; transform: translateY(0) scale(1); pointer-events: auto; }
    .cs-fab-hdr {
      display: flex; align-items: center; justify-content: space-between;
      padding: 2px 4px 8px; border-bottom: 1px solid var(--border, rgba(148,163,184,0.16));
      font-size: 13px; font-weight: 800; color: var(--text, #0a2540);
    }
    .cs-fab-close {
      width: 28px; height: 28px; border-radius: 8px;
      border: 1px solid var(--border, rgba(15,23,42,0.12));
      background: var(--surface2, #f8fafc); color: var(--text, #0a2540);
      font-size: 15px; cursor: pointer; display: grid; place-items: center;
    }
    .cs-fab-item {
      display: flex; align-items: center; gap: 10px; padding: 10px 12px;
      border-radius: 11px; text-decoration: none; font-size: 13px; font-weight: 700;
      color: var(--text, #0a2540); background: var(--surface2, #f8fafc);
      border: 1px solid var(--border, rgba(15,23,42,0.08));
      transition: all 0.16s ease;
    }
    .cs-fab-item:hover { border-color: var(--accent, #0071e3); background: var(--accent-soft, rgba(0,113,227,0.09)); }
    .cs-fab-sub { display: block; font-size: 11px; font-weight: 500; opacity: 0.72; margin-top: 1px; }
  `;
  document.head.appendChild(style);

  // P0-02 & P0-03: Inject Mobile Menu button + accessible Drawer on every page
  const navBar = document.querySelector(".navbar, .topbar, header.topbar, nav");
  if (navBar && !document.getElementById("csMobileMenuBtn")) {
    let actions = navBar.querySelector(".nav-actions, .nav-right, .hdr-right, .topbar-right");
    if (!actions) {
      actions = document.createElement("div");
      actions.className = "nav-actions";
      navBar.appendChild(actions);
    }
    const menuBtn = document.createElement("button");
    menuBtn.id = "csMobileMenuBtn";
    menuBtn.type = "button";
    menuBtn.className = "btn cs-mobile-menu-btn";
    menuBtn.setAttribute("aria-expanded", "false");
    menuBtn.setAttribute("aria-controls", "csMobileDrawer");
    menuBtn.setAttribute("aria-label", "Mở danh mục tiện ích");
    menuBtn.innerHTML = '<svg class="cs-ico" viewBox="0 0 24 24"><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/></svg><span>Menu</span>';
    actions.appendChild(menuBtn);

    const backdrop = document.createElement("div");
    backdrop.className = "cs-mobile-drawer-backdrop";
    backdrop.id = "csMobileDrawerBackdrop";

    const drawer = document.createElement("aside");
    drawer.className = "cs-mobile-drawer";
    drawer.id = "csMobileDrawer";
    drawer.setAttribute("role", "dialog");
    drawer.setAttribute("aria-modal", "true");
    drawer.setAttribute("aria-label", "Danh mục tiện ích CLONE SHARE");
    drawer.innerHTML = `
      <div class="cs-drawer-head">
        <span>Danh mục CLONE SHARE</span>
        <button type="button" class="cs-drawer-close" id="csDrawerClose" aria-label="Đóng menu">×</button>
      </div>
      <div class="cs-drawer-body">
        <div class="cs-drawer-section">Điều hướng nhanh</div>
        <a class="cs-drawer-link" href="/">Trang chủ</a>
        <a class="cs-drawer-link" href="/#download">Bản Windows (.EXE)</a>
        ${SUPPORT_CONFIG.telegram ? `<a class="cs-drawer-link" href="${SUPPORT_CONFIG.telegram}" target="_blank" rel="noopener noreferrer">Hỗ trợ (${SUPPORT_CONFIG.telegramLabel})</a>` : ""}
        <div class="cs-drawer-section">Tất cả ${PUBLIC_CATALOG.length} tiện ích &amp; tài liệu</div>
        ${PUBLIC_CATALOG.map(it => `<a class="cs-drawer-link" href="${it.href}">${it.name}</a>`).join("")}
      </div>
    `;
    document.body.appendChild(backdrop);
    document.body.appendChild(drawer);

    const closeBtn = drawer.querySelector("#csDrawerClose");
    function openDrawer() {
      backdrop.classList.add("open");
      drawer.classList.add("open");
      menuBtn.setAttribute("aria-expanded", "true");
      setTimeout(() => closeBtn.focus(), 40);
    }
    function closeDrawer(returnFocus) {
      backdrop.classList.remove("open");
      drawer.classList.remove("open");
      menuBtn.setAttribute("aria-expanded", "false");
      if (returnFocus) menuBtn.focus();
    }
    menuBtn.addEventListener("click", () => {
      if (drawer.classList.contains("open")) closeDrawer(true);
      else openDrawer();
    });
    closeBtn.addEventListener("click", () => closeDrawer(true));
    backdrop.addEventListener("click", () => closeDrawer(true));
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && drawer.classList.contains("open")) closeDrawer(true);
    });
  }

  // P1-04: Clamp desktop dropdown menus inside viewport height & scroll focused item into view
  document.querySelectorAll(".nav-drop-menu, .dropdown-menu, .util-menu").forEach((menu) => {
    menu.addEventListener("focusin", (e) => {
      if (e.target && typeof e.target.scrollIntoView === "function") {
        e.target.scrollIntoView({ block: "nearest" });
      }
    });
  });
  document.addEventListener("click", () => {
    requestAnimationFrame(() => {
      document.querySelectorAll(".nav-dropdown.open .nav-drop-menu, .dropdown.open .dropdown-menu").forEach((menu) => {
        const rect = menu.getBoundingClientRect();
        const avail = Math.max(180, window.innerHeight - rect.top - 16);
        menu.style.maxHeight = avail + "px";
      });
    });
  });

  // P1-08: Accessible Floating Support FAB (desktop/tablet; hidden on <= 640px)
  const wrap = document.createElement("div");
  wrap.className = "cs-fab-wrap";
  wrap.id = "csContactFab";
  wrap.innerHTML = `
    <div class="cs-fab-menu" id="csFabMenu" role="dialog" aria-label="Hỗ trợ và tải bản Windows">
      <div class="cs-fab-hdr">
        <span>Hỗ trợ &amp; Bản Windows</span>
        <button type="button" class="cs-fab-close" id="csFabClose" aria-label="Đóng hộp hỗ trợ">×</button>
      </div>
      ${SUPPORT_CONFIG.telegram ? `<a class="cs-fab-item tele" href="${SUPPORT_CONFIG.telegram}" target="_blank" rel="noopener noreferrer">
        <svg class="cs-ico" style="width:18px;height:18px;" viewBox="0 0 24 24"><path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/></svg>
        <span>${SUPPORT_CONFIG.telegramLabel}<span class="cs-fab-sub">Liên hệ hỗ trợ &amp; cấp Key bản quyền</span></span>
      </a>` : ""}
      <a class="cs-fab-item" href="/#download">
        <svg class="cs-ico" style="width:18px;height:18px;" viewBox="0 0 24 24"><rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
        <span>Xem bản Windows (.EXE)<span class="cs-fab-sub">Yêu cầu Key bản quyền để tải</span></span>
      </a>
    </div>
    <button class="cs-fab-btn" id="csFabToggle" type="button" aria-expanded="false" aria-controls="csFabMenu" aria-label="Mở hộp hỗ trợ">
      <svg class="cs-ico" style="width:20px;height:20px;" viewBox="0 0 24 24"><path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/></svg><span class="cs-fab-dot"></span>
    </button>
  `;
  document.body.appendChild(wrap);

  const btn = document.getElementById("csFabToggle");
  const fabClose = document.getElementById("csFabClose");
  function setFabOpen(open, returnFocus) {
    wrap.classList.toggle("open", open);
    btn.setAttribute("aria-expanded", String(open));
    if (!open && returnFocus) btn.focus();
  }
  btn.addEventListener("click", (e) => {
    e.stopPropagation();
    setFabOpen(!wrap.classList.contains("open"), false);
  });
  fabClose.addEventListener("click", () => setFabOpen(false, true));
  document.addEventListener("click", (e) => {
    if (wrap.classList.contains("open") && !wrap.contains(e.target)) setFabOpen(false, false);
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && wrap.classList.contains("open")) setFabOpen(false, true);
  });

  // Unified crisp 1.85px SVG icon system (replaces noisy emojis in UI controls)
  const SVG_MAP = {
    "📋": '<svg class="cs-ico" viewBox="0 0 24 24"><rect width="8" height="4" x="8" y="2" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/></svg>',
    "💾": '<svg class="cs-ico" viewBox="0 0 24 24"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/></svg>',
    "🗑": '<svg class="cs-ico" viewBox="0 0 24 24"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/></svg>',
    "🧹": '<svg class="cs-ico" viewBox="0 0 24 24"><path d="M3 6h18"/><path d="M7 12h10"/><path d="M10 18h4"/></svg>',
    "🚀": '<svg class="cs-ico" viewBox="0 0 24 24"><polygon points="6 3 20 12 6 21 6 3"/></svg>',
    "⏹": '<svg class="cs-ico" viewBox="0 0 24 24"><rect width="14" height="14" x="5" y="5" rx="2"/></svg>',
    "🔗": '<svg class="cs-ico" viewBox="0 0 24 24"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>',
    "📂": '<svg class="cs-ico" viewBox="0 0 24 24"><path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/></svg>',
    "✨": '<svg class="cs-ico" viewBox="0 0 24 24"><path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3Z"/></svg>',
    "🆔": '<svg class="cs-ico" viewBox="0 0 24 24"><rect width="18" height="14" x="3" y="5" rx="2"/><path d="M7 15h4"/><path d="M15 15h2"/><path d="M7 11h2"/><path d="M13 11h4"/></svg>',
    "🔐": '<svg class="cs-ico" viewBox="0 0 24 24"><rect width="18" height="11" x="3" y="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>',
    "📬": '<svg class="cs-ico" viewBox="0 0 24 24"><rect width="20" height="16" x="2" y="4" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/></svg>',
    "⚡": '<svg class="cs-ico" viewBox="0 0 24 24"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>',
    "📘": '<svg class="cs-ico" viewBox="0 0 24 24"><path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z"/></svg>',
    "📸": '<svg class="cs-ico" viewBox="0 0 24 24"><rect width="20" height="20" x="2" y="2" rx="5"/><path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z"/><line x1="17.5" x2="17.51" y1="6.5" y2="6.5"/></svg>',
    "🌐": '<svg class="cs-ico" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><path d="M2 12h20"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>',
    "🍪": '<svg class="cs-ico" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><circle cx="9" cy="9" r="1"/><circle cx="15" cy="10" r="1"/><circle cx="10" cy="15" r="1"/></svg>',
    "🎲": '<svg class="cs-ico" viewBox="0 0 24 24"><rect width="16" height="16" x="4" y="4" rx="2"/><circle cx="9" cy="9" r="1"/><circle cx="15" cy="15" r="1"/></svg>',
    "🔥": '<svg class="cs-ico" viewBox="0 0 24 24"><path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.07-2.14-.22-4.05 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.15.43-2.29 1-3a2.5 2.5 0 0 0 2.5 2.5z"/></svg>',
    "🕒": '<svg class="cs-ico" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>',
    "🪪": '<svg class="cs-ico" viewBox="0 0 24 24"><rect width="20" height="14" x="2" y="5" rx="2"/><circle cx="8" cy="12" r="2"/><path d="M14 10h4"/><path d="M14 14h4"/></svg>'
  };
  const emoRe = new RegExp(Object.keys(SVG_MAP).join("|"), "g");
  document.querySelectorAll("button, a.nav-drop-item, a.mode-tab, a.btn, a.btn-primary, a.btn-glass").forEach((el) => {
    if (el.closest("#csContactFab") || el.closest("#csMobileDrawer") || el.querySelector("svg")) return;
    if (emoRe.test(el.innerHTML)) {
      el.innerHTML = el.innerHTML.replace(/\uFE0F/g, "").replace(emoRe, (m) => SVG_MAP[m] || m);
    }
  });
})();
