/**
 * Interactive 3D Jyotisha Siddhanta Planetarium Scene (Three.js)
 *
 * Non-to-scale schematic layout driven by real NASA JPL SPICE unit vectors:
 *   - Ecliptic of Date frame mapped right-handedly to Three.js:
 *       (x_ecl, y_ecl, z_ecl) -> (x_ecl, z_ecl, -y_ecl)
 *     so looking down from North Ecliptic Pole (+Y), longitudes increase counter-clockwise.
 *   - Bhumi (Earth) at center with true axial tilt (23.44°), live GAST rotation,
 *     Sun-lit day/night terminator, and observer pin for Vasara (sunrise) visualization.
 *   - Surya (Sun) & Chandra (Moon) with real lunar phases, SPICE-sampled 3D lunar orbit,
 *     adjustable inclination exaggeration (1× true 5.14° to 4×), and ecliptic drop-line.
 *   - Rahu ☊ / Ketu ☋ nodal intersection line & tilted lunar orbital plane disk.
 *   - Outer 12-Rashi & 27-Nakshatra celestial sphere ring rotating live with Ayanamsa,
 *     plus Vernal Equinox vs. Nirayana 0° Ayanamsa comparison arc.
 *   - Dynamic concept overlays for Tithi/Karana elongation wedge, Yoga sum vector,
 *     Nakshatra projection ray, and Eclipse alignment beam.
 */

import * as THREE from '../vendor/three.module.min.js';
import { OrbitControls } from '../vendor/OrbitControls.js';
import {
  DEG2RAD, RASHIS, NAKSHATRAS, CLASSICAL_PLANETS, mod360,
  computeYogataraEcliptic, projectEclipticToRim,
} from './jyotisha-engine.js';
import { pxform } from './spice-reader.js';
import { NAKSHATRA_ASTERISM_STARS, NAKSHATRA_ASTERISMS } from './nakshatra-asterisms.js';
import { HIPPARCOS_STARS, HIPPARCOS_STAR_COUNT, bvToRgb } from './hipparcos-stars.js';

const R_EARTH = 0.54;
const R_MOON  = 2.85;
const R_SUN   = 5.00;
const R_EARTH_HELIO = 3.65;
const R_MOON_HELIO  = 0.78;
const R_RASHI_IN  = 5.92;
const R_RASHI_OUT = 6.62;
const R_NAK_IN    = 6.96;
const R_NAK_OUT   = 7.82;
const R_YOGATARA  = R_NAK_OUT; // Cylindrical anchor radius: yogatārāḥ & nakṣatram star groups share the outer rim

/**
 * Convert True Ecliptic of Date vector [x, y, z] -> Three.js Vector3 (x, z, -y).
 * Optionally exaggerates the out-of-ecliptic z component for visual clarity while
 * preserving exact ecliptic longitude and re-normalizing onto radius `radius`.
 */
function eclUnitToThree(uEcl, radius, inclScale = 1.0) {
  const x = uEcl[0];
  const y = uEcl[1];
  const z = uEcl[2] * inclScale;
  const norm = Math.hypot(x, y, z) || 1;
  return new THREE.Vector3((x / norm) * radius, (z / norm) * radius, -(y / norm) * radius);
}

/**
 * Convert ecliptic longitude (deg, Tropical Sayana) at latitude 0 -> Three.js Vector3.
 */
function lonToThree(lonTropDeg, radius, yOffset = 0) {
  const rad = lonTropDeg * DEG2RAD;
  return new THREE.Vector3(Math.cos(rad) * radius, yOffset, -Math.sin(rad) * radius);
}

// ---------------------------------------------------------------------------
// Procedural Canvas Textures (Zero External Assets)
// ---------------------------------------------------------------------------

