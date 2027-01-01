// Copyright 2027 Siddarth Kaki
// SPDX-License-Identifier: Apache-2.0

/**
 * Guided Introductory Tour for खगोलः (khagolaḥ)
 *
 * Non-intrusive, spotlight-driven walkthrough covering:
 *   1. Welcome & 3D stage controls
 *   2. Three Reference Frames (Geo bhūkendrikam, Helio sūryakendrikam, Sky khagoladarśanam)
 *   3. Contextual Focus Phenomena
 *   4. Live Almanac (pañcāṅgam, cāndramāsaḥ, & lagnam)
 *   5. Planets, Nodes, & Eclipse Finder (navagrahāḥ & grahaṇam)
 *   6. Time Playback & Sunrise Time-Lapse
 *   7. Display Controls, Location, & Searchable Glossary (kośaḥ)
 */

export const STORAGE_TOUR_KEY = 'jyotisha.tourSeen.v1';

const TOUR_STEPS = [
  {
    id: 'welcome',
    kicker: 'Welcome',
    titleIast: 'svāgatam — Welcome to खगोलः • khagolaḥ',
    titleDeva: 'स्वागतम् — खगोलः',
    body:
      'An interactive 3D planetarium for jyotiṣa-siddhāntaḥ running 100% locally in your browser. Drag anywhere on the sky to orbit, scroll or pinch to zoom, and switch between IAST and देव (Devanagari) at any time.',
    selector: null,
    preferPos: 'center',
  },
  {
    id: 'frames',
    kicker: 'Reference Frames',
    titleIast: 'Geo, Helio, & Sky Modes',
    titleDeva: 'भूकेन्द्रिकम् • सूर्यकेन्द्रिकम् • खगोलदर्शनम्',
    body:
      'Switch between three 3D perspectives — Geo (bhūkendrikam) for Earth-centered pañcāṅgam and lunar nodes, Helio (sūryakendrikam) for Sun-centered planetary orbits and seasons, and Sky (khagoladarśanam) for your observer-centered local sky dome.',
    selector: '.frame-switcher',
    preferPos: 'bottom',
    pad: 6,
    collapseMobile: true,
  },
  {
    id: 'phenomena',
    kicker: 'Focus Phenomena',
    titleIast: 'Contextual Phenomenon Strip',
    titleDeva: 'दार्शनिकविषयाः • Focus Modes',
    body:
      'Each mode reveals a contextual strip of astronomical phenomena to explore. Pick any focus pill to highlight the relevant 3D geometry and frame the camera automatically.',
    selector: '#phenomenon-strip-wrap',
    preferPos: 'bottom',
    pad: 6,
    collapseMobile: true,
  },
  {
    id: 'almanac',
    kicker: 'Live Almanac',
    titleIast: 'pañcāṅgam, cāndramāsaḥ, & lagnam',
    titleDeva: 'पञ्चाङ्गम् • चान्द्रमासः • लग्नम्',
    body:
      'Inspect all five limbs of pañcāṅgam (tithiḥ, vāsaraḥ, nakṣatram, yogaḥ, and karaṇam), lunar month and adhikamāsaḥ detection, tropical vs. sidereal ayanam, and rising lagnam. Click any limb card to focus the 3D scene on its geometry.',
    selector: '#inspector-panel',
    mobileSelector: '#inspector-panel .panel-tabs',
    preferPos: 'left',
    mobilePos: 'top',
    pad: 4,
    tab: 'panchanga',
    expandMobile: true,
  },
  {
    id: 'navagrahas',
    kicker: 'Planets, Nodes, & Eclipses',
    titleIast: 'navagrahāḥ & grahaṇam Finder',
    titleDeva: 'नवग्रहाः • ग्रहणान्वेषकः',
    body:
      'Track all nine navagrahāḥ (with vakrī retrograde, astaḥ combustion, and grahayutiḥ badges), true vs. mean rāhuḥ ☊ and ketuḥ ☋, and jump to any solar or lunar eclipse (1950–2050) with clickable local contact times (sparśaḥ, madhyam, and mokṣaḥ).',
    selector: '#inspector-panel',
    mobileSelector: '#inspector-panel .panel-tabs',
    preferPos: 'left',
    mobilePos: 'top',
    pad: 4,
    tab: 'navagrahas',
    expandMobile: true,
  },
  {
    id: 'controls',
    kicker: 'Time & Location',
    titleIast: 'kāladeśau — Location, ayanāṁśaḥ, & Layers',
    titleDeva: 'कालदेशौ — स्थानम् • अयनांशः • विकल्पाः',
    body:
      'Choose a preset city, use your current location, or enter custom coordinates, switch between Lahiri (citrapakṣaḥ) and Tropical (sāyanam) ayanāṁśaḥ, toggle topocentric lunar parallax and 3D overlays, or inspect and load SPICE ephemeris kernels.',
    selector: '#inspector-panel',
    mobileSelector: '#inspector-panel .panel-tabs',
    preferPos: 'left',
    mobilePos: 'top',
    pad: 4,
    tab: 'controls',
    expandMobile: true,
  },
  {
    id: 'guide',
    kicker: 'Guide & Glossary',
    titleIast: 'paricayaḥ — Guide & kośaḥ Glossary',
    titleDeva: 'परिचयः — मार्गदर्शिका • कोशः',
    body:
      'Search the kośaḥ Glossary in Sanskrit or English to look up any astronomical or jyotiṣam term, explore classical siddhāntaḥ explanations and equations, or relaunch this guided tour anytime from the top of this tab.',
    selector: '#inspector-panel',
    mobileSelector: '#inspector-panel .panel-tabs',
    preferPos: 'left',
    mobilePos: 'top',
    pad: 4,
    tab: 'guide',
    expandMobile: true,
  },
  {
    id: 'timeline',
    kicker: 'Time Simulation',
    titleIast: 'Time Playback & Navigation',
    titleDeva: 'कालगतिः • Time Playback',
    body:
      'Play forward or backward from 1 min / s up to 1 yr / s, pick any date and time (1950–2050), step by day or tithiḥ, or jump straight to pūrṇimā, amāvāsyā, or Now.',
    selector: '.timeline-dock',
    mobileSelector: '#mobile-time-dock',
    preferPos: 'top',
    mobilePos: 'top',
    pad: 6,
    collapseMobile: true,
  },
  {
    id: 'topbar-tools',
    kicker: 'Quick Tools',
    titleIast: 'Script, Display Layers, & Share Links',
    titleDeva: 'लिपिः • Display Layers, & Share Links',
    body:
      'Toggle between देव and IAST, jump straight to your city, customize 3D overlays and label size under Aa, copy a shareable permalink for the exact date and view with 🔗, or open the Glossary with ?.',
    selector: '.topbar-actions',
    preferPos: 'bottom',
    pad: 6,
    collapseMobile: true,
  },
];

