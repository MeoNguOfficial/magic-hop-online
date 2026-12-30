// ============================================================
// normal-blocks.js — Quản lý khởi tạo và sinh khối gạch (Normal Blocks)
// ============================================================

// --- HELPERS HÌNH HỌC ---

window.reviveStraightCount = (typeof window.reviveStraightCount === 'number') ? window.reviveStraightCount : 0;
window.reviveStraightX = (typeof window.reviveStraightX === 'number') ? window.reviveStraightX : 0;

// --- ĐỘ BO GÓC CỦA BLOCK (nhỏ hơn = góc vuông hơn; 0.8 cũ -> 0.45 mới) ---
// Chỉ cần sửa 1 chỗ này, mọi block (thường / dash / fake / moving) đều ăn theo.
window.TILE_CORNER_RADIUS = (typeof window.TILE_CORNER_RADIUS === 'number') ? window.TILE_CORNER_RADIUS : 0.45;


// --- SỐ ĐOẠN BO GÓC THEO MỨC ĐỒ HOẠ (mobile dùng số đoạn thấp hơn, vẫn tăng dần theo mức đồ hoạ) ---
window.getTileCurveSegments = function (quality, detailScale = 1.0) {
    const base = { simple: 1, hd: 6, fhd: 12, qhd: 18, uhd: 24 }[quality] || 12;
    const isMobile = (typeof window.IS_MOBILE !== 'undefined') ? window.IS_MOBILE : /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
    const level = isMobile ? ({ simple: 1, hd: 3, fhd: 4, qhd: 6, uhd: 8 }[quality] || 4) : base;
    return Math.max(1, Math.round(level * detailScale));
};

// Vẽ đường viền bo góc phẳng để dùng làm Shape cho Extrude và Shockwave
function createRoundedRectShape(width, height, radius) {
    const shape = new THREE.Shape();
    const x = -width / 2;
    const y = -height / 2;
    shape.moveTo(x, y + radius);
    shape.lineTo(x, y + height - radius);
    shape.quadraticCurveTo(x, y + height, x + radius, y + height);
    shape.lineTo(x + width - radius, y + height);
    shape.quadraticCurveTo(x + width, y + height, x + width, y + height - radius);
    shape.lineTo(x + width, y + radius);
    shape.quadraticCurveTo(x + width, y, x + width - radius, y);
    shape.lineTo(x + radius, y);
    shape.quadraticCurveTo(x, y, x, y + radius);
    return shape;
}
window.createRoundedRectShape = createRoundedRectShape;

// --- TINT: CHẶN ÁNH SÁNG (KIỂU TINTED GLASS MINECRAFT) ---
// 0 = như cũ, 1 = chặn hoàn toàn những gì nằm phía sau.
window.TILE_TINT = (typeof window.TILE_TINT === 'number') ? window.TILE_TINT : 0.6;
window.GLOW_TINT = (typeof window.GLOW_TINT === 'number') ? window.GLOW_TINT : 0.5;

// Uniform dùng chung cho mọi material -> đổi 1 lần, tất cả block đổi ngay
const tintUniforms = {
    body: { value: window.TILE_TINT },
    glow: { value: window.GLOW_TINT }
};
window.setBlockTint = function (body, glow = body) {
    tintUniforms.body.value = window.TILE_TINT = body;
    tintUniforms.glow.value = window.GLOW_TINT = glow;
};

// Blend premultiplied: màu block (Src) giữ nguyên, alpha quyết định lượng ánh sáng phía sau bị chặn
function setTintBlending(mat) {
    mat.blending = THREE.CustomBlending;
    mat.blendEquation = THREE.AddEquation;
    mat.blendSrc = THREE.OneFactor;
    mat.blendDst = THREE.OneMinusSrcAlphaFactor;
}

// Gắn tint cho material thân block. Không đụng tới color/emissive nên Dynamic Color vẫn chạy.
function applyBlockTint(mat) {
    if (!mat) return mat;
    // Opacity gốc: bản dimmed / fake (opacity thấp hơn) sẽ tint nhẹ hơn theo tỉ lệ
    if (!mat.userData.tintBaseOpacity) mat.userData.tintBaseOpacity = mat.opacity || 1.0;
    setTintBlending(mat);
    mat.onBeforeCompile = (shader) => {
        shader.uniforms.uTint = tintUniforms.body;
        shader.uniforms.uTintBase = { value: mat.userData.tintBaseOpacity };
        shader.fragmentShader = 'uniform float uTint;\nuniform float uTintBase;\n' +
            shader.fragmentShader.replace('#include <dithering_fragment>', `#include <dithering_fragment>
            float tintSrcA = gl_FragColor.a;
            float tintAmount = uTint * clamp(tintSrcA / uTintBase, 0.0, 1.0);
            gl_FragColor = vec4(gl_FragColor.rgb * tintSrcA, tintSrcA + (1.0 - tintSrcA) * tintAmount);`);
    };
    // Three.js không copy onBeforeCompile khi clone() -> gắn lại cho bản clone (magenta, dimmed, fake)
    mat.clone = function () {
        return applyBlockTint(THREE.Material.prototype.clone.call(this));
    };
    mat.needsUpdate = true;
    return mat;
}
window.applyBlockTint = applyBlockTint;

// --- SHADERS & VẬT LIỆU CHO BỂ HỒNG NGOẠI / HIỆU ỨNG TỎA SÁNG PHẢN CHIẾU ---
const glowVertexShader = `
    varying vec3 vLocalPosition;
    void main() {
        vLocalPosition = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
`;

const glowFragmentShader = `
    uniform vec3 color;
    uniform float opacityMultiplier;
    uniform float glowHeight;
    uniform float tint;
    varying vec3 vLocalPosition;
    void main() {
        // Chiều cao glowHeight được căn giữa ở tọa độ Z từ -glowHeight/2 đến glowHeight/2
        float halfHeight = glowHeight / 2.0;
        float factor = (vLocalPosition.z + halfHeight) / glowHeight;
        factor = clamp(factor, 0.0, 1.0);
        // Hạn chế ánh sáng xuyên bằng cách fade out ở sát rìa trên (tiếp giáp với block)
        float fadeTop = smoothstep(1.0, 0.95, factor);
        // Hiệu ứng mờ dần dạng mũ lũy thừa
        float falloff = pow(factor, 1.8) * opacityMultiplier * fadeTop;
        // Premultiplied: rgb = ánh sáng phát ra, alpha = lượng ánh sáng phía sau bị chặn
        gl_FragColor = vec4(color * falloff * 0.5, clamp(falloff * tint, 0.0, 1.0));
    }
`;

const WARMUP_MILESTONES = [20, 40, 60, 80];
let baseGlowMaterial = null;
let capMaterial = null;

// --- HITBOX VISUALIZATION RESOURCES ---
let sharedHitboxGeo = null;
let sharedHitboxEdgesGeo = null;
let sharedHitboxMat = null;
let sharedHitboxLineMat = null;

function initHitboxResources() {
    if (!sharedHitboxGeo) {
        sharedHitboxGeo = new THREE.BoxGeometry(1, 1, 1);
    }
    if (!sharedHitboxEdgesGeo) {
        sharedHitboxEdgesGeo = new THREE.EdgesGeometry(sharedHitboxGeo);
    }
    if (!sharedHitboxMat) {
        sharedHitboxMat = new THREE.MeshBasicMaterial({
            color: 0xff0055,
            transparent: true,
            opacity: 0.15,
            depthWrite: false
        });
    }
    if (!sharedHitboxLineMat) {
        sharedHitboxLineMat = new THREE.LineBasicMaterial({
            color: 0xff0055,
            linewidth: 2,
            transparent: true,
            opacity: 0.8
        });
    }
}

function createHitboxMesh() {
    initHitboxResources();
    const mesh = new THREE.Mesh(sharedHitboxGeo, sharedHitboxMat);
    mesh.name = "hitboxMesh";

    const line = new THREE.LineSegments(sharedHitboxEdgesGeo, sharedHitboxLineMat);
    line.name = "hitboxOutline";
    mesh.add(line);

    return mesh;
}

let sharedGlowTexture = null;
function getSharedGlowTexture() {
    if (!sharedGlowTexture) {
        const size = 128;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');

        // Create a linear gradient from top (darker/transparent) to bottom (bright)
        const gradient = ctx.createLinearGradient(0, 0, 0, size);
        gradient.addColorStop(0, 'rgba(255, 255, 255, 0)');
        gradient.addColorStop(0.5, 'rgba(255, 255, 255, 0.05)');
        gradient.addColorStop(0.8, 'rgba(255, 255, 255, 0.3)');
        gradient.addColorStop(1, 'rgba(255, 255, 255, 0.85)');

        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, size, size);

        sharedGlowTexture = new THREE.CanvasTexture(canvas);
        sharedGlowTexture.wrapS = THREE.ClampToEdgeWrapping;
        sharedGlowTexture.wrapT = THREE.ClampToEdgeWrapping;
        cachedTexturesSet.add(sharedGlowTexture);
    }
    return sharedGlowTexture;
}
function createGlowTexture() {
    return getSharedGlowTexture();
}
window.getSharedGlowTexture = getSharedGlowTexture;

// --- VORTEX SPIRAL TEXTURE & MATERIAL (HỌA TIẾT XOẮN ỐC ARCHIMEDES NEON CHO GẠCH NHẤN NHỊP [x]) ---
let sharedVortexSpiralTexture = null;
let sharedVortexCenterMaterial = null;

