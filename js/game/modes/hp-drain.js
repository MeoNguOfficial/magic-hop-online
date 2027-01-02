// Shared HP rules for Mania and Beat Shooter. Times are in song seconds.
(function (root) {
    'use strict';

    const MAX_HP = 200;
    const HEAL_LIMIT = 20;
    const BREAK_SECONDS = 1.5;
    const RULES = Object.freeze({
        mania: Object.freeze({
            easy:   [1, 2, 1, 0, 2, 2, 20],
            normal: [2, 4, 2, 0, 4, 3, 30],
            hard:   [3, 6, 3, 0, 6, 4, 40],
            asian:  [4, 8, 4, 0, 8, 5, 50]
        }),
        beat_shooter: Object.freeze({
            easy:   [2, 2, 1, -1, 4, 3, 30],
            normal: [3, 4, 1, -2, 6, 4, 40],
            hard:   [5, 6, 2, -3, 10, 6, 55],
            asian:  [7, 8, 2, -4, 14, 8, 70]
        })
    });

    class HpDrain {
        constructor(mode, difficulty, beatTimes) {
            if (!Object.hasOwn(RULES, mode) || !Object.hasOwn(RULES[mode], difficulty)) {
                throw new RangeError('Unsupported HP mode or difficulty');
            }
            if (!Array.isArray(beatTimes) || beatTimes.some((time, index) =>
                !Number.isFinite(time) || time < 0 || (index > 0 && time < beatTimes[index - 1]))) {
                throw new TypeError('Beat times must be sorted, non-negative song seconds');
            }
            this.mode = mode;
            this.difficulty = difficulty;
            this.rules = RULES[mode][difficulty];
            this.beatTimes = beatTimes.slice();
            this.hp = MAX_HP;
            this.lowestHp = MAX_HP;
            this.missStreak = 0;
            this.maxMissStreak = 0;
            this.deathTime = null;
            this.time = 0;
            this.heals = [];
            this.intervalIndex = 0;
            this.processedBreakIndex = -1;
            this.waitingForHit = false;
            this.breakEnd = 0;
            this.resumeAt = 0;
        }

        advance(time) {
            if (!Number.isFinite(time) || time < this.time) {
                throw new RangeError('Song time must be finite and monotonically increasing');
            }
            if (this.hp > 0) {
                while (this.intervalIndex < this.beatTimes.length - 1) {
                    const start = this.beatTimes[this.intervalIndex];
                    const end = this.beatTimes[this.intervalIndex + 1];
                    if (start >= time) break;
                    if (end - start > BREAK_SECONDS) {
                        if (this.processedBreakIndex !== this.intervalIndex) {
                            this.waitingForHit = true;
                            this.breakEnd = end;
                            this.processedBreakIndex = this.intervalIndex;
                        }
                    } else if (!this.waitingForHit) {
                        const activeStart = Math.max(this.time, start, this.resumeAt);
                        const activeSeconds = Math.max(0, Math.min(time, end) - activeStart);
                        const damage = activeSeconds * this.rules[0];
                        if (damage >= this.hp && damage > 0) {
                            this.deathTime = activeStart + this.hp / this.rules[0];
                            this.hp = 0;
                            break;
                        }
                        this.hp -= damage;
                    }
                    if (end > time) break;
                    this.intervalIndex++;
                }
                this.lowestHp = Math.min(this.lowestHp, this.hp);
            }
            this.time = time;
            return this.hp;
        }

        judge(judgement, time, beatTime = time) {
            if (!['perfect', 'great', 'good', 'miss'].includes(judgement) &&
                !(this.mode === 'beat_shooter' && judgement === 'rim')) {
                throw new RangeError('Unsupported judgement');
            }
            if (!Number.isFinite(beatTime) || beatTime < 0) {
                throw new RangeError('Beat time must be a non-negative number');
            }
            this.advance(time);
            if (this.hp <= 0) return 0;

            let change;
            if (judgement === 'miss') {
                this.missStreak++;
                this.maxMissStreak = Math.max(this.maxMissStreak, this.missStreak);
                change = -Math.min(this.rules[6], this.rules[4] + this.rules[5] * (this.missStreak - 1));
            } else {
                if (this.waitingForHit && beatTime >= this.breakEnd) {
                    this.waitingForHit = false;
                    this.resumeAt = Math.max(time, beatTime);
                }
                if (judgement === 'perfect') {
                    this.missStreak = Math.max(0, this.missStreak - (this.mode === 'mania' ? 2 : 1));
                } else if (judgement === 'great' && this.mode === 'mania') {
                    this.missStreak = Math.max(0, this.missStreak - 1);
                }
                change = judgement === 'rim' ? -1 :
                    this.rules[judgement === 'perfect' ? 1 : judgement === 'great' ? 2 : 3];
            }

            if (change > 0) {
                this.heals = this.heals.filter(heal => heal.time > time - 1);
                const used = this.heals.reduce((sum, heal) => sum + heal.amount, 0);
                change = Math.min(change, HEAL_LIMIT - used, MAX_HP - this.hp);
                if (change > 0) this.heals.push({ time, amount: change });
            }
            const previousHp = this.hp;
            this.hp = Math.max(0, Math.min(MAX_HP, this.hp + change));
            if (this.hp === 0) this.deathTime = time;
            this.lowestHp = Math.min(this.lowestHp, this.hp);
            return this.hp - previousHp;
        }
    }

    const api = Object.freeze({ HpDrain, MAX_HP, HEAL_LIMIT, BREAK_SECONDS });
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    if (root) root.HpDrain = api;
})(typeof window !== 'undefined' ? window : null);
