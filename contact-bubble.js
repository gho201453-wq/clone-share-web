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
        <span>⚡ Hỗ trợ & Mua Key</span>
        <span style="color:#10b981;font-size:11px;">● Online</span>
      </div>
      <a class="cs-fab-item tele" href="https://t.me/Phobo889222" target="_blank" rel="noopener noreferrer">
        <span style="font-size:18px;">✈️</span>
        <span>Telegram @Phobo889222<span class="cs-fab-sub">Nhắn Admin mua Key / hỗ trợ 24/7</span></span>
      </a>
      <a class="cs-fab-item" href="/">
        <span style="font-size:18px;">🔐</span>
        <span>Tải CLONE SHARE .EXE<span class="cs-fab-sub">Nhập Key bản quyền để tải ngay</span></span>
      </a>
    </div>
    <button class="cs-fab-btn" id="csFabToggle" aria-label="Liên hệ Admin">
      💬<span class="cs-fab-dot"></span>
    </button>
  `;
  document.body.appendChild(wrap);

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