function getVortexSpiralTexture() {
    if (!sharedVortexSpiralTexture) {
        const size = 256;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        const cx = size / 2;
        const cy = size / 2;

        ctx.clearRect(0, 0, size, size);

        // 1. Tỏa sáng nền trung tâm (Soft radial glow - vẽ trắng để hỗ trợ dynamic color qua material.color)
        const radGlow = ctx.createRadialGradient(cx, cy, 0, cx, cy, cx * 0.95);
        radGlow.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
        radGlow.addColorStop(0.25, 'rgba(255, 255, 255, 0.45)');
        radGlow.addColorStop(0.65, 'rgba(255, 255, 255, 0.15)');
        radGlow.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = radGlow;
        ctx.beginPath();
        ctx.arc(cx, cy, cx * 0.95, 0, Math.PI * 2);
        ctx.fill();

        // 2. Vẽ 3 cánh xoắn ốc Archimedes neon phát sáng rực rỡ
        const numArms = 3;
        ctx.lineCap = 'round';
        for (let arm = 0; arm < numArms; arm++) {
            const startAngle = (arm * Math.PI * 2) / numArms;
            ctx.save();
            ctx.shadowColor = '#ffffff';
            ctx.shadowBlur = 12;

            ctx.beginPath();
            const totalSteps = 80;
            for (let i = 0; i <= totalSteps; i++) {
                const t = i / totalSteps;
                const theta = startAngle + t * Math.PI * 2.8;
                const r = 8 + t * (cx * 0.82);
                const x = cx + Math.cos(theta) * r;
                const y = cy + Math.sin(theta) * r;
                if (i === 0) ctx.moveTo(x, y);
                else ctx.lineTo(x, y);
            }

            const spiralGrad = ctx.createLinearGradient(0, 0, size, size);
            spiralGrad.addColorStop(0, '#ffffff');
            spiralGrad.addColorStop(0.4, 'rgba(255, 255, 255, 0.85)');
            spiralGrad.addColorStop(0.8, 'rgba(255, 255, 255, 0.4)');
            spiralGrad.addColorStop(1, 'rgba(255, 255, 255, 0.05)');

            ctx.strokeStyle = spiralGrad;
            ctx.lineWidth = 6;
            ctx.stroke();

            // Lớp viền lõi sáng siêu rực
            ctx.lineWidth = 2.5;
            ctx.strokeStyle = '#ffffff';
            ctx.stroke();
            ctx.restore();
        }

        // 3. Nhân sáng trung tâm (Radiant white core)
        const coreGlow = ctx.createRadialGradient(cx, cy, 0, cx, cy, 22);
        coreGlow.addColorStop(0, '#ffffff');
        coreGlow.addColorStop(0.5, 'rgba(255, 255, 255, 0.7)');
        coreGlow.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = coreGlow;
        ctx.beginPath();
        ctx.arc(cx, cy, 22, 0, Math.PI * 2);
        ctx.fill();

        sharedVortexSpiralTexture = new THREE.CanvasTexture(canvas);
        sharedVortexSpiralTexture.wrapS = THREE.ClampToEdgeWrapping;
        sharedVortexSpiralTexture.wrapT = THREE.ClampToEdgeWrapping;
        cachedTexturesSet.add(sharedVortexSpiralTexture);
    }
    return sharedVortexSpiralTexture;
}

function getVortexCenterMaterial() {
    if (!sharedVortexCenterMaterial) {
        sharedVortexCenterMaterial = new THREE.MeshBasicMaterial({
            color: 0xffaa00,
            map: getVortexSpiralTexture(),
            transparent: true,
            opacity: 0.95,
            side: THREE.DoubleSide,
            depthWrite: false,
            blending: THREE.AdditiveBlending
        });
    }
    return sharedVortexCenterMaterial;
}
window.getVortexSpiralTexture = getVortexSpiralTexture;
window.getVortexCenterMaterial = getVortexCenterMaterial;

function initGlowMaterials() {
    if (!capMaterial) {
        capMaterial = new THREE.MeshBasicMaterial({ visible: false });
    }
    if (!baseGlowMaterial) {
        baseGlowMaterial = new THREE.ShaderMaterial({
            uniforms: {
                color: { value: new THREE.Color(0x00ffff) },
                opacityMultiplier: { value: 1.0 },
                glowHeight: { value: 1.5 },
                tint: tintUniforms.glow
            },
            vertexShader: glowVertexShader,
            fragmentShader: glowFragmentShader,
            transparent: true,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            side: THREE.FrontSide
        });
        setTintBlending(baseGlowMaterial);
    }
}

function createTileGlowMaterial(activeColor) {
    initGlowMaterials();
    const hex = (activeColor !== undefined && activeColor !== null) ? activeColor : 0x00ffff;

    const mat = new THREE.ShaderMaterial({
        uniforms: {
            color: { value: new THREE.Color(hex) },
            opacityMultiplier: { value: 1.0 },
            glowHeight: { value: getCurrentGlowHeight() },
            tint: tintUniforms.glow
        },
        vertexShader: glowVertexShader,
        fragmentShader: glowFragmentShader,
        transparent: true,
        depthWrite: false,
        side: THREE.FrontSide
    });
    setTintBlending(mat);
    return mat;
}
window.createTileGlowMaterial = createTileGlowMaterial;

// --- TEXTURE CACHE FOR LABELS ---
const cachedTexturesSet = new Set();
const roundSpriteCache = new Map();
const percentSpriteCache = new Map();
let starSpriteCache = null;

// Tạo nhãn 3D cho Round
function createRoundLabel(round) {
    const fontFamily = (typeof activeLang !== 'undefined' && activeLang === 'vi') ? 'Montserrat' : 'Arial';
    const key = `${round}_${fontFamily}`;

    if (roundSpriteCache.has(key)) return roundSpriteCache.get(key).clone();

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    canvas.width = 512;
    canvas.height = 128;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.font = `bold 50px ${fontFamily}, sans-serif`;
    ctx.fillStyle = '#00ffff';
    ctx.textAlign = 'center';
    ctx.shadowColor = '#00ffff';
    ctx.shadowBlur = 15;
    ctx.fillText(`${t('round')} ${round}`, 256, 80);

    const texture = new THREE.CanvasTexture(canvas);
    const spriteMat = new THREE.SpriteMaterial({
        map: texture,
        transparent: true,
        depthWrite: false,
        depthTest: true
    });
    const sprite = new THREE.Sprite(spriteMat);
    sprite.scale.set(10, 2.5, 1);
    sprite.position.y = 0;
    sprite.position.z = 1.5;

    roundSpriteCache.set(key, sprite);
    return sprite.clone();
}

// Tạo nhãn 3D cho phần trăm tiến độ Warm-up
function createPercentLabel(percent) {
    const fontFamily = (typeof activeLang !== 'undefined' && activeLang === 'vi') ? 'Montserrat' : 'Arial';
    const key = `${percent}_${fontFamily}`;

    if (percentSpriteCache.has(key)) return percentSpriteCache.get(key).clone();

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    canvas.width = 512;
    canvas.height = 128;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.font = `bold 80px ${fontFamily}, sans-serif`;
    ctx.fillStyle = '#ec4899';
    ctx.textAlign = 'center';
    ctx.shadowColor = '#ec4899';
    ctx.shadowBlur = 15;
    ctx.fillText(`${percent}%`, 256, 80);

    const texture = new THREE.CanvasTexture(canvas);
    const spriteMat = new THREE.SpriteMaterial({
        map: texture,
        transparent: true,
        depthWrite: false,
        depthTest: true
    });
    const sprite = new THREE.Sprite(spriteMat);
    sprite.scale.set(8, 2, 1);
    sprite.position.y = 0;
    sprite.position.z = 1.2;

    percentSpriteCache.set(key, sprite);
    return sprite.clone();
}

function createStarLabel() {
    if (starSpriteCache) return starSpriteCache.clone();

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    canvas.width = 256;
    canvas.height = 256;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const cx = 128;
    const cy = 128;
    const spikes = 5;
    const outerRadius = 88;
    const innerRadius = 38;

    function drawStarPath(c, xCenter, yCenter, outerR, innerR) {
        let rot = -Math.PI / 2;
        const step = Math.PI / spikes;
        c.beginPath();
        c.moveTo(xCenter, yCenter - outerR);
        for (let i = 0; i < spikes; i++) {
            c.lineTo(xCenter + Math.cos(rot) * outerR, yCenter + Math.sin(rot) * outerR);
            rot += step;
            c.lineTo(xCenter + Math.cos(rot) * innerR, yCenter + Math.sin(rot) * innerR);
            rot += step;
        }
        c.closePath();
    }

    // 1. Lớp phát sáng viền vàng rực rỡ (Glow)
    ctx.save();
    ctx.shadowColor = '#facc15';
    ctx.shadowBlur = 24;
    drawStarPath(ctx, cx, cy, outerRadius, innerRadius);
    ctx.fillStyle = '#facc15';
    ctx.fill();
    ctx.restore();

    // 2. Thân ngôi sao chuyển màu vàng kim rực rỡ (Gold Gradient)
    const gradient = ctx.createLinearGradient(cx, cy - outerRadius, cx, cy + outerRadius);
    gradient.addColorStop(0, '#fffbeb');
    gradient.addColorStop(0.35, '#fde047');
    gradient.addColorStop(0.7, '#f59e0b');
    gradient.addColorStop(1, '#d97706');

    drawStarPath(ctx, cx, cy, outerRadius, innerRadius);
    ctx.fillStyle = gradient;
    ctx.fill();

    // 3. Viền mảnh nổi khối
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3.5;
    ctx.lineJoin = 'round';
    ctx.stroke();

    const texture = new THREE.CanvasTexture(canvas);
    const spriteMat = new THREE.SpriteMaterial({
        map: texture,
        transparent: true,
        depthWrite: false,
        depthTest: true
    });
    const sprite = new THREE.Sprite(spriteMat);
    sprite.scale.set(3, 3, 1);
    sprite.position.y = 0;
    sprite.position.z = 1.2;

    starSpriteCache = sprite;
    return sprite.clone();
}

