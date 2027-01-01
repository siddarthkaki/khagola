// Copyright 2026 Siddarth Kaki
// SPDX-License-Identifier: Apache-2.0

/**
 * Jyotisha Siddhanta Planetarium — Interactive Application Controller
 *
 * Connects:
 *   - Browser-native NASA SPICE reader (kernels/de432s.bsp + latest_leapseconds.tls)
 *   - JyotishaEngine (Panchanga, Ayanamsa, Sunrise/Vasara, True/Mean Rahu-Ketu)
 *   - PlanetariumScene (Interactive Three.js 3D planetarium)
 *   - Desktop & Mobile responsive controls, timeline playback, and guided presets
 */

import { SpiceLSK, SpiceSPK, SpicePCK, SpicePCKPool, SEC_PER_DAY } from './spice-reader.js';
import {
  JyotishaEngine,
  AYANAMSA_SYSTEMS,
  OBSERVER_PRESETS,
  ASTRONOMICAL_PRESETS,
  getObserverLocalTime,
  formatDMS,
} from './jyotisha-engine.js';
import { PlanetariumScene } from './planetarium-scene.js';
import { GLOSSARY_CATEGORIES, GLOSSARY_TERMS, normalizeGlossaryQuery } from './glossary-db.js';
import { GuidedTour } from './tour.js';

const $ = (id) => document.getElementById(id);

const CONCEPT_TIPS = {
  overview: {
    badge: 'bhūkendrikam — Geocentric Frame',
    body: 'Earth sits at the origin of a geocentric ecliptic reference frame with the Sun and Moon plotted along true 3D direction vectors (not to scale). Drag to orbit; tap any pañcāṅgam card to isolate its geometry.',
  },
  tithi: {
    badge: 'tithiḥ (12°) & karaṇam (6°)',
    body: 'The teal wedge sweeps the ecliptic elongation (λ☽ − λ☉) from the Sun to the Moon. Each 12° spoke is one tithiḥ (each 6° is one karaṇam) — completely invariant to ayanāṁśaḥ!',
  },
  nakshatra: {
    badge: '12 rāśayaḥ (Gold) & 27 nakṣatrāṇi (Cyan)',
    body: 'Inner gold ring = 12 rāśayaḥ (30° each, gold ray from Sun). Outer cyan ring = 27 nakṣatrāṇi (13°20′ each, cyan ray from Moon). Green arc = ~24.2° ayanāṁśaḥ offset from the Vernal Equinox.',
  },
  yoga: {
    badge: 'yogaḥ = (λ☉ + λ☽) mod 360°',
    body: 'The magenta ray points to the geometric sum of the Sun’s and Moon’s sidereal longitudes around the 27-sector circle — moving ~14.2° per day (roughly one yogaḥ per ~22.5 hours).',
  },
  vasara: {
    badge: 'vāsaraḥ (Sunrise-to-Sunrise)',
    body: 'Watch the cyan observer pin rotate across Earth’s dawn terminator. Traditional Vedic vāsaraḥ begins at local sunrise, not midnight — try stepping hours around dawn!',
  },
  nodes: {
    badge: 'rāhuḥ ☊ & ketuḥ ☋ (Orbital Nodes)',
    body: 'The Moon’s ~5.14°-tilted orbital plane pierces the Ecliptic along the purple dashed Line of Nodes. Eclipses happen only when amāvāsyā or pūrṇimā occurs near rāhuḥ or ketuḥ!',
  },
  heliocentric: {
    badge: 'sūryakendrikam — Heliocentric Frame',
    body: 'Sun sits at the center with Mercury, Venus, Earth + Moon, Mars, Jupiter, and Saturn on their tilted orbital planes (not to scale). Dashed crimson lines link Earth to vakrī planets.',
  },
  'helio-overview': {
    badge: 'sūryakendrikam — Heliocentric Frame',
    body: 'Sun sits at the center with Mercury, Venus, Earth + Moon, Mars, Jupiter, and Saturn on their tilted orbital planes (not to scale). Dashed crimson lines link Earth to vakrī planets.',
  },
  'helio-vakri': {
    badge: 'vakragatiḥ — Apparent Retrograde Motion',
    body: 'Apparent westward motion arises from the changing geometry of Earth’s and a planet’s relative orbital motion — swinging the Earth-to-planet line of sight backward near inferior conjunction for inner planets (budhaḥ, śukraḥ) and near opposition for outer planets (maṅgalaḥ, bṛhaspatiḥ, śaniḥ). Dashed crimson lines mark each currently vakrī planet.',
  },
  'helio-seasons': {
    badge: 'Seasons & Earth’s ~23.44° Axial Tilt',
    body: 'Over each year, Earth’s spin axis maintains a nearly constant ~23.44° tilt (changing gradually via precession, nutation, and long-term obliquity cycles) — leaning away from the Sun at December Solstice (start of tropical uttarāyaṇam) and toward the Sun at June Solstice (start of dakṣiṇāyanam).',
  },
  'helio-eclipses': {
    badge: 'Eclipse Seasons — Nodal Line vs. Sun',
    body: 'As Earth orbits the Sun, the Moon’s tilted orbital plane keeps its line of nodes (rāhuḥ ☊ – ketuḥ ☋) pointing in a nearly fixed direction. Only twice each ~346.6-day eclipse year (every ~173.3 days), when Earth crosses the two highlighted arcs so the nodal line points through the Sun, can sūryagrahaṇam or candragrahaṇam occur.',
  },
  horizon: {
    badge: 'khagoladarśanam — Local Sky Dome',
    body: 'Observer-centered local sky dome showing the sky overhead from your location. The inner dome holds the navagrahāḥ; the outer dome holds the 12 rāśayaḥ, 27 yogatārāḥ, background stars, and rising lagnam.',
  },
  'sky-overview': {
    badge: 'khagoladarśanam — Local Sky Dome',
    body: 'Observer-centered local sky dome showing the sky overhead from your location. The inner dome holds the navagrahāḥ; the outer dome holds the 12 rāśayaḥ, 27 yogatārāḥ, background stars, and rising lagnam.',
  },
  'sky-lagnam': {
    badge: 'lagnam — Rising Eastern rāśiḥ',
    body: 'The teal reticle marks where the ecliptic (krāntivṛttam) pierces your Eastern horizon, highlighted with its full 30° rising rāśiḥ ribbon. Play at 1 hr / s to watch all 12 rāśayaḥ rise over one sidereal day.',
  },
  'sky-ayanam': {
    badge: 'uttarāyaṇam & dakṣiṇāyanam — Solstice Horizon Swing',
    body: 'Over each year, the Sun’s rising point marches north along the Eastern horizon from Dec Solstice to Jun Solstice (uttarāyaṇam ↑ N), then south back to Dec Solstice (dakṣiṇāyanam ↓ S). Press Play (☀ Sunrise Lock) or step ±1d!',
  },
  'sky-dhruva': {
    badge: 'dhruvaḥ & Diurnal Sky Rotation',
    body: 'The Celestial Pole (dhruvaḥ) sits fixed on the N–S meridian at an altitude equal to your latitude φ. Every star and planet spins daily around dhruvaḥ parallel to nāḍīvṛttam while the tilted ecliptic rocks ±23.44°.',
  },
  'sky-nakshatra': {
    badge: 'nakṣatram & rāśiḥ — Outer Sky Dome',
    body: 'All 12 sidereal 30° rāśiḥ extent arcs, 27 classical yogatārāḥ anchor stars (true sky positions and spectral colors), and Vedic nakṣatram star groups overhead, rotating with Earth’s sidereal spin.',
  },
};

const STORAGE_LOC_KEY = 'jyotisha.observer.v1';
const STORAGE_AUTO_GEO_KEY = 'jyotisha.geoAuto.v1';
const STORAGE_SCRIPT_KEY = 'jyotisha.script.v1';
const STORAGE_LABEL_SCALE_KEY = 'jyotisha.labelScale.v1';
const STORAGE_MASA_KEY = 'jyotisha.masaSystem.v1';
const STORAGE_FEATURES_KEY = 'jyotisha.features.v1';

const DEFAULT_FEATURES = {
  labels: true,
  rashis: true,
  nakshatras: true,
  nakStars: true,
  nodes: true,
  navagrahas: false,
  stars: true,
  celEq: true,
  ayanaArc: true,
  skyGlow: true,
};

const DEFAULT_LABEL_SCALES = {
  iast: 1.0,
  deva: 1.25,
};

const DEFAULT_FRAME_SPEEDS = {
  geocentric: 86400,   // 1 day / s
  heliocentric: 86400, // 1 day / s
  horizon: 3600,       // 1 hr / s (diurnal sky rotation)
};

const DEFAULT_FRAME_FOCUS = {
  geocentric: 'overview',
  heliocentric: 'helio-overview',
  horizon: 'sky-overview',
};

function frameForMode(mode) {
  if (typeof mode === 'string' && mode.startsWith('helio-')) return 'heliocentric';
  if (typeof mode === 'string' && mode.startsWith('sky-')) return 'horizon';
  return 'geocentric';
}

const state = {
  spk: null,
  lsk: null,
  pck: null,
  kernelName: 'de432s.bsp',
  pckKernelName: 'earth_latest_high_prec.bpc (+ 1962–2026)',
  engine: null,
  scene: null,
  et: 0,
  minEt: -1579435200,
  maxEt: 1577966400,
  playing: false,
  direction: 1, // +1 forward, -1 reverse
  speedSecPerSec: 86400, // synced per reference frame
  sunriseLock: false,
  sunriseStepAccum: 0,
  frameSpeeds: { ...DEFAULT_FRAME_SPEEDS },
  frameFocus: { ...DEFAULT_FRAME_FOCUS },
  focusMode: 'overview',
  frameMode: 'geocentric', // 'geocentric' | 'heliocentric' | 'horizon'
  activeTab: 'panchanga',
  urlTabOverride: null,
  scriptMode: 'iast', // 'deva' | 'iast'
  labelScales: { ...DEFAULT_LABEL_SCALES },
  ayanamsa: 'lahiri',
  masaSystem: 'amanta', // 'amanta' | 'purnimanta'
  topocentric: false,
  showLabels: DEFAULT_FEATURES.labels,
  showNavagrahas: DEFAULT_FEATURES.navagrahas,
  showRashis: DEFAULT_FEATURES.rashis,
  showNakshatras: DEFAULT_FEATURES.nakshatras,
  showNakStars: DEFAULT_FEATURES.nakStars,
  showNodes: DEFAULT_FEATURES.nodes,
  showStars: DEFAULT_FEATURES.stars,
  showCelEq: DEFAULT_FEATURES.celEq,
  showAyanaArc: DEFAULT_FEATURES.ayanaArc,
  showSkyGlow: DEFAULT_FEATURES.skyGlow,
  observer: { ...OBSERVER_PRESETS[0] },
  geoAutoPoll: false,
  geoWatchId: null,
  glossaryCat: 'all',
  lastSunriseDate: null,
  lastFrameMs: 0,
  lastUiUpdateMs: 0,
  lastBoundaryCalcMs: 0,
  pendingEnsure: false,
  sheetHeightPx: null, // mobile free-drag overlay drawer height in px
  sheetHeightRatio: 0.38,
  sheetDragging: false,
  sheetSuppressTabClick: false,
};

// ---------------------------------------------------------------------------
// Formatting Helpers (DST-Aware IANA Local Time)
// ---------------------------------------------------------------------------

function formatTimeForObserver(date, observer) {
  if (!date) return '—';
  const lt = getObserverLocalTime(date, observer);
  return `${String(lt.hour).padStart(2, '0')}:${String(lt.minute).padStart(2, '0')}`;
}

function formatTimeSecForObserver(date, observer) {
  if (!date) return '—';
  const lt = getObserverLocalTime(date, observer);
  const sec = date.getUTCSeconds();
  return `${String(lt.hour).padStart(2, '0')}:${String(lt.minute).padStart(2, '0')}:${String(sec).padStart(2, '0')} ${lt.tzName}`;
}

function formatDateTimeForObserver(date, observer) {
  if (!date) return '—';
  const lt = getObserverLocalTime(date, observer);
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const mo = months[lt.month - 1];
  return `${lt.year} ${mo} ${String(lt.day).padStart(2, '0')} ${String(lt.hour).padStart(2, '0')}:${String(lt.minute).padStart(2, '0')} ${lt.tzName}`;
}

function formatLatLonShort(lat, lon) {
  const ns = lat >= 0 ? 'N' : 'S';
  const ew = lon >= 0 ? 'E' : 'W';
  return `${Math.abs(lat).toFixed(2)}°${ns}, ${Math.abs(lon).toFixed(2)}°${ew}`;
}

