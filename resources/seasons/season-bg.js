// Cách dùng: const bg = SeasonBG(document.getElementById('bg'), 'spring'); bg.set('winter');
function SeasonBG(el, season, opts = {}) {
  const o = { base: 'assets/', hide: [], minScale: 0.5, horizon: 0.338, ...opts };
  const NS = 'http://www.w3.org/2000/svg';
  let name = season, uid = 'sbg' + Math.random().toString(36).slice(2, 7);

  function node(parent, tag, attrs) {
    const n = document.createElementNS(NS, tag);
    for (const k in attrs) n.setAttribute(k, attrs[k]);
    parent.appendChild(n);
    return n;
  }

  function draw() {
    const t = window.SEASON_THEMES[name];
    const w = el.clientWidth, h = el.clientHeight;
    if (!w || !h) return;
    // Ngang: khớp chiều rộng. Dọc: giữ cảnh đủ lớn và cắt bớt hai bên.
    const s = Math.max(w / 1920, Math.min(h / 1080, 1) * o.minScale);
    // Màn dọc: ép nhẹ chiều ngang của cảnh xa để thấy thêm núi và cây
    const sx = h > w ? Math.min(s, w / 1400) : s;
    const mid = (w - 1920 * sx) / 2;
    // Màn dọc: đỉnh nền đất nằm ở o.horizon (tỉ lệ chiều cao, tính từ trên)
    const dy = h > w ? Math.max(0, h * o.horizon - t.arc.top * s) : 0;
    el.textContent = '';
    const svg = node(el, 'svg', { width: '100%', height: '100%', viewBox: `0 0 ${w} ${h}`, style: 'display:block' });
    const defs = node(svg, 'defs', {});
    const grad = (id, y2, stops) => {
      const g = node(defs, 'linearGradient', { id: uid + id, x1: 0, y1: 0, x2: 0, y2, gradientUnits: 'userSpaceOnUse' });
      stops.forEach(([offset, c]) => node(g, 'stop', { offset, 'stop-color': c }));
      return `url(#${uid + id})`;
    };
    node(svg, 'rect', { id: 'sky', width: w, height: h, fill: grad('sky', 300 * s + dy, t.sky) });

    const layer = (key, x, k, oy = dy, kx = k) => {
      if (o.hide.includes(key)) return;
      const [lx, ly, lw, lh] = t.layers[key];
      node(svg, 'image', { id: key, href: `${o.base}${name}/${key}.webp`,
        x: x(lx, lw, kx), y: oy + ly * k, width: lw * kx, height: lh * k, preserveAspectRatio: 'none' });
    };
    const center = (lx, lw, k) => mid + lx * k;
    const left = (lx, lw, k) => lx * k;
    const right = (lx, lw, k) => w - (1920 - lx) * k;

    layer('clouds', center, s, dy, sx);
    layer('accents', center, s, dy, sx);
    // Mặt trời bám đỉnh màn hình để quầng sáng không bị cắt ngang
    if (t.layers.sun) layer('sun', h > w ? right : center, s, 0, h > w ? s : sx);
    layer('land', center, s, dy, sx);

    const { cx, top, rx, ry } = t.arc;
    const X = mid + cx * sx, Y = top * s + dy, RX = rx * sx, RY = ry * s;
    const arc = `M ${X - RX} ${Y + RY} A ${RX} ${RY} 0 0 1 ${X + RX} ${Y + RY}`;
    const bottom = Math.max(h, Y + RY) + 5;
    node(svg, 'path', { id: 'ground', d: `${arc} L ${X + RX} ${bottom} L ${X - RX} ${bottom} Z`,
      fill: grad('ground', h, [[Y / h, t.ground[0]], [1, t.ground[1]]]) });
    node(svg, 'path', { id: 'outline', d: arc, fill: 'none', stroke: t.outline,
      'stroke-width': Math.max(1.5, t.outlineWidth * s) });

    // Cành cây treo từ mép trên nên luôn bám đỉnh màn hình
    layer('tree-left', left, Math.min(s, w * 0.7 / 1000), 0);
    const k = h > w ? s * 0.8 : s;
    const [lx, ly, lw, lh] = t.layers['decor-right'];
    let oy = 0;
    // Cụm mọc từ đất (không chạm mép trên) phải đi theo đường cong
    if (h > w && ly > 10) {
      const dx = Math.min(1, Math.abs(w - lw * k / 2 - X) / RX);
      oy = Y + RY * (1 - Math.sqrt(1 - dx * dx)) + 8 * k - (ly + lh) * k;
    }
    layer('decor-right', right, k, oy);
  }

  const ro = new ResizeObserver(draw);
  ro.observe(el);
  draw();
  return {
    set(next) { name = next; draw(); },
    hide(keys) { o.hide = keys; draw(); },
    destroy() { ro.disconnect(); el.textContent = ''; }
  };
}
