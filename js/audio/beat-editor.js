const dropZone = document.getElementById("dropZone");
const fileInput = document.getElementById("fileInput");
const audio = document.getElementById("audio");

const playBtn = document.getElementById("playBtn");
const recordBtn = document.getElementById("recordBtn");
const addCurrentBtn = document.getElementById("addCurrentBtn");
const exportBtn = document.getElementById("exportBtn");
const undoBtn = document.getElementById("undoBtn");
const redoBtn = document.getElementById("redoBtn");
const resetBtn = document.getElementById("resetBtn");
const autoGenerateBtn = document.getElementById("autoGenerateBtn");
const saveMemoryBtn = document.getElementById("saveMemoryBtn");

// Toolbar buttons
const toStartBtn = document.getElementById("toStartBtn");
const prevBeatBtn = document.getElementById("prevBeatBtn");
const nextBeatBtn = document.getElementById("nextBeatBtn");
const prevFrameBtn = document.getElementById("prevFrameBtn");
const nextFrameBtn = document.getElementById("nextFrameBtn");
const dashToggleBtn = document.getElementById("dashToggleBtn");
const vortexToggleBtn = document.getElementById("vortexToggleBtn");
const straightToggleBtn = document.getElementById("straightToggleBtn");
const deleteSelectedBtn = document.getElementById("deleteSelectedBtn");
const quickAlignBtn = document.getElementById("quickAlignBtn");

const memoryBtn = document.getElementById("memoryBtn");
const exitBtn = document.getElementById("exitBtn");

const historyModal = document.getElementById("historyModal");
const historyList = document.getElementById("historyList");
const closeHistoryModal = document.getElementById("closeHistoryModal");

const exitModal = document.getElementById("exitModal");
const exitSaveBtn = document.getElementById("exitSaveBtn");
const exitNoSaveBtn = document.getElementById("exitNoSaveBtn");
const exitCancelBtn = document.getElementById("exitCancelBtn");

const output = document.getElementById("output");
const beatCount = document.getElementById("beatCount");
const status = document.getElementById("status");
const timeLabel = document.getElementById("time");
const songName = document.getElementById("songName");
const flashOverlay = document.getElementById("flashOverlay");

const formatOneLineBtn = document.getElementById("formatOneLine");
const formatBeautifyBtn = document.getElementById("formatBeautify");
const importBtn = document.getElementById("importBtn");
let exportMode = "oneline";

const timelinePanel = document.getElementById("timelinePanel");
const timelineViewport = document.getElementById("timelineViewport");
const timelineContainer = document.getElementById("timelineContainer");
const timelinePlayhead = document.getElementById("timelinePlayhead");
const timelineBeats = document.getElementById("timelineBeats");
const durationInfo = document.getElementById("durationInfo");
const timelineRuler = document.getElementById("timelineRuler");

const zoomSlider = document.getElementById("zoomSlider");
const zoomOutBtn = document.getElementById("zoomOutBtn");
const zoomInBtn = document.getElementById("zoomInBtn");
const zoomLabel = document.getElementById("zoomLabel");

const speedSlider = document.getElementById("speedSlider");
const speedOutBtn = document.getElementById("speedOutBtn");
const speedInBtn = document.getElementById("speedInBtn");
const speedLabel = document.getElementById("speedLabel");
const pitchToggleBtn = document.getElementById("pitchToggleBtn");
let playbackRate = 1.0;
let preservedPitch = true; // Mặc định bật (giữ nguyên cao độ)

const countdownOverlay = document.getElementById("countdownOverlay");
const countdownNumber = document.getElementById("countdownNumber");

const confirmModal = document.getElementById("confirmModal");
const confirmResetBtn = document.getElementById("confirmReset");
const cancelResetBtn = document.getElementById("cancelReset");

const alertModal = document.getElementById("alertModal");
const alertMessage = document.getElementById("alertMessage");
const alertTitle = document.getElementById("alertTitle");
const closeAlertBtn = document.getElementById("closeAlert");

const groupActionModal = document.getElementById("groupActionModal");
const groupActionSummary = document.getElementById("groupActionSummary");
const subdividePartsInput = document.getElementById("subdivideParts");
const shiftOffsetInput = document.getElementById("shiftOffset");
const btnGroupAlign = document.getElementById("btnGroupAlign");
const btnGroupShift = document.getElementById("btnGroupShift");
const closeGroupModal = document.getElementById("closeGroupModal");

const selectionIndicator = document.getElementById("selectionIndicator");
const selectionLabel = document.getElementById("selectionLabel");

const customContextMenu = document.getElementById("customContextMenu");
const ctxUndo = document.getElementById("ctxUndo");
const ctxRedo = document.getElementById("ctxRedo");
const ctxCopy = document.getElementById("ctxCopy");
const ctxPaste = document.getElementById("ctxPaste");
const ctxDelete = document.getElementById("ctxDelete");
const ctxGroupAlign = document.getElementById("ctxGroupAlign");
const ctxGroupShift = document.getElementById("ctxGroupShift");
const ctxSelectAll = document.getElementById("ctxSelectAll");
const ctxClearSelection = document.getElementById("ctxClearSelection");
const ctxAddBeatHere = document.getElementById("ctxAddBeatHere");
const ctxToggleDash = document.getElementById("ctxToggleDash");
const ctxToggleVortex = document.getElementById("ctxToggleVortex");
const ctxToggleStraight = document.getElementById("ctxToggleStraight");

// --- HELPER FUNCTIONS CHO DASH TILE [start, end], VORTEX TILE [x] & FORCE STRAIGHT GROUP "<a,b,c,...>" ---
function parseStraightGroup(b) {
    if (window.BeatmapFormat && typeof window.BeatmapFormat.parseForceStraightGroup === "function") {
        return window.BeatmapFormat.parseForceStraightGroup(b);
    }
    return null;
}

function isStraightGroupBeat(b) {
    return parseStraightGroup(b) !== null;
}

function formatStraightGroup(items) {
    if (window.BeatmapFormat && typeof window.BeatmapFormat.formatForceStraightGroup === "function") {
        return window.BeatmapFormat.formatForceStraightGroup(items);
    }
    return "<" + items.map(v => Array.isArray(v) ? JSON.stringify(v) : String(v)).join(",") + ">";
}

function getBeatStartTime(b) {
    if (window.BeatmapFormat && typeof window.BeatmapFormat.getBeatStartTime === "function") {
        return window.BeatmapFormat.getBeatStartTime(b);
    }
    return Array.isArray(b) ? b[0] : b;
}

function getBeatEndTime(b) {
    if (window.BeatmapFormat && typeof window.BeatmapFormat.getBeatEndTime === "function") {
        return window.BeatmapFormat.getBeatEndTime(b);
    }
    return Array.isArray(b) ? (b.length >= 2 ? b[1] : b[0]) : b;
}

function isDashBeat(b) {
    return Array.isArray(b) && b.length >= 2;
}

function isVortexBeat(b) {
    return Array.isArray(b) && b.length === 1 && typeof b[0] === 'number' && !isNaN(b[0]);
}

function sortBeatsArray(arr) {
    return arr.sort((a, b) => getBeatStartTime(a) - getBeatStartTime(b));
}

// Giao diện chuyển đổi Mode AI và BPM
const autoModelSelect = document.getElementById("autoModelSelect");
const aiParamsGroup = document.getElementById("aiParamsGroup");
const bpmParamsGroup = document.getElementById("bpmParamsGroup");

autoModelSelect.addEventListener("change", (e) => {
    if (e.target.value === "model_v5") {
        aiParamsGroup.style.display = "none";
        bpmParamsGroup.style.display = "grid";
    } else {
        aiParamsGroup.style.display = "grid";
        bpmParamsGroup.style.display = "none";
    }
});

let beats = [];
let recording = false;
let isCountingDown = false;
let currentFile = null;
let currentArrayBuffer = null;
let zoomLevel = 1;
let currentProjectName = "Unknown Song";

let selectedBeatsIndices = new Set();
let clipboardBeats = [];
let lastTargetTimeForContext = 0;

let draggedMarker = null;
let isDragging = false;
let dragStartClientX = 0;
let dragInitialBeatsTime = [];

const dragSelectBox = document.getElementById("dragSelectBox");
let isDragSelecting = false;
let dragSelectStart = { x: 0, y: 0 };

const audioCtx = new (window.AudioContext || window.webkitAudioContext)();

function playTickSound(frequency = 800, duration = 0.05) {
    if (audioCtx.state === 'suspended') {
        audioCtx.resume();
    }
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.connect(gain);
    gain.connect(audioCtx.destination);

    osc.frequency.setValueAtTime(frequency, audioCtx.currentTime);
    gain.gain.setValueAtTime(0.12, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + duration);

    osc.start();
    osc.stop(audioCtx.currentTime + duration);
}

function showNotification(msg, title = "Thông báo", isError = false) {
    alertTitle.textContent = title;
    alertTitle.style.color = isError ? "var(--danger)" : "var(--warning)";
    alertMessage.textContent = msg;
    alertModal.classList.add("active");
}

closeAlertBtn.onclick = () => alertModal.classList.remove("active");