function formatDinamana(mins) {
  if (mins == null) return '—';
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${h}h ${String(m).padStart(2, '0')}m`;
}

function formatUtcIsoShort(date) {
  return date.toISOString().slice(0, 16).replace('T', ' ') + ' UTC';
}

function toDatetimeLocalUtc(date) {
  return date.toISOString().slice(0, 16);
}

function renderMoonPhaseSVG(elongationDeg) {
  const svg = $('moon-phase-svg');
  if (!svg) return;
  const r = 16;
  const cx = 20, cy = 20;
  const rad = (elongationDeg * Math.PI) / 180;
  const waxing = elongationDeg <= 180;
  const cosE = Math.cos(rad);
  const rx = Math.abs(cosE) * r;

  // Lit hemisphere path
  const sweepOuter = waxing ? 1 : 0;
  const sweepInner = waxing ? (cosE >= 0 ? 0 : 1) : (cosE >= 0 ? 1 : 0);

  svg.innerHTML = `
    <circle cx="${cx}" cy="${cy}" r="${r}" fill="#15203a" stroke="rgba(180,210,255,0.4)" stroke-width="1.2"/>
    <path d="M ${cx} ${cy - r} A ${r} ${r} 0 0 ${sweepOuter} ${cx} ${cy + r} A ${rx.toFixed(2)} ${r} 0 0 ${sweepInner} ${cx} ${cy - r} Z" fill="#f5e6be"/>
  `;
}

// ---------------------------------------------------------------------------
// Initialization
// ---------------------------------------------------------------------------

async function init() {
  const statusEl = $('loading-status');
  const progressEl = $('loading-progress');

  try {
    progressEl.style.width = '25%';
    state.lsk = await SpiceLSK.fromUrl('kernels/latest_leapseconds.tls');

    progressEl.style.width = '55%';
    const [spk, latestPck] = await Promise.all([
      SpiceSPK.fromUrl('kernels/de432s.bsp'),
      SpicePCK.fromUrl('kernels/earth_latest_high_prec.bpc').catch((err) => {
        console.warn('[Jyotisha PCK optional fallback]', err);
        return null;
      }),
    ]);
    state.spk = spk;
    if (latestPck) {
      const pool = new SpicePCKPool();
      pool.addLoaded(latestPck, 'earth_latest_high_prec.bpc');
      // Lazy-loaded historical Earth PCK (0 bytes fetched unless visiting 1962–1999)
      pool.addLazyUrl(
        'kernels/earth_620120_260806.bpc',
        'earth_620120_260806.bpc',
        -1197547158.816,
        839419269.183,
        12274688
      );
      state.pck = pool;
    } else {
      state.pck = null;
    }
    [state.minEt, state.maxEt] = state.spk.getCoverage();

    // Start at current time clamped inside DE432s coverage (1950–2050)
    const nowEt = state.lsk.dateToEt(Date.now());
    state.et = clampEt(nowEt);

    // Restore saved preferences & URL feature overrides before initial SPK prefetch
    restoreLocationPreferences();

    progressEl.style.width = '82%';
    const needPlanetsInit = state.showNavagrahas || state.frameMode === 'heliocentric' || state.frameMode === 'horizon';
    const initPlanetTargets = needPlanetsInit ? state.spk.getClassicalPlanetTargets() : [];
    const initSpkTargets = initPlanetTargets.length ? [3, 10, 301, 399, ...initPlanetTargets] : [3, 10, 301, 399];
    const initSpan = needPlanetsInit ? 130 * SEC_PER_DAY : 60 * SEC_PER_DAY;
    const winTasks = [state.spk.ensureWindow(state.et - initSpan, state.et + initSpan, initSpkTargets)];
    if (state.pck) {
      winTasks.push(state.pck.ensureWindow(state.et - 60 * SEC_PER_DAY, state.et + 60 * SEC_PER_DAY));
    }
    await Promise.all(winTasks);

    // Ensure self-hosted Noto Serif / Devanagari / Noto Sans fonts are ready before rendering 3D canvas labels
    if (document.fonts && document.fonts.load) {
      await Promise.allSettled([
        document.fonts.load('600 24px "Noto Serif"'),
        document.fonts.load('600 24px "Noto Serif Devanagari"'),
        document.fonts.load('500 18px "Noto Sans"'),
      ]);
      await document.fonts.ready;
    }

    state.engine = new JyotishaEngine(state.spk, state.lsk, state.pck);
    state.scene = new PlanetariumScene($('planetarium-canvas'), state.scriptMode, getActiveLabelScale());

    populateStaticControls();
    bindEvents();
    applyScriptMode(state.scriptMode, false);
    syncMasaSystemUI();
    applyFeatureTogglesToUI();
    // Keep the floating concept tip collapsed by default on compact mobile screens
    if (isMobileViewport()) {
      $('concept-hud').classList.add('collapsed');
      $('btn-hud-collapse').textContent = '+';
      syncMobileSheetLayout(false);
    }
    updateSpiceBadge();
    // Ensure initial focusMode matches active reference frame
    if (frameForMode(state.focusMode) !== state.frameMode) {
      state.focusMode = DEFAULT_FRAME_FOCUS[state.frameMode];
    }
    state.frameFocus[state.frameMode] = state.focusMode;
    setFocusMode(state.focusMode, false);
    const defaultTabForFrame = state.frameMode === 'heliocentric'
      ? 'navagrahas'
      : (state.focusMode === 'nodes' ? 'navagrahas' : 'panchanga');
    const initialTab = state.urlTabOverride || defaultTabForFrame;
    switchTab(initialTab);
    refreshFrame(true);
    if (state.focusMode && state.scene) {
      state.scene.setCameraPreset(state.focusMode);
    }
    if (!state.urlTabOverride && state.frameMode === 'horizon') {
      scrollToHorizonCard(false);
    }
    if (!state.urlLocOverride) initAutoGeolocation();

    progressEl.style.width = '100%';
    setTimeout(() => {
      $('loading-overlay').classList.add('hidden');
      state.scene.resize();
    }, 180);

    // Initialize Guided Introductory Tour (auto-runs once on first visit unless opening a permalink)
    state.tour = new GuidedTour({
      getScriptMode: () => state.scriptMode,
      isMobile: () => isMobileViewport(),
      captureState: () => ({
        tab: state.activeTab,
        sidebarCollapsed: $('inspector-panel')?.classList.contains('collapsed') || false,
        sheetHeightPx: state.sheetHeightPx,
      }),
      prepareStep: (step) => {
        $('label-popover')?.classList.add('hidden');
        const isMob = isMobileViewport();
        const targetTab = isMob ? (step.mobileTab || step.tab) : step.tab;
        if (targetTab) {
          const panel = $('inspector-panel');
          if (panel && panel.classList.contains('collapsed')) {
            panel.classList.remove('collapsed');
            state.scene?.resize();
            syncPhenomenonStripCenter();
          }
          switchTab(targetTab);
          const scroller = document.querySelector('.panel-scroll');
          if (scroller) scroller.scrollTop = 0;
        }
        if (isMob) {
          const { wsH } = getMobileSheetBounds();
          if (step.expandMobile) {
            setMobileSheetHeight(Math.round(wsH * 0.48), { animate: false });
          } else if (step.collapseMobile) {
            setMobileSheetHeight(Math.round(wsH * 0.24), { animate: false });
          }
        }
      },
      onFinish: ({ savedState }) => {
        if (savedState?.tab && savedState.tab !== state.activeTab) {
          switchTab(savedState.tab);
        }
        if (savedState?.sidebarCollapsed) {
          $('inspector-panel')?.classList.add('collapsed');
          state.scene?.resize();
          syncPhenomenonStripCenter();
        }
        if (isMobileViewport() && Number.isFinite(savedState?.sheetHeightPx)) {
          setMobileSheetHeight(savedState.sheetHeightPx, { animate: true });
        }
      },
    });
    const urlParams = new URLSearchParams(window.location.search);
    const forceTour = urlParams.get('tour') === '1';
    if (forceTour || (!state.tour.hasSeen() && !window.location.search)) {
      setTimeout(() => {
        state.tour?.start(0);
      }, 650);
    }

    // Expose debug handle for automated verification
    window.__JYOTISHA__ = { state, jumpToUtcIso, refreshFrame, setMobileSheetHeight, setLabelScale, buildPermalinkUrl };

    state.lastFrameMs = performance.now();
    requestAnimationFrame(animate);
  } catch (err) {
    console.error('[Jyotisha Init Error]', err);
    statusEl.innerHTML = `<span style="color:#ff8a8a">Failed to load SPICE kernels:</span> ${err.message}<br/><small>Serve via <code>python3 server.py</code> (HTTP) rather than opening <code>file://</code> directly.</small>`;
  }
}

function clampEt(et) {
  return Math.max(state.minEt + 86400, Math.min(state.maxEt - 86400, et));
}

function updateSpiceBadge() {
  const spk = state.spk;
  const pck = state.pck;
  const totalBytesFetched = spk.bytesFetched + (pck ? pck.bytesFetched : 0);
  const totalFileSize = spk.fileSize + (pck ? pck.fileSize : 0);
  const kb = (totalBytesFetched / 1024).toFixed(0);
  const totalMb = (totalFileSize / (1024 * 1024)).toFixed(1);
  const allFull = Boolean(spk.fullBuffer && (!pck || pck.fullBuffer));
  const modeStr = allFull ? 'Full' : 'On-demand';
  const startStr = state.lsk.etToDate(state.minEt).toISOString().slice(0, 10);
  const endStr = state.lsk.etToDate(state.maxEt).toISOString().slice(0, 10);
  const pckLine = pck
    ? `<br/>Earth PCK: <strong>${escapeHtml(state.pckKernelName)}</strong>`
    : '';
  $('spice-info-text').innerHTML =
    `Kernel: <strong>${escapeHtml(state.kernelName)}</strong>${pckLine}<br/>` +
    `Coverage: <strong>${startStr} → ${endStr}</strong><br/>` +
    `Loaded: <strong>${kb} KB</strong> of ${totalMb} MB (${modeStr})`;
  const btn = $('btn-preload-full');
  if (allFull) {
    btn.textContent = 'Full Kernels Loaded ✓';
    btn.disabled = true;
  } else {
    btn.textContent = `Preload Full Kernels (${totalMb} MB)`;
    btn.disabled = false;
  }
}

// ---------------------------------------------------------------------------
// Core Simulation Loop & Prefetch
// ---------------------------------------------------------------------------

async function ensureWindowAround(et) {
  const needPlanets = state.showNavagrahas || state.frameMode === 'heliocentric' || state.frameMode === 'horizon';
  const baseSpan = needPlanets ? 130 * SEC_PER_DAY : 45 * SEC_PER_DAY;
  const span = Math.max(baseSpan, Math.abs(state.speedSecPerSec) * 8);
  const t0 = Math.max(state.minEt, et - span);
  const t1 = Math.min(state.maxEt, et + span);
  const planetTargets = needPlanets ? state.spk.getClassicalPlanetTargets() : [];
  const spkTargets = planetTargets.length ? [3, 10, 301, 399, ...planetTargets] : [3, 10, 301, 399];
  const needSpk = !state.spk.fullBuffer && (
    !state.spk.isCached(t0, spkTargets) ||
    !state.spk.isCached(t1, spkTargets) ||
    !state.spk.isCached(et, spkTargets)
  );
  const needPck = Boolean(
    state.pck && !state.pck.fullBuffer && (
      (state.pck.covers(t0) && !state.pck.isCached(t0)) ||
      (state.pck.covers(et) && !state.pck.isCached(et)) ||
      (state.pck.covers(t1) && !state.pck.isCached(t1))
    )
  );
  if (needSpk || needPck) {
    if (state.pendingEnsure) return;
    state.pendingEnsure = true;
    try {
      const tasks = [];
      if (needSpk) tasks.push(state.spk.ensureWindow(t0, t1, spkTargets));
      if (needPck) tasks.push(state.pck.ensureWindow(t0, t1));
      await Promise.all(tasks);
      updateSpiceBadge();
    } finally {
      state.pendingEnsure = false;
    }
  }
}

function animate(nowMs) {
  requestAnimationFrame(animate);
  const dtSec = Math.min(0.1, (nowMs - state.lastFrameMs) / 1000);
  state.lastFrameMs = nowMs;

  if (state.playing && !state.pendingEnsure) {
    if (state.sunriseLock && state.engine) {
      state.sunriseStepAccum += dtSec * 10; // 10 sunrises per second
      if (state.sunriseStepAccum >= 1) {
        const stepDays = Math.min(3, Math.floor(state.sunriseStepAccum));
        state.sunriseStepAccum -= stepDays;
        const approxNext = clampEt(state.et + state.direction * stepDays * SEC_PER_DAY);
        if (state.spk.isCached(approxNext) && state.spk.isCached(approxNext - 2 * SEC_PER_DAY) && state.spk.isCached(approxNext + 2 * SEC_PER_DAY)) {
          state.et = state.engine.findGeometricSunriseEt(approxNext, state.observer);
          const calcBounds = (nowMs - state.lastBoundaryCalcMs) > 650;
          const updateUi = (nowMs - state.lastUiUpdateMs) > 90;
          refreshFrame(calcBounds, updateUi);
          if (calcBounds) state.lastBoundaryCalcMs = nowMs;
          if (updateUi) state.lastUiUpdateMs = nowMs;
        }
        ensureWindowAround(approxNext + state.direction * 30 * SEC_PER_DAY);
      }
    } else {
      const nextEt = clampEt(state.et + state.direction * state.speedSecPerSec * dtSec);
      if (state.spk.isCached(nextEt) && state.spk.isCached(nextEt - 14 * SEC_PER_DAY) && state.spk.isCached(nextEt + 14 * SEC_PER_DAY)) {
        state.et = nextEt;
        const calcBounds = (nowMs - state.lastBoundaryCalcMs) > 650;
        const updateUi = (nowMs - state.lastUiUpdateMs) > 90;
        refreshFrame(calcBounds, updateUi);
        if (calcBounds) state.lastBoundaryCalcMs = nowMs;
        if (updateUi) state.lastUiUpdateMs = nowMs;
      }
      ensureWindowAround(nextEt);
    }
  }

  if (state.scene) {
    state.scene.render();
  }
}

function refreshFrame(includeBoundaries = true, updateDom = true) {
  if (!state.engine || !state.spk.isCached(state.et)) return;
  const snap = state.engine.computeSnapshot(state.et, {
    ayanamsa: state.ayanamsa,
    masaSystem: state.masaSystem,
    frameMode: state.frameMode,
    observer: state.observer,
    topocentric: state.topocentric,
    includeBoundaries,
    includePlanets: state.showNavagrahas || state.frameMode === 'heliocentric' || state.frameMode === 'horizon',
  });
  state.scene.updateFromSnapshot(snap, state.engine);
  if (updateDom) renderUI(snap, includeBoundaries);
}

// ---------------------------------------------------------------------------
// DOM Rendering
// ---------------------------------------------------------------------------