export class GuidedTour {
  constructor(hooks) {
    this.hooks = hooks || {};
    this.active = false;
    this.index = 0;
    this.savedState = null;
    this._lastStepNavAt = 0;

    this.overlay = document.getElementById('tour-overlay');
    this.scrimEl = document.getElementById('tour-scrim');
    this.scrimPath = document.getElementById('tour-scrim-path');
    this.spotlight = document.getElementById('tour-spotlight');
    this.card = document.getElementById('tour-card');
    this.kickerEl = document.getElementById('tour-kicker');
    this.stepEl = document.getElementById('tour-step-count');
    this.titleEl = document.getElementById('tour-title');
    this.bodyEl = document.getElementById('tour-body');
    this.dotsEl = document.getElementById('tour-dots');
    this.btnBack = document.getElementById('tour-btn-back');
    this.btnNext = document.getElementById('tour-btn-next');
    this.btnSkip = document.getElementById('tour-btn-skip');
    this.btnClose = document.getElementById('tour-btn-close');

    this._onResize = () => {
      if (this.active) this._positionCurrent();
    };
    this._onKeyDown = (e) => {
      if (!this.active) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        this.finish(true);
      } else if (e.key === 'ArrowRight' || e.key === 'Enter') {
        if (document.activeElement === this.btnBack || document.activeElement === this.btnSkip) return;
        e.preventDefault();
        this.next();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        this.prev();
      }
    };

