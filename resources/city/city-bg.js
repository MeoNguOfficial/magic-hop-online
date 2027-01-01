// Cách dùng: const bg = CityBG(el, 'day'); bg.set('night'); bg.destroy();
const CITY_THEMES = {
  day: { sky: ['#2f8fe8', '#c4ecff'], far: '#a9cdea', mid: '#7fabd3', walls: ['#f2b25c', '#e8745a', '#5fb3a8', '#7d8fd6', '#f1e3c6'],
         win: '#d9f3ff', winOff: '#4d6f96', roof: '#3d5272', ground: ['#4d9dab', '#3c7b87', '#25435d'], line: '#2b3547', leaf: ['#2f8a3a', '#6cc04a'] },
  night: { sky: ['#070b24', '#3b2a6b'], far: '#2b2c61', mid: '#1d2150', walls: ['#27325e', '#342a5c', '#1f4358', '#3a2f4f', '#233a66'],
         win: '#ffd76a', winOff: '#121836', roof: '#0d1230', ground: ['#188984', '#10525c', '#071b36'], line: '#38e1ff', leaf: ['#12384a', '#1f5a5e'] }
};

const CityArt = (() => {
  const rect = (x, y, w, h, fill, extra = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" ${extra}/>`;
  const circle = (x, y, r, fill, extra = '') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" ${extra}/>`;
  function rng(seed) { return () => (seed = (seed * 16807) % 2147483647) / 2147483647; }

  // Mỗi hàm trả về { w, h, body }, gốc toạ độ ở góc trên trái
  function building(t, w, h, color, seed, shop) {
    const r = rng(seed);
    let b = rect(0, 14, w, h - 14, color) + rect(w * 0.8, 14, w * 0.2, h - 14, '#000', 'opacity=".16"') +
      rect(-4, 10, w + 8, 10, t.roof) + rect(w * 0.18, 0, w * 0.22, 12, t.roof);
    const cols = Math.max(2, Math.floor(w / 32)), cw = (w - 12) / cols, floor = h - (shop ? 52 : 10);
    for (let y = 30; y + 18 < floor; y += 30) {
      for (let c = 0; c < cols; c++) b += rect(6 + c * cw + cw * 0.18, y, cw * 0.64, 17, r() < 0.62 ? t.win : t.winOff, 'rx="2"');
    }
    if (shop) {
      b += rect(8, h - 38, w - 16, 38, t.winOff) + rect(w / 2 - 12, h - 32, 24, 32, t.win);
      for (let i = 0; i < 6; i++) b += rect(2 + i * (w - 4) / 6, h - 50, (w - 4) / 6, 14, i % 2 ? '#fff' : '#e4485a', 'rx="4"');
    }
    return { w, h, body: b };
  }
  function lamp(t, night) {
    const glow = night ? circle(46, 22, 26, '#ffe38a', 'opacity=".25"') : '';
    return { w: 72, h: 180, body: glow + rect(12, 20, 7, 160, t.roof) + rect(12, 16, 36, 7, t.roof) + rect(36, 20, 20, 10, night ? '#ffe38a' : '#eef4fb', 'rx="4"') + rect(6, 170, 19, 10, t.roof) };
  }
  function tree(t) {
    return { w: 100, h: 130, body: rect(44, 70, 12, 60, '#5d4036') + circle(50, 52, 40, t.leaf[0]) + circle(28, 66, 25, t.leaf[0]) +
      circle(72, 66, 25, t.leaf[0]) + circle(42, 42, 27, t.leaf[1]) + circle(66, 56, 18, t.leaf[1]) };
  }
  function bush(t) {
    return { w: 100, h: 46, body: circle(24, 32, 20, t.leaf[0]) + circle(52, 24, 24, t.leaf[0]) + circle(78, 32, 20, t.leaf[0]) +
      circle(48, 20, 14, t.leaf[1]) + rect(6, 32, 88, 14, t.leaf[0]) };
  }
  function car(t, night) {
    const beam = night ? '<path d="M126 36L170 24V54Z" fill="#ffe38a" opacity=".35"/>' : '';
    return { w: 170, h: 64, body: beam + '<path d="M8 50V34Q10 28 30 27L46 8H88L108 27Q128 30 128 40V50Z" fill="#e4485a"/>' +
      `<path d="M50 13H66V27H38ZM72 13H85L99 27H72Z" fill="${t.win}"/>` + circle(34, 50, 12, '#1a1d28') + circle(102, 50, 12, '#1a1d28') +
      circle(34, 50, 5, '#cfd6e4') + circle(102, 50, 5, '#cfd6e4') };
  }
  function assets(mode) {
    const t = CITY_THEMES[mode], night = mode === 'night';
    return {
      'nha-cao': building(t, 130, 340, t.walls[3], 11), 'nha-vua': building(t, 150, 230, t.walls[1], 23),
      'nha-thap': building(t, 120, 150, t.walls[4], 37), 'cua-hang': building(t, 170, 150, t.walls[2], 41, true),
      'den-duong': lamp(t, night), 'cay': tree(t), 'bui-cay': bush(t), 'o-to': car(t, night)
    };
  }
  const toSvg = a => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-6 0 ${a.w + 12} ${a.h}" width="${a.w + 12}" height="${a.h}">${a.body}</svg>`;
  return { assets, toSvg, rng, rect, circle };
})();

function CityBG(el, mode, opts = {}) {
  const o = { horizonPortrait: 0.338, horizonLandscape: 0.26, ...opts };
  const uid = 'city' + Math.random().toString(36).slice(2, 7);
  let name = mode;

  function draw() {
    const W = el.clientWidth, H = el.clientHeight;
    if (!W || !H) return;
    const t = CITY_THEMES[name], A = CityArt.assets(name), { rect, circle } = CityArt;
    const portrait = H > W;
    const top = H * (portrait ? o.horizonPortrait : o.horizonLandscape);
    const s = Math.max(0.35, Math.min(W / 1920, H / 1080), portrait ? 0 : W / 1920);
    const drop = Math.min(portrait ? W * 0.16 : 200 * s, (H - top) * 0.4);
    const rx = W * 0.72, ry = drop / (1 - Math.sqrt(1 - (W / 2 / rx) ** 2));
    const arc = x => top + ry * (1 - Math.sqrt(Math.max(0, 1 - ((x - W / 2) / rx) ** 2)));
    const r = CityArt.rng(9);
    const grad = (id, colors, extra) => `<linearGradient id="${uid + id}" x1="0" y1="0" ${extra}>${colors.map((color, index) =>
      `<stop offset="${index === 0 ? 0 : index === colors.length - 1 ? 1 : 0.18}" stop-color="${color}"/>`).join('')}</linearGradient>`;
    let out = '<defs>' + grad('sky', t.sky, `x2="0" y2="${top}" gradientUnits="userSpaceOnUse"`) + grad('g', t.ground, 'x2="0" y2="1"') + '</defs>' +
      rect(0, 0, W, H, `url(#${uid}sky)`);

    if (name === 'night') {
      for (let i = 0; i < 90; i++) out += circle(r() * W, r() * top * 0.75, 0.6 + r() * 1.3, '#fff', `opacity="${0.4 + r() * 0.6}"`);
      out += circle(W * 0.66, top * 0.3, 34 * s + 6, '#fff3c4');
    } else {
      out += circle(W * 0.66, top * 0.3, 70 * s + 10, '#fff', 'opacity=".3"') + circle(W * 0.66, top * 0.3, 34 * s + 6, '#fff6b8');
      for (const [fx, fy, k] of [[0.18, 0.25, 1.1], [0.43, 0.52, 0.8], [0.82, 0.4, 1], [0.58, 0.68, 0.6]]) {
        out += `<g transform="translate(${W * fx} ${top * fy}) scale(${k * (s + 0.15)})" fill="#fff" opacity=".9">` +
          circle(0, 0, 30, '#fff') + circle(34, -14, 40, '#fff') + circle(76, 2, 28, '#fff') + rect(-40, 0, 150, 30, '#fff', 'rx="15"') + '</g>';
      }
    }

    // Đường chân trời xa: 2 lớp, cao dần về hai biên
    for (const [color, height, width] of [[t.far, 120, 70], [t.mid, 78, 90]]) {
      for (let x = -10; x < W; ) {
        const bw = width * s * (0.6 + r() * 0.7), edge = Math.abs(x + bw / 2 - W / 2) / (W / 2);
        const bh = height * s * (0.4 + r() * 0.6 + edge * 0.8);
        out += rect(x, top - bh, bw, bh + drop + 20, color);
        if (name === 'night') for (let i = 0; i < 4; i++) out += rect(x + r() * bw * 0.8, top - bh * r(), 3 * s + 1, 4 * s + 1, t.win, 'opacity=".55"');
        x += bw + 3 * s;
      }
    }

    // Đặt asset dọc 2 biên: [tên, khoảng cách từ mép, tỉ lệ, độ lún]. Vẽ từ xa tới gần.
    const layout = [
      ['nha-thap', 520, 0.55], ['nha-vua', 420, 0.65], ['cua-hang', 300, 0.75], ['nha-cao', 190, 0.95], ['nha-vua', 60, 1.05],
      ['cay', 470, 0.45], ['den-duong', 360, 0.65], ['cay', 235, 0.7], ['den-duong', 130, 0.85], ['bui-cay', 300, 0.65], ['cay', 20, 0.95], ['bui-cay', 110, 0.9]
    ];
    const ps = portrait ? Math.min(W / 650, (top + drop) / 420) : s;
    for (const side of [1, -1]) {
      for (const [key, off, k] of layout) {
        if (portrait && off * ps > W * 0.45) continue;
        const a = A[key], x = side === 1 ? off * ps : W - off * ps;
        const scale = k * ps;
        // chân đặt ở mép cao nhất của đường cong trong bề rộng asset, để không bị hở
        const edgeX = side === 1 ? x - a.w * scale / 2 : x + a.w * scale / 2;
        const base = arc(Math.min(Math.max(edgeX, 0), W)) + 3;
        out += `<g transform="translate(${x} ${base}) scale(${side * scale} ${scale}) translate(${-a.w / 2} ${-a.h})">${a.body}</g>`;
      }
    }

    let d = '';
    for (let i = 0; i <= 120; i++) d += `${i ? 'L' : 'M'}${W * i / 120} ${arc(W * i / 120).toFixed(1)}`;
    out += `<path d="${d}L${W} ${H}L0 ${H}Z" fill="url(#${uid}g)"/><path d="${d}" fill="none" stroke="${t.line}" stroke-width="${Math.max(2, 4 * s)}"/>`;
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