function renderUI(snap, hasBoundaries) {
  const { panchanga: p, sun, moon, nodes, dateUtc, localTime, udaya } = snap;
  const obs = state.observer;
  const isDeva = state.scriptMode === 'deva';
  state.lastSunriseDate = p.vasara.sunriseDate || null;

  // Observer Location Displays
  const shortName = obs.short || obs.name;
  $('topbar-loc-label').textContent = shortName;
  $('p-loc-name').textContent = obs.name;
  $('p-loc-coords').textContent = `${formatLatLonShort(obs.lat, obs.lon)} • ${localTime.tzName}${state.topocentric ? ' • Topocentric' : ''}`;

  if (udaya) {
    const srStr = formatTimeForObserver(udaya.sunriseDate, obs);
    const diffTag = udaya.differsFromCurrentTithi ? ' (differs from now!)' : '';
    const udayaTithiLabel = isDeva
      ? (udaya.tithi.index === 14 || udaya.tithi.index === 29 ? udaya.tithi.deva : `${udaya.tithi.pakshaDevaStem}-${udaya.tithi.deva}`)
      : (udaya.tithi.index === 14 || udaya.tithi.index === 29 ? udaya.tithi.name : `${udaya.tithi.pakshaStem}-${udaya.tithi.name}`);
    $('val-udaya-summary').textContent =
      `${isDeva ? 'उदयतिथिः' : 'udaya-tithiḥ'} (${srStr}) — ${udayaTithiLabel}${diffTag}`;
  } else {
    $('val-udaya-summary').textContent = isDeva ? 'सूर्योदयः —' : 'sūryodayaḥ —';
  }

  // Timeline readouts
  $('time-display-local').textContent = formatDateTimeForObserver(dateUtc, obs);
  $('time-display-utc').textContent = formatUtcIsoShort(dateUtc);
  const dtVal = toDatetimeLocalUtc(dateUtc);
  if (document.activeElement !== $('datetime-picker')) $('datetime-picker').value = dtVal;
  if (document.activeElement !== $('m-datetime-picker')) $('m-datetime-picker').value = dtVal;

  const tithiText = isDeva
    ? (p.tithi.index === 14 || p.tithi.index === 29 ? p.tithi.deva : `${p.tithi.pakshaDevaStem}-${p.tithi.deva}`)
    : (p.tithi.index === 14 || p.tithi.index === 29 ? p.tithi.name : `${p.tithi.pakshaStem}-${p.tithi.name}`);
  const nakText = isDeva ? p.nakshatra.deva : p.nakshatra.name;

  // Mobile live pill (compact local date + timezone + tithiḥ + nakṣatram)
  if ($('mobile-pill-date')) {
    const pad2 = (n) => String(n).padStart(2, '0');
    const mon = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][localTime.month - 1];
    $('mobile-pill-date').textContent = `${mon} ${pad2(localTime.day)} ${pad2(localTime.hour)}:${pad2(localTime.minute)} ${localTime.tzName}`;
  }
  $('mobile-pill-tithi').textContent = tithiText;
  $('mobile-pill-nak').textContent = `${nakText} ${isDeva ? 'पा' : 'P'}${p.nakshatra.pada}`;

  // 1. Tithi
  $('val-tithi-name').textContent = tithiText;
  $('val-tithi-sub').textContent = `${isDeva ? p.tithi.pakshaDeva : p.tithi.paksha} (${p.tithi.pakshaEn}) • ${isDeva ? 'तिथिः' : 'tithiḥ'} ${p.tithi.index + 1}/30 (${(p.tithi.progress * 100).toFixed(1)}%)`;
  $('val-tithi-angle').textContent = `Δλ = ${p.tithi.elongationDeg.toFixed(2)}°`;
  $('bar-tithi').style.width = `${(p.tithi.progress * 100).toFixed(1)}%`;
  $('val-moon-illum').textContent = `${Math.round(moon.illuminationFrac * 100)}% lit`;
  renderMoonPhaseSVG(p.tithi.elongationDeg);
  if (hasBoundaries && p.tithi.startDate && p.tithi.endDate) {
    $('val-tithi-bounds').textContent =
      `${formatTimeForObserver(p.tithi.startDate, obs)} → ${formatTimeForObserver(p.tithi.endDate, obs)} ${localTime.tzName}`;
  }

  // 2. Vasara
  const vasaraText = isDeva ? p.vasara.deva : p.vasara.name;
  $('val-vasara-name').textContent = vasaraText;
  $('val-vasara-sub').textContent = `${p.vasara.en} • ${isDeva ? 'अधिपतिः' : 'adhipatiḥ'} — ${isDeva ? p.vasara.lordDeva : p.vasara.lord} (${(p.vasara.progress * 100).toFixed(1)}%)`;
  const altVal = p.vasara.solarAltitudeDeg;
  const altSign = altVal >= 0 ? '+' : '−';
  $('val-sun-alt-badge').textContent = `${p.vasara.isDaytime ? '☀ Day' : '☾ Night'} • ${altSign}${Math.abs(altVal).toFixed(1)}°`;
  if ($('val-sun-alt-caption')) {
    $('val-sun-alt-caption').textContent = altVal >= 0 ? 'Sun above horizon' : 'Sun below horizon';
  }
  $('bar-vasara').style.width = `${(p.vasara.progress * 100).toFixed(1)}%`;
  const sunsetTick = $('bar-vasara-sunset');
  if (sunsetTick) {
    if (p.vasara.sunsetFrac != null) {
      sunsetTick.classList.remove('hidden');
      sunsetTick.style.left = `${(p.vasara.sunsetFrac * 100).toFixed(1)}%`;
    } else {
      sunsetTick.classList.add('hidden');
    }
  }
  $('val-sunrise').textContent = `Sunrise ${formatTimeForObserver(p.vasara.sunriseDate, obs)}`;
  $('val-sunset').textContent = `Sunset ${formatTimeForObserver(p.vasara.sunsetDate, obs)}`;
  $('val-dinamana').textContent = `Day ${formatDinamana(p.vasara.dinamanaMin)}`;

  const vNotice = $('val-vasara-notice');
  if (p.vasara.isBeforeSunrise) {
    vNotice.classList.remove('hidden');
    vNotice.textContent = `Pre-sunrise in ${shortName} (civil ${p.vasara.civilName}) — Vedic ${isDeva ? 'वासरः' : 'vāsaraḥ'} remains ${vasaraText} until local sunrise at ${formatTimeForObserver(p.vasara.sunriseDate, obs)}.`;
  } else {
    vNotice.classList.add('hidden');
  }

  // 3. Nakshatra
  $('val-nak-name').textContent = nakText;
  $('val-nak-sub').textContent = `${isDeva ? 'देवता' : 'devatā'} — ${isDeva ? p.nakshatra.deityDeva : p.nakshatra.deity} • ${p.nakshatra.index + 1}/27`;
  $('val-nak-pada').textContent = `${isDeva ? 'पादः' : 'pādaḥ'} ${p.nakshatra.pada} / 4`;
  $('bar-nak').style.width = `${(p.nakshatra.progress * 100).toFixed(1)}%`;
  $('val-nak-star').textContent = `★ ${p.nakshatra.star}`;
  if (hasBoundaries && p.nakshatra.startDate && p.nakshatra.endDate) {
    $('val-nak-bounds').textContent =
      `${formatTimeForObserver(p.nakshatra.startDate, obs)} → ${formatTimeForObserver(p.nakshatra.endDate, obs)}`;
  }

  // 4. Yoga
  $('val-yoga-name').textContent = isDeva ? p.yoga.deva : p.yoga.name;
  $('val-yoga-sub').textContent = `Combined Sun + Moon arc (${(p.yoga.progress * 100).toFixed(1)}%)`;
  $('val-yoga-num').textContent = `${p.yoga.number} / 27`;
  $('bar-yoga').style.width = `${(p.yoga.progress * 100).toFixed(1)}%`;
  $('val-yoga-sum').textContent = `λ☉+λ☽ = ${p.yoga.sumDeg.toFixed(2)}°`;
  if (hasBoundaries && p.yoga.startDate && p.yoga.endDate) {
    $('val-yoga-bounds').textContent =
      `${formatTimeForObserver(p.yoga.startDate, obs)} → ${formatTimeForObserver(p.yoga.endDate, obs)}`;
  }

  // 5. Karana
  $('val-karana-name').textContent = isDeva ? p.karana.deva : p.karana.name;
  $('val-karana-sub').textContent = `${isDeva ? p.karana.kindDeva : p.karana.kind} • ${(p.karana.progress * 100).toFixed(1)}% complete`;
  $('val-karana-num').textContent = `${p.karana.number} / 60`;
  $('bar-karana').style.width = `${(p.karana.progress * 100).toFixed(1)}%`;

  // Sun & Moon Rashi summary
  $('val-sun-rashi').textContent = isDeva ? sun.rashi.deva : sun.rashi.name;
  $('val-sun-lon').textContent = `${formatDMS(sun.rashiDeg)} • ${isDeva ? sun.nakshatra.deva : sun.nakshatra.name}`;
  $('val-moon-rashi').textContent = isDeva ? moon.rashi.deva : moon.rashi.name;
  $('val-moon-lon').textContent = `${formatDMS(moon.rashiDeg)} • λ=${moon.lonSidDeg.toFixed(2)}°`;

  // Local Horizon (kṣitijamaṇḍalam), rising lagnam & Sun/Moon Alt-Az
  const hor = snap.horizon;
  if (hor && $('val-lagnam-name')) {
    const lag = hor.lagnam;
    const lagRashi = isDeva ? lag.rashi.deva : lag.rashi.name;
    const lagNak = isDeva ? lag.nakshatra.deva : lag.nakshatra.name;
    $('val-lagnam-name').textContent = `${lagRashi} ${formatDMS(lag.rashiDeg)}`;
    $('val-lagnam-az').textContent = `Az ${lag.azDeg.toFixed(1)}° E`;
    $('val-lagnam-sub').textContent = `${isDeva ? 'लग्नम्' : 'lagnam'} • ${lagNak} ${isDeva ? 'पा' : 'P'}${lag.pada} • ${shortName}`;
    const fmtAltAz = (b) => {
      const sign = b.altDeg >= 0 ? '+' : '−';
      return `Alt ${sign}${Math.abs(b.altDeg).toFixed(1)}° • Az ${b.azDeg.toFixed(1)}° (${b.compass})`;
    };
    $('val-hor-sun').textContent = fmtAltAz(hor.sun);
    $('val-hor-moon').textContent = fmtAltAz(hor.moon);
    if ($('val-hor-sky-phase')) {
      const a = hor.sun.altDeg;
      let phaseTxt;
      if (a >= 0) phaseTxt = isDeva ? 'दिवसः (Daylight)' : 'divasaḥ (Daylight)';
      else if (a >= -6) phaseTxt = isDeva ? 'सन्ध्या (Civil Twilight)' : 'sandhyā (Civil Twilight)';
      else if (a >= -12) phaseTxt = isDeva ? 'सन्ध्या (Nautical Twilight)' : 'sandhyā (Nautical Twilight)';
      else if (a >= -18) phaseTxt = isDeva ? 'सन्ध्या (Astronomical Twilight)' : 'sandhyā (Astronomical Twilight)';
      else phaseTxt = isDeva ? 'रात्रिः (Night)' : 'rātriḥ (Night)';
      $('val-hor-sky-phase').textContent = phaseTxt;
    }
  }

  // Lunar Month (cāndramāsaḥ), adhikamāsaḥ, ṛtuḥ, saṁvatsaraḥ & Tropical vs. Sidereal ayanam
  const cal = snap.calendar;
  if (cal && $('val-masa-name')) {
    const masaName = isDeva ? cal.masa.deva : cal.masa.name;
    const prefix = cal.isAdhika
      ? (isDeva ? 'अधिक-' : 'adhika-')
      : (cal.isKshaya ? (isDeva ? 'क्षय-' : 'kṣaya-') : '');
    $('val-masa-name').textContent = `${prefix}${masaName}`;

    const adhBadge = $('val-adhika-badge');
    if (adhBadge) {
      adhBadge.classList.toggle('hidden', !cal.isAdhika && !cal.isKshaya);
      if (cal.isAdhika) {
        adhBadge.textContent = isDeva ? 'अधिकमासः' : 'adhikamāsaḥ';
      } else if (cal.isKshaya) {
        adhBadge.textContent = isDeva ? 'क्षयमासः' : 'kṣayamāsaḥ';
      }
    }

    const rituName = isDeva ? cal.ritu.deva : cal.ritu.name;
    const samvName = isDeva ? cal.samvatsara.deva : cal.samvatsara.name;
    const shakaLbl = isDeva ? 'शक' : 'śaka';
    const vikramaLbl = isDeva ? 'विक्रम' : 'vikrama';
    $('val-calendar-meta').textContent =
      `${rituName} (${cal.ritu.en}) • ${samvName} • ${shakaLbl} ${cal.shakaYear} / ${vikramaLbl} ${cal.vikramaYear}`;

    const adhNote = $('val-adhika-note');
    if (adhNote) {
      if (cal.isAdhika && cal.prevNewRashi) {
        const rName = isDeva ? cal.prevNewRashi.deva : cal.prevNewRashi.name;
        const amav = isDeva ? 'अमावास्ये' : 'amāvāsye';
        const sank = isDeva ? 'सङ्क्रान्तिः' : 'saṅkrāntiḥ';
        const d1 = cal.prevNewDate ? cal.prevNewDate.toISOString().slice(5, 10) : '';
        const d2 = cal.nextNewDate ? cal.nextNewDate.toISOString().slice(5, 10) : '';
        adhNote.textContent = `Leap month — both ${amav} (${d1} & ${d2}) occur while the Sun stays inside ${rName} (0 solar ${sank}).`;
        adhNote.classList.remove('hidden');
      } else {
        adhNote.classList.add('hidden');
      }
    }

    const tropName = isDeva ? cal.ayanaTropical.deva : cal.ayanaTropical.name;
    const sidName = isDeva ? cal.ayanaSidereal.deva : cal.ayanaSidereal.name;
    $('val-ayana-trop').textContent = tropName;
    $('val-ayana-sid').textContent = sidName;

    const gapEl = $('val-ayana-gap');
    if (gapEl) {
      if (cal.ayanaDiffers) {
        const nextSank = cal.ayanaSidereal.name === 'dakṣiṇāyanam'
          ? (isDeva ? 'मकरसङ्क्रान्तिः' : 'makarasaṅkrāntiḥ')
          : (isDeva ? 'कर्कटसङ्क्रान्तिः' : 'karkaṭasaṅkrāntiḥ');
        const ayWord = isDeva ? 'अयनांशः' : 'ayanāṁśaḥ';
        gapEl.textContent = `Solstice vs. ${nextSank} gap (${cal.ayanamsaDeg.toFixed(1)}° ${ayWord}) — ${cal.degToNextSidSolstice.toFixed(1)}° remaining to ${nextSank}.`;
        gapEl.classList.remove('hidden');
      } else {
        gapEl.classList.add('hidden');
      }
    }
  }

  // Optional 5 Classical Planets (navagrahāḥ — always expanded in Helio & Sky where all 9 are plotted)
  const navBody = $('navagraha-body');
  if (navBody) {
    const showPlanetsList = state.showNavagrahas || state.frameMode === 'heliocentric' || state.frameMode === 'horizon';
    navBody.classList.toggle('hidden', !showPlanetsList);
    if (showPlanetsList && snap.planets && snap.planets.length) {
      const listEl = $('navagraha-list');
      listEl.innerHTML = snap.planets.map((pl) => {
        const pname = isDeva ? pl.deva : pl.name;
        const rname = isDeva ? pl.rashi.deva : pl.rashi.name;
        const nname = isDeva ? pl.nakshatra.deva : pl.nakshatra.name;
        const spdStr = `${pl.speedDegPerDay >= 0 ? '+' : '−'}${Math.abs(pl.speedDegPerDay).toFixed(2)}°/d`;
        const tags = [];
        if (pl.isRetrograde) {
          tags.push(`<span class="graha-tag retro" title="Retrograde apparent motion (vakragatiḥ)">${isDeva ? 'वक्री' : 'vakrī'}</span>`);
        }
        if (pl.isCombust) {
          tags.push(`<span class="graha-tag combust" title="Within ${pl.isRetrograde ? pl.astaRetroDeg : pl.astaDirectDeg}° of Sun (astamayaḥ — ${pl.elongFromSunDeg.toFixed(1)}°)">${isDeva ? 'अस्तः' : 'astaḥ'}</span>`);
        }
        return `
          <div class="graha-row">
            <span class="graha-dot" style="background:${pl.color};color:${pl.color};"></span>
            <div class="graha-main">
              <div class="graha-name-line">
                <span>${pname}</span>
                <span class="graha-en">${pl.en}</span>
              </div>
              <div class="graha-pos">${rname} ${formatDMS(pl.rashiDeg)} • ${nname} ${isDeva ? 'पा' : 'P'}${pl.pada}</div>
            </div>
            <div class="graha-badges">
              <span class="graha-speed">${spdStr}</span>
              ${tags.length ? `<div class="graha-badge-row">${tags.join('')}</div>` : ''}
            </div>
          </div>
        `;
      }).join('');

      const conjEl = $('navagraha-conj');
      if (snap.conjunctions && snap.conjunctions.length) {
        const parts = snap.conjunctions.map((c) => {
          const a = isDeva ? c.a.deva : c.a.name;
          const b = isDeva ? c.b.deva : c.b.name;
          return `${a} + ${b} (${c.sepDeg.toFixed(2)}°)`;
        });
        conjEl.innerHTML = `<strong>${isDeva ? 'ग्रहयुतिः' : 'grahayutiḥ'}</strong> — ${parts.join(' • ')}`;
        conjEl.classList.remove('hidden');
      } else {
        conjEl.classList.add('hidden');
      }
    }
  }

  // Nodes Tab (Rahu & Ketu)
  $('val-rahu-sid').textContent = `${formatDMS(nodes.rahuTrueSidDeg)} (${isDeva ? nodes.rahuRashi.deva : nodes.rahuRashi.name})`;
  $('val-rahu-rashi').textContent = `${isDeva ? 'नक्षत्रम्' : 'nakṣatram'} — ${isDeva ? nodes.rahuNak.deva : nodes.rahuNak.name} • Tropical ${nodes.rahuTrueTropDeg.toFixed(2)}°`;
  $('val-rahu-mean').textContent = `Mean ${isDeva ? 'राहुः' : 'rāhuḥ'} — ${nodes.rahuMeanSidDeg.toFixed(2)}°`;
  $('val-rahu-diff').textContent = `True−Mean — ${nodes.trueMinusMeanDeg >= 0 ? '+' : ''}${nodes.trueMinusMeanDeg.toFixed(2)}°`;

  $('val-ketu-sid').textContent = `${formatDMS(nodes.ketuTrueSidDeg)} (${isDeva ? nodes.ketuRashi.deva : nodes.ketuRashi.name})`;
  $('val-ketu-rashi').textContent = `${isDeva ? 'नक्षत्रम्' : 'nakṣatram'} — ${isDeva ? nodes.ketuNak.deva : nodes.ketuNak.name} • Tropical ${nodes.ketuTrueTropDeg.toFixed(2)}°`;

  $('val-inclination').textContent = `${nodes.inclinationDeg.toFixed(3)}°`;
  $('val-moon-lat').textContent = `${moon.latDeg >= 0 ? '+' : ''}${moon.latDeg.toFixed(2)}°`;
  $('val-moon-lat-dir').textContent = moon.latDeg >= 0
    ? `North of Ecliptic (${isDeva ? 'उत्तरः' : 'uttaraḥ'})`
    : `South of Ecliptic (${isDeva ? 'दक्षिणः' : 'dakṣiṇaḥ'})`;
  $('val-sun-node-dist').textContent = `${nodes.sunDistToNode.toFixed(2)}° to ${isDeva ? nodes.nearestNodeDeva : nodes.nearestNodeName}`;
  $('val-sep-3d').textContent = `${moon.sep3dDeg.toFixed(2)}°`;
  $('val-sep-topo').textContent = `Topocentric (${shortName}) — ${snap.topoSep3dDeg.toFixed(2)}°`;
  $('val-parallax-delta').textContent = `Δλ ${snap.moonParallaxLonDeg >= 0 ? '+' : ''}${snap.moonParallaxLonDeg.toFixed(2)}°`;

  // Eclipse Banner & Local Contact Times Card
  const eb = $('eclipse-banner');
  const localEc = $('local-eclipse-card');
  if ($('eclipse-loc-name')) $('eclipse-loc-name').textContent = shortName;
  if (nodes.eclipseStatus) {
    const isVisibleHere = Boolean(nodes.eclipseStatus.visibleHere);
    const hideBannerInSky = state.frameMode === 'horizon' && !isVisibleHere;
    eb.classList.toggle('hidden', hideBannerInSky);
    eb.classList.toggle('is-remote', !isVisibleHere);
    const ecLabel = isDeva ? nodes.eclipseStatus.labelDeva : nodes.eclipseStatus.label;
    const ecNode = isDeva ? nodes.eclipseStatus.nodeDeva : nodes.eclipseStatus.node;
    const visNote = isVisibleHere ? `Visible in ${shortName}` : `Not visible in ${shortName}`;
    $('eclipse-banner-text').textContent = `${ecLabel} • ${ecNode} • ${visNote}`;
    localEc.classList.remove('hidden');

    const det = nodes.eclipseStatus.details;
    if (det) {
      const titleBase = det.type === 'solar'
        ? (isDeva ? 'सूर्यग्रहणम्' : 'sūryagrahaṇam')
        : (isDeva ? 'चन्द्रग्रहणम्' : 'candragrahaṇam');
      const kindInfo = (det.visibleHere && det.localKindInfo) ? det.localKindInfo : det.globalKindInfo;
      const kindLabel = `${kindInfo.en} (${isDeva ? kindInfo.deva : kindInfo.iast})`;
      const visClass = det.visibleHere ? 'visible' : 'hidden-loc';
      const visTxt = det.visibleHere
        ? (det.fullVisible ? `Visible in ${shortName} ✓` : `Partial Horizon (${shortName})`)
        : `Not Visible in ${shortName}`;

      const rows = [];
      const pushContact = (c, labelIast, labelDeva, code, isMax = false) => {
        if (!c || !c.date) return;
        const lbl = isDeva ? labelDeva : labelIast;
        const altStr = Number.isFinite(c.altDeg)
          ? `${c.altDeg >= 0 ? '+' : '−'}${Math.abs(c.altDeg).toFixed(0)}°${c.aboveHorizon ? '' : ' below'}`
          : '';
        rows.push(
          `<button type="button" class="eclipse-contact-row${isMax ? ' is-max' : ''}${c.aboveHorizon ? '' : ' below-horizon'}" data-jump-et="${c.et.toFixed(3)}" title="Jump 3D view to this contact instant">` +
          `<span class="eclipse-contact-name">${lbl} <span class="muted-small">(${code})</span></span>` +
          `<span><span class="eclipse-contact-time">${escapeHtml(formatTimeSecForObserver(c.date, obs))}</span>` +
          (altStr ? `<span class="eclipse-contact-alt">${altStr}</span>` : '') +
          `</span></button>`
        );
      };

      if (det.type === 'solar' && det.contacts) {
        pushContact(det.contacts.c1, 'sparśaḥ', 'स्पर्शः', 'C1');
        pushContact(det.contacts.c2, 'sammīlanam', 'सम्मीलनम्', 'C2');
        pushContact(det.contacts.max, 'madhyam', 'मध्यम्', 'Max', true);
        pushContact(det.contacts.c3, 'unmīlanam', 'उन्मीलनम्', 'C3');
        pushContact(det.contacts.c4, 'mokṣaḥ', 'मोक्षः', 'C4');
      } else if (det.type === 'lunar' && det.contacts) {
        pushContact(det.contacts.p1, 'upacchāyā-sparśaḥ', 'उपच्छायास्पर्शः', 'P1');
        pushContact(det.contacts.u1, 'sparśaḥ', 'स्पर्शः', 'U1');
        pushContact(det.contacts.u2, 'sammīlanam', 'सम्मीलनम्', 'U2');
        pushContact(det.contacts.max, 'madhyam', 'मध्यम्', 'Max', true);
        pushContact(det.contacts.u3, 'unmīlanam', 'उन्मीलनम्', 'U3');
        pushContact(det.contacts.u4, 'mokṣaḥ', 'मोक्षः', 'U4');
        pushContact(det.contacts.p4, 'upacchāyā-mokṣaḥ', 'उपच्छायामोक्षः', 'P4');
      } else {
        pushContact({ et: det.globalMaxEt, date: det.globalMaxDate, altDeg: det.altMaxDeg, aboveHorizon: false }, 'global madhyam', 'वैश्विकमध्यम्', 'Max', true);
      }

      const metricLine = det.type === 'solar' && det.visibleHere
        ? `Magnitude <strong>${det.magnitude.toFixed(3)}</strong> • Obscuration <strong>${(det.obscuration * 100).toFixed(1)}%</strong>`
        : (det.type === 'lunar'
          ? `Umbral mag <strong>${Math.max(0, det.umbralMag).toFixed(3)}</strong> • Penumbral <strong>${det.penumbralMag.toFixed(3)}</strong>`
          : escapeHtml(det.localSummary));

      localEc.innerHTML =
        `<div class="eclipse-detail-head">` +
        `<span class="eclipse-detail-title">${titleBase} — ${kindLabel}</span>` +
        `<span class="eclipse-vis-pill ${visClass}">${escapeHtml(visTxt)}</span>` +
        `</div>` +
        `<div class="eclipse-detail-summary">${metricLine}` +
        (det.visibleHere ? '' : `<br/><span class="muted-small">${escapeHtml(det.localSummary)}</span>`) +
        `</div>` +
        (rows.length ? `<div class="eclipse-contacts-list">${rows.join('')}</div>` : '');
    } else {
      localEc.innerHTML = `<div class="eclipse-detail-summary">📍 ${escapeHtml(nodes.eclipseStatus.localNote)}</div>`;
    }
  } else {
    eb.classList.add('hidden');
    localEc.classList.add('hidden');
  }

  // Ayanamsa display
  const aySys = AYANAMSA_SYSTEMS[state.ayanamsa];
  $('val-ayanamsa-dms').textContent = `${formatDMS(snap.ayanamsaDeg)} (${snap.ayanamsaDeg.toFixed(4)}°)`;
  $('val-ayanamsa-desc').textContent = aySys.desc;
  if ($('val-ayanamsa-short')) {
    $('val-ayanamsa-short').textContent = `${snap.ayanamsaDeg.toFixed(2)}°`;
  }
}