let _roundLabelsPrewarmScheduled = false;
function prewarmLabelSprites(maxRound = 12) {
    if (typeof THREE === 'undefined' || typeof document === 'undefined') return;
    createStarLabel();
    const percents = [20, 40, 60, 80];
    for (let i = 0; i < percents.length; i++) {
        createPercentLabel(percents[i]);
    }
    const hasRoundTranslation = typeof t === 'function' && typeof dict !== 'undefined' && typeof activeLang !== 'undefined' && dict[activeLang] && dict[activeLang].round;
    if (hasRoundTranslation) {
        for (let r = 1; r <= maxRound; r++) {
            createRoundLabel(r);
        }
    } else if (!_roundLabelsPrewarmScheduled && typeof translationsPromise !== 'undefined' && translationsPromise && typeof translationsPromise.then === 'function') {
        _roundLabelsPrewarmScheduled = true;
        translationsPromise.then(() => {
            if (typeof dict !== 'undefined' && typeof activeLang !== 'undefined' && dict[activeLang] && dict[activeLang].round) {
                for (let r = 1; r <= maxRound; r++) {
                    createRoundLabel(r);
                }
            }
        }).catch(() => { });
    }
}
window.prewarmLabelSprites = prewarmLabelSprites;

// --- THỰC HIỆN GIẢI PHÓNG BỘ NHỚ CHO GẠCH BỊ HUỶ (ĐỂ TRÁNH LEAK GPU/RAM) ---
function disposeTile(tile) {
    if (!tile) return;

    // Giải phóng material của Mesh chính
    if (tile.material) {
        if (Array.isArray(tile.material)) {
            tile.material.forEach(mat => {
                if (mat && mat !== capMaterial) mat.dispose();
            });
        } else {
            if (tile.material !== capMaterial) tile.material.dispose();
        }
    }

    // Giải phóng các viền, highlight và hồng tâm
    if (tile.userData) {
        if (tile.userData.borderLine && tile.userData.borderLine.material) {
            tile.userData.borderLine.material.dispose();
        }
        if (tile.userData.innerBorderLine && tile.userData.innerBorderLine.material) {
            tile.userData.innerBorderLine.material.dispose();
        }
        if (tile.userData.edgeMesh && tile.userData.edgeMesh.material) {
            if (Array.isArray(tile.userData.edgeMesh.material)) {
                tile.userData.edgeMesh.material.forEach(m => { if (m && m !== capMaterial) m.dispose(); });
            } else {
                if (tile.userData.edgeMesh.material !== capMaterial) tile.userData.edgeMesh.material.dispose();
            }
        }
        if (tile.userData.centerMesh && tile.userData.centerMesh.material) {
            tile.userData.centerMesh.material.dispose();
        }
        if (tile.userData.vortexMat) {
            tile.userData.vortexMat.dispose();
            tile.userData.vortexMat = null;
        }
        if (tile.userData.normalCenterMat && tile.userData.normalCenterMat !== tile.userData.centerMesh?.material) {
            tile.userData.normalCenterMat.dispose();
            tile.userData.normalCenterMat = null;
        }
        if (tile.userData.glowMesh) {
            const glowMesh = tile.userData.glowMesh;
            if (glowMesh.material) {
                if (Array.isArray(glowMesh.material)) {
                    glowMesh.material.forEach(mat => {
                        if (mat && mat !== capMaterial) mat.dispose();
                    });
                } else {
                    if (glowMesh.material !== capMaterial) glowMesh.material.dispose();
                }
            }
        }
    }

    // Giải phóng sprite nhãn đặc biệt (Round, Percent, Star)
    for (let i = tile.children.length - 1; i >= 0; i--) {
        const child = tile.children[i];
        if (child.type === "Sprite") {
            tile.remove(child);
            if (child.material) {
                if (child.material.map && !cachedTexturesSet.has(child.material.map)) {
                    child.material.map.dispose();
                }
                child.material.dispose();
            }
        }
    }
}

// --- THÊM GẠCH VÀO POOL ---
function pushTileToPool(tile) {
    if (!tile) return;

    const cleanFunc = (t) => {
        t.visible = false;

        if (typeof window.MovingBlocksManager !== 'undefined' && typeof window.MovingBlocksManager.removeTile === 'function') {
            window.MovingBlocksManager.removeTile(t);
        }

        if (window.DashBlocksManager) {
            window.DashBlocksManager.resetTile(t, currentTileThickness / 2, tileLength);
        }

        if (t.userData) {
            t.userData.isMoving = false;
            t.userData.isExiting = false;
            t.userData.isEntering = false;
            t.userData.isVortexTile = false;
            t.userData.moveSpeed = 0;
            t.userData.moveTime = 0;
            t.userData.amplitude = 0;
            t.userData.baseX = 0;
            t.userData.moveType = null;
            t.userData.nudgeTimer = 0;
            t.userData.b = 0;
            t.userData.bounceY = 0;
            t.userData.springY = 0;
            t.userData.springVelocityY = 0;
            t.position.y = 0;
            t.userData.isDimmed = false;
            t.userData.isDashTile = false;
            t.userData.dashLength = 0;
            t.userData.dashStartTime = 0;
            t.userData.dashEndTime = 0;
            t.userData.startZ = 0;
            t.userData.endZ = 0;

            if (t.userData.centerMesh) {
                t.userData.centerMesh.scale.set(1, 1, 1);
                t.userData.centerMesh.rotation.z = 0;
                t.userData.centerMesh.matrixAutoUpdate = false;
                t.userData.centerMesh.updateMatrix();
                if (!t.userData.normalCenterMat) {
                    t.userData.normalCenterMat = window.globalCenterMat ? window.globalCenterMat.clone() : new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, depthWrite: false, transparent: true });
                }
                if (t.userData.centerMesh.material !== t.userData.normalCenterMat) {
                    t.userData.centerMesh.material = t.userData.normalCenterMat;
                }
                t.userData.centerMesh.material.opacity = 0.0;
                t.userData.centerMesh.visible = false;
                t.userData.centerMeshFade = false;
            }
        }
        t.scale.set(1, 1, 1);
        t.rotation.set(-Math.PI / 2, 0, 0);
        if (t.userData && t.userData.themeColor === 0xff00ff) {
            t.material = window.globalTileMatMagenta;
        } else {
            t.material = window.globalTileMatCyan;
        }
    };

    if (typeof window.PoolHelpers !== 'undefined') {
        window.PoolHelpers.release(tilePool, tile, cleanFunc);
    } else {
        cleanFunc(tile);
        tilePool.push(tile);
    }
}

function prewarmTilePool(count = 100) {
    if (typeof window.PoolHelpers !== 'undefined') {
        const createFunc = () => getTileFromPool(true);
        const cleanFunc = (t) => {
            t.visible = false;
        };
        window.PoolHelpers.prewarm(tilePool, count, createFunc, cleanFunc);
    } else {
        while (tilePool.length < count) {
            const tile = getTileFromPool(true);
            tile.visible = false;
            tilePool.push(tile);
        }
    }

    if (tilePool.length > 0 && typeof window.FakeBlocksManager !== 'undefined') {
        if (typeof window.FakeBlocksManager.prewarmFakeTilePool === 'function') {
            window.FakeBlocksManager.prewarmFakeTilePool(tilePool[0], 60);
        }
        if (typeof window.FakeBlocksManager.prewarmFragmentPool === 'function') {
            window.FakeBlocksManager.prewarmFragmentPool();
        }
    }
    prewarmLabelSprites(12);
}
window.prewarmTilePool = prewarmTilePool;

