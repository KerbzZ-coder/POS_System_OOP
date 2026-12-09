const themeToggle = document.querySelector("[data-theme-toggle]");
const root = document.documentElement;

themeToggle.addEventListener("click", () => {
  const isDark = root.dataset.theme === "dark";
  root.dataset.theme = isDark ? "light" : "dark";
  themeToggle.textContent = isDark ? "Dark Mode" : "Light Mode";
});