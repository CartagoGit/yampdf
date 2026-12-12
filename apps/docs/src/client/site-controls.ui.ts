const root = document.documentElement;
const key = "yampdf-docs-theme";
const stored = window.localStorage.getItem(key);
if (stored === "light" || stored === "dark" || stored === "brand")
  root.dataset.theme = stored;
document
  .querySelectorAll<HTMLButtonElement>("button[data-theme]")
  .forEach((button) =>
    button.addEventListener("click", () => {
      const theme = button.dataset.theme;
      if (theme !== "light" && theme !== "dark" && theme !== "brand") return;
      root.dataset.theme = theme;
      window.localStorage.setItem(key, theme);
    }),
  );