// --- OBJECT POOL: LẤY / TẠO MESH CHO GẠCH ---
function getTileFromPool(forceNew = false) {
    let tile;

    if (!forceNew && tilePool.length > 0) {
        tile = tilePool.pop();
        // Xóa các label cũ nếu có
        for (let i = tile.children.length - 1; i >= 0; i--) {
            if (tile.children[i].type === "Sprite") {
                const sprite = tile.children[i];
                tile.remove(sprite);
                // Không dispose() sprite vì chúng đã được cache và tái sử dụng
            }
        }
        // Xóa các thuộc tính game-state tạm thời của userData để tránh lỗi tái sử dụng (vd: isFinalStarTile) (Zero-Allocation)
        const u = tile.userData;
        u.isFinalStarTile = false;
        u.isRoundStart = false;
        u.isVortexTile = false;
        u.isDelayedAppearance = false;
        u.isEntering = false;
        u.isExiting = false;
        u.isMoving = false;
        u.springY = 0;
        u.springVelocityY = 0;
        u.b = 0;
        u.bounceY = 0;
        u.bounceIntensity = 1.0;
        u.baseY = 0;
        u.originShifted = false;
        u.centerMeshFade = false;
        u.isDimmed = false;
        u.scale = 1.0;
        if (window.DashBlocksManager) {
            window.DashBlocksManager.resetTile(tile, currentTileThickness / 2, tileLength);
        } else {
            tile.scale.set(1, 1, 1);
            tile.rotation.set(-Math.PI / 2, 0, 0);
            u.isDashTile = false;
            u.dashLength = 0;
            u.dashStartTime = 0;
            u.dashEndTime = 0;
            u.startZ = 0;
            u.endZ = 0;
        }
    } else {
        const detailScale = typeof tileDetailScale !== 'undefined' ? tileDetailScale : 1.0;

        if (!cachedTileGeo) {
            const tileShape = createRoundedRectShape(tileWidth, tileLength, window.TILE_CORNER_RADIUS);
            const bevelEnabled = currentBevelEnabled && (detailScale >= 0.3);
            const extrudeSettings = {
                depth: currentTileThickness,
                bevelEnabled: bevelEnabled,
                bevelThickness: currentBevelThickness * Math.min(1.0, detailScale),
                bevelSize: currentBevelSize * Math.min(1.0, detailScale),
                bevelSegments: Math.max(0, Math.round(currentBevelSegments * detailScale)),
                curveSegments: window.getTileCurveSegments(currentGraphicsQuality, detailScale)
            };
            cachedTileGeo = new THREE.ExtrudeGeometry(tileShape, extrudeSettings);
            cachedTileGeo.center();
        }

        if (!window.globalTileMatCyan) {
            window.globalTileMatCyan = (currentGraphicsQuality === 'simple'
                ? new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.6, depthWrite: false, color: 0x00ffff })
                : new THREE.MeshPhongMaterial({ transparent: true, opacity: 0.45, shininess: 120, depthWrite: false, color: 0x00ffff, emissive: 0x001122 }));
            applyBlockTint(window.globalTileMatCyan);
        }
        if (!window.globalTileMatMagenta) {
            window.globalTileMatMagenta = window.globalTileMatCyan.clone();
            window.globalTileMatMagenta.color.setHex(0xff00ff);
            if (window.globalTileMatMagenta.emissive) window.globalTileMatMagenta.emissive.setHex(0x220022);
        }
        if (window.DashBlocksManager) {
            window.DashBlocksManager.initMaterials(currentGraphicsQuality);
            if (typeof window.DashBlocksManager.prewarmGeometries === 'function') {
                window.DashBlocksManager.prewarmGeometries(tileWidth, tileLength, currentGraphicsQuality, detailScale);
            }
        }
        if (!window.globalTileDimmedMatCyan) {
            window.globalTileDimmedMatCyan = window.globalTileMatCyan.clone();
            window.globalTileDimmedMatCyan.opacity = 0.08;
        }
        if (!window.globalTileDimmedMatMagenta) {
            window.globalTileDimmedMatMagenta = window.globalTileMatMagenta.clone();
            window.globalTileDimmedMatMagenta.opacity = 0.08;
        }

        tile = new THREE.Mesh(cachedTileGeo, window.globalTileMatCyan);
        tile.rotation.x = -Math.PI / 2;

        if (!tile.userData) tile.userData = {};

        const surfaceZ = currentTileThickness / 2;

        // Tạo viền (giữ nguyên bán kính bo góc khớp thân gạch, không cộng thêm borderThickness / 2)
        if (!cachedBorderGeo) {
            const borderThickness = 0.15;
            const cornerR = window.TILE_CORNER_RADIUS;
            const shape = createRoundedRectShape(tileWidth + borderThickness, tileLength + borderThickness, cornerR);
            const hole = createRoundedRectShape(tileWidth - borderThickness, tileLength - borderThickness, Math.max(0, cornerR - borderThickness * 0.5));
            shape.holes.push(hole);
            cachedBorderGeo = new THREE.ShapeGeometry(shape, window.getTileCurveSegments(currentGraphicsQuality, detailScale));
        }
        if (!window.globalBorderMatCyan) {
            window.globalBorderMatCyan = new THREE.MeshBasicMaterial({ color: 0x00ffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
        }
        if (!window.globalBorderMatMagenta) {
            window.globalBorderMatMagenta = new THREE.MeshBasicMaterial({ color: 0xff00ff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
        }
        if (!window.globalBorderMatVortex) {
            window.globalBorderMatVortex = new THREE.MeshBasicMaterial({ color: 0xffaa00, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
        }
        const borderLine = new THREE.Mesh(cachedBorderGeo, window.globalBorderMatCyan);
        borderLine.name = "borderLine";
        borderLine.position.z = surfaceZ + 0.01;
        borderLine.matrixAutoUpdate = false;
        borderLine.updateMatrix();
        tile.add(borderLine);
        tile.userData.borderLine = borderLine;

        if (!cachedCenterGeo) {
            const centerSegments = Math.max(8, Math.round(32 * detailScale));
            cachedCenterGeo = new THREE.CircleGeometry(tileWidth * 0.18, centerSegments);
        }
        if (!window.globalCenterMat) {
            window.globalCenterMat = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, depthWrite: false, transparent: true });
        }
        // centerMesh needs its own cloned material because its opacity is tweened independently on hit
        const perTileCenterMat = window.globalCenterMat.clone();
        perTileCenterMat.opacity = 0.0;
        const centerMesh = new THREE.Mesh(cachedCenterGeo, perTileCenterMat);
        centerMesh.name = "centerMesh";
        centerMesh.position.z = surfaceZ + 0.015;
        centerMesh.matrixAutoUpdate = false;
        centerMesh.updateMatrix();
        centerMesh.visible = false;
        tile.add(centerMesh);
        tile.userData.centerMesh = centerMesh;
        tile.userData.normalCenterMat = perTileCenterMat;
        tile.userData.vortexMat = getVortexCenterMaterial().clone();

        // Tạo glow base (skirt phản chiếu)
        initGlowMaterials();
        const glowHeight = getCurrentGlowHeight();
        if (!cachedGlowGeo) {
            const tileShape = createRoundedRectShape(tileWidth, tileLength, window.TILE_CORNER_RADIUS);
            const glowExtrudeSettings = {
                depth: glowHeight,
                bevelEnabled: false,
                curveSegments: window.getTileCurveSegments(currentGraphicsQuality, detailScale)
            };
            cachedGlowGeo = new THREE.ExtrudeGeometry(tileShape, glowExtrudeSettings);
            cachedGlowGeo.center();
            if (cachedGlowGeo.groups && cachedGlowGeo.groups.length > 1) {
                const sideGroup = cachedGlowGeo.groups[1];
                cachedGlowGeo.clearGroups();
                cachedGlowGeo.addGroup(sideGroup.start, sideGroup.count, 1);
            }
        }
        if (!window.globalTileGlowMatCyan) {
            window.globalTileGlowMatCyan = createTileGlowMaterial(0x00ffff);
        }
        if (!window.globalTileGlowMatMagenta) {
            window.globalTileGlowMatMagenta = createTileGlowMaterial(0xff00ff);
        }
        if (!window.globalTileGlowMatDash) {
            window.globalTileGlowMatDash = createTileGlowMaterial(0xffaa00);
        }
        const glowMesh = new THREE.Mesh(cachedGlowGeo, [capMaterial, window.globalTileGlowMatCyan]);
        glowMesh.name = "glowMesh";
        const bevelOffset = (typeof currentBevelEnabled !== 'undefined' && currentBevelEnabled) ? currentBevelThickness : 0;
        glowMesh.position.z = -currentTileThickness / 2 - bevelOffset - glowHeight / 2;
        glowMesh.visible = isGlowEnabled();
        glowMesh.matrixAutoUpdate = false;
        glowMesh.updateMatrix();
        tile.add(glowMesh);
        tile.userData.glowMesh = glowMesh;

        // Tạo hitbox cho gạch (Tối ưu GPU: Chỉ khởi tạo khi Debug Hitbox được kích hoạt để loại bỏ 2 sub-mesh rỗng)
        if (typeof showHitboxEnabled !== 'undefined' && showHitboxEnabled) {
            const hitboxMesh = createHitboxMesh();
            hitboxMesh.position.set(0, 0, surfaceZ);
            hitboxMesh.visible = true;
            tile.add(hitboxMesh);
            tile.userData.hitboxMesh = hitboxMesh;
        } else {
            tile.userData.hitboxMesh = null;
        }

        scene.add(tile);
    }

    // Reset trạng thái cơ bản
    tile.visible = true;
    tile.scale.set(1, 1, 1);
    tile.rotation.set(-Math.PI / 2, 0, 0);
    const surfaceZ = currentTileThickness / 2;
    if (tile.userData) {
        if (window.DashBlocksManager && tile.userData.isDashTile) {
            window.DashBlocksManager.resetTile(tile, surfaceZ, typeof tileLength !== 'undefined' ? tileLength : 4.0);
        }
        // Reset centerMesh
        if (tile.userData.centerMesh) {
            tile.userData.centerMesh.position.set(0, 0, surfaceZ + 0.015);
            tile.userData.centerMesh.scale.set(1, 1, 1);
            tile.userData.centerMesh.rotation.z = 0;
            tile.userData.centerMesh.matrixAutoUpdate = false;
            tile.userData.centerMesh.updateMatrix();
            if (!tile.userData.normalCenterMat) {
                tile.userData.normalCenterMat = window.globalCenterMat ? window.globalCenterMat.clone() : new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, depthWrite: false, transparent: true });
            }
            if (tile.userData.centerMesh.material !== tile.userData.normalCenterMat) {
                tile.userData.centerMesh.material = tile.userData.normalCenterMat;
            }
            tile.userData.centerMesh.material.opacity = 0.0;
            tile.userData.centerMesh.visible = false;
            tile.userData.centerMeshFade = false;
        }
        // Reset borderLine opacity
        if (tile.userData.borderLine && tile.userData.borderLine.material) {
            tile.userData.borderLine.material.opacity = 1.0;
        }
        // Reset isDimmed and material
        tile.userData.isDimmed = false;
        tile.material = (tile.userData.themeColor === 0xff00ff) ? window.globalTileMatMagenta : window.globalTileMatCyan;
    }

    // Reset glow opacity
    const poolGlowMesh = (tile.userData && tile.userData.glowMesh) ? tile.userData.glowMesh : (tile.userData.glowMesh = tile.getObjectByName('glowMesh'));
    if (poolGlowMesh) {
        const poolGlowMat = Array.isArray(poolGlowMesh.material) ? poolGlowMesh.material[1] : poolGlowMesh.material;
        if (poolGlowMat) {
            if (poolGlowMat.uniforms) {
                poolGlowMat.uniforms.opacityMultiplier.value = 1.0;
            } else {
                poolGlowMat.opacity = 0.85;
            }
        }
    }

    return tile;
}

