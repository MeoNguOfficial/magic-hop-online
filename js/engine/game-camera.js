// ============================================================
// game-camera.js — Quản lý Camera, SmoothDamp & Floating Origin
// ============================================================

window.GameCameraManager = {
    camera: null,
    camVelX: 0,
    camVelY: 0,
    camVelZ: 0,

    lookTarget: null,

    init: function (cameraInstance) {
        this.camera = cameraInstance;
        this.camVelX = 0;
        this.camVelY = 0;
        this.camVelZ = 0;
        if (!this.lookTarget && typeof THREE !== 'undefined') {
            this.lookTarget = new THREE.Vector3();
        }
    },

    update: function (delta, ball, gameStarted, isVictoryTransition, victoryCameraDecay = 1.0) {
        if (!this.camera || !ball || !gameStarted) return;

        const isVic = !!isVictoryTransition;
        const targetCamZ = ball.position.z + 13.2;
        const targetCamY = 6.8;
        const sideLimit = 4.5;
        let targetCamX = Math.max(-sideLimit, Math.min(sideLimit, ball.position.x));

        if (isVic) {
            // Trong hiệu ứng bóng bay chiến thắng: neo camera gần điểm cất cánh (trượt nhẹ về trước)
            // và căn giữa trục X về 0 để bóng bay vút xa về phía chân trời như trong video
            const duration = 1.85;
            const elapsed = (typeof victoryTimeElapsed !== 'undefined') ? victoryTimeElapsed : 0;
            const p = Math.max(0, Math.min(1, elapsed / duration));
            const easeOut = 1 - Math.pow(1 - p, 3);
            const anchorZ = (typeof victoryStartCamZ !== 'undefined') ? victoryStartCamZ : (this.camera.position.z);
            const desiredZ = anchorZ - 4.5 * easeOut;
            const lerpZ = 1 - Math.exp(-4.5 * Math.min(delta, 0.1));
            this.camera.position.z += (desiredZ - this.camera.position.z) * lerpZ;
            this.camVelZ = 0;
            targetCamX = 0;
        } else {
            // Trong khi chơi: Khóa cự ly cố định trên trục Z (+13.2 so với bóng)
            this.camera.position.z = targetCamZ;
            this.camVelZ = 0;
        }

        // Trục Y: Cố định độ cao 6.8
        this.camera.position.y = targetCamY;
        this.camVelY = 0;

        // Trục X: Giữ độ mượt (SmoothDamp) khi bóng di chuyển ngang
        const smoothTimeX = isVic ? 0.35 : 0.5;
        const dtX = Math.min(delta, 0.1);
        const omegaX = 2.0 / smoothTimeX;
        const xX = omegaX * dtX;
        const expX = 1.0 / (1.0 + xX + 0.48 * xX * xX + 0.235 * xX * xX * xX);
        const deltaX = this.camera.position.x - targetCamX;
        const tempVX = (this.camVelX + omegaX * deltaX) * dtX;
        this.camVelX = (this.camVelX - omegaX * tempVX) * expX;
        this.camera.position.x = targetCamX + (deltaX + tempVX) * expX;

        // Hướng nhìn của camera luôn ổn định theo cự ly cố định phía trước (0 Allocation)
        const lookY = isVic ? 2.0 : 1.6;
        const lookZ = isVic ? (this.camera.position.z - 24) : (this.camera.position.z - 20);
        if (this.lookTarget) {
            this.lookTarget.set(this.camera.position.x, lookY, lookZ);
            this.camera.lookAt(this.lookTarget);
        } else {
            this.camera.lookAt(this.camera.position.x, lookY, lookZ);
        }
    },

    reset: function () {
        this.camVelX = 0;
        this.camVelY = 0;
        this.camVelZ = 0;
    }
};
