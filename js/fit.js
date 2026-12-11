// Fitting the output to the wall: the four corners of the picture can be pulled to where the
// screen's corners are (a projector standing off to one side throws a trapezoid), the edges
// trimmed, and the picture cut to an ellipse.
//
// A fit is { corners: [[x, y] x 4], mask, trim, grid }: the corners top-left, top-right,
// bottom-right, bottom-left as fractions of the window (0..1, a little beyond allowed), mask
// 'none' or 'ellipse', trim the share cut from every edge, grid whether the lining-up grid shows.
// The player lays it on its whole stage with CSS, so every kind of deck, the blackout and the
// grid are warped alike; the controller's preview is left square.

export const FLAT = () => ({ corners: [[0, 0], [1, 0], [1, 1], [0, 1]], mask: 'none', trim: 0, grid: false });
export const isFlat = (fit) => fit.corners.every((c, i) => Math.abs(c[0] - FLAT().corners[i][0]) < 1e-4 && Math.abs(c[1] - FLAT().corners[i][1]) < 1e-4);
export function cleanFit(fit) {
  const f = FLAT();
  if (fit && Array.isArray(fit.corners) && fit.corners.length === 4) f.corners = fit.corners.map((c, i) => [0, 1].map((k) => { const v = Number(c && c[k]); return isFinite(v) ? Math.min(1.15, Math.max(-0.15, v)) : f.corners[i][k]; }));
  if (fit && fit.mask === 'ellipse') f.mask = 'ellipse';
  if (fit && isFinite(Number(fit.trim))) f.trim = Math.min(0.4, Math.max(0, Number(fit.trim)));
  f.grid = !!(fit && fit.grid);
  return f;
}

// The 3x3 projective map that takes the rectangle w x h onto the four points q (in the same
// order as the corners), as the sixteen numbers of a CSS matrix3d. Eight unknowns, eight
// equations (two per corner), solved by elimination. Null when the four points do not span a
// proper quadrilateral.
export function quadMatrix(w, h, q) {
  const src = [[0, 0], [w, 0], [w, h], [0, h]], m = [];
  for (let i = 0; i < 4; i++) {
    const [x, y] = src[i], [u, v] = q[i];
    m.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u]);
    m.push([0, 0, 0, x, y, 1, -v * x, -v * y, v]);
  }
  for (let c = 0; c < 8; c++) {
    let p = c;
    for (let r = c + 1; r < 8; r++) if (Math.abs(m[r][c]) > Math.abs(m[p][c])) p = r;
    if (Math.abs(m[p][c]) < 1e-9) return null;
    [m[c], m[p]] = [m[p], m[c]];
    for (let r = 0; r < 8; r++) {
      if (r === c) continue;
      const f = m[r][c] / m[c][c];
      for (let k = c; k < 9; k++) m[r][k] -= f * m[c][k];
    }
  }
  const s = m.map((row, i) => row[8] / row[i]);          // a b c / d e f / g h 1
  return [s[0], s[3], 0, s[6], s[1], s[4], 0, s[7], 0, 0, 1, 0, s[2], s[5], 0, 1];
}

// Lay a fit on the player's stage element. w, h: the window's size in CSS pixels.
export function applyFit(stage, grid, fit, w, h) {
  const m = isFlat(fit) ? null : quadMatrix(w, h, fit.corners.map(([x, y]) => [x * w, y * h]));
  stage.style.transformOrigin = '0 0';
  stage.style.transform = m ? `matrix3d(${m.map((v) => +v.toFixed(10)).join(',')})` : '';
  const t = fit.trim * 100;
  stage.style.clipPath = fit.mask === 'ellipse' ? `ellipse(${50 - t}% ${50 - t}% at 50% 50%)` : t > 0 ? `inset(${t}%)` : '';
  grid.classList.toggle('hidden', !fit.grid);
}

// The lining-up grid: lines every tenth, the frame, both diagonals, a circle (it must look round
// on the wall) and the middle cross. Drawn once; it stretches with the stage.
export const GRID_SVG = (() => {
  let s = '<svg viewBox="0 0 160 90" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg" fill="none" stroke="#fff" stroke-width="0.25" vector-effect="non-scaling-stroke">';
  for (let i = 1; i < 10; i++) s += `<path d="M${i * 16} 0V90M0 ${i * 9}H160" opacity="0.45"/>`;
  s += '<path d="M0 0L160 90M160 0L0 90" opacity="0.6"/><rect x="0.4" y="0.4" width="159.2" height="89.2" stroke="#ffb547" stroke-width="0.8"/>';
  s += '<ellipse cx="80" cy="45" rx="36" ry="36" stroke="#ffb547" stroke-width="0.5"/><path d="M80 37V53M72 45H88" stroke="#ffb547" stroke-width="0.5"/>';
  for (const [x, y, dx, dy] of [[0, 0, 1, 1], [160, 0, -1, 1], [160, 90, -1, -1], [0, 90, 1, -1]]) s += `<path d="M${x} ${y + dy * 9}V${y}H${x + dx * 9}" stroke="#ffb547" stroke-width="1.6"/>`;
  return s + '</svg>';
})();