let lastTileWasDelayed = false;

// --- TỈ LỆ BLOCK THƯỜNG NẰM GẦN THEO TRỤC X (chỉnh ở đây) ---
window.NEAR_X_CHANCE = { normal: 0.25, hard: 0.15, asian: 0.05 };
const NEAR_X_MAX = 2.25; // "Gần": lệch 0 -> 2.25 (tối đa nửa block)
window.FAR_X_MIN = { normal: 4.0, hard: 4.5, asian: 5.0 }; // "Xa": lệch từ mức này -> 6.0, không vượt biên ±4.5
const FAR_X_MAX = 6.0;

// Bốc X cho block thường: gần với xác suất nearChance, còn lại chắc chắn xa
function pickNormalSpawnX(prevX, maxDeltaX, nearChance, farMin) {
    const isNear = Math.random() < nearChance;
    const minDist = isNear ? 0 : farMin;
    const maxDist = isNear ? Math.min(NEAR_X_MAX, maxDeltaX) : FAR_X_MAX;

    // Chỉ chọn hướng còn đủ chỗ trong biên ±4.5
    const dirs = [-1, 1].filter(d => 4.5 - d * prevX >= minDist);
    const dir = dirs.length
        ? dirs[Math.floor(Math.random() * dirs.length)]
        : (prevX >= 0 ? -1 : 1);

    const room = Math.min(maxDist, 4.5 - dir * prevX);
    const dist = minDist + Math.random() * Math.max(0, room - minDist);
    return Math.max(-4.5, Math.min(4.5, prevX + dir * dist));
}

// Trạng thái điều hướng cho chuỗi beat dồn dập (Lệch cố định & So-le) trong Hard Mode & Asian Mode
let rapidBurstState = {
    lastDir: 0,
    lastBeatIndex: -1
};

function getBeatStartTime(item) {
    if (typeof window !== 'undefined' && window.BeatmapFormat && typeof window.BeatmapFormat.getBeatStartTime === 'function') {
        return window.BeatmapFormat.getBeatStartTime(item);
    }
    return Array.isArray(item) ? item[0] : (item || 0);
}
function getBeatEndTime(item) {
    if (typeof window !== 'undefined' && window.BeatmapFormat && typeof window.BeatmapFormat.getBeatEndTime === 'function') {
        return window.BeatmapFormat.getBeatEndTime(item);
    }
    return Array.isArray(item) ? (item.length >= 2 ? item[1] : item[0]) : (item || 0);
}
function isDashBeat(item) {
    return Array.isArray(item) && item.length >= 2;
}
function isVortexBeat(item) {
    return Array.isArray(item) && item.length === 1 && typeof item[0] === 'number' && !isNaN(item[0]);
}
window.isVortexBeat = isVortexBeat;