    this._bind();
  }

  _bind() {
    if (!this.overlay) return;
    this.btnNext?.addEventListener('click', () => this.next());
    this.btnBack?.addEventListener('click', () => this.prev());
    this.btnSkip?.addEventListener('click', () => this.finish(true));
    this.btnClose?.addEventListener('click', () => this.finish(true));
    this.card?.addEventListener('click', (e) => e.stopPropagation());
    this.overlay.addEventListener('click', (e) => {
      if (e.target === this.overlay) {
        if (performance.now() - this._lastStepNavAt < 400) return;
        this.finish(true);
      }
    });
    window.addEventListener('resize', this._onResize);
    window.addEventListener('orientationchange', this._onResize);
    window.visualViewport?.addEventListener('resize', this._onResize);
    window.visualViewport?.addEventListener('scroll', this._onResize);
    window.addEventListener('keydown', this._onKeyDown);
  }

  hasSeen() {
    try {
      return localStorage.getItem(STORAGE_TOUR_KEY) === '1';
    } catch {
      return false;
    }
  }

  markSeen() {
    try {
      localStorage.setItem(STORAGE_TOUR_KEY, '1');
    } catch {
      // Ignore storage restrictions
    }
  }

  start(fromIndex = 0) {
    if (!this.overlay) return;
    this.savedState = this.hooks.captureState ? this.hooks.captureState() : null;
    this.active = true;
    this.index = Math.max(0, Math.min(TOUR_STEPS.length - 1, fromIndex));
    this._lastStepNavAt = performance.now();
    this.card?.classList.add('no-anim');
    this.spotlight?.classList.add('no-anim');
    this.overlay.classList.remove('hidden');
    this.overlay.setAttribute('aria-hidden', 'false');
    document.body.classList.add('tour-active');
    this._renderStep();
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        this.card?.classList.remove('no-anim');
        this.spotlight?.classList.remove('no-anim');
      });
    });
  }

  next() {
    if (!this.active) return;
    const now = performance.now();
    if (now - this._lastStepNavAt < 300) return;
    this._lastStepNavAt = now;
    if (this.index >= TOUR_STEPS.length - 1) {
      this.finish(false);
      return;
    }
    this.index += 1;
    this._renderStep();
  }

  prev() {
    if (!this.active || this.index <= 0) return;
    const now = performance.now();
    if (now - this._lastStepNavAt < 300) return;
    this._lastStepNavAt = now;
    this.index -= 1;
    this._renderStep();
  }

  finish(skipped = false) {
    if (!this.active) return;
    this.active = false;
    this.markSeen();
    this.overlay.classList.add('hidden');
    this.overlay.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('tour-active');
    if (this.hooks.onFinish) {
      this.hooks.onFinish({ skipped, savedState: this.savedState });
    }
    this.savedState = null;
  }

  _getTargetElement(step) {
    const isMob = this.hooks.isMobile ? this.hooks.isMobile() : window.innerWidth <= 860;
    const candidates = isMob
      ? [step.mobileSelector, step.selector, step.fallbackSelector]
      : [step.selector, step.fallbackSelector];
    for (const sel of candidates) {
      if (!sel) continue;
      const el = document.querySelector(sel);
      if (!el) continue;
      const r = el.getBoundingClientRect();
      if (r.width > 4 && r.height > 4) return el;
    }
    return null;
  }

  _renderStep() {
    const step = TOUR_STEPS[this.index];
    if (!step) return;

    // Ensure inspector sidebar / mobile drawer & tab match the step cleanly
    if (this.hooks.prepareStep) {
      this.hooks.prepareStep(step);
    }

    const isDeva = this.hooks.getScriptMode ? this.hooks.getScriptMode() === 'deva' : false;
    this.kickerEl.textContent = step.kicker;
    this.stepEl.textContent = `${this.index + 1} / ${TOUR_STEPS.length}`;
    this.titleEl.textContent = isDeva ? step.titleDeva : step.titleIast;
    this.bodyEl.textContent = step.body;

    // Progress dots
    this.dotsEl.innerHTML = TOUR_STEPS.map((s, i) => (
      `<button type="button" class="tour-dot${i === this.index ? ' active' : ''}${i < this.index ? ' done' : ''}" data-tour-idx="${i}" aria-label="Step ${i + 1}: ${s.kicker}"></button>`
    )).join('');
    this.dotsEl.querySelectorAll('.tour-dot').forEach((dot) => {
      dot.addEventListener('click', () => {
        const idx = parseInt(dot.dataset.tourIdx, 10);
        if (Number.isFinite(idx)) {
          this.index = idx;
          this._renderStep();
        }
      });
    });

    this.btnBack.disabled = this.index === 0;
    this.btnBack.classList.toggle('hidden', this.index === 0);
    const isLast = this.index === TOUR_STEPS.length - 1;
    this.btnSkip.classList.toggle('hidden', isLast);
    this.btnNext.textContent = isLast ? 'Start Exploring ✓' : (this.index === 0 ? 'Start Tour →' : 'Next →');

    // Position immediately to avoid (0, 0) flash, then refine after layout/scroll settles
    this._positionCurrent();
    requestAnimationFrame(() => {
      if (step.scrollTarget) {
        const scrollEl = document.querySelector(step.scrollTarget);
        if (scrollEl) {
          scrollEl.scrollIntoView({ behavior: 'auto', block: 'nearest' });
        }
      }
      requestAnimationFrame(() => this._positionCurrent());
    });
  }

  _updateScrim(vw, vh, hole) {
    if (!this.scrimEl || !this.scrimPath) return;
    const W = Math.max(1, Math.round(vw));
    const H = Math.max(1, Math.round(vh));
    this.scrimEl.setAttribute('viewBox', `0 0 ${W} ${H}`);
    const outer = `M0,0 H${W} V${H} H0 Z`;
    if (!hole) {
      this.scrimPath.setAttribute('d', outer);
      return;
    }
    const x = Math.max(0, Math.round(hole.x));
    const y = Math.max(0, Math.round(hole.y));
    const w = Math.max(0, Math.min(W - x, Math.round(hole.w)));
    const h = Math.max(0, Math.min(H - y, Math.round(hole.h)));
    const r = Math.min(12, Math.floor(w / 2), Math.floor(h / 2));
    // Rounded-rect cutout path (evenodd rule punches a crisp hole without 9999px box-shadows)
    const inner =
      `M${x + r},${y} ` +
      `H${x + w - r} A${r},${r} 0 0 1 ${x + w},${y + r} ` +
      `V${y + h - r} A${r},${r} 0 0 1 ${x + w - r},${y + h} ` +
      `H${x + r} A${r},${r} 0 0 1 ${x},${y + h - r} ` +
      `V${y + r} A${r},${r} 0 0 1 ${x + r},${y} Z`;
    this.scrimPath.setAttribute('d', `${outer} ${inner}`);
  }

  _positionCurrent() {
    if (!this.active) return;
    const step = TOUR_STEPS[this.index];
    const ovRect = this.overlay.getBoundingClientRect();
    const vv = window.visualViewport;
    const vw = ovRect.width || document.documentElement.clientWidth || window.innerWidth;
    const rawVh = ovRect.height || document.documentElement.clientHeight || window.innerHeight;
    const vh = vv && vv.height > 200 ? Math.min(rawVh, vv.height) : rawVh;
    const isMob = this.hooks.isMobile ? this.hooks.isMobile() : vw <= 900;
    const targetEl = this._getTargetElement(step);

    const cw = Math.min(this.card.offsetWidth || this.card.getBoundingClientRect().width || 350, vw - 24);
    const ch = Math.min(this.card.offsetHeight || this.card.getBoundingClientRect().height || 210, vh - 24);
    const margin = 12;

    if (!targetEl) {
      // Centered welcome card (full dark scrim, no spotlight cutout)
      this.overlay.classList.add('is-centered');
      this.spotlight.classList.add('hidden');
      this._updateScrim(vw, rawVh, null);
      this.card.style.left = `${Math.max(margin, Math.round((vw - cw) / 2))}px`;
      this.card.style.top = `${Math.max(margin, Math.round((vh - ch) / 2))}px`;
      return;
    }

    this.overlay.classList.remove('is-centered');
    const tr = targetEl.getBoundingClientRect();
    const pad = step.pad ?? 6;
    const sx = Math.max(4, tr.left - ovRect.left - pad);
    const sy = Math.max(4, tr.top - ovRect.top - pad);
    const sw = Math.min(vw - sx - 4, tr.width + pad * 2);
    const sh = Math.min(vh - sy - 4, tr.height + pad * 2);

    this._updateScrim(vw, rawVh, { x: sx, y: sy, w: sw, h: sh });
    this.spotlight.classList.remove('hidden');
    this.spotlight.style.left = `${Math.round(sx)}px`;
    this.spotlight.style.top = `${Math.round(sy)}px`;
    this.spotlight.style.width = `${Math.round(sw)}px`;
    this.spotlight.style.height = `${Math.round(sh)}px`;

    const gap = 14;
    const pref = isMob ? (step.mobilePos || step.preferPos || 'bottom') : (step.preferPos || 'bottom');
    let left = (vw - cw) / 2;
    let top = (vh - ch) / 2;

    if (pref === 'left' && !isMob && sx - gap - cw >= margin) {
      left = sx - gap - cw;
      top = Math.max(64, Math.min(vh - ch - margin, sy + Math.min(48, sh * 0.2)));
    } else if (pref === 'right' && !isMob && sx + sw + gap + cw <= vw - margin) {
      left = sx + sw + gap;
      top = Math.max(64, Math.min(vh - ch - margin, sy));
    } else if (pref === 'top' && sy - gap - ch >= margin) {
      left = isMob ? (vw - cw) / 2 : (sx + sw / 2 - cw / 2);
      top = sy - gap - ch;
    } else if (sy + sh + gap + ch <= vh - margin) {
      left = isMob ? (vw - cw) / 2 : (sx + sw / 2 - cw / 2);
      top = sy + sh + gap;
    } else if (sy - gap - ch >= margin) {
      left = isMob ? (vw - cw) / 2 : (sx + sw / 2 - cw / 2);
      top = sy - gap - ch;
    } else {
      left = (vw - cw) / 2;
      top = Math.max(margin, vh - ch - margin);
    }

    left = Math.max(margin, Math.min(vw - cw - margin, left));
    top = Math.max(margin, Math.min(vh - ch - margin, top));

    this.card.style.left = `${Math.round(left)}px`;
    this.card.style.top = `${Math.round(top)}px`;
  }
}