// ---------------------------------------------------------------------------
// Location Management (Manual + Auto-Poll Geolocation)
// ---------------------------------------------------------------------------

function restoreLocationPreferences() {
  try {
    const savedLoc = localStorage.getItem(STORAGE_LOC_KEY);
    if (savedLoc) {
      const parsed = JSON.parse(savedLoc);
      if (parsed && Number.isFinite(parsed.lat) && Number.isFinite(parsed.lon)) {
        state.observer = parsed;
      }
    }
    state.geoAutoPoll = localStorage.getItem(STORAGE_AUTO_GEO_KEY) === 'true';
    const savedScript = localStorage.getItem(STORAGE_SCRIPT_KEY);
    if (savedScript === 'deva' || savedScript === 'iast') {
      state.scriptMode = savedScript;
    }
    const savedMasa = localStorage.getItem(STORAGE_MASA_KEY);
    if (savedMasa === 'amanta' || savedMasa === 'purnimanta') {
      state.masaSystem = savedMasa;
    }
    const savedScales = localStorage.getItem(STORAGE_LABEL_SCALE_KEY);
    if (savedScales) {
      const parsed = JSON.parse(savedScales);
      if (parsed && typeof parsed === 'object') {
        if (Number.isFinite(parsed.iast)) state.labelScales.iast = clampLabelScale(parsed.iast);
        if (Number.isFinite(parsed.deva)) state.labelScales.deva = clampLabelScale(parsed.deva);
      }
    }
    const savedFeatures = localStorage.getItem(STORAGE_FEATURES_KEY);
    if (savedFeatures) {
      const f = JSON.parse(savedFeatures);
      if (f && typeof f === 'object') {
        if (typeof f.labels === 'boolean') state.showLabels = f.labels;
        if (typeof f.rashis === 'boolean') state.showRashis = f.rashis;
        if (typeof f.nakshatras === 'boolean') state.showNakshatras = f.nakshatras;
        if (typeof f.nakStars === 'boolean') state.showNakStars = f.nakStars;
        if (typeof f.nodes === 'boolean') state.showNodes = f.nodes;
        if (typeof f.navagrahas === 'boolean') state.showNavagrahas = f.navagrahas;
        if (typeof f.stars === 'boolean') state.showStars = f.stars;
        if (typeof f.celEq === 'boolean') state.showCelEq = f.celEq;
        if (typeof f.ayanaArc === 'boolean') state.showAyanaArc = f.ayanaArc;
        if (typeof f.skyGlow === 'boolean') state.showSkyGlow = f.skyGlow;
        if (typeof f.topocentric === 'boolean') state.topocentric = f.topocentric;
        if (f.ayanamsa && AYANAMSA_SYSTEMS[f.ayanamsa]) state.ayanamsa = f.ayanamsa;
        if (['geocentric', 'heliocentric', 'horizon'].includes(f.frameMode)) state.frameMode = f.frameMode;
      }
    }
    // Optional URL permalink & feature overrides (e.g. ?t=2024-04-08T18:18Z&loc=ujjain&mode=nodes&ay=lahiri)
    const params = new URLSearchParams(window.location.search);
    const parseBoolParam = (key) => {
      const v = params.get(key);
      if (v === null) return null;
      return v === '1' || v === 'true' || v === 'on';
    };
    const qTime = params.get('t');
    if (qTime && state.lsk) {
      try {
        const normalized = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}Z$/i.test(qTime)
          ? qTime.replace(/Z$/i, ':00Z')
          : qTime;
        const parsedMs = Date.parse(normalized);
        if (Number.isFinite(parsedMs)) {
          state.et = clampEt(state.lsk.dateToEt(parsedMs));
        }
      } catch {
        // Ignore invalid ?t= parameter
      }
    }
    const qLoc = params.get('loc');
    if (qLoc) {
      const preset = OBSERVER_PRESETS.find((p) => p.id.toLowerCase() === qLoc.toLowerCase());
      if (preset) {
        state.observer = { ...preset };
        state.urlLocOverride = true;
      } else {
        const m = qLoc.match(/^(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)$/);
        if (m) {
          const lat = Math.max(-66, Math.min(66, parseFloat(m[1])));
          const lon = Math.max(-180, Math.min(180, parseFloat(m[2])));
          if (Number.isFinite(lat) && Number.isFinite(lon)) {
            const qTz = params.get('tz') || null;
            const qName = params.get('locName') || `${lat.toFixed(2)}°, ${lon.toFixed(2)}°`;
            const approxTzMin = Math.round(lon / 15) * 60;
            const sign = approxTzMin >= 0 ? '+' : '−';
            state.observer = {
              id: 'custom',
              name: qName,
              short: qName.slice(0, 14),
              lat,
              lon,
              timeZone: qTz,
              tzOffsetMin: approxTzMin,
              tzLabel: `UTC${sign}${Math.abs(approxTzMin / 60)}`,
            };
            state.urlLocOverride = true;
          }
        }
      }
    }
    const qMode = params.get('mode');
    if (qMode && CONCEPT_TIPS[qMode]) {
      state.focusMode = qMode;
      const inferredFrame = frameForMode(qMode);
      if (inferredFrame !== 'geocentric') state.frameMode = inferredFrame;
    }
    const qTab = params.get('tab');
    if (qTab && ['panchanga', 'navagrahas', 'controls', 'guide'].includes(qTab)) {
      state.urlTabOverride = qTab;
    }
    const qScript = params.get('script');
    if (qScript === 'deva' || qScript === 'iast') {
      state.scriptMode = qScript;
    }
    const qLabels = parseBoolParam('labels');
    if (qLabels !== null) state.showLabels = qLabels;
    const qRashis = parseBoolParam('rashis');
    if (qRashis !== null) state.showRashis = qRashis;
    const qNak = parseBoolParam('nakshatras');
    if (qNak !== null) state.showNakshatras = qNak;
    const qNakStars = parseBoolParam('nakStars');
    if (qNakStars !== null) state.showNakStars = qNakStars;
    const qNodes = parseBoolParam('nodes');
    if (qNodes !== null) state.showNodes = qNodes;
    const qNav = parseBoolParam('navagrahas');
    if (qNav !== null) state.showNavagrahas = qNav;
    const qStars = parseBoolParam('stars');
    if (qStars !== null) state.showStars = qStars;
    const qTopo = parseBoolParam('topocentric');
    if (qTopo !== null) state.topocentric = qTopo;
    const qAy = params.get('ay');
    if (qAy && AYANAMSA_SYSTEMS[qAy]) state.ayanamsa = qAy;
    const qMasa = params.get('masa');
    if (qMasa === 'amanta' || qMasa === 'purnimanta') state.masaSystem = qMasa;
    const qFrame = params.get('frame');
    if (qFrame === 'helio' || qFrame === 'heliocentric') state.frameMode = 'heliocentric';
    else if (qFrame === 'sky' || qFrame === 'horizon') state.frameMode = 'horizon';
    else if (qFrame === 'geo' || qFrame === 'geocentric') state.frameMode = 'geocentric';
  } catch {
    // Ignore storage errors
  }
}

function buildPermalinkUrl() {
  const url = new URL(window.location.href);
  url.search = '';
  const p = url.searchParams;
  const isoMin = state.lsk.etToDate(state.et).toISOString().slice(0, 16) + 'Z';
  p.set('t', isoMin);

  const obs = state.observer;
  const matchedPreset = OBSERVER_PRESETS.find((pr) => pr.id === obs.id && Math.abs(pr.lat - obs.lat) < 0.001 && Math.abs(pr.lon - obs.lon) < 0.001);
  if (matchedPreset) {
    p.set('loc', matchedPreset.id);
  } else {
    p.set('loc', `${obs.lat.toFixed(4)},${obs.lon.toFixed(4)}`);
    if (obs.timeZone) p.set('tz', obs.timeZone);
  }
  p.set('mode', state.focusMode);
  const defaultTabForMode = (state.frameMode === 'heliocentric' || state.focusMode === 'nodes') ? 'navagrahas' : 'panchanga';
  if (state.activeTab && state.activeTab !== defaultTabForMode) {
    p.set('tab', state.activeTab);
  }
  p.set('ay', state.ayanamsa);
  if (state.masaSystem !== 'amanta') p.set('masa', state.masaSystem);
  if (state.frameMode === 'heliocentric') p.set('frame', 'helio');
  else if (state.frameMode === 'horizon') p.set('frame', 'sky');
  if (state.scriptMode !== 'iast') p.set('script', state.scriptMode);
  if (state.topocentric) p.set('topocentric', '1');
  if (state.showLabels !== DEFAULT_FEATURES.labels) p.set('labels', state.showLabels ? '1' : '0');
  if (state.showRashis !== DEFAULT_FEATURES.rashis) p.set('rashis', state.showRashis ? '1' : '0');
  if (state.showNakshatras !== DEFAULT_FEATURES.nakshatras) p.set('nakshatras', state.showNakshatras ? '1' : '0');
  if (state.showNakStars !== DEFAULT_FEATURES.nakStars) p.set('nakStars', state.showNakStars ? '1' : '0');
  if (state.showNodes !== DEFAULT_FEATURES.nodes) p.set('nodes', state.showNodes ? '1' : '0');
  if (state.showNavagrahas !== DEFAULT_FEATURES.navagrahas) p.set('navagrahas', state.showNavagrahas ? '1' : '0');
  if (state.showStars !== DEFAULT_FEATURES.stars) p.set('stars', state.showStars ? '1' : '0');
  return url.toString();
}

