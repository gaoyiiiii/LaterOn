// 注入到网页里执行的「打包本窗口」确认浮层。
// 后台先把 payload 放进一个一次性 JSON 节点，再执行本文件；用户点确认后，
// 由后台统一执行「存标签包 + 关标签」，本文件只负责问一句。
//
// ⚠️ 必须自包含：不依赖外部变量；顶层包在函数作用域里，因为 executeScript
//    可能在同一网页反复注入本文件（顶层 const/let 会重复声明报错）。
(() => {
  const PAYLOAD_NODE_ID = "lateron-pack-payload-data";
  const HOST_ID = "lateron-pack-confirm";

  function removeHost() {
    document.getElementById(HOST_ID)?.remove();
  }

  function show(payload) {
    removeHost();
    const data = payload || {};
    const dark = data.theme === "dark"
      || (data.theme !== "light" && window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches);

    const host = document.createElement("div");
    host.id = HOST_ID;
    // 双保险：内联 !important 能压过页面自己的样式表，保证浮层不被页面搞变形。
    host.style.setProperty("all", "initial", "important");
    const shadow = host.attachShadow({ mode: "open" });

    const style = document.createElement("style");
    style.textContent = `
      * { box-sizing: border-box; }
      .pk-root { position: fixed; inset: 0; z-index: 2147483647; font-family: system-ui, -apple-system, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif; }
      .pk-backdrop { position: absolute; inset: 0; background: rgba(20,16,12,.42); }
      .pk-panel { position: absolute; left: 50%; top: 50%; width: min(420px, calc(100vw - 36px)); transform: translate(-50%,-50%); border-radius: 16px; padding: 20px 20px 16px; background: ${dark ? "#242220" : "#fffdf9"}; color: ${dark ? "#f2ede6" : "#2b2622"}; box-shadow: 0 24px 70px rgba(0,0,0,.28); border: 1px solid ${dark ? "#3b3733" : "#eee5da"}; }
      .pk-brand { display: flex; align-items: center; gap: 8px; margin-bottom: 12px; font-size: 13px; font-weight: 800; letter-spacing: -.2px; opacity: .9; }
      .pk-logo { width: 24px; height: 24px; border-radius: 6px; display: block; }
      .pk-title { margin: 0 0 8px; font-size: 17px; line-height: 1.35; }
      .pk-body { margin: 0 0 18px; font-size: 12.5px; line-height: 1.65; color: ${dark ? "#c9c1b6" : "#6d635a"}; word-break: break-word; }
      .pk-foot { display: flex; justify-content: flex-end; gap: 8px; }
      button { font: inherit; cursor: pointer; border-radius: 9px; padding: 8px 14px; font-size: 12.5px; font-weight: 700; }
      .pk-ghost { border: 1px solid ${dark ? "#4a453f" : "#e2d8cc"}; background: transparent; color: inherit; }
      .pk-ghost:hover { background: ${dark ? "rgba(255,255,255,.06)" : "rgba(0,0,0,.04)"}; }
      .pk-primary { border: 1px solid transparent; background: linear-gradient(135deg,#ff7a45,#ff5c35); color: #fff; box-shadow: 0 8px 20px -8px rgba(255,92,53,.9); }
      .pk-primary:hover { filter: brightness(1.05); }
    `;
    shadow.appendChild(style);

    const root = document.createElement("div");
    root.className = "pk-root";
    root.innerHTML = `
      <div class="pk-backdrop"></div>
      <div class="pk-panel" role="dialog" aria-modal="true" aria-labelledby="lateron-pack-title">
        <div class="pk-brand"><img class="pk-logo" alt="" /><span>LaterOn</span></div>
        <h2 class="pk-title" id="lateron-pack-title"></h2>
        <p class="pk-body"></p>
        <footer class="pk-foot">
          <button type="button" class="pk-ghost"></button>
          <button type="button" class="pk-primary"></button>
        </footer>
      </div>`;
    shadow.appendChild(root);
    try {
      const logo = root.querySelector(".pk-logo");
      if (logo) logo.src = chrome.runtime.getURL("icon128.png");
    } catch {}
    root.querySelector(".pk-title").textContent = data.title || "";
    root.querySelector(".pk-body").textContent = data.body || "";
    const ghost = root.querySelector(".pk-ghost");
    const primary = root.querySelector(".pk-primary");
    ghost.textContent = data.cancelText || "取消";
    primary.textContent = data.okText || "打包并关闭";

    let done = false;
    const close = () => {
      if (done) return;
      done = true;
      removeHost();
      document.removeEventListener("keydown", onKey, true);
    };
    const onKey = (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        close();
      }
    };

    ghost.addEventListener("click", close);
    root.querySelector(".pk-backdrop").addEventListener("click", close);
    primary.addEventListener("click", () => {
      if (done) return;
      primary.disabled = true;
      try {
        chrome.runtime.sendMessage({ type: "CONFIRM_PACK_WINDOW" }, () => { void chrome.runtime.lastError; });
      } catch {}
      close();
    });

    document.documentElement.appendChild(host);
    document.addEventListener("keydown", onKey, true);
    try { primary.focus({ preventScroll: true }); } catch {}
  }

  // 后台把 payload 放进 JSON 节点再执行本文件：从这里读出来。
  const consume = () => {
    const node = document.getElementById(PAYLOAD_NODE_ID);
    let payload = null;
    try { payload = JSON.parse(node?.textContent || "null"); } catch {}
    node?.remove();
    if (!payload) return false;
    show(payload);
    return true;
  };

  // 同一网页再次注入时，先撤掉上一轮还挂着的浮层（不碰新注入的 payload 节点）。
  try { window.__laterOnPackCleanup?.(); } catch {}
  consume();
  window.__laterOnPackCleanup = () => { removeHost(); };
})();
