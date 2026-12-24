(() => {
  if (document.getElementById("csContactFab")) return;

  const style = document.createElement("style");
  style.textContent = `
    .cs-fab-wrap {
      position: fixed;
      right: 20px;
      bottom: 20px;
      z-index: 9990;
      font-family: "Plus Jakarta Sans", system-ui, -apple-system, sans-serif;
    }
    .cs-fab-btn {
      position: relative;
      width: 54px;
      height: 54px;
      border-radius: 999px;
      border: 1px solid rgba(251, 191, 36, 0.55);
      background: linear-gradient(135deg, #f59e0b, #f43f5e);
      color: #fff;
      font-size: 22px;
      display: grid;
      place-items: center;
      cursor: pointer;
      box-shadow: 0 12px 32px rgba(245, 158, 11, 0.42), 0 0 0 0 rgba(245, 158, 11, 0.5);
      animation: csFabPulse 2.4s infinite;
      transition: transform 0.2s ease, box-shadow 0.2s ease;
    }
    .cs-fab-btn:hover {
      transform: scale(1.08) translateY(-2px);
      box-shadow: 0 16px 38px rgba(245, 158, 11, 0.55);
    }
    .cs-fab-dot {
      position: absolute;
      top: 3px;
      right: 3px;
      width: 11px;
      height: 11px;
      border-radius: 50%;
      background: #10b981;
      border: 2px solid #08070b;
    }
    @keyframes csFabPulse {
      0% { box-shadow: 0 12px 30px rgba(245, 158, 11, 0.4), 0 0 0 0 rgba(245, 158, 11, 0.55); }
      70% { box-shadow: 0 12px 30px rgba(245, 158, 11, 0.4), 0 0 0 14px rgba(245, 158, 11, 0); }
      100% { box-shadow: 0 12px 30px rgba(245, 158, 11, 0.4), 0 0 0 0 rgba(245, 158, 11, 0); }
    }
    .cs-fab-menu {
      position: absolute;
      right: 0;
      bottom: 66px;
      width: 248px;
      padding: 12px;
      border-radius: 18px;
      background: rgba(16, 13, 24, 0.94);
      backdrop-filter: blur(18px);
      -webkit-backdrop-filter: blur(18px);
      border: 1px solid rgba(245, 158, 11, 0.35);
      box-shadow: 0 22px 55px rgba(0, 0, 0, 0.55);
      display: flex;
      flex-direction: column;
      gap: 8px;
      opacity: 0;
      transform: translateY(10px) scale(0.95);
      pointer-events: none;
      transition: all 0.2s cubic-bezier(0.22, 1, 0.36, 1);
    }
    [data-theme="light"] .cs-fab-menu {
      background: rgba(255, 255, 255, 0.96);
      border-color: rgba(217, 119, 6, 0.3);
      box-shadow: 0 18px 45px rgba(15, 23, 42, 0.16);
    }
    .cs-fab-wrap.open .cs-fab-menu {
      opacity: 1;
      transform: translateY(0) scale(1);
      pointer-events: auto;
    }
    .cs-fab-hdr {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 2px 4px 6px;
      border-bottom: 1px solid rgba(148, 163, 184, 0.16);
      font-size: 12px;
      font-weight: 800;
      color: #f59e0b;
    }
    .cs-fab-item {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 10px 12px;
      border-radius: 12px;
      text-decoration: none;
      font-size: 13px;
      font-weight: 700;
      color: #f8fafc;
      background: rgba(255, 255, 255, 0.06);
      border: 1px solid rgba(255, 255, 255, 0.08);
      transition: all 0.18s ease;
    }
    [data-theme="light"] .cs-fab-item {
      color: #0f172a;
      background: rgba(15, 23, 42, 0.04);
      border-color: rgba(15, 23, 42, 0.08);
    }
    .cs-fab-item:hover {
      transform: translateX(-2px);
      border-color: rgba(245, 158, 11, 0.55);
      background: rgba(245, 158, 11, 0.14);
    }
    .cs-fab-item.tele {
      background: linear-gradient(135deg, rgba(14, 165, 233, 0.22), rgba(16, 185, 129, 0.16));
      border-color: rgba(56, 189, 248, 0.4);
    }
    .cs-fab-sub {
      display: block;
      font-size: 11px;
      font-weight: 500;
      opacity: 0.72;
      margin-top: 1px;
    }
  `;
  document.head.appendChild(style);

  const wrap = document.createElement("div");
  wrap.className = "cs-fab-wrap";
  wrap.id = "csContactFab";
  wrap.innerHTML = `
    <div class="cs-fab-menu" role="menu">
      <div class="cs-fab-hdr">
        <span>Hỗ trợ & Mua Key</span>
        <span style="color:#16a34a;font-size:11px;">● Online</span>
      </div>
      <a class="cs-fab-item tele" href="https://t.me/Phobo889222" target="_blank" rel="noopener noreferrer">
        <svg class="cs-ico" style="width:18px;height:18px;" viewBox="0 0 24 24"><path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/></svg>
        <span>Telegram @Phobo889222<span class="cs-fab-sub">Nhắn Admin mua Key / hỗ trợ 24/7</span></span>
      </a>
      <a class="cs-fab-item" href="/">
        <svg class="cs-ico" style="width:18px;height:18px;" viewBox="0 0 24 24"><rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
        <span>Tải CLONE SHARE .EXE<span class="cs-fab-sub">Nhập Key bản quyền để tải ngay</span></span>
      </a>
    </div>
    <button class="cs-fab-btn" id="csFabToggle" aria-label="Liên hệ Admin">
      <svg class="cs-ico" style="width:20px;height:20px;" viewBox="0 0 24 24"><path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/></svg><span class="cs-fab-dot"></span>
    </button>
  `;
  document.body.appendChild(wrap);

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
    if (el.closest("#csContactFab") || el.querySelector("svg")) return;
    if (emoRe.test(el.innerHTML)) {
      el.innerHTML = el.innerHTML.replace(/\uFE0F/g, "").replace(emoRe, (m) => SVG_MAP[m] || m);
    }
  });

  const btn = document.getElementById("csFabToggle");
  btn.addEventListener("click", (e) => {
    e.stopPropagation();
    wrap.classList.toggle("open");
  });
  document.addEventListener("click", (e) => {
    if (!wrap.contains(e.target)) wrap.classList.remove("open");
    // Anime Ink Impact Spark FX on button/link clicks
    if (e.target.closest("button, a, .btn, .pill, .chip, .mode-tab, .note-tab")) {
      const x = e.clientX, y = e.clientY;
      const syms = ["✦", "★", "━", "✦", "╱", "╲", "★", "✦"];
      const cols = ["#ff5fa8", "#1d1a4a", "#8b7cff"];
      for (let i = 0; i < 8; i++) {
        const sp = document.createElement("span");
        sp.textContent = syms[i % syms.length];
        sp.style.cssText = `position:fixed;left:${x}px;top:${y}px;pointer-events:none;z-index:99999;font-size:${10 + (i % 3) * 3}px;font-weight:900;color:${cols[i % cols.length]};transform:translate(-50%,-50%);`;
        document.body.appendChild(sp);
        const ang = (Math.PI * 2 * i) / 8 + (Math.random() - 0.5) * 0.35;
        const dist = 26 + Math.random() * 28;
        sp.animate([
          { transform: "translate(-50%,-50%) scale(0.4) rotate(0deg)", opacity: 1 },
          { transform: `translate(calc(-50% + ${Math.cos(ang) * dist}px), calc(-50% + ${Math.sin(ang) * dist}px)) scale(1.15) rotate(${Math.round(ang * 57)}deg)`, opacity: 0 }
        ], { duration: 420, easing: "cubic-bezier(0.22, 1, 0.36, 1)" }).onfinish = () => sp.remove();
      }
    }
  });
})();