async function copyPermalink() {
  const link = buildPermalinkUrl();
  try {
    window.history.replaceState(null, '', link);
  } catch {
    // Ignore history restrictions
  }
  let copied = false;
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(link);
      copied = true;
    }
  } catch {
    // Fallback below
  }
  if (!copied) {
    try {
      const ta = document.createElement('textarea');
      ta.value = link;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
      copied = true;
    } catch {
      // Ignore fallback failure
    }
  }
  const btn = $('btn-share-link');
  if (btn) {
    const prev = btn.textContent;
    btn.textContent = copied ? '✓' : '🔗';
    btn.classList.add('active');
    btn.title = copied ? `Copied permalink: ${link}` : link;
    clearTimeout(btn._resetTimer);
    btn._resetTimer = setTimeout(() => {
      btn.textContent = prev || '🔗';
      btn.classList.remove('active');
      btn.title = 'Copy shareable permalink for current date, location, & view';
    }, 2000);
  }
}

function saveFeaturePreferences() {
  try {
    localStorage.setItem(STORAGE_FEATURES_KEY, JSON.stringify({
      labels: state.showLabels,
      rashis: state.showRashis,
      nakshatras: state.showNakshatras,
      nakStars: state.showNakStars,
      nodes: state.showNodes,
      navagrahas: state.showNavagrahas,
      stars: state.showStars,
      celEq: state.showCelEq,
      ayanaArc: state.showAyanaArc,
      skyGlow: state.showSkyGlow,
      topocentric: state.topocentric,
      ayanamsa: state.ayanamsa,
      frameMode: state.frameMode,
    }));
  } catch {
    // Ignore storage errors
  }
}

function applyFeatureTogglesToUI() {
  setLabelsVisibleUI(state.showLabels, false);
  setRashisVisibleUI(state.showRashis, false);
  setNakshatrasVisibleUI(state.showNakshatras, false);
  setNakAsterismsVisibleUI(state.showNakStars, false);
  setNodesVisibleUI(state.showNodes, false);
  setStarsVisibleUI(state.showStars, false);
  setCelEqVisibleUI(state.showCelEq, false);
  setAyanaArcVisibleUI(state.showAyanaArc, false);
  setSkyGlowVisibleUI(state.showSkyGlow, false);
  if (state.scene) state.scene.setNavagrahasVisible(state.showNavagrahas);
  if ($('chk-navagrahas-pop')) $('chk-navagrahas-pop').checked = state.showNavagrahas;
  if ($('chk-navagrahas-panel')) $('chk-navagrahas-panel').checked = state.showNavagrahas;
  if ($('chk-navagrahas-tab')) $('chk-navagrahas-tab').checked = state.showNavagrahas;
  if ($('ayanamsa-select')) $('ayanamsa-select').value = state.ayanamsa;
  if ($('ayanamsa-select-almanac')) $('ayanamsa-select-almanac').value = state.ayanamsa;
  if ($('chk-topocentric')) $('chk-topocentric').checked = state.topocentric;
  syncFrameModeUI();
  setSpeedUI(state.frameSpeeds[state.frameMode] ?? DEFAULT_FRAME_SPEEDS[state.frameMode] ?? 86400, false);
  if (state.scene) state.scene.setFrameMode(state.frameMode);
}

function syncAyanaTimelapseBtn() {
  const btn = $('btn-watch-ayanam');
  if (!btn) return;
  const active = state.playing && state.sunriseLock && state.frameMode === 'horizon';
  btn.textContent = active ? 'Pause Sunrise ⏸' : 'Watch at Sunrise ▶';
}

function setSpeedUI(val, rememberForFrame = true) {
  if (String(val) === 'sunrise') {
    state.sunriseLock = true;
    state.sunriseStepAccum = 0;
    if (rememberForFrame) {
      state.frameSpeeds[state.frameMode] = 'sunrise';
    }
    if ($('speed-select')) $('speed-select').value = 'sunrise';
    if ($('m-speed-select')) $('m-speed-select').value = 'sunrise';
    if ($('mf-speed-select')) $('mf-speed-select').value = 'sunrise';
    if (rememberForFrame && state.engine && state.spk.isCached(state.et)) {
      state.et = state.engine.findGeometricSunriseEt(state.et, state.observer);
      refreshFrame(true, true);
    }
    syncAyanaTimelapseBtn();
    return;
  }
  const num = Number(val);
  if (!Number.isFinite(num) || num <= 0) return;
  state.sunriseLock = false;
  state.speedSecPerSec = num;
  if (rememberForFrame) {
    state.frameSpeeds[state.frameMode] = num;
  }
  if ($('speed-select')) $('speed-select').value = String(num);
  if ($('m-speed-select')) $('m-speed-select').value = String(num);
  if ($('mf-speed-select')) $('mf-speed-select').value = String(num);
  syncAyanaTimelapseBtn();
}

function scrollToHorizonCard(smooth = true) {
  const card = $('horizon-card');
  if (!card) return;
  requestAnimationFrame(() => {
    card.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto', block: 'nearest' });
  });
}

function syncPhenomenonScrollHints() {
  const wrap = $('phenomenon-strip-wrap');
  const strip = $('phenomenon-strip');
  if (!wrap || !strip) return;
  const overflow = strip.scrollWidth - strip.clientWidth;
  if (overflow <= 4) {
    wrap.classList.remove('can-scroll-left', 'can-scroll-right');
    return;
  }
  wrap.classList.toggle('can-scroll-left', strip.scrollLeft > 4);
  wrap.classList.toggle('can-scroll-right', strip.scrollLeft < overflow - 4);
}

function syncPhenomenonStripCenter() {
  const stage = document.querySelector('.stage-wrap');
  const switcher = document.querySelector('.frame-switcher');
  const wrap = $('phenomenon-strip-wrap');
  if (!stage || !switcher || !wrap) return;
  if (isMobileViewport()) {
    wrap.style.removeProperty('--strip-cx');
    syncPhenomenonScrollHints();
    return;
  }
  const stageRect = stage.getBoundingClientRect();
  const swRect = switcher.getBoundingClientRect();
  const stripW = wrap.getBoundingClientRect().width;
  if (stageRect.width <= 0 || swRect.width <= 0) return;
  const desired = (swRect.left + swRect.width / 2) - stageRect.left;
  const pad = 14;
  const halfW = stripW / 2;
  const minCx = halfW + pad;
  const maxCx = stageRect.width - halfW - pad;
  const cx = minCx <= maxCx ? Math.max(minCx, Math.min(maxCx, desired)) : stageRect.width / 2;
  wrap.style.setProperty('--strip-cx', `${Math.round(cx)}px`);
  syncPhenomenonScrollHints();
}

function syncFrameModeUI() {
  document.body.classList.toggle('helio-mode', state.frameMode === 'heliocentric');
  document.body.classList.toggle('horizon-mode', state.frameMode === 'horizon');
  document.querySelectorAll('.frame-btn').forEach((btn) => {
    const active = btn.dataset.frame === state.frameMode;
    btn.classList.toggle('active', active);
    if (btn.getAttribute('role') === 'tab') {
      btn.setAttribute('aria-selected', String(active));
    }
  });
  const skyBtn = $('btn-open-sky-dome');
  if (skyBtn) {
    skyBtn.textContent = state.frameMode === 'horizon' ? 'Back to Geo ←' : 'Open Sky Dome →';
  }
  const navTabChk = $('chk-navagrahas-tab');
  if (navTabChk) {
    const alwaysShown = state.frameMode === 'heliocentric' || state.frameMode === 'horizon';
    navTabChk.disabled = alwaysShown;
    navTabChk.checked = alwaysShown ? true : state.showNavagrahas;
    const lbl = navTabChk.closest('.toggle-check');
    if (lbl) {
      lbl.classList.toggle('is-disabled', alwaysShown);
      lbl.title = state.frameMode === 'heliocentric'
        ? 'All planets are always shown in Helio mode'
        : (state.frameMode === 'horizon' ? 'All navagrahāḥ are always shown in Sky mode' : '');
    }
  }
  const pStrip = $('phenomenon-strip');
  if (pStrip) pStrip.scrollLeft = 0;
  requestAnimationFrame(syncPhenomenonStripCenter);
}

async function setFrameModeUI(mode, persist = true, focusOverride = null) {
  const next = mode === 'heliocentric' ? 'heliocentric' : (mode === 'horizon' ? 'horizon' : 'geocentric');
  state.frameMode = next;
  const nextFocus = focusOverride || state.frameFocus[next] || DEFAULT_FRAME_FOCUS[next];
  state.focusMode = nextFocus;
  state.frameFocus[next] = nextFocus;
  syncFrameModeUI();
  setSpeedUI(state.frameSpeeds[next] ?? DEFAULT_FRAME_SPEEDS[next] ?? 86400, false);
  updateConceptHudForFrame();
  if (persist) saveFeaturePreferences();
  if (state.scene) {
    state.scene.setFrameMode(next);
  }
  if (next === 'heliocentric' || next === 'horizon') {
    await ensureWindowAround(state.et);
  }
  refreshFrame(false, true);
  setFocusMode(nextFocus, true);

  // Align inspector panel contextually per frame (without moving cards in the DOM)
  if (next === 'heliocentric') {
    switchTab('navagrahas');
  } else if (next === 'horizon') {
    switchTab('panchanga');
    scrollToHorizonCard(true);
  } else if (nextFocus === 'nodes') {
    switchTab('navagrahas');
  } else {
    switchTab('panchanga');
  }
}

function updateConceptHudForFrame() {
  const fallback = state.frameMode === 'heliocentric'
    ? CONCEPT_TIPS['helio-overview']
    : (state.frameMode === 'horizon' ? CONCEPT_TIPS['sky-overview'] : CONCEPT_TIPS.overview);
  const tip = CONCEPT_TIPS[state.focusMode] || fallback;
  $('concept-hud-badge').textContent = tip.badge;
  $('concept-hud-body').textContent = tip.body;
  const legend = $('ring-legend');
  if (legend) {
    legend.classList.toggle('hidden', state.frameMode !== 'geocentric' || !(state.focusMode === 'nakshatra' || state.focusMode === 'overview'));
  }
}

async function resetFeatureToggles() {
  state.showLabels = DEFAULT_FEATURES.labels;
  state.showRashis = DEFAULT_FEATURES.rashis;
  state.showNakshatras = DEFAULT_FEATURES.nakshatras;
  state.showNakStars = DEFAULT_FEATURES.nakStars;
  state.showNodes = DEFAULT_FEATURES.nodes;
  state.showNavagrahas = DEFAULT_FEATURES.navagrahas;
  state.showStars = DEFAULT_FEATURES.stars;
  state.showCelEq = DEFAULT_FEATURES.celEq;
  state.showAyanaArc = DEFAULT_FEATURES.ayanaArc;
  state.showSkyGlow = DEFAULT_FEATURES.skyGlow;
  applyFeatureTogglesToUI();
  saveFeaturePreferences();
  refreshFrame(false, true);
}

function clampLabelScale(val) {
  return Math.round(Math.max(0.7, Math.min(2.5, Number(val) || 1.0)) * 100) / 100;
}

function getActiveLabelScale() {
  return state.labelScales[state.scriptMode] ?? DEFAULT_LABEL_SCALES[state.scriptMode] ?? 1.0;
}

function syncLabelSizeUI() {
  const sc = getActiveLabelScale();
  const pct = `${Math.round(sc * 100)}%`;
  const scriptLabel = state.scriptMode === 'deva' ? 'देव' : 'IAST';
  if ($('label-size-pop')) $('label-size-pop').value = String(sc);
  if ($('label-size-panel')) $('label-size-panel').value = String(sc);
  if ($('label-size-pop-val')) $('label-size-pop-val').textContent = pct;
  if ($('label-size-panel-val')) $('label-size-panel-val').textContent = pct;
  document.querySelectorAll('.label-script-tag').forEach((el) => {
    el.textContent = scriptLabel;
  });
}

function setLabelScale(scale, persist = true) {
  const clamped = clampLabelScale(scale);
  state.labelScales[state.scriptMode] = clamped;
  if (persist) {
    try {
      localStorage.setItem(STORAGE_LABEL_SCALE_KEY, JSON.stringify(state.labelScales));
    } catch {
      // Ignore storage errors
    }
  }
  syncLabelSizeUI();
  if (state.scene) {
    state.scene.setLabelScale(clamped);
  }
}

function setLabelsVisibleUI(visible, persist = true) {
  const show = Boolean(visible);
  state.showLabels = show;
  if (state.scene) state.scene.setLabelsVisible(show);
  if ($('btn-labels')) $('btn-labels').classList.toggle('active', show);
  if ($('chk-labels-pop')) $('chk-labels-pop').checked = show;
  if ($('chk-labels-panel')) $('chk-labels-panel').checked = show;
  if (persist) saveFeaturePreferences();
}

function setRashisVisibleUI(visible, persist = true) {
  const show = Boolean(visible);
  state.showRashis = show;
  if (state.scene) state.scene.setRashisVisible(show);
  if ($('chk-rashis-pop')) $('chk-rashis-pop').checked = show;
  if ($('chk-rashis-panel')) $('chk-rashis-panel').checked = show;
  if (persist) saveFeaturePreferences();
}

function setNakshatrasVisibleUI(visible, persist = true) {
  const show = Boolean(visible);
  state.showNakshatras = show;
  if (state.scene) state.scene.setNakshatrasVisible(show);
  if ($('chk-nakshatras-pop')) $('chk-nakshatras-pop').checked = show;
  if ($('chk-nakshatras-panel')) $('chk-nakshatras-panel').checked = show;
  if (persist) saveFeaturePreferences();
}

function setNodesVisibleUI(visible, persist = true) {
  const show = Boolean(visible);
  state.showNodes = show;
  if (state.scene) state.scene.setNodesVisible(show);
  if ($('chk-nodes-pop')) $('chk-nodes-pop').checked = show;
  if ($('chk-nodes-panel')) $('chk-nodes-panel').checked = show;
  if (persist) saveFeaturePreferences();
}

function setStarsVisibleUI(visible, persist = true) {
  const show = Boolean(visible);
  state.showStars = show;
  if (state.scene) state.scene.setStarfieldVisible(show);
  if ($('chk-stars-pop')) $('chk-stars-pop').checked = show;
  if ($('chk-stars-panel')) $('chk-stars-panel').checked = show;
  if (persist) saveFeaturePreferences();
}

function setCelEqVisibleUI(visible, persist = true) {
  const show = Boolean(visible);
  state.showCelEq = show;
  if (state.scene) state.scene.setCelestialEquatorVisible(show);
  if ($('chk-cel-eq-pop')) $('chk-cel-eq-pop').checked = show;
  if ($('chk-cel-eq-panel')) $('chk-cel-eq-panel').checked = show;
  if (persist) saveFeaturePreferences();
}

function setAyanaArcVisibleUI(visible, persist = true) {
  const show = Boolean(visible);
  state.showAyanaArc = show;
  if (state.scene) state.scene.setAyanaArcVisible(show);
  if ($('chk-ayana-arc-pop')) $('chk-ayana-arc-pop').checked = show;
  if ($('chk-ayana-arc-panel')) $('chk-ayana-arc-panel').checked = show;
  if (persist) saveFeaturePreferences();
}

