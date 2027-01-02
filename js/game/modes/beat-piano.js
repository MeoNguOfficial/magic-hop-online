(function (root) {
    'use strict';

    function judgeTiming(delta) {
        const distance = Math.abs(delta);
        if (distance <= 0.054 + 1e-9) return 'perfect';
        if (distance <= 0.117 + 1e-9) return 'great';
        if (distance <= 0.180 + 1e-9) return 'good';
        return 'miss';
    }

    function chooseLane(available, random) {
        if (!available.length) throw new RangeError('Beatmap needs more than four simultaneous lanes');
        const choice = random();
        if (!Number.isFinite(choice) || choice < 0 || choice >= 1) {
            throw new RangeError('Random generator must return a value in [0, 1)');
        }
        return available[Math.floor(choice * available.length)];
    }

    const api = Object.freeze({ judgeTiming, chooseLane });
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    if (root) root.BeatPianoMode = api;
})(typeof window !== 'undefined' ? window : null);