function createGlowTexture(innerColor, midColor, outerColor = 'rgba(0,0,0,0)') {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 64);
  g.addColorStop(0, innerColor);
  g.addColorStop(0.32, midColor);
  g.addColorStop(1, outerColor);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createEarthTexture() {
  const w = 2048, h = 1024;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');

  // Deep ocean gradient
  const og = ctx.createLinearGradient(0, 0, 0, h);
  og.addColorStop(0, '#1e3c63');
  og.addColorStop(0.10, '#132e54');
  og.addColorStop(0.50, '#0d264a');
  og.addColorStop(0.90, '#132e54');
  og.addColorStop(1, '#26476f');
  ctx.fillStyle = og;
  ctx.fillRect(0, 0, w, h);

  // Subtle lat/lon graticule
  ctx.strokeStyle = 'rgba(130, 185, 255, 0.14)';
  ctx.lineWidth = 1.2;
  for (let lon = -180; lon <= 180; lon += 30) {
    const x = ((lon + 180) / 360) * w;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  for (let lat = -60; lat <= 60; lat += 30) {
    const y = ((90 - lat) / 180) * h;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }
  // Equator highlight
  ctx.strokeStyle = 'rgba(130, 210, 255, 0.30)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(0, h / 2);
  ctx.lineTo(w, h / 2);
  ctx.stroke();

  // Latitude-aware subtle land biome gradient
  const landGrad = ctx.createLinearGradient(0, 0, 0, h);
  landGrad.addColorStop(0.0, '#6e949a');
  landGrad.addColorStop(0.16, '#366f68');
  landGrad.addColorStop(0.34, '#367560');
  landGrad.addColorStop(0.50, '#2a6f59');
  landGrad.addColorStop(0.66, '#3a745d');
  landGrad.addColorStop(0.84, '#3c6e6a');
  landGrad.addColorStop(1.0, '#7a9ca6');

  const poly = (pts, fill = landGrad, stroke = '#59bfa2', lw = 2.0) => {
    ctx.beginPath();
    pts.forEach(([lon, lat], i) => {
      const x = ((lon + 180) / 360) * w;
      const y = ((90 - lat) / 180) * h;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lw;
    ctx.lineJoin = 'round';
    ctx.stroke();
  };

  // North & Central America
  poly([
    [-168,65],[-162,70],[-156,71],[-141,69],[-133,69],[-124,70],[-114,68],[-102,68],[-94,69],[-88,67],
    [-93,63],[-94,59],[-89,57],[-82,55],[-79,52],[-79,56],[-77,62],[-70,61],[-65,60],[-62,56],[-56,52],
    [-60,48],[-66,46],[-61,45],[-67,44],[-70,42],[-74,40],[-75,36],[-81,31],[-80,25],[-82,25],[-82,28],
    [-85,30],[-90,29],[-97,26],[-97,22],[-96,19],[-91,18],[-90,21],[-87,21],[-88,16],[-83,15],[-83,10],
    [-78,9],[-79,8],[-84,9],[-87,13],[-92,14],[-97,16],[-105,20],[-107,23],[-110,27],[-114,31],[-110,23],
    [-112,24],[-115,28],[-117,32],[-121,35],[-124,40],[-124,48],[-129,52],[-134,58],[-141,60],[-150,60],
    [-154,57],[-162,55],[-160,58],[-165,60],[-166,63]
  ]);
  // Arctic Canada & Caribbean islands
  poly([[-82,73],[-72,71],[-64,66],[-66,62],[-75,64],[-84,70]]); // Baffin
  poly([[-118,73],[-104,73],[-102,69],[-115,69]]); // Victoria
  poly([[-85,82],[-64,82],[-74,77],[-88,78]]); // Ellesmere
  poly([[-59,51],[-53,50],[-53,47],[-59,48]]); // Newfoundland
  poly([[-85,22],[-80,23],[-74,20],[-77,20],[-82,21]]); // Cuba
  poly([[-74,19],[-69,19],[-69,18],[-73,18]]); // Hispaniola

  // Greenland (icy tint)
  poly([
    [-44,60],[-37,65],[-25,69],[-19,74],[-18,80],[-25,83],[-44,83],[-60,81],[-70,77],[-56,74],
    [-53,68],[-52,64],[-49,61]
  ], '#6f97ab', '#9ec7db', 1.8);

  // Iceland
  poly([[-24,65],[-19,66],[-14,65],[-15,64],[-22,64]]);

  // South America
  poly([
    [-78,9],[-75,11],[-71,12],[-68,10],[-62,10],[-58,7],[-52,4],[-50,1],[-44,-2],[-38,-4],[-35,-6],
    [-35,-10],[-38,-13],[-40,-20],[-42,-23],[-48,-26],[-53,-34],[-58,-38],[-63,-41],[-65,-45],[-67,-50],
    [-68,-54],[-71,-55],[-74,-52],[-75,-46],[-73,-39],[-71,-30],[-70,-18],[-76,-14],[-81,-5],[-80,0],[-77,5]
  ]);

  // Europe
  poly([
    [-9,37],[-9,43],[-2,43],[-4,48],[2,51],[8,54],[9,57],[11,57],[10,54],[14,54],[19,55],[21,57],[24,60],
    [21,63],[25,66],[29,65],[22,60],[18,59],[15,56],[12,56],[11,59],[6,59],[5,62],[11,65],[16,69],[25,71],
    [31,70],[37,68],[41,66],[36,64],[40,65],[45,67],[54,68],[60,68],[60,52],[46,46],[39,47],[34,45],[29,46],
    [28,41],[24,40],[23,37],[20,39],[18,42],[14,45],[12,44],[16,41],[18,40],[16,38],[13,41],[9,44],[5,43],
    [3,42],[0,39],[-2,37],[-6,36]
  ]);
  // Great Britain & Ireland & Med islands
  poly([[-6,50],[-5,53],[-5,56],[-6,58],[-2,58],[-2,55],[1,53],[1,51],[-2,50]]); // GB
  poly([[-10,52],[-10,55],[-6,55],[-6,52]]); // Ireland
  poly([[12,38],[15,38],[15,37],[13,37]]); // Sicily
  poly([[8,41],[10,41],[10,39],[8,39]]); // Sardinia

  // Africa
  poly([
    [-6,36],[0,36],[10,37],[11,33],[16,31],[20,32],[25,31],[32,31],[34,28],[37,22],[39,16],[43,12],
    [49,11],[51,11],[48,6],[41,-1],[40,-10],[40,-15],[35,-20],[33,-26],[28,-33],[20,-35],[18,-33],
    [15,-26],[12,-17],[13,-10],[9,-1],[9,4],[4,6],[-4,5],[-8,4],[-13,8],[-17,14],[-17,21],[-13,28],[-9,32]
  ]);
  // Madagascar
  poly([[49,-12],[50,-16],[47,-25],[44,-25],[44,-20],[46,-15]]);

  // Asia (with detailed Arabian Peninsula, India, SE Asia, East Asia, Siberia)
  poly([
    [27,41],[35,42],[41,41],[39,37],[36,36],[35,32],[33,31],[35,28],[39,21],[43,13],[46,13],[53,16],
    [59,22],[56,26],[51,26],[48,30],[52,28],[57,25],[62,25],[67,25],[69,23],[69,21],[72,21],[73,19],
    [74,15],[76,10],[77.5,8.1],[79.5,10],[80.3,13.5],[82,16.5],[85,19.5],[87.5,21.5],[89,22],[92,21],
    [94,16],[97,16],[98,10],[100,6],[103.8,1.3],[104.2,2.5],[102,6],[100,13],[103,12],[105,9],[109,12],
    [109,16],[106,20],[110,21],[115,22],[120,25],[122,30],[120,34],[122,37],[118,39],[121,40],[124,40],
    [126,35],[129,35],[129,40],[132,43],[136,45],[141,51],[138,56],[146,59],[155,60],[160,57],[157,51],
    [162,56],[165,60],[174,63],[179,66],[172,69],[160,70],[146,72],[135,71],[125,73],[113,74],[104,77],
    [94,75],[85,73],[77,72],[72,73],[67,70],[60,68],[60,52],[46,46],[49,40],[45,39],[39,40]
  ]);
  // Sri Lanka & Asian/Indo-Pacific islands
  poly([[80,9.7],[81.8,7.6],[80.6,6.0],[79.8,7.3]]); // Sri Lanka
  poly([[95,5],[99,3],[105,-5],[103,-6],[97,1]]); // Sumatra
  poly([[105,-6],[114,-8],[114,-9],[106,-7]]); // Java
  poly([[109,1],[115,6],[119,5],[118,-3],[112,-3],[109,-1]]); // Borneo
  poly([[119,1],[125,1],[123,-4],[119,-5]]); // Sulawesi
  poly([[131,-1],[138,-2],[146,-6],[150,-10],[144,-9],[136,-5]]); // New Guinea
  poly([[120,18],[122,18],[124,13],[121,14]]); // Luzon
  poly([[122,8],[126,9],[126,6],[123,6]]); // Mindanao
  poly([[120,22],[121.5,25],[122,24],[120.5,22]]); // Taiwan
  poly([[131,34],[136,34],[140,36],[141,41],[139,40],[135,36]]); // Honshu
  poly([[140,42],[144,44],[145,43],[142,42]]); // Hokkaido
  poly([[130,33],[132,33],[131,31],[130,32]]); // Kyushu
  poly([[142,54],[144,50],[143,46],[142,48]]); // Sakhalin

  // Australia, Tasmania & New Zealand
  poly([
    [114,-22],[118,-20],[122,-18],[126,-14],[130,-12],[136,-12],[136,-15],[141,-17],[142,-11],[145,-15],
    [149,-21],[153,-26],[153,-32],[150,-37],[145,-38],[140,-37],[137,-35],[134,-33],[128,-32],[122,-34],
    [115,-34],[114,-28]
  ]);
  poly([[145,-41],[148,-41],[147,-43],[145,-43]]); // Tasmania
  poly([[173,-35],[178,-38],[175,-41],[174,-38]]); // NZ North
  poly([[172,-41],[174,-42],[168,-46],[167,-45]]); // NZ South

  // Antarctica (realistic coastline + Antarctic Peninsula)
  poly([
    [-180,-76],[-160,-78],[-140,-75],[-115,-74],[-95,-73],[-75,-71],[-65,-67],[-58,-63],[-56,-65],
    [-61,-72],[-45,-77],[-25,-75],[-5,-70],[15,-70],[35,-69],[55,-67],[75,-69],[95,-66],[115,-67],
    [135,-66],[155,-69],[170,-72],[170,-77],[180,-77],[180,-90],[-180,-90]
  ], '#7da2b8', '#a8cbe0', 1.8);

  // Highlight Ujjain meridian (75.7885° E) subtly in gold
  const ujjainX = ((75.7885 + 180) / 360) * w;
  ctx.strokeStyle = 'rgba(246, 198, 92, 0.45)';
  ctx.lineWidth = 1.6;
  ctx.setLineDash([7, 7]);
  ctx.beginPath();
  ctx.moveTo(ujjainX, 0);
  ctx.lineTo(ujjainX, h);
  ctx.stroke();
  ctx.setLineDash([]);

  // Subtle North Polar sea-ice cap
  const iceGrad = ctx.createLinearGradient(0, 0, 0, 56);
  iceGrad.addColorStop(0, 'rgba(215, 236, 255, 0.55)');
  iceGrad.addColorStop(1, 'rgba(215, 236, 255, 0)');
  ctx.fillStyle = iceGrad;
  ctx.fillRect(0, 0, w, 56);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createMoonTexture() {
  const w = 512, h = 256;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#c8ccd4';
  ctx.fillRect(0, 0, w, h);

  // Subtle maria & craters (deterministic pseudo-random)
  let seed = 42;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  for (let i = 0; i < 18; i++) {
    const x = rand() * w;
    const y = 30 + rand() * (h - 60);
    const r = 14 + rand() * 34;
    const g = ctx.createRadialGradient(x, y, 2, x, y, r);
    g.addColorStop(0, 'rgba(92, 98, 112, 0.42)');
    g.addColorStop(1, 'rgba(92, 98, 112, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let i = 0; i < 85; i++) {
    const x = rand() * w;
    const y = 12 + rand() * (h - 24);
    const r = 2 + rand() * 7;
    ctx.strokeStyle = 'rgba(245, 248, 255, 0.28)';
    ctx.fillStyle = 'rgba(130, 136, 150, 0.22)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function drawLabelTexture(text, options = {}) {
  const {
    subtext = '',
    color = '#f5f7ff',
    subColor = '#b9c6e4',
    bg = 'rgba(10, 15, 28, 0.72)',
    border = 'rgba(255, 255, 255, 0.18)',
    fontSize = 26,
  } = options;

  const dpr = 1.5;
  const mainPx = Math.round(fontSize * dpr);
  const subPx = Math.round(fontSize * 0.72 * dpr);
  const mainFont = `600 ${mainPx}px "Noto Serif", "Noto Serif Devanagari", "Noto Sans", Georgia, serif`;
  const subFont = `500 ${subPx}px "Noto Sans", "Noto Serif Devanagari", system-ui, sans-serif`;

  const c = document.createElement('canvas');
  const ctx = c.getContext('2d');
  ctx.font = mainFont;
  let maxW = ctx.measureText(text).width;
  if (subtext) {
    ctx.font = subFont;
    maxW = Math.max(maxW, ctx.measureText(subtext).width);
  }

  const pad = Math.round(4 * dpr);
  const h = subtext ? Math.round(86 * dpr) : Math.round(54 * dpr);
  const w = Math.max(h, Math.ceil(maxW + 34 * dpr));
  c.width = w;
  c.height = h;

  ctx.clearRect(0, 0, c.width, c.height);
  if (bg) {
    const rad = Math.round(13 * dpr);
    ctx.fillStyle = bg;
    ctx.strokeStyle = border;
    ctx.lineWidth = Math.round(2 * dpr);
    ctx.beginPath();
    ctx.roundRect(pad, pad, c.width - pad * 2, c.height - pad * 2, rad);
    ctx.fill();
    ctx.stroke();
  }

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = mainFont;
  ctx.fillStyle = color;
  ctx.fillText(text, c.width / 2, subtext ? Math.round(31 * dpr) : c.height / 2 + Math.round(1.5 * dpr));

  if (subtext) {
    ctx.font = subFont;
    ctx.fillStyle = subColor;
    ctx.fillText(subtext, c.width / 2, Math.round(62 * dpr));
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return { tex, width: c.width / dpr, height: c.height / dpr };
}

function applyLabelSpriteScale(sprite, labelScale = 1.0) {
  const baseScale = sprite.userData.baseScale || 1.0;
  const w = sprite.userData.texW || 120;
  const h = sprite.userData.texH || 54;
  // Normalize to consistent 3D font height regardless of single-line vs two-line pill height
  const worldPerPx = (baseScale * labelScale * 0.65) / 68;
  sprite.scale.set(w * worldPerPx, h * worldPerPx, 1);
}

function createLabelSprite(text, options = {}) {
  const { scale = 1.0 } = options;
  const { tex, width, height } = drawLabelTexture(text, options);
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false });
  const sprite = new THREE.Sprite(mat);
  sprite.renderOrder = 20;
  sprite.userData.labelOpts = { ...options };
  sprite.userData.baseScale = scale;
  sprite.userData.texW = width;
  sprite.userData.texH = height;
  applyLabelSpriteScale(sprite, 1.0);
  return sprite;
}

function updateLabelSprite(sprite, text, subtextOverride = undefined, labelScale = 1.0) {
  const opts = { ...sprite.userData.labelOpts };
  if (subtextOverride !== undefined) opts.subtext = subtextOverride;
  const { tex, width, height } = drawLabelTexture(text, opts);
  if (sprite.material.map) sprite.material.map.dispose();
  sprite.material.map = tex;
  sprite.material.needsUpdate = true;
  sprite.userData.texW = width;
  sprite.userData.texH = height;
  applyLabelSpriteScale(sprite, labelScale);
}

function drawFlatRingTexture(text, color = '#dbe6ff', fontSize = 28) {
  const dpr = 1.5;
  const px = Math.round(fontSize * dpr);
  const font = `600 ${px}px "Noto Serif", "Noto Serif Devanagari", "Noto Sans", Georgia, serif`;
  const c = document.createElement('canvas');
  const ctx = c.getContext('2d');
  ctx.font = font;
  const textW = ctx.measureText(text).width;
  c.width = Math.max(Math.round(64 * dpr), Math.ceil(textW + 24 * dpr));
  c.height = Math.round(68 * dpr);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.fillText(text, c.width / 2, c.height / 2 + Math.round(2 * dpr));
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return { tex, aspect: c.width / c.height };
}

function applyFlatRingScale(sprite, labelScale = 1.0) {
  const baseH = sprite.userData.baseScaleY || 0.31;
  const aspect = sprite.userData.aspect || 4.0;
  sprite.scale.set(baseH * aspect * labelScale, baseH * labelScale, 1);
}

function createFlatRingLabel(text, color = '#dbe6ff', fontSize = 28, baseScaleY = 0.31) {
  const { tex, aspect } = drawFlatRingTexture(text, color, fontSize);
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0.88 });
  const sprite = new THREE.Sprite(mat);
  sprite.userData.flatOpts = { color, fontSize };
  sprite.userData.baseScaleY = baseScaleY;
  sprite.userData.aspect = aspect;
  applyFlatRingScale(sprite, 1.0);
  return sprite;
}

function updateFlatRingLabel(sprite, text, labelScale = 1.0) {
  const { color, fontSize } = sprite.userData.flatOpts;
  const { tex, aspect } = drawFlatRingTexture(text, color, fontSize);
  if (sprite.material.map) sprite.material.map.dispose();
  sprite.material.map = tex;
  sprite.material.needsUpdate = true;
  sprite.userData.aspect = aspect;
  applyFlatRingScale(sprite, labelScale);
}

// ---------------------------------------------------------------------------
// Main Planetarium Scene Controller
// ---------------------------------------------------------------------------

export class PlanetariumScene {
  constructor(container, scriptMode = 'iast', labelScale = 1.0) {
    this.container = container;
    this.scriptMode = scriptMode;
    this.labelScale = labelScale;
    this.inclinationScale = 2.5;
    this.focusMode = 'overview';
    this.frameMode = 'geocentric'; // 'geocentric' | 'heliocentric'
    this.theme = 'dark';
    this.showLabels = true;
    this.showRashis = true;
    this.showNakshatras = true;
    this.showNodes = true;
    this.showStarfield = true;
    this.showLunarPlane = true;
    this.showNakAsterisms = true;
    this.showNavagrahas = false;

    this.cameraTargetGoal = null;
    this.cameraPosGoal = null;
    this.lastOrbitSampleEt = null;
    this.lastYogataraEt = null;
    this.lastNakAsterismEt = null;
    this.lastPlanetTrailEt = null;
    this.lastStarfieldEt = null;
    this.activeYogataraIdx = -1;

    this._initRenderer();
    this._initScene();
    this._initLights();
    this._initStarfield();
    this._initEarth();
    this._initEclipticPlane();
    this._initZodiacRings();
    this._initYogataras();
    this._initNakshatraAsterisms();
    this._initSunAndMoon();
    this._initNavagrahas();
    this._initNodes();
    this._initConceptOverlays();
    this._initHeliocentric();
    this.setScriptMode(this.scriptMode);

    this._onResize = this.resize.bind(this);
    window.addEventListener('resize', this._onResize);
    this.resize();
  }

  _initRenderer() {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.container.appendChild(this.renderer.domElement);

    this.camera = new THREE.PerspectiveCamera(42, 1, 0.1, 200);
    this.camera.position.set(0, 9.8, 12.6);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.07;
    this.controls.minDistance = 2.2;
    this.controls.maxDistance = 30;
    this.controls.enablePan = false;
    this.controls.rotateSpeed = 0.72;
    this.controls.zoomSpeed = 0.9;

    // Cancel camera tween if user grabs controls
    this.controls.addEventListener('start', () => {
      this.cameraPosGoal = null;
      this.cameraTargetGoal = null;
    });
  }

  _initScene() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x070b16);
  }

  _initLights() {
    this.ambientLight = new THREE.AmbientLight(0x4b5c80, 0.55);
    this.scene.add(this.ambientLight);

    // Real solar illumination light — moves with Sun vector!
    this.sunLight = new THREE.DirectionalLight(0xfff5dc, 2.7);
    this.sunLight.position.set(10, 0, 0);
    this.scene.add(this.sunLight);

    // Subtle rim light from opposite side so night side of Earth/Moon stays legible
    this.rimLight = new THREE.DirectionalLight(0x28406e, 0.45);
    this.rimLight.position.set(-10, 3, 0);
    this.scene.add(this.rimLight);

    // Central point light used in Heliocentric (sūryakendrikam) mode so Sun illuminates all planets radially
    this.helioSunLight = new THREE.PointLight(0xfff5dc, 3.2, 42, 0.22);
    this.helioSunLight.position.set(0, 0, 0);
    this.helioSunLight.visible = false;
    this.scene.add(this.helioSunLight);
  }

  _initStarfield() {
    // Real ESA Hipparcos Main Catalogue (I/239/hip_main) naked-eye sky (Vmag <= 6.0, 5,041 stars).
    // Vertices are stored on the J2000 equatorial celestial sphere and rotated in O(1) each epoch
    // via SPICE pxform('J2000', 'TRUE_ECLIPTIC_OF_DATE') so the entire sky aligns with the ecliptic.
    const count = HIPPARCOS_STAR_COUNT;
    const R_SKY = 64;
    const pos = new Float32Array(count * 3);
    const cols = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const alphas = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      const base = i * 4;
      const ra = HIPPARCOS_STARS[base] * DEG2RAD;
      const dec = HIPPARCOS_STARS[base + 1] * DEG2RAD;
      const vmag = HIPPARCOS_STARS[base + 2];
      const bv = HIPPARCOS_STARS[base + 3];

      const cosD = Math.cos(dec);
      pos[i * 3]     = R_SKY * cosD * Math.cos(ra);
      pos[i * 3 + 1] = R_SKY * cosD * Math.sin(ra);
      pos[i * 3 + 2] = R_SKY * Math.sin(dec);

      const [r, g, b] = bvToRgb(bv);
      cols[i * 3]     = r;
      cols[i * 3 + 1] = g;
      cols[i * 3 + 2] = b;

      // Apparent magnitude -> point diameter (px) & opacity
      const magClamped = Math.max(-1.5, Math.min(6.0, vmag));
      const norm = (6.0 - magClamped) / 7.5; // 0 (faint mag 6.0) -> 1 (Sirius mag -1.5)
      sizes[i] = 1.45 + 4.85 * Math.pow(norm, 1.55);
      alphas[i] = 0.24 + 0.76 * Math.pow(norm, 1.05);
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geo.setAttribute('aAlpha', new THREE.BufferAttribute(alphas, 1));

    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
      },
      vertexShader: `
        attribute float aSize;
        attribute float aAlpha;
        varying vec3 vColor;
        varying float vAlpha;
        uniform float uPixelRatio;
        void main() {
          vColor = color;
          vAlpha = aAlpha;
          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = aSize * uPixelRatio;
          gl_Position = projectionMatrix * mvPosition;
        }
      `,
      fragmentShader: `
        varying vec3 vColor;
        varying float vAlpha;
        void main() {
          vec2 d = gl_PointCoord - vec2(0.5);
          float r2 = dot(d, d);
          if (r2 > 0.25) discard;
          float falloff = exp(-r2 * 16.0);
          vec3 col = mix(vColor, vec3(1.0), exp(-r2 * 42.0) * 0.45);
          gl_FragColor = vec4(col, falloff * vAlpha);
        }
      `,
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.starfieldMat = mat;
    this.stars = new THREE.Points(geo, mat);
    this.stars.frustumCulled = false;
    this.scene.add(this.stars);
  }

  _initEarth() {
    // Tilt container aligns Earth's North Pole (+Y) at 23.44° to North Ecliptic Pole (+Y):
    // In True Ecliptic of Date, North Geographic Pole is (0, +sin(eps), cos(eps))
    // -> Three.js (x, z, -y) = (0, cos(eps), -sin(eps)), tilted toward Summer Solstice (-Z)
    // and AWAY from Winter Solstice (+Z): rotate around +X by -obliquity!
    this.earthTiltGroup = new THREE.Group();
    this.earthTiltGroup.rotation.x = -23.4393 * DEG2RAD;
    this.scene.add(this.earthTiltGroup);

    this.earthSpinGroup = new THREE.Group();
    this.earthTiltGroup.add(this.earthSpinGroup);

    const earthGeo = new THREE.SphereGeometry(R_EARTH, 48, 32);
    const earthMat = new THREE.MeshStandardMaterial({
      map: createEarthTexture(),
      roughness: 0.72,
      metalness: 0.08,
    });
    this.earthMesh = new THREE.Mesh(earthGeo, earthMat);
    // Align Prime Meridian (lon 0° at texture u=0.5) with +X axis in Three.js SphereGeometry
    // In Three.js SphereGeometry: u=0 is -X, u=0.25 is +Z, u=0.5 is +X, u=0.75 is -Z.
    // Wait: let's verify: phi = u*2pi -> x = -cos(phi), z = sin(phi). At u=0.5 (phi=pi), x=+1, z=0!
    // And as longitude increases EASTWARD (+lon -> counter-clockwise from North Pole -> toward -Z),
    // u increases from 0.5 to 0.75 -> phi=1.5pi -> x=0, z=-1 (-Z)! Exact match with zero offset!!
    this.earthSpinGroup.add(this.earthMesh);

    // Subtle atmosphere halo
    const atmoGeo = new THREE.SphereGeometry(R_EARTH * 1.055, 36, 24);
    const atmoMat = new THREE.MeshBasicMaterial({
      color: 0x5aaeff,
      transparent: true,
      opacity: 0.14,
      side: THREE.BackSide,
    });
    this.earthSpinGroup.add(new THREE.Mesh(atmoGeo, atmoMat));

    // Earth spin axis line (North / South Pole)
    const axisPts = [new THREE.Vector3(0, -R_EARTH * 1.45, 0), new THREE.Vector3(0, R_EARTH * 1.45, 0)];
    const axisGeo = new THREE.BufferGeometry().setFromPoints(axisPts);
    this.earthAxisLine = new THREE.Line(axisGeo, new THREE.LineBasicMaterial({ color: 0x7cb8ff, transparent: true, opacity: 0.55 }));
    this.earthTiltGroup.add(this.earthAxisLine);

    // Celestial Equator ring around Earth (subtle)
    const eqRingGeo = new THREE.RingGeometry(R_EARTH * 1.25, R_EARTH * 1.28, 64);
    eqRingGeo.rotateX(-Math.PI / 2);
    this.earthEqRing = new THREE.Mesh(eqRingGeo, new THREE.MeshBasicMaterial({
      color: 0x62a8ff, transparent: true, opacity: 0.3, side: THREE.DoubleSide,
    }));
    this.earthTiltGroup.add(this.earthEqRing);

    // Observer pin + zenith ray (for Vasara / Sunrise visualization)
    this.observerPinGroup = new THREE.Group();
    const pinDot = new THREE.Mesh(
      new THREE.SphereGeometry(0.045, 16, 12),
      new THREE.MeshBasicMaterial({ color: 0x38f2c8 })
    );
    this.observerPinGroup.add(pinDot);

    const zenithGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, 0.36, 0),
    ]);
    const zenithLine = new THREE.Line(zenithGeo, new THREE.LineBasicMaterial({ color: 0x38f2c8 }));
    this.observerPinGroup.add(zenithLine);

    // Small tangent local horizon disk at observer
    const horGeo = new THREE.RingGeometry(0.06, 0.19, 32);
    horGeo.rotateX(-Math.PI / 2);
    const horMesh = new THREE.Mesh(horGeo, new THREE.MeshBasicMaterial({
      color: 0x38f2c8, transparent: true, opacity: 0.32, side: THREE.DoubleSide,
    }));
    this.observerPinGroup.add(horMesh);
    this.earthSpinGroup.add(this.observerPinGroup);
  }

  _initEclipticPlane() {
    this.eclipticGroup = new THREE.Group();
    this.scene.add(this.eclipticGroup);

    // Translucent ecliptic disk
    const diskGeo = new THREE.CircleGeometry(R_SUN + 0.35, 96);
    diskGeo.rotateX(-Math.PI / 2);
    this.eclipticDiskMat = new THREE.MeshBasicMaterial({
      color: 0x2b4d82,
      transparent: true,
      opacity: 0.09,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.eclipticDiskMesh = new THREE.Mesh(diskGeo, this.eclipticDiskMat);
    this.eclipticGroup.add(this.eclipticDiskMesh);

    // Sun's apparent ecliptic orbit circle
    const sunOrbitPts = [];
    for (let i = 0; i <= 128; i++) {
      const a = (i / 128) * Math.PI * 2;
      sunOrbitPts.push(new THREE.Vector3(Math.cos(a) * R_SUN, 0, -Math.sin(a) * R_SUN));
    }
    const sunOrbitGeo = new THREE.BufferGeometry().setFromPoints(sunOrbitPts);
    this.sunOrbitLine = new THREE.Line(
      sunOrbitGeo,
      new THREE.LineBasicMaterial({ color: 0xf6b94c, transparent: true, opacity: 0.5 })
    );
    this.eclipticGroup.add(this.sunOrbitLine);

    // Moon reference projection circle in the ecliptic plane (subtle)
    const moonRefPts = [];
    for (let i = 0; i <= 128; i++) {
      const a = (i / 128) * Math.PI * 2;
      moonRefPts.push(new THREE.Vector3(Math.cos(a) * R_MOON, 0, -Math.sin(a) * R_MOON));
    }
    this.moonRefLine = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(moonRefPts),
      new THREE.LineBasicMaterial({ color: 0x89a8d9, transparent: true, opacity: 0.22 })
    );
    this.eclipticGroup.add(this.moonRefLine);

    // Vernal Equinox (0° Sayana) axis line + label
    const veLineGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(R_EARTH * 1.35, 0, 0),
      new THREE.Vector3(R_NAK_OUT + 0.35, 0, 0),
    ]);
    this.vernalLine = new THREE.Line(
      veLineGeo,
      new THREE.LineDashedMaterial({ color: 0x45e09b, dashSize: 0.18, gapSize: 0.12, transparent: true, opacity: 0.72 })
    );
    this.vernalLine.computeLineDistances();
    this.eclipticGroup.add(this.vernalLine);

    this.vernalLabel = createLabelSprite('0° Vernal Equinox', {
      subtext: 'sāyanam (Tropical)',
      color: '#6bf2b4',
      subColor: '#a6e9c8',
      bg: 'rgba(8, 28, 22, 0.78)',
      border: 'rgba(69, 224, 155, 0.45)',
      fontSize: 20,
      scale: 0.95,
    });
    this.vernalLabel.position.set(R_NAK_OUT + 0.95, 0.48, 0);
    this.eclipticGroup.add(this.vernalLabel);
  }

  _initZodiacRings() {
    // Rotates around +Y by +ayanamsaDeg so Sidereal 0° Mesha/Ashwini aligns to Tropical lon = ayanamsaDeg
    this.siderealGroup = new THREE.Group();
    this.scene.add(this.siderealGroup);

    const makeCircleLine = (radius, color, opacity, y = 0.01) => {
      const pts = [];
      for (let i = 0; i <= 160; i++) {
        const a = (i / 160) * Math.PI * 2;
        pts.push(new THREE.Vector3(Math.cos(a) * radius, y, -Math.sin(a) * radius));
      }
      return new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(pts),
        new THREE.LineBasicMaterial({ color, transparent: true, opacity })
      );
    };

    // 1. INNER RING: 12 Rāśayaḥ (Warm Gold / Amber family)
    this.rashiGroup = new THREE.Group();
    this.siderealGroup.add(this.rashiGroup);
    this.rashiGroup.add(makeCircleLine(R_RASHI_IN,  0xf6b94c, 0.55, 0.012));
    this.rashiGroup.add(makeCircleLine(R_RASHI_OUT, 0xf6b94c, 0.65, 0.012));

    this.rashiMeshes = [];
    this.rashiLabels = [];
    RASHIS.forEach((r, idx) => {
      const a0 = idx * 30 * DEG2RAD;
      const a1 = (idx + 1) * 30 * DEG2RAD;
      // RingGeometry angles increase counter-clockwise in XY; after rotateX(-PI/2),
      // (cos a, sin a, 0) -> (cos a, 0, -sin a) — exact match for counter-clockwise longitudes!
      const geo = new THREE.RingGeometry(R_RASHI_IN, R_RASHI_OUT, 20, 1, a0, a1 - a0 - 0.008);
      geo.rotateX(-Math.PI / 2);
      const mat = new THREE.MeshBasicMaterial({
        color: idx % 2 === 0 ? 0xf5b041 : 0xc87d28,
        transparent: true,
        opacity: 0.19,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(geo, mat);
      this.rashiGroup.add(mesh);
      this.rashiMeshes.push(mesh);

      // Gold radial divider spoke between Rāśayaḥ
      const spGeo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(Math.cos(a0) * R_RASHI_IN,  0.014, -Math.sin(a0) * R_RASHI_IN),
        new THREE.Vector3(Math.cos(a0) * R_RASHI_OUT, 0.014, -Math.sin(a0) * R_RASHI_OUT),
      ]);
      this.rashiGroup.add(new THREE.Line(spGeo, new THREE.LineBasicMaterial({ color: 0xffcf70, transparent: true, opacity: 0.5 })));

      const midA = (idx + 0.5) * 30 * DEG2RAD;
      const rMid = (R_RASHI_IN + R_RASHI_OUT) * 0.5;
      const lbl = createFlatRingLabel(r.name, '#ffd98a', 29, 0.35);
      lbl.position.set(Math.cos(midA) * rMid, 0.16, -Math.sin(midA) * rMid);
      this.rashiGroup.add(lbl);
      this.rashiLabels.push(lbl);
    });

    // 2. OUTER RING: 27 Nakṣatrāṇi (Cool Cyan / Azure family — separated by clear radial gap)
    this.nakGroup = new THREE.Group();
    this.siderealGroup.add(this.nakGroup);
    this.nakGroup.add(makeCircleLine(R_NAK_IN,  0x48d2ff, 0.62, 0.012));
    this.nakGroup.add(makeCircleLine(R_NAK_OUT, 0x48d2ff, 0.52, 0.012));

    this.nakMeshes = [];
    this.nakLabels = [];
    const nakStep = (Math.PI * 2) / 27;

    NAKSHATRAS.forEach((n, idx) => {
      const a0 = idx * nakStep;
      const geo = new THREE.RingGeometry(R_NAK_IN, R_NAK_OUT, 10, 1, a0, nakStep - 0.006);
      geo.rotateX(-Math.PI / 2);
      const mat = new THREE.MeshBasicMaterial({
        color: idx % 2 === 0 ? 0x3ec8ff : 0x2272b8,
        transparent: true,
        opacity: 0.17,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(geo, mat);
      this.nakGroup.add(mesh);
      this.nakMeshes.push(mesh);

      // Cyan radial divider spoke between Nakṣatrāṇi
      const spGeo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(Math.cos(a0) * R_NAK_IN,  0.014, -Math.sin(a0) * R_NAK_IN),
        new THREE.Vector3(Math.cos(a0) * R_NAK_OUT, 0.014, -Math.sin(a0) * R_NAK_OUT),
      ]);
      this.nakGroup.add(new THREE.Line(spGeo, new THREE.LineBasicMaterial({ color: 0x62dbff, transparent: true, opacity: 0.48 })));

      const midA = (idx + 0.5) * nakStep;
      const rLbl = R_NAK_OUT + 0.50;
      const lbl = createFlatRingLabel(`${idx + 1}. ${n.name}`, '#9ee8ff', 25, 0.33);
      lbl.position.set(Math.cos(midA) * rLbl, 0.09, -Math.sin(midA) * rLbl);
      this.nakGroup.add(lbl);
      this.nakLabels.push(lbl);
    });

    // Sidereal 0° Mesha / Ashwini reference ray (inside siderealGroup at local angle 0)
    const sidZeroGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(R_EARTH * 1.35, 0.01, 0),
      new THREE.Vector3(R_NAK_OUT + 0.3, 0.01, 0),
    ]);
    this.siderealZeroLine = new THREE.Line(
      sidZeroGeo,
      new THREE.LineBasicMaterial({ color: 0xf7b955, transparent: true, opacity: 0.85 })
    );
    this.siderealGroup.add(this.siderealZeroLine);

    this.siderealZeroLabel = createLabelSprite('0° meṣaḥ • aśvinī', {
      subtext: 'nirayanam (Sidereal)',
      color: '#ffd27d',
      subColor: '#f5dca8',
      bg: 'rgba(34, 22, 8, 0.80)',
      border: 'rgba(247, 185, 85, 0.55)',
      fontSize: 20,
      scale: 0.95,
    });
    this.siderealZeroLabel.position.set(R_NAK_OUT + 0.92, -0.45, 0);
    this.siderealGroup.add(this.siderealZeroLabel);

    // Ayanamsa arc wedge (between 0° Sayana and ayanamsaDeg)
    this.ayanamsaArcMesh = new THREE.Mesh(
      new THREE.BufferGeometry(),
      new THREE.MeshBasicMaterial({ color: 0x45e09b, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false })
    );
    this.scene.add(this.ayanamsaArcMesh);
  }

  _initYogataras() {
    // 27 real yogatārā junction stars placed in true 3D sky directions (J2000 -> True Ecliptic of Date)
    this.yogataraGroup = new THREE.Group();
    this.scene.add(this.yogataraGroup);

    const spectralPalette = {
      O: { hex: 0x99c6ff, inner: 'rgba(225,240,255,1)', mid: 'rgba(130,190,255,0.58)', outer: 'rgba(90,150,255,0)' },
      B: { hex: 0xb2d8ff, inner: 'rgba(235,245,255,1)', mid: 'rgba(145,205,255,0.55)', outer: 'rgba(100,165,255,0)' },
      A: { hex: 0xeef5ff, inner: 'rgba(255,255,255,1)', mid: 'rgba(205,228,255,0.52)', outer: 'rgba(160,200,255,0)' },
      F: { hex: 0xfff7e2, inner: 'rgba(255,252,240,1)', mid: 'rgba(255,235,190,0.52)', outer: 'rgba(255,215,150,0)' },
      G: { hex: 0xffe8ad, inner: 'rgba(255,248,220,1)', mid: 'rgba(255,218,135,0.52)', outer: 'rgba(255,195,90,0)' },
      K: { hex: 0xffcf88, inner: 'rgba(255,240,205,1)', mid: 'rgba(255,190,105,0.55)', outer: 'rgba(255,155,60,0)' },
      M: { hex: 0xffa470, inner: 'rgba(255,230,205,1)', mid: 'rgba(255,145,85,0.58)',  outer: 'rgba(235,95,45,0)' },
    };

    const glowTextures = {};
    Object.entries(spectralPalette).forEach(([k, p]) => {
      glowTextures[k] = createGlowTexture(p.inner, p.mid, p.outer);
    });

    this.yogataraItems = NAKSHATRAS.map((n) => {
      const pal = spectralPalette[n.sp] || spectralPalette.A;
      // Compact magnitude-scaled size: mag -0.05..5.24 -> delicate pinpoints without clutter
      const magNorm = Math.max(0, Math.min(1, (4.8 - n.mag) / 4.8));
      const coreR = 0.034 + magNorm * 0.036;
      const baseGlowScale = 0.22 + magNorm * 0.30;

      const starMesh = new THREE.Mesh(
        new THREE.SphereGeometry(coreR, 12, 8),
        new THREE.MeshBasicMaterial({ color: pal.hex })
      );
      this.yogataraGroup.add(starMesh);

      const glowMat = new THREE.SpriteMaterial({
        map: glowTextures[n.sp] || glowTextures.A,
        blending: THREE.AdditiveBlending,
        transparent: true,
        opacity: 0.58 + magNorm * 0.28,
        depthWrite: false,
      });
      const glowSprite = new THREE.Sprite(glowMat);
      glowSprite.scale.set(baseGlowScale, baseGlowScale, 1);
      this.yogataraGroup.add(glowSprite);

      // Vertical ecliptic latitude drop-line & footprint dot
      const dropMat = new THREE.LineBasicMaterial({
        color: pal.hex,
        transparent: true,
        opacity: 0.12,
      });
      const dropLine = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]),
        dropMat
      );
      this.yogataraGroup.add(dropLine);

      const footMat = new THREE.MeshBasicMaterial({ color: pal.hex, transparent: true, opacity: 0.30 });
      const footDot = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), footMat);
      this.yogataraGroup.add(footDot);

      return {
        nak: n,
        pal,
        baseGlowScale,
        starMesh,
        glowSprite,
        dropLine,
        dropMat,
        footDot,
        footMat,
        pos: new THREE.Vector3(),
      };
    });

    // Crisp floating label highlighting ONLY the active nakṣatram's yogatārā star
    this.activeYogataraLabel = createLabelSprite('★ α Vir (Spica)', {
      color: '#bfe8ff',
      bg: 'rgba(10, 20, 40, 0.84)',
      border: 'rgba(98, 212, 255, 0.55)',
      fontSize: 17,
      scale: 0.76,
    });
    this.yogataraGroup.add(this.activeYogataraLabel);
  }

  _initNakshatraAsterisms() {
    // 27 classical Vedic / Sūryasiddhānta nakṣatram star groups (asterisms) from ESA Hipparcos
    // Projected onto the same R_YOGATARA (= R_NAK_OUT) cylindrical anchor surface so every
    // multi-star asterism connects directly to its own yogatārā star without duplicate dots!
    this.nakAsterismGroup = new THREE.Group();
    this.nakAsterismGroup.visible = this.showNakAsterisms;
    this.scene.add(this.nakAsterismGroup);

    const spRgb = {
      O: [0.68, 0.84, 1.00],
      B: [0.76, 0.88, 1.00],
      A: [0.94, 0.97, 1.00],
      F: [1.00, 0.97, 0.88],
      G: [1.00, 0.92, 0.72],
      K: [1.00, 0.82, 0.56],
      M: [1.00, 0.68, 0.48],
    };

    const starDotTex = createGlowTexture(
      'rgba(255,255,255,1)',
      'rgba(210,238,255,0.48)',
      'rgba(140,210,255,0)'
    );

    const yogataraHips = new Set(NAKSHATRAS.map((n) => n.hip));

    this.nakAsterismItems = NAKSHATRA_ASTERISMS.map((a) => {
      if (!a.edges.length) {
        return { nakIndex: a.nakIndex, edges: [], companionHips: [] };
      }

      const edgePositions = new Float32Array(a.edges.length * 2 * 3);
      const lineGeo = new THREE.BufferGeometry();
      lineGeo.setAttribute('position', new THREE.BufferAttribute(edgePositions, 3));
      const lineMat = new THREE.LineBasicMaterial({
        color: 0x62b8e8,
        transparent: true,
        opacity: 0.20,
        depthWrite: false,
      });
      const lineSegments = new THREE.LineSegments(lineGeo, lineMat);
      this.nakAsterismGroup.add(lineSegments);

      // Only render pinpoint dots for non-yogatārā companion stars (yogatārā already has its own star mesh + halo)
      const companionHips = [...new Set(a.edges.flat())].filter((hip) => !yogataraHips.has(hip));
      const starPositions = new Float32Array(companionHips.length * 3);
      const starColors = new Float32Array(companionHips.length * 3);
      companionHips.forEach((hip, i) => {
        const s = NAKSHATRA_ASTERISM_STARS[hip];
        const rgb = spRgb[s?.sp] || spRgb.A;
        const mag = s ? s.mag : 4.2;
        const bright = Math.max(0.45, Math.min(1.0, (5.8 - mag) / 4.6));
        starColors[i * 3]     = rgb[0] * bright;
        starColors[i * 3 + 1] = rgb[1] * bright;
        starColors[i * 3 + 2] = rgb[2] * bright;
      });
      const ptsGeo = new THREE.BufferGeometry();
      ptsGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
      ptsGeo.setAttribute('color', new THREE.BufferAttribute(starColors, 3));
      const ptsMat = new THREE.PointsMaterial({
        size: 0.22,
        map: starDotTex,
        vertexColors: true,
        transparent: true,
        opacity: 0.62,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        sizeAttenuation: true,
      });
      const points = new THREE.Points(ptsGeo, ptsMat);
      this.nakAsterismGroup.add(points);

      return {
        nakIndex: a.nakIndex,
        edges: a.edges,
        companionHips,
        lineGeo,
        lineMat,
        edgePositions,
        ptsGeo,
        ptsMat,
        starPositions,
      };
    });
  }

  setRashisVisible(visible) {
    this.showRashis = Boolean(visible);
    const active = this.showRashis && this.frameMode !== 'heliocentric';
    if (this.rashiGroup) this.rashiGroup.visible = active;
    this.rashiLabels.forEach((l) => { l.visible = this.showLabels && active; });
    if (this.rashiProjRay) {
      this.rashiProjRay.visible = active && (this.focusMode === 'nakshatra');
    }
  }

  setNakshatrasVisible(visible) {
    this.showNakshatras = Boolean(visible);
    const active = this.showNakshatras && this.frameMode !== 'heliocentric';
    if (this.nakGroup) this.nakGroup.visible = active;
    if (this.yogataraGroup) this.yogataraGroup.visible = active;
    if (this.nakAsterismGroup) {
      this.nakAsterismGroup.visible = active && this.showNakAsterisms;
    }
    if (this.activeYogataraLabel) {
      this.activeYogataraLabel.visible = this.showLabels && active;
    }
    this.nakLabels.forEach((l) => { l.visible = this.showLabels && active; });
    if (this.nakProjRay) {
      this.nakProjRay.visible = active && (this.focusMode === 'nakshatra' || this.focusMode === 'overview');
    }
  }

  setNakAsterismsVisible(visible) {
    this.showNakAsterisms = Boolean(visible);
    const active = this.showNakshatras && this.showNakAsterisms && this.frameMode !== 'heliocentric';
    if (this.nakAsterismGroup) {
      this.nakAsterismGroup.visible = active;
    }
  }

  setNodesVisible(visible) {
    this.showNodes = Boolean(visible);
    if (this.nodesGroup) this.nodesGroup.visible = this.showNodes;
    if (this.rahuLabel) this.rahuLabel.visible = this.showLabels && this.showNodes;
    if (this.ketuLabel) this.ketuLabel.visible = this.showLabels && this.showNodes;
  }

  setStarfieldVisible(visible) {
    this.showStarfield = Boolean(visible);
    if (this.stars) this.stars.visible = this.showStarfield;
  }

  _initNavagrahas() {
    // 5 classical visible planets (budhaḥ, śukraḥ, maṅgalaḥ, bṛhaspatiḥ, śaniḥ)
    // Hidden by default to keep the Sun/Moon pañcāṅgam diagram uncluttered.
    this.navagrahaGroup = new THREE.Group();
    this.navagrahaGroup.visible = this.showNavagrahas;
    this.scene.add(this.navagrahaGroup);

    this.planetItems = new Map();
    const glowCache = {};
    const getGlow = (hex) => {
      if (!glowCache[hex]) {
        const c = new THREE.Color(hex);
        const r = Math.round(c.r * 255), g = Math.round(c.g * 255), b = Math.round(c.b * 255);
        glowCache[hex] = createGlowTexture(
          'rgba(255,255,255,0.95)',
          `rgba(${r},${g},${b},0.48)`,
          `rgba(${r},${g},${b},0)`
        );
      }
      return glowCache[hex];
    };

    CLASSICAL_PLANETS.forEach((p) => {
      // Subtle schematic guide ring in the ecliptic plane
      const ringPts = [];
      for (let i = 0; i <= 96; i++) {
        const a = (i / 96) * Math.PI * 2;
        ringPts.push(new THREE.Vector3(Math.cos(a) * p.orbitR, 0.006, -Math.sin(a) * p.orbitR));
      }
      const guideRing = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(ringPts),
        new THREE.LineBasicMaterial({ color: p.hex, transparent: true, opacity: 0.14 })
      );
      this.navagrahaGroup.add(guideRing);

      // Planet node group (mesh + optional Saturn ring + glow + label)
      const bodyGroup = new THREE.Group();
      const sphere = new THREE.Mesh(
        new THREE.SphereGeometry(p.radius, 20, 14),
        new THREE.MeshStandardMaterial({
          color: p.hex,
          emissive: p.hex,
          emissiveIntensity: 0.35,
          roughness: 0.65,
          metalness: 0.08,
        })
      );
      bodyGroup.add(sphere);

      // Saturn (śaniḥ) rings — oriented each frame from SPICE pxform('IAU_SATURN', 'TRUE_ECLIPTIC_OF_DATE')
      let ringMesh = null;
      if (p.id === 'saturn') {
        const sRingGeo = new THREE.RingGeometry(p.radius * 1.42, p.radius * 2.25, 48);
        ringMesh = new THREE.Mesh(
          sRingGeo,
          new THREE.MeshBasicMaterial({
            color: 0xe9dcb2,
            transparent: true,
            opacity: 0.68,
            side: THREE.DoubleSide,
            depthWrite: false,
          })
        );
        bodyGroup.add(ringMesh);
      }

      const glow = new THREE.Sprite(new THREE.SpriteMaterial({
        map: getGlow(p.hex),
        blending: THREE.AdditiveBlending,
        transparent: true,
        opacity: 0.65,
        depthWrite: false,
      }));
      const gScale = p.radius * 4.4;
      glow.scale.set(gScale, gScale, 1);
      bodyGroup.add(glow);

      const label = createLabelSprite(p.name, {
        color: p.color,
        bg: 'rgba(10, 15, 28, 0.80)',
        border: 'rgba(255, 255, 255, 0.24)',
        fontSize: 22,
        scale: 0.96,
      });
      label.position.set(0, p.radius + 0.34, 0);
      label.visible = this.showLabels;
      bodyGroup.add(label);
      this.navagrahaGroup.add(bodyGroup);

      // Vertical ecliptic latitude drop-line & footprint dot
      const dropLine = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]),
        new THREE.LineBasicMaterial({ color: p.hex, transparent: true, opacity: 0.35 })
      );
      this.navagrahaGroup.add(dropLine);

      const footDot = new THREE.Mesh(
        new THREE.SphereGeometry(0.03, 10, 8),
        new THREE.MeshBasicMaterial({ color: p.hex, transparent: true, opacity: 0.65 })
      );
      this.navagrahaGroup.add(footDot);

      // Live geocentric trajectory ribbon (vertex-colored to highlight retrograde loops!)
      const trailGeo = new THREE.BufferGeometry();
      const trailLine = new THREE.Line(
        trailGeo,
        new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.62 })
      );
      this.navagrahaGroup.add(trailLine);

      this.planetItems.set(p.id, {
        def: p,
        guideRing,
        bodyGroup,
        sphere,
        ringMesh,
        glow,
        label,
        dropLine,
        footDot,
        trailLine,
        lastRetro: null,
      });
    });
  }

  setNavagrahasVisible(visible) {
    this.showNavagrahas = Boolean(visible);
    const isHelio = this.frameMode === 'heliocentric';
    if (this.navagrahaGroup) {
      this.navagrahaGroup.visible = isHelio || this.showNavagrahas;
    }
    const showCoreLabels = this.showLabels && (isHelio || this.showNavagrahas);
    if (this.sunLabel) this.sunLabel.visible = showCoreLabels;
    if (this.moonLabel) this.moonLabel.visible = showCoreLabels;
    if (this.earthLabel) this.earthLabel.visible = showCoreLabels;
    if (this.showNavagrahas) {
      this.lastPlanetTrailEt = null;
    }
  }

  _initHeliocentric() {
    this.helioGroup = new THREE.Group();
    this.helioGroup.visible = false;
    this.scene.add(this.helioGroup);

    const makeOrbitRing = (r, colorHex, opacity, yOffset = 0) => {
      const pts = [];
      for (let i = 0; i <= 128; i++) {
        const a = (i / 128) * Math.PI * 2;
        pts.push(new THREE.Vector3(Math.cos(a) * r, yOffset, -Math.sin(a) * r));
      }
      return new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(pts),
        new THREE.LineBasicMaterial({ color: colorHex, transparent: true, opacity })
      );
    };

    // Earth's heliocentric orbital ring (highlighted azure, lies in ecliptic plane)
    this.helioGroup.add(makeOrbitRing(R_EARTH_HELIO, 0x4da6ff, 0.52, 0.008));

    // Classical planets' tilted heliocentric orbital rings (oriented live from SPICE r x v normal)
    this.helioOrbitRings = new Map();
    CLASSICAL_PLANETS.forEach((p) => {
      const ring = makeOrbitRing(p.helioOrbitR, p.hex, 0.34, 0);
      this.helioGroup.add(ring);
      this.helioOrbitRings.set(p.id, ring);
    });

    // Compact lunar orbit ring centered on Earth in heliocentric mode
    const mPts = [];
    for (let i = 0; i <= 64; i++) {
      const a = (i / 64) * Math.PI * 2;
      mPts.push(new THREE.Vector3(Math.cos(a) * R_MOON_HELIO, 0, -Math.sin(a) * R_MOON_HELIO));
    }
    this.helioMoonOrbitRing = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(mPts),
      new THREE.LineBasicMaterial({ color: 0x72c2ff, transparent: true, opacity: 0.72 })
    );
    this.helioGroup.add(this.helioMoonOrbitRing);

    // Earth -> Sun -> Zodiac sightline (shows apparent solar longitude from Earth)
    this.helioEarthSunRay = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]),
      new THREE.LineDashedMaterial({ color: 0xf7be52, dashSize: 0.16, gapSize: 0.12, transparent: true, opacity: 0.45 })
    );
    this.helioGroup.add(this.helioEarthSunRay);

    // Earth -> Retrograde Planet sightlines (crimson dashed rays to zodiac ring explaining vakragatiḥ)
    this.helioRetroLines = new Map();
    CLASSICAL_PLANETS.forEach((p) => {
      const line = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]),
        new THREE.LineDashedMaterial({ color: 0xff6b7a, dashSize: 0.15, gapSize: 0.10, transparent: true, opacity: 0.78 })
      );
      line.visible = false;
      this.helioGroup.add(line);
      this.helioRetroLines.set(p.id, line);
    });
  }

  setFrameMode(mode) {
    const isHelio = mode === 'heliocentric';
    this.frameMode = isHelio ? 'heliocentric' : 'geocentric';

    if (this.helioGroup) this.helioGroup.visible = isHelio;
    if (this.sunLight) this.sunLight.visible = !isHelio;
    if (this.helioSunLight) this.helioSunLight.visible = isHelio;

    // Toggle geocentric-only elements cleanly
    this.sunRay.visible = !isHelio;
    this.moonRay.visible = !isHelio;
    this.moonDropLine.visible = !isHelio;
    this.moonProjDot.visible = !isHelio;
    this.lunarOrbitLine.visible = !isHelio;
    if (this.sunOrbitLine) this.sunOrbitLine.visible = !isHelio;
    if (this.moonRefLine) this.moonRefLine.visible = !isHelio;
    if (this.eclipticDiskMesh) {
      const diskScale = isHelio ? (R_NAK_OUT / (R_SUN + 0.35)) : 1.0;
      this.eclipticDiskMesh.scale.set(diskScale, 1, diskScale);
    }
    this.nodesGroup.visible = !isHelio && this.showNodes;
    if (this.ayanamsaArcMesh) this.ayanamsaArcMesh.visible = !isHelio;

    if (isHelio) {
      this.tithiWedgeGroup.visible = false;
      this.tithiTicksLines.visible = false;
      this.yogaGroup.visible = false;
      this.nakProjRay.visible = false;
      this.rashiProjRay.visible = false;
      this.lunarPlaneDisk.visible = false;
      this.navagrahaGroup.visible = true;
      // Hide geocentric rāśayaḥ & nakṣatrāṇi rings (and rim asterisms) to avoid finite-ring parallax
      if (this.rashiGroup) this.rashiGroup.visible = false;
      if (this.nakGroup) this.nakGroup.visible = false;
      if (this.yogataraGroup) this.yogataraGroup.visible = false;
      if (this.nakAsterismGroup) this.nakAsterismGroup.visible = false;
      if (this.activeYogataraLabel) this.activeYogataraLabel.visible = false;
      this.rashiLabels.forEach((l) => { l.visible = false; });
      this.nakLabels.forEach((l) => { l.visible = false; });
      if (this.planetItems) {
        this.planetItems.forEach((item) => {
          if (item.guideRing) item.guideRing.visible = false;
          if (item.trailLine) item.trailLine.visible = false;
        });
      }
      if (this.sunLabel) this.sunLabel.visible = this.showLabels;
      if (this.moonLabel) this.moonLabel.visible = this.showLabels;
      if (this.earthLabel) this.earthLabel.visible = this.showLabels;
    } else {
      this.earthTiltGroup.position.set(0, 0, 0);
      this.earthTiltGroup.scale.setScalar(1);
      this.sunGroup.scale.setScalar(1);
      this.moonGroup.scale.setScalar(1);
      if (this.earthLabel) this.earthLabel.position.set(0, R_EARTH + 0.42, 0);
      this.navagrahaGroup.visible = this.showNavagrahas;
      if (this.planetItems) {
        this.planetItems.forEach((item) => {
          if (item.guideRing) item.guideRing.visible = true;
          if (item.trailLine) item.trailLine.visible = true;
        });
      }
      this.lastPlanetTrailEt = null;
      this.setRashisVisible(this.showRashis);
      this.setNakshatrasVisible(this.showNakshatras);
      this.setNakAsterismsVisible(this.showNakAsterisms);
      this.setFocusMode(this.focusMode, false);
      this.setLabelsVisible(this.showLabels);
    }
  }

  _initSunAndMoon() {
    // Sun
    this.sunGroup = new THREE.Group();
    this.scene.add(this.sunGroup);

    const sunGeo = new THREE.SphereGeometry(0.72, 36, 28);
    const sunMat = new THREE.MeshBasicMaterial({ color: 0xffd269 });
    this.sunMesh = new THREE.Mesh(sunGeo, sunMat);
    this.sunGroup.add(this.sunMesh);

    const glowMat = new THREE.SpriteMaterial({
      map: createGlowTexture('rgba(255,245,195,1)', 'rgba(255,180,60,0.65)', 'rgba(255,120,0,0)'),
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false,
    });
    const sunGlow = new THREE.Sprite(glowMat);
    sunGlow.scale.set(2.9, 2.9, 1);
    this.sunGroup.add(sunGlow);

    this.sunLabel = createLabelSprite('sūryaḥ', {
      color: '#ffd269',
      bg: 'rgba(10, 15, 28, 0.80)',
      border: 'rgba(255, 210, 105, 0.42)',
      fontSize: 22,
      scale: 0.96,
    });
    this.sunLabel.position.set(0, 1.08, 0);
    this.sunLabel.visible = this.showLabels && this.showNavagrahas;
    this.sunGroup.add(this.sunLabel);

    this.earthLabel = createLabelSprite('bhūmiḥ', {
      color: '#7cb8ff',
      bg: 'rgba(10, 15, 28, 0.80)',
      border: 'rgba(124, 184, 255, 0.42)',
      fontSize: 22,
      scale: 0.96,
    });
    this.earthLabel.position.set(0, R_EARTH + 0.42, 0);
    this.earthLabel.visible = this.showLabels && this.showNavagrahas;
    this.scene.add(this.earthLabel);

    // Earth -> Sun ray
    this.sunRay = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(R_SUN, 0, 0)]),
      new THREE.LineBasicMaterial({ color: 0xf7be52, transparent: true, opacity: 0.65 })
    );
    this.scene.add(this.sunRay);

    // Moon
    this.moonGroup = new THREE.Group();
    this.scene.add(this.moonGroup);

    const moonGeo = new THREE.SphereGeometry(0.22, 32, 24);
    const moonMat = new THREE.MeshStandardMaterial({
      map: createMoonTexture(),
      roughness: 0.92,
      metalness: 0.0,
    });
    this.moonMesh = new THREE.Mesh(moonGeo, moonMat);
    this.moonGroup.add(this.moonMesh);

    this.moonLabel = createLabelSprite('candraḥ', {
      color: '#dbeaff',
      bg: 'rgba(10, 15, 28, 0.80)',
      border: 'rgba(219, 234, 255, 0.38)',
      fontSize: 22,
      scale: 0.96,
    });
    this.moonLabel.position.set(0, 0.56, 0);
    this.moonLabel.visible = this.showLabels && this.showNavagrahas;
    this.moonGroup.add(this.moonLabel);

    // Earth -> Moon ray
    this.moonRay = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(R_MOON, 0, 0)]),
      new THREE.LineBasicMaterial({ color: 0x7bc8ff, transparent: true, opacity: 0.75 })
    );
    this.scene.add(this.moonRay);

    // Moon -> Ecliptic vertical drop line (shows ecliptic latitude beta!)
    this.moonDropLine = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]),
      new THREE.LineDashedMaterial({ color: 0x7bc8ff, dashSize: 0.1, gapSize: 0.08, transparent: true, opacity: 0.75 })
    );
    this.scene.add(this.moonDropLine);

    this.moonProjDot = new THREE.Mesh(
      new THREE.SphereGeometry(0.06, 12, 10),
      new THREE.MeshBasicMaterial({ color: 0x7bc8ff })
    );
    this.scene.add(this.moonProjDot);

    // SPICE-sampled 3D Lunar Orbit track
    this.lunarOrbitLine = new THREE.Line(
      new THREE.BufferGeometry(),
      new THREE.LineBasicMaterial({ color: 0x72c2ff, transparent: true, opacity: 0.88 })
    );
    this.scene.add(this.lunarOrbitLine);

    // Translucent Lunar Orbital Plane Disk (rotates to instantaneous SPICE lunar plane!)
    const lunarPlaneGeo = new THREE.CircleGeometry(R_MOON, 72);
    lunarPlaneGeo.rotateX(-Math.PI / 2);
    this.lunarPlaneMat = new THREE.MeshBasicMaterial({
      color: 0x62b4ff,
      transparent: true,
      opacity: 0.13,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.lunarPlaneDisk = new THREE.Mesh(lunarPlaneGeo, this.lunarPlaneMat);
    this.scene.add(this.lunarPlaneDisk);
  }

  _initNodes() {
    this.nodesGroup = new THREE.Group();
    this.scene.add(this.nodesGroup);

    // Line of Nodes (Ketu <-> Earth <-> Rahu, extended to Zodiac Ring)
    this.nodalLine = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-R_NAK_IN, 0, 0), new THREE.Vector3(R_NAK_IN, 0, 0)]),
      new THREE.LineDashedMaterial({ color: 0xc585ff, dashSize: 0.22, gapSize: 0.14, transparent: true, opacity: 0.9 })
    );
    this.nodesGroup.add(this.nodalLine);

    const makeNodeCrosshair = (armHex, coreHex, glowInner, glowMid, glowOuter) => {
      const g = new THREE.Group();
      const armMat = new THREE.MeshBasicMaterial({ color: armHex });
      const armLen = 0.16;
      const armThick = 0.026;
      const gap = 0.065;
      const offset = gap + armLen * 0.5;

      // Four precision reticle arms in the ecliptic plane (X/Z)
      const xBarGeo = new THREE.BoxGeometry(armLen, armThick, armThick);
      const zBarGeo = new THREE.BoxGeometry(armThick, armThick, armLen);
      const yBarGeo = new THREE.BoxGeometry(armThick * 0.85, 0.22, armThick * 0.85);

      const xPos = new THREE.Mesh(xBarGeo, armMat);
      xPos.position.x = offset;
      const xNeg = new THREE.Mesh(xBarGeo, armMat);
      xNeg.position.x = -offset;
      const zPos = new THREE.Mesh(zBarGeo, armMat);
      zPos.position.z = offset;
      const zNeg = new THREE.Mesh(zBarGeo, armMat);
      zNeg.position.z = -offset;
      const yTick = new THREE.Mesh(yBarGeo, new THREE.MeshBasicMaterial({
        color: armHex, transparent: true, opacity: 0.72,
      }));
      g.add(xPos, xNeg, zPos, zNeg, yTick);

      // Exact crossing point core dot
      g.add(new THREE.Mesh(
        new THREE.SphereGeometry(0.045, 16, 12),
        new THREE.MeshBasicMaterial({ color: coreHex })
      ));

      // Soft additive glow sprite
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({
        map: createGlowTexture(glowInner, glowMid, glowOuter),
        blending: THREE.AdditiveBlending,
        transparent: true,
        depthWrite: false,
      }));
      glow.scale.set(0.72, 0.72, 1);
      g.add(glow);

      return g;
    };

    // Rahu marker (Ascending Node ☊ — glowing purple crosshair)
    this.rahuMarker = makeNodeCrosshair(
      0xc78cff,
      0xf2e0ff,
      'rgba(240, 212, 255, 0.95)',
      'rgba(185, 117, 255, 0.45)',
      'rgba(140, 70, 230, 0)'
    );
    this.rahuLabel = createLabelSprite('राहुः Rāhuḥ ☊', {
      subtext: 'Ascending Node',
      color: '#ddb4ff',
      subColor: '#c39ce8',
      bg: 'rgba(26, 12, 42, 0.84)',
      border: 'rgba(185, 117, 255, 0.6)',
      fontSize: 21,
      scale: 0.95,
    });
    this.rahuLabel.position.set(0, 0.56, 0);
    this.rahuMarker.add(this.rahuLabel);
    this.nodesGroup.add(this.rahuMarker);

    // Ketu marker (Descending Node ☋ — glowing coral crosshair)
    this.ketuMarker = makeNodeCrosshair(
      0xff8770,
      0xffe0d8,
      'rgba(255, 224, 212, 0.95)',
      'rgba(255, 123, 99, 0.45)',
      'rgba(230, 75, 50, 0)'
    );
    this.ketuLabel = createLabelSprite('केतुः Ketuḥ ☋', {
      subtext: 'Descending Node',
      color: '#ffab99',
      subColor: '#f0b8ab',
      bg: 'rgba(42, 14, 12, 0.84)',
      border: 'rgba(255, 123, 99, 0.6)',
      fontSize: 21,
      scale: 0.95,
    });
    this.ketuLabel.position.set(0, 0.56, 0);
    this.ketuMarker.add(this.ketuLabel);
    this.nodesGroup.add(this.ketuMarker);
  }

  _initConceptOverlays() {
    // 1. Tithi / Karana Elongation Wedge (sweeps Sun -> Moon in ecliptic plane)
    this.tithiWedgeGroup = new THREE.Group();
    this.tithiWedgeMesh = new THREE.Mesh(
      new THREE.BufferGeometry(),
      new THREE.MeshBasicMaterial({ color: 0x38d8c5, transparent: true, opacity: 0.24, side: THREE.DoubleSide, depthWrite: false })
    );
    this.tithiWedgeGroup.add(this.tithiWedgeMesh);

    this.tithiTicksLines = new THREE.LineSegments(
      new THREE.BufferGeometry(),
      new THREE.LineBasicMaterial({ color: 0x62f5e2, transparent: true, opacity: 0.65 })
    );
    this.tithiWedgeGroup.add(this.tithiTicksLines);
    this.scene.add(this.tithiWedgeGroup);

    // 2. Nakshatra projection ray (Moon -> Outer Cyan Nakshatra Ring) & Sun -> Inner Gold Rashi Ring ray
    this.nakProjRay = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]),
      new THREE.LineDashedMaterial({ color: 0x52e5ff, dashSize: 0.2, gapSize: 0.12, transparent: true, opacity: 0.9 })
    );
    this.scene.add(this.nakProjRay);

    this.rashiProjRay = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]),
      new THREE.LineDashedMaterial({ color: 0xffc857, dashSize: 0.2, gapSize: 0.12, transparent: true, opacity: 0.85 })
    );
    this.scene.add(this.rashiProjRay);

    // 3. Yoga sum ray (Earth -> SunLonSid + MoonLonSid on outer ring)
    this.yogaGroup = new THREE.Group();
    this.yogaRay = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]),
      new THREE.LineBasicMaterial({ color: 0xff62c8, transparent: true, opacity: 0.92 })
    );
    this.yogaGroup.add(this.yogaRay);

    this.yogaMarker = new THREE.Mesh(
      new THREE.SphereGeometry(0.13, 16, 12),
      new THREE.MeshBasicMaterial({ color: 0xff72d0 })
    );
    this.yogaGroup.add(this.yogaMarker);

    this.yogaLabel = createLabelSprite('योगः Yogaḥ (λ☉+λ☽)', {
      color: '#ff9ee0', bg: 'rgba(42, 10, 32, 0.84)', border: 'rgba(255, 100, 200, 0.6)', fontSize: 20, scale: 0.9,
    });
    this.yogaGroup.add(this.yogaLabel);
    this.yogaGroup.visible = false;
    this.scene.add(this.yogaGroup);

    // 4. Eclipse alignment beam
    this.eclipseBeam = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]),
      new THREE.LineBasicMaterial({ color: 0xff4d6d, transparent: true, opacity: 0.88 })
    );
    this.eclipseBeam.visible = false;
    this.scene.add(this.eclipseBeam);
  }

  // -------------------------------------------------------------------------
  // Public Scene Update & Camera Controls
  // -------------------------------------------------------------------------

  setTheme(theme) {
    this.theme = theme;
    if (theme === 'light') {
      this.scene.background = new THREE.Color(0x11192e); // Keep deep observatory indigo even in light UI so stars/glow stay vivid
    } else {
      this.scene.background = new THREE.Color(0x070b16);
    }
  }

  setInclinationScale(scale) {
    this.inclinationScale = scale;
    this.lastOrbitSampleEt = null; // trigger lunar orbit re-sample
  }

  setScriptMode(mode, labelScale = undefined) {
    this.scriptMode = mode === 'deva' ? 'deva' : 'iast';
    if (Number.isFinite(labelScale)) {
      this.labelScale = Math.max(0.7, Math.min(1.65, labelScale));
    }
    const isDeva = this.scriptMode === 'deva';
    const sc = this.labelScale;

    updateLabelSprite(this.rahuLabel, isDeva ? 'राहुः ☊' : 'rāhuḥ ☊', 'Ascending Node', sc);
    updateLabelSprite(this.ketuLabel, isDeva ? 'केतुः ☋' : 'ketuḥ ☋', 'Descending Node', sc);
    if (this.sunLabel) updateLabelSprite(this.sunLabel, isDeva ? 'सूर्यः' : 'sūryaḥ', undefined, sc);
    if (this.moonLabel) updateLabelSprite(this.moonLabel, isDeva ? 'चन्द्रः' : 'candraḥ', undefined, sc);
    if (this.earthLabel) updateLabelSprite(this.earthLabel, isDeva ? 'भूमिः' : 'bhūmiḥ', undefined, sc);
    updateLabelSprite(this.yogaLabel, isDeva ? 'योगः (λ☉+λ☽)' : 'yogaḥ (λ☉+λ☽)', undefined, sc);
    updateLabelSprite(
      this.vernalLabel,
      '0° Vernal Equinox',
      isDeva ? 'सायनम् (Tropical)' : 'sāyanam (Tropical)',
      sc
    );
    updateLabelSprite(
      this.siderealZeroLabel,
      isDeva ? '0° मेषः • अश्विनी' : '0° meṣaḥ • aśvinī',
      isDeva ? 'निरयनम् (Sidereal)' : 'nirayanam (Sidereal)',
      sc
    );

    RASHIS.forEach((r, idx) => {
      if (this.rashiLabels[idx]) {
        updateFlatRingLabel(this.rashiLabels[idx], isDeva ? r.deva : r.name, sc);
      }
    });
    NAKSHATRAS.forEach((n, idx) => {
      if (this.nakLabels[idx]) {
        updateFlatRingLabel(this.nakLabels[idx], `${idx + 1}. ${isDeva ? n.deva : n.name}`, sc);
      }
    });
    if (this.planetItems) {
      this.planetItems.forEach((item) => {
        const base = isDeva ? item.def.deva : item.def.name;
        const txt = item.lastRetro ? `${base} (${isDeva ? 'वक्री' : 'vakrī'})` : base;
        updateLabelSprite(item.label, txt, undefined, sc);
      });
    }
  }

  setLabelScale(scale) {
    const sc = Math.max(0.7, Math.min(1.65, Number(scale) || 1.0));
    this.labelScale = sc;
    [
      this.rahuLabel,
      this.ketuLabel,
      this.sunLabel,
      this.moonLabel,
      this.earthLabel,
      this.yogaLabel,
      this.vernalLabel,
      this.siderealZeroLabel,
      this.activeYogataraLabel,
    ].forEach((s) => s && applyLabelSpriteScale(s, sc));
    if (this.planetItems) {
      this.planetItems.forEach((item) => applyLabelSpriteScale(item.label, sc));
    }
    this.rashiLabels.forEach((l) => applyFlatRingScale(l, sc));
    this.nakLabels.forEach((l) => applyFlatRingScale(l, sc));
  }

  setLabelsVisible(visible) {
    this.showLabels = visible;
    const isHelio = this.frameMode === 'heliocentric';
    this.rahuLabel.visible = visible && this.showNodes && !isHelio;
    this.ketuLabel.visible = visible && this.showNodes && !isHelio;
    if (this.sunLabel) this.sunLabel.visible = visible && (isHelio || this.showNavagrahas);
    if (this.moonLabel) this.moonLabel.visible = visible && (isHelio || this.showNavagrahas);
    if (this.earthLabel) this.earthLabel.visible = visible && (isHelio || this.showNavagrahas);
    this.vernalLabel.visible = visible;
    this.siderealZeroLabel.visible = visible;
    if (this.activeYogataraLabel) this.activeYogataraLabel.visible = visible && this.showNakshatras && !isHelio;
    if (this.planetItems) {
      this.planetItems.forEach((item) => { item.label.visible = visible; });
    }
    this.rashiLabels.forEach((l) => { l.visible = visible && this.showRashis && !isHelio; });
    this.nakLabels.forEach((l) => { l.visible = visible && this.showNakshatras && !isHelio; });
  }

  setFocusMode(mode, animateCamera = true) {
    this.focusMode = mode;
    const isHelio = this.frameMode === 'heliocentric';

    // Visibility tuning per concept mode (geocentric overlays stay hidden in heliocentric frame)
    this.tithiWedgeGroup.visible = !isHelio && (mode === 'tithi' || mode === 'overview');
    this.tithiWedgeMesh.material.opacity = mode === 'tithi' ? 0.30 : 0.13;
    this.tithiTicksLines.visible = !isHelio && (mode === 'tithi');

    this.yogaGroup.visible = !isHelio && (mode === 'yoga');
    this.nakProjRay.visible = !isHelio && this.showNakshatras && (mode === 'nakshatra' || mode === 'overview');
    this.rashiProjRay.visible = !isHelio && this.showRashis && (mode === 'nakshatra');
    this.lunarPlaneDisk.visible = !isHelio && this.showLunarPlane && (mode === 'nodes' || mode === 'overview');
    this.lunarPlaneMat.opacity = mode === 'nodes' ? 0.24 : 0.10;
    this.eclipticDiskMat.opacity = mode === 'nodes' ? 0.15 : 0.08;

    if (animateCamera) {
      this.setCameraPreset(mode);
    }
  }

  setCameraPreset(preset) {
    const presets = {
      overview:  { pos: [0.0, 9.6, 12.6],  target: [0, 0, 0] },
      top:       { pos: [0.0, 17.5, 0.01], target: [0, 0, 0] },
      tithi:     { pos: [0.0, 12.8, 4.8],  target: [0, 0, 0] },
      nakshatra: { pos: [0.0, 15.8, 6.2],  target: [0, 0, 0] },
      yoga:      { pos: [0.0, 15.6, 5.2],  target: [0, 0, 0] },
      nodes:     { pos: [5.4, 2.2, 7.6],   target: [0, 0, 0] },
      edge:      { pos: [0.0, 1.35, 9.5],  target: [0, 0, 0] },
      vasara:    { pos: [1.5, 1.15, 2.5],  target: [0, 0, 0] },
    };
    const p = presets[preset] || presets.overview;
    this.cameraPosGoal = new THREE.Vector3(...p.pos);
    this.cameraTargetGoal = new THREE.Vector3(...p.target);
  }

  /**
   * Update all 3D bodies, orbits, rings, and concept overlays from a fresh SPICE snapshot.
   */
  updateFromSnapshot(snap, engine) {
    const scale = this.inclinationScale;

    // 1. Earth obliquity, sidereal spin (GAST), observer pin & SPICE-aligned Hipparcos starfield
    if (this.stars && (this.lastStarfieldEt === null || Math.abs(snap.et - this.lastStarfieldEt) > 86400)) {
      const R = pxform('J2000', 'TRUE_ECLIPTIC_OF_DATE', snap.et, null, snap.eop);
      if (R) {
        // Compose eclUnitToThree ([ex, ey, ez] -> [ex, ez, -ey]) with R_(J2000 -> TRUE_ECLIPTIC_OF_DATE)
        const m4 = new THREE.Matrix4().set(
           R[0][0],  R[0][1],  R[0][2], 0,
           R[2][0],  R[2][1],  R[2][2], 0,
          -R[1][0], -R[1][1], -R[1][2], 0,
          0, 0, 0, 1
        );
        this.stars.quaternion.setFromRotationMatrix(m4);
        this.lastStarfieldEt = snap.et;
      }
    }
    this.earthTiltGroup.rotation.x = -snap.obliquityDeg * DEG2RAD;
    // Rotate Earth around its polar axis (+Y) by +GAST so Greenwich meridian aligns with GAST RA
    this.earthSpinGroup.rotation.y = snap.gastDeg * DEG2RAD;

    const obs = snap.panchanga.vasara.observer;
    const latR = obs.lat * DEG2RAD;
    const lonR = obs.lon * DEG2RAD;
    const pinPos = new THREE.Vector3(
      R_EARTH * Math.cos(latR) * Math.cos(lonR),
      R_EARTH * Math.sin(latR),
      -R_EARTH * Math.cos(latR) * Math.sin(lonR)
    );
    this.observerPinGroup.position.copy(pinPos);
    const up = pinPos.clone().normalize();
    this.observerPinGroup.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), up);

    const isHelio = this.frameMode === 'heliocentric' && Boolean(snap.heliocentric);
    let earthHelioPos = null;
    const sunPos = eclUnitToThree(snap.sun.unitEcl, R_SUN, 1.0);
    const moonPos = eclUnitToThree(snap.moon.unitEcl, R_MOON, scale);
    const moonProj = new THREE.Vector3(moonPos.x, 0, moonPos.z);

    if (isHelio) {
      // Heliocentric (sūryakendrikam): Sun at origin (0,0,0), Earth orbits at R_EARTH_HELIO with Moon orbiting Earth
      this.sunGroup.position.set(0, 0, 0);
      this.sunGroup.scale.setScalar(0.78);
      earthHelioPos = eclUnitToThree(snap.heliocentric.earth.unitEcl, R_EARTH_HELIO, 1.0);
      this.earthTiltGroup.position.copy(earthHelioPos);
      this.earthTiltGroup.scale.setScalar(0.62);
      if (this.earthLabel) {
        this.earthLabel.position.set(earthHelioPos.x, earthHelioPos.y + 0.56, earthHelioPos.z);
      }

      const moonRel = eclUnitToThree(snap.moon.unitEcl, R_MOON_HELIO, Math.min(scale, 2.0));
      this.moonGroup.position.copy(earthHelioPos).add(moonRel);
      this.moonGroup.scale.setScalar(0.68);

      // Orient compact lunar orbit ring around Earth to match instantaneous SPICE lunar plane
      const inclRadH = Math.min(Math.PI * 0.42, snap.nodes.inclinationDeg * DEG2RAD * Math.min(scale, 2.0));
      const rahuRadH = snap.nodes.rahuTrueTropDeg * DEG2RAD;
      const nH = new THREE.Vector3(
        Math.sin(inclRadH) * Math.sin(rahuRadH),
        Math.cos(inclRadH),
        Math.sin(inclRadH) * Math.cos(rahuRadH)
      ).normalize();
      this.helioMoonOrbitRing.position.copy(earthHelioPos);
      this.helioMoonOrbitRing.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), nH);

      // Earth -> Sun -> Ecliptic reference sightline (flat in ecliptic plane)
      const sunDirFromEarth = new THREE.Vector3(-earthHelioPos.x, 0, -earthHelioPos.z).normalize();
      const earthEclPt = new THREE.Vector3(earthHelioPos.x, 0.014, earthHelioPos.z);
      const sunZodiacPt = new THREE.Vector3(sunDirFromEarth.x * R_NAK_OUT, 0.014, sunDirFromEarth.z * R_NAK_OUT);
      this.helioEarthSunRay.geometry.setFromPoints([earthEclPt, sunZodiacPt]);
      this.helioEarthSunRay.computeLineDistances();
    } else {
      // 2. Sun position + Sunlight direction (Geocentric)
      this.sunGroup.position.copy(sunPos);
      this.sunLight.position.copy(sunPos).multiplyScalar(3);
      this.rimLight.position.copy(sunPos).multiplyScalar(-2).add(new THREE.Vector3(0, 4, 0));
      this.sunRay.geometry.setFromPoints([new THREE.Vector3(0, 0, 0), sunPos]);

      // 3. Moon position + drop line to ecliptic plane
      this.moonGroup.position.copy(moonPos);
      this.moonRay.geometry.setFromPoints([new THREE.Vector3(0, 0, 0), moonPos]);

      this.moonProjDot.position.copy(moonProj);
      this.moonDropLine.geometry.setFromPoints([moonPos, moonProj]);
      this.moonDropLine.computeLineDistances();
    }

    // 4. Lunar Orbital Plane orientation (normal = hHat, with exaggerated inclination if scale != 1)
    const inclRad = Math.min(Math.PI * 0.42, snap.nodes.inclinationDeg * DEG2RAD * scale);
    const rahuRad = snap.nodes.rahuTrueTropDeg * DEG2RAD;
    // Normal vector in Ecliptic coords: (sin(i)*sin(Omega), -sin(i)*cos(Omega), cos(i))
    // Check: dot with Rahu (cos(Omega), sin(Omega), 0) = 0!
    // Check: z_hat x h_hat = (sin(i)*cos(Omega), sin(i)*sin(Omega), 0) = +Rahu!
    const nx = Math.sin(inclRad) * Math.sin(rahuRad);
    const ny = -Math.sin(inclRad) * Math.cos(rahuRad);
    const nz = Math.cos(inclRad);
    const normalThree = new THREE.Vector3(nx, nz, -ny).normalize();
    this.lunarPlaneDisk.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), normalThree);

    // Re-sample true SPICE lunar orbit track if epoch moved > 6 hours (or inclinationScale changed)
    if (this.lastOrbitSampleEt === null || Math.abs(snap.et - this.lastOrbitSampleEt) > 21600) {
      const orbitUnits = engine.sampleLunarOrbit(snap.et, 96);
      if (orbitUnits.length > 4) {
        const pts = orbitUnits.map((u) => eclUnitToThree(u, R_MOON, scale));
        this.lunarOrbitLine.geometry.dispose();
        this.lunarOrbitLine.geometry = new THREE.BufferGeometry().setFromPoints(pts);
        this.lastOrbitSampleEt = snap.et;
      }
    }

    // 5. Rahu & Ketu Nodal Line + Markers
    const rahuOrbitPos = lonToThree(snap.nodes.rahuTrueTropDeg, R_MOON, 0);
    const ketuOrbitPos = lonToThree(snap.nodes.ketuTrueTropDeg, R_MOON, 0);
    const rahuOuterPos = lonToThree(snap.nodes.rahuTrueTropDeg, R_NAK_IN, 0);
    const ketuOuterPos = lonToThree(snap.nodes.ketuTrueTropDeg, R_NAK_IN, 0);
    this.rahuMarker.position.copy(rahuOrbitPos);
    this.ketuMarker.position.copy(ketuOrbitPos);
    this.nodalLine.geometry.setFromPoints([ketuOuterPos, rahuOuterPos]);
    this.nodalLine.computeLineDistances();

    // 6. Sidereal Ring Rotation (Ayanamsa) & Active Rashi / Nakshatra Highlights
    this.siderealGroup.rotation.y = snap.ayanamsaDeg * DEG2RAD;
    this._updateAyanamsaArc(snap.ayanamsaDeg);

    const activeMoonNak = snap.panchanga.nakshatra.index;
    const activeSunRashi = snap.sun.rashi.index;
    const activeMoonRashi = snap.moon.rashi.index;

    const emphasizeRings = this.focusMode === 'nakshatra';
    this.rashiMeshes.forEach((m, i) => {
      if (i === activeSunRashi) {
        m.material.color.setHex(0xffc94d);
        m.material.opacity = emphasizeRings ? 0.56 : 0.44;
      } else if (i === activeMoonRashi) {
        m.material.color.setHex(0xf5a638);
        m.material.opacity = emphasizeRings ? 0.34 : 0.26;
      } else {
        m.material.color.setHex(i % 2 === 0 ? 0xf5b041 : 0xc87d28);
        m.material.opacity = emphasizeRings ? 0.22 : 0.14;
      }
    });
    this.nakMeshes.forEach((m, i) => {
      if (i === activeMoonNak) {
        m.material.color.setHex(0x45f0ff);
        m.material.opacity = emphasizeRings ? 0.62 : 0.52;
      } else {
        m.material.color.setHex(i % 2 === 0 ? 0x3ec8ff : 0x2272b8);
        m.material.opacity = emphasizeRings ? 0.22 : 0.13;
      }
    });

    // 6b. 27 Real Yogatārā Junction Stars (Hipparcos ICRS + proper motion -> True Ecliptic of Date, independent of Ayanamsa!)
    if (this.yogataraItems && snap.eop) {
      if (this.lastYogataraEt === null || Math.abs(snap.et - this.lastYogataraEt) > 86400 * 10) {
        this.yogataraItems.forEach((item) => {
          const f = computeYogataraEcliptic(item.nak, snap.et, snap.eop);
          const [x, y, z] = projectEclipticToRim(f.ecl, R_YOGATARA);
          const p = new THREE.Vector3(x, y, z);
          item.pos.copy(p);
          item.starMesh.position.copy(p);
          item.glowSprite.position.copy(p);
          const pEcl = new THREE.Vector3(x, 0.016, z);
          item.dropLine.geometry.setFromPoints([p, pEcl]);
          item.footDot.position.copy(pEcl);
        });
        this.lastYogataraEt = snap.et;
      }

      this.yogataraItems.forEach((item, idx) => {
        const isActive = idx === activeMoonNak;
        const gScale = item.baseGlowScale * (isActive ? 1.45 : 1.0);
        item.glowSprite.scale.set(gScale, gScale, 1);
        item.dropMat.color.setHex(isActive ? 0x52e5ff : item.pal.hex);
        item.dropMat.opacity = isActive ? 0.52 : (emphasizeRings ? 0.22 : 0.12);
        item.footMat.color.setHex(isActive ? 0x52e5ff : item.pal.hex);
        item.footMat.opacity = isActive ? 0.78 : (emphasizeRings ? 0.42 : 0.30);
      });

      const activeItem = this.yogataraItems[activeMoonNak];
      if (activeItem && this.activeYogataraLabel) {
        if (this.activeYogataraIdx !== activeMoonNak) {
          updateLabelSprite(this.activeYogataraLabel, `★ ${activeItem.nak.starShort}`, undefined, this.labelScale);
          this.activeYogataraIdx = activeMoonNak;
        }
        this.activeYogataraLabel.position.copy(activeItem.pos).add(new THREE.Vector3(0, 0.34, 0));
        this.activeYogataraLabel.visible = this.showLabels && this.showNakshatras && !isHelio;
      }
    }

    // 6c. 27 Classical Nakṣatram Star Groups (Asterisms connected directly through each yogatārā!)
    if (this.nakAsterismItems && snap.eop) {
      const activeSunNak = snap.sun.nakshatra ? snap.sun.nakshatra.index : -1;
      if (this.lastNakAsterismEt === null || Math.abs(snap.et - this.lastNakAsterismEt) > 86400 * 10) {
        const posByHip = new Map();
        for (const hipKey of Object.keys(NAKSHATRA_ASTERISM_STARS)) {
          const star = NAKSHATRA_ASTERISM_STARS[hipKey];
          const f = computeYogataraEcliptic(star, snap.et, snap.eop);
          posByHip.set(star.hip, projectEclipticToRim(f.ecl, R_YOGATARA));
        }

        this.nakAsterismItems.forEach((item) => {
          if (!item.edges.length) return;
          let k = 0;
          for (const [hipA, hipB] of item.edges) {
            const pA = posByHip.get(hipA);
            const pB = posByHip.get(hipB);
            if (!pA || !pB) continue;
            item.edgePositions[k++] = pA[0];
            item.edgePositions[k++] = pA[1];
            item.edgePositions[k++] = pA[2];
            item.edgePositions[k++] = pB[0];
            item.edgePositions[k++] = pB[1];
            item.edgePositions[k++] = pB[2];
          }
          item.lineGeo.attributes.position.needsUpdate = true;

          let j = 0;
          for (const hip of item.companionHips) {
            const p = posByHip.get(hip);
            if (!p) continue;
            item.starPositions[j++] = p[0];
            item.starPositions[j++] = p[1];
            item.starPositions[j++] = p[2];
          }
          item.ptsGeo.attributes.position.needsUpdate = true;
        });
        this.lastNakAsterismEt = snap.et;
      }

      this.nakAsterismItems.forEach((item) => {
        if (!item.edges.length) return;
        const isMoon = item.nakIndex === activeMoonNak;
        const isSun = item.nakIndex === activeSunNak;
        if (isMoon) {
          item.lineMat.color.setHex(0x6cf2ff);
          item.lineMat.opacity = emphasizeRings ? 0.82 : 0.68;
          item.ptsMat.opacity = 0.98;
        } else if (isSun) {
          item.lineMat.color.setHex(0xffd670);
          item.lineMat.opacity = emphasizeRings ? 0.68 : 0.52;
          item.ptsMat.opacity = 0.92;
        } else {
          item.lineMat.color.setHex(0x62b8e8);
          item.lineMat.opacity = emphasizeRings ? 0.30 : 0.19;
          item.ptsMat.opacity = emphasizeRings ? 0.72 : 0.55;
        }
      });
    }

    // 6d. Optional 5 Classical Planets (pañcatārāgrahāḥ -> full navagrahāḥ) & Heliocentric Orbits
    if ((isHelio || this.showNavagrahas) && this.planetItems && snap.planets && snap.planets.length) {
      const isDeva = this.scriptMode === 'deva';
      const needTrail = !isHelio && (this.lastPlanetTrailEt === null || Math.abs(snap.et - this.lastPlanetTrailEt) > 86400 * 2);
      const retroColor = new THREE.Color(0xff6b7a);

      snap.planets.forEach((p) => {
        const item = this.planetItems.get(p.id);
        if (!item) return;

        const useHelioVec = isHelio && p.helioUnitEcl;
        const pos = useHelioVec
          ? eclUnitToThree(p.helioUnitEcl, p.helioOrbitR, 1.0)
          : eclUnitToThree(p.unitEcl, p.orbitR, 1.0);
        item.bodyGroup.position.copy(pos);
        if (item.ringMesh && p.poleEcl) {
          const poleScene = new THREE.Vector3(p.poleEcl[0], p.poleEcl[2], -p.poleEcl[1]).normalize();
          item.ringMesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), poleScene);
        }
        const foot = new THREE.Vector3(pos.x, 0.014, pos.z);
        item.dropLine.geometry.setFromPoints([pos, foot]);
        item.footDot.position.copy(foot);

        // Tilt each planet's heliocentric orbit ring to its true SPICE osculating orbital plane (r x v)
        const hRing = this.helioOrbitRings && this.helioOrbitRings.get(p.id);
        if (hRing && isHelio && p.helioNormalEcl) {
          const hThree = new THREE.Vector3(p.helioNormalEcl[0], p.helioNormalEcl[2], -p.helioNormalEcl[1]).normalize();
          hRing.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), hThree);
        }

        // In Heliocentric mode, connect Earth's center to each retrograde (vakrī) planet's center
        const retroLine = this.helioRetroLines && this.helioRetroLines.get(p.id);
        if (retroLine) {
          if (isHelio && earthHelioPos && p.isRetrograde) {
            retroLine.geometry.setFromPoints([earthHelioPos, pos]);
            retroLine.computeLineDistances();
            retroLine.visible = true;
          } else {
            retroLine.visible = false;
          }
        }

        // Dim glow slightly when combust (astaḥ) near the Sun; brighten slightly when retrograde
        item.glow.material.opacity = p.isCombust ? 0.32 : (p.isRetrograde ? 0.85 : 0.62);

        if (item.lastRetro !== p.isRetrograde) {
          const base = isDeva ? p.deva : p.name;
          updateLabelSprite(item.label, p.isRetrograde ? `${base} (${isDeva ? 'वक्री' : 'vakrī'})` : base, undefined, this.labelScale);
          item.lastRetro = p.isRetrograde;
        }
        item.label.visible = this.showLabels;

        if (needTrail) {
          const trail = engine.samplePlanetTrail(p.target, snap.et, p.trailDays, 44);
          if (trail.length > 2) {
            const meanDist = trail.reduce((acc, q) => acc + q.distAU, 0) / trail.length;
            const posArr = new Float32Array(trail.length * 3);
            const colArr = new Float32Array(trail.length * 3);
            const baseCol = new THREE.Color(p.hex);

            trail.forEach((q, idx) => {
              // Gentle radial breathing with geocentric distance makes retrograde S-loops clear!
              const dr = Math.max(-0.16, Math.min(0.16, ((meanDist - q.distAU) / (meanDist || 1)) * 0.28));
              const pt = eclUnitToThree(q.unitEcl, p.orbitR + dr, 1.0);
              posArr[idx * 3]     = pt.x;
              posArr[idx * 3 + 1] = pt.y;
              posArr[idx * 3 + 2] = pt.z;

              // Fade ends softly; color crimson-pink during retrograde motion (vakragatiḥ)
              const edgeFade = Math.sin((idx / (trail.length - 1)) * Math.PI);
              const c = q.isRetro ? retroColor : baseCol;
              const gain = 0.25 + 0.75 * edgeFade;
              colArr[idx * 3]     = c.r * gain;
              colArr[idx * 3 + 1] = c.g * gain;
              colArr[idx * 3 + 2] = c.b * gain;
            });

            item.trailLine.geometry.dispose();
            const geo = new THREE.BufferGeometry();
            geo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
            geo.setAttribute('color', new THREE.BufferAttribute(colArr, 3));
            item.trailLine.geometry = geo;
          }
        }
      });

      if (needTrail) {
        this.lastPlanetTrailEt = snap.et;
      }
    }

    // 7. Projection rays: Moon -> Outer Cyan Nakshatra Ring, Sun -> Inner Gold Rashi Ring
    const moonOuter = lonToThree(snap.moon.lonDeg, R_NAK_OUT, 0.02);
    this.nakProjRay.geometry.setFromPoints([moonProj, moonOuter]);
    this.nakProjRay.computeLineDistances();

    const sunRashiOuter = lonToThree(snap.sun.lonDeg, R_RASHI_OUT, 0.02);
    this.rashiProjRay.geometry.setFromPoints([sunPos, sunRashiOuter]);
    this.rashiProjRay.computeLineDistances();

    // 8. Tithi Elongation Wedge (sweeps Sun -> Moon counter-clockwise in ecliptic plane)
    this._updateTithiWedge(snap.sun.lonDeg, snap.panchanga.tithi.elongationDeg);

    // 9. Yoga Sum Vector (Tropical longitude = ayanamsa + yogaSumDeg)
    const yogaTropDeg = mod360(snap.ayanamsaDeg + snap.panchanga.yoga.sumDeg);
    const yogaOuter = lonToThree(yogaTropDeg, R_NAK_OUT, 0.04);
    this.yogaRay.geometry.setFromPoints([new THREE.Vector3(0, 0.04, 0), yogaOuter]);
    this.yogaMarker.position.copy(yogaOuter);
    this.yogaLabel.position.copy(yogaOuter).add(new THREE.Vector3(0, 0.55, 0));

    // 10. Eclipse alignment indicator (geocentric mode only)
    if (!isHelio && snap.nodes.eclipseStatus && snap.nodes.eclipseStatus.central) {
      this.eclipseBeam.visible = true;
      if (snap.nodes.eclipseStatus.type === 'solar') {
        this.eclipseBeam.geometry.setFromPoints([sunPos, new THREE.Vector3(0, 0, 0)]);
      } else {
        this.eclipseBeam.geometry.setFromPoints([sunPos, moonPos]);
      }
    } else {
      this.eclipseBeam.visible = false;
    }
  }

  _updateTithiWedge(sunLonTropDeg, elongationDeg) {
    const startRad = sunLonTropDeg * DEG2RAD;
    const sweepRad = Math.max(0.01, elongationDeg * DEG2RAD);
    const segs = Math.max(8, Math.ceil(elongationDeg / 4));
    const r = R_MOON * 0.96;

    const verts = [];
    for (let i = 0; i < segs; i++) {
      const a0 = startRad + (i / segs) * sweepRad;
      const a1 = startRad + ((i + 1) / segs) * sweepRad;
      verts.push(
        0, 0.015, 0,
        Math.cos(a0) * r, 0.015, -Math.sin(a0) * r,
        Math.cos(a1) * r, 0.015, -Math.sin(a1) * r
      );
    }
    this.tithiWedgeMesh.geometry.dispose();
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    this.tithiWedgeMesh.geometry = g;

    // 12° Tithi tick spokes inside the elongation wedge
    const tickPts = [];
    const numTithis = Math.floor(elongationDeg / 12);
    for (let k = 1; k <= numTithis; k++) {
      const a = startRad + k * 12 * DEG2RAD;
      tickPts.push(
        Math.cos(a) * (R_EARTH * 1.1), 0.02, -Math.sin(a) * (R_EARTH * 1.1),
        Math.cos(a) * r, 0.02, -Math.sin(a) * r
      );
    }
    this.tithiTicksLines.geometry.dispose();
    const tg = new THREE.BufferGeometry();
    tg.setAttribute('position', new THREE.Float32BufferAttribute(tickPts, 3));
    this.tithiTicksLines.geometry = tg;
  }

  _updateAyanamsaArc(ayanamsaDeg) {
    if (ayanamsaDeg < 0.05 || this.frameMode === 'heliocentric') {
      this.ayanamsaArcMesh.visible = false;
      return;
    }
    this.ayanamsaArcMesh.visible = true;
    const sweep = ayanamsaDeg * DEG2RAD;
    this.ayanamsaArcMesh.geometry.dispose();
    const g = new THREE.RingGeometry(R_SUN + 0.12, R_RASHI_IN - 0.05, 24, 1, 0, sweep);
    g.rotateX(-Math.PI / 2);
    g.translate(0, 0.018, 0);
    this.ayanamsaArcMesh.geometry = g;
  }

  resize() {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    // Shift optical & zoom center slightly upward so Earth sits comfortably above
    // the floating timeline dock (desktop) and bottom drawer (mobile).
    const isMobile = window.innerWidth <= 900;
    const offsetY = Math.round(h * (isMobile ? 0.11 : 0.075));
    this.camera.setViewOffset(w, h, 0, offsetY, w, h);
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  render() {
    // Smooth camera preset transitions
    if (this.cameraPosGoal) {
      this.camera.position.lerp(this.cameraPosGoal, 0.09);
      if (this.cameraTargetGoal) {
        this.controls.target.lerp(this.cameraTargetGoal, 0.09);
      }
      if (this.camera.position.distanceTo(this.cameraPosGoal) < 0.06) {
        this.cameraPosGoal = null;
        this.cameraTargetGoal = null;
      }
    }
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    window.removeEventListener('resize', this._onResize);
    this.controls.dispose();
    this.renderer.dispose();
  }
}
