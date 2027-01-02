(function (root) {
    'use strict';

    function judgeTarget(distance, maxOffset) {
        if (!Number.isFinite(distance) || distance < 0 ||
            !Number.isFinite(maxOffset) || maxOffset <= 0) {
            throw new RangeError('Invalid shooter target');
        }
        if (distance >= maxOffset) return 'miss';
        return distance < 0.6 ? 'perfect' : 'rim';
    }

    const api = Object.freeze({ judgeTarget });
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    if (root) root.BeatShooterMode = api;
})(typeof window !== 'undefined' ? window : null);
