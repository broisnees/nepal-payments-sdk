// Inline markup for data files: `code` and [text](/path).
export const inline = (text) =>
  text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replace(/`([^`]+)`/g, (_, c) => `<code>${c.replace(/([^<])\//g, "$1/<wbr>")}</code>`)
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2">$1</a>');
export const table = (head, rows) =>
  `<div class="table"><table><thead><tr>${head.map((h) => `<th scope="col">${inline(h)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${inline(c)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
export const list = (items, tag = "ul") =>
  `<${tag}>${items.map((i) => `<li>${inline(i)}</li>`).join("")}</${tag}>`;
