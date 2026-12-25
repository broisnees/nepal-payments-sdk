// Layered contour lines for the Himalayan skyline.
export function landscape() {
  const ridges = [
    [112, 72, 104, 85, 123, 98, 128, 92, 110, 75, 91, 49, 95, 86, 116, 81, 98],
    [
      80, 111, 89, 139, 158, 119, 143, 110, 135, 82, 119, 102, 121, 45, 102, 72,
      129,
    ],
    [
      130, 159, 119, 165, 180, 155, 186, 158, 115, 146, 132, 168, 158, 129, 163,
      120, 145,
    ],
  ];
  let seed = 712;
  function split(a, b, n) {
    if (!n) return [a];
    seed = (seed * 16807) % 2147483647;
    const mid = (a + b) / 2 + (seed / 2147483647 - 0.5) * 2 ** (n * 0.85);
    return [...split(a, mid, n - 1), ...split(mid, b, n - 1)];
  }
  const layers = ridges.map((points, i) => {
    const heights = points.slice(1).flatMap((y, j) => split(points[j], y, 5));
    const lines = Array.from({ length: 27 }, (_, j) => {
      const t = j / 26;
      const coords = heights.map((y, x) =>
        Math.round(
          y * (1 - t) + t * 235 + Math.sin(x / 20 + i) * t * (1 - t) * 40,
        ),
      );
      return (
        '<path d="M0 ' +
        coords[0] +
        "l" +
        coords
          .slice(1)
          .map((v, k) => "3 " + (v - coords[k]))
          .join(" ") +
        ' 3 0"/>'
      );
    });
    return (
      '<path fill="#090909" d="' +
      lines[0].split('"')[1] +
      'V240H0Z"/><g fill="none" stroke="#ddd" stroke-opacity="' +
      [0.19, 0.31, 0.26][i] +
      '" stroke-width=".75">' +
      lines.join("") +
      "</g>"
    );
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1536 240"><defs><linearGradient id="sun" x2="0" y2="1"><stop stop-color="#ff5366"/><stop offset="1" stop-color="#a21735"/></linearGradient></defs><circle cx="409" cy="112" r="69" fill="url(#sun)"/>${layers.join("")}</svg>`;
}