function setSkyGlowVisibleUI(visible, persist = true) {
  const show = Boolean(visible);
  state.showSkyGlow = show;
  if (state.scene) state.scene.setSkyGlowVisible(show);
  if ($('chk-sky-glow-pop')) $('chk-sky-glow-pop').checked = show;
  if ($('chk-sky-glow-panel')) $('chk-sky-glow-panel').checked = show;
  if (persist) saveFeaturePreferences();
}

function syncMasaSystemUI() {
  document.querySelectorAll('.masa-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.masaSystem === state.masaSystem);
  });
}

function setMasaSystemUI(sys) {
  state.masaSystem = sys === 'purnimanta' ? 'purnimanta' : 'amanta';
  try {
    localStorage.setItem(STORAGE_MASA_KEY, state.masaSystem);
  } catch {
    // Ignore storage errors
  }
  syncMasaSystemUI();
  refreshFrame(false, true);
}

function setNakAsterismsVisibleUI(visible, persist = true) {
  const show = Boolean(visible);
  state.showNakStars = show;
  if (state.scene) state.scene.setNakAsterismsVisible(show);
  if ($('chk-nak-stars-pop')) $('chk-nak-stars-pop').checked = show;
  if ($('chk-nak-stars-panel')) $('chk-nak-stars-panel').checked = show;
  if (persist) saveFeaturePreferences();
}

async function setNavagrahasVisibleUI(visible, persist = true) {
  const show = Boolean(visible);
  state.showNavagrahas = show;
  if ($('chk-navagrahas-pop')) $('chk-navagrahas-pop').checked = show;
  if ($('chk-navagrahas-panel')) $('chk-navagrahas-panel').checked = show;
  if ($('chk-navagrahas-tab') && state.frameMode === 'geocentric') {
    $('chk-navagrahas-tab').checked = show;
  }
  if (state.scene) state.scene.setNavagrahasVisible(show);
  if (persist) saveFeaturePreferences();
  if (show) {
    await ensureWindowAround(state.et);
  }
  refreshFrame(false, true);
}

function applyScriptMode(mode, rerender = true) {
  state.scriptMode = mode === 'deva' ? 'deva' : 'iast';
  try {
    localStorage.setItem(STORAGE_SCRIPT_KEY, state.scriptMode);
  } catch {
    // Ignore storage errors
  }
  document.querySelectorAll('.script-btn:not(.frame-btn)').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.script === state.scriptMode);
  });
  document.querySelectorAll('[data-deva][data-iast]').forEach((el) => {
    el.textContent = state.scriptMode === 'deva' ? el.dataset.deva : el.dataset.iast;
  });
  syncLabelSizeUI();
  if (state.scene) {
    state.scene.setScriptMode(state.scriptMode, getActiveLabelScale());
  }
  renderGlossary();
  const pStrip = $('phenomenon-strip');
  if (pStrip) pStrip.scrollLeft = 0;
  requestAnimationFrame(syncPhenomenonStripCenter);
  if (rerender) refreshFrame(true, true);
}

function saveObserver(observer) {
  state.observer = observer;
  try {
    localStorage.setItem(STORAGE_LOC_KEY, JSON.stringify(observer));
  } catch {
    // Ignore storage errors
  }
  syncLocationInputs();
  refreshFrame(true, true);
}

function syncLocationInputs() {
  const obs = state.observer;
  const locSel = $('location-select');
  if (locSel) {
    const hasOpt = [...locSel.options].some((o) => o.value === obs.id);
    locSel.value = hasOpt ? obs.id : 'custom';
  }
  if ($('input-lat')) $('input-lat').value = obs.lat.toFixed(4);
  if ($('input-lon')) $('input-lon').value = obs.lon.toFixed(4);
  if ($('tz-select')) {
    const tzSel = $('tz-select');
    const hasTz = obs.timeZone && [...tzSel.options].some((o) => o.value === obs.timeZone);
    tzSel.value = hasTz ? obs.timeZone : '';
  }
  if ($('chk-geo-autopoll')) $('chk-geo-autopoll').checked = state.geoAutoPoll;
}

function findNearestPreset(lat, lon) {
  let best = null;
  let bestDist = Infinity;
  for (const p of OBSERVER_PRESETS) {
    if (p.id === 'utc') continue;
    const d = Math.hypot(p.lat - lat, p.lon - lon);
    if (d < bestDist) {
      bestDist = d;
      best = p;
    }
  }
  return bestDist < 1.2 ? best : null;
}

function requestUserLocation(isAuto = false) {
  const statusEl = $('geo-status');
  if (!navigator.geolocation) {
    if (statusEl) statusEl.textContent = 'Geolocation is not supported by this browser — select a city or enter Lat/Lon manually.';
    return;
  }
  if (statusEl) statusEl.textContent = isAuto ? 'Auto-polling your location…' : 'Requesting browser location permission…';

  navigator.geolocation.getCurrentPosition(
    (pos) => {
      const lat = pos.coords.latitude;
      const lon = pos.coords.longitude;
      const browserTz = Intl.DateTimeFormat().resolvedOptions().timeZone || null;
      const near = findNearestPreset(lat, lon);
      const label = near ? `Near ${near.short}` : 'My Location';
      const tzMin = -new Date().getTimezoneOffset();
      saveObserver({
        id: 'gps',
        name: label,
        short: near ? near.short : 'My Location',
        lat,
        lon,
        timeZone: browserTz,
        tzOffsetMin: tzMin,
        tzLabel: browserTz ? browserTz.split('/').pop().replace(/_/g, ' ') : 'Local',
      });
      if (statusEl) {
        statusEl.textContent = `Location active (${formatLatLonShort(lat, lon)}, ${browserTz || 'Local TZ'}).`;
      }
    },
    (err) => {
      if (statusEl) {
        if (err.code === 1) {
          statusEl.textContent = 'Location permission denied — pick any city or enter Lat/Lon manually.';
        } else {
          statusEl.textContent = `Could not get location (${err.message}). Select a location manually.`;
        }
      }
    },
    { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 }
  );
}

function startGeoAutoPolling() {
  stopGeoAutoPolling();
  requestUserLocation(true);
  if (navigator.geolocation && typeof navigator.geolocation.watchPosition === 'function') {
    state.geoWatchId = navigator.geolocation.watchPosition(
      (pos) => {
        const d = Math.hypot(pos.coords.latitude - state.observer.lat, pos.coords.longitude - state.observer.lon);
        if (d > 0.05) {
          const lat = pos.coords.latitude;
          const lon = pos.coords.longitude;
          const browserTz = Intl.DateTimeFormat().resolvedOptions().timeZone || null;
          const near = findNearestPreset(lat, lon);
          saveObserver({
            id: 'gps',
            name: near ? `Near ${near.short}` : 'My Location',
            short: near ? near.short : 'My Location',
            lat,
            lon,
            timeZone: browserTz,
            tzOffsetMin: -new Date().getTimezoneOffset(),
            tzLabel: 'Local',
          });
        }
      },
      () => {},
      { enableHighAccuracy: false, maximumAge: 300000 }
    );
  }
}

function stopGeoAutoPolling() {
  if (state.geoWatchId !== null && navigator.geolocation) {
    navigator.geolocation.clearWatch(state.geoWatchId);
    state.geoWatchId = null;
  }
}

async function initAutoGeolocation() {
  if (!navigator.geolocation) return;
  // Auto-poll automatically if user enabled Auto-poll OR browser permission is already granted and no manual city override
  if (state.geoAutoPoll) {
    startGeoAutoPolling();
    return;
  }
  if (navigator.permissions && typeof navigator.permissions.query === 'function') {
    try {
      const perm = await navigator.permissions.query({ name: 'geolocation' });
      const hasManualSaved = Boolean(localStorage.getItem(STORAGE_LOC_KEY)) && state.observer.id !== 'gps';
      if (perm.state === 'granted' && !hasManualSaved) {
        state.geoAutoPoll = true;
        syncLocationInputs();
        startGeoAutoPolling();
      }
    } catch {
      // Permissions API unsupported for geolocation in some browsers
    }
  }
}

// ---------------------------------------------------------------------------
// Actions & Controls Wiring
// ---------------------------------------------------------------------------

function populateStaticControls() {
  // Presets grid
  const pc = $('presets-container');
  pc.innerHTML = '';
  ASTRONOMICAL_PRESETS.forEach((pr) => {
    const b = document.createElement('button');
    b.className = 'preset-btn';
    b.dataset.preset = pr.id;
    b.innerHTML = `<strong>${pr.label}</strong><span>${pr.sub}</span>`;
    pc.appendChild(b);
  });

  // Location dropdown
  const locSel = $('location-select');
  locSel.innerHTML = '';
  OBSERVER_PRESETS.forEach((loc) => {
    const opt = document.createElement('option');
    opt.value = loc.id;
    opt.textContent = loc.name;
    locSel.appendChild(opt);
  });
  const customOpt = document.createElement('option');
  customOpt.value = 'custom';
  customOpt.textContent = 'Custom / My Location';
  locSel.appendChild(customOpt);
  syncLocationInputs();

  // Glossary category pills & initial render
  const catsEl = $('glossary-cats');
  if (catsEl) {
    catsEl.innerHTML = '';
    GLOSSARY_CATEGORIES.forEach((c) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `glossary-cat-btn${c.id === state.glossaryCat ? ' active' : ''}`;
      b.dataset.glossaryCat = c.id;
      if (c.deva) {
        b.dataset.deva = c.deva;
        b.dataset.iast = c.label;
      }
      b.textContent = (state.scriptMode === 'deva' && c.deva) ? c.deva : c.label;
      catsEl.appendChild(b);
    });
  }
  renderGlossary();
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (ch) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]
  ));
}

function renderGlossary() {
  const listEl = $('glossary-list');
  if (!listEl) return;
  const inputVal = $('glossary-search')?.value || '';
  const rawQ = inputVal.trim();
  $('glossary-search-clear')?.classList.toggle('hidden', inputVal.length === 0);
  const qLower = rawQ.toLowerCase();
  const qNorm = normalizeGlossaryQuery(rawQ);

  const matchesField = (text) => {
    if (!text) return false;
    return text.toLowerCase().includes(qLower) || (qNorm && normalizeGlossaryQuery(text).includes(qNorm));
  };
  const startsWithField = (text) => {
    if (!text) return false;
    return text.toLowerCase().startsWith(qLower) || (qNorm && normalizeGlossaryQuery(text).startsWith(qNorm));
  };

  const matched = GLOSSARY_TERMS.filter((item) => {
    if (state.glossaryCat !== 'all' && item.cat !== state.glossaryCat) return false;
    if (!rawQ) return true;
    const hay = `${item.term} ${item.deva} ${item.def} ${item.keywords || ''}`;
    return matchesField(hay);
  });

  if (rawQ) {
    const rankItem = (item) => {
      if (startsWithField(item.term) || startsWithField(item.deva)) return 0;
      if (matchesField(item.term) || matchesField(item.deva)) return 1;
      if (matchesField(item.keywords)) return 2;
      return 3;
    };
    matched.sort((a, b) => rankItem(a) - rankItem(b));
  }

  const countEl = $('glossary-count');
  if (countEl) {
    countEl.textContent = `${matched.length} / ${GLOSSARY_TERMS.length}`;
  }

  if (!matched.length) {
    listEl.innerHTML = `<div class="glossary-empty">No glossary term matched “${escapeHtml(rawQ)}”.</div>`;
    return;
  }

  const isDeva = state.scriptMode === 'deva';
  listEl.innerHTML = matched.map((item) => `
    <div class="glossary-item">
      <div class="glossary-item-head">
        <div>
          <span class="glossary-term">${escapeHtml(isDeva ? item.deva : item.term)}</span>
        </div>
        ${item.focus ? `<button type="button" class="glossary-focus-btn" data-glossary-focus="${item.focus}">Show in 3D →</button>` : ''}
      </div>
      <div class="glossary-def">${escapeHtml(item.def)}</div>
    </div>
  `).join('');
}

function setFocusMode(mode, animateCamera = true) {
  state.focusMode = mode;
  state.frameFocus[frameForMode(mode)] = mode;
  document.querySelectorAll('.mode-pill').forEach((btn) => {
    const active = btn.dataset.mode === mode;
    btn.classList.toggle('active', active);
    if (active && isMobileViewport()) {
      btn.scrollIntoView({ behavior: 'smooth', inline: 'nearest', block: 'nearest' });
    }
  });
  requestAnimationFrame(syncPhenomenonScrollHints);
  document.querySelectorAll('[data-focus-card]').forEach((card) => {
    card.classList.toggle('active-focus', card.dataset.focusCard === mode);
  });
  $('horizon-card')?.classList.toggle('active-focus', mode === 'sky-lagnam' || mode === 'sky-ayanam');
  $('calendar-card')?.classList.toggle('active-focus', mode === 'sky-ayanam');

  updateConceptHudForFrame();

  if (state.scene) {
    state.scene.setFocusMode(mode, animateCamera);
  }
  if (mode === 'helio-eclipses' && state.engine) {
    refreshFrame(false, false);
  }
}

function setPlaying(play) {
  state.playing = play;
  const icon = play ? '⏸' : '▶';
  $('btn-play').textContent = icon;
  $('m-btn-play').textContent = icon;
  if ($('mf-btn-play')) $('mf-btn-play').textContent = icon;
  syncAyanaTimelapseBtn();
  if (!play) refreshFrame(true, true);
}

async function jumpToEt(targetEt) {
  const clamped = clampEt(targetEt);
  await ensureWindowAround(clamped);
  state.et = clamped;
  state.scene.lastOrbitSampleEt = null;
  refreshFrame(true, true);
}

async function jumpToUtcIso(isoStr) {
  const et = isoStr ? state.lsk.str2et(isoStr) : state.lsk.dateToEt(Date.now());
  await jumpToEt(et);
}

async function applyPreset(presetId) {
  const pr = ASTRONOMICAL_PRESETS.find((p) => p.id === presetId);
  if (!pr) return;
  setPlaying(false);
  await jumpToUtcIso(pr.utcIso);
  if (pr.mode) setFocusMode(pr.mode, true);
}

function switchTab(tabId) {
  const safeId = $(`tab-${tabId}`) ? tabId : 'panchanga';
  state.activeTab = safeId;
  document.querySelectorAll('.panel-tab').forEach((t) => {
    const active = t.dataset.tab === safeId;
    t.classList.toggle('active', active);
    t.setAttribute('aria-selected', String(active));
  });
  document.querySelectorAll('.tab-pane').forEach((p) => {
    p.classList.toggle('active', p.id === `tab-${safeId}`);
  });
  const scroller = document.querySelector('.panel-scroll');
  if (scroller) scroller.scrollTop = 0;
}

