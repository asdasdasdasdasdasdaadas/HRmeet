// Apply the preference before styles load on every entry page.
(() => {
  const key = "hrmeet-theme";
  const system = matchMedia("(prefers-color-scheme: dark)");
  const root = document.documentElement;
  function apply(value) {
    const mode = value === "system" || value === "dark" ? value : "light";
    root.dataset.preference = mode;
    const dark = mode === "system" ? system.matches : mode === "dark";
    root.dataset.theme = dark ? "dark" : "light";
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = dark ? "#141617" : "#ffffff";
    window.dispatchEvent(new Event("themechange"));
  }
  window.applyTheme = (value) => {
    apply(value);
    try {
      localStorage.setItem(key, root.dataset.preference);
    } catch {}
  };
  let saved;
  try {
    saved = localStorage.getItem(key);
  } catch {}
  apply(saved);
  system.addEventListener("change", () => {
    if (root.dataset.preference === "system") apply("system");
  });
  window.addEventListener("storage", (event) => {
    if (!event.key || event.key === key) apply(event.newValue);
  });
})();
