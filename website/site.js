const root = document.documentElement;
if (document.getElementById("theme")) {
  root.dataset.theme =
    localStorage.getItem("theme") ||
    root.dataset.theme ||
    (matchMedia("(prefers-color-scheme:dark)").matches ? "dark" : "light");
  const theme = document.getElementById("theme");
  theme.ariaPressed = String(root.dataset.theme === "dark");
  theme.onclick = () => {
    root.dataset.theme = root.dataset.theme === "dark" ? "light" : "dark";
    theme.ariaPressed = String(root.dataset.theme === "dark");
    localStorage.setItem("theme", root.dataset.theme);
  };
}
for (const group of document.querySelectorAll(".managers")) {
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
const gatewayTabs = [...document.querySelectorAll("[role=tab]")];
function selectTab(tab) {
  for (const t of gatewayTabs) {
    const on = t === tab;
    t.setAttribute("aria-selected", String(on));
    t.tabIndex = on ? 0 : -1;
    document.getElementById(t.getAttribute("aria-controls")).hidden = !on;
  }
}
for (const [i, tab] of gatewayTabs.entries()) {
  tab.onclick = () => selectTab(tab);
  tab.onkeydown = (event) => {
    const last = gatewayTabs.length - 1;
    const to = {
      ArrowDown: i === last ? 0 : i + 1,
      ArrowRight: i === last ? 0 : i + 1,
      ArrowUp: i ? i - 1 : last,
      ArrowLeft: i ? i - 1 : last,
      Home: 0,
      End: last,
    }[event.key];
    if (to === undefined) return;
    event.preventDefault();
    selectTab(gatewayTabs[to]);
    gatewayTabs[to].focus();
  };
}
const notice = document.querySelector("[role=status]");
let hideNotice;
function announce(message) {
  clearTimeout(hideNotice);
  notice.textContent = message;
  notice.hidden = false;
  hideNotice = setTimeout(() => (notice.hidden = true), 2200);
}
for (const button of document.querySelectorAll("[data-copy], [data-page]")) {
  const original = button.innerHTML;
  const code = button.closest(".code")?.querySelector("code");
  let restore;
  button.onclick = async () => {
    if (button.ariaBusy === "true") return;
    clearTimeout(restore);
    button.ariaBusy = "true";
    const label = button.hasAttribute("data-page") ? "Markdown" : "Code";
    function feedback(state, message) {
      button.replaceChildren(
        document.getElementById(state).content.cloneNode(true),
      );
      if (!code || button.closest(".command")) {
        const text = document.createElement("span");
        text.textContent = message;
        button.append(text);
      }
    }
    const pending = setTimeout(() => feedback("loading", "Copying"), 180);
    try {
      if (code) await navigator.clipboard.writeText(code.textContent);
      else {
        const content = fetch(button.dataset.page, {
          signal: AbortSignal.timeout(8000),
        }).then(async (r) => {
          if (!r.ok) throw Error();
          return new Blob([await r.text()], { type: "text/plain" });
        });
        if (typeof ClipboardItem === "function" && navigator.clipboard?.write) {
          await navigator.clipboard.write([
            new ClipboardItem({ "text/plain": content }),
          ]);
        } else
          await navigator.clipboard.writeText(await (await content).text());
      }
      feedback("done", "Copied");
      announce(label + " copied");
    } catch {
      button.innerHTML = original;
      if (code) {
        window.getSelection()?.selectAllChildren(code);
        announce("Code selected. Copy it manually.");
      } else announce("Copy failed. Use Open → Markdown.");
    } finally {
      clearTimeout(pending);
      button.ariaBusy = "false";
      restore = setTimeout(() => (button.innerHTML = original), 1600);
    }
  };
}
for (const link of document.querySelectorAll(".mobile a")) {
  link.onclick = () => {
    link.closest("details").open = false;
  };
}
const anchors = [...document.querySelectorAll('.toc a[href^="#"]')];
if (anchors.length) {
  const updateSection = () => {
    const current =
      window.innerHeight + scrollY >= document.documentElement.scrollHeight - 2
        ? anchors.at(-1)
        : anchors.findLast(
            (a) =>
              document.querySelector(a.hash).getBoundingClientRect().top <= 110,
          );
    for (const a of anchors)
      a.classList.toggle("current", a === (current ?? anchors[0]));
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
const copyPage = document.querySelector("[data-page]");
if (copyPage) {
  const modes = document.querySelectorAll("[data-mode]");
  function setMode(name) {
    root.dataset.theme = name;
    for (const button of modes)
      button.setAttribute("aria-pressed", String(button.dataset.mode === name));
  }
  setMode(
    innerWidth > 760 && localStorage.getItem("docs-theme") === "light"
      ? "light"
      : "dark",
  );
  for (const button of modes)
    button.onclick = () => {
      setMode(button.dataset.mode);
      localStorage.setItem("docs-theme", button.dataset.mode);
    };
  const key = document.querySelector(".sidebar kbd");
  if (!/Mac|iPhone|iPad/.test(navigator.platform)) key.textContent = "Ctrl";
  const collapse = document.querySelector("[data-collapse]");
  const expand = document.querySelector("[data-expand]");
  collapse.onclick = () => {
    root.classList.add("collapsed");
    expand.focus();
  };
  expand.onclick = () => {
    root.classList.remove("collapsed");
    collapse.focus();
  };
  const openPage = document.querySelector(".open-page");
  document.addEventListener("click", (e) => {
    if (!openPage.contains(e.target)) openPage.open = false;
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") openPage.open = false;
  });
  const active = document.querySelector(".sidebar [aria-current]");
  const sidebar = active.closest("aside");
  if (active.offsetTop + active.offsetHeight > sidebar.clientHeight - 70)
    sidebar.scrollTop = active.offsetTop - sidebar.clientHeight / 2;
}
