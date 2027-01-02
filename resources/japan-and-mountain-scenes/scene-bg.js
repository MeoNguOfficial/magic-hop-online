// Cách dùng: const bg = SceneBG(el, 'japan'); bg.set('mountain'); bg.destroy();
const SceneArt = (() => {
  const C = (x, y, r, f, e = '') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${f}" ${e}/>`;
  const R = (x, y, w, h, f, e = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${f}" ${e}/>`;
  const P = (d, f, e = '') => `<path d="${d}" fill="${f}" ${e}/>`;
  const L = (d, c, w) => P(d, 'none', `stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"`);
  const A = (w, h, body) => ({ w, h, body });
  const rng = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const heart = (x, y, s, f, e = '') => `<path transform="translate(${x} ${y}) scale(${s})" d="M0 28C-40 0 -30 -30 -12 -28C-5 -27 0 -20 0 -15C0 -20 5 -27 12 -28C30 -30 40 0 0 28Z" fill="${f}" ${e}/>`;
  const flower = (x, y, r, petal, core) => [0, 1, 2, 3, 4].map(i => C(x + Math.cos(i * 1.257) * r, y + Math.sin(i * 1.257) * r, r * 0.75, petal)).join('') + C(x, y, r * 0.55, core);

  function blossom(petal, core, seed) {
    const r = rng(seed);
    let b = L('M105 260C100 210 120 180 95 140C75 110 50 100 30 70M100 160C130 130 150 120 180 75M97 142C100 100 115 80 112 35M55 100L20 105M145 118L192 125', '#5b3426', 11);
    for (const [x, y] of [[30, 70], [180, 75], [112, 35], [20, 105], [192, 125], [60, 95], [140, 112], [105, 85], [70, 60], [150, 60]]) {
      for (let i = 0; i < 7; i++) b += flower(x + (r() - 0.5) * 48, y + (r() - 0.5) * 42, 5 + r() * 4, petal, core);
    }
    return A(220, 262, b);
  }
  const torii = () => A(200, 180, R(38, 40, 18, 140, '#d2362b') + R(144, 40, 18, 140, '#d2362b') + R(20, 62, 160, 13, '#d2362b') + R(92, 38, 16, 26, '#d2362b') +
    P('M2 12Q100 34 198 12L192 40Q100 52 8 40Z', '#d2362b') + P('M2 12Q100 34 198 12L197 22Q100 42 3 22Z', '#2b2326') + R(34, 168, 26, 12, '#2b2326') + R(140, 168, 26, 12, '#2b2326'));
  const toro = () => A(90, 140, R(34, 72, 22, 52, '#8d93a0') + R(18, 122, 54, 18, '#727885', 'rx="4"') + R(16, 62, 58, 12, '#727885', 'rx="3"') + R(24, 34, 42, 30, '#a5abb8') +
    R(34, 40, 22, 18, '#ffd76a') + P('M2 38Q30 30 45 10Q60 30 88 38Z', '#727885') + C(45, 10, 8, '#8d93a0'));
  const pagoda = () => {
    let b = R(68, 4, 5, 40, '#c9a13b');
    for (let i = 0; i < 4; i++) {
      const y = 40 + i * 55, w = 34 + i * 9;
      b += R(70 - w * 0.65, y + 14, w * 1.3, 42, '#c8463a') + R(70 - 8, y + 26, 16, 30, '#f6e3b8') +
        P(`M${70 - w - 6} ${y + 22}Q${70 - w * 0.5} ${y + 16} ${70 - w * 0.4} ${y}H${70 + w * 0.4}Q${70 + w * 0.5} ${y + 16} ${70 + w + 6} ${y + 22}Z`, '#34405c');
    }
    return A(140, 262, b);
  };
  const koi = () => {
    let b = L('M14 240V6', '#8a6a45', 6) + C(14, 8, 7, '#f6c445');
    [['#2f3a55', 30], ['#d2362b', 80], ['#2f7fc4', 128]].forEach(([c, y]) => {
      b += P(`M16 ${y}Q55 ${y - 14} 100 ${y + 8}L122 ${y - 4}L114 ${y + 16}L122 ${y + 36}L100 ${y + 26}Q55 ${y + 44} 16 ${y + 32}Z`, c) +
        C(32, y + 13, 8, '#fff') + C(32, y + 13, 4, '#111') + L(`M54 ${y + 6}q12 10 0 20M74 ${y + 7}q12 10 0 20`, '#fff', 3);
    });
    return A(130, 244, b);
  };
  const pine = () => {
    let b = R(52, 190, 16, 70, '#5a3d2e');
    for (let i = 3; i >= 0; i--) {
      const y = 8 + i * 48, w = 30 + i * 10;
      b += P(`M60 ${y}L${60 + w} ${y + 76}Q60 ${y + 58} ${60 - w} ${y + 76}Z`, i % 2 ? '#2f6b4a' : '#3d8259') + P(`M60 ${y}L${60 + w} ${y + 76}Q${60 + w * 0.4} ${y + 66} 60 ${y + 64}Z`, '#1f4d38', 'opacity=".5"');
    }
    return A(120, 262, b);
  };
  const rock = () => A(120, 80, P('M4 80L20 36L50 12L82 26L116 80Z', '#8c8f99') + P('M50 12L82 26L116 80H66Z', '#6d707c') + P('M20 36L50 12L46 44Z', '#a9adb8'));
  const cabin = () => A(160, 140, R(118, 22, 16, 42, '#6d4a38') + R(24, 64, 112, 76, '#b9773f') + L('M26 82H134M26 100H134M26 118H134', '#8d5528', 3) +
    P('M4 72L80 10L156 72L146 82L80 30L14 82Z', '#8e3b34') + P('M80 30L136 74H24Z', '#a4693a') + R(66, 94, 28, 46, '#5a3522') + R(36, 88, 20, 20, '#ffd76a') + R(104, 88, 20, 20, '#ffd76a'));
  const tent = () => A(140, 100, P('M4 98L70 8L136 98Z', '#e2692c') + P('M70 8L136 98H96Z', '#b94f1c') + P('M70 40L46 98H94Z', '#4a2a1c') + L('M70 8V0', '#5a3d2e', 5));
  const flowers = () => {
    const r = rng(4); let b = '';
    for (let i = 0; i < 24; i++) { const x = 12 + r() * 116; b += L(`M${x} 70Q${x - 5} 50 ${x + (r() - 0.5) * 20} ${30 + r() * 24}`, i % 2 ? '#3f8a34' : '#69b03f', 5); }
    for (let i = 0; i < 9; i++) b += flower(16 + r() * 108, 30 + r() * 28, 7, ['#fff', '#ffd23f', '#c58bff'][i % 3], '#f08a1d');
    return A(140, 70, b);
  };

  const sets = {
    japan: () => ({ 'cong-torii': torii(), 'cay-anh-dao': blossom('#ffb3c9', '#e85b86', 6), 'den-da': toro(), 'thap-chua': pagoda(), 'co-ca-chep': koi() }),
    mountain: () => ({ 'cay-thong': pine(), 'tang-da': rock(), 'nha-go': cabin(), 'leu-trai': tent(), 'co-hoa': flowers() })
  };
  const toSvg = a => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${a.w} ${a.h}" width="${a.w}" height="${a.h}">${a.body}</svg>`;
  return { sets, toSvg, rng, C, R, P, L, heart };
})();

// ground: [tên, khoảng cách từ mép, tỉ lệ]
const SCENE_THEMES = {
  japan: { sky: ['#6fb7ee', '#ffe1e8'], far: '#9db3dc', ground: ['#f3a9bd', '#dd7f9b'], line: '#8e3b55', hang: [],
    ground_: [['den-da', 590, 0.55], ['thap-chua', 490, 0.8], ['co-ca-chep', 370, 0.7], ['cong-torii', 235, 0.85], ['cay-anh-dao', 50, 1.05], ['den-da', 130, 0.75]] },
  mountain: { sky: ['#3f8fe0', '#d6f1ff'], far: '#7d9fce', ground: ['#6faf45', '#4d8a32'], line: '#234218', hang: [],
    ground_: [['cay-thong', 500, 0.45], ['cay-thong', 420, 0.65], ['nha-go', 310, 0.75], ['cay-thong', 190, 0.85], ['leu-trai', 400, 0.6], ['cay-thong', 50, 1.15], ['tang-da', 190, 0.8], ['co-hoa', 290, 0.75], ['co-hoa', 80, 1.05]] }
};

function SceneBG(el, theme, opts = {}) {
  const o = { horizonPortrait: 0.338, horizonLandscape: 0.26, ...opts };
  const uid = 'ev' + Math.random().toString(36).slice(2, 7);
  let name = theme;

  function draw() {
    const W = el.clientWidth, H = el.clientHeight;
    if (!W || !H) return;
    const t = SCENE_THEMES[name], A = SceneArt.sets[name](), { C, R, P, L, heart } = SceneArt;
    const portrait = H > W;
    const top = H * (portrait ? o.horizonPortrait : o.horizonLandscape);
    const s = portrait ? Math.min(W / 700, top / 330) : W / 1920 * Math.min(1, H / W * 1920 / 1080);
    const k0 = Math.max(s, 0.35);
    const drop = Math.min(portrait ? W * 0.16 : 200 * W / 1920, (H - top) * 0.4);
    const rx = W * 0.72, ry = drop / (1 - Math.sqrt(1 - (W / 2 / rx) ** 2));
    const arc = x => top + ry * (1 - Math.sqrt(Math.max(0, 1 - ((x - W / 2) / rx) ** 2)));
    const r = SceneArt.rng(17);
    const grad = (id, c, extra) => `<linearGradient id="${uid + id}" x1="0" y1="0" ${extra}><stop offset="0" stop-color="${c[0]}"/><stop offset="1" stop-color="${c[1]}"/></linearGradient>`;
    let out = '<defs>' + grad('sky', t.sky, `x2="0" y2="${top}" gradientUnits="userSpaceOnUse"`) + grad('g', t.ground, 'x2="0" y2="1"') + '</defs>' + R(0, 0, W, H, `url(#${uid}sky)`);

    // mây
    for (const [fx, fy, k] of [[0.16, 0.24, 1], [0.38, 0.5, 0.65], [0.74, 0.2, 0.85], [0.86, 0.55, 0.6]]) {
      out += `<g transform="translate(${W * fx} ${top * fy}) scale(${k * k0})" opacity=".9">` + C(0, 0, 28, '#fff') + C(34, -12, 38, '#fff') + C(74, 2, 26, '#fff') + R(-38, 0, 146, 28, '#fff', 'rx="14"') + '</g>';
    }
    const peak = (cx, hw, h, color, snow) => {
      const base = top + drop + 10, y = top - h, cap = 0.28;
      const at = f => [hw * f, y + (base - y) * f];
      const [dx, cy] = at(cap);
      return P(`M${cx - hw} ${base}L${cx - hw * 0.07} ${y}H${cx + hw * 0.07}L${cx + hw} ${base}Z`, color) +
        (snow ? P(`M${cx - dx - hw * 0.05} ${cy}L${cx - hw * 0.07} ${y}H${cx + hw * 0.07}L${cx + dx + hw * 0.05} ${cy}L${cx + dx * 0.5} ${cy - h * 0.08}L${cx} ${cy + h * 0.05}L${cx - dx * 0.5} ${cy - h * 0.08}Z`, '#fff') : '');
    };
    const hMax = Math.min(top * 0.75, 230 * k0);
    if (name === 'japan') { // núi Phú Sĩ
      out += peak(W * (portrait ? 0.5 : 0.68), Math.max(W * 0.22, hMax * 1.8), hMax, t.far, true);
    } else {
      for (const [fx, f] of [[0.04, 0.8], [0.2, 0.62], [0.36, 0.45], [0.52, 0.7], [0.68, 0.5], [0.82, 0.85], [0.98, 0.7]]) {
        out += peak(W * fx, hMax * f * 1.6 + W * 0.04, hMax * f, t.far, f > 0.6);
      }
      for (let x = 0; x <= W; x += 150 * k0) out += C(x, arc(x) + 30 * k0, (65 + r() * 30) * k0, '#4f8f5a');
    }

    const place = (key, x, y, k, flip, anchorY) =>
      `<g transform="translate(${x} ${y}) scale(${flip * k} ${k}) translate(${-A[key].w / 2} ${-A[key].h * anchorY})">${A[key].body}</g>`;
    for (const side of [1, -1]) {
      for (const [key, off, k] of t.ground_) {
        if (portrait && off * s > W * 0.45) continue;
        const x = side === 1 ? off * s : W - off * s;
        const edge = Math.min(Math.max(x - side * A[key].w * k * s * 0.35, 0), W);
        out += place(key, x, arc(edge) + 4, k * s, ['bao-li-xi', 'bia-mo', 'cay-neu', 'dua-hau'].includes(key) ? 1 : side, 1);
      }
    }
    let d = '';
    for (let i = 0; i <= 120; i++) d += `${i ? 'L' : 'M'}${W * i / 120} ${arc(W * i / 120).toFixed(1)}`;
    out += P(`${d}L${W} ${H}L0 ${H}Z`, `url(#${uid}g)`) + L(d, t.line, Math.max(2, 4 * W / 1920));
    for (const side of [1, -1]) {
      for (const [key, off, y, k] of t.hang) {
        if (portrait && off * s > W * 0.4) continue;
        out += place(key, side === 1 ? off * s : W - off * s, y * s, k * s, side === 1 || name === 'tet' ? 1 : -1, 0);
      }
    }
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
