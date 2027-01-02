(function (root) {
    'use strict';

    const WINDOW = 0.180;
    const piano = typeof module !== 'undefined' && module.exports ? require('./beat-piano.js') : root.BeatPianoMode;
    const shooter = typeof module !== 'undefined' && module.exports ? require('./beat-shooter.js') : root.BeatShooterMode;
    const timingJudgement = piano.judgeTiming;

    function createNotes(beats, mode, random) {
        if (!Array.isArray(beats) || !beats.length) throw new TypeError('Beatmap must contain beats');
        const notes = [];
        const laneFreeAt = [0, 0, 0, 0];
        let previousTime = -1;
        beats.forEach((item, beatIndex) => {
            const start = Array.isArray(item) ? item[0] : item;
            const end = Array.isArray(item) && item.length > 1 ? item[1] : null;
            if (!Number.isFinite(start) || start < previousTime || start < 0 ||
                (end !== null && (!Number.isFinite(end) || end <= start))) {
                throw new TypeError('Invalid or unsorted beatmap');
            }
            previousTime = start;
            let lane = null;
            if (mode === 'mania') {
                const available = laneFreeAt.map((free, index) => free <= start ? index : -1)
                    .filter(index => index !== -1);
                lane = piano.chooseLane(available, random);
                laneFreeAt[lane] = (end === null ? start : end) + 0.001;
            }
            const id = beatIndex;
            notes.push({ time: start, lane, beatIndex, kind: end === null ? 'tap' : 'dash_start', id, judged: false });
            if (end !== null) {
                notes.push({ time: end, lane, beatIndex, kind: 'dash_end', id, judged: false });
            }
        });
        return notes.sort((a, b) => a.time - b.time || a.beatIndex - b.beatIndex);
    }

    class RhythmSession {
        constructor(options) {
            const { mode, difficulty, beats, hpFactory, scoreManagement } = options;
            if (mode !== 'mania' && mode !== 'beat_shooter') throw new RangeError('Unsupported rhythm mode');
            if (typeof hpFactory !== 'function' || !scoreManagement ||
                typeof scoreManagement.calculateSingleHit !== 'function') {
                throw new TypeError('HP and Beat Hopper scoring are required');
            }
            this.mode = mode;
            this.notes = createNotes(beats, mode, options.random || Math.random);
            this.hp = hpFactory(mode, difficulty, this.notes.map(note => note.time));
            this.scoreManagement = scoreManagement;
            this.score = 0;
            this.combo = 0;
            this.nonPerfectStreak = 0;
            this.tileScale = 1;
            this.hits = [];
            this.held = [null, null, null, null];
            this.lastJudgement = null;
            this.lastHpChange = 0;
            this.eventCount = 0;
            this.time = 0;
            this.nextPendingIndex = 0;
        }

        apply(note, judgement, time) {
            if (note.judged || this.hp.hp <= 0) return false;
            this.lastHpChange = this.hp.judge(judgement, time, note.time);
            note.judged = true;
            if (judgement === 'miss') {
                this.score = Math.max(0, this.score - Math.min(10, 2 + this.hp.missStreak - 1));
                this.combo = 0;
                this.hits.push(0);
            } else {
                const result = this.scoreManagement.calculateSingleHit(
                    judgement === 'perfect', this.score, this.combo, this.nonPerfectStreak, this.tileScale
                );
                this.score = result.score;
                this.combo = result.comboCount;
                this.nonPerfectStreak = result.nonPerfectStreak;
                this.tileScale = result.currentTileScale;
                this.hits.push(1);
            }
            this.lastJudgement = judgement;
            this.eventCount++;
            return true;
        }

        advance(time, shooterPosition) {
            if (!Number.isFinite(time) || time < this.time) throw new RangeError('Song time cannot go backwards');
            while (this.nextPendingIndex < this.notes.length) {
                const note = this.notes[this.nextPendingIndex];
                if (note.judged) {
                    this.nextPendingIndex++;
                    continue;
                }
                const deadline = this.mode === 'mania' ? note.time + WINDOW : note.time;
                if (this.mode === 'mania' ? deadline >= time : deadline > time) break;
                const eventTime = Math.max(this.hp.time, deadline);
                this.hp.advance(eventTime);
                if (this.hp.hp <= 0) break;
                let judgement = 'miss';
                if (this.mode === 'beat_shooter') {
                    if (typeof shooterPosition !== 'function') throw new TypeError('Shooter target position is required');
                    const target = shooterPosition(note);
                    if (!target) {
                        throw new RangeError('Invalid shooter target');
                    }
                    judgement = shooter.judgeTarget(target.distance, target.maxOffset);
                }
                this.apply(note, judgement, eventTime);
                this.nextPendingIndex++;
                if (note.kind === 'dash_end' && this.mode === 'mania' && this.held[note.lane] === note.id) {
                    this.held[note.lane] = null;
                }
            }
            this.hp.advance(time);
            this.time = time;
            return this.hp.hp;
        }

        press(lane, time) {
            if (this.mode !== 'mania' || !Number.isInteger(lane) || lane < 0 || lane > 3) {
                throw new RangeError('Invalid Piano lane');
            }
            this.advance(time);
            if (this.hp.hp <= 0 || this.held[lane] !== null) return false;
            const note = this.notes
                .filter(item => !item.judged && item.lane === lane && item.kind !== 'dash_end' &&
                    Math.abs(item.time - time) <= WINDOW + 1e-9)
                .sort((a, b) => Math.abs(a.time - time) - Math.abs(b.time - time))[0];
            if (!note) return false;
            this.apply(note, timingJudgement(time - note.time), time);
            if (note.kind === 'dash_start') this.held[lane] = note.id;
            return true;
        }

        release(lane, time) {
            if (this.mode !== 'mania' || !Number.isInteger(lane) || lane < 0 || lane > 3) {
                throw new RangeError('Invalid Piano lane');
            }
            this.advance(time);
            const id = this.held[lane];
            if (id === null || this.hp.hp <= 0) return false;
            this.held[lane] = null;
            const note = this.notes.find(item => item.id === id && item.kind === 'dash_end');
            if (!note || note.judged) return false;
            this.apply(note, timingJudgement(time - note.time), time);
            return true;
        }
    }

    const api = Object.freeze({ RhythmSession, timingJudgement });
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    if (root) root.RhythmSession = api;
})(typeof window !== 'undefined' ? window : null);
