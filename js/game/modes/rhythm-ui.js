(function (root) {
    'use strict';

    function create(options) {
        const { session, audio, isPlaying, onChange, onFinish, getTarget } = options;
        const overlay = document.createElement('div');
        overlay.className = 'rhythm-mode-overlay';
        const canvas = document.createElement('canvas');
        canvas.className = 'rhythm-mode-canvas';
        canvas.setAttribute('aria-label', session.mode === 'mania' ? 'Beat Piano' : 'Beat Shooter');
        const health = document.createElement('div');
        health.className = 'rhythm-health';
        health.innerHTML = '<div class="rhythm-health-fill"></div><span class="rhythm-health-label"></span>';
        const judgement = document.createElement('div');
        judgement.className = 'rhythm-judgement';
        overlay.append(canvas, health, judgement);
        document.body.appendChild(overlay);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
            overlay.remove();
            throw new Error('Unable to create rhythm mode canvas');
        }

        const fill = health.querySelector('.rhythm-health-fill');
        const label = health.querySelector('.rhythm-health-label');
        const keys = root.KeybindSettings ? root.KeybindSettings.get() : ['KeyD', 'KeyF', 'KeyJ', 'KeyK'];
        const pressed = new Set();
        const pointers = new Map();
        const pendingReleases = new Set();
        const starts = new Map();
        const holds = [];
        for (const note of session.notes) {
            if (note.kind === 'dash_start') starts.set(note.id, note);
            else if (note.kind === 'dash_end') holds.push([starts.get(note.id), note]);
        }
        let lastEvent = 0;
        let finished = false;
        let lastTime = 0;
        const positions = [{ time: 0, x: session.mode === 'beat_shooter' ? options.getPlayerX() : 0 }];

        function songTime() {
            return Math.max(lastTime, session.time, audio.currentTime || 0);
        }

        function changed() {
            onChange(session);
            if (session.eventCount !== lastEvent) {
                lastEvent = session.eventCount;
                judgement.textContent = session.lastJudgement.toUpperCase();
                if (session.lastJudgement === 'miss' && session.lastHpChange <= -10) {
                    health.classList.remove('rhythm-health-shake');
                    void health.offsetWidth;
                    health.classList.add('rhythm-health-shake');
                }
            }
            fill.style.width = `${Math.max(0, session.hp.hp / 2)}%`;
            fill.classList.toggle('rhythm-health-low', session.hp.hp < 60);
            label.textContent = `${Math.ceil(session.hp.hp)} / 200 HP`;
        }

        function checkFail() {
            if (!finished && session.hp.hp <= 0) {
                finished = true;
                onFinish(false, session);
                return true;
            }
            return false;
        }

        function press(lane) {
            if (!isPlaying() || finished) return;
            flushReleases();
            session.press(lane, songTime());
            changed();
            checkFail();
        }

        function release(lane) {
            if (finished) return;
            if (!isPlaying()) {
                pendingReleases.add(lane);
                return;
            }
            session.release(lane, songTime());
            changed();
            checkFail();
        }

        function flushReleases() {
            for (const lane of pendingReleases) {
                session.release(lane, songTime());
            }
            pendingReleases.clear();
        }

        function keydown(event) {
            if (session.mode !== 'mania') return;
            const lane = keys.indexOf(event.code);
            if (lane < 0 || !isPlaying()) return;
            event.preventDefault();
            if (event.repeat || pressed.has(lane)) return;
            pressed.add(lane);
            press(lane);
        }

        function keyup(event) {
            if (session.mode !== 'mania') return;
            const lane = keys.indexOf(event.code);
            if (lane < 0 || !pressed.has(lane)) return;
            pressed.delete(lane);
            release(lane);
        }

        function pointerdown(event) {
            if (session.mode !== 'mania' || !isPlaying()) return;
            const rect = canvas.getBoundingClientRect();
            const left = rect.width * 0.1;
            const width = rect.width * 0.8;
            if (event.clientY - rect.top < rect.height * 0.42 ||
                event.clientX - rect.left < left || event.clientX - rect.left >= left + width) return;
            event.preventDefault();
            event.stopPropagation();
            const lane = Math.floor((event.clientX - rect.left - left) / (width / 4));
            if (pressed.has(lane)) return;
            pressed.add(lane);
            pointers.set(event.pointerId, lane);
            canvas.setPointerCapture(event.pointerId);
            press(lane);
        }

        function pointerup(event) {
            if (!pointers.has(event.pointerId)) return;
            event.preventDefault();
            event.stopPropagation();
            const lane = pointers.get(event.pointerId);
            pointers.delete(event.pointerId);
            pressed.delete(lane);
            release(lane);
        }

        function recordPosition() {
            if (session.mode === 'beat_shooter' && isPlaying() && !finished) {
                positions.push({ time: songTime(), x: options.getPlayerX() });
            }
        }

        function positionAt(time) {
            let low = 0;
            let high = positions.length;
            while (low < high) {
                const mid = Math.floor((low + high) / 2);
                if (positions[mid].time <= time) low = mid + 1;
                else high = mid;
            }
            return positions[Math.max(0, low - 1)].x;
        }

        root.addEventListener('keydown', keydown);
        root.addEventListener('keyup', keyup);
        root.addEventListener('mousedown', recordPosition);
        root.addEventListener('mousemove', recordPosition);
        root.addEventListener('touchstart', recordPosition, { passive: true });
        root.addEventListener('touchmove', recordPosition, { passive: true });
        canvas.addEventListener('pointerdown', pointerdown);
        canvas.addEventListener('pointerup', pointerup);
        canvas.addEventListener('pointercancel', pointerup);

        function draw(time) {
            const width = canvas.clientWidth;
            const height = canvas.clientHeight;
            const ratio = Math.min(root.devicePixelRatio || 1, 2);
            if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
                canvas.width = Math.round(width * ratio);
                canvas.height = Math.round(height * ratio);
            }
            ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
            ctx.fillStyle = '#050b19';
            ctx.fillRect(0, 0, width, height);
            const hitY = height * 0.82;
            const left = width * 0.1;
            const playWidth = width * 0.8;
            if (session.mode === 'mania') {
                const laneWidth = playWidth / 4;
                for (let lane = 0; lane < 4; lane++) {
                    ctx.fillStyle = pressed.has(lane) ? '#14334b' : (lane % 2 ? '#0c182b' : '#101e32');
                    ctx.fillRect(left + lane * laneWidth, height * 0.25, laneWidth - 2, height * 0.7);
                    ctx.fillStyle = '#8edcf4';
                    ctx.font = 'bold 20px sans-serif';
                    ctx.textAlign = 'center';
                    ctx.fillText(keys[lane].replace(/^(Key|Digit)/, ''), left + (lane + 0.5) * laneWidth, height * 0.93);
                }
                ctx.fillStyle = '#e7fbff';
                ctx.fillRect(left, hitY, playWidth, 3);
                for (const [start, end] of holds) {
                    if (end.judged || end.time < time - 0.18 || start.time > time + 2) continue;
                    const startY = hitY - (Math.max(start.time, time) - time) * height * 0.27;
                    const endY = hitY - (end.time - time) * height * 0.27;
                    ctx.fillStyle = '#07546d';
                    ctx.fillRect(left + start.lane * laneWidth + laneWidth * 0.35,
                        endY, laneWidth * 0.3, startY - endY);
                }
                for (let i = session.nextPendingIndex; i < session.notes.length; i++) {
                    const note = session.notes[i];
                    if (note.time > time + 2) break;
                    if (note.judged || note.time < time - 0.18) continue;
                    const y = hitY - (note.time - time) * height * 0.27;
                    ctx.fillStyle = note.kind === 'dash_end' ? '#fbbf24' : '#22d3ee';
                    ctx.fillRect(left + note.lane * laneWidth + 4, y - 6, laneWidth - 10, 12);
                }
            } else {
                ctx.strokeStyle = '#164e63';
                ctx.strokeRect(left, height * 0.25, playWidth, height * 0.65);
                for (let i = session.nextPendingIndex; i < session.notes.length; i++) {
                    const note = session.notes[i];
                    if (note.time > time + 2) break;
                    if (note.judged || note.time < time) continue;
                    const target = getTarget(note);
                    const x = left + (target.x + 6.75) / 13.5 * playWidth;
                    const y = hitY - (note.time - time) * height * 0.27;
                    ctx.beginPath();
                    ctx.arc(x, y, Math.max(8, target.maxOffset / 13.5 * playWidth), 0, Math.PI * 2);
                    ctx.strokeStyle = '#22d3ee';
                    ctx.lineWidth = 3;
                    ctx.stroke();
                    ctx.beginPath();
                    ctx.arc(x, y, Math.max(3, 0.6 / 13.5 * playWidth), 0, Math.PI * 2);
                    ctx.fillStyle = '#fbbf24';
                    ctx.fill();
                }
                const x = left + (options.getPlayerX() + 6.75) / 13.5 * playWidth;
                ctx.fillStyle = '#f472b6';
                ctx.fillRect(x - 3, hitY - 18, 6, 36);
            }
        }

        function update() {
            if (finished) return;
            if (isPlaying() && (!audio.paused || audio.ended)) {
                flushReleases();
                let time = songTime();
                if (audio.ended) {
                    time += 0.181;
                }
                session.advance(time, session.mode === 'beat_shooter' ? note => {
                    const target = getTarget(note);
                    return { distance: Math.abs(positionAt(note.time) - target.x), maxOffset: target.maxOffset };
                } : undefined);
                lastTime = time;
                if (session.mode === 'beat_shooter') {
                    const next = session.notes[session.nextPendingIndex];
                    const before = next ? next.time : time;
                    while (positions.length > 1 && positions[1].time <= before) positions.shift();
                }
                changed();
                if (checkFail()) return;
                if (audio.ended) {
                    finished = true;
                    onFinish(true, session);
                    return;
                }
            }
            draw(lastTime);
        }

        function destroy() {
            root.removeEventListener('keydown', keydown);
            root.removeEventListener('keyup', keyup);
            root.removeEventListener('mousedown', recordPosition);
            root.removeEventListener('mousemove', recordPosition);
            root.removeEventListener('touchstart', recordPosition);
            root.removeEventListener('touchmove', recordPosition);
            overlay.remove();
        }

        try {
            changed();
            draw(0);
        } catch (error) {
            destroy();
            throw error;
        }
        return { update, destroy };
    }

    root.RhythmModeUI = Object.freeze({ create });
})(window);
