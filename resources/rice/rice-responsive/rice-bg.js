// Cách dùng: const bg = RiceBG(el, 'lua-xanh'); bg.set('lua-chin'); bg.destroy();
function RiceBG(el, style, opts = {}) {
  const o = {
    base: 'assets/',
    horizonPortrait: 0.338,
    horizonLandscape: 0.26,
    clumpColumnStep: 0.5,
    clumpRowStep: 0.22,
    ...opts
  };
  const uid = 'rice' + Math.random().toString(36).slice(2, 7);
  let name = style;

  function draw() {
    const W = el.clientWidth, H = el.clientHeight;
    if (!W || !H) return;
    const t = window.RICE_DATA.themes[name], P = window.RICE_DATA.props;
    const portrait = H > W;
    const top = H * (portrait ? o.horizonPortrait : o.horizonLandscape);
    const s = Math.max(W / 1920, Math.min(H / 1080, 1) * 0.55);
    const k = Math.max(0.5, s);
    const drop = Math.min(portrait ? W * 0.16 : 200 * s, (H - top) * 0.4);
    const rx = W * 0.72, ry = drop / (1 - Math.sqrt(1 - (W / 2 / rx) ** 2));
    const arc = x => top + ry * (1 - Math.sqrt(Math.max(0, 1 - ((x - W / 2) / rx) ** 2)));
    let seed = 7;
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

    const grad = (id, stops, extra = 'x2="0" y2="1"') =>
      `<linearGradient id="${uid + id}" x1="0" y1="0" ${extra}>` +
      stops.map(([a, c]) => `<stop offset="${a}" stop-color="${c}"/>`).join('') + '</linearGradient>';
    // Ảnh vẽ: lấy đoạn sạch x = 70..1640 của khung gốc, phủ hết chiều ngang
    const cover = Math.max(W, 1570 * s), fx = cover / 1570;
    const picture = (key, fy = s, base = top, opacity = 1) => {
      const [x, y, w, h] = t.layers[key];
      return `<image href="${o.base}${name}-${key}.webp" x="${(W - cover) / 2 + (x - 70) * fx}" y="${base + (y - 280) * fy}" ` +
        `width="${w * fx}" height="${h * fy}" opacity="${opacity}" preserveAspectRatio="none"/>`;
    };

    let out = '<defs>' +
      grad('sky', t.sky, `x2="0" y2="${top}" gradientUnits="userSpaceOnUse"`) +
      grad('field', [[0, t.field[0]], [1, t.field[1]]]) +
      grad('ground', [[0, t.ground[0]], [0.18, t.ground[1]], [1, t.ground[2]]]) +
      t.clumps.map((c, i) => `<g id="${uid}c${i}">${c}</g>`).join('') + '</defs>' +
      `<rect width="${W}" height="${H}" fill="url(#${uid}sky)"/>`;

    if (top > 420 * s) out += picture('clouds', s * 0.8, top * 0.55, 0.85); // trời cao: thêm tầng mây
    out += picture('clouds');
    if (t.layers.sun) {
      const [, , w, h] = t.layers.sun;
      out += `<image href="${o.base}${name}-sun.webp" x="${W - (w + 200) * s}" y="0" width="${w * s}" height="${h * s}"/>`;
    }
    out += picture('land');

    const y0 = top + 22 * k, y1 = arc(0) + 70 * k;
    out += `<rect x="0" y="${y0}" width="${W}" height="${y1 - y0 + 40 * k}" fill="url(#${uid}field)"/>`;
    const prop = (body, w, h, x, y, sc) =>
      `<g transform="translate(${x - w * sc / 2} ${y - h * sc}) scale(${sc})">${body}</g>`;
    for (let y = y0 + 6 * k, row = 0; y < y1; row++) {
      const h = (22 + (y - y0) / (y1 - y0) * 72) * k;
      if (row === 3 || row === 7) {
        out += `<path d="M0 ${y + h * 0.12}H${W}" stroke="${t.dike}" stroke-width="${h * 0.12}"/>`;
      }
      for (let x = rand() * 20; x < W + 20; x += h * o.clumpColumnStep) {
        if (y - h < arc(Math.min(Math.max(x, 0), W))) {
          out += `<use href="#${uid}c${Math.floor(rand() * 5)}" transform="translate(${x} ${y}) scale(${h / 100})"/>`;
        }
      }
      if (row === 4) {
        out += prop(P.scarecrow, 160, 220, W * 0.1, y, 0.55 * k);
        out += name === 'lua-chin'
          ? prop(P.stack, 200, 190, W * 0.9, y, 0.6 * k)
          : prop(P.scarecrow, 160, 220, W * 0.91, y, 0.4 * k);
      }
      y += h * o.clumpRowStep;
    }

    let d = '';
    for (let i = 0; i <= 120; i++) d += `${i ? 'L' : 'M'}${W * i / 120} ${arc(W * i / 120).toFixed(1)}`;
    out += `<path d="${d}L${W} ${H}L0 ${H}Z" fill="url(#${uid}ground)"/>` +
      `<path d="${d}" fill="none" stroke="${t.line}" stroke-width="${Math.max(1.5, 3 * s)}"/>`;
    el.innerHTML = `<svg width="100%" height="100%" viewBox="0 0 ${W} ${H}" style="display:block">${out}</svg>`;
  }

  const ro = new ResizeObserver(draw);
  ro.observe(el);
  draw();
  return {
    set(next) { name = next; draw(); },
    destroy() { ro.disconnect(); el.innerHTML = ''; }
  };
}
