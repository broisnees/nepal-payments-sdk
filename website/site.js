const root = document.documentElement;
root.dataset.theme =
  localStorage.getItem("theme") ||
  (matchMedia("(prefers-color-scheme:dark)").matches ? "dark" : "light");
document.getElementById("theme").onclick = () => {
  root.dataset.theme = root.dataset.theme === "dark" ? "light" : "dark";
  localStorage.setItem("theme", root.dataset.theme);
};
const tabs = document.querySelectorAll(".tabs button");
for (const button of tabs)
  button.onclick = () => {
    for (const tab of tabs) {
      tab.setAttribute("aria-pressed", String(tab === button));
      document.getElementById(tab.getAttribute("aria-controls")).hidden =
        tab !== button;
    }
  };
for (const button of document.querySelectorAll("[data-copy]"))
  button.onclick = async () => {
    const code = button.closest(".code").querySelector("code");
    try {
      await navigator.clipboard.writeText(code.textContent);
      button.textContent = "Copied";
    } catch {
      window.getSelection().selectAllChildren(code);
      button.textContent = "Selected";
    }
    setTimeout(() => (button.textContent = "Copy"), 1800);
  };
