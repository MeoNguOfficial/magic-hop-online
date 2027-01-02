// ============================================================
//  personalize.js — Personalization Manager
// ============================================================

(function () {
    const SEASON_PREVIEW_THEMES = {
        spring: {
            sky: ['#14202a', '#3a343d'],
            far: '#34433b',
            near: '#26392f',
            ground: '#1a2a23',
            road: '#101923',
            accent: '#ffc0da',
            trunk: '#563a32',
            foliage: ['#ed8fb9', '#ffc0d5', '#d2a0df']
        },
        summer: {
            sky: ['#10283a', '#39736a'],
            far: '#28604b',
            near: '#26734a',
            ground: '#1d4d34',
            road: '#101b20',
            accent: '#ffd36e',
            trunk: '#59402a',
            foliage: ['#398b4e', '#62aa4d', '#2f7542']
        },
        autumn: {
            sky: ['#241b2a', '#74452b'],
            far: '#70452d',
            near: '#8a4c29',
            ground: '#53321f',
            road: '#1b1719',
            accent: '#ffb65c',
            trunk: '#503326',
            foliage: ['#d87936', '#f0a642', '#ae4b32']
        },
        winter: {
            sky: ['#101d32', '#38536b'],
            far: '#59778c',
            near: '#a8c1d0',
            ground: '#7894a7',
            road: '#162331',
            accent: '#e7f6ff',
            trunk: '#4a5360',
            foliage: ['#7599aa', '#b6d2df', '#5c7d91']
        }
    };

    function buildSeasonTreeMarkup(x, theme, variant) {
        const foliage = theme.foliage[variant % theme.foliage.length];
        if (theme === SEASON_PREVIEW_THEMES.winter) {
            return `<g>
                <path d="M${x} 88V49" stroke="${theme.trunk}" stroke-width="4" />
                <path d="M${x} 25L${x - 18} 56H${x - 9}L${x - 25} 75H${x + 25}L${x + 9} 56H${x + 18}Z" fill="${foliage}" />
                <path d="M${x - 10} 48L${x} 32L${x + 10} 48M${x - 17} 67L${x} 51L${x + 17} 67" fill="none" stroke="#edf8ff" stroke-width="2.2" stroke-linecap="round" />
            </g>`;
        }

        const top = variant % 2 === 0 ? 48 : 54;
        const radius = variant % 2 === 0 ? 15 : 12;
        return `<g>
            <path d="M${x} 89V${top + 8}" stroke="${theme.trunk}" stroke-width="4" />
            <circle cx="${x}" cy="${top}" r="${radius}" fill="${foliage}" />
            <circle cx="${x - 10}" cy="${top + 7}" r="${radius * 0.72}" fill="${theme.foliage[(variant + 1) % theme.foliage.length]}" />
            <circle cx="${x + 10}" cy="${top + 7}" r="${radius * 0.72}" fill="${theme.foliage[(variant + 2) % theme.foliage.length]}" />
            ${theme === SEASON_PREVIEW_THEMES.spring
                ? `<circle cx="${x - 4}" cy="${top - 2}" r="2" fill="#fff1f7" /><circle cx="${x + 7}" cy="${top + 4}" r="1.7" fill="#fff1f7" />`
                : ''}
        </g>`;
    }

    function renderSeasonPreviews() {
        document.querySelectorAll('[data-season-preview]').forEach((preview) => {
            const season = preview.dataset.seasonPreview;
            const theme = SEASON_PREVIEW_THEMES[season];
            if (!theme) return;

            const previewKind = preview.dataset.previewKind;
            if (previewKind === 'background') {
                preview.innerHTML = `<img class="block w-full h-full object-cover" src="resources/seasons/${season}.svg" alt="" aria-hidden="true">`;
                return;
            }

            const treePositions = previewKind === 'environment'
                ? [24, 76, 284, 336]
                : [];
            const trees = treePositions
                .map((x, index) => buildSeasonTreeMarkup(x, theme, index))
                .join('');
            const sceneId = `season-preview-${season}-${previewKind}`;
            const seasonalDetails = season === 'autumn'
                ? `<path d="M76 25l4 4-4 4-4-4zM235 38l3 3-3 3-3-3z" fill="${theme.accent}" opacity=".8" />`
                : season === 'winter'
                    ? `<g fill="#eaf7ff" opacity=".8"><circle cx="72" cy="24" r="1.4" /><circle cx="122" cy="34" r="1" /><circle cx="255" cy="19" r="1.5" /><circle cx="300" cy="40" r="1" /></g>`
                    : season === 'spring'
                        ? `<g fill="${theme.accent}" opacity=".9"><circle cx="62" cy="32" r="1.5" /><circle cx="248" cy="26" r="1.2" /><circle cx="278" cy="43" r="1" /></g>`
                        : `<path d="M282 15v20M272 25h20M275 18l14 14M289 18l-14 14" stroke="#ffe59a" stroke-width="1" opacity=".7" />`;

            preview.innerHTML = `<svg class="block w-full h-full" viewBox="0 0 360 96" preserveAspectRatio="none" aria-hidden="true">
                <defs>
                    <linearGradient id="${sceneId}-sky" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0" stop-color="${theme.sky[0]}" />
                        <stop offset="1" stop-color="${theme.sky[1]}" />
                    </linearGradient>
                </defs>
                <rect width="360" height="96" fill="url(#${sceneId}-sky)" />
                <circle cx="286" cy="24" r="19" fill="${theme.accent}" opacity=".12" />
                <circle cx="286" cy="24" r="9" fill="${theme.accent}" opacity=".85" />
                <path d="M0 59Q48 42 94 56T188 55T282 52T360 57V96H0Z" fill="${theme.far}" />
                <path d="M0 69Q72 56 142 68T276 64T360 68V96H0Z" fill="${theme.near}" />
                ${trees}
                <path d="M0 88Q84 79 150 86T360 83V96H0Z" fill="${theme.ground}" />
                <path d="M146 61H214L302 96H58Z" fill="${theme.road}" />
                <path d="M146 61L72 96M214 61L288 96" stroke="${theme.accent}" stroke-width="1.2" opacity=".65" />
                <path d="M180 64V70M180 77V82M180 88V93" stroke="${theme.accent}" stroke-width="1.2" opacity=".55" />
                ${seasonalDetails}
            </svg>`;
        });
    }

    const PersonalizeManager = {
        init() {
            console.log("Personalize Manager initialized.");
            renderSeasonPreviews();

            const radios = document.querySelectorAll('input[name="selected-bg-style"]');
            const ballColorRadios = document.querySelectorAll('input[name="selected-ball-color"]');
            const ballPatternRadios = document.querySelectorAll('input[name="selected-ball-pattern"]');
            const environmentRadios = document.querySelectorAll('input[name="selected-environment"]');
            const mixPresetSelect = document.getElementById('personalize-mix-preset');
            const pulseStyleRadios = document.querySelectorAll('input[name="selected-pulse-style"]');
            const pulseCards = document.querySelectorAll('.bp-card[data-pulse-style]');
            const boundaryParticleStyleRadios = document.querySelectorAll('input[name="selected-boundary-particle-style"]');
            const boundaryParticleCards = document.querySelectorAll('.bp-card[data-particle-style]');

            const updateUI = () => {
                radios.forEach(radio => {
                    const card = radio.closest('.bg-option-card');
                    if (!card) return;
                    const dot = card.querySelector('.radio-dot div');
                    const border = card.querySelector('.radio-dot');

                    if (radio.checked) {
                        card.classList.add('border-cyan-400', 'shadow-[0_0_15px_rgba(6,182,212,0.15)]', 'bg-cyan-950/20');
                        card.classList.remove('border-cyan-500/20');
                        if (dot) {
                            dot.classList.remove('scale-0');
                            dot.classList.add('scale-100');
                        }
                        if (border) {
                            border.classList.add('border-cyan-400');
                            border.classList.remove('border-gray-600');
                        }
                    } else {
                        card.classList.remove('border-cyan-400', 'shadow-[0_0_15px_rgba(6,182,212,0.15)]', 'bg-cyan-950/20');
                        card.classList.add('border-cyan-500/20');
                        if (dot) {
                            dot.classList.remove('scale-100');
                            dot.classList.add('scale-0');
                        }
                        if (border) {
                            border.classList.remove('border-cyan-400');
                            border.classList.add('border-gray-600');
                        }
                    }
                });

                ballColorRadios.forEach(radio => {
                    const label = radio.closest('label');
                    const ring = label.querySelector('.ring-indicator');
                    if (radio.checked) {
                        label.classList.add('border-cyan-400');
                        label.classList.remove('border-gray-600');
                        if (ring) {
                            ring.classList.remove('scale-0', 'opacity-0');
                            ring.classList.add('scale-100', 'opacity-100');
                        }
                    } else {
                        label.classList.remove('border-cyan-400');
                        label.classList.add('border-gray-600');
                        if (ring) {
                            ring.classList.add('scale-0', 'opacity-0');
                            ring.classList.remove('scale-100', 'opacity-100');
                        }
                    }
                });

                const patternGrid = document.getElementById('ball-pattern-grid');
                if (patternGrid) {
                    const previewColorMap = {
                        dynamic: '#22d3ee',
                        cyan: '#00ffff',
                        pink: '#ff00ff',
                        yellow: '#ffff00',
                        white: '#ffffff'
                    };
                    patternGrid.style.color = previewColorMap[selectedBallColor] || '#22d3ee';
                }

                ballPatternRadios.forEach(radio => {
                    const card = radio.closest('.bg-option-card');
                    if (!card) return;
                    const dot = card.querySelector('.radio-dot div');
                    const border = card.querySelector('.radio-dot');

                    if (radio.checked) {
                        card.classList.add('border-cyan-400', 'shadow-[0_0_15px_rgba(6,182,212,0.15)]', 'bg-cyan-950/20');
                        card.classList.remove('border-cyan-500/20');
                        if (dot) {
                            dot.classList.remove('scale-0');
                            dot.classList.add('scale-100');
                        }
                        if (border) {
                            border.classList.add('border-cyan-400');
                            border.classList.remove('border-gray-600');
                        }
                    } else {
                        card.classList.remove('border-cyan-400', 'shadow-[0_0_15px_rgba(6,182,212,0.15)]', 'bg-cyan-950/20');
                        card.classList.add('border-cyan-500/20');
                        if (dot) {
                            dot.classList.remove('scale-100');
                            dot.classList.add('scale-0');
                        }
                        if (border) {
                            border.classList.remove('border-cyan-400');
                            border.classList.add('border-gray-600');
                        }
                    }
                });

                environmentRadios.forEach(radio => {
                    const card = radio.closest('.bg-option-card');
                    if (!card) return;
                    const dot = card.querySelector('.radio-dot div');
                    const border = card.querySelector('.radio-dot');

                    if (radio.checked) {
                        card.classList.add('border-cyan-400', 'shadow-[0_0_15px_rgba(6,182,212,0.15)]', 'bg-cyan-950/20');
                        card.classList.remove('border-cyan-500/20');
                        if (dot) {
                            dot.classList.remove('scale-0');
                            dot.classList.add('scale-100');
                        }
                        if (border) {
                            border.classList.add('border-cyan-400');
                            border.classList.remove('border-gray-600');
                        }
                    } else {
                        card.classList.remove('border-cyan-400', 'shadow-[0_0_15px_rgba(6,182,212,0.15)]', 'bg-cyan-950/20');
                        card.classList.add('border-cyan-500/20');
                        if (dot) {
                            dot.classList.remove('scale-100');
                            dot.classList.add('scale-0');
                        }
                        if (border) {
                            border.classList.remove('border-cyan-400');
                            border.classList.add('border-gray-600');
                        }
                    }
                });

                pulseCards.forEach(card => {
                    const style = card.dataset.pulseStyle;
                    const isSelected = (style === selectedPulseStyle);
                    card.classList.toggle('on', isSelected);
                    card.setAttribute('aria-checked', isSelected ? 'true' : 'false');
                    const radio = card.querySelector('input[name="selected-pulse-style"]');
                    if (radio) {
                        radio.checked = isSelected;
                    }
                });

                boundaryParticleCards.forEach(card => {
                    const style = card.dataset.particleStyle;
                    const isSelected = (style === selectedBoundaryParticleStyle);
                    card.classList.toggle('on', isSelected);
                    card.setAttribute('aria-checked', isSelected ? 'true' : 'false');
                    const radio = card.querySelector('input[name="selected-boundary-particle-style"]');
                    if (radio) {
                        radio.checked = isSelected;
                    }
                });
            };

            const syncSettingFromStorage = (storageKey, fallbackValue) => {
                const stored = localStorage.getItem(storageKey);
                return (stored !== null && stored !== '') ? stored : fallbackValue;
            };

            selectedBackground = syncSettingFromStorage('selectedBackground', typeof selectedBackground !== 'undefined' ? selectedBackground : 'default');
            selectedBallColor = syncSettingFromStorage('selectedBallColor', typeof selectedBallColor !== 'undefined' ? selectedBallColor : 'dynamic');
            selectedBallPattern = syncSettingFromStorage('selectedBallPattern', typeof selectedBallPattern !== 'undefined' ? selectedBallPattern : 'solid');
            selectedEnvironment = syncSettingFromStorage('selectedEnvironment', typeof selectedEnvironment !== 'undefined' ? selectedEnvironment : 'void');
            if (selectedEnvironment === 'city' || selectedEnvironment === 'ricefield') {
                selectedEnvironment = selectedEnvironment === 'city' ? 'city_day' : 'rice_green';
                localStorage.setItem('selectedEnvironment', selectedEnvironment);
            }
            selectedPulseStyle = syncSettingFromStorage('selectedPulseStyle', typeof selectedPulseStyle !== 'undefined' ? selectedPulseStyle : 'wave');
            selectedBoundaryParticleStyle = syncSettingFromStorage('selectedBoundaryParticleStyle', typeof selectedBoundaryParticleStyle !== 'undefined' ? selectedBoundaryParticleStyle : 'wave');

            window.selectedBackground = selectedBackground;
            window.selectedBallColor = selectedBallColor;
            window.selectedBallPattern = selectedBallPattern;
            window.selectedEnvironment = selectedEnvironment;
            window.selectedPulseStyle = selectedPulseStyle;
            window.selectedBoundaryParticleStyle = selectedBoundaryParticleStyle;

            const bindRadioGroup = (radioList, currentValue, storageKey, setGlobal, onApply) => {
                let found = false;
                radioList.forEach(radio => {
                    if (radio.value === currentValue) {
                        radio.checked = true;
                        found = true;
                    }
                    if (!radio._personalizeBound) {
                        radio._personalizeBound = true;
                        radio.addEventListener('change', (e) => {
                            if (e.target.checked) {
                                setGlobal(e.target.value);
                                localStorage.setItem(storageKey, e.target.value);
                                updateUI();
                                if (window.UIAnimator && typeof window.UIAnimator.popElement === 'function') {
                                    window.UIAnimator.popElement(e.target.closest('label'));
                                }
                                if (onApply) onApply();
                            }
                        });
                    }
                });
                if (!found && radioList.length > 0) {
                    const fallback = radioList[0].value;
                    radioList[0].checked = true;
                    setGlobal(fallback);
                    localStorage.setItem(storageKey, fallback);
                }
            };

            bindRadioGroup(
                radios,
                selectedBackground,
                'selectedBackground',
                (val) => { selectedBackground = val; window.selectedBackground = val; },
                () => { if (typeof window.updateBackgroundStyle === 'function') window.updateBackgroundStyle(); }
            );

            bindRadioGroup(
                ballColorRadios,
                selectedBallColor,
                'selectedBallColor',
                (val) => { selectedBallColor = val; window.selectedBallColor = val; },
                () => { if (typeof window.updateBallCustomization === 'function') window.updateBallCustomization(); }
            );

            bindRadioGroup(
                ballPatternRadios,
                selectedBallPattern,
                'selectedBallPattern',
                (val) => { selectedBallPattern = val; window.selectedBallPattern = val; },
                () => { if (typeof window.updateBallCustomization === 'function') window.updateBallCustomization(); }
            );

            bindRadioGroup(
                environmentRadios,
                selectedEnvironment,
                'selectedEnvironment',
                (val) => { selectedEnvironment = val; window.selectedEnvironment = val; },
                () => { if (typeof window.updateEnvironment === 'function') window.updateEnvironment(); }
            );

            const mixPresets = {
                season_spring: ['season_spring', 'season_spring'],
                season_summer: ['season_summer', 'season_summer'],
                season_autumn: ['season_autumn', 'season_autumn'],
                season_winter: ['season_winter', 'season_winter'],
                city_day: ['city_day', 'city_day'],
                city_night: ['city_night', 'city_night'],
                rice_green: ['rice_green', 'rice_green'],
                rice_ripe: ['rice_ripe', 'rice_ripe'],
                event_tet: ['event_tet', 'event_tet'],
                event_valentine: ['event_valentine', 'event_valentine'],
                event_halloween: ['event_halloween', 'event_halloween'],
                scene_japan: ['scene_japan', 'scene_japan'],
                scene_mountain: ['scene_mountain', 'scene_mountain']
            };
            if (mixPresetSelect && !mixPresetSelect._personalizeBound) {
                mixPresetSelect._personalizeBound = true;
                mixPresetSelect.addEventListener('change', () => {
                    const preset = mixPresets[mixPresetSelect.value];
                    if (!preset) return;

                    const backgroundRadio = Array.from(radios).find(radio => radio.value === preset[0]);
                    const environmentRadio = Array.from(environmentRadios).find(radio => radio.value === preset[1]);
                    if (!backgroundRadio || !environmentRadio) {
                        console.error(`[Personalize] Missing background or environment option for mix "${mixPresetSelect.value}".`);
                        return;
                    }

                    backgroundRadio.checked = true;
                    backgroundRadio.dispatchEvent(new Event('change', { bubbles: true }));
                    environmentRadio.checked = true;
                    environmentRadio.dispatchEvent(new Event('change', { bubbles: true }));
                });
            }

            const bindStyleGroup = (cards, radioList, datasetKey, currentValue, storageKey, setGlobal, onApply, fallbackDefault) => {
                cards.forEach(card => {
                    if (!card._personalizeBound) {
                        card._personalizeBound = true;
                        card.addEventListener('click', () => {
                            const style = card.dataset[datasetKey];
                            if (!style) return;
                            setGlobal(style);
                            localStorage.setItem(storageKey, style);
                            if (onApply) onApply();
                            updateUI();
                            if (window.UIAnimator && typeof window.UIAnimator.popElement === 'function') {
                                window.UIAnimator.popElement(card);
                            }
                        });
                    }
                });

                let found = false;
                radioList.forEach(radio => {
                    if (radio.value === currentValue) {
                        radio.checked = true;
                        found = true;
                    }
                    if (!radio._personalizeBound) {
                        radio._personalizeBound = true;
                        radio.addEventListener('change', (e) => {
                            if (e.target.checked) {
                                setGlobal(e.target.value);
                                localStorage.setItem(storageKey, e.target.value);
                                if (onApply) onApply();
                                updateUI();
                            }
                        });
                    }
                });

                if (!found && (radioList.length > 0 || cards.length > 0)) {
                    setGlobal(fallbackDefault);
                    localStorage.setItem(storageKey, fallbackDefault);
                    if (onApply) onApply();
                }
            };

            bindStyleGroup(
                pulseCards,
                pulseStyleRadios,
                'pulseStyle',
                selectedPulseStyle,
                'selectedPulseStyle',
                (val) => { selectedPulseStyle = val; window.selectedPulseStyle = val; },
                () => { if (typeof window.initPulseStyleForBeatmap === 'function') window.initPulseStyleForBeatmap(); },
                'wave'
            );

            bindStyleGroup(
                boundaryParticleCards,
                boundaryParticleStyleRadios,
                'particleStyle',
                selectedBoundaryParticleStyle,
                'selectedBoundaryParticleStyle',
                (val) => { selectedBoundaryParticleStyle = val; window.selectedBoundaryParticleStyle = val; },
                () => { if (typeof window.initBoundaryParticleStyleForBeatmap === 'function') window.initBoundaryParticleStyleForBeatmap(); },
                'wave'
            );

            // Initialize UI styling
            updateUI();

            // Initialize sub-tabs navigation (matching Settings panel UX)
            this.initTabs();

            // Trigger translation on load to localize injected markup
            if (typeof applyTranslations === 'function') {
                applyTranslations();
            }
        },

        switchTab(targetId) {
            const tabsContainer = document.querySelector('.personalize-tabs-container');
            const tabBtns = Array.from(document.querySelectorAll('#panel-personalize .tab-btn[data-personalize-tab]'));
            const tabPanes = Array.from(document.querySelectorAll('#personalize-tab-contents .tab-pane'));
            const targetBtn = document.querySelector(`#panel-personalize .tab-btn[data-personalize-tab="${targetId}"]`);
            const targetPane = document.getElementById(targetId);
            if (!targetPane) return;

            if (window.UIAnimator && typeof window.UIAnimator.switchDirectionalTab === 'function') {
                window.UIAnimator.switchDirectionalTab({
                    tabsContainer,
                    buttons: tabBtns,
                    targetBtn,
                    panes: tabPanes,
                    targetPane,
                    scrollContainer: '#personalize-tab-contents',
                    variant: 'subtab',
                    slideOffset: 20,
                    exitOffset: 16,
                    exitDuration: 85,
                    duration: 190,
                    staggerSelector: 'label',
                    staggerStep: 18,
                    maxAnimated: 14,
                    onAfterShow: () => {
                        if (typeof window.adjustTabsKerning === 'function') {
                            window.adjustTabsKerning();
                        }
                    }
                });
            } else {
                tabBtns.forEach(b => b.classList.remove('active'));
                if (targetBtn) targetBtn.classList.add('active');

                tabPanes.forEach(pane => {
                    pane.classList.add('hidden');
                    pane.classList.remove('active');
                });
                targetPane.classList.remove('hidden');
                targetPane.classList.add('active');

                const contentsEl = document.getElementById('personalize-tab-contents');
                if (contentsEl) contentsEl.scrollTop = 0;

                targetPane.style.opacity = 1;
                targetPane.style.transform = 'none';
            }

            if (typeof window.adjustTabsKerning === 'function') {
                setTimeout(window.adjustTabsKerning, 50);
            }
        },

        initTabs() {
            const tabsContainer = document.querySelector('.personalize-tabs-container');
            const tabBtns = document.querySelectorAll('#panel-personalize .tab-btn[data-personalize-tab]');
            tabBtns.forEach(btn => {
                if (btn._personalizeTabBound) return;
                btn._personalizeTabBound = true;
                btn.addEventListener('click', () => {
                    if (tabsContainer && tabsContainer._wasDragged) return;
                    const targetId = btn.dataset.personalizeTab;
                    if (targetId) this.switchTab(targetId);
                });
            });

            if (window.UIAnimator && typeof window.UIAnimator.syncAllTabIndicators === 'function') {
                window.UIAnimator.syncAllTabIndicators(true);
            }

            if (tabsContainer) {
                if (window.UIAnimator && typeof window.UIAnimator.bindHorizontalScrollOnly === 'function') {
                    window.UIAnimator.bindHorizontalScrollOnly(tabsContainer);
                }
            }
        }
    };

    window.PersonalizeManager = PersonalizeManager;

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => PersonalizeManager.init());
    } else {
        PersonalizeManager.init();
    }
})();
