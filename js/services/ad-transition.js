// ============================================================
// ad-transition.js — Chuyển cảnh quảng cáo kiểu kéo rèm (Candy Crush style)
//
// Luồng:
//  1. Kéo rèm lại che màn hình game
//  2. Hiện icon quảng cáo + "Đang tìm quảng cáo..."
//  3. Có quảng cáo -> kéo rèm ra, lộ nền đen -> chạy quảng cáo
//  4. Xem xong -> kéo rèm lại -> "Cảm ơn bạn đã xem!"
//  5. Thành công -> nút Nhận thưởng | Thất bại -> báo lỗi
//  6. Kéo rèm ra, trả về màn hình game
//
// Cách dùng:
//   AdTransition.play({
//       loadAd:  () => Promise<ad>,                    // tìm / tải quảng cáo (reject nếu không có)
//       showAd:  (stage, ad) => Promise<{completed}>,  // chạy quảng cáo trong `stage`
//       onStart: () => pauseGame(),
//       onReward: () => giveReward(),
//       onError:  (err) => {},
//       onEnd:    () => resumeGame(),
//       rewardText: '+50 xu',
//       lang: 'vi' | 'en'
//   });
//
// Thử nhanh không cần SDK:  AdTransition.demo()  /  AdTransition.demo({ fail: true })
// ============================================================
(function () {
    'use strict';

    const CURTAIN_MS = 900;
    const ROOT_ID = 'ad-transition';
    const STYLE_ID = 'ad-transition-style';

    const TEXT = {
        vi: {
            loading: 'Đang tìm quảng cáo...',
            thanks: 'Cảm ơn bạn đã xem!',
            rewardTitle: 'Phần thưởng của bạn',
            claim: 'Nhận thưởng',
            errorTitle: 'Chưa nhận được thưởng',
            errorBody: 'Quảng cáo chưa xem xong hoặc bị lỗi. Bạn thử lại sau nhé.',
            noAd: 'Hiện chưa có quảng cáo phù hợp. Bạn thử lại sau nhé.',
            close: 'Đóng'
        },
        en: {
            loading: 'Finding an ad...',
            thanks: 'Thanks for watching!',
            rewardTitle: 'Your reward',
            claim: 'Claim reward',
            errorTitle: 'No reward this time',
            errorBody: 'The ad did not finish or failed to play. Please try again later.',
            noAd: 'No ad is available right now. Please try again later.',
            close: 'Close'
        }
    };

    let root, stage, ui, running = false;

    // ---------- helpers ----------
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const nextFrame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));

    function withTimeout(promise, ms) {
        let t;
        const timeout = new Promise((_, rej) => { t = setTimeout(() => rej(new Error('timeout')), ms); });
        return Promise.race([promise, timeout]).finally(() => clearTimeout(t));
    }

    function el(tag, cls, text) {
        const e = document.createElement(tag);
        if (cls) e.className = cls;
        if (text != null) e.textContent = text;
        return e;
    }

    function pickLang(opt) {
        if (opt && TEXT[opt]) return opt;
        const l = (document.documentElement.lang || navigator.language || 'vi').toLowerCase();
        return l.startsWith('en') ? 'en' : 'vi';
    }

    // ---------- DOM + CSS ----------
    function injectStyle() {
        if (document.getElementById(STYLE_ID)) return;
        const s = document.createElement('style');
        s.id = STYLE_ID;
        s.textContent = `
#${ROOT_ID}{position:fixed;inset:0;z-index:2147483000;display:none;overflow:hidden;
  font-family:inherit;touch-action:none;-webkit-tap-highlight-color:transparent}
#${ROOT_ID} .at-stage{position:absolute;inset:0;background:#000;display:none}
#${ROOT_ID} .at-curtain{position:absolute;top:0;bottom:0;width:50.6%;will-change:transform;
  transition:transform ${CURTAIN_MS}ms cubic-bezier(.65,0,.3,1);
  background:
    repeating-linear-gradient(90deg,rgba(0,0,0,.38) 0,rgba(0,0,0,0) 3%,rgba(255,200,180,.10) 5.5%,rgba(0,0,0,.38) 8%),
    linear-gradient(180deg,#8a1c24 0%,#4a0a12 100%)}
#${ROOT_ID} .at-l{left:0;transform:translateX(-102%);
  border-right:5px solid #e0b24a;box-shadow:12px 0 28px rgba(0,0,0,.55)}
#${ROOT_ID} .at-r{right:0;transform:translateX(102%);
  border-left:5px solid #e0b24a;box-shadow:-12px 0 28px rgba(0,0,0,.55)}
#${ROOT_ID}.at-closed .at-curtain{transform:none}
#${ROOT_ID} .at-r{transition-delay:60ms}

#${ROOT_ID} .at-ui{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;
  justify-content:center;gap:18px;padding:24px;text-align:center;color:#fff3dc;
  opacity:0;pointer-events:none;transition:opacity .35s ease;
  padding-top:max(24px,env(safe-area-inset-top));padding-bottom:max(24px,env(safe-area-inset-bottom))}
#${ROOT_ID} .at-ui.show{opacity:1;pointer-events:auto}
#${ROOT_ID} .at-msg{font-size:clamp(18px,4.6vw,26px);font-weight:700;letter-spacing:.02em;
  text-shadow:0 2px 12px rgba(0,0,0,.6);max-width:22em;line-height:1.35}
#${ROOT_ID} .at-sub{font-size:clamp(14px,3.6vw,18px);opacity:.85;max-width:24em;line-height:1.45}

#${ROOT_ID} .at-icon{position:relative;width:96px;height:96px;display:grid;place-items:center}
#${ROOT_ID} .at-icon svg{width:100%;height:100%;overflow:visible}
#${ROOT_ID} .at-ring{transform-origin:48px 48px;animation:at-spin 1.4s linear infinite}
#${ROOT_ID} .at-pulse{transform-origin:48px 48px;animation:at-pulse 1.4s ease-in-out infinite}
@keyframes at-spin{to{transform:rotate(360deg)}}
@keyframes at-pulse{0%,100%{transform:scale(1)}50%{transform:scale(1.08)}}

#${ROOT_ID} .at-btn{appearance:none;border:0;cursor:pointer;font:inherit;font-weight:800;
  font-size:clamp(16px,4vw,20px);padding:14px 38px;border-radius:999px;color:#4a0a12;
  background:linear-gradient(180deg,#ffe08a,#e0b24a);box-shadow:0 5px 0 #9b7424,0 10px 24px rgba(0,0,0,.45);
  transition:transform .08s ease,box-shadow .08s ease}
#${ROOT_ID} .at-btn:active{transform:translateY(4px);box-shadow:0 1px 0 #9b7424,0 4px 10px rgba(0,0,0,.45)}
#${ROOT_ID} .at-btn:focus-visible{outline:3px solid #fff;outline-offset:3px}
#${ROOT_ID} .at-pop{animation:at-pop .4s cubic-bezier(.2,1.4,.4,1)}
@keyframes at-pop{from{transform:scale(.7);opacity:0}to{transform:scale(1);opacity:1}}

@media (prefers-reduced-motion:reduce){
  #${ROOT_ID} .at-ring,#${ROOT_ID} .at-pulse,#${ROOT_ID} .at-pop{animation:none}
}`;
        document.head.appendChild(s);
    }

    function build() {
        injectStyle();
        if (root && document.body.contains(root)) return;
        root = el('div');
        root.id = ROOT_ID;
        root.setAttribute('role', 'dialog');
        root.setAttribute('aria-modal', 'true');
        stage = el('div', 'at-stage');
        const l = el('div', 'at-curtain at-l');
        const r = el('div', 'at-curtain at-r');
        ui = el('div', 'at-ui');
        root.append(stage, l, r, ui);
        document.body.appendChild(root);
    }

    // ---------- curtains ---------
    async function closeCurtains() {
        root.classList.add('at-closed');
        await wait(CURTAIN_MS + 120);
    }
    async function openCurtains() {
        root.classList.remove('at-closed');
        await wait(CURTAIN_MS + 120);
    }

    // ---------- UI panels (hiển thị trên rèm) ----------
    function adIconSvg() {
        return `<svg viewBox="0 0 96 96" aria-hidden="true">
  <circle cx="48" cy="48" r="44" fill="none" stroke="rgba(255,224,138,.25)" stroke-width="4"/>
  <g class="at-ring"><path d="M48 4a44 44 0 0 1 44 44" fill="none" stroke="#ffe08a" stroke-width="5" stroke-linecap="round"/></g>
  <g class="at-pulse"><rect x="22" y="28" width="52" height="40" rx="9" fill="#ffe08a"/>
  <path d="M42 39v18l16-9z" fill="#4a0a12"/></g></svg>`;
    }
    function starIconSvg() {
        return `<svg viewBox="0 0 96 96" aria-hidden="true"><g class="at-pulse">
  <path d="M48 8l11.6 24.4 26.8 3.4-19.8 18.4 5.2 26.6L48 67.6 24.2 80.8l5.2-26.6L9.6 35.8l26.8-3.4z"
        fill="#ffe08a" stroke="#9b7424" stroke-width="3" stroke-linejoin="round"/></g></svg>`;
    }

    function setUI(nodes) {
        ui.replaceChildren(...nodes);
        ui.classList.add('show');
    }
    function hideUI() {
        ui.classList.remove('show');
        return wait(380);
    }
    function icon(svg) {
        const i = el('div', 'at-icon at-pop');
        i.innerHTML = svg; // svg tĩnh do module tự tạo
        return i;
    }
    function button(label) {
        const b = el('button', 'at-btn at-pop', label);
        b.type = 'button';
        return b;
    }
    function waitClick(btn) {
        return new Promise((res) => btn.addEventListener('click', res, { once: true }));
    }

    async function panelLoading(t) {
        setUI([icon(adIconSvg()), el('div', 'at-msg', t.loading)]);
        await wait(0);
    }

    async function panelThanks(t) {
        await hideUI();
        setUI([icon(starIconSvg()), el('div', 'at-msg at-pop', t.thanks)]);
        await wait(1300);
        await hideUI();
    }

    async function panelReward(t, rewardText) {
        const btn = button(t.claim);
        const nodes = [icon(starIconSvg()), el('div', 'at-msg', t.rewardTitle)];
        if (rewardText) nodes.push(el('div', 'at-sub', rewardText));
        nodes.push(btn);
        setUI(nodes);
        btn.focus({ preventScroll: true });
        await waitClick(btn);
        await hideUI();
    }

    async function panelError(t, body) {
        const btn = button(t.close);
        setUI([el('div', 'at-msg', t.errorTitle), el('div', 'at-sub', body), btn]);
        btn.focus({ preventScroll: true });
        await waitClick(btn);
        await hideUI();
    }

    // ---------- main flow ----------
    async function play(opts) {
        opts = opts || {};
        if (running) return { status: 'busy' };
        running = true;

        const t = TEXT[pickLang(opts.lang)];
        const loadTimeout = opts.loadTimeoutMs || 8000;
        const minLoadMs = opts.minLoadingMs != null ? opts.minLoadingMs : 1200;
        const safe = (fn, ...a) => { try { return fn && fn(...a); } catch (e) { console.error('[AdTransition]', e); } };

        build();
        stage.style.display = 'none';
        stage.replaceChildren();
        ui.classList.remove('show');
        root.classList.remove('at-closed');
        root.style.display = 'block';
        await nextFrame();

        safe(opts.onStart);
        let outcome = { status: 'error' };

        try {
            // 1-2. Kéo rèm + chờ tìm quảng cáo
            await closeCurtains();
            await panelLoading(t);

            let ad = null, loadErr = null;
            const started = Date.now();
            try {
                if (typeof opts.loadAd !== 'function') throw new Error('loadAd missing');
                ad = await withTimeout(Promise.resolve(opts.loadAd()), loadTimeout);
            } catch (e) { loadErr = e; }
            const left = minLoadMs - (Date.now() - started);
            if (left > 0) await wait(left);

            // Không có quảng cáo: báo lỗi rồi trả về game
            if (loadErr) {
                console.warn('[AdTransition] load failed:', loadErr);
                await hideUI();
                await panelError(t, t.noAd);
                await openCurtains();
                safe(opts.onError, loadErr);
                return (outcome = { status: 'no-ad', error: loadErr });
            }

            // 3. Kéo rèm ra, lộ màn đen, chạy quảng cáo
            await hideUI();
            stage.style.display = 'block';
            await openCurtains();

            let result;
            try {
                result = (await opts.showAd(stage, ad)) || { completed: false };
            } catch (e) {
                console.warn('[AdTransition] ad error:', e);
                result = { completed: false, error: e };
            }

            // 4. Quảng cáo biến mất (giữ nền đen stage), kéo rèm lại xong mới ẩn nền đen
            stage.replaceChildren();
            await closeCurtains();
            stage.style.display = 'none';

            // 5. Cảm ơn -> thưởng / lỗi
            await panelThanks(t);
            if (result.completed) {
                await panelReward(t, opts.rewardText);
                await safe(opts.onReward, result);
                outcome = { status: 'rewarded' };
            } else {
                await panelError(t, t.errorBody);
                safe(opts.onError, result.error || new Error('ad not completed'));
                outcome = { status: 'failed', error: result.error };
            }

            // 6. Kéo rèm ra, về lại game
            await openCurtains();
            return outcome;
        } catch (e) {
            console.error('[AdTransition]', e);
            safe(opts.onError, e);
            return { status: 'error', error: e };
        } finally {
            root.style.display = 'none';
            root.classList.remove('at-closed');
            stage.replaceChildren();
            ui.classList.remove('show');
            running = false;
            safe(opts.onEnd, outcome);
        }
    }

    // ---------- demo (không cần SDK quảng cáo) ----------
    function demo(o) {
        o = o || {};
        return play({
            rewardText: o.rewardText || '+50',
            lang: o.lang,
            loadAd: async () => {
                await wait(1500);
                if (o.noAd) throw new Error('no fill');
                return { demo: true };
            },
            showAd: (stg) => new Promise((resolve) => {
                const box = el('div');
                box.style.cssText = 'position:absolute;inset:0;display:grid;place-items:center;color:#fff;font:700 22px sans-serif';
                stg.appendChild(box);
                let n = 4;
                box.textContent = 'Demo ad ' + n;
                const iv = setInterval(() => {
                    n--;
                    if (n <= 0) { clearInterval(iv); resolve({ completed: !o.fail }); }
                    else box.textContent = 'Demo ad ' + n;
                }, 1000);
            }),
            onStart: () => console.log('[demo] pause game'),
            onReward: () => console.log('[demo] reward granted'),
            onError: (e) => console.log('[demo] error', e && e.message),
            onEnd: (r) => console.log('[demo] resume game', r)
        });
    }

    window.AdTransition = {
        play,
        demo,
        isRunning: () => running
    };
})();
