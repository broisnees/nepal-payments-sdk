// Sequence diagram as inline SVG. Steps are [from, to, label, dashed] with
// actor indexes 0 (browser), 1 (your server) and 2 (gateway). from === to draws a note.
const X = [100, 350, 600];
const ROW = 42;
const esc = (s) =>
  s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll('"', "&quot;");

export function diagram(id, name, steps) {
  const actors = ["Buyer's browser", "Your server", name];
  const height = 78 + steps.length * ROW;
  const lanes = actors
    .map(
      (label, i) =>
        `<line class="lane" x1="${X[i]}" y1="44" x2="${X[i]}" y2="${height - 14}"/><rect class="actor" x="${X[i] - 76}" y="10" width="152" height="34" rx="8"/><text class="who" x="${X[i]}" y="32">${esc(label)}</text>`,
    )
    .join("");
  const rows = steps
    .map(([from, to, label, dashed], i) => {
      const y = 84 + i * ROW;
      if (from === to) {
        const w = Math.max(120, label.length * 6.9 + 24);
        const x = Math.min(Math.max(X[from] - w / 2, 4), 696 - w);
        return `<rect class="note" x="${x}" y="${y - 21}" width="${w}" height="27" rx="7"/><text x="${x + w / 2}" y="${y - 3}">${esc(label)}</text>`;
      }
      const dir = to > from ? 1 : -1;
      const end = X[to] - dir * 3;
      return `<text x="${(X[from] + X[to]) / 2}" y="${y - 8}">${esc(label)}</text><path class="${dashed ? "reply" : "call"}" d="M${X[from]} ${y}H${end}"/><path class="head" d="M${end} ${y}l${-dir * 8} -4.5v9z"/>`;
    })
    .join("");
  return `<figure class="flow" tabindex="0" aria-label="${esc(name)} payment sequence"><svg viewBox="0 0 700 ${height}" role="img" aria-labelledby="flow-${id}"><title id="flow-${id}">${esc(name)} payment sequence. The numbered steps below describe it.</title>${lanes}${rows}</svg></figure>`;
}