// --- SINH GẠCH (SPAWN TILE) ---
function spawnTile(isFirst = false) {
    let tileZ, tileX, startZ = 0;
    let isRoundStartBlock = false;
    let isTooClose = false;
    let timeDiff = 1.0;
    let nextTimeDiff = 1.0;
    let prevX = 0;
    let isDash = false;
    let dashInfo = null;
    let currentItem = 0;
    let currStartTime = 0;
    let currEndTime = 0;
    let spawnedBeatIdx = 0;
    let prevBeatIdx = -1;

    if (isFirst) {
        spawnedBeatIdx = 0;
        prevBeatIdx = -1;
        tileX = 0;
        currentBeatIndex = 1;
        transitionStep = 0;
        lastTileWasDelayed = false;
        rapidBurstState.lastDir = 0;
        rapidBurstState.lastBeatIndex = -1;

        const firstItem = (beatmapBeats && beatmapBeats.length > 0) ? beatmapBeats[0] : 0;
        currentItem = firstItem;
        if (window.DashBlocksManager && window.DashBlocksManager.isDashBeat(firstItem)) {
            isDash = true;
            dashInfo = window.DashBlocksManager.getDashTimes(firstItem);
            currStartTime = dashInfo.startTime;
            currEndTime = dashInfo.endTime;
            const zCalc = window.DashBlocksManager.calculateDashZ(0, dashInfo.duration, baseBallVelocityZ, 0, 0);
            dashInfo.dashLength = zCalc.dashLength;
            dashInfo.startZ = zCalc.startZ;
            dashInfo.exitZ = zCalc.exitZ;
            dashInfo.startX = 0;
            dashInfo.exitX = 0;
            dashInfo.deltaX = 0;
            dashInfo.angleZ = 0;
            tileZ = zCalc.tileZ;
            lastTileZ = zCalc.nextTileReferenceZ;
        } else {
            currStartTime = getBeatStartTime(firstItem);
            currEndTime = currStartTime;
            tileZ = 0;
            lastTileZ = 0;
        }
    } else {
        const prevTile = tiles[tiles.length - 1];
        prevX = prevTile ? (prevTile.userData && prevTile.userData.exitX !== undefined ? prevTile.userData.exitX : prevTile.position.x) : 0;

        // Kiểm tra nếu đã hết beatmap để chuyển sang Round mới
        if (currentBeatIndex >= beatmapBeats.length) {
            if (window.chosenPlayMode === 'normal') {
                return false; // Không sinh thêm gạch ở chế độ Thường
            }
            currentBeatIndex = 0;
            roundCount++;
            isEndlessMode = true;
            isRoundStartBlock = true;
        }

        const prevItem = beatmapBeats[Math.max(0, currentBeatIndex - 1)];
        const prevEndTime = getBeatEndTime(prevItem);

        currentItem = 0;
        if (currentBeatIndex === 0) {
            spawnedBeatIdx = 0;
            prevBeatIdx = -1;
            timeDiff = 2.0;
            currentBeatIndex = 1;
            tileX = prevX;
            currentItem = beatmapBeats[0];
        } else if (currentBeatIndex === 1) {
            spawnedBeatIdx = 1;
            prevBeatIdx = 0;
            currentItem = beatmapBeats[1];
            timeDiff = getBeatStartTime(currentItem) - prevEndTime;
            if (timeDiff < 0.1) timeDiff = Math.max(0.3, timeDiff);
            currentBeatIndex = 2;
        } else {
            spawnedBeatIdx = currentBeatIndex;
            prevBeatIdx = currentBeatIndex - 1;
            currentItem = beatmapBeats[currentBeatIndex];
            timeDiff = getBeatStartTime(currentItem) - prevEndTime;
            currentBeatIndex++;
        }

        if (window.DashBlocksManager && window.DashBlocksManager.isDashBeat(currentItem)) {
            isDash = true;
            dashInfo = window.DashBlocksManager.getDashTimes(currentItem);
            currStartTime = dashInfo.startTime;
            currEndTime = dashInfo.endTime;
        } else {
            currStartTime = getBeatStartTime(currentItem);
            currEndTime = getBeatEndTime(currentItem);
        }

        if (currentBeatIndex < beatmapBeats.length && currentBeatIndex > 0) {
            const nextItem = beatmapBeats[currentBeatIndex];
            nextTimeDiff = getBeatStartTime(nextItem) - currEndTime;
        }

        startZ = lastTileZ - (timeDiff * Math.abs(baseBallVelocityZ));
        tileZ = startZ;
        lastTileZ = tileZ;
    }

    // Kiểm tra xem block hiện tại có nằm trong cùng Group Force Straight <a,b,c,...> hay không
    const currGroupId = (typeof beatmapGroupIds !== 'undefined' && Array.isArray(beatmapGroupIds) && spawnedBeatIdx >= 0)
        ? (beatmapGroupIds[spawnedBeatIdx] || 0)
        : 0;
    const prevGroupId = (typeof beatmapGroupIds !== 'undefined' && Array.isArray(beatmapGroupIds) && prevBeatIdx >= 0)
        ? (beatmapGroupIds[prevBeatIdx] || 0)
        : 0;
    const isInForceStraightGroup = currGroupId > 0;
    const isForceStraightGroupContinue = (!isFirst && !isRoundStartBlock && currGroupId > 0 && currGroupId === prevGroupId);

    // Giai đoạn khởi động: 16 block đầu của lượt đầu tiên (dựa trên currentBeatIndex & roundCount)
    const isInitial16Blocks = roundCount === 0 && currentBeatIndex <= 16;
    const isFirst3Blocks = roundCount === 0 && currentBeatIndex <= 3;
    const isInitialWarmup = isInitial16Blocks;

    if (!isFirst) {
        // --- LOGIC TRÁNH IMPOSSIBLE JUMP & 16 BLOCK ĐẦU ---
        if (timeDiff < 0.08) isTooClose = true;
        let maxDeltaX = timeDiff * 18;

        const isHardMode = typeof window.HardModeManager !== 'undefined' && window.HardModeManager.isEnabled;
        const isAsianMode = typeof window.AsianModeManager !== 'undefined' && window.AsianModeManager.isEnabled;
        let fixedDeltaX = null;
        // FIX: "block" = bề rộng 1 tile (tileWidth), không phải 1.0 đơn vị thế giới.
        // Trước đây 1/4, 1/2, 1 block bị gán 0.25 / 0.5 / 1.0 đơn vị (chỉ ~6%, 12%, 23% bề rộng tile)
        // nên gần như không thấy lệch -> Hard/Asian không "ăn".
        const blockW = (typeof tileWidth !== 'undefined') ? tileWidth : 4.3;

        // Độ khó (ưu tiên giống game.js: Easy > Asian > Hard > Normal). Relax xử lý như Easy.
        const isEasyDiff = (typeof window.EasyModeManager !== 'undefined' && window.EasyModeManager.isEnabled) || (window.chosenPlayMode === 'relax');
        const isNormalDiff = !isEasyDiff && !isHardMode && !isAsianMode;

        let forceStraight = false;

        if (!isInitial16Blocks && isEasyDiff) {
            // Bảng Easy (block = tileWidth), so với vị trí block trước
            //  < 0.15 thẳng | 0.15-<0.25 1/8 | 0.25-<0.5 1/4 | 0.5-<1.0 1/2 | >= 1.0 logic bình thường
            if (timeDiff < 0.15) {
                forceStraight = true;
            } else if (timeDiff < 0.25) {
                fixedDeltaX = 0.125 * blockW;
            } else if (timeDiff < 0.5) {
                fixedDeltaX = 0.25 * blockW;
            } else if (timeDiff < 1.0) {
                fixedDeltaX = 0.5 * blockW;
            }
        }

        if (!isInitial16Blocks && !isEasyDiff) {
            // Bảng lệch cố định (đơn vị: block = tileWidth), so với vị trí block trước
            //  timeDiff        Normal   Hard    Asian
            //  < 0.08          thẳng    1/4     1/2
            //  0.08 - <0.15    1/4      1/2     1
            //  0.15 - <0.25    1/2      1       1
            //  0.25 - <0.30    1        thường  giữ logic Asian slot
            //  >= 0.30         thường   thường  thường
            if (timeDiff < 0.08) {
                if (isAsianMode) fixedDeltaX = 0.5 * blockW;
                else if (isHardMode) fixedDeltaX = 0.25 * blockW;
                // Normal: thẳng hàng -> xử lý bên dưới qua isTooClose (maxDeltaX = 0)
            } else if (timeDiff < 0.15) {
                if (isAsianMode) fixedDeltaX = 1.0 * blockW;
                else if (isHardMode) fixedDeltaX = 0.5 * blockW;
                else if (isNormalDiff) fixedDeltaX = 0.25 * blockW;
            } else if (timeDiff < 0.25) {
                if (isAsianMode || isHardMode) fixedDeltaX = 1.0 * blockW;
                else if (isNormalDiff) fixedDeltaX = 0.5 * blockW;
            } else if (timeDiff < 0.30) {
                if (isNormalDiff) fixedDeltaX = 1.0 * blockW;
                // Hard: logic bình thường; Asian: giữ logic Asian slot (xử lý ở nhánh random bên dưới)
            }
        }

        if (fixedDeltaX !== null) {
            // Bỏ qua gán maxDeltaX vì dùng độ lệch cố định
        } else if (isTooClose || forceStraight) {
            maxDeltaX = 0;
        } else if (isFirst3Blocks) {
            // 3 block đầu tiên luôn luôn thẳng hàng (maxDeltaX = 0)
            maxDeltaX = 0;
        } else if (isInitial16Blocks) {
            // 13 block còn lại trong 16 block đầu: nếu nhịp beat gần (<0.3s) thì thẳng hàng, ngược lại lệch tối đa 0.8 block
            if (timeDiff < 0.3) {
                maxDeltaX = 0; // Beat gần → ưu tiên thẳng hàng
            } else {
                maxDeltaX = 0.8 * (typeof tileWidth !== 'undefined' ? tileWidth : 4.0);
            }
        } else if (timeDiff < 0.15) {
            maxDeltaX = 0.25;
        } else {
            maxDeltaX = Math.max(1.5, Math.min(6, maxDeltaX));
        }

        if (typeof window.EasyModeManager !== 'undefined' && window.EasyModeManager.isEnabled && !isInitial16Blocks && fixedDeltaX === null && !forceStraight) {
            maxDeltaX = window.EasyModeManager.calculateMaxDeltaX(timeDiff, maxDeltaX);
        }

        // Group Force Straight <a,b,c,...>: buộc thẳng hàng tuyệt đối trong cùng group (ghi đè toàn bộ rule lệch của mọi độ khó)
        if (isForceStraightGroupContinue) {
            fixedDeltaX = null;
            forceStraight = true;
            maxDeltaX = 0;
        }

        if (!isRoundStartBlock) {
            if (fixedDeltaX !== null) {
                // Biên làn là ±4.5 (khớp clamp bên dưới); với offset 1 block (4.3) biên 4.2 cũ sẽ loại gần hết vị trí
                const canPlus = (prevX + fixedDeltaX <= 4.5 + 1e-6);
                const canMinus = (prevX - fixedDeltaX >= -4.5 - 1e-6);

                let dir = 0;
                if (canPlus && !canMinus) {
                    dir = 1; // Ở sát biên trái -> bắt buộc sang phải
                } else if (!canPlus && canMinus) {
                    dir = -1; // Ở sát biên phải -> bắt buộc sang trái
                } else if (canPlus && canMinus) {
                    // Ở giữa (có thể đi cả 2 bên):
                    // Ưu tiên so-le (75% đảo hướng so với nhịp trước) và 25% tiếp tục hướng để di chuyển mượt mà qua các làn
                    if (rapidBurstState.lastDir === 1) {
                        dir = (Math.random() < 0.75) ? -1 : 1;
                    } else if (rapidBurstState.lastDir === -1) {
                        dir = (Math.random() < 0.75) ? 1 : -1;
                    } else {
                        dir = (prevX > 0.5) ? -1 : ((prevX < -0.5) ? 1 : (Math.random() < 0.5 ? 1 : -1));
                    }
                } else {
                    dir = (prevX >= 0) ? -1 : 1;
                }

                rapidBurstState.lastDir = dir;
                rapidBurstState.lastBeatIndex = currentBeatIndex;

                // LỆCH CỐ ĐỊNH: đúng bằng fixedDeltaX so với vị trí block trước (prevX)
                tileX = prevX + dir * fixedDeltaX;
                tileX = Math.max(-4.5, Math.min(4.5, tileX));
            } else {
                rapidBurstState.lastDir = 0;
                if (maxDeltaX === 0) {
                    tileX = prevX;
                } else {
                    const isAsianMode = typeof window.AsianModeManager !== 'undefined' && window.AsianModeManager.isEnabled;
                    const willSpawnFake = !isInForceStraightGroup && typeof window.FakeBlocksManager !== 'undefined' && window.FakeBlocksManager.willSpawnFakeForNextTile(isFirst, timeDiff, isTooClose, nextTimeDiff, isInForceStraightGroup);
                    // Asian Mode không fake, nhịp 0.25s - <0.30s: luôn lệch xa (5-6)
                    const isNoFakeInAsianMode = isAsianMode && !willSpawnFake && !isInitial16Blocks && (timeDiff >= 0.25 && timeDiff < 0.30);

                    if (isNoFakeInAsianMode) {
                        tileX = pickNormalSpawnX(prevX, maxDeltaX, 0, window.FAR_X_MIN.asian);
                    } else if (!isEasyDiff && !isInitial16Blocks) {
                        const chances = window.NEAR_X_CHANCE;
                        const nearChance = isAsianMode ? chances.asian : (isHardMode ? chances.hard : chances.normal);
                        const farMin = isAsianMode ? window.FAR_X_MIN.asian : (isHardMode ? window.FAR_X_MIN.hard : window.FAR_X_MIN.normal);
                        tileX = pickNormalSpawnX(prevX, maxDeltaX, nearChance, farMin);
                    } else {
                        // Easy / Relax / 16 block đầu: giữ logic cũ
                        const minX = Math.max(-4.5, prevX - maxDeltaX);
                        const maxX = Math.min(4.5, prevX + maxDeltaX);
                        const minSeparationX = Math.min(blockW * 0.5, maxDeltaX);
                        const leftEndX = Math.min(maxX, prevX - minSeparationX);
                        const rightStartX = Math.max(minX, prevX + minSeparationX);
                        const leftSpanX = Math.max(0, leftEndX - minX);
                        const rightSpanX = Math.max(0, maxX - rightStartX);
                        const validSpanX = leftSpanX + rightSpanX;

                        if (validSpanX > 0) {
                            const randomX = Math.random() * validSpanX;
                            tileX = randomX < leftSpanX
                                ? minX + randomX
                                : rightStartX + randomX - leftSpanX;
                        } else {
                            const canMoveLeft = prevX - minX >= minSeparationX - 1e-9;
                            const canMoveRight = maxX - prevX >= minSeparationX - 1e-9;
                            tileX = canMoveLeft && (!canMoveRight || Math.random() < 0.5) ? minX : maxX;
                        }
                    }
                }
            }
        }
    }

    // Last Chance Revive: ép 8 block đầu sau khi hồi sinh xếp thẳng hàng cùng tọa độ lastSafeTileX
    const isReviveStraight = (typeof window.reviveStraightCount === 'number' && window.reviveStraightCount > 0);
    if (isReviveStraight) {
        const straightX = (typeof window.reviveStraightX === 'number') ? window.reviveStraightX : 0;
        tileX = Math.max(-4.5, Math.min(4.5, straightX));
        window.reviveStraightCount--;
    }

    if (isDash && window.DashBlocksManager && !isFirst) {
        let deltaX = 0;
        const isEasy = (typeof window.EasyModeManager !== 'undefined' && window.EasyModeManager.isEnabled) || (window.chosenPlayMode === 'relax');
        const isHard = (typeof window.HardModeManager !== 'undefined' && window.HardModeManager.isEnabled);
        const isAsian = (typeof window.AsianModeManager !== 'undefined' && window.AsianModeManager.isEnabled);
        const isNormal = (window.chosenPlayMode === 'normal' || window.chosenPlayMode === 'endless') && !isEasy;

        if (!isEasy && (isNormal || isHard || isAsian) && !isInForceStraightGroup && !isReviveStraight) {
            const diagonalChance = isAsian ? 0.75 : (isHard ? 0.65 : 0.50);
            if (Math.random() < diagonalChance) {
                const maxSlant = isAsian ? 3.5 : (isHard ? 3.0 : 2.5);
                const minSlant = 1.5;
                let preferredDir = 0;
                if (tileX > 1.2) preferredDir = -1;
                else if (tileX < -1.2) preferredDir = 1;
                else preferredDir = Math.random() < 0.5 ? 1 : -1;

                const slantDist = minSlant + Math.random() * (maxSlant - minSlant);
                let candidateExitX = tileX + preferredDir * slantDist;
                candidateExitX = Math.max(-3.8, Math.min(3.8, candidateExitX));
                deltaX = candidateExitX - tileX;

                // Giới hạn góc chéo tối đa 45° so với trục Z: |deltaX| <= baseLength * tan(45°).
                // baseLength = duration * |v| (hình chiếu Z) nên timebeat không đổi, chỉ dash ngắn bị chéo nhẹ hơn.
                const MAX_DASH_ANGLE_DEG = 45;
                const dashBaseLen = dashInfo.duration * Math.abs(baseBallVelocityZ);
                const maxDeltaByAngle = dashBaseLen * Math.tan(MAX_DASH_ANGLE_DEG * Math.PI / 180);
                if (Math.abs(deltaX) > maxDeltaByAngle) {
                    deltaX = Math.sign(deltaX) * maxDeltaByAngle;
                }

                if (Math.abs(deltaX) < 1.0) deltaX = 0;
            }
        }

        const zCalc = window.DashBlocksManager.calculateDashZ(startZ, dashInfo.duration, baseBallVelocityZ, tileX, deltaX);
        dashInfo.dashLength = zCalc.dashLength;
        dashInfo.startZ = zCalc.startZ;
        dashInfo.exitZ = zCalc.exitZ;
        dashInfo.startX = zCalc.startX;
        dashInfo.exitX = zCalc.exitX;
        dashInfo.deltaX = zCalc.deltaX;
        dashInfo.angleZ = zCalc.angleZ;
        tileX = zCalc.tileX;
        tileZ = zCalc.tileZ;
        lastTileZ = zCalc.nextTileReferenceZ;

        // FIX: dash xiên đã dịch chuyển X từ entry -> exit, nhớ hướng này để chuỗi so-le phía sau
        // không bị reset/lệch pha (trước đây lastDir chỉ nhớ hướng vào dash).
        if (Math.abs(zCalc.deltaX || 0) > 0.01) {
            rapidBurstState.lastDir = zCalc.deltaX > 0 ? 1 : -1;
        }
    }

    let activeColor = isDash
        ? (dynamicColorsEnabled && typeof currentFrameHex !== 'undefined' ? currentFrameHex : 0xffaa00)
        : (dynamicColorsEnabled ? (Math.random() > 0.4 ? 0xff00ff : 0x00ffff) : 0x00ffff);

    const tile = getTileFromPool();
    const finalScale = currentTileScale;
    const surfaceZ = currentTileThickness / 2;

    if (isDash && window.DashBlocksManager) {
        const detailScale = typeof tileDetailScale !== 'undefined' ? tileDetailScale : 1.0;
        window.DashBlocksManager.setupDashTile(tile, dashInfo, finalScale, surfaceZ, tileWidth, tileLength, ballRadius, currentGraphicsQuality, detailScale);
    } else {
        tile.scale.set(finalScale, finalScale, 1);

        if (tile.userData.hitboxMesh) {
            const hitboxMesh = tile.userData.hitboxMesh;
            if (hitboxMesh) {
                const scaleX = tileWidth + (ballRadius * 2.5 / finalScale);
                const scaleY = tileLength + (ballRadius * 1.64 / finalScale);
                hitboxMesh.scale.set(scaleX, scaleY, 0.4);
            }
        }

        tile.userData.themeColor = activeColor;
        tile.material = (activeColor === 0xff00ff) ? window.globalTileMatMagenta : window.globalTileMatCyan;

        if (tile.userData.borderLine) {
            tile.userData.borderLine.material = (activeColor === 0xff00ff) ? window.globalBorderMatMagenta : window.globalBorderMatCyan;
        }

        const poolGlowMesh = (tile.userData && tile.userData.glowMesh) ? tile.userData.glowMesh : (tile.userData.glowMesh = tile.getObjectByName('glowMesh'));
        if (poolGlowMesh && Array.isArray(poolGlowMesh.material)) {
            poolGlowMesh.material[1] = (activeColor === 0xff00ff) ? window.globalTileGlowMatMagenta : window.globalTileGlowMatCyan;
        }
    }
    tile.position.set(tileX, 0, tileZ);

    let isEntering = !isFirst && spawnAnimationMode !== 'none';
    // Ràng buộc: nếu timeDiff <= 0.05s buộc spawn instant (áp dụng cho mọi mode, thời gian trượt ra giữ nguyên)
    if (isEntering && timeDiff <= 0.05) {
        isEntering = false;
    } else if (isEntering && spawnAnimationMode === 'mix') {
        // Khoảng cách block gần (timing block gần < 0.25s) sẽ dùng instant (không slide)
        if (timeDiff < 0.25) {
            isEntering = false;
        }
    }

    // Điều kiện xuất hiện trễ (Dash Tiles luôn hiển thị trước, không xuất hiện trễ)
    const isNextGapLong = nextTimeDiff > 1.0;
    const isDelayedAppearance = !isFirst &&
        !isDash &&
        !lastTileWasDelayed &&
        (timeDiff > 1.0) &&
        !isNextGapLong &&
        (nextTimeDiff < timeDiff) &&
        (Math.random() < 0.9);

    lastTileWasDelayed = isDelayedAppearance;

    if (isDelayedAppearance) {
        tile.visible = true;
        tile.position.z = tileZ - 40;
        tile.userData.targetZ = tileZ;
    } else if (isEntering) {
        if (spawnAnimationMode === 'slide' || spawnAnimationMode === 'mix') {
            tile.position.z = tileZ - 40;
            tile.userData.targetZ = tileZ;
        }
    } else {
        tile.position.z = tileZ;
        tile.userData.targetZ = tileZ;
    }

    let tileTime = 0;
    if (beatmapBeats && beatmapBeats.length > 0) {
        let idx = Math.max(0, currentBeatIndex - 1);
        const targetItem = idx < beatmapBeats.length ? beatmapBeats[idx] : beatmapBeats[beatmapBeats.length - 1];
        tileTime = getBeatStartTime(targetItem);
    }

    const isVortex = isVortexBeat(currentItem);
    const isDynamic = typeof dynamicColorsEnabled !== 'undefined' && dynamicColorsEnabled && typeof currentFrameHex !== 'undefined';
    const effectiveThemeColor = isVortex ? (isDynamic ? currentFrameHex : 0xffaa00) : activeColor;

    const ud = tile.userData;
    ud.themeColor = effectiveThemeColor;
    ud.isVortexTile = isVortex;
    ud.time = tileTime;
    ud.centerX = 0;
    ud.isRoundStart = isRoundStartBlock;
    ud.roundValue = roundCount;
    ud.beatIndex = currentBeatIndex;
    ud.isInitial16Blocks = isInitial16Blocks;
    ud.scale = finalScale;
    ud.isEntering = isDelayedAppearance ? false : isEntering;
    ud.isDelayedAppearance = isDelayedAppearance;
    ud.isExiting = false;
    ud.isMoving = false;
    ud.targetZ = tileZ;
    ud.springY = 0;
    ud.springVelocityY = 0;
    ud.b = 0;
    ud.bounceY = 0;
    ud.bounceIntensity = 1.0;
    ud.baseY = 0;
    ud.isDashTile = isDash;
    ud.forceStraightGroupId = currGroupId;
    ud.isForceStraightGroupContinue = isForceStraightGroupContinue;
    ud.dashLength = isDash ? dashInfo.dashLength : 0;
    ud.dashStartTime = isDash ? dashInfo.startTime : currStartTime;
    ud.dashEndTime = isDash ? dashInfo.endTime : currEndTime;
    ud.startZ = isDash ? dashInfo.startZ : tileZ;
    ud.endZ = isDash ? dashInfo.exitZ : tileZ;

    if (isVortex) {
        if (ud.centerMesh) {
            if (!ud.vortexMat) {
                ud.vortexMat = getVortexCenterMaterial().clone();
            }
            ud.centerMesh.material = ud.vortexMat;
            const vortexColor = isDynamic ? currentFrameHex : 0xffaa00;
            ud.centerMesh.material.color.setHex(vortexColor);
            ud.centerMesh.material.opacity = 0.95;
            ud.centerMesh.scale.set(1.45, 1.45, 1.0);
            ud.centerMesh.rotation.z = Math.random() * Math.PI * 2;
            ud.centerMesh.matrixAutoUpdate = false;
            ud.centerMesh.updateMatrix();
            ud.centerMesh.visible = true;
        }
        if (ud.borderLine) {
            if (!window.globalBorderMatVortex) {
                window.globalBorderMatVortex = new THREE.MeshBasicMaterial({ color: 0xffaa00, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
            }
            if (isDynamic) {
                window.globalBorderMatVortex.color.setHex(currentFrameHex);
            }
            ud.borderLine.material = window.globalBorderMatVortex;
        }
    } else {
        if (ud.centerMesh) {
            if (!ud.normalCenterMat) {
                ud.normalCenterMat = window.globalCenterMat ? window.globalCenterMat.clone() : new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, depthWrite: false, transparent: true });
            }
            if (ud.centerMesh.material !== ud.normalCenterMat) {
                ud.centerMesh.material = ud.normalCenterMat;
            }
            ud.centerMesh.material.opacity = 0.0;
            ud.centerMesh.scale.set(1.0, 1.0, 1.0);
            ud.centerMesh.rotation.z = 0;
            ud.centerMesh.matrixAutoUpdate = false;
            ud.centerMesh.updateMatrix();
            ud.centerMesh.visible = false;
        }
        if (ud.borderLine) {
            ud.borderLine.material = (ud.themeColor === 0xff00ff) ? window.globalBorderMatMagenta : window.globalBorderMatCyan;
        }
    }
    // FIX: luôn ghi đè startX/exitX cho mọi tile. Trước đây chỉ tile dash mới có exitX,
    // tile thường lấy từ pool vẫn giữ exitX cũ của dash -> prevX của beat kế tiếp sai,
    // làm vỡ "lệch cố định" theo bảng Hard/Asian.
    ud.autoNoise = undefined; // tile lấy từ pool không giữ noise của Natural Autoplay lần trước
    if (isDash && dashInfo) {
        ud.startX = (dashInfo.startX !== undefined) ? dashInfo.startX : tileX;
        ud.exitX = (dashInfo.exitX !== undefined) ? dashInfo.exitX : tileX;
    } else {
        ud.startX = tileX;
        ud.exitX = tileX;
    }

    // TÍCH HỢP LOGIC KHỐI DI CHUYỂN MỚI
    if (typeof window.MovingBlocksManager !== 'undefined') {
        let threshold = 0.2;
        if (typeof window.EasyModeManager !== 'undefined' && window.EasyModeManager.isEnabled) {
            threshold = window.EasyModeManager.getMovingBlockThreshold();
        } else if (typeof window.AsianModeManager !== 'undefined' && window.AsianModeManager.isEnabled) {
            threshold = window.AsianModeManager.getMovingBlockThreshold();
        } else if (typeof window.HardModeManager !== 'undefined' && window.HardModeManager.isEnabled) {
            threshold = window.HardModeManager.getMovingBlockThreshold();
        }
        let canBeMoving = isEndlessMode && !isInitialWarmup && !isTooClose && !isInForceStraightGroup && (timeDiff >= threshold) && (nextTimeDiff >= threshold);
        if (isDash && dashInfo && Math.abs(dashInfo.deltaX || 0) > 0.01) {
            canBeMoving = false;
        }
        window.MovingBlocksManager.processTile(tile, canBeMoving, roundCount, timeDiff);
        if (isInForceStraightGroup && ud.isMoving) {
            ud.isMoving = false;
        }
        if (isDash && window.DashBlocksManager) {
            window.DashBlocksManager.enforceOrientation(tile);
        }
    }

    const glowMesh = (tile.userData && tile.userData.glowMesh) ? tile.userData.glowMesh : tile.getObjectByName("glowMesh");
    if (glowMesh) {
        const glowEnabled = isGlowEnabled();
        glowMesh.visible = glowEnabled;
        if (glowEnabled) {
            const glowHeight = getCurrentGlowHeight();
            const glowMat = Array.isArray(glowMesh.material) ? glowMesh.material[1] : glowMesh.material;
            if (glowMat) {
                if (glowMat.uniforms) {
                    glowMat.uniforms.glowHeight.value = glowHeight;
                    glowMat.uniforms.color.value.setHex(effectiveThemeColor);
                    glowMat.uniforms.opacityMultiplier.value = 1.0;
                } else {
                    if (glowMat.color) glowMat.color.setHex(effectiveThemeColor);
                    glowMat.opacity = 0.85;
                }
            }
        }
    }
    if (window.DEBUG_SPAWN && !isFirst) {
        console.log('[spawn]', 'beat#' + (currentBeatIndex - 1),
            'timeDiff=' + timeDiff.toFixed(3),
            'dash=' + isDash,
            'prevX=' + prevX.toFixed(2),
            'entryX=' + (ud.startX).toFixed(2),
            'entryOffset=' + Math.abs(ud.startX - prevX).toFixed(2),
            'exitX=' + (ud.exitX).toFixed(2));
    }
    tiles.push(tile);

    if (isRoundStartBlock) {
        const roundLabel = createRoundLabel(roundCount);
        if (isDash && tile.userData && tile.userData.isDashTile) {
            const entranceY = (tile.userData.centerMesh)
                ? tile.userData.centerMesh.position.y
                : -((tile.userData.physicalLength || (dashInfo && dashInfo.dashLength) || 0) / 2);
            roundLabel.position.y = entranceY;
        } else {
            roundLabel.position.y = 0;
        }
        roundLabel.position.z = 1.5;
        tile.add(roundLabel);
    }

    // --- LOGIC HIỆN PHẦN TRĂM TIẾN ĐỘ WARM-UP ---
    if (!isFirst && !activeEndlessMode && roundCount === 0 && beatmapBeats.length > 10) {
        // currentBeatIndex đã được tăng lên ở đoạn trên, nên ta lấy giá trị thực tế của tile đang spawn
        const currentProgressIdx = currentBeatIndex - 1;

        for (let mi = 0; mi < WARMUP_MILESTONES.length; mi++) {
            const m = WARMUP_MILESTONES[mi];
            const targetIdx = Math.floor(beatmapBeats.length * (m * 0.01));
            if (currentProgressIdx === targetIdx) {
                tile.add(createPercentLabel(m));
                break; // Tìm thấy mốc thì thoát vòng lặp
            }
        }
    }

    // --- LOGIC HIỆN NHÃN NGÔI SAO Ở BLOCK CUỐI (CHỈ NORMAL MODE) ---
    if (window.chosenPlayMode === 'normal' && (currentBeatIndex - 1) === beatmapBeats.length - 1) {
        const starLabel = createStarLabel();
        if (isDash && tile.userData && tile.userData.isDashTile) {
            const physicalLength = tile.userData.physicalLength || (dashInfo && dashInfo.dashLength) || 0;
            starLabel.position.y = physicalLength / 2;
        } else {
            starLabel.position.y = 0;
        }
        starLabel.position.z = 1.2;
        tile.add(starLabel);
        tile.userData.isFinalStarTile = true;
    }

    if (typeof window.FakeBlocksManager !== 'undefined') {
        window.FakeBlocksManager.onTileSpawned(tile, isFirst, timeDiff, isTooClose, nextTimeDiff);
        // FakeBlocksManager có thể dời position.x của block thật -> đồng bộ lại,
        // nếu không block kế tiếp sẽ tính khoảng cách từ vị trí cũ (dễ spawn sát nhau)
        if (!isDash) {
            ud.startX = tile.position.x;
            ud.exitX = tile.position.x;
        }
    }
    return true;
}