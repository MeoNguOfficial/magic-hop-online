// Cách dùng: const bg = EventBG(el, 'tet'); bg.set('valentine'); bg.set('halloween'); bg.destroy();
const EVENT_ASSET_BASE = new URL('./assets/', document.currentScript.src).href;
const EventArt = (() => {
  const C = (x, y, r, f, e = '') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${f}" ${e}/>`;
  const R = (x, y, w, h, f, e = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${f}" ${e}/>`;
  const P = (d, f, e = '') => `<path d="${d}" fill="${f}" ${e}/>`;
  const L = (d, c, w) => P(d, 'none', `stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"`);
  const rng = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const heart = (x, y, s, f, e = '') => `<path transform="translate(${x} ${y}) scale(${s})" d="M0 28C-40 0 -30 -30 -12 -28C-5 -27 0 -20 0 -15C0 -20 5 -27 12 -28C30 -30 40 0 0 28Z" fill="${f}" ${e}/>`;
  return { rng, C, R, P, L, heart };
})();

// ground: [tên, khoảng cách từ mép, tỉ lệ] | hang: treo từ mép trên [tên, cách mép, y, tỉ lệ]
const EVENT_ASSET_SIZES = {
  tet: {
    'luy-tre': { w: 150, h: 262 }, 'cay-mai': { w: 220, h: 262 }, 'cay-dao': { w: 220, h: 262 },
    'cay-neu': { w: 130, h: 330 }, 'banh-chung': { w: 110, h: 90 }, 'bao-li-xi': { w: 70, h: 100 },
    'banh-tet': { w: 130, h: 70 }, 'dua-hau': { w: 100, h: 90 }, 'den-long': { w: 90, h: 150 },
    phao: { w: 80, h: 200 }
  },
  valentine: {
    'cay-tim': { w: 200, h: 250 }, 'hop-qua': { w: 100, h: 100 },
    'bui-hoa-hong': { w: 150, h: 96 }, 'bong-bay-tim': { w: 120, h: 200 }
  },
  halloween: {
    'cay-kho': { w: 220, h: 262 }, 'bia-mo': { w: 90, h: 110 }, 'bi-ngo': { w: 120, h: 100 },
    'con-ma': { w: 90, h: 110 }, 'con-doi': { w: 120, h: 60 }
  }
};

const EVENT_THEMES = {
  tet: { sky: ['#8f0f16', '#ffb45a'], far: '#a8262a', ground: ['#c8231d', '#8f1212'], line: '#ffd45c',
    ground_: [['luy-tre', 480, 0.6], ['cay-mai', 340, 0.7], ['luy-tre', 30, 1.1], ['cay-neu', 230, 0.85], ['banh-chung', 450, 0.6], ['cay-dao', 110, 1], ['bao-li-xi', 390, 0.6], ['banh-tet', 280, 0.75], ['dua-hau', 180, 0.8]],
    hang: [['den-long', 80, -10, 1.15], ['den-long', 230, -30, 0.85], ['phao', 350, -10, 0.9], ['den-long', 470, -50, 0.65]] },
  valentine: { sky: ['#ff7fa8', '#ffe3ec'], far: '#f7a8c4', ground: ['#f0689a', '#d94b80'], line: '#8e1f4c',
    ground_: [['cay-tim', 360, 0.65], ['cay-tim', 120, 1.05], ['hop-qua', 420, 0.6], ['bui-hoa-hong', 270, 0.85], ['bui-hoa-hong', 40, 1], ['hop-qua', 190, 0.75]],
    hang: [['bong-bay-tim', 110, 30, 1.1], ['bong-bay-tim', 360, 60, 0.7]] },
  halloween: { sky: ['#130a2b', '#7b2f7a'], far: '#2c1445', ground: ['#3a1d52', '#1a0b29'], line: '#ff8a1f',
    ground_: [['cay-kho', 360, 0.65], ['bia-mo', 450, 0.55], ['cay-kho', 100, 1.1], ['bia-mo', 300, 0.75], ['bi-ngo', 390, 0.6], ['bi-ngo', 210, 0.9], ['bi-ngo', 50, 1.1]],
    hang: [['con-ma', 300, 90, 0.8], ['con-doi', 130, 40, 0.9], ['con-doi', 460, 70, 0.6]] }
};

function EventBG(el, theme, opts = {}) {
  const o = { horizonPortrait: 0.338, horizonLandscape: 0.26, ...opts };
  const uid = 'ev' + Math.random().toString(36).slice(2, 7);
  let name = theme;

  function draw() {
    const W = el.clientWidth, H = el.clientHeight;
    if (!W || !H) return;
    const t = EVENT_THEMES[name], A = EVENT_ASSET_SIZES[name], { C, R, P, L, heart } = EventArt;
    const portrait = H > W;
    const top = H * (portrait ? o.horizonPortrait : o.horizonLandscape);
    const s = portrait ? Math.min(W / 700, top / 330) : W / 1920 * Math.min(1, H / W * 1920 / 1080);
    const k0 = Math.max(s, 0.35);
    const drop = Math.min(portrait ? W * 0.16 : 200 * W / 1920, (H - top) * 0.4);
    const rx = W * 0.72, ry = drop / (1 - Math.sqrt(1 - (W / 2 / rx) ** 2));
    const arc = x => top + ry * (1 - Math.sqrt(Math.max(0, 1 - ((x - W / 2) / rx) ** 2)));
    const r = EventArt.rng(17);
    const grad = (id, c, extra) => `<linearGradient id="${uid + id}" x1="0" y1="0" ${extra}><stop offset="0" stop-color="${c[0]}"/><stop offset="1" stop-color="${c[1]}"/></linearGradient>`;
    let out = '<defs>' + grad('sky', t.sky, `x2="0" y2="${top}" gradientUnits="userSpaceOnUse"`) + grad('g', t.ground, 'x2="0" y2="1"') + '</defs>' + R(0, 0, W, H, `url(#${uid}sky)`);

    if (name === 'tet') { // pháo hoa + mái đình, chùa
      for (const [fx, fy, c] of [[0.34, 0.35, '#ffe27a'], [0.64, 0.25, '#ff9ecb'], [0.5, 0.6, '#fff1c9']]) {
        for (let i = 0; i < 18; i++) {
          const a = i * 0.349, x = W * fx, y = top * fy, d = 55 * k0;
          out += L(`M${x + Math.cos(a) * d * 0.35} ${y + Math.sin(a) * d * 0.35}L${x + Math.cos(a) * d} ${y + Math.sin(a) * d}`, c, 3 * k0);
        }
      }
      for (const fx of [0.22, 0.78]) {
        const dinh = R(-70, -46, 140, 50, t.far) + [-52, -18, 16, 44].map(x => R(x, -38, 9, 38, '#ffd08a')).join('') +
          P('M-128 -66Q-112 -40 -80 -42H80Q112 -40 128 -66Q104 -56 88 -62Q62 -96 44 -104H-44Q-62 -96 -88 -62Q-104 -56 -128 -66Z', t.far) +
          L('M-48 -106Q-34 -116 -22 -106H22Q34 -116 48 -106', t.far, 7) + C(0, -113, 8, t.far);
        out += `<g transform="translate(${W * fx} ${arc(W * fx)}) scale(${k0})">${dinh}</g>`;
      }
    } else {
      if (name === 'halloween') { // trăng và nhà ma
        out += C(W * 0.62, top * 0.38, 55 * k0 + 6, '#ffe9a8');
        out += `<g transform="translate(${W * 0.2} ${arc(W * 0.2)}) scale(${k0})">` + P('M-70 0V-70L-45 -100L-20 -70V-110L5 -150L30 -110V-70L55 -95L75 -70V0Z', t.far) +
          [[-52, -55], [-2, -95], [45, -50], [-2, -45]].map(([x, y]) => R(x, y, 13, 18, '#ffb02e')).join('') + '</g>';
      } else {
        for (let i = 0; i < 28; i++) out += heart(r() * W, r() * top * 0.85, (0.15 + r() * 0.4) * (k0 + 0.3), '#fff', `opacity="${0.35 + r() * 0.5}"`);
      }
      for (let x = 0; x <= W; x += 110 * k0) out += C(x, arc(x) + 20, (60 + r() * 35) * k0, t.far);
    }

    let d = '';
    for (let i = 0; i <= 120; i++) d += `${i ? 'L' : 'M'}${W * i / 120} ${arc(W * i / 120).toFixed(1)}`;
    out += P(`${d}L${W} ${H}L0 ${H}Z`, `url(#${uid}g)`) + L(d, t.line, Math.max(2, 4 * W / 1920));
    const place = (key, x, y, k, flip, anchorY) => {
      const { w, h } = A[key];
      const assetUrl = new URL(`${name}/${key}.png`, EVENT_ASSET_BASE).href;
      return `<g transform="translate(${x} ${y}) scale(${flip * k} ${k}) translate(${-w / 2} ${-h * anchorY})"><image href="${assetUrl}" width="${w}" height="${h}" preserveAspectRatio="none"/></g>`;
    };
    for (const side of [1, -1]) {
      for (const [key, off, k] of t.ground_) {
        if (portrait && off * s > W * 0.45) continue;
        const x = side === 1 ? off * s : W - off * s;
        const edge = Math.min(Math.max(x - side * A[key].w * k * s * 0.35, 0), W);
        out += place(key, x, arc(edge) + 4, k * s, ['bao-li-xi', 'bia-mo', 'cay-neu', 'dua-hau'].includes(key) ? 1 : side, 1);
      }
    }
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
