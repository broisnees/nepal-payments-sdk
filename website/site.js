const root = document.documentElement;
root.dataset.theme =
  localStorage.getItem("theme") ||
  root.dataset.theme ||
  (matchMedia("(prefers-color-scheme:dark)").matches ? "dark" : "light");
document.getElementById("theme").onclick = () => {
  root.dataset.theme = root.dataset.theme === "dark" ? "light" : "dark";
  localStorage.setItem("theme", root.dataset.theme);
};
for (const group of document.querySelectorAll(".managers, .switches")) {
  const tabs = group.querySelectorAll("button");
  for (const button of tabs)
    button.onclick = () => {
      for (const tab of tabs) {
        tab.setAttribute("aria-pressed", String(tab === button));
        document.getElementById(tab.getAttribute("aria-controls")).hidden =
          tab !== button;
      }
    };
}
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
const dialog = document.querySelector("dialog");
const input = dialog.querySelector("input");
const results = dialog.querySelector("section");
let pages;
function showResults() {
  const words = input.value.toLowerCase().trim().split(/\s+/);
  results.replaceChildren();
  const matches = pages.filter((page) =>
    words.every((word) => page.text.toLowerCase().includes(word)),
  );
  matches.sort(
    (a, b) =>
      Number(words.every((w) => b.title.toLowerCase().includes(w))) -
      Number(words.every((w) => a.title.toLowerCase().includes(w))),
  );
  for (const page of matches) {
    const link = document.createElement("a");
    link.href = page.href;
    link.textContent = page.title;
    results.append(link);
  }
  if (!matches.length)
    results.textContent = "No guides found. Try another gateway or topic.";
}
async function search() {
  dialog.showModal();
  input.value = "";
  results.textContent = "Loading guides…";
  try {
    pages ??= await fetch("/search.json").then((r) => r.json());
    showResults();
  } catch {
    results.textContent =
      "Could not load the guides. Close search and try again.";
  }
}
for (const button of document.querySelectorAll("[data-search]"))
  button.onclick = search;
dialog.querySelector("button").onclick = () => dialog.close();
input.oninput = () => {
  if (pages) showResults();
};
input.onkeydown = (e) => {
  if (e.key === "Enter") results.querySelector("a")?.click();
};
document.addEventListener("keydown", (e) => {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
    e.preventDefault();
    if (!dialog.open) search();
  }
});
const menu = document.querySelector(".menu");
document.addEventListener("click", (event) => {
  if (!menu.contains(event.target) || event.target.closest("a"))
    menu.open = false;
});