function bindEvents() {
  // Script toggle (Devanagari vs IAST)
  document.querySelectorAll('.script-btn:not(.frame-btn)').forEach((btn) => {
    btn.addEventListener('click', () => applyScriptMode(btn.dataset.script, true));
  });

  // Observer reference frame toggle (Geo / Helio / Sky)
  document.querySelectorAll('.frame-btn').forEach((btn) => {
    btn.addEventListener('click', () => setFrameModeUI(btn.dataset.frame, true));
  });
  $('btn-open-sky-dome')?.addEventListener('click', () => {
    setFrameModeUI(state.frameMode === 'horizon' ? 'geocentric' : 'horizon', true);
  });
  $('btn-watch-ayanam')?.addEventListener('click', async () => {
    if (state.playing && state.sunriseLock && state.frameMode === 'horizon') {
      setPlaying(false);
      return;
    }
    if (state.frameMode !== 'horizon') {
      await setFrameModeUI('horizon', true, 'sky-ayanam');
    } else {
      setFocusMode('sky-ayanam', true);
    }
    if (!state.showAyanaArc) setAyanaArcVisibleUI(true, false);
    state.direction = 1;
    if ($('btn-reverse')) $('btn-reverse').textContent = 'Fwd';
    if ($('mf-btn-reverse')) $('mf-btn-reverse').textContent = 'Fwd';
    setSpeedUI('sunrise', true);
    setPlaying(true);
  });

  // Phenomenon strip horizontal scroll affordance (mobile / narrow screens)
  const pStrip = $('phenomenon-strip');
  pStrip?.addEventListener('scroll', syncPhenomenonScrollHints, { passive: true });
  $('btn-strip-left')?.addEventListener('click', () => {
    pStrip?.scrollBy({ left: -160, behavior: 'smooth' });
  });
  $('btn-strip-right')?.addEventListener('click', () => {
    pStrip?.scrollBy({ left: 160, behavior: 'smooth' });
  });

  // Phenomenon pills (context-aware per Geo / Helio / Sky frame)
  document.querySelectorAll('.mode-pill').forEach((btn) => {
    btn.addEventListener('click', () => {
      const m = btn.dataset.mode;
      if (m === 'sky-ayanam') {
        if (!state.showAyanaArc) setAyanaArcVisibleUI(true, false);
        setSpeedUI('sunrise', true);
        setFocusMode(m, true);
        switchTab('panchanga');
        scrollToHorizonCard(true);
        return;
      }
      if (m === 'sky-lagnam') {
        if (!state.showRashis) setRashisVisibleUI(true, false);
        if (state.sunriseLock) setSpeedUI(3600, true);
        setFocusMode(m, true);
        switchTab('panchanga');
        scrollToHorizonCard(true);
        return;
      }
      if (m === 'sky-dhruva') {
        if (!state.showCelEq) setCelEqVisibleUI(true, false);
        if (state.sunriseLock) setSpeedUI(3600, true);
        setFocusMode(m, true);
        return;
      }
      if (m === 'sky-nakshatra') {
        if (!state.showRashis) setRashisVisibleUI(true, false);
        if (!state.showNakshatras) setNakshatrasVisibleUI(true, false);
        if (!state.showNakStars) setNakAsterismsVisibleUI(true, false);
        setFocusMode(m, true);
        return;
      }
      if (m === 'sky-overview') {
        if (state.sunriseLock) setSpeedUI(3600, true);
        setFocusMode(m, true);
        return;
      }
      if (m === 'helio-vakri' || m === 'helio-eclipses') {
        setFocusMode(m, true);
        switchTab('navagrahas');
        return;
      }
      if (m === 'helio-seasons' || m === 'helio-overview') {
        setFocusMode(m, true);
        return;
      }
      setFocusMode(m, true);
      if (m === 'nodes') switchTab('navagrahas');
      else if (['tithi', 'nakshatra', 'yoga', 'vasara'].includes(m)) switchTab('panchanga');
    });
  });

  // Panchanga cards click -> focus 3D camera (auto-return to Geo if in Helio/Sky)
  document.querySelectorAll('[data-focus-card]').forEach((card) => {
    card.addEventListener('click', () => {
      const m = card.dataset.focusCard;
      if (state.frameMode !== 'geocentric') {
        setFrameModeUI('geocentric', true, m);
      } else {
        setFocusMode(m, true);
      }
    });
  });

  // Inspector tabs
  document.querySelectorAll('.panel-tab').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      if (state.sheetSuppressTabClick) {
        e.preventDefault();
        return;
      }
      switchTab(btn.dataset.tab);
      ensureMobileSheetMinHeight(0.46, 150);
    });
  });

  // 3D Diagram Labels popover & font size picker
  const labelPopover = $('label-popover');
  const setLabelPopoverOpen = (open) => {
    if (!labelPopover) return;
    labelPopover.classList.toggle('hidden', !open);
    $('btn-labels')?.setAttribute('aria-expanded', String(open));
  };

  $('btn-labels').addEventListener('click', (e) => {
    e.stopPropagation();
    const isOpen = labelPopover && !labelPopover.classList.contains('hidden');
    setLabelPopoverOpen(!isOpen);
  });

  document.addEventListener('click', (e) => {
    if (!labelPopover || labelPopover.classList.contains('hidden')) return;
    if (!e.target.closest('.label-menu-wrap')) setLabelPopoverOpen(false);
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && labelPopover && !labelPopover.classList.contains('hidden')) {
      setLabelPopoverOpen(false);
    }
  });

  $('chk-labels-pop')?.addEventListener('change', (e) => setLabelsVisibleUI(e.target.checked));
  $('chk-labels-panel')?.addEventListener('change', (e) => setLabelsVisibleUI(e.target.checked));
  $('chk-rashis-pop')?.addEventListener('change', (e) => setRashisVisibleUI(e.target.checked));
  $('chk-rashis-panel')?.addEventListener('change', (e) => setRashisVisibleUI(e.target.checked));
  $('chk-nakshatras-pop')?.addEventListener('change', (e) => setNakshatrasVisibleUI(e.target.checked));
  $('chk-nakshatras-panel')?.addEventListener('change', (e) => setNakshatrasVisibleUI(e.target.checked));
  $('chk-nak-stars-pop')?.addEventListener('change', (e) => setNakAsterismsVisibleUI(e.target.checked));
  $('chk-nak-stars-panel')?.addEventListener('change', (e) => setNakAsterismsVisibleUI(e.target.checked));
  $('chk-navagrahas-pop')?.addEventListener('change', (e) => setNavagrahasVisibleUI(e.target.checked));
  $('chk-navagrahas-panel')?.addEventListener('change', (e) => setNavagrahasVisibleUI(e.target.checked));
  $('chk-navagrahas-tab')?.addEventListener('change', (e) => setNavagrahasVisibleUI(e.target.checked));
  $('chk-nodes-pop')?.addEventListener('change', (e) => setNodesVisibleUI(e.target.checked));
  $('chk-nodes-panel')?.addEventListener('change', (e) => setNodesVisibleUI(e.target.checked));
  $('chk-stars-pop')?.addEventListener('change', (e) => setStarsVisibleUI(e.target.checked));
  $('chk-stars-panel')?.addEventListener('change', (e) => setStarsVisibleUI(e.target.checked));
  $('chk-cel-eq-pop')?.addEventListener('change', (e) => setCelEqVisibleUI(e.target.checked));
  $('chk-cel-eq-panel')?.addEventListener('change', (e) => setCelEqVisibleUI(e.target.checked));
  $('chk-ayana-arc-pop')?.addEventListener('change', (e) => setAyanaArcVisibleUI(e.target.checked));
  $('chk-ayana-arc-panel')?.addEventListener('change', (e) => setAyanaArcVisibleUI(e.target.checked));
  $('chk-sky-glow-pop')?.addEventListener('change', (e) => { setSkyGlowVisibleUI(e.target.checked); refreshFrame(false, true); });
  $('chk-sky-glow-panel')?.addEventListener('change', (e) => { setSkyGlowVisibleUI(e.target.checked); refreshFrame(false, true); });
  document.querySelectorAll('[data-features-reset]').forEach((btn) => {
    btn.addEventListener('click', () => resetFeatureToggles());
  });

  document.querySelectorAll('.masa-btn:not(.frame-btn)').forEach((btn) => {
    btn.addEventListener('click', () => setMasaSystemUI(btn.dataset.masaSystem));
  });
  $('label-size-pop')?.addEventListener('input', (e) => setLabelScale(parseFloat(e.target.value)));
  $('label-size-panel')?.addEventListener('input', (e) => setLabelScale(parseFloat(e.target.value)));

  document.querySelectorAll('[data-label-step]').forEach((btn) => {
    btn.addEventListener('click', () => {
      setLabelScale(getActiveLabelScale() + parseFloat(btn.dataset.labelStep));
    });
  });

  document.querySelectorAll('[data-label-reset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      setLabelScale(DEFAULT_LABEL_SCALES[state.scriptMode]);
    });
  });

  const stageEl = document.querySelector('.stage-wrap');
  const switcherEl = document.querySelector('.frame-switcher');
  if (typeof ResizeObserver !== 'undefined') {
    const stripRo = new ResizeObserver(() => syncPhenomenonStripCenter());
    if (stageEl) stripRo.observe(stageEl);
    if (switcherEl) stripRo.observe(switcherEl);
  }
  $('inspector-panel')?.addEventListener('transitionend', () => {
    if (state.scene) state.scene.resize();
    syncPhenomenonStripCenter();
  });

  $('btn-sidebar-toggle').addEventListener('click', () => {
    $('inspector-panel').classList.toggle('collapsed');
    syncPhenomenonStripCenter();
    setTimeout(() => {
      state.scene.resize();
      syncPhenomenonStripCenter();
    }, 240);
  });

  // Shareable permalink button (🔗)
  $('btn-share-link')?.addEventListener('click', () => copyPermalink());

  // Guided Introductory Tour relaunch button in Guide (paricayaḥ) tab
  $('btn-start-tour')?.addEventListener('click', () => state.tour?.start(0));

  // Searchable Glossary quick-open (?) + live search + category filters + 3D focus links
  $('btn-open-glossary')?.addEventListener('click', () => {
    $('inspector-panel').classList.remove('collapsed');
    switchTab('guide');
    ensureMobileSheetMinHeight(0.62, 240);
    setTimeout(() => {
      $('glossary-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      $('glossary-search')?.focus();
    }, 60);
  });

  $('glossary-search')?.addEventListener('input', renderGlossary);
  $('glossary-search-clear')?.addEventListener('click', () => {
    const input = $('glossary-search');
    if (input) {
      input.value = '';
      input.focus();
    }
    renderGlossary();
  });

  $('glossary-cats')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-glossary-cat]');
    if (!btn) return;
    state.glossaryCat = btn.dataset.glossaryCat;
    document.querySelectorAll('.glossary-cat-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.glossaryCat === state.glossaryCat);
    });
    renderGlossary();
  });

  $('glossary-list')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-glossary-focus]');
    if (!btn) return;
    const targetMode = btn.dataset.glossaryFocus;
    const targetFrame = frameForMode(targetMode);
    if (state.frameMode !== targetFrame) {
      setFrameModeUI(targetFrame, true, targetMode);
    } else {
      setFocusMode(targetMode, true);
    }
    if (isMobileViewport()) {
      const { wsH } = getMobileSheetBounds();
      if ((state.sheetHeightPx ?? wsH * 0.38) > wsH * 0.5) {
        setMobileSheetHeight(Math.round(wsH * 0.32), { animate: true });
      }
    }
  });

  $('btn-hud-collapse').addEventListener('click', (e) => {
    const hud = $('concept-hud');
    const collapsed = hud.classList.toggle('collapsed');
    e.currentTarget.textContent = collapsed ? '+' : '−';
  });

  // Mobile free-draggable bottom drawer
  initMobileSheetDrag();

  // Playback controls (desktop + mobile)
  $('btn-play').addEventListener('click', () => setPlaying(!state.playing));
  $('m-btn-play').addEventListener('click', () => setPlaying(!state.playing));
  $('mf-btn-play')?.addEventListener('click', () => setPlaying(!state.playing));

  const onToggleReverse = () => {
    state.direction *= -1;
    const lbl = state.direction > 0 ? 'Fwd' : 'Rev';
    if ($('btn-reverse')) $('btn-reverse').textContent = lbl;
    if ($('mf-btn-reverse')) $('mf-btn-reverse').textContent = lbl;
  };
  $('btn-reverse').addEventListener('click', onToggleReverse);
  $('mf-btn-reverse')?.addEventListener('click', onToggleReverse);

  $('speed-select').addEventListener('change', (e) => setSpeedUI(e.target.value, true));
  $('m-speed-select').addEventListener('change', (e) => setSpeedUI(e.target.value, true));
  $('mf-speed-select')?.addEventListener('change', (e) => setSpeedUI(e.target.value, true));

  const onNow = () => { setPlaying(false); jumpToUtcIso(null); };
  $('btn-now').addEventListener('click', onNow);
  $('m-btn-now').addEventListener('click', onNow);
  $('mf-btn-now')?.addEventListener('click', onNow);

  const onDatePick = (val) => {
    if (!val) return;
    setPlaying(false);
    jumpToUtcIso(val + ':00Z');
  };
  $('datetime-picker').addEventListener('change', (e) => onDatePick(e.target.value));
  $('m-datetime-picker').addEventListener('change', (e) => onDatePick(e.target.value));

  // Step buttons (days & Tithis)
  document.querySelectorAll('[data-step-days]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      setPlaying(false);
      const target = clampEt(state.et + Number(btn.dataset.stepDays) * SEC_PER_DAY);
      await ensureWindowAround(target);
      const finalEt = (state.sunriseLock && state.engine)
        ? state.engine.findGeometricSunriseEt(target, state.observer)
        : target;
      await jumpToEt(finalEt);
    });
  });

  document.querySelectorAll('[data-step-tithi]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      setPlaying(false);
      const dir = Number(btn.dataset.stepTithi);
      const curElong = state.engine.evalElongation(state.et);
      const curIdx = Math.floor(curElong / 12);
      const targetDeg = ((curIdx + (dir > 0 ? 1 : 0)) * 12 + (dir < 0 ? -6 : 6) + 360) % 360;
      const found = state.engine.findNextElongation(state.et, targetDeg, dir);
      if (found) await jumpToEt(found);
      else await jumpToEt(state.et + dir * 0.984 * SEC_PER_DAY);
    });
  });

  const jumpToPhase = async (deg) => {
    setPlaying(false);
    await ensureWindowAround(state.et + 32 * SEC_PER_DAY);
    const t = state.engine.findNextElongation(state.et, deg, +1);
    if (t) await jumpToEt(t);
  };
  $('btn-next-purnima').addEventListener('click', () => jumpToPhase(180));
  $('m-btn-purnima').addEventListener('click', () => jumpToPhase(180));
  $('btn-next-amavasya').addEventListener('click', () => jumpToPhase(0));
  $('m-btn-amavasya').addEventListener('click', () => jumpToPhase(0));

  // Inclination exaggeration slider
  $('inclination-slider').addEventListener('input', (e) => {
    const scale = parseFloat(e.target.value);
    state.scene.setInclinationScale(scale);
    $('inclination-scale-val').textContent =
      scale === 1 ? '1.0× (True 5.14°)' : `${scale.toFixed(2)}× (${(5.145 * scale).toFixed(1)}° visual)`;
    refreshFrame(false, false);
  });

  // Presets (both Events tab & Nodes tab)
  document.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-preset]');
    if (btn) applyPreset(btn.dataset.preset);
  });

  $('btn-demo-regression').addEventListener('click', () => {
    if (state.frameMode !== 'geocentric') {
      setFrameModeUI('geocentric', true, 'nodes');
    } else {
      setFocusMode('nodes', true);
    }
    setSpeedUI(31557600, true); // 1 year/sec
    state.direction = 1;
    $('btn-reverse').textContent = 'Fwd';
    if ($('mf-btn-reverse')) $('mf-btn-reverse').textContent = 'Fwd';
    setPlaying(true);
  });

  // Eclipse Finder (grahaṇam) — Next / Prev Solar & Lunar Eclipse + Clickable Local Contacts
  $('local-eclipse-card')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-jump-et]');
    if (!btn) return;
    const targetEt = Number(btn.dataset.jumpEt);
    if (Number.isFinite(targetEt)) {
      setPlaying(false);
      jumpToEt(targetEt);
    }
  });

  document.querySelectorAll('[data-find-eclipse]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (!state.engine) return;
      const type = btn.dataset.findEclipse;
      const dir = Number(btn.dataset.eclipseDir) || 1;
      const visibleOnly = Boolean($('chk-eclipse-local-only')?.checked);
      const statusEl = $('eclipse-finder-status');
      const allBtns = document.querySelectorAll('[data-find-eclipse]');
      allBtns.forEach((b) => { b.disabled = true; });
      if (statusEl) {
        const typeLbl = type === 'solar' ? 'solar eclipse (sūryagrahaṇam)' : 'lunar eclipse (candragrahaṇam)';
        statusEl.textContent = `Scanning SPICE for ${dir > 0 ? 'next' : 'previous'} ${visibleOnly ? 'locally visible ' : ''}${typeLbl}…`;
      }
      setPlaying(false);
      try {
        const found = await state.engine.findNextEclipse(state.et, type, dir, {
          observer: state.observer,
          visibleOnly,
          maxYears: visibleOnly ? 18 : 4,
        });
        updateSpiceBadge();
        if (found) {
          await jumpToEt(found.maxEt);
          if (state.frameMode === 'geocentric') {
            setFocusMode('nodes', true);
          }
          if (statusEl) {
            const dtStr = formatDateTimeForObserver(found.localMaxDate, state.observer);
            statusEl.textContent = `Found ${found.globalKindInfo.en} ${type} eclipse — ${dtStr}. ${found.visibleHere ? 'Click any contact time above to jump!' : 'Tick "Visible in …" to scan for locally visible eclipses.'}`;
          }
          $('local-eclipse-card')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        } else if (statusEl) {
          statusEl.textContent = `No matching ${visibleOnly ? 'locally visible ' : ''}${type} eclipse found within the search window (1950–2050).`;
        }
      } catch (err) {
        console.error('[Eclipse Finder Error]', err);
        if (statusEl) statusEl.textContent = `Eclipse search failed — ${err.message}`;
      } finally {
        allBtns.forEach((b) => { b.disabled = false; });
      }
    });
  });

  // Ayanamsa selector (synced between Almanac card & Time/Location panel)
  const onAyanamsaChange = (val) => {
    if (!AYANAMSA_SYSTEMS[val]) return;
    state.ayanamsa = val;
    if ($('ayanamsa-select')) $('ayanamsa-select').value = val;
    if ($('ayanamsa-select-almanac')) $('ayanamsa-select-almanac').value = val;
    saveFeaturePreferences();
    refreshFrame(true, true);
  };
  $('ayanamsa-select').addEventListener('change', (e) => onAyanamsaChange(e.target.value));
  $('ayanamsa-select-almanac')?.addEventListener('change', (e) => onAyanamsaChange(e.target.value));

  // Quick location buttons (Topbar pill + Panchanga bar + Sunrise jump)
  const openLocationSettings = () => {
    $('inspector-panel').classList.remove('collapsed');
    switchTab('controls');
    ensureMobileSheetMinHeight(0.50, 180);
    setTimeout(() => {
      $('location-control-box')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 60);
  };
  $('btn-location-pill').addEventListener('click', openLocationSettings);
  $('btn-quick-loc-change').addEventListener('click', openLocationSettings);
  $('btn-quick-gps').addEventListener('click', () => requestUserLocation(false));
  $('btn-jump-sunrise').addEventListener('click', () => {
    if (!state.lastSunriseDate) return;
    setPlaying(false);
    jumpToEt(state.lsk.dateToEt(state.lastSunriseDate));
    setFocusMode('vasara', true);
  });

  // Observer location selector, manual lat/lon/TZ, GPS & Auto-poll
  $('location-select').addEventListener('change', (e) => {
    const found = OBSERVER_PRESETS.find((l) => l.id === e.target.value);
    if (!found) return;
    stopGeoAutoPolling();
    state.geoAutoPoll = false;
    try { localStorage.setItem(STORAGE_AUTO_GEO_KEY, 'false'); } catch {}
    saveObserver({ ...found });
    $('geo-status').textContent = `Manual location set to ${found.name}.`;
  });

  const applyManualLocation = () => {
    const lat = parseFloat($('input-lat').value);
    const lon = parseFloat($('input-lon').value);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return;
    const clampedLat = Math.max(-66, Math.min(66, lat));
    const clampedLon = Math.max(-180, Math.min(180, lon));
    const selectedTz = $('tz-select').value || null;
    const approxTzMin = Math.round(clampedLon / 15) * 60;
    const sign = approxTzMin >= 0 ? '+' : '−';
    stopGeoAutoPolling();
    state.geoAutoPoll = false;
    try { localStorage.setItem(STORAGE_AUTO_GEO_KEY, 'false'); } catch {}
    saveObserver({
      id: 'custom',
      name: `Custom (${formatLatLonShort(clampedLat, clampedLon)})`,
      short: formatLatLonShort(clampedLat, clampedLon),
      lat: clampedLat,
      lon: clampedLon,
      timeZone: selectedTz,
      tzOffsetMin: approxTzMin,
      tzLabel: selectedTz ? selectedTz.split('/').pop() : `UTC${sign}${Math.abs(approxTzMin / 60)}`,
    });
    $('geo-status').textContent = `Custom coordinates applied (${formatLatLonShort(clampedLat, clampedLon)}).`;
  };
  $('input-lat').addEventListener('change', applyManualLocation);
  $('input-lon').addEventListener('change', applyManualLocation);
  $('tz-select').addEventListener('change', applyManualLocation);
  $('btn-apply-manual-loc').addEventListener('click', applyManualLocation);

  $('btn-geolocate').addEventListener('click', () => requestUserLocation(false));

  $('chk-geo-autopoll').addEventListener('change', (e) => {
    state.geoAutoPoll = e.target.checked;
    try { localStorage.setItem(STORAGE_AUTO_GEO_KEY, String(state.geoAutoPoll)); } catch {}
    if (state.geoAutoPoll) {
      startGeoAutoPolling();
    } else {
      stopGeoAutoPolling();
      $('geo-status').textContent = 'Auto-polling disabled. Manual location active.';
    }
  });

  $('chk-topocentric').addEventListener('change', (e) => {
    state.topocentric = e.target.checked;
    saveFeaturePreferences();
    refreshFrame(true, true);
  });

  // Preload Full Kernel button
  $('btn-preload-full').addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    btn.disabled = true;
    const totalMb = ((state.spk.fileSize + (state.pck ? state.pck.fileSize : 0)) / (1024 * 1024)).toFixed(1);
    btn.textContent = `Downloading ${totalMb} MB…`;
    try {
      const tasks = [state.spk.preloadFull()];
      if (state.pck) tasks.push(state.pck.preloadFull());
      await Promise.all(tasks);
      updateSpiceBadge();
    } catch (err) {
      btn.disabled = false;
      btn.textContent = 'Retry Full Preload';
    }
  });

  // Custom .bsp / .bpc file upload & drag-and-drop
  const loadCustomKernelFile = async (file) => {
    if (!file) return;
    const lower = file.name.toLowerCase();
    if (lower.endsWith('.bsp')) {
      const buf = await file.arrayBuffer();
      state.spk = SpiceSPK.fromArrayBuffer(buf);
      state.kernelName = file.name;
      [state.minEt, state.maxEt] = state.spk.getCoverage();
      state.et = clampEt(state.et);
      state.engine = new JyotishaEngine(state.spk, state.lsk, state.pck);
      state.scene.lastOrbitSampleEt = null;
      updateSpiceBadge();
      refreshFrame(true, true);
    } else if (lower.endsWith('.bpc')) {
      const buf = await file.arrayBuffer();
      const customPck = SpicePCK.fromArrayBuffer(buf);
      if (state.pck instanceof SpicePCKPool) {
        state.pck.addLoaded(customPck, file.name, true);
      } else {
        state.pck = customPck;
      }
      state.pckKernelName = file.name;
      state.engine = new JyotishaEngine(state.spk, state.lsk, state.pck);
      updateSpiceBadge();
      refreshFrame(true, true);
    }
  };

  $('input-custom-bsp').addEventListener('change', (e) => {
    if (e.target.files[0]) loadCustomKernelFile(e.target.files[0]);
  });

  window.addEventListener('dragover', (e) => {
    e.preventDefault();
    $('drop-overlay').classList.remove('hidden');
  });
  window.addEventListener('dragleave', (e) => {
    if (e.relatedTarget === null) $('drop-overlay').classList.add('hidden');
  });
  window.addEventListener('drop', (e) => {
    e.preventDefault();
    $('drop-overlay').classList.add('hidden');
    if (e.dataTransfer.files[0]) loadCustomKernelFile(e.dataTransfer.files[0]);
  });

  // Keyboard shortcuts (Space = Play/Pause, Left/Right = ±1 day)
  window.addEventListener('keydown', (e) => {
    if (['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName)) return;
    if (e.code === 'Space') {
      e.preventDefault();
      setPlaying(!state.playing);
    } else if (e.code === 'ArrowRight' || e.code === 'ArrowLeft') {
      setPlaying(false);
      const dir = e.code === 'ArrowRight' ? 1 : -1;
      const target = clampEt(state.et + dir * SEC_PER_DAY);
      ensureWindowAround(target).then(() => {
        const finalEt = (state.sunriseLock && state.engine)
          ? state.engine.findGeometricSunriseEt(target, state.observer)
          : target;
        jumpToEt(finalEt);
      });
    }
  });
}

function isMobileViewport() {
  return window.innerWidth <= 900;
}

function getMobileSheetBounds() {
  const ws = document.querySelector('.workspace');
  const wsH = (ws && ws.clientHeight) || Math.max(320, window.innerHeight - 48);
  const minH = 44;
  const maxH = Math.max(minH + 120, Math.round(wsH - 12));
  return { wsH, minH, maxH };
}

let sheetAnimTimer = null;

function setMobileSheetHeight(heightPx, { animate = false } = {}) {
  const ws = document.querySelector('.workspace');
  const panel = $('inspector-panel');
  const stage = document.querySelector('.stage-wrap');
  const handle = $('sheet-handle');
  if (!panel) return;

  if (!isMobileViewport()) {
    panel.style.height = '';
    panel.classList.remove('sheet-dragging', 'sheet-animating');
    if (ws) {
      ws.classList.remove('sheet-animating');
      ws.style.removeProperty('--sheet-h');
    }
    if (stage) stage.classList.remove('stage-tight');
    return;
  }

  const { wsH, minH, maxH } = getMobileSheetBounds();
  const clamped = Math.round(Math.max(minH, Math.min(maxH, heightPx)));
  state.sheetHeightPx = clamped;
  state.sheetHeightRatio = clamped / wsH;

  if (sheetAnimTimer !== null) {
    clearTimeout(sheetAnimTimer);
    sheetAnimTimer = null;
  }
  if (animate) {
    panel.classList.add('sheet-animating');
    if (ws) ws.classList.add('sheet-animating');
    sheetAnimTimer = setTimeout(() => {
      panel.classList.remove('sheet-animating');
      if (ws) ws.classList.remove('sheet-animating');
      sheetAnimTimer = null;
    }, 240);
  } else {
    panel.classList.remove('sheet-animating');
    if (ws) ws.classList.remove('sheet-animating');
  }

  panel.style.height = `${clamped}px`;
  if (ws) ws.style.setProperty('--sheet-h', `${clamped}px`);

  if (stage) {
    stage.classList.toggle('stage-tight', wsH - clamped < 150);
  }
  if (handle) {
    handle.setAttribute('aria-valuemin', String(minH));
    handle.setAttribute('aria-valuemax', String(maxH));
    handle.setAttribute('aria-valuenow', String(clamped));
  }
}

function ensureMobileSheetMinHeight(targetRatio, minVisiblePx) {
  if (!isMobileViewport()) return;
  const { wsH } = getMobileSheetBounds();
  const cur = state.sheetHeightPx ?? Math.round(wsH * state.sheetHeightRatio);
  if (cur < minVisiblePx) {
    setMobileSheetHeight(Math.round(wsH * targetRatio), { animate: true });
  }
}

function syncMobileSheetLayout(animate = false) {
  const ws = document.querySelector('.workspace');
  const panel = $('inspector-panel');
  if (!panel) return;
  if (!isMobileViewport()) {
    panel.style.height = '';
    panel.classList.remove('sheet-dragging', 'sheet-animating');
    if (ws) {
      ws.classList.remove('sheet-animating');
      ws.style.removeProperty('--sheet-h');
    }
    document.querySelector('.stage-wrap')?.classList.remove('stage-tight');
    return;
  }
  const { wsH } = getMobileSheetBounds();
  setMobileSheetHeight(wsH * state.sheetHeightRatio, { animate });
}

function initMobileSheetDrag() {
  const ws = document.querySelector('.workspace');
  const panel = $('inspector-panel');
  const handle = $('sheet-handle');
  const tabs = document.querySelector('.panel-tabs');
  if (!panel || !handle) return;

  let activePointerId = null;
  let startY = 0;
  let startX = 0;
  let startHeight = 0;
  let dragStarted = false;
  let startedOnTabs = false;

  const beginTracking = (e, fromTabs) => {
    if (!isMobileViewport()) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    activePointerId = e.pointerId;
    startY = e.clientY;
    startX = e.clientX;
    startHeight = panel.getBoundingClientRect().height;
    dragStarted = !fromTabs;
    startedOnTabs = fromTabs;
    state.sheetSuppressTabClick = false;

    if (!fromTabs) {
      state.sheetDragging = true;
      panel.classList.remove('sheet-animating');
      if (ws) ws.classList.remove('sheet-animating');
      panel.classList.add('sheet-dragging');
      try { handle.setPointerCapture(e.pointerId); } catch {}
      e.preventDefault();
    }
  };

  const onPointerMove = (e) => {
    if (activePointerId === null || e.pointerId !== activePointerId) return;
    const dy = startY - e.clientY;
    const dx = Math.abs(e.clientX - startX);

    if (!dragStarted) {
      if (Math.abs(dy) < 8) return;
      if (dx > Math.abs(dy)) {
        activePointerId = null;
        return;
      }
      dragStarted = true;
      state.sheetDragging = true;
      state.sheetSuppressTabClick = true;
      panel.classList.remove('sheet-animating');
      if (ws) ws.classList.remove('sheet-animating');
      panel.classList.add('sheet-dragging');
    }

    e.preventDefault();
    setMobileSheetHeight(startHeight + dy, { animate: false });
  };

  const endTracking = (e) => {
    if (activePointerId === null || e.pointerId !== activePointerId) return;
    try { handle.releasePointerCapture(e.pointerId); } catch {}
    const wasDragging = dragStarted;
    activePointerId = null;
    dragStarted = false;
    state.sheetDragging = false;
    panel.classList.remove('sheet-dragging');

    if (wasDragging && startedOnTabs) {
      setTimeout(() => { state.sheetSuppressTabClick = false; }, 60);
    }
    startedOnTabs = false;
  };

  handle.addEventListener('pointerdown', (e) => beginTracking(e, false));
  if (tabs) {
    tabs.addEventListener('pointerdown', (e) => beginTracking(e, true));
  }
  window.addEventListener('pointermove', onPointerMove, { passive: false });
  window.addEventListener('pointerup', endTracking);
  window.addEventListener('pointercancel', endTracking);

  // Keyboard accessibility for handle separator
  handle.addEventListener('keydown', (e) => {
    if (!isMobileViewport()) return;
    const { wsH, minH, maxH } = getMobileSheetBounds();
    const cur = state.sheetHeightPx ?? Math.round(wsH * state.sheetHeightRatio);
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      setMobileSheetHeight(cur + 44, { animate: true });
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setMobileSheetHeight(cur - 44, { animate: true });
    } else if (e.key === 'Home') {
      e.preventDefault();
      setMobileSheetHeight(maxH, { animate: true });
    } else if (e.key === 'End') {
      e.preventDefault();
      setMobileSheetHeight(minH, { animate: true });
    }
  });

  const onViewportResize = () => {
    if (!state.sheetDragging) {
      syncMobileSheetLayout(false);
    }
    syncPhenomenonStripCenter();
    state.scene?.resize();
  };
  window.addEventListener('resize', onViewportResize);
  window.visualViewport?.addEventListener('resize', onViewportResize);
}

init();
