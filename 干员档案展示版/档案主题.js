(() => {
  const KEY = "ri-terminal-theme";
  const SUN_SVG = '<svg class="icon-sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>';
  const MOON_SVG = '<svg class="icon-moon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>';
  const HOME_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M19 12H5"/><path d="m12 19-7-7 7-7"/></svg>';

  function readSaved() {
    try {
      const value = localStorage.getItem(KEY);
      if (value === "dark" || value === "light") return value;
    } catch (_) {}
    return "light";
  }

  function applyTheme(theme) {
    const resolved = theme === "dark" ? "dark" : "light";
    document.documentElement.dataset.theme = resolved;
    const schemeMeta = document.querySelector('meta[name="color-scheme"]');
    if (schemeMeta) schemeMeta.setAttribute("content", resolved);
    document.querySelectorAll("[data-theme-toggle]").forEach((btn) => {
      const label = resolved === "dark" ? "切换至浅色模式" : "切换至深色模式";
      btn.setAttribute("aria-label", label);
      btn.setAttribute("title", label);
      btn.setAttribute("aria-pressed", String(resolved === "dark"));
    });
  }

  function toggleTheme() {
    const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    try { localStorage.setItem(KEY, next); } catch (_) {}
    applyTheme(next);
  }

  function mountUI() {
    const header = document.querySelector(".索引页眉, .页眉");
    if (header && !header.querySelector(".回到总站")) {
      const home = document.createElement("a");
      home.className = "回到总站";
      home.href = "/";
      home.setAttribute("aria-label", "返回总站首页");
      home.innerHTML = HOME_SVG + "<span>首页</span>";
      header.insertBefore(home, header.firstChild);
    }
    if (header && !header.querySelector("[data-theme-toggle]")) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "theme-toggle";
      btn.setAttribute("data-theme-toggle", "");
      btn.innerHTML = SUN_SVG + MOON_SVG;
      btn.addEventListener("click", toggleTheme);
      header.appendChild(btn);
    }
    document.querySelectorAll(".横向表格").forEach((wrap) => {
      if (!wrap.hasAttribute("tabindex")) wrap.setAttribute("tabindex", "0");
      if (!wrap.hasAttribute("role")) wrap.setAttribute("role", "region");
      if (!wrap.hasAttribute("aria-label")) wrap.setAttribute("aria-label", "数据表格");
    });
    applyTheme(readSaved());
  }

  applyTheme(readSaved());
  window.addEventListener("storage", (event) => {
    if (event.key === KEY) applyTheme(readSaved());
  });

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", mountUI);
  } else {
    mountUI();
  }
})();
