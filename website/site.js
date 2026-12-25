const root = document.documentElement;
root.dataset.theme =
  localStorage.getItem("theme") ||
  root.dataset.theme ||
  (matchMedia("(prefers-color-scheme:dark)").matches ? "dark" : "light");
document.getElementById("theme").onclick = () => {
  root.dataset.theme = root.dataset.theme === "dark" ? "light" : "dark";
  localStorage.setItem("theme", root.dataset.theme);
};
const tabs = document.querySelectorAll(".tabs button, .managers button");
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
for (const link of document.querySelectorAll(".mobile a")) {
  link.onclick = () => {
    link.closest("details").open = false;
  };
}
const anchors = [...document.querySelectorAll('.toc a[href^="#"]')];
if (anchors.length) {
  const updateSection = () => {
    const current = anchors.findLast(
      (a) => document.querySelector(a.hash).getBoundingClientRect().top <= 110,
    );
    for (const a of anchors) a.classList.toggle("current", a === current);
  };
  addEventListener("scroll", updateSection, { passive: true });
  updateSection();
}