function formatMinutesSeconds(t) {
    if (isNaN(t)) return "00:00";
    const min = Math.floor(t / 60);
    const sec = Math.floor(t % 60);
    return `${String(min).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
}

function setPlayBtnState(isPlaying) {
    if (!playBtn) return;
    if (isPlaying) {
        playBtn.innerHTML = '<span class="tb-play-icon">⏸</span>';
        playBtn.classList.add("is-playing");
    } else {
        playBtn.innerHTML = '<span class="tb-play-icon">▶</span>';
        playBtn.classList.remove("is-playing");
    }
}

function togglePlayPause() {
    if (!audio.src) return;
    if (audio.paused) {
        audio.play();
        setPlayBtnState(true);
    } else {
        audio.pause();
        setPlayBtnState(false);
    }
}

function playFromStart() {
    if (!audio.src) return;
    audio.currentTime = 0;
    if (audio.paused) {
        audio.play();
        setPlayBtnState(true);
    }
}

function stepFrame(delta) {
    if (!audio.src) return;
    const newTime = Math.max(0, Math.min(audio.duration || 0, audio.currentTime + delta));
    audio.currentTime = Number(newTime.toFixed(3));
    playTickSound(700, 0.03);
}

function jumpPrevBeat() {
    if (!audio.src || beats.length === 0) return;
    const curTime = audio.currentTime;
    const tolerance = 0.05;
    let target = null;
    for (let i = beats.length - 1; i >= 0; i--) {
        const t = getBeatStartTime(beats[i]);
        if (t < curTime - tolerance) {
            target = t;
            break;
        }
    }
    if (target !== null) {
        audio.currentTime = Math.max(0, target);
        playTickSound(900, 0.04);
    } else {
        audio.currentTime = 0;
    }
}

function jumpNextBeat() {
    if (!audio.src || beats.length === 0) return;
    const curTime = audio.currentTime;
    const tolerance = 0.05;
    let target = null;
    for (let i = 0; i < beats.length; i++) {
        const t = getBeatStartTime(beats[i]);
        if (t > curTime + tolerance) {
            target = t;
            break;
        }
    }
    if (target !== null) {
        audio.currentTime = Math.min(audio.duration || target, target);
        playTickSound(900, 0.04);
    }
}

function deleteSelectedBeats() {
    if (selectedBeatsIndices.size === 0) return;
    pushHistory();
    Array.from(selectedBeatsIndices).sort((a, b) => b - a).forEach((index) => {
        beats.splice(index, 1);
    });
    clearSelection();
    updateBeatList();
    playTickSound(400, 0.1);
}

function updateTime() {
    if (!isCountingDown) {
        const t = audio.currentTime;
        const min = Math.floor(t / 60);
        const sec = Math.floor(t % 60);
        const ms = Math.floor((t % 1) * 1000);

        if (!isDragging) {
            timeLabel.textContent =
                `${String(min).padStart(2, "0")}:` +
                `${String(sec).padStart(2, "0")}.` +
                `${String(ms).padStart(3, "0")}`;
        }

        const duration = audio.duration || 1;
        const percent = (t / duration) * 100;
        timelinePlayhead.style.left = `${Math.min(100, Math.max(0, percent))}%`;

        if (!audio.paused && !isDragging && !isDragSelecting) {
            const viewWidth = timelineViewport.clientWidth;
            const scrollLeft = timelineViewport.scrollLeft;
            const playheadPos = (percent / 100) * timelineContainer.clientWidth;

            if (playheadPos > scrollLeft + viewWidth - 80 || playheadPos < scrollLeft + 20) {
                timelineViewport.scrollLeft = playheadPos - 50;
            }
        }

        durationInfo.textContent = `${formatMinutesSeconds(t)} / ${formatMinutesSeconds(audio.duration)}`;
        checkAndHighlightBeats(t);
    }
    requestAnimationFrame(updateTime);
}

requestAnimationFrame(updateTime);

function checkAndHighlightBeats(currentTime) {
    const tolerance = 0.12;
    const markers = timelineBeats.querySelectorAll(".timeline-beat-marker");
    let hasBeatActive = false;

    markers.forEach(marker => {
        const startTime = parseFloat(marker.dataset.time);
        const isRange = marker.dataset.isDash === "true" || marker.dataset.isStraight === "true";
        const endTime = isRange ? parseFloat(marker.dataset.endTime) : startTime;
        if (currentTime >= startTime && currentTime <= endTime + tolerance) {
            if (!marker.classList.contains("active-beat")) {
                marker.classList.add("active-beat");
                hasBeatActive = true;
            }
        } else {
            marker.classList.remove("active-beat");
        }
    });

    if (hasBeatActive && !recording && !audio.paused) {
        triggerVisualFlash();
    }
}

function loadFile(file) {
    currentFile = file;
    currentProjectName = file.name;
    const url = URL.createObjectURL(file);
    audio.src = url;
    songName.innerHTML = `🎵 <strong>${currentProjectName}</strong> <span style="font-size: 0.8em; cursor: pointer;" title="Đổi tên bản lưu">✏️</span>`;

    playBtn.disabled = false;
    recordBtn.disabled = false;
    addCurrentBtn.disabled = false;
    exportBtn.disabled = false;
    resetBtn.disabled = false;
    autoGenerateBtn.disabled = false;
    if (saveMemoryBtn) saveMemoryBtn.disabled = false;
    if (toStartBtn) toStartBtn.disabled = false;
    if (prevBeatBtn) prevBeatBtn.disabled = false;
    if (nextBeatBtn) nextBeatBtn.disabled = false;
    if (prevFrameBtn) prevFrameBtn.disabled = false;
    if (nextFrameBtn) nextFrameBtn.disabled = false;

    status.textContent = "Sẵn sàng";
    status.className = "";

    const reader = new FileReader();
    reader.onload = function (e) {
        currentArrayBuffer = e.target.result;
    };
    reader.readAsArrayBuffer(file);

    audio.addEventListener("loadedmetadata", () => {
        durationInfo.textContent = `00:00 / ${formatMinutesSeconds(audio.duration)}`;
        applyZoom();
        applyPlaybackRate();
    }, { once: true });

    if (typeof saveCurrentStateToTab === "function") {
        saveCurrentStateToTab();
        renderTabs();
    }
}

async function loadFromAdmin() {
    const dataStr = localStorage.getItem('beatEditor_import_request');
    if (!dataStr) return;

    try {
        const data = JSON.parse(dataStr);
        localStorage.removeItem('beatEditor_import_request'); // Clear after reading

        if (!data.audioUrl) {
            showNotification("Dữ liệu từ Admin không chứa link nhạc.", "Lỗi tải nhạc", true);
            return;
        }

        audio.src = data.audioUrl;
        currentProjectName = data.title || "Unknown";
        songName.innerHTML = `🎵 <strong>${currentProjectName}</strong> (Từ Admin) <span style="font-size: 0.8em; cursor: pointer;" title="Đổi tên bản lưu">✏️</span>`;
        currentFile = { name: currentProjectName };

        playBtn.disabled = false;
        recordBtn.disabled = false;
        addCurrentBtn.disabled = false;
        exportBtn.disabled = false;
        resetBtn.disabled = false;
        if (saveMemoryBtn) saveMemoryBtn.disabled = false;
        if (toStartBtn) toStartBtn.disabled = false;
        if (prevBeatBtn) prevBeatBtn.disabled = false;
        if (nextBeatBtn) nextBeatBtn.disabled = false;
        if (prevFrameBtn) prevFrameBtn.disabled = false;
        if (nextFrameBtn) nextFrameBtn.disabled = false;
        autoGenerateBtn.disabled = true; // Disable AI until buffer is loaded

        status.textContent = "Đang tải dữ liệu âm thanh...";
        status.className = "";

        // Load beats
        if (Array.isArray(data.beats)) {
            beats = (window.BeatmapFormat && typeof window.BeatmapFormat.normalizeBeatsArray === "function")
                ? window.BeatmapFormat.normalizeBeatsArray(data.beats, false)
                : [...data.beats];
            updateBeatList();
        }

        audio.addEventListener("loadedmetadata", () => {
            durationInfo.textContent = `00:00 / ${formatMinutesSeconds(audio.duration)}`;
            renderTimelineRuler();
            renderTimelineMarkers();
            applyZoom();
            applyPlaybackRate();
        }, { once: true });

        // Try fetching array buffer for AI
        try {
            const response = await fetch(data.audioUrl);
            const buffer = await response.arrayBuffer();
            currentArrayBuffer = buffer;
            autoGenerateBtn.disabled = false;
            status.textContent = "Sẵn sàng (Đã tải ArrayBuffer từ Admin)";
        } catch (e) {
            console.error("Lỗi lấy array buffer:", e);
            status.textContent = "Không thể tải dữ liệu dạng mảng (AI sẽ bị tắt)";
            status.className = "text-danger";
        }

    } catch (e) {
        console.error("Lỗi phân tích dữ liệu import từ admin:", e);
        showNotification("Dữ liệu truyền từ Admin bị lỗi.", "Lỗi phân tích", true);
    }
}
window.addEventListener('DOMContentLoaded', loadFromAdmin);


dropZone.addEventListener("click", () => fileInput.click());

fileInput.addEventListener("change", e => {
    if (e.target.files[0]) loadFile(e.target.files[0]);
});

dropZone.addEventListener("dragover", e => { e.preventDefault(); dropZone.classList.add("drag"); });
dropZone.addEventListener("dragleave", () => dropZone.classList.remove("drag"));
dropZone.addEventListener("drop", e => {
    e.preventDefault();
    dropZone.classList.remove("drag");
    if (e.dataTransfer.files[0]) loadFile(e.dataTransfer.files[0]);
});

playBtn.onclick = () => togglePlayPause();

speedSlider.addEventListener("input", (e) => { playbackRate = parseFloat(e.target.value); applyPlaybackRate(); });
speedOutBtn.onclick = () => { if (playbackRate > 0.25) { playbackRate = Math.max(0.25, parseFloat((playbackRate - 0.05).toFixed(2))); speedSlider.value = playbackRate; applyPlaybackRate(); } };
speedInBtn.onclick = () => { if (playbackRate < 2.0) { playbackRate = Math.min(2.0, parseFloat((playbackRate + 0.05).toFixed(2))); speedSlider.value = playbackRate; applyPlaybackRate(); } };

pitchToggleBtn.onclick = () => {
    preservedPitch = !preservedPitch;
    pitchToggleBtn.classList.toggle("active", preservedPitch);
    pitchToggleBtn.title = preservedPitch
        ? "Bật/tắt giữ nguyên cao độ giọng (Preserved Pitch). Khi BẬT: tốc độ thay đổi nhưng giọng không bị biến dạng."
        : "Bật/tắt giữ nguyên cao độ giọng (Preserved Pitch). Khi TẮT: cao độ giọng sẽ thay đổi theo tốc độ (hiệu ứng giọng chipmunk/robot).";
    applyPlaybackRate();
};

function applyPlaybackRate() {
    speedLabel.innerHTML = `<span class="tb-text">Tốc độ: </span>${playbackRate.toFixed(2)}x`;
    audio.playbackRate = playbackRate;
    // preservesPitch được hỗ trợ bởi hầu hết trình duyệt hiện đại (Chrome, Firefox, Safari)
    if (typeof audio.preservesPitch !== "undefined") {
        audio.preservesPitch = preservedPitch;
    } else if (typeof audio.mozPreservesPitch !== "undefined") {
        audio.mozPreservesPitch = preservedPitch; // Firefox cũ
    }
}

zoomSlider.addEventListener("input", (e) => { zoomLevel = parseFloat(e.target.value); applyZoom(); });
zoomOutBtn.onclick = () => { if (zoomLevel > 1) { zoomLevel = Math.max(1, zoomLevel - 1); zoomSlider.value = zoomLevel; applyZoom(); } };
zoomInBtn.onclick = () => { if (zoomLevel < 30) { zoomLevel = Math.min(30, zoomLevel + 1); zoomSlider.value = zoomLevel; applyZoom(); } };

timelineViewport.addEventListener("wheel", (e) => {
    if (e.ctrlKey) {
        e.preventDefault();
        const zoomStep = 0.5;
        let newZoom = zoomLevel;
        if (e.deltaY < 0) newZoom = Math.min(30, zoomLevel + zoomStep);
        else newZoom = Math.max(1, zoomLevel - zoomStep);

        if (newZoom !== zoomLevel) {
            const rect = timelineContainer.getBoundingClientRect();
            const mouseXRel = e.clientX - rect.left;
            const percentX = mouseXRel / rect.width;
            zoomLevel = newZoom;
            zoomSlider.value = zoomLevel;
            applyZoom();
            const newRect = timelineContainer.getBoundingClientRect();
            const newMouseXRel = percentX * newRect.width;
            timelineViewport.scrollLeft = newMouseXRel - (e.clientX - timelineViewport.getBoundingClientRect().left);
        }
    }
}, { passive: false });

function applyZoom() {
    zoomLabel.innerHTML = `<span class="tb-text">Zoom: </span>${zoomLevel}x`;
    timelineContainer.style.width = `${zoomLevel * 100}%`;
    renderRuler();
    renderTimelineMarkers();
}

function renderRuler() {
    timelineRuler.innerHTML = "";
    const duration = audio.duration;
    if (!duration || isNaN(duration)) return;

    let step = 5;
    if (zoomLevel > 3) step = 2;
    if (zoomLevel > 7) step = 1;
    if (zoomLevel > 11) step = 0.5;
    if (zoomLevel > 18) step = 0.25;
    if (zoomLevel > 24) step = 0.1;

    for (let t = 0; t < duration; t += step) {
        const percent = (t / duration) * 100;
        const mark = document.createElement("div");
        mark.className = "ruler-mark";
        mark.style.left = `${percent}%`;
        mark.textContent = step < 1 ? `${t.toFixed(2)}s` : `${Math.floor(t)}s`;
        timelineRuler.appendChild(mark);
    }
}

function clearSelection() {
    selectedBeatsIndices.clear();
    updateSelectionIndicator();
}

function updateSelectionIndicator() {
    if (selectedBeatsIndices.size > 0) {
        selectionIndicator.style.display = "flex";
        selectionLabel.textContent = `Đã chọn: ${selectedBeatsIndices.size}`;
    } else {
        selectionIndicator.style.display = "none";
    }

    if (deleteSelectedBtn) {
        deleteSelectedBtn.disabled = (selectedBeatsIndices.size === 0);
    }
    if (quickAlignBtn) {
        quickAlignBtn.disabled = (selectedBeatsIndices.size < 2);
    }
    if (dashToggleBtn) {
        if (selectedBeatsIndices.size === 1) {
            const idx = Array.from(selectedBeatsIndices)[0];
            const isDash = isDashBeat(beats[idx]);
            dashToggleBtn.disabled = !isDash;
            dashToggleBtn.title = isDash ? "Tách Gạch Lướt thành 2 mốc đơn (D)" : "Chọn 2 mốc nhịp để gộp thành Gạch Lướt (D)";
        } else if (selectedBeatsIndices.size === 2) {
            dashToggleBtn.disabled = false;
            dashToggleBtn.title = "Gộp 2 mốc nhịp đã chọn thành Gạch Lướt (D)";
        } else {
            dashToggleBtn.disabled = true;
            dashToggleBtn.title = "Chọn 2 mốc nhịp để gộp thành Gạch Lướt (D)";
        }
    }

    if (vortexToggleBtn) {
        const nonGroupIndices = Array.from(selectedBeatsIndices).filter(idx => !isDashBeat(beats[idx]) && !isStraightGroupBeat(beats[idx]));
        vortexToggleBtn.disabled = (nonGroupIndices.length === 0);
        if (nonGroupIndices.length > 0) {
            const allVortex = nonGroupIndices.every(idx => isVortexBeat(beats[idx]));
            vortexToggleBtn.title = allVortex ? "Chuyển thành Gạch Thường (V)" : "Chuyển thành Gạch Xoáy [x] (V)";
        } else {
            vortexToggleBtn.title = "Chọn mốc nhịp để chuyển Gạch Xoáy (V)";
        }
    }

    if (straightToggleBtn) {
        if (selectedBeatsIndices.size === 1) {
            const idx = Array.from(selectedBeatsIndices)[0];
            const isGroup = isStraightGroupBeat(beats[idx]);
            straightToggleBtn.disabled = !isGroup;
            straightToggleBtn.title = isGroup
                ? "Tách Group Thẳng Hàng <a,b,c,...> thành các nhịp riêng (S)"
                : "Chọn >= 2 nhịp để gộp Group Thẳng Hàng (S)";
        } else if (selectedBeatsIndices.size >= 2) {
            straightToggleBtn.disabled = false;
            straightToggleBtn.title = "Gộp các nhịp đã chọn thành Group Thẳng Hàng <a,b,c,...> (S)";
        } else {
            straightToggleBtn.disabled = true;
            straightToggleBtn.title = "Chọn >= 2 nhịp để tạo Group Thẳng Hàng (S)";
        }
    }

    const markers = timelineBeats.querySelectorAll(".timeline-beat-marker");
    markers.forEach((marker) => {
        const index = parseInt(marker.dataset.index);
        if (selectedBeatsIndices.has(index)) marker.classList.add("selected-beat");
        else marker.classList.remove("selected-beat");
    });
}

timelineContainer.addEventListener("mousedown", (e) => {
    if (!audio.src) return;
    if (e.button === 0) hideContextMenu();

    if (e.target === timelineContainer || e.target === timelineRuler) {
        if (!e.shiftKey && !e.ctrlKey) clearSelection();
        isDragSelecting = true;
        const rect = timelineContainer.getBoundingClientRect();
        dragSelectStart.x = e.clientX - rect.left;
        dragSelectStart.y = e.clientY - rect.top;

        dragSelectBox.style.left = `${dragSelectStart.x}px`;
        dragSelectBox.style.top = `${dragSelectStart.y}px`;
        dragSelectBox.style.width = `0px`;
        dragSelectBox.style.height = `0px`;
        dragSelectBox.style.display = "block";
    }
});

document.addEventListener("mousemove", (e) => {
    if (isDragSelecting) {
        const rect = timelineContainer.getBoundingClientRect();
        let currentX = Math.max(0, Math.min(rect.width, e.clientX - rect.left));
        let currentY = Math.max(0, Math.min(rect.height, e.clientY - rect.top));

        const x = Math.min(dragSelectStart.x, currentX);
        const y = Math.min(dragSelectStart.y, currentY);
        const width = Math.abs(dragSelectStart.x - currentX);
        const height = Math.abs(dragSelectStart.y - currentY);

        dragSelectBox.style.left = `${x}px`;
        dragSelectBox.style.top = `${y}px`;
        dragSelectBox.style.width = `${width}px`;
        dragSelectBox.style.height = `${height}px`;

        const duration = audio.duration || 1;
        const markers = timelineBeats.querySelectorAll(".timeline-beat-marker");
        markers.forEach((marker) => {
            const index = parseInt(marker.dataset.index);
            const isRange = marker.dataset.isDash === "true" || marker.dataset.isStraight === "true";
            const sTime = parseFloat(marker.dataset.time);
            const eTime = isRange ? parseFloat(marker.dataset.endTime) : sTime;
            const markerLeft = (sTime / duration) * rect.width;
            const markerRight = (eTime / duration) * rect.width;
            if (markerRight >= x && markerLeft <= x + width) selectedBeatsIndices.add(index);
            else if (!e.shiftKey && !e.ctrlKey) selectedBeatsIndices.delete(index);
        });
        updateSelectionIndicator();
    }
});

document.addEventListener("mouseup", (e) => {
    if (isDragSelecting) {
        isDragSelecting = false;
        dragSelectBox.style.display = "none";
        const rect = timelineContainer.getBoundingClientRect();
        const currentX = e.clientX - rect.left;
        const width = Math.abs(dragSelectStart.x - currentX);

        if (width < 3 && (e.target === timelineContainer || e.target === timelineRuler)) {
            const clickX = dragSelectStart.x;
            const percent = clickX / rect.width;
            audio.currentTime = percent * audio.duration;

            if (audio.paused) {
                const t = audio.currentTime;
                const min = Math.floor(t / 60);
                const sec = Math.floor(t % 60);
                const ms = Math.floor((t % 1) * 1000);
                timeLabel.textContent = `${String(min).padStart(2, "0")}:${String(sec).padStart(2, "0")}.${String(ms).padStart(3, "0")}`;
                timelinePlayhead.style.left = `${percent * 100}%`;
            }
        }
    }
});

timelineContainer.addEventListener("dblclick", (e) => {
    if (!audio.src || (e.target !== timelineContainer && e.target !== timelineRuler)) return;
    const rect = timelineContainer.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const t = Number((clickX / rect.width * audio.duration).toFixed(3));

    if (t >= 0 && t <= audio.duration) {
        beats.push(t);
        sortBeatsArray(beats);
        clearSelection();
        updateBeatList();
        playTickSound(1000, 0.05);
    }
});

recordBtn.onclick = () => {
    if (isCountingDown) return;
    audio.pause(); audio.currentTime = 0; setPlayBtnState(false);
    isCountingDown = true;
    countdownOverlay.classList.add("active");

    let count = 3;
    showCountdownValue(count);
    const countdownInterval = setInterval(() => {
        count--;
        if (count > 0) showCountdownValue(count);
        else if (count === 0) showCountdownValue("GHI!");
        else {
            clearInterval(countdownInterval);
            countdownOverlay.classList.remove("active");
            isCountingDown = false;
            startRecording();
        }
    }, 1000);
};

function showCountdownValue(val) {
    countdownNumber.classList.remove("show");
    void countdownNumber.offsetWidth;
    countdownNumber.textContent = val;
    countdownNumber.classList.add("show");
    if (val === "GHI!") playTickSound(1200, 0.15);
    else playTickSound(600, 0.08);
}

function startRecording() {
    if (beats.length > 0) pushHistory();
    beats = [0]; recording = true; clearSelection();
    status.textContent = "🔴 Đang ghi beat... (Nhấn phím F, J, Z hoặc X để thêm nhịp gốc)";
    status.className = "active";
    if (recordBtn) recordBtn.classList.add("is-recording");
    updateBeatList();
    updateUndoRedoUI();
    audio.currentTime = 0; audio.play(); setPlayBtnState(true);
}

addCurrentBtn.onclick = () => {
    if (!audio.src) return;
    const t = Number(audio.currentTime.toFixed(3));
    if (beats.length > 0 && Math.abs(t - getBeatEndTime(beats[beats.length - 1])) < 0.03) return;
    pushHistory();
    beats.push(t); sortBeatsArray(beats);
    updateBeatList(); playTickSound(800, 0.05); triggerVisualFlash();
};

function addBeat() {
    const t = Number(audio.currentTime.toFixed(3));
    if (beats.length > 0 && Math.abs(t - getBeatEndTime(beats[beats.length - 1])) < 0.03) return;
    pushHistory();
    beats.push(t); sortBeatsArray(beats);
    updateBeatList(); playTickSound(800, 0.05); triggerVisualFlash();
}

function triggerVisualFlash() {
    flashOverlay.classList.add("active"); timeLabel.classList.add("flash");
    setTimeout(() => { flashOverlay.classList.remove("active"); timeLabel.classList.remove("flash"); }, 65);
}

// --- HỆ THỐNG LỊCH SỬ HOÀN TÁC TOÀN DIỆN (UNDO / REDO ENGINE) ---
let undoStack = [];
let redoStack = [];
const MAX_HISTORY = 100;

function cloneBeats(arr) {
    if (!arr) return [];
    return arr.map(b => Array.isArray(b) ? [...b] : b);
}

function pushHistory() {
    undoStack.push({
        beats: cloneBeats(beats),
        selectedIndices: Array.from(selectedBeatsIndices)
    });
    if (undoStack.length > MAX_HISTORY) {
        undoStack.shift();
    }
    redoStack = []; // Thao tác chỉnh sửa mới sẽ làm mới chuỗi Redo
    updateUndoRedoUI();
}

function pushHistoryState(beatsArray, selectedIndicesArray) {
    undoStack.push({
        beats: cloneBeats(beatsArray),
        selectedIndices: Array.from(selectedIndicesArray || [])
    });
    if (undoStack.length > MAX_HISTORY) {
        undoStack.shift();
    }
    redoStack = [];
    updateUndoRedoUI();
}

function undo() {
    if (undoStack.length === 0) return;

    // Đẩy trạng thái hiện tại vào Redo stack
    redoStack.push({
        beats: cloneBeats(beats),
        selectedIndices: Array.from(selectedBeatsIndices)
    });

    // Khôi phục trạng thái công việc trước đó
    const prevState = undoStack.pop();
    beats = cloneBeats(prevState.beats);
    selectedBeatsIndices = new Set(prevState.selectedIndices || []);

    updateBeatList();
    updateUndoRedoUI();
    playTickSound(600, 0.08);

    status.textContent = "↶ Đã hoàn tác công việc trước đó (Undo)";
    status.className = "active";
    setTimeout(() => { if (!recording) { status.textContent = "Sẵn sàng"; status.className = ""; } }, 2000);
}

function redo() {
    if (redoStack.length === 0) return;

    // Đẩy trạng thái hiện tại vào Undo stack
    undoStack.push({
        beats: cloneBeats(beats),
        selectedIndices: Array.from(selectedBeatsIndices)
    });

    // Tái hiện trạng thái sau đó từ Redo stack
    const nextState = redoStack.pop();
    beats = cloneBeats(nextState.beats);
    selectedBeatsIndices = new Set(nextState.selectedIndices || []);

    updateBeatList();
    updateUndoRedoUI();
    playTickSound(800, 0.08);

    status.textContent = "↷ Đã làm lại thao tác (Redo)";
    status.className = "active";
    setTimeout(() => { if (!recording) { status.textContent = "Sẵn sàng"; status.className = ""; } }, 2000);
}

function undoLastBeat() {
    undo();
}

function updateUndoRedoUI() {
    if (undoBtn) undoBtn.disabled = (undoStack.length === 0);
    const redoBtnEl = document.getElementById("redoBtn");
    if (redoBtnEl) redoBtnEl.disabled = (redoStack.length === 0);
    const ctxUndoEl = document.getElementById("ctxUndo");
    if (ctxUndoEl) ctxUndoEl.classList.toggle("disabled", undoStack.length === 0);
    const ctxRedoEl = document.getElementById("ctxRedo");
    if (ctxRedoEl) ctxRedoEl.classList.toggle("disabled", redoStack.length === 0);
}

function renderTimelineMarkers() {
    timelineBeats.innerHTML = "";
    const duration = audio.duration || 1;

    beats.forEach((beat, index) => {
        const isDash = isDashBeat(beat);
        const startTime = getBeatStartTime(beat);
        const endTime = getBeatEndTime(beat);

        // Beat 0 đơn độc ở đầu bài hát thì ẩn (logic cũ), nhưng nếu là Intro Dash [0, endTime] thì PHẢI hiển thị!
        if (!isDash && startTime === 0 && index === 0) return;
        const startPercent = (startTime / duration) * 100;
        if (startPercent > 100) return;

        const marker = document.createElement("div");
        if (isDash) {
            const endPercent = Math.min(100, (endTime / duration) * 100);
            const widthPercent = Math.max(0.001, endPercent - startPercent);
            marker.className = "timeline-beat-marker timeline-dash-marker";
            marker.style.left = `${startPercent}%`;
            marker.style.width = `${widthPercent}%`;
            marker.dataset.isDash = "true";
            marker.dataset.time = startTime;
            marker.dataset.endTime = endTime;
            marker.dataset.index = index;

            const tooltip = document.createElement("div");
            tooltip.className = "marker-tooltip";
            tooltip.textContent = `[${startTime.toFixed(3)}s → ${endTime.toFixed(3)}s]`;
            marker.appendChild(tooltip);
        } else if (isStraightGroupBeat(beat)) {
            const groupItems = parseStraightGroup(beat) || [];
            const endPercent = Math.min(100, (endTime / duration) * 100);
            const widthPercent = Math.max(0.001, endPercent - startPercent);
            marker.className = "timeline-beat-marker timeline-straight-marker";
            marker.style.left = `${startPercent}%`;
            marker.style.width = `${widthPercent}%`;
            marker.dataset.isStraight = "true";
            marker.dataset.time = startTime;
            marker.dataset.endTime = endTime;
            marker.dataset.index = index;

            const span = Math.max(0.0001, endTime - startTime);
            groupItems.forEach((member) => {
                const mStart = getBeatStartTime(member);
                const pip = document.createElement("div");
                pip.className = "straight-pip";
                pip.style.left = `${((mStart - startTime) / span) * 100}%`;
                marker.appendChild(pip);
            });

            const tooltip = document.createElement("div");
            tooltip.className = "marker-tooltip";
            tooltip.textContent = `📏 ${beat}`;
            marker.appendChild(tooltip);
        } else {
            const isVortex = isVortexBeat(beat);
            marker.className = isVortex ? "timeline-beat-marker timeline-vortex-marker" : "timeline-beat-marker";
            marker.style.left = `${startPercent}%`;
            marker.dataset.time = startTime;
            marker.dataset.index = index;
            if (isVortex) marker.dataset.isVortex = "true";

            const tooltip = document.createElement("div");
            tooltip.className = "marker-tooltip";
            tooltip.textContent = isVortex ? `🌀 [${startTime.toFixed(3)}s]` : `${startTime.toFixed(3)}s`;
            marker.appendChild(tooltip);
        }

        if (selectedBeatsIndices.has(index)) marker.classList.add("selected-beat");

        marker.addEventListener("mousedown", (e) => {
            if (e.button !== 0) return;
            e.stopPropagation(); hideContextMenu();

            if (!e.shiftKey && !e.ctrlKey && !selectedBeatsIndices.has(index)) {
                clearSelection(); selectedBeatsIndices.add(index);
            } else if (e.shiftKey || e.ctrlKey) {
                if (selectedBeatsIndices.has(index)) selectedBeatsIndices.delete(index);
                else selectedBeatsIndices.add(index);
            } else selectedBeatsIndices.add(index);

            updateSelectionIndicator(); playTickSound(900, 0.03);
            isDragging = true; draggedMarker = marker;
            dragStartClientX = e.clientX;
            dragInitialBeatsTime = JSON.parse(JSON.stringify(beats));
        });

        marker.addEventListener("contextmenu", (e) => {
            e.preventDefault(); e.stopPropagation();
            if (!selectedBeatsIndices.has(index)) {
                clearSelection(); selectedBeatsIndices.add(index); updateSelectionIndicator();
            }
            lastTargetTimeForContext = startTime;
            showContextMenu(e.clientX, e.clientY, true);
        });

        timelineBeats.appendChild(marker);
    });
}

document.addEventListener("mousemove", (e) => {
    if (!isDragging || !draggedMarker) return;
    const duration = audio.duration || 1;
    const rect = timelineContainer.getBoundingClientRect();
    const deltaX = e.clientX - dragStartClientX;
    const deltaTime = (deltaX / rect.width) * duration;

    selectedBeatsIndices.forEach((index) => {
        const initialTime = dragInitialBeatsTime[index];
        if (initialTime === undefined) return;

        if (isDashBeat(initialTime)) {
            const span = initialTime[1] - initialTime[0];
            let newS = Math.max(0, Math.min(duration - span, Number((initialTime[0] + deltaTime).toFixed(3))));
            let newE = Number((newS + span).toFixed(3));

            const marker = timelineBeats.querySelector(`.timeline-beat-marker[data-index="${index}"]`);
            if (marker) {
                marker.style.left = `${(newS / duration) * 100}%`;
                marker.style.width = `${((newE - newS) / duration) * 100}%`;
                const tooltip = marker.querySelector(".marker-tooltip");
                if (tooltip) tooltip.textContent = `[${newS.toFixed(3)}s → ${newE.toFixed(3)}s]`;
            }

            if (parseInt(draggedMarker.dataset.index) === index) {
                const min = Math.floor(newS / 60); const sec = Math.floor(newS % 60); const ms = Math.floor((newS % 1) * 1000);
                timeLabel.textContent = `${String(min).padStart(2, "0")}:${String(sec).padStart(2, "0")}.${String(ms).padStart(3, "0")}`;
            }
        } else if (isVortexBeat(initialTime)) {
            let newTime = Math.max(0, Math.min(duration, Number((initialTime[0] + deltaTime).toFixed(3))));

            const marker = timelineBeats.querySelector(`.timeline-beat-marker[data-index="${index}"]`);
            if (marker) {
                marker.style.left = `${(newTime / duration) * 100}%`;
                const tooltip = marker.querySelector(".marker-tooltip");
                if (tooltip) tooltip.textContent = `🌀 [${newTime.toFixed(3)}s]`;
            }

            if (parseInt(draggedMarker.dataset.index) === index) {
                const min = Math.floor(newTime / 60); const sec = Math.floor(newTime % 60); const ms = Math.floor((newTime % 1) * 1000);
                timeLabel.textContent = `${String(min).padStart(2, "0")}:${String(sec).padStart(2, "0")}.${String(ms).padStart(3, "0")}`;
            }
        } else if (isStraightGroupBeat(initialTime)) {
            const shifted = (window.BeatmapFormat && typeof window.BeatmapFormat.shiftBeatItem === "function")
                ? window.BeatmapFormat.shiftBeatItem(initialTime, deltaTime, duration)
                : initialTime;
            const newS = getBeatStartTime(shifted);
            const newE = getBeatEndTime(shifted);

            const marker = timelineBeats.querySelector(`.timeline-beat-marker[data-index="${index}"]`);
            if (marker) {
                marker.style.left = `${(newS / duration) * 100}%`;
                marker.style.width = `${((newE - newS) / duration) * 100}%`;
                const tooltip = marker.querySelector(".marker-tooltip");
                if (tooltip) tooltip.textContent = `📏 ${shifted}`;
            }

            if (parseInt(draggedMarker.dataset.index) === index) {
                const min = Math.floor(newS / 60); const sec = Math.floor(newS % 60); const ms = Math.floor((newS % 1) * 1000);
                timeLabel.textContent = `${String(min).padStart(2, "0")}:${String(sec).padStart(2, "0")}.${String(ms).padStart(3, "0")}`;
            }
        } else {
            let newTime = Math.max(0, Math.min(duration, Number((initialTime + deltaTime).toFixed(3))));

            const marker = timelineBeats.querySelector(`.timeline-beat-marker[data-index="${index}"]`);
            if (marker) {
                marker.style.left = `${(newTime / duration) * 100}%`;
                const tooltip = marker.querySelector(".marker-tooltip");
                if (tooltip) tooltip.textContent = `${newTime.toFixed(3)}s`;
            }

            if (parseInt(draggedMarker.dataset.index) === index) {
                const min = Math.floor(newTime / 60); const sec = Math.floor(newTime % 60); const ms = Math.floor((newTime % 1) * 1000);
                timeLabel.textContent = `${String(min).padStart(2, "0")}:${String(sec).padStart(2, "0")}.${String(ms).padStart(3, "0")}`;
            }
        }
    });
});

document.addEventListener("mouseup", (e) => {
    if (isDragging && draggedMarker) {
        const duration = audio.duration || 1;
        const rect = timelineContainer.getBoundingClientRect();
        const deltaX = e.clientX - dragStartClientX;
        const deltaTime = (deltaX / rect.width) * duration;

        if (Math.abs(deltaX) > 2) {
            pushHistoryState(dragInitialBeatsTime, Array.from(selectedBeatsIndices));
        }

        const updatedIndicesValue = [];
        selectedBeatsIndices.forEach((index) => {
            const initialTime = dragInitialBeatsTime[index];
            if (initialTime !== undefined) {
                if (isDashBeat(initialTime)) {
                    const span = initialTime[1] - initialTime[0];
                    let newS = Math.max(0, Math.min(duration - span, Number((initialTime[0] + deltaTime).toFixed(3))));
                    let newE = Number((newS + span).toFixed(3));
                    const tuple = [newS, newE];
                    beats[index] = tuple;
                    updatedIndicesValue.push(tuple);
                } else if (isVortexBeat(initialTime)) {
                    let newTime = Math.max(0, Math.min(duration, Number((initialTime[0] + deltaTime).toFixed(3))));
                    const tuple = [newTime];
                    beats[index] = tuple;
                    updatedIndicesValue.push(tuple);
                } else if (isStraightGroupBeat(initialTime)) {
                    const shifted = (window.BeatmapFormat && typeof window.BeatmapFormat.shiftBeatItem === "function")
                        ? window.BeatmapFormat.shiftBeatItem(initialTime, deltaTime, duration)
                        : initialTime;
                    beats[index] = shifted;
                    updatedIndicesValue.push(shifted);
                } else {
                    let newTime = Math.max(0, Math.min(duration, Number((initialTime + deltaTime).toFixed(3))));
                    beats[index] = newTime;
                    updatedIndicesValue.push(newTime);
                }
            }
        });

        sortBeatsArray(beats);
        selectedBeatsIndices.clear();
        updatedIndicesValue.forEach((val) => {
            const newIdx = beats.findIndex(b => {
                if (isDashBeat(val) && isDashBeat(b)) return b[0] === val[0] && b[1] === val[1];
                if (isVortexBeat(val) && isVortexBeat(b)) return b[0] === val[0];
                return b === val;
            });
            if (newIdx !== -1) selectedBeatsIndices.add(newIdx);
        });

        isDragging = false; draggedMarker = null;
        updateBeatList(); playTickSound(700, 0.05);
    }
});

importBtn.onclick = () => {
    const rawData = output.value.trim();
    if (!rawData) { showNotification("Khung văn bản trống. Vui lòng nhập chuỗi JSON Beatmap vào!", "Lỗi nhập liệu", true); return; }
    try {
        const parsedData = (window.BeatmapFormat && typeof window.BeatmapFormat.parseBeatmapJsonText === "function")
            ? window.BeatmapFormat.parseBeatmapJsonText(rawData)
            : JSON.parse(rawData);
        const rawBeats = Array.isArray(parsedData) ? parsedData : (parsedData && Array.isArray(parsedData.beats) ? parsedData.beats : null);
        if (rawBeats) {
            const newBeats = (window.BeatmapFormat && typeof window.BeatmapFormat.normalizeBeatsArray === "function")
                ? window.BeatmapFormat.normalizeBeatsArray(rawBeats, true)
                : rawBeats;
            if (audio.duration && newBeats.some(b => getBeatEndTime(b) > audio.duration)) {
                showNotification("Cảnh báo: Có mốc beat vượt quá độ dài bài hát.", "Lưu ý");
            }
            pushHistory();
            beats = sortBeatsArray(newBeats);
            clearSelection(); updateBeatList(); playTickSound(1000, 0.08);
            status.textContent = "Đã cập nhật danh sách beat từ JSON thành công!"; status.className = "active";
            setTimeout(() => { if (!recording) { status.textContent = "Sẵn sàng"; status.className = ""; } }, 3000);
        } else showNotification("Cấu trúc JSON thiếu thuộc tính 'beats'. Ví dụ: {\"beats\": [1.2, \"<2.0,2.5,3.0>\", [3.4, 5.0]]}", "Định dạng sai", true);
    } catch (err) { showNotification("Không thể phân tích cú pháp chuỗi JSON này.", "Lỗi cú pháp JSON", true); }
};

formatOneLineBtn.onclick = () => { exportMode = "oneline"; formatOneLineBtn.classList.add("active"); formatBeautifyBtn.classList.remove("active"); updateBeatList(); };
formatBeautifyBtn.onclick = () => { exportMode = "beautify"; formatBeautifyBtn.classList.add("active"); formatOneLineBtn.classList.remove("active"); updateBeatList(); };

function getCleanSongName() {
    return currentProjectName || "Unknown Song";
}

function updateBeatList() {
    beatCount.textContent = `Beat: ${beats.length}`;
    const sName = getCleanSongName();
    const dataObj = { song: sName !== "Unknown Song" ? sName : "", beats: beats };
    output.value = exportMode === "oneline" ? JSON.stringify(dataObj) : JSON.stringify(dataObj, null, 2);

    if (typeof syncActiveTabToAdmin === "function") {
        syncActiveTabToAdmin();
    } else {
        try {
            localStorage.setItem('beatEditor_beats', JSON.stringify(beats));
            localStorage.setItem('beatEditor_activeTabName', sName);
        } catch (e) {
            console.error("Could not save to localStorage", e);
        }
    }

    const autoSaveToggle = document.getElementById("autoSaveToggle");
    if (autoSaveToggle && autoSaveToggle.checked && beats.length > 0) {
        if (typeof saveHistory === 'function') {
            saveHistory(sName, beats, true);
        }
    }

    renderTimelineMarkers();
    updateSelectionIndicator();
    if (typeof renderTabs === "function") renderTabs();
    if (typeof syncActiveTabToAdmin === "function") syncActiveTabToAdmin();
}

// --- NHÓM HOẠT ĐỘNG (Ctrl + G) ---

/**
 * Quick Align: Căn đều ngay lập tức beat trong vùng chọn
 * Dùng số phần chia từ input subdivideParts (mặc định 4)
 * Không mở modal - áp dụng thẳng
 */
function quickGroupAlign() {
    if (selectedBeatsIndices.size < 2) {
        showNotification("Hãy chọn ít nhất 2 mốc beat để căn đều!", "Lưu ý chọn mốc");
        return;
    }
    const indices = Array.from(selectedBeatsIndices).sort((a, b) => a - b);
    const startTime = getBeatStartTime(beats[indices[0]]), endTime = getBeatEndTime(beats[indices[indices.length - 1]]), totalSpan = endTime - startTime;
    if (totalSpan <= 0) {
        showNotification("Độ dài khoảng thời gian phải > 0s!", "Lỗi căn đều", true);
        return;
    }

    // Thông minh: đếm số beat trong vùng chọn để tự tính số phần chia
    const autoCount = indices.length;
    const parts = autoCount > 2 ? autoCount - 1 : (parseInt(subdividePartsInput.value) || 4);

    const newSubbeats = [];
    for (let i = 0; i <= parts; i++) newSubbeats.push(Number((startTime + (totalSpan * (i / parts))).toFixed(3)));

    pushHistory();
    const leftPart = beats.slice(0, indices[0]), rightPart = beats.slice(indices[indices.length - 1] + 1);
    beats = sortBeatsArray([...leftPart, ...newSubbeats, ...rightPart]);
    selectedBeatsIndices.clear();
    newSubbeats.forEach(val => { const idx = beats.indexOf(val); if (idx !== -1) selectedBeatsIndices.add(idx); });

    updateBeatList(); playTickSound(1000, 0.15);
    const modeLabel = autoCount > 2 ? `${autoCount} beat → ${parts} khoảng đều` : `${parts} khoảng chia`;
    status.textContent = `⚡ Căn đều: ${modeLabel} · ${startTime.toFixed(3)}s → ${endTime.toFixed(3)}s`;
    status.className = "active";
    setTimeout(() => { if (!recording) { status.textContent = "Sẵn sàng"; status.className = ""; } }, 3000);
}

function openGroupActions() {
    if (selectedBeatsIndices.size < 2) { showNotification("Hãy chọn ít nhất 2 mốc beat để thực hiện!", "Lưu ý chọn mốc"); return; }
    const firstTime = getBeatStartTime(beats[Math.min(...selectedBeatsIndices)]);
    const lastTime = getBeatEndTime(beats[Math.max(...selectedBeatsIndices)]);
    groupActionSummary.innerHTML = `Đang chọn: <strong>${selectedBeatsIndices.size} beat</strong>. Nhịp đầu: <strong>${firstTime.toFixed(3)}s</strong>, Nhịp cuối: <strong>${lastTime.toFixed(3)}s</strong>.`;
    groupActionModal.classList.add("active");
}
closeGroupModal.onclick = () => groupActionModal.classList.remove("active");

btnGroupAlign.onclick = () => {
    const parts = parseInt(subdividePartsInput.value);
    if (isNaN(parts) || parts < 1) { showNotification("Vui lòng nhập số lượng khoảng chia hợp lệ!", "Lỗi nhập", true); return; }
    const indices = Array.from(selectedBeatsIndices).sort((a, b) => a - b);
    const startTime = getBeatStartTime(beats[indices[0]]), endTime = getBeatEndTime(beats[indices[indices.length - 1]]), totalSpan = endTime - startTime;
    if (totalSpan <= 0) { showNotification("Độ dài khoảng thời gian phải > 0s!", "Lỗi căn đều", true); return; }

    const newSubbeats = [];
    for (let i = 0; i <= parts; i++) newSubbeats.push(Number((startTime + (totalSpan * (i / parts))).toFixed(3)));

    pushHistory();
    const leftPart = beats.slice(0, indices[0]), rightPart = beats.slice(indices[indices.length - 1] + 1);
    beats = sortBeatsArray([...leftPart, ...newSubbeats, ...rightPart]);
    selectedBeatsIndices.clear();
    newSubbeats.forEach(val => { const idx = beats.indexOf(val); if (idx !== -1) selectedBeatsIndices.add(idx); });

    updateBeatList(); playTickSound(1000, 0.15); groupActionModal.classList.remove("active");
    showNotification(`Đã phân phối căn đều vùng chọn thành ${parts} khoảng chia nhịp.`, "Căn đều hoàn tất");
};

btnGroupShift.onclick = () => {
    const shiftMs = parseFloat(shiftOffsetInput.value);
    if (isNaN(shiftMs)) { showNotification("Vui lòng nhập số mili-giây hợp lệ!", "Lỗi nhập", true); return; }
    const shiftSeconds = shiftMs / 1000, duration = audio.duration || 9999;
    pushHistory();
    const updatedTimes = [];
    selectedBeatsIndices.forEach((index) => {
        const initialVal = beats[index];
        if (isDashBeat(initialVal)) {
            const span = initialVal[1] - initialVal[0];
            let newS = Math.max(0, Math.min(duration - span, Number((initialVal[0] + shiftSeconds).toFixed(3))));
            let newE = Number((newS + span).toFixed(3));
            const tuple = [newS, newE];
            beats[index] = tuple;
            updatedTimes.push(tuple);
        } else if (isVortexBeat(initialVal)) {
            let newTime = Math.max(0, Math.min(duration, Number((initialVal[0] + shiftSeconds).toFixed(3))));
            const tuple = [newTime];
            beats[index] = tuple;
            updatedTimes.push(tuple);
        } else if (isStraightGroupBeat(initialVal)) {
            const shifted = (window.BeatmapFormat && typeof window.BeatmapFormat.shiftBeatItem === "function")
                ? window.BeatmapFormat.shiftBeatItem(initialVal, shiftSeconds, duration)
                : initialVal;
            beats[index] = shifted;
            updatedTimes.push(shifted);
        } else {
            let newTime = Math.max(0, Math.min(duration, Number((initialVal + shiftSeconds).toFixed(3))));
            beats[index] = newTime;
            updatedTimes.push(newTime);
        }
    });
    sortBeatsArray(beats);
    selectedBeatsIndices.clear();
    updatedTimes.forEach((val) => {
        const newIdx = beats.findIndex(b => {
            if (isDashBeat(val) && isDashBeat(b)) return b[0] === val[0] && b[1] === val[1];
            if (isVortexBeat(val) && isVortexBeat(b)) return b[0] === val[0];
            return b === val;
        });
        if (newIdx !== -1) selectedBeatsIndices.add(newIdx);
    });
    updateBeatList(); playTickSound(800, 0.1); groupActionModal.classList.remove("active");
};

function copySelectedBeats() {
    if (selectedBeatsIndices.size === 0) return;
    const selectedItems = Array.from(selectedBeatsIndices)
        .map(index => beats[index])
        .sort((a, b) => getBeatStartTime(a) - getBeatStartTime(b));
    const baseTime = getBeatStartTime(selectedItems[0]);

    clipboardBeats = selectedItems.map(item => {
        if (window.BeatmapFormat && typeof window.BeatmapFormat.offsetBeatItemFromBase === "function") {
            return window.BeatmapFormat.offsetBeatItemFromBase(item, baseTime);
        }
        if (isDashBeat(item)) {
            return [Number((item[0] - baseTime).toFixed(3)), Number((item[1] - baseTime).toFixed(3))];
        }
        if (isVortexBeat(item)) {
            return [Number((item[0] - baseTime).toFixed(3))];
        }
        return Number((item - baseTime).toFixed(3));
    });

    status.textContent = `📋 Đã sao chép ${selectedBeatsIndices.size} mốc beat!`; status.className = "active"; playTickSound(1100, 0.08);
    setTimeout(() => { if (!recording) { status.textContent = "Sẵn sàng"; status.className = ""; } }, 3000);
}

function pasteBeats(targetTime) {
    if (clipboardBeats.length === 0) { showNotification("Clipboard trống!", "Lưu ý"); return; }
    const duration = audio.duration || 9999, newPastedBeats = [];
    clipboardBeats.forEach(offset => {
        if (window.BeatmapFormat && typeof window.BeatmapFormat.applyBaseOffsetToBeatItem === "function") {
            const shifted = window.BeatmapFormat.applyBaseOffsetToBeatItem(offset, targetTime, duration);
            if (shifted !== null) newPastedBeats.push(shifted);
        } else if (isDashBeat(offset)) {
            const s = Number((targetTime + offset[0]).toFixed(3));
            const e = Number((targetTime + offset[1]).toFixed(3));
            if (s >= 0 && e <= duration) newPastedBeats.push([s, e]);
        } else if (isVortexBeat(offset)) {
            const t = Number((targetTime + offset[0]).toFixed(3));
            if (t >= 0 && t <= duration) newPastedBeats.push([t]);
        } else {
            const t = Number((targetTime + offset).toFixed(3));
            if (t >= 0 && t <= duration) newPastedBeats.push(t);
        }
    });
    if (newPastedBeats.length > 0) {
        pushHistory();
        beats = [...beats, ...newPastedBeats];
        sortBeatsArray(beats);
        selectedBeatsIndices.clear();
        newPastedBeats.forEach(val => {
            const idx = beats.findIndex(b => {
                if (isDashBeat(val) && isDashBeat(b)) return b[0] === val[0] && b[1] === val[1];
                if (isVortexBeat(val) && isVortexBeat(b)) return b[0] === val[0];
                return b === val;
            });
            if (idx !== -1) selectedBeatsIndices.add(idx);
        });
        updateBeatList(); playTickSound(1000, 0.12);
        status.textContent = `📥 Đã dán ${newPastedBeats.length} mốc beat mới!`; status.className = "active";
        setTimeout(() => { if (!recording) { status.textContent = "Sẵn sàng"; status.className = ""; } }, 3000);
    }
}

// --- CÁC MÔ HÌNH PHÂN TÍCH NHỊP TỰ ĐỘNG (AI / FILTERS / BPM) ---

function detectPeaksFromEnergy(energyArray, frameSize, sampleRate, minDistanceSamples, thresholdMult) {
    const detectedBeats = [];
    const localWindowSize = 15;
    let lastBeatSample = -minDistanceSamples;

    for (let i = 0; i < energyArray.length; i++) {
        const startWin = Math.max(0, i - localWindowSize);
        const endWin = Math.min(energyArray.length - 1, i + localWindowSize);
        let sumLocal = 0;
        for (let w = startWin; w <= endWin; w++) sumLocal += energyArray[w];

        const localAverage = sumLocal / (endWin - startWin + 1);
        const currentEnergy = energyArray[i];
        const samplePos = i * frameSize;

        if (currentEnergy > localAverage * thresholdMult && currentEnergy > 0.003) {
            const prevEnergy = i > 0 ? energyArray[i - 1] : 0;
            const nextEnergy = i < energyArray.length - 1 ? energyArray[i + 1] : 0;

            if (currentEnergy >= prevEnergy && currentEnergy >= nextEnergy) {
                if (samplePos - lastBeatSample >= minDistanceSamples) {
                    detectedBeats.push(Number((samplePos / sampleRate).toFixed(3)));
                    lastBeatSample = samplePos;
                }
            }
        }
    }
    return detectedBeats;
}

autoGenerateBtn.onclick = async () => {
    if (!currentFile && !audio.src) {
        showNotification("Vui lòng tải nhạc lên trước!", "Thiếu dữ liệu", true);
        return;
    }

    const selectedModel = document.getElementById("autoModelSelect").value;

    // ---- XỬ LÝ MODEL V5: TẠO BEAT THEO BPM CỐ ĐỊNH (Không cần giải mã, chạy siêu tốc) ----
    if (selectedModel === "model_v5") {
        const bpm = parseFloat(document.getElementById("autoBpmVal").value);
        const offset = parseFloat(document.getElementById("autoBpmOffset").value) || 0;

        if (isNaN(bpm) || bpm <= 0) {
            showNotification("Vui lòng nhập số BPM hợp lệ lớn hơn 0!", "Lỗi thông số", true);
            return;
        }

        // Cần độ dài bài hát để biết rải tới đâu
        const duration = audio.duration || 0;
        if (duration === 0) {
            showNotification("Chưa nhận diện được độ dài bài hát. Xin hãy nhấn nút Phát bài hát một cái rồi thử lại.", "Lỗi tải âm thanh", true);
            return;
        }

        // Tính toán khoảng cách giữa các nhịp
        const interval = 60 / bpm;
        let detectedBeats = [];

        // Rải nhịp từ thời điểm offset cho tới hết bài
        for (let t = offset; t <= duration; t += interval) {
            detectedBeats.push(Number(t.toFixed(3)));
        }

        if (detectedBeats.length > 0) {
            pushHistory();
            beats = detectedBeats.sort((a, b) => a - b);
            clearSelection(); updateBeatList(); playTickSound(1000, 0.15);
            status.textContent = `⚡ Tạo thành công ${detectedBeats.length} mốc beat với tốc độ ${bpm} BPM.`;
            status.className = "active";
            showNotification(`Đã rải đều tắp ${detectedBeats.length} nhịp tính từ giây thứ ${offset}!`, "Hoàn tất BPM");
        }

        // Dừng hàm tại đây, không tiếp tục chạy phân tích bằng AI bên dưới
        return;
    }

    // ---- XỬ LÝ MODEL V1-V4: PHÂN TÍCH AI (Cần giải mã AudioBuffer) ----
    if (!currentArrayBuffer) {
        showNotification("Chưa đọc được dữ liệu gốc âm thanh, hãy tải file lên lại!", "Lỗi dữ liệu", true);
        return;
    }

    if (selectedModel === "model_v2" && typeof Meyda === "undefined") {
        showNotification("Thư viện Meyda.js từ CDN chưa được tải thành công. Hãy kiểm tra mạng hoặc chọn Model khác.", "Lỗi CDN", true);
        return;
    }

    status.textContent = "⚡ Đang xử lý âm thanh bằng mô hình phân tích AI...";
    status.className = "active";
    autoGenerateBtn.disabled = true;

    setTimeout(async () => {
        try {
            const decodeCtx = new (window.AudioContext || window.webkitAudioContext)();
            const bufferCopy = currentArrayBuffer.slice(0);
            const decodedBuffer = await decodeCtx.decodeAudioData(bufferCopy);

            const channelData = decodedBuffer.getChannelData(0);
            const sampleRate = decodedBuffer.sampleRate;

            const thresholdMultiplier = parseFloat(document.getElementById("autoThreshold").value) || 1.4;
            const minDistanceSec = parseFloat(document.getElementById("autoMinDist").value) || 0.25;
            const minDistanceSamples = minDistanceSec * sampleRate;

            let detectedBeats = [];

            if (selectedModel === "model_v1") {
                const frameSize = 1024;
                const energyValues = [];
                for (let i = 0; i < channelData.length; i += frameSize) {
                    let sum = 0;
                    const limit = Math.min(i + frameSize, channelData.length);
                    for (let j = i; j < limit; j++) sum += channelData[j] * channelData[j];
                    energyValues.push(sum / frameSize);
                }
                detectedBeats = detectPeaksFromEnergy(energyValues, frameSize, sampleRate, minDistanceSamples, thresholdMultiplier);

            } else if (selectedModel === "model_v2") {
                const frameSize = 1024;
                const customFeaturesArray = [];
                for (let i = 0; i < channelData.length - frameSize; i += frameSize) {
                    const frame = channelData.subarray(i, i + frameSize);
                    const features = Meyda.extract(['energy', 'zcr'], frame);
                    const compositeScore = (features.energy || 0) * (features.zcr || 0) * 10;
                    customFeaturesArray.push(compositeScore);
                }
                detectedBeats = detectPeaksFromEnergy(customFeaturesArray, frameSize, sampleRate, minDistanceSamples, thresholdMultiplier);

            } else if (selectedModel === "model_v3") {
                const offlineCtx = new OfflineAudioContext(1, decodedBuffer.length, decodedBuffer.sampleRate);
                const source = offlineCtx.createBufferSource();
                source.buffer = decodedBuffer;

                const filter = offlineCtx.createBiquadFilter();
                filter.type = "highpass";
                filter.frequency.value = 1500;

                source.connect(filter);
                filter.connect(offlineCtx.destination);
                source.start();

                const renderedBuffer = await offlineCtx.startRendering();
                const filteredData = renderedBuffer.getChannelData(0);

                const frameSize = 1024;
                const energyValues = [];
                for (let i = 0; i < filteredData.length; i += frameSize) {
                    let sum = 0;
                    const limit = Math.min(i + frameSize, filteredData.length);
                    for (let j = i; j < limit; j++) sum += filteredData[j] * filteredData[j];
                    energyValues.push(sum / frameSize);
                }
                detectedBeats = detectPeaksFromEnergy(energyValues, frameSize, sampleRate, minDistanceSamples, thresholdMultiplier);

            } else if (selectedModel === "model_v4") {
                const frameSize = 512;
                const energies = [];

                for (let i = 0; i < channelData.length - frameSize; i += frameSize) {
                    let sum = 0;
                    for (let j = 0; j < frameSize; j++) {
                        sum += channelData[i + j] * channelData[i + j];
                    }
                    energies.push(Math.sqrt(sum / frameSize));
                }

                const novelty = [0];
                for (let i = 1; i < energies.length; i++) {
                    const diff = Math.max(0, energies[i] - energies[i - 1]);
                    novelty.push(diff);
                }

                const localWindow = 20;
                let lastBeatSample = -minDistanceSamples;

                for (let i = 0; i < novelty.length; i++) {
                    let sumLocal = 0;
                    const startWin = Math.max(0, i - localWindow);
                    const endWin = Math.min(novelty.length - 1, i + localWindow);
                    for (let w = startWin; w <= endWin; w++) sumLocal += novelty[w];

                    const localAvg = sumLocal / (endWin - startWin + 1);
                    const currentVal = novelty[i];
                    const samplePos = i * frameSize;

                    if (currentVal > localAvg * thresholdMultiplier && currentVal > 0.001) {
                        const prevVal = i > 0 ? novelty[i - 1] : 0;
                        const nextVal = i < novelty.length - 1 ? novelty[i + 1] : 0;

                        if (currentVal >= prevVal && currentVal >= nextVal) {
                            if (samplePos - lastBeatSample >= minDistanceSamples) {
                                detectedBeats.push(Number((samplePos / sampleRate).toFixed(3)));
                                lastBeatSample = samplePos;
                            }
                        }
                    }
                }
            }

            // Cập nhật kết quả lên UI cho AI Model
            if (detectedBeats.length > 0) {
                pushHistory();
                beats = detectedBeats.sort((a, b) => a - b);
                clearSelection(); updateBeatList(); playTickSound(1000, 0.15);
                status.textContent = `⚡ Phân tích thành công! Tạo ${detectedBeats.length} mốc beat mới.`; status.className = "active";
                showNotification(`AI đã phân tích và tìm thấy ${detectedBeats.length} điểm rơi nhịp beat nhạc!`, "Phân tích thành công");
            } else {
                showNotification("Không tìm thấy nhịp beat nào. Hãy thử tăng/giảm 'Độ nhạy phân tích' hoặc thử Mô hình khác.", "Kết quả trống");
                status.textContent = "Sẵn sàng"; status.className = "";
            }
        } catch (err) {
            console.error(err);
            showNotification("Quá trình xử lý âm thanh thất bại.", "Lỗi phân tích", true);
            status.textContent = "Lỗi hệ thống phân tích"; status.className = "";
        } finally {
            autoGenerateBtn.disabled = false;
        }
    }, 100);
};

function toggleDashBeat() {
    if (selectedBeatsIndices.size === 1) {
        const idx = Array.from(selectedBeatsIndices)[0];
        const target = beats[idx];
        if (isDashBeat(target)) {
            pushHistory();
            // Tách Dash Beat [start, end] thành 2 beat đơn
            const s = target[0];
            const e = target[1];
            beats.splice(idx, 1, s, e);
            sortBeatsArray(beats);
            selectedBeatsIndices.clear();
            const idx1 = beats.indexOf(s);
            const idx2 = beats.indexOf(e);
            if (idx1 !== -1) selectedBeatsIndices.add(idx1);
            if (idx2 !== -1) selectedBeatsIndices.add(idx2);
            updateBeatList();
            playTickSound(900, 0.08);
            status.textContent = `⚡ Đã tách Gạch Lướt thành 2 mốc nhịp: ${s.toFixed(3)}s và ${e.toFixed(3)}s`;
            status.className = "active";
            setTimeout(() => { if (!recording) { status.textContent = "Sẵn sàng"; status.className = ""; } }, 3000);
            return;
        }
    }

    if (selectedBeatsIndices.size === 2) {
        const indices = Array.from(selectedBeatsIndices).sort((a, b) => a - b);
        const b1 = beats[indices[0]];
        const b2 = beats[indices[1]];
        if (isStraightGroupBeat(b1) || isStraightGroupBeat(b2)) {
            showNotification("Hãy tách Group Thẳng Hàng (S) trước khi gộp thành Gạch Lướt.", "Lưu ý");
            return;
        }
        const s = Number(getBeatStartTime(b1).toFixed(3));
        const e = Number(getBeatEndTime(b2).toFixed(3));

        if (e <= s) {
            showNotification("Thời gian kết thúc phải lớn hơn thời gian bắt đầu!", "Lỗi gộp gạch", true);
            return;
        }

        pushHistory();
        // Gộp toàn bộ phạm vi giữa 2 mốc đã chọn thành 1 tuple [s, e]
        beats.splice(indices[0], indices[1] - indices[0] + 1, [s, e]);
        sortBeatsArray(beats);
        selectedBeatsIndices.clear();
        const newIdx = beats.findIndex(b => isDashBeat(b) && b[0] === s && b[1] === e);
        if (newIdx !== -1) selectedBeatsIndices.add(newIdx);

        updateBeatList();
        playTickSound(1200, 0.12);
        status.textContent = `⚡ Đã tạo Gạch Lướt (Dash Tile): [${s.toFixed(3)}s → ${e.toFixed(3)}s]`;
        status.className = "active";
        setTimeout(() => { if (!recording) { status.textContent = "Sẵn sàng"; status.className = ""; } }, 3000);
        return;
    }

    showNotification("Chọn 2 mốc nhịp để gộp thành Gạch Lướt (nhấn D), hoặc chọn 1 Gạch Lướt để tách lại thành 2 mốc nhịp đơn lẻ.", "Thao tác Gạch Lướt");
}

function toggleVortexBeat() {
    if (selectedBeatsIndices.size === 0) {
        showNotification("Vui lòng chọn ít nhất một mốc nhịp để chuyển đổi sang Gạch Xoáy (nhấn V).", "Gạch Xoáy (Vortex)");
        return;
    }

    const sortedIndices = Array.from(selectedBeatsIndices).sort((a, b) => a - b);
    const nonDashIndices = sortedIndices.filter(idx => !isDashBeat(beats[idx]) && !isStraightGroupBeat(beats[idx]));

    if (nonDashIndices.length === 0) {
        showNotification("Không thể áp dụng Gạch Xoáy trực tiếp cho Gạch Lướt hoặc Group Thẳng Hàng.", "Lưu ý");
        return;
    }

    pushHistory();
    let vortexCount = 0;
    let normalCount = 0;

    const allVortex = nonDashIndices.every(idx => isVortexBeat(beats[idx]));

    nonDashIndices.forEach(idx => {
        const item = beats[idx];
        if (allVortex) {
            beats[idx] = item[0];
            normalCount++;
        } else {
            if (!isVortexBeat(item)) {
                beats[idx] = [Number(item)];
                vortexCount++;
            }
        }
    });

    updateBeatList();
    playTickSound(1100, 0.1);

    if (allVortex) {
        status.textContent = `🌀 Đã chuyển ${normalCount} Gạch Xoáy về Gạch Thường`;
    } else {
        status.textContent = `🌀 Đã chuyển ${vortexCount} mốc nhịp thành Gạch Xoáy [x]`;
    }
    status.className = "active";
    setTimeout(() => { if (!recording) { status.textContent = "Sẵn sàng"; status.className = ""; } }, 3000);
}

function toggleStraightGroup() {
    if (selectedBeatsIndices.size === 1) {
        const idx = Array.from(selectedBeatsIndices)[0];
        const target = beats[idx];
        const items = parseStraightGroup(target);
        if (items && items.length >= 1) {
            pushHistory();
            beats.splice(idx, 1, ...items);
            sortBeatsArray(beats);
            selectedBeatsIndices.clear();
            items.forEach(val => {
                const foundIdx = beats.findIndex(b => {
                    if (isDashBeat(val) && isDashBeat(b)) return b[0] === val[0] && b[1] === val[1];
                    if (isVortexBeat(val) && isVortexBeat(b)) return b[0] === val[0];
                    return b === val;
                });
                if (foundIdx !== -1) selectedBeatsIndices.add(foundIdx);
            });
            updateBeatList();
            playTickSound(900, 0.08);
            status.textContent = `📏 Đã tách Group Thẳng Hàng thành ${items.length} mốc nhịp`;
            status.className = "active";
            setTimeout(() => { if (!recording) { status.textContent = "Sẵn sàng"; status.className = ""; } }, 3000);
            return;
        }
    }

    if (selectedBeatsIndices.size >= 2) {
        const indices = Array.from(selectedBeatsIndices).sort((a, b) => a - b);
        const collected = [];
        indices.forEach(idx => {
            const item = beats[idx];
            const parsedGroup = parseStraightGroup(item);
            if (parsedGroup && parsedGroup.length > 0) {
                collected.push(...parsedGroup);
            } else {
                collected.push(item);
            }
        });

        if (collected.length < 2) {
            showNotification("Cần ít nhất 2 mốc nhịp để tạo Group Thẳng Hàng <a,b,...>.", "Group Thẳng Hàng");
            return;
        }

        const groupToken = formatStraightGroup(collected);
        if (!groupToken) {
            showNotification("Không thể tạo Group Thẳng Hàng từ các mốc đã chọn.", "Lỗi Group", true);
            return;
        }

        pushHistory();
        for (let i = indices.length - 1; i >= 0; i--) {
            beats.splice(indices[i], 1);
        }
        beats.push(groupToken);
        sortBeatsArray(beats);
        selectedBeatsIndices.clear();
        const newIdx = beats.indexOf(groupToken);
        if (newIdx !== -1) selectedBeatsIndices.add(newIdx);

        updateBeatList();
        playTickSound(1150, 0.12);
        status.textContent = `📏 Đã tạo Group Thẳng Hàng (${collected.length} nhịp): ${groupToken}`;
        status.className = "active";
        setTimeout(() => { if (!recording) { status.textContent = "Sẵn sàng"; status.className = ""; } }, 3000);
        return;
    }

    showNotification("Chọn >= 2 mốc nhịp để gộp thành Group Thẳng Hàng <a,b,c,...> (nhấn S), hoặc chọn 1 Group để tách lại.", "Group Thẳng Hàng");
}

// --- CHUỘT PHẢI ---
timelineContainer.addEventListener("contextmenu", (e) => {
    if (!audio.src) return; e.preventDefault();
    const rect = timelineContainer.getBoundingClientRect();
    lastTargetTimeForContext = Number(((e.clientX - rect.left) / rect.width * audio.duration).toFixed(3));
    showContextMenu(e.clientX, e.clientY, false);
});

function showContextMenu(clientX, clientY, isClickedOnMarker) {
    customContextMenu.style.display = "block";
    const menuW = customContextMenu.offsetWidth || 220, menuH = customContextMenu.offsetHeight || 210;
    let posX = clientX, posY = clientY;
    if (clientX + menuW > window.innerWidth) posX = window.innerWidth - menuW - 10;
    if (clientY + menuH > window.innerHeight) posY = window.innerHeight - menuH - 10;
    customContextMenu.style.left = `${posX + window.scrollX}px`; customContextMenu.style.top = `${posY + window.scrollY}px`;

    if (selectedBeatsIndices.size > 0) {
        ctxCopy.classList.remove("disabled"); ctxDelete.classList.remove("disabled");
        if (selectedBeatsIndices.size >= 2) { ctxGroupAlign.classList.remove("disabled"); ctxGroupShift.classList.remove("disabled"); }
        else { ctxGroupAlign.classList.add("disabled"); ctxGroupShift.classList.add("disabled"); }
    } else {
        ctxCopy.classList.add("disabled"); ctxDelete.classList.add("disabled"); ctxGroupAlign.classList.add("disabled"); ctxGroupShift.classList.add("disabled");
    }

    if (ctxToggleDash) {
        if (selectedBeatsIndices.size === 1) {
            const idx = Array.from(selectedBeatsIndices)[0];
            if (isDashBeat(beats[idx])) {
                ctxToggleDash.classList.remove("disabled");
                const label = ctxToggleDash.querySelector("span");
                if (label) label.textContent = "⚡ Tách Gạch Lướt";
            } else {
                ctxToggleDash.classList.add("disabled");
                const label = ctxToggleDash.querySelector("span");
                if (label) label.textContent = "⚡ Gạch Lướt (Dash)";
            }
        } else if (selectedBeatsIndices.size === 2) {
            ctxToggleDash.classList.remove("disabled");
            const label = ctxToggleDash.querySelector("span");
            if (label) label.textContent = "⚡ Gộp thành Gạch Lướt";
        } else {
            ctxToggleDash.classList.add("disabled");
            const label = ctxToggleDash.querySelector("span");
            if (label) label.textContent = "⚡ Gạch Lướt (Dash)";
        }
    }

    if (ctxToggleVortex) {
        if (selectedBeatsIndices.size > 0) {
            const nonDashIndices = Array.from(selectedBeatsIndices).filter(idx => !isDashBeat(beats[idx]) && !isStraightGroupBeat(beats[idx]));
            if (nonDashIndices.length > 0) {
                ctxToggleVortex.classList.remove("disabled");
                const allVortex = nonDashIndices.every(idx => isVortexBeat(beats[idx]));
                const label = ctxToggleVortex.querySelector("span");
                if (label) label.textContent = allVortex ? "🌀 Chuyển thành Gạch Thường" : "🌀 Gạch Xoáy (Vortex)";
            } else {
                ctxToggleVortex.classList.add("disabled");
            }
        } else {
            ctxToggleVortex.classList.add("disabled");
        }
    }

    if (ctxToggleStraight) {
        if (selectedBeatsIndices.size === 1) {
            const idx = Array.from(selectedBeatsIndices)[0];
            if (isStraightGroupBeat(beats[idx])) {
                ctxToggleStraight.classList.remove("disabled");
                const label = ctxToggleStraight.querySelector("span");
                if (label) label.textContent = "📏 Tách Group Thẳng Hàng";
            } else {
                ctxToggleStraight.classList.add("disabled");
                const label = ctxToggleStraight.querySelector("span");
                if (label) label.textContent = "📏 Group Thẳng Hàng <a,b>";
            }
        } else if (selectedBeatsIndices.size >= 2) {
            ctxToggleStraight.classList.remove("disabled");
            const label = ctxToggleStraight.querySelector("span");
            if (label) label.textContent = "📏 Gộp Group Thẳng Hàng";
        } else {
            ctxToggleStraight.classList.add("disabled");
            const label = ctxToggleStraight.querySelector("span");
            if (label) label.textContent = "📏 Group Thẳng Hàng <a,b>";
        }
    }

    if (ctxUndo) {
        if (undoStack.length > 0) ctxUndo.classList.remove("disabled");
        else ctxUndo.classList.add("disabled");
    }
    if (ctxRedo) {
        if (redoStack.length > 0) ctxRedo.classList.remove("disabled");
        else ctxRedo.classList.add("disabled");
    }

    if (clipboardBeats.length > 0) ctxPaste.classList.remove("disabled"); else ctxPaste.classList.add("disabled");
    ctxAddBeatHere.style.display = isClickedOnMarker ? "none" : "flex";
}

function hideContextMenu() { customContextMenu.style.display = "none"; }
document.addEventListener("mousedown", (e) => { if (!customContextMenu.contains(e.target)) hideContextMenu(); });

if (ctxUndo) ctxUndo.onclick = (e) => { e.stopPropagation(); undo(); hideContextMenu(); };
if (ctxRedo) ctxRedo.onclick = (e) => { e.stopPropagation(); redo(); hideContextMenu(); };
ctxCopy.onclick = (e) => { e.stopPropagation(); copySelectedBeats(); hideContextMenu(); };
ctxPaste.onclick = (e) => { e.stopPropagation(); pasteBeats(lastTargetTimeForContext); hideContextMenu(); };
ctxDelete.onclick = (e) => {
    e.stopPropagation();
    deleteSelectedBeats();
    hideContextMenu();
};
if (ctxToggleDash) {
    ctxToggleDash.onclick = (e) => { e.stopPropagation(); toggleDashBeat(); hideContextMenu(); };
}
if (ctxToggleVortex) {
    ctxToggleVortex.onclick = (e) => { e.stopPropagation(); toggleVortexBeat(); hideContextMenu(); };
}
if (ctxToggleStraight) {
    ctxToggleStraight.onclick = (e) => { e.stopPropagation(); toggleStraightGroup(); hideContextMenu(); };
}
ctxGroupAlign.onclick = (e) => { e.stopPropagation(); quickGroupAlign(); hideContextMenu(); };
ctxGroupShift.onclick = (e) => { e.stopPropagation(); openGroupActions(); hideContextMenu(); };
ctxSelectAll.onclick = (e) => { e.stopPropagation(); if (beats.length > 0) { selectedBeatsIndices.clear(); beats.forEach((_, index) => { if (index > 0) selectedBeatsIndices.add(index); }); updateSelectionIndicator(); playTickSound(1000, 0.05); } hideContextMenu(); };
ctxClearSelection.onclick = (e) => { e.stopPropagation(); clearSelection(); hideContextMenu(); };
ctxAddBeatHere.onclick = (e) => {
    e.stopPropagation();
    const t = lastTargetTimeForContext;
    if (t >= 0 && t <= audio.duration) {
        pushHistory();
        beats.push(t);
        sortBeatsArray(beats);
        clearSelection();
        updateBeatList();
        playTickSound(1000, 0.05);
    }
    hideContextMenu();
};

const KEY_SHORTCUTS = {
    // Phát & điều hướng
    "space": () => togglePlayPause(),
    "home": () => { if (audio.src) audio.currentTime = 0; },
    "arrowleft": () => stepFrame(-0.05),
    "shift+arrowleft": () => jumpPrevBeat(),
    "ctrl+arrowleft": () => playFromStart(),
    "arrowright": () => stepFrame(0.05),
    "shift+arrowright": () => jumpNextBeat(),

    // Thao tác beat đơn
    "d": () => toggleDashBeat(),
    "v": () => toggleVortexBeat(),
    "s": () => toggleStraightGroup(),
    "e": () => quickGroupAlign(),
    "f": () => addBeat(),
    "j": () => addBeat(),
    "z": () => addBeat(),
    "x": () => addBeat(),
    "u": () => undo(),

    // Tổ hợp Ctrl
    "ctrl+g": () => openGroupActions(),
    "ctrl+c": () => copySelectedBeats(),
    "ctrl+v": () => pasteBeats(audio.src ? audio.currentTime : 0),
    "ctrl+a": () => {
        if (beats.length === 0) return;
        selectedBeatsIndices.clear();
        beats.forEach((_, index) => { if (index > 0) selectedBeatsIndices.add(index); });
        updateSelectionIndicator();
        playTickSound(1000, 0.05);
    },
    "ctrl+z": () => undo(),
    "ctrl+y": () => redo(),
    "ctrl+shift+z": () => redo(),

    // Khác
    "escape": () => { clearSelection(); hideContextMenu(); },
    "delete": () => { if (selectedBeatsIndices.size > 0) deleteSelectedBeats(); },
    "backspace": () => { if (selectedBeatsIndices.size > 0) deleteSelectedBeats(); }
};

document.addEventListener("keydown", (e) => {
    const active = document.activeElement.tagName;
    if (active === "TEXTAREA" || active === "INPUT") return;

    // Tạo chuỗi combo chuẩn, ví dụ: "ctrl+shift+z", "shift+arrowleft", "space"
    const parts = [];
    if (e.ctrlKey) parts.push("ctrl");
    if (e.shiftKey) parts.push("shift");
    if (e.altKey) parts.push("alt");

    const rawKey = e.code === "Space" ? "space" : e.key.toLowerCase();
    parts.push(rawKey);

    const combo = parts.join("+");
    const action = KEY_SHORTCUTS[combo];

    if (action) {
        e.preventDefault();
        action();
    }
});

const BUTTON_ACTIONS = [
    [undoBtn, undo],
    [redoBtn, redo],
    [toStartBtn, () => { if (audio.src) audio.currentTime = 0; }],
    [prevBeatBtn, jumpPrevBeat],
    [nextBeatBtn, jumpNextBeat],
    [prevFrameBtn, () => stepFrame(-0.05)],
    [nextFrameBtn, () => stepFrame(0.05)],
    [dashToggleBtn, toggleDashBeat],
    [vortexToggleBtn, toggleVortexBeat],
    [straightToggleBtn, toggleStraightGroup],
    [deleteSelectedBtn, deleteSelectedBeats],
    [quickAlignBtn, quickGroupAlign]
];

BUTTON_ACTIONS.forEach(([btn, handler]) => {
    if (btn) btn.onclick = handler;
});

audio.addEventListener("play", () => setPlayBtnState(true));
audio.addEventListener("pause", () => {
    setPlayBtnState(false);
    if (recording) {
        recording = false;
        if (recordBtn) recordBtn.classList.remove("is-recording");
        if (status.textContent.includes("Đang ghi beat")) {
            status.textContent = "Sẵn sàng";
            status.className = "";
        }
    }
});
audio.addEventListener("ended", () => setPlayBtnState(false));

exportBtn.onclick = () => {
    const data = { song: currentProjectName, beats: beats };
    const jsonText = exportMode === "oneline" ? JSON.stringify(data) : JSON.stringify(data, null, 2);
    const blob = new Blob([jsonText], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    let fileName = currentProjectName;
    if (fileName.toLowerCase().endsWith('.mp3') || fileName.toLowerCase().endsWith('.wav') || fileName.toLowerCase().endsWith('.ogg')) {
        fileName = fileName.split('.').slice(0, -1).join('.');
    }
    a.download = `${fileName || "beatmap"}_beatmap.json`;
    a.click();
};

resetBtn.onclick = () => confirmModal.classList.add("active");
cancelResetBtn.onclick = () => confirmModal.classList.remove("active");
confirmResetBtn.onclick = () => {
    if (beats.length > 0) pushHistory();
    audio.pause(); audio.currentTime = 0; beats = []; recording = false; isCountingDown = false; clearSelection();
    if (recordBtn) recordBtn.classList.remove("is-recording");
    timeLabel.textContent = "00:00.000"; status.textContent = "Sẵn sàng (Đã đặt lại danh sách beat)"; status.className = ""; beatCount.textContent = "Beat: 0"; output.value = ""; timelineBeats.innerHTML = "";
    setPlayBtnState(false); updateUndoRedoUI(); updateSelectionIndicator(); confirmModal.classList.remove("active");
    if (typeof lastSavedBeatsStr !== 'undefined') lastSavedBeatsStr = "[]";
};

confirmModal.addEventListener("click", e => { if (e.target === confirmModal) confirmModal.classList.remove("active"); });
alertModal.addEventListener("click", e => { if (e.target === alertModal) alertModal.classList.remove("active"); });
groupActionModal.addEventListener("click", e => { if (e.target === groupActionModal) groupActionModal.classList.remove("active"); });

// --- LỊCH SỬ BỘ NHỚ ---
let lastSavedBeatsStr = "[]";

async function getHistoryAsync() {
    let hist = [];
    try {
        const lsStr = localStorage.getItem("beat_editor_history");
        if (lsStr) hist = JSON.parse(lsStr);
    } catch (e) { }

    try {
        const dbHist = await new Promise((resolve, reject) => {
            const req = indexedDB.open("BeatEditorDB", 1);
            req.onupgradeneeded = e => {
                const db = e.target.result;
                if (!db.objectStoreNames.contains("HistoryStore")) db.createObjectStore("HistoryStore", { keyPath: "id" });
            };
            req.onsuccess = e => {
                const db = e.target.result;
                if (!db.objectStoreNames.contains("HistoryStore")) return resolve(null);
                const tx = db.transaction("HistoryStore", "readonly");
                const getReq = tx.objectStore("HistoryStore").get("beat_editor_history");
                getReq.onsuccess = () => resolve(getReq.result ? getReq.result.data : null);
                getReq.onerror = () => resolve(null);
            };
            req.onerror = () => resolve(null);
        });

        if (dbHist) {
            const parsedDB = JSON.parse(dbHist);
            // Ưu tiên DB nếu dài hơn hoặc mới hơn
            if (parsedDB.length > hist.length || (parsedDB[0] && hist[0] && parsedDB[0].timestamp > hist[0].timestamp)) {
                hist = parsedDB;
                localStorage.setItem("beat_editor_history", JSON.stringify(hist));
            }
        }
    } catch (e) { }

    return hist;
}

function getHistory() {
    try {
        const hist = localStorage.getItem("beat_editor_history");
        return hist ? JSON.parse(hist) : [];
    } catch (e) { return []; }
}

function saveHistory(song, beatsArray, silent = false) {
    let hist = getHistory();
    hist = hist.filter(item => item.song !== song);
    hist.unshift({ song: song, beats: [...beatsArray], timestamp: Date.now() });
    if (hist.length > 10) hist = hist.slice(0, 10);

    const histStr = JSON.stringify(hist);
    localStorage.setItem("beat_editor_history", histStr);

    try {
        const req = indexedDB.open("BeatEditorDB", 1);
        req.onupgradeneeded = e => {
            const db = e.target.result;
            if (!db.objectStoreNames.contains("HistoryStore")) db.createObjectStore("HistoryStore", { keyPath: "id" });
        };
        req.onsuccess = e => {
            const db = e.target.result;
            const tx = db.transaction("HistoryStore", "readwrite");
            tx.objectStore("HistoryStore").put({ id: "beat_editor_history", data: histStr });
        };
    } catch (err) { }

    lastSavedBeatsStr = JSON.stringify(beatsArray);
    if (!silent && typeof showNotification === 'function') showNotification("Đã lưu bài hát vào bộ nhớ!", "Thành công");
}

async function deleteHistory(song) {
    let hist = getHistory();
    hist = hist.filter(item => item.song !== song);

    const histStr = JSON.stringify(hist);
    localStorage.setItem("beat_editor_history", histStr);
    try {
        const req = indexedDB.open("BeatEditorDB", 1);
        req.onsuccess = e => {
            const db = e.target.result;
            const tx = db.transaction("HistoryStore", "readwrite");
            tx.objectStore("HistoryStore").put({ id: "beat_editor_history", data: histStr });
        };
    } catch (err) { }

    await renderHistory();
}

async function renderHistory() {
    historyList.innerHTML = "<div style='text-align: center; padding: 20px;'><span class='spinner'></span> Đang tải...</div>";
    const hist = await getHistoryAsync();
    historyList.innerHTML = "";
    if (hist.length === 0) {
        historyList.innerHTML = "<div style='color: var(--text-muted); text-align: center; padding: 20px;'>Chưa có lịch sử lưu nào.</div>";
        return;
    }
    hist.forEach(item => {
        const div = document.createElement("div");
        div.style.display = "flex";
        div.style.justifyContent = "space-between";
        div.style.alignItems = "center";
        div.style.padding = "10px";
        div.style.borderBottom = "1px solid var(--border-color)";

        const info = document.createElement("div");
        const date = new Date(item.timestamp).toLocaleString("vi-VN");
        info.innerHTML = `<div style='font-weight: bold; color: var(--primary);'>${item.song}</div><div style='font-size: 0.8rem; color: var(--text-muted);'>${item.beats.length} beats - ${date}</div>`;

        const actions = document.createElement("div");
        actions.style.display = "flex";
        actions.style.gap = "5px";

        const loadBtn = document.createElement("button");
        loadBtn.className = "modal-btn btn-confirm";
        loadBtn.style.padding = "5px 10px";
        loadBtn.style.fontSize = "0.85rem";
        loadBtn.textContent = "Tải";
        loadBtn.onclick = () => {
            if (typeof addNewTab === "function") addNewTab(item.song);
            if (beats.length > 0) pushHistory();
            beats = cloneBeats(item.beats);
            lastSavedBeatsStr = JSON.stringify(beats);
            if (typeof updateBeatList === 'function') updateBeatList();
            if (typeof clearSelection === 'function') clearSelection();
            output.value = exportMode === "oneline" ? JSON.stringify({ song: item.song, beats: beats }) : JSON.stringify({ song: item.song, beats: beats }, null, 2);
            beatCount.textContent = `Beat: ${beats.length}`;
            currentProjectName = item.song;
            songName.innerHTML = `🎵 <strong>${currentProjectName}</strong> <span style="color:var(--warning); font-size:0.85em;">(Thiếu file nhạc)</span> <span style="font-size: 0.8em; cursor: pointer;" title="Đổi tên bản lưu">✏️</span>`;

            const locBtn = document.getElementById("locateAudioBtn");
            if (locBtn) locBtn.style.display = "inline-block";

            historyModal.classList.remove("active");
            if (typeof showNotification === 'function') showNotification(`Đã tải beatmap của ${item.song}. Vui lòng định vị file nhạc.`, "Thành công");
        };

        const delBtn = document.createElement("button");
        delBtn.className = "modal-btn btn-danger";
        delBtn.style.padding = "5px 10px";
        delBtn.style.fontSize = "0.85rem";
        delBtn.textContent = "Xóa";
        delBtn.onclick = () => deleteHistory(item.song);

        actions.appendChild(loadBtn);
        actions.appendChild(delBtn);

        div.appendChild(info);
        div.appendChild(actions);
        historyList.appendChild(div);
    });
}

if (saveMemoryBtn) {
    saveMemoryBtn.onclick = () => {
        saveHistory(getCleanSongName(), beats);
    };
}

if (memoryBtn) {
    memoryBtn.onclick = async () => {
        historyModal.classList.add("active");
        await renderHistory();
    };
}

if (closeHistoryModal) closeHistoryModal.onclick = () => historyModal.classList.remove("active");
if (historyModal) historyModal.addEventListener("click", e => { if (e.target === historyModal) historyModal.classList.remove("active"); });

function isDirty() {
    return JSON.stringify(beats) !== lastSavedBeatsStr && beats.length > 0;
}

if (exitBtn) {
    exitBtn.onclick = () => {
        if (isDirty()) {
            exitModal.classList.add("active");
        } else {
            exitBeatEditor();
        }
    };
}

if (exitSaveBtn) {
    exitSaveBtn.onclick = () => {
        saveHistory(getCleanSongName(), beats);
        exitBeatEditor();
    };
}

function exitBeatEditor() {
    if (window.parent && window.parent !== window && typeof window.parent.closeInGameViewer === 'function') {
        window.parent.closeInGameViewer();
        return;
    }
    if (window.opener && !window.opener.closed) {
        window.close();
        return;
    }
    window.location.href = "../index.html";
}

if (exitNoSaveBtn) exitNoSaveBtn.onclick = () => exitBeatEditor();
if (exitCancelBtn) exitCancelBtn.onclick = () => exitModal.classList.remove("active");
if (exitModal) exitModal.addEventListener("click", e => { if (e.target === exitModal) exitModal.classList.remove("active"); });

window.addEventListener("beforeunload", (e) => {
    if (isDirty()) {
        // Tự động lưu ngầm vào bộ nhớ trước khi tab bị đóng (Auto-save on exit)
        const sName = getCleanSongName() === "Unknown Song" ? "Auto-saved Song" : getCleanSongName();
        saveHistory(sName, beats, true);

        // Vẫn bật cảnh báo mặc định của trình duyệt
        e.preventDefault();
        e.returnValue = "Bạn có thay đổi chưa lưu. Bạn có chắc muốn thoát?";
    }
});

const locateAudioBtn = document.getElementById("locateAudioBtn");
const locateAudioInput = document.getElementById("locateAudioInput");

if (locateAudioBtn && locateAudioInput) {
    locateAudioBtn.onclick = () => locateAudioInput.click();
    locateAudioInput.addEventListener("change", (e) => {
        const file = e.target.files[0];
        if (file) {
            loadFile(file);
            locateAudioBtn.style.display = "none";
            if (typeof showNotification === 'function') {
                showNotification("Đã kết nối file nhạc thành công!", "Định vị hoàn tất");
            }
        }
    });
}

if (songName) {
    // =========================================================
    // VS CODE STYLE MULTI-TAB WORKSPACE ENGINE
    // =========================================================
    const editorTabsList = document.getElementById("editorTabsList");
    const addTabBtn = document.getElementById("addTabBtn");

    let tabs = [];
    let activeTabId = null;
    let tabCounter = 1;

    function createTabObject(name = `Untitled-${tabCounter++}`) {
        return {
            id: `tab_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
            name: name,
            beats: [],
            undoStack: [],
            redoStack: [],
            selectedBeatsIndices: [],
            currentFile: null,
            currentArrayBuffer: null,
            audioUrl: "",
            currentTime: 0,
            zoomLevel: 1,
            playbackRate: 1.0,
            preservedPitch: true,
            lastSavedBeatsStr: "[]",
            needsLocateAudio: false
        };
    }

    function getActiveTab() {
        return tabs.find(t => t.id === activeTabId) || null;
    }

    function saveCurrentStateToTab() {
        const tab = getActiveTab();
        if (!tab) return;
        tab.name = currentProjectName;
        tab.beats = cloneBeats(beats);
        tab.undoStack = undoStack.map(s => ({
            beats: cloneBeats(s.beats),
            selectedIndices: [...(s.selectedIndices || [])]
        }));
        tab.redoStack = redoStack.map(s => ({
            beats: cloneBeats(s.beats),
            selectedIndices: [...(s.selectedIndices || [])]
        }));
        tab.selectedBeatsIndices = Array.from(selectedBeatsIndices);
        tab.currentFile = currentFile;
        tab.currentArrayBuffer = currentArrayBuffer;
        tab.audioUrl = audio.src || "";
        tab.currentTime = audio.currentTime || 0;
        tab.zoomLevel = zoomLevel;
        tab.playbackRate = playbackRate;
        tab.preservedPitch = preservedPitch;
        tab.lastSavedBeatsStr = lastSavedBeatsStr;

        const locBtn = document.getElementById("locateAudioBtn");
        tab.needsLocateAudio = Boolean(locBtn && locBtn.style.display !== "none");
    }

    function syncActiveTabToAdmin() {
        try {
            localStorage.setItem('beatEditor_beats', JSON.stringify(beats || []));
            localStorage.setItem('beatEditor_activeTabName', currentProjectName || 'Untitled');
        } catch (e) {
            console.warn('Không thể đồng bộ beat sang localStorage:', e);
        }
    }

    function loadTabStateToUI(tab) {
        if (!tab) return;

        audio.pause();
        setPlayBtnState(false);
        recording = false;
        if (recordBtn) recordBtn.classList.remove("is-recording");

        currentProjectName = tab.name;
        beats = cloneBeats(tab.beats);
        undoStack = tab.undoStack.map(s => ({
            beats: cloneBeats(s.beats),
            selectedIndices: [...(s.selectedIndices || [])]
        }));
        redoStack = tab.redoStack.map(s => ({
            beats: cloneBeats(s.beats),
            selectedIndices: [...(s.selectedIndices || [])]
        }));
        selectedBeatsIndices = new Set(tab.selectedBeatsIndices || []);
        currentFile = tab.currentFile;
        currentArrayBuffer = tab.currentArrayBuffer;
        zoomLevel = tab.zoomLevel || 1;
        playbackRate = tab.playbackRate || 1.0;
        preservedPitch = typeof tab.preservedPitch === "boolean" ? tab.preservedPitch : true;
        lastSavedBeatsStr = tab.lastSavedBeatsStr || "[]";

        const hasAudio = Boolean(tab.audioUrl);
        if (hasAudio) {
            if (audio.src !== tab.audioUrl) {
                audio.src = tab.audioUrl;
            }
            const restoreTime = () => {
                if (tab.currentTime > 0 && audio.duration) {
                    audio.currentTime = Math.min(tab.currentTime, audio.duration);
                }
                durationInfo.textContent = `${formatMinutesSeconds(audio.currentTime)} / ${formatMinutesSeconds(audio.duration)}`;
                applyZoom();
                applyPlaybackRate();
            };
            if (audio.readyState >= 1) restoreTime();
            else audio.addEventListener("loadedmetadata", restoreTime, { once: true });
        } else {
            audio.removeAttribute("src");
            audio.load();
            durationInfo.textContent = "--:-- / --:--";
            timeLabel.textContent = "00:00.000";
            timelinePlayhead.style.left = "0%";
        }

        playBtn.disabled = !hasAudio;
        recordBtn.disabled = !hasAudio;
        addCurrentBtn.disabled = !hasAudio;
        exportBtn.disabled = !hasAudio && beats.length === 0;
        resetBtn.disabled = !hasAudio && beats.length === 0;
        autoGenerateBtn.disabled = !hasAudio;
        if (saveMemoryBtn) saveMemoryBtn.disabled = !hasAudio && beats.length === 0;
        if (toStartBtn) toStartBtn.disabled = !hasAudio;
        if (prevBeatBtn) prevBeatBtn.disabled = !hasAudio;
        if (nextBeatBtn) nextBeatBtn.disabled = !hasAudio;
        if (prevFrameBtn) prevFrameBtn.disabled = !hasAudio;
        if (nextFrameBtn) nextFrameBtn.disabled = !hasAudio;

        const locBtn = document.getElementById("locateAudioBtn");
        if (locBtn) locBtn.style.display = tab.needsLocateAudio ? "inline-block" : "none";

        if (!hasAudio && beats.length === 0) {
            songName.innerHTML = `🎵 Chưa chọn bài hát`;
        } else {
            songName.innerHTML = `🎵 <strong>${currentProjectName}</strong> ${tab.needsLocateAudio ? '<span style="color:var(--warning); font-size:0.85em;">(Thiếu file nhạc)</span>' : ''} <span style="font-size: 0.8em; cursor: pointer;" title="Đổi tên bản lưu">✏️</span>`;
        }

        zoomSlider.value = zoomLevel;
        speedSlider.value = playbackRate;
        pitchToggleBtn.classList.toggle("active", preservedPitch);
        applyPlaybackRate();

        beatCount.textContent = `Beat: ${beats.length}`;
        const sName = getCleanSongName();
        const dataObj = { song: sName !== "Unknown Song" ? sName : "", beats: beats };
        output.value = beats.length > 0
            ? (exportMode === "oneline" ? JSON.stringify(dataObj) : JSON.stringify(dataObj, null, 2))
            : "";

        renderRuler();
        renderTimelineMarkers();
        updateSelectionIndicator();
        updateUndoRedoUI();
        // Reset mốc chuột phải của tab cũ để tránh dán nhầm vị trí
        lastTargetTimeForContext = audio.currentTime || 0;

        syncActiveTabToAdmin();

        // Thông báo nhỏ nếu đang có beat trong clipboard mang từ tab khác sang
        if (clipboardBeats.length > 0) {
            status.textContent = `Sẵn sàng (Clipboard đang giữ ${clipboardBeats.length} beat — nhấn Ctrl+V để dán)`;
            status.className = "active";
            return;
        }
        status.textContent = "Sẵn sàng";
        status.className = "";
    }

    function renderTabs() {
        if (!editorTabsList) return;
        editorTabsList.innerHTML = "";

        tabs.forEach(tab => {
            const isCurrent = tab.id === activeTabId;
            const tabDirty = isCurrent
                ? (JSON.stringify(beats) !== lastSavedBeatsStr && beats.length > 0)
                : (JSON.stringify(tab.beats) !== tab.lastSavedBeatsStr && tab.beats.length > 0);

            const el = document.createElement("div");
            el.className = `editor-tab${isCurrent ? " active" : ""}${tabDirty ? " is-dirty" : ""}`;
            el.dataset.tabId = tab.id;
            el.title = `${tab.name} (Nhấp đúp để đổi tên)`;

            el.innerHTML = `
            <span class="editor-tab-icon">🎵</span>
            <span class="editor-tab-title">${tab.name}</span>
            <span class="editor-tab-dirty" title="Có thay đổi chưa lưu"></span>
            <button class="editor-tab-close" title="Đóng tab">×</button>
        `;

            el.addEventListener("click", (e) => {
                if (e.target.classList.contains("editor-tab-close")) return;
                switchTab(tab.id);
            });

            el.addEventListener("dblclick", (e) => {
                if (e.target.classList.contains("editor-tab-close")) return;
                const newName = prompt("Đổi tên tab / bài hát:", tab.name);
                if (newName && newName.trim()) {
                    tab.name = newName.trim();
                    if (tab.id === activeTabId) {
                        currentProjectName = tab.name;
                        songName.innerHTML = `🎵 <strong>${currentProjectName}</strong> ${tab.needsLocateAudio ? '<span style="color:var(--warning); font-size:0.85em;">(Thiếu file nhạc)</span>' : ''} <span style="font-size: 0.8em; cursor: pointer;" title="Đổi tên bản lưu">✏️</span>`;
                        updateBeatList();
                    }
                    renderTabs();
                }
            });

            el.querySelector(".editor-tab-close").addEventListener("click", (e) => {
                e.stopPropagation();
                closeTab(tab.id);
            });
            // Nhấn chuột giữa vào tab để đóng (giống VS Code / Chrome)
            el.addEventListener("mousedown", (e) => {
                if (e.button === 1) {
                    e.preventDefault(); // Chặn icon cuộn trang mặc định của trình duyệt
                }
            });
            el.addEventListener("auxclick", (e) => {
                if (e.button === 1) {
                    e.preventDefault();
                    e.stopPropagation();
                    closeTab(tab.id);
                }
            });

            editorTabsList.appendChild(el);
        });
    }

    function addNewTab(name) {
        saveCurrentStateToTab();
        const newTab = createTabObject(name);
        tabs.push(newTab);
        activeTabId = newTab.id;
        loadTabStateToUI(newTab);
        renderTabs();
        return newTab;
    }

    function switchTab(tabId) {
        if (tabId === activeTabId) return;
        const target = tabs.find(t => t.id === tabId);
        if (!target) return;
        saveCurrentStateToTab();
        activeTabId = tabId;
        loadTabStateToUI(target);
        renderTabs();
    }

    function closeTab(tabId) {
        const idx = tabs.findIndex(t => t.id === tabId);
        if (idx === -1) return;

        const tab = tabs[idx];
        const tabIsDirty = tab.id === activeTabId
            ? isDirty()
            : (JSON.stringify(tab.beats) !== tab.lastSavedBeatsStr && tab.beats.length > 0);

        if (tabIsDirty) {
            const ok = confirm(`Tab "${tab.name}" có thay đổi chưa lưu. Bạn vẫn muốn đóng chứ?`);
            if (!ok) return;
        }

        if (tab.audioUrl && tab.audioUrl.startsWith("blob:")) {
            URL.revokeObjectURL(tab.audioUrl);
        }

        tabs.splice(idx, 1);

        if (tabs.length === 0) {
            const emptyTab = createTabObject("Untitled-1");
            tabs.push(emptyTab);
            activeTabId = emptyTab.id;
            loadTabStateToUI(emptyTab);
        } else if (activeTabId === tabId) {
            const nextTab = tabs[Math.max(0, idx - 1)];
            activeTabId = nextTab.id;
            loadTabStateToUI(nextTab);
        }

        renderTabs();
    }

    function initTabsSystem() {
        const firstTab = createTabObject("Untitled-1");
        tabs.push(firstTab);
        activeTabId = firstTab.id;
        renderTabs();
    }

    if (addTabBtn) {
        addTabBtn.addEventListener("click", () => addNewTab());
    }

    document.addEventListener("keydown", (e) => {
        const active = document.activeElement.tagName;
        if (active === "TEXTAREA" || active === "INPUT") return;
        if (e.altKey && e.key.toLowerCase() === "n") {
            e.preventDefault();
            addNewTab();
        } else if (e.altKey && e.key.toLowerCase() === "w") {
            e.preventDefault();
            if (activeTabId) closeTab(activeTabId);
        }
    });

    initTabsSystem();
    songName.addEventListener("click", () => {
        if (currentProjectName === "Unknown Song" && !currentFile && beats.length === 0) return;
        const newName = prompt("Nhập tên bản lưu mới (Save As - Tạo bản sao):", currentProjectName);
        if (newName && newName.trim() !== "") {
            currentProjectName = newName.trim();
            const hasMissing = document.getElementById("locateAudioBtn") && document.getElementById("locateAudioBtn").style.display !== "none";
            songName.innerHTML = `🎵 <strong>${currentProjectName}</strong> ${hasMissing ? '<span style="color:var(--warning); font-size:0.85em;">(Thiếu file nhạc)</span>' : ''} <span style="font-size: 0.8em; cursor: pointer;" title="Đổi tên bản lưu">✏️</span>`;

            updateBeatList();
            // Cập nhật lại giao diện Lịch sử nếu modal đang mở
            if (historyModal && historyModal.classList.contains("active")) {
                renderHistory();
            }
            if (typeof showNotification === 'function') {
                showNotification("Đã đổi tên và bắt đầu lưu vào bản ghi mới: " + currentProjectName, "Tạo bản sao thành công");
            }
        }
    });
}