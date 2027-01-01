// Copyright 2026 Siddarth Kaki
// SPDX-License-Identifier: Apache-2.0

/**
 * Jyotisha Siddhanta Astronomical & Panchanga Calculation Engine
 *
 * Driven strictly by real NASA JPL SPICE state vectors (from spice-reader.js).
 * Computes:
 *   - J2000 Equatorial -> Mean Equatorial -> True Ecliptic of Date (IAU precession + nutation)
 *   - Ayanamsa models (Lahiri/citrapakṣaḥ & Tropical sāyanam)
 *   - All 5 Panchanga elements: Tithi, Vasara (sunrise-based), Nakshatra (+ Pada), Yoga, Karana
 *   - Exact Tithi / Nakshatra / Yoga boundary times via bisection on SPICE
 *   - True (osculating) & Mean Rahu/Ketu lunar orbital nodes, orbital inclination & eclipse proximity
 *   - Sunrise, Sunset, solar elevation & local Sidereal Time for any geographic observer
 */

import {
  SEC_PER_DAY,
  getEarthOrientationParams,
  j2000ToFrames,
  pxform,
  mxv,
} from './spice-reader.js';

export { getEarthOrientationParams, j2000ToFrames, pxform };

export const DEG2RAD = Math.PI / 180;
export const RAD2DEG = 180 / Math.PI;
const R_SUN_KM = 696000.0;
const R_EARTH_KM = 6378.137;
const R_MOON_KM = 1737.4;
const R_MOON_SOLAR_KM = 1738.09; // NASA/Espenak solar eclipse limb radius (k = 0.2725076 * R_EARTH)
const SYNODIC_MONTH_SEC = 29.530588853 * SEC_PER_DAY;
export const ARCSEC2RAD = Math.PI / (180 * 3600);
export const AU_KM = 149597870.7;

export function mod360(deg) {
  const m = deg % 360;
  return m < 0 ? m + 360 : m;
}

export function shortestAngleDeg(a, b) {
  let d = mod360(a - b);
  if (d > 180) d -= 360;
  return d;
}

export function compassDirFromAz(azDeg) {
  const dirs = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
  return dirs[Math.round(mod360(azDeg) / 22.5) % 16];
}

function mul3x3(A, B) {
  return [
    [
      A[0][0] * B[0][0] + A[0][1] * B[1][0] + A[0][2] * B[2][0],
      A[0][0] * B[0][1] + A[0][1] * B[1][1] + A[0][2] * B[2][1],
      A[0][0] * B[0][2] + A[0][1] * B[1][2] + A[0][2] * B[2][2],
    ],
    [
      A[1][0] * B[0][0] + A[1][1] * B[1][0] + A[1][2] * B[2][0],
      A[1][0] * B[0][1] + A[1][1] * B[1][1] + A[1][2] * B[2][1],
      A[1][0] * B[0][2] + A[1][1] * B[1][2] + A[1][2] * B[2][2],
    ],
    [
      A[2][0] * B[0][0] + A[2][1] * B[1][0] + A[2][2] * B[2][0],
      A[2][0] * B[0][1] + A[2][1] * B[1][1] + A[2][2] * B[2][1],
      A[2][0] * B[0][2] + A[2][1] * B[1][2] + A[2][2] * B[2][2],
    ],
  ];
}

function mul3x3T(A, B) {
  return [
    [
      A[0][0] * B[0][0] + A[0][1] * B[0][1] + A[0][2] * B[0][2],
      A[0][0] * B[1][0] + A[0][1] * B[1][1] + A[0][2] * B[1][2],
      A[0][0] * B[2][0] + A[0][1] * B[2][1] + A[0][2] * B[2][2],
    ],
    [
      A[1][0] * B[0][0] + A[1][1] * B[0][1] + A[1][2] * B[0][2],
      A[1][0] * B[1][0] + A[1][1] * B[1][1] + A[1][2] * B[1][2],
      A[1][0] * B[2][0] + A[1][1] * B[2][1] + A[1][2] * B[2][2],
    ],
    [
      A[2][0] * B[0][0] + A[2][1] * B[0][1] + A[2][2] * B[0][2],
      A[2][0] * B[1][0] + A[2][1] * B[1][1] + A[2][2] * B[1][2],
      A[2][0] * B[2][0] + A[2][1] * B[2][1] + A[2][2] * B[2][2],
    ],
  ];
}

export function formatDMS(deg, signed = false) {
  const neg = signed && deg < 0;
  const val = signed ? Math.abs(deg) : mod360(deg);
  let d = Math.floor(val);
  let mFloat = (val - d) * 60;
  let m = Math.floor(mFloat);
  let s = Math.round((mFloat - m) * 60);
  if (s === 60) { s = 0; m += 1; }
  if (m === 60) { m = 0; d += 1; }
  if (!signed && d === 360) d = 0;
  const sign = neg ? '−' : (signed ? '+' : '');
  return `${sign}${d}°${String(m).padStart(2, '0')}′${String(s).padStart(2, '0')}″`;
}

// ---------------------------------------------------------------------------
// Classical Jyotisha Reference Tables (Devanagari + IAST + Metadata)
// ---------------------------------------------------------------------------

export const RASHIS = Object.freeze([
  { index: 0,  name: 'meṣaḥ',      ascii: 'Mesha',      deva: 'मेषः',     en: 'Aries',       lord: 'maṅgalaḥ (Mars)',   lordDeva: 'मङ्गलः (Mars)',   color: '#e85d4a' },
  { index: 1,  name: 'vṛṣabhaḥ',   ascii: 'Vrishabha',  deva: 'वृषभः',    en: 'Taurus',      lord: 'śukraḥ (Venus)',    lordDeva: 'शुक्रः (Venus)',   color: '#d99a4e' },
  { index: 2,  name: 'mithunam',   ascii: 'Mithuna',    deva: 'मिथुनम्',  en: 'Gemini',      lord: 'budhaḥ (Mercury)',  lordDeva: 'बुधः (Mercury)',   color: '#d8c354' },
  { index: 3,  name: 'karkaṭaḥ',   ascii: 'Karkata',    deva: 'कर्कटः',   en: 'Cancer',      lord: 'candraḥ (Moon)',    lordDeva: 'चन्द्रः (Moon)',   color: '#75c48c' },
  { index: 4,  name: 'siṁhaḥ',     ascii: 'Simha',      deva: 'सिंहः',    en: 'Leo',         lord: 'sūryaḥ (Sun)',      lordDeva: 'सूर्यः (Sun)',     color: '#f29e38' },
  { index: 5,  name: 'kanyā',      ascii: 'Kanya',      deva: 'कन्या',    en: 'Virgo',       lord: 'budhaḥ (Mercury)',  lordDeva: 'बुधः (Mercury)',   color: '#5bb8a9' },
  { index: 6,  name: 'tulā',       ascii: 'Tula',       deva: 'तुला',     en: 'Libra',       lord: 'śukraḥ (Venus)',    lordDeva: 'शुक्रः (Venus)',   color: '#5ca9e6' },
  { index: 7,  name: 'vṛścikaḥ',   ascii: 'Vrishchika', deva: 'वृश्चिकः', en: 'Scorpio',     lord: 'maṅgalaḥ (Mars)',   lordDeva: 'मङ्गलः (Mars)',   color: '#6b7fe6' },
  { index: 8,  name: 'dhanuḥ',     ascii: 'Dhanus',     deva: 'धनुः',     en: 'Sagittarius', lord: 'guruḥ (Jupiter)',   lordDeva: 'गुरुः (Jupiter)',  color: '#9575e6' },
  { index: 9,  name: 'makaraḥ',    ascii: 'Makara',     deva: 'मकरः',     en: 'Capricorn',   lord: 'śaniḥ (Saturn)',    lordDeva: 'शनिः (Saturn)',    color: '#bd75e6' },
  { index: 10, name: 'kumbhaḥ',    ascii: 'Kumbha',     deva: 'कुम्भः',   en: 'Aquarius',    lord: 'śaniḥ (Saturn)',    lordDeva: 'शनिः (Saturn)',    color: '#e06ea8' },
  { index: 11, name: 'mīnaḥ',      ascii: 'Meena',      deva: 'मीनः',     en: 'Pisces',      lord: 'guruḥ (Jupiter)',   lordDeva: 'गुरुः (Jupiter)',  color: '#e66c7a' },
]);

// 27 nakṣatrāṇi with traditional yogatārāḥ junction stars.
// Astrometry (ICRS propagated from J1991.25 to J2000.0, plus proper motions pmRaMas = μα·cosδ,
// pmDecMas = μδ in mas/yr) from the Hipparcos New Reduction (VizieR I/311/hip2, van Leeuwen 2007);
// Johnson Vmag and spectral class from the ESA Hipparcos Main Catalogue (VizieR I/239/hip_main, 1997).
export const NAKSHATRAS = Object.freeze([
  { index: 0,  name: 'aśvinī',           ascii: 'Ashwini',           deva: 'अश्विनी',       star: 'β Arietis (Sheratan)',         starShort: 'β Ari (Sheratan)',    hip: 8903,   raDeg: 28.660046,  decDeg: 20.808031,  pmRaMas: 98.74,    pmDecMas: -110.41, mag: 2.64,  sp: 'A', deity: 'aśvinīkumārau', deityDeva: 'अश्विनीकुमारौ' },
  { index: 1,  name: 'bharaṇī',          ascii: 'Bharani',           deva: 'भरणी',          star: '41 Arietis',                   starShort: '41 Ari',              hip: 13209,  raDeg: 42.495972,  decDeg: 27.260507,  pmRaMas: 66.81,    pmDecMas: -116.52, mag: 3.61,  sp: 'B', deity: 'yamaḥ',         deityDeva: 'यमः' },
  { index: 2,  name: 'kṛttikā',          ascii: 'Krittika',          deva: 'कृत्तिका',      star: 'η Tauri (Alcyone / Pleiades)', starShort: 'η Tau (Alcyone)',     hip: 17702,  raDeg: 56.871152,  decDeg: 24.105136,  pmRaMas: 19.34,    pmDecMas: -43.67,  mag: 2.85,  sp: 'B', deity: 'agniḥ',         deityDeva: 'अग्निः' },
  { index: 3,  name: 'rohiṇī',           ascii: 'Rohini',            deva: 'रोहिणी',        star: 'α Tauri (Aldebaran)',          starShort: 'α Tau (Aldebaran)',   hip: 21421,  raDeg: 68.980163,  decDeg: 16.509302,  pmRaMas: 63.45,    pmDecMas: -188.94, mag: 0.87,  sp: 'K', deity: 'prajāpatiḥ',    deityDeva: 'प्रजापतिः' },
  { index: 4,  name: 'mṛgaśīrṣam',       ascii: 'Mrigashirsha',      deva: 'मृगशीर्षम्',    star: 'λ Orionis (Meissa)',           starShort: 'λ Ori (Meissa)',      hip: 26207,  raDeg: 83.784490,  decDeg: 9.934156,   pmRaMas: -0.34,    pmDecMas: -2.94,   mag: 3.39,  sp: 'O', deity: 'somaḥ',         deityDeva: 'सोमः' },
  { index: 5,  name: 'ārdrā',            ascii: 'Ardra',             deva: 'आर्द्रा',       star: 'α Orionis (Betelgeuse)',       starShort: 'α Ori (Betelgeuse)',  hip: 27989,  raDeg: 88.792939,  decDeg: 7.407064,   pmRaMas: 27.54,    pmDecMas: 11.30,   mag: 0.45,  sp: 'M', deity: 'rudraḥ',        deityDeva: 'रुद्रः' },
  { index: 6,  name: 'punarvasuḥ',       ascii: 'Punarvasu',         deva: 'पुनर्वसुः',     star: 'β Geminorum (Pollux)',         starShort: 'β Gem (Pollux)',      hip: 37826,  raDeg: 116.328958, decDeg: 28.026199,  pmRaMas: -626.55,  pmDecMas: -45.80,  mag: 1.16,  sp: 'K', deity: 'aditiḥ',        deityDeva: 'अदितिः' },
  { index: 7,  name: 'puṣyaḥ',           ascii: 'Pushya',            deva: 'पुष्यः',        star: 'δ Cancri (Asellus Australis)', starShort: 'δ Cnc (Asellus)',     hip: 42911,  raDeg: 131.171247, decDeg: 18.154306,  pmRaMas: -17.67,   pmDecMas: -229.26, mag: 3.94,  sp: 'K', deity: 'bṛhaspatiḥ',    deityDeva: 'बृहस्पतिः' },
  { index: 8,  name: 'āśleṣā',           ascii: 'Ashlesha',          deva: 'आश्लेषा',       star: 'ε Hydrae',                     starShort: 'ε Hya',               hip: 43109,  raDeg: 131.693801, decDeg: 6.418802,   pmRaMas: -228.11,  pmDecMas: -43.82,  mag: 3.38,  sp: 'G', deity: 'sarpāḥ',        deityDeva: 'सर्पाः' },
  { index: 9,  name: 'maghā',            ascii: 'Magha',             deva: 'मघा',           star: 'α Leonis (Regulus)',           starShort: 'α Leo (Regulus)',     hip: 49669,  raDeg: 152.092962, decDeg: 11.967209,  pmRaMas: -248.73,  pmDecMas: 5.59,    mag: 1.36,  sp: 'B', deity: 'pitaraḥ',       deityDeva: 'पितरः' },
  { index: 10, name: 'pūrvaphālgunī',    ascii: 'Purva Phalguni',    deva: 'पूर्वफाल्गुनी', star: 'δ Leonis (Zosma)',             starShort: 'δ Leo (Zosma)',       hip: 54872,  raDeg: 168.527089, decDeg: 20.523718,  pmRaMas: 143.42,   pmDecMas: -129.88, mag: 2.56,  sp: 'A', deity: 'bhagaḥ',        deityDeva: 'भगः' },
  { index: 11, name: 'uttaraphālgunī',   ascii: 'Uttara Phalguni',   deva: 'उत्तरफाल्गुनी', star: 'β Leonis (Denebola)',          starShort: 'β Leo (Denebola)',    hip: 57632,  raDeg: 177.264910, decDeg: 14.572058,  pmRaMas: -497.68,  pmDecMas: -114.67, mag: 2.14,  sp: 'A', deity: 'aryamā',        deityDeva: 'अर्यमा' },
  { index: 12, name: 'hastaḥ',           ascii: 'Hasta',             deva: 'हस्तः',         star: 'δ Corvi (Algorab)',            starShort: 'δ Crv (Algorab)',     hip: 60965,  raDeg: 187.466063, decDeg: -16.515431, pmRaMas: -210.49,  pmDecMas: -138.74, mag: 2.94,  sp: 'B', deity: 'savitā',        deityDeva: 'सविता' },
  { index: 13, name: 'citrā',            ascii: 'Chitra',            deva: 'चित्रा',        star: 'α Virginis (Spica, 180°)',     starShort: 'α Vir (Spica)',       hip: 65474,  raDeg: 201.298247, decDeg: -11.161319, pmRaMas: -42.35,   pmDecMas: -30.67,  mag: 0.98,  sp: 'B', deity: 'tvaṣṭā',        deityDeva: 'त्वष्टा' },
  { index: 14, name: 'svātī',            ascii: 'Swati',             deva: 'स्वाती',        star: 'α Boötis (Arcturus)',          starShort: 'α Boo (Arcturus)',    hip: 69673,  raDeg: 213.915300, decDeg: 19.182409,  pmRaMas: -1093.39, pmDecMas: -2000.06,mag: -0.05, sp: 'K', deity: 'vāyuḥ',         deityDeva: 'वायुः' },
  { index: 15, name: 'viśākhā',          ascii: 'Vishakha',          deva: 'विशाखा',        star: 'α Librae (Zubenelgenubi)',     starShort: 'α Lib',               hip: 72622,  raDeg: 222.719638, decDeg: -16.041777, pmRaMas: -105.68,  pmDecMas: -68.40,  mag: 2.75,  sp: 'A', deity: 'indrāgnī',      deityDeva: 'इन्द्राग्नी' },
  { index: 16, name: 'anurādhā',         ascii: 'Anuradha',          deva: 'अनुराधा',       star: 'δ Scorpii (Dschubba)',         starShort: 'δ Sco (Dschubba)',    hip: 78401,  raDeg: 240.083355, decDeg: -22.621706, pmRaMas: -10.21,   pmDecMas: -35.41,  mag: 2.29,  sp: 'B', deity: 'mitraḥ',        deityDeva: 'मित्रः' },
  { index: 17, name: 'jyeṣṭhā',          ascii: 'Jyeshtha',          deva: 'ज्येष्ठा',      star: 'α Scorpii (Antares)',          starShort: 'α Sco (Antares)',     hip: 80763,  raDeg: 247.351915, decDeg: -26.432003, pmRaMas: -12.11,   pmDecMas: -23.30,  mag: 1.06,  sp: 'M', deity: 'indraḥ',        deityDeva: 'इन्द्रः' },
  { index: 18, name: 'mūlam',            ascii: 'Mula',              deva: 'मूलम्',         star: 'λ Scorpii (Shaula)',           starShort: 'λ Sco (Shaula)',      hip: 85927,  raDeg: 263.402167, decDeg: -37.103824, pmRaMas: -8.53,    pmDecMas: -30.80,  mag: 1.62,  sp: 'B', deity: 'nirṛtiḥ',       deityDeva: 'निरृतिः' },
  { index: 19, name: 'pūrvāṣāḍhā',       ascii: 'Purva Ashadha',     deva: 'पूर्वाषाढा',    star: 'δ Sagittarii (Kaus Media)',    starShort: 'δ Sgr (Kaus Media)',  hip: 89931,  raDeg: 275.248515, decDeg: -29.828102, pmRaMas: 32.54,    pmDecMas: -25.57,  mag: 2.72,  sp: 'K', deity: 'āpaḥ',          deityDeva: 'आपः' },
  { index: 20, name: 'uttarāṣāḍhā',      ascii: 'Uttara Ashadha',    deva: 'उत्तराषाढा',    star: 'σ Sagittarii (Nunki)',         starShort: 'σ Sgr (Nunki)',       hip: 92855,  raDeg: 283.816360, decDeg: -26.296724, pmRaMas: 15.14,    pmDecMas: -53.43,  mag: 2.05,  sp: 'B', deity: 'viśvedevāḥ',    deityDeva: 'विश्वेदेवाः' },
  { index: 21, name: 'śravaṇaḥ',         ascii: 'Shravana',          deva: 'श्रवणः',        star: 'α Aquilae (Altair)',           starShort: 'α Aql (Altair)',      hip: 97649,  raDeg: 297.695827, decDeg: 8.868321,   pmRaMas: 536.23,   pmDecMas: 385.29,  mag: 0.76,  sp: 'A', deity: 'viṣṇuḥ',        deityDeva: 'विष्णुः' },
  { index: 22, name: 'dhaniṣṭhā',        ascii: 'Dhanishtha',        deva: 'धनिष्ठा',       star: 'β Delphini (Rotanev)',         starShort: 'β Del (Rotanev)',     hip: 101769, raDeg: 309.387255, decDeg: 14.595089,  pmRaMas: 118.09,   pmDecMas: -48.06,  mag: 3.64,  sp: 'F', deity: 'aṣṭavasavaḥ',   deityDeva: 'अष्टवसवः' },
  { index: 23, name: 'śatabhiṣak',       ascii: 'Shatabhisha',       deva: 'शतभिषक्',       star: 'λ Aquarii',                    starShort: 'λ Aqr',               hip: 112961, raDeg: 343.153643, decDeg: -7.579598,  pmRaMas: 17.02,    pmDecMas: 33.03,   mag: 3.73,  sp: 'M', deity: 'varuṇaḥ',       deityDeva: 'वरुणः' },
  { index: 24, name: 'pūrvabhādrapadā',  ascii: 'Purva Bhadrapada',  deva: 'पूर्वभाद्रपदा', star: 'α Pegasi (Markab)',            starShort: 'α Peg (Markab)',      hip: 113963, raDeg: 346.190223, decDeg: 15.205267,  pmRaMas: 60.40,    pmDecMas: -41.30,  mag: 2.49,  sp: 'B', deity: 'ajaikapāt',     deityDeva: 'अजैकपात्' },
  { index: 25, name: 'uttarabhādrapadā', ascii: 'Uttara Bhadrapada', deva: 'उत्तरभाद्रपदा', star: 'γ Pegasi (Algenib)',           starShort: 'γ Peg (Algenib)',     hip: 1067,   raDeg: 3.308963,   decDeg: 15.183594,  pmRaMas: 1.98,     pmDecMas: -9.28,   mag: 2.83,  sp: 'B', deity: 'ahirbudhnyaḥ',  deityDeva: 'अहिर्बुध्न्यः' },
  { index: 26, name: 'revatī',           ascii: 'Revati',            deva: 'रेवती',         star: 'ζ Piscium',                    starShort: 'ζ Psc',               hip: 5737,   raDeg: 18.432864,  decDeg: 7.575354,   pmRaMas: 145.00,   pmDecMas: -55.69,  mag: 5.21,  sp: 'A', deity: 'pūṣā',          deityDeva: 'पूषा' },
]);

const TITHI_14 = [
  { name: 'pratipadā',   ascii: 'Pratipada',   deva: 'प्रतिपदा' },
  { name: 'dvitīyā',     ascii: 'Dvitiya',     deva: 'द्वितीया' },
  { name: 'tṛtīyā',      ascii: 'Tritiya',     deva: 'तृतीया' },
  { name: 'caturthī',    ascii: 'Chaturthi',   deva: 'चतुर्थी' },
  { name: 'pañcamī',     ascii: 'Panchami',    deva: 'पञ्चमी' },
  { name: 'ṣaṣṭhī',      ascii: 'Shashthi',    deva: 'षष्ठी' },
  { name: 'saptamī',     ascii: 'Saptami',     deva: 'सप्तमी' },
  { name: 'aṣṭamī',      ascii: 'Ashtami',     deva: 'अष्टमी' },
  { name: 'navamī',      ascii: 'Navami',      deva: 'नवमी' },
  { name: 'daśamī',      ascii: 'Dashami',     deva: 'दशमी' },
  { name: 'ekādaśī',     ascii: 'Ekadashi',    deva: 'एकादशी' },
  { name: 'dvādaśī',     ascii: 'Dvadashi',    deva: 'द्वादशी' },
  { name: 'trayodaśī',   ascii: 'Trayodashi',  deva: 'त्रयोदशी' },
  { name: 'caturdaśī',   ascii: 'Chaturdashi', deva: 'चतुर्दशी' },
];

export const TITHIS = Object.freeze([
  ...TITHI_14.map((t, i) => ({ ...t, index: i, number: i + 1, paksha: 'śuklapakṣaḥ', pakshaStem: 'śukla', pakshaDevaStem: 'शुक्ल', pakshaDeva: 'शुक्लपक्षः', pakshaEn: 'Waxing' })),
  { index: 14, number: 15, name: 'pūrṇimā',  ascii: 'Purnima',  deva: 'पूर्णिमा', paksha: 'śuklapakṣaḥ', pakshaStem: 'śukla', pakshaDevaStem: 'शुक्ल', pakshaDeva: 'शुक्लपक्षः', pakshaEn: 'Full Moon' },
  ...TITHI_14.map((t, i) => ({ ...t, index: 15 + i, number: i + 1, paksha: 'kṛṣṇapakṣaḥ', pakshaStem: 'kṛṣṇa', pakshaDevaStem: 'कृष्ण', pakshaDeva: 'कृष्णपक्षः', pakshaEn: 'Waning' })),
  { index: 29, number: 30, name: 'amāvāsyā', ascii: 'Amavasya', deva: 'अमावास्या', paksha: 'kṛṣṇapakṣaḥ', pakshaStem: 'kṛṣṇa', pakshaDevaStem: 'कृष्ण', pakshaDeva: 'कृष्णपक्षः', pakshaEn: 'New Moon' },
]);

export const YOGAS = Object.freeze([
  { name: 'viṣkambhaḥ', deva: 'विष्कम्भः' },  { name: 'prītiḥ',     deva: 'प्रीतिः' },
  { name: 'āyuṣmān',    deva: 'आयुष्मान्' },  { name: 'saubhāgyaḥ', deva: 'सौभाग्यः' },
  { name: 'śobhanaḥ',   deva: 'शोभनः' },      { name: 'atigaṇḍaḥ',  deva: 'अतिगण्डः' },
  { name: 'sukarmā',    deva: 'सुकर्मा' },    { name: 'dhṛtiḥ',     deva: 'धृतिः' },
  { name: 'śūlaḥ',      deva: 'शूलः' },       { name: 'gaṇḍaḥ',     deva: 'गण्डः' },
  { name: 'vṛddhiḥ',    deva: 'वृद्धिः' },    { name: 'dhruvaḥ',    deva: 'ध्रुवः' },
  { name: 'vyāghātaḥ',  deva: 'व्याघातः' },   { name: 'harṣaṇaḥ',   deva: 'हर्षणः' },
  { name: 'vajraḥ',     deva: 'वज्रः' },      { name: 'siddhiḥ',    deva: 'सिद्धिः' },
  { name: 'vyatīpātaḥ', deva: 'व्यतीपातः' },  { name: 'varīyān',    deva: 'वरीयान्' },
  { name: 'parighaḥ',   deva: 'परिघः' },      { name: 'śivaḥ',      deva: 'शिवः' },
  { name: 'siddhaḥ',    deva: 'सिद्धः' },     { name: 'sādhyaḥ',    deva: 'साध्यः' },
  { name: 'śubhaḥ',     deva: 'शुभः' },       { name: 'śuklaḥ',     deva: 'शुक्लः' },
  { name: 'brahma',     deva: 'ब्रह्म' },     { name: 'indraḥ',     deva: 'इन्द्रः' },
  { name: 'vaidhṛtiḥ',  deva: 'वैधृतिः' },
]);

// 5 classical visible planets (pañcatārāgrahāḥ) completing the navagrahāḥ
// alongside Sun (sūryaḥ), Moon (candraḥ), rāhuḥ ☊, and ketuḥ ☋.
// Classical combustion (astamayaḥ) orbs follow sūrya-siddhāntaḥ Ch. 9 (udayāstādhikāraḥ).
export const CLASSICAL_PLANETS = Object.freeze([
  { id: 'mercury', target: 'MERCURY', name: 'budhaḥ',      deva: 'बुधः',       en: 'Mercury', color: '#c8bfb0', hex: 0xc8bfb0, radius: 0.11, orbitR: 3.42, helioOrbitR: 1.55, astaDirectDeg: 14, astaRetroDeg: 12, trailDays: 35 },
  { id: 'venus',   target: 'VENUS',   name: 'śukraḥ',      deva: 'शुक्रः',      en: 'Venus',   color: '#fff0c8', hex: 0xfff0c8, radius: 0.16, orbitR: 3.92, helioOrbitR: 2.50, astaDirectDeg: 10, astaRetroDeg: 8,  trailDays: 55 },
  { id: 'mars',    target: 'MARS',    name: 'maṅgalaḥ',    deva: 'मङ्गलः',     en: 'Mars',    color: '#e86848', hex: 0xe86848, radius: 0.13, orbitR: 5.34, helioOrbitR: 4.90, astaDirectDeg: 17, astaRetroDeg: 17, trailDays: 65 },
  { id: 'jupiter', target: 'JUPITER', name: 'bṛhaspatiḥ',  deva: 'बृहस्पतिः',  en: 'Jupiter', color: '#e5b97b', hex: 0xe5b97b, radius: 0.21, orbitR: 5.60, helioOrbitR: 6.25, astaDirectDeg: 11, astaRetroDeg: 11, trailDays: 100 },
  { id: 'saturn',  target: 'SATURN',  name: 'śaniḥ',       deva: 'शनिः',       en: 'Saturn',  color: '#dfd19e', hex: 0xdfd19e, radius: 0.16, orbitR: 5.83, helioOrbitR: 7.60, astaDirectDeg: 15, astaRetroDeg: 15, trailDays: 120 },
]);

// 12 Lunar Months (cāndramāsāḥ) & 6 Classical Seasons (ṛtavaḥ) in Prathamā Vibhakti
export const MASAS = Object.freeze([
  { index: 0,  name: 'caitraḥ',     deva: 'चैत्रः',     rituIdx: 0 },
  { index: 1,  name: 'vaiśākhaḥ',   deva: 'वैशाखः',     rituIdx: 0 },
  { index: 2,  name: 'jyeṣṭhaḥ',    deva: 'ज्येष्ठः',    rituIdx: 1 },
  { index: 3,  name: 'āṣāḍhaḥ',     deva: 'आषाढः',      rituIdx: 1 },
  { index: 4,  name: 'śrāvaṇaḥ',    deva: 'श्रावणः',     rituIdx: 2 },
  { index: 5,  name: 'bhādrapadaḥ', deva: 'भाद्रपदः',   rituIdx: 2 },
  { index: 6,  name: 'āśvinaḥ',     deva: 'आश्विनः',    rituIdx: 3 },
  { index: 7,  name: 'kārttikaḥ',   deva: 'कार्तिकः',   rituIdx: 3 },
  { index: 8,  name: 'mārgaśīrṣaḥ', deva: 'मार्गशीर्षः', rituIdx: 4 },
  { index: 9,  name: 'pauṣaḥ',      deva: 'पौषः',       rituIdx: 4 },
  { index: 10, name: 'māghaḥ',      deva: 'माघः',       rituIdx: 5 },
  { index: 11, name: 'phālgunaḥ',   deva: 'फाल्गुनः',   rituIdx: 5 },
]);

export const RITUS = Object.freeze([
  { index: 0, name: 'vasantaḥ', deva: 'वसन्तः', en: 'Spring' },
  { index: 1, name: 'grīṣmaḥ',  deva: 'ग्रीष्मः', en: 'Summer' },
  { index: 2, name: 'varṣāḥ',   deva: 'वर्षाः',   en: 'Monsoon' },
  { index: 3, name: 'śarat',    deva: 'शरत्',     en: 'Autumn' },
  { index: 4, name: 'hemantaḥ', deva: 'हेमन्तः',  en: 'Pre-winter' },
  { index: 5, name: 'śiśiraḥ',  deva: 'शिशिरः',   en: 'Winter' },
]);

// 60-year prabhavādi saṁvatsaraḥ cycle (anchored: prabhavaḥ = Śaka 1909 / 1987–88 CE)
export const SAMVATSARAS = Object.freeze([
  { name: 'prabhavaḥ',     deva: 'प्रभवः' },      { name: 'vibhavaḥ',     deva: 'विभवः' },
  { name: 'śuklaḥ',        deva: 'शुक्लः' },      { name: 'pramodūtaḥ',   deva: 'प्रमोदूतः' },
  { name: 'prajotpattiḥ',  deva: 'प्रजोत्पत्तिः' },{ name: 'āṅgirasaḥ',    deva: 'आङ्गिरसः' },
  { name: 'śrīmukhaḥ',     deva: 'श्रीमुखः' },    { name: 'bhāvaḥ',       deva: 'भावः' },
  { name: 'yuva',          deva: 'युव' },         { name: 'dhātā',        deva: 'धाता' },
  { name: 'īśvaraḥ',       deva: 'ईश्वरः' },      { name: 'bahudhānyaḥ',  deva: 'बहुधान्यः' },
  { name: 'pramāthī',      deva: 'प्रमाथी' },     { name: 'vikramaḥ',     deva: 'विक्रमः' },
  { name: 'vṛṣaḥ',         deva: 'वृषः' },        { name: 'citrabhānuḥ',  deva: 'चित्रभानुः' },
  { name: 'svabhānuḥ',     deva: 'स्वभानुः' },    { name: 'tāraṇaḥ',      deva: 'तारणः' },
  { name: 'pārthivaḥ',     deva: 'पार्थिवः' },    { name: 'vyayaḥ',       deva: 'व्ययः' },
  { name: 'sarvajit',      deva: 'सर्वजित्' },    { name: 'sarvadhārī',   deva: 'सर्वधारी' },
  { name: 'virodhī',       deva: 'विरोधी' },      { name: 'vikṛtiḥ',      deva: 'विकृतिः' },
  { name: 'kharaḥ',        deva: 'खरः' },         { name: 'nandanaḥ',     deva: 'नन्दनः' },
  { name: 'vijayaḥ',       deva: 'विजयः' },       { name: 'jayaḥ',        deva: 'जयः' },
  { name: 'manmathaḥ',     deva: 'मन्मथः' },      { name: 'durmukhiḥ',    deva: 'दुर्मुखिः' },
  { name: 'hevilambiḥ',    deva: 'हेविलम्बिः' },  { name: 'vilambiḥ',     deva: 'विलम्बिः' },
  { name: 'vikārī',        deva: 'विकारी' },      { name: 'śārvarī',      deva: 'शार्वरी' },
  { name: 'plavaḥ',        deva: 'प्लवः' },       { name: 'śubhakṛt',     deva: 'शुभकृत्' },
  { name: 'śobhakṛt',      deva: 'शोभकृत्' },     { name: 'krodhī',       deva: 'क्रोधी' },
  { name: 'viśvāvasuḥ',    deva: 'विश्वावसुः' },  { name: 'parābhavaḥ',   deva: 'पराभवः' },
  { name: 'plavaṅgaḥ',     deva: 'प्लवङ्गः' },    { name: 'kīlakaḥ',      deva: 'कीलकः' },
  { name: 'saumyaḥ',       deva: 'सौम्यः' },      { name: 'sādhāraṇaḥ',   deva: 'साधारणः' },
  { name: 'virodhakṛt',    deva: 'विरोधकृत्' },   { name: 'parīdhāvī',    deva: 'परीधावी' },
  { name: 'pramādīcaḥ',    deva: 'प्रमादीचः' },   { name: 'ānandaḥ',      deva: 'आनन्दः' },
  { name: 'rākṣasaḥ',      deva: 'राक्षसः' },     { name: 'nalaḥ',        deva: 'नलः' },
  { name: 'piṅgalaḥ',      deva: 'पिङ्गलः' },     { name: 'kālayuktaḥ',   deva: 'कालयुक्तः' },
  { name: 'siddhārthī',    deva: 'सिद्धार्थी' },  { name: 'raudrī',       deva: 'रौद्री' },
  { name: 'durmatiḥ',      deva: 'दुर्मतिः' },    { name: 'dundubhiḥ',    deva: 'दुन्दुभिः' },
  { name: 'rudhirodgārī',  deva: 'रुधिरोद्गारी' },{ name: 'raktākṣī',     deva: 'रक्ताक्षी' },
  { name: 'krodhanaḥ',     deva: 'क्रोधनः' },     { name: 'akṣayaḥ',      deva: 'अक्षयः' },
]);

const CHARA_KARANAS = [
  { name: 'bavaḥ',    deva: 'बवः',    kind: 'caram (Movable)', kindDeva: 'चरम् (Movable)' },
  { name: 'bālavaḥ',  deva: 'बालवः',  kind: 'caram (Movable)', kindDeva: 'चरम् (Movable)' },
  { name: 'kaulavaḥ', deva: 'कौलवः',  kind: 'caram (Movable)', kindDeva: 'चरम् (Movable)' },
  { name: 'taitilaḥ', deva: 'तैतिलः', kind: 'caram (Movable)', kindDeva: 'चरम् (Movable)' },
  { name: 'garajaḥ',  deva: 'गरजः',   kind: 'caram (Movable)', kindDeva: 'चरम् (Movable)' },
  { name: 'vaṇijaḥ',  deva: 'वणिजः',  kind: 'caram (Movable)', kindDeva: 'चरम् (Movable)' },
  { name: 'viṣṭiḥ (bhadrā)', deva: 'विष्टिः (भद्रा)', kind: 'caram (Movable)', kindDeva: 'चरम् (Movable)' },
];

export const VASARAS = Object.freeze([
  { dow: 0, name: 'ravivāsaraḥ',    alt: 'bhānuvāsaraḥ',     deva: 'रविवासरः',   en: 'Sunday',    lord: 'sūryaḥ (Sun)',          lordDeva: 'सूर्यः (Sun)' },
  { dow: 1, name: 'somavāsaraḥ',    alt: 'induvāsaraḥ',      deva: 'सोमवासरः',   en: 'Monday',    lord: 'candraḥ (Moon)',        lordDeva: 'चन्द्रः (Moon)' },
  { dow: 2, name: 'maṅgalavāsaraḥ', alt: 'bhaumavāsaraḥ',    deva: 'मङ्गलवासरः', en: 'Tuesday',   lord: 'maṅgalaḥ (Mars)',       lordDeva: 'मङ्गलः (Mars)' },
  { dow: 3, name: 'budhavāsaraḥ',   alt: 'saumyavāsaraḥ',    deva: 'बुधवासरः',   en: 'Wednesday', lord: 'budhaḥ (Mercury)',      lordDeva: 'बुधः (Mercury)' },
  { dow: 4, name: 'guruvāsaraḥ',    alt: 'bṛhaspativāsaraḥ', deva: 'गुरुवासरः',  en: 'Thursday',  lord: 'bṛhaspatiḥ (Jupiter)',  lordDeva: 'बृहस्पतिः (Jupiter)' },
  { dow: 5, name: 'śukravāsaraḥ',   alt: 'bhṛguvāsaraḥ',     deva: 'शुक्रवासरः', en: 'Friday',    lord: 'śukraḥ (Venus)',        lordDeva: 'शुक्रः (Venus)' },
  { dow: 6, name: 'śanivāsaraḥ',    alt: 'sthiravāsaraḥ',    deva: 'शनिवासरः',   en: 'Saturday',  lord: 'śaniḥ (Saturn)',        lordDeva: 'शनिः (Saturn)' },
]);

export const AYANAMSA_SYSTEMS = Object.freeze({
  lahiri: {
    id: 'lahiri',
    name: 'Lahiri (citrapakṣaḥ)',
    deva: 'लाहिरी (चित्रपक्षः)',
    desc: 'Official Indian Calendar Reform Committee / Rashtriya Panchanga (23°15′00″ at 1956-03-21 → 23°51′40.0″ Mean at J2000)',
    j2000Deg: 23 + 51 / 60 + 40.0 / 3600, // 23.86111111° Mean at J2000.0
    useNutation: true,
  },
  tropical: {
    id: 'tropical',
    name: 'Tropical (sāyanam, 0°)',
    deva: 'सायनम् (0°)',
    desc: 'Measured from the moving Vernal Equinox (vasantasampātaḥ) with zero ayanāṁśaḥ',
    j2000Deg: 0,
    useNutation: false,
    isTropical: true,
  },
});

export const OBSERVER_PRESETS = Object.freeze([
  { id: 'ujjain',    name: 'Ujjain (avantī — Classical Prime Meridian)', short: 'Ujjain',       lat: 23.1765, lon: 75.7885,  timeZone: 'Asia/Kolkata',        tzOffsetMin: 330,  tzLabel: 'IST' },
  { id: 'varanasi',  name: 'Varanasi (kāśī)',                            short: 'Varanasi',     lat: 25.3176, lon: 82.9739,  timeZone: 'Asia/Kolkata',        tzOffsetMin: 330,  tzLabel: 'IST' },
  { id: 'delhi',     name: 'New Delhi',                                  short: 'New Delhi',    lat: 28.6139, lon: 77.2090,  timeZone: 'Asia/Kolkata',        tzOffsetMin: 330,  tzLabel: 'IST' },
  { id: 'bengaluru', name: 'Bengaluru',                                  short: 'Bengaluru',    lat: 12.9716, lon: 77.5946,  timeZone: 'Asia/Kolkata',        tzOffsetMin: 330,  tzLabel: 'IST' },
  { id: 'mumbai',    name: 'Mumbai',                                     short: 'Mumbai',       lat: 19.0760, lon: 72.8777,  timeZone: 'Asia/Kolkata',        tzOffsetMin: 330,  tzLabel: 'IST' },
  { id: 'chennai',   name: 'Chennai',                                    short: 'Chennai',      lat: 13.0827, lon: 80.2707,  timeZone: 'Asia/Kolkata',        tzOffsetMin: 330,  tzLabel: 'IST' },
  { id: 'hyderabad', name: 'Hyderabad',                                  short: 'Hyderabad',    lat: 17.3850, lon: 78.4867,  timeZone: 'Asia/Kolkata',        tzOffsetMin: 330,  tzLabel: 'IST' },
  { id: 'kolkata',   name: 'Kolkata',                                    short: 'Kolkata',      lat: 22.5726, lon: 88.3639,  timeZone: 'Asia/Kolkata',        tzOffsetMin: 330,  tzLabel: 'IST' },
  { id: 'tirupati',  name: 'Tirupati',                                   short: 'Tirupati',     lat: 13.6288, lon: 79.4192,  timeZone: 'Asia/Kolkata',        tzOffsetMin: 330,  tzLabel: 'IST' },
  { id: 'austin',    name: 'Austin, TX (US Central)',                    short: 'Austin, TX',   lat: 30.2672, lon: -97.7431, timeZone: 'America/Chicago',     tzOffsetMin: -360, tzLabel: 'CST/CDT' },
  { id: 'nyc',       name: 'New York, NY (US Eastern)',                  short: 'New York',     lat: 40.7128, lon: -74.0060, timeZone: 'America/New_York',    tzOffsetMin: -300, tzLabel: 'EST/EDT' },
  { id: 'sf',        name: 'San Francisco, CA (US Pacific)',             short: 'San Francisco',lat: 37.7749, lon: -122.4194,timeZone: 'America/Los_Angeles', tzOffsetMin: -480, tzLabel: 'PST/PDT' },
  { id: 'london',    name: 'London / Greenwich (UK)',                    short: 'London',       lat: 51.4769, lon: 0.0000,   timeZone: 'Europe/London',       tzOffsetMin: 0,    tzLabel: 'GMT/BST' },
  { id: 'dubai',     name: 'Dubai (UAE)',                                short: 'Dubai',        lat: 25.2048, lon: 55.2708,  timeZone: 'Asia/Dubai',          tzOffsetMin: 240,  tzLabel: 'GST' },
  { id: 'singapore', name: 'Singapore',                                  short: 'Singapore',    lat: 1.3521,  lon: 103.8198, timeZone: 'Asia/Singapore',      tzOffsetMin: 480,  tzLabel: 'SGT' },
  { id: 'tokyo',     name: 'Tokyo (Japan)',                              short: 'Tokyo',        lat: 35.6762, lon: 139.6503, timeZone: 'Asia/Tokyo',          tzOffsetMin: 540,  tzLabel: 'JST' },
  { id: 'sydney',    name: 'Sydney (Australia)',                         short: 'Sydney',       lat: -33.8688,lon: 151.2093, timeZone: 'Australia/Sydney',    tzOffsetMin: 600,  tzLabel: 'AEST/AEDT' },
  { id: 'utc',       name: 'UTC / Prime Meridian (0°, 0°)',              short: 'UTC (0°, 0°)', lat: 0.0000,  lon: 0.0000,   timeZone: 'UTC',                 tzOffsetMin: 0,    tzLabel: 'UTC' },
]);

const WEEKDAY_MAP = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

/**
 * Standard short timezone abbreviations for IANA zones where `en-US` Intl
 * falls back to numeric `GMT+H:MM` offsets (e.g. `Asia/Kolkata` → `GMT+5:30`).
 * String entries are fixed-offset; `[stdOffsetMin, stdAbbr, dstAbbr]` entries
 * pick standard vs. daylight abbreviation from the live `tzOffsetMin`.
 */
const IANA_TZ_ABBREV = Object.freeze({
  'Asia/Kolkata': 'IST',
  'Asia/Calcutta': 'IST',
  'Asia/Colombo': 'IST',
  'Asia/Kathmandu': 'NPT',
  'Asia/Katmandu': 'NPT',
  'Asia/Dhaka': 'BST',
  'Asia/Karachi': 'PKT',
  'Asia/Dubai': 'GST',
  'Asia/Muscat': 'GST',
  'Asia/Riyadh': 'AST',
  'Asia/Singapore': 'SGT',
  'Asia/Kuala_Lumpur': 'MYT',
  'Asia/Hong_Kong': 'HKT',
  'Asia/Taipei': 'CST',
  'Asia/Shanghai': 'CST',
  'Asia/Manila': 'PHT',
  'Asia/Bangkok': 'ICT',
  'Asia/Jakarta': 'WIB',
  'Asia/Tokyo': 'JST',
  'Asia/Seoul': 'KST',
  'Africa/Johannesburg': 'SAST',
  'Africa/Nairobi': 'EAT',
  'Africa/Lagos': 'WAT',
  'America/Phoenix': 'MST',
  'Pacific/Honolulu': 'HST',
  'UTC': 'UTC',
  'Etc/UTC': 'UTC',
  'Etc/GMT': 'GMT',
  'Europe/London': [0, 'GMT', 'BST'],
  'Europe/Dublin': [0, 'GMT', 'IST'],
  'Europe/Lisbon': [0, 'WET', 'WEST'],
  'Europe/Paris': [60, 'CET', 'CEST'],
  'Europe/Berlin': [60, 'CET', 'CEST'],
  'Europe/Rome': [60, 'CET', 'CEST'],
  'Europe/Madrid': [60, 'CET', 'CEST'],
  'Europe/Amsterdam': [60, 'CET', 'CEST'],
  'Europe/Zurich': [60, 'CET', 'CEST'],
  'Europe/Stockholm': [60, 'CET', 'CEST'],
  'Europe/Warsaw': [60, 'CET', 'CEST'],
  'Europe/Vienna': [60, 'CET', 'CEST'],
  'Europe/Athens': [120, 'EET', 'EEST'],
  'Europe/Helsinki': [120, 'EET', 'EEST'],
  'Europe/Bucharest': [120, 'EET', 'EEST'],
  'Asia/Jerusalem': [120, 'IST', 'IDT'],
  'Australia/Sydney': [600, 'AEST', 'AEDT'],
  'Australia/Melbourne': [600, 'AEST', 'AEDT'],
  'Australia/Hobart': [600, 'AEST', 'AEDT'],
  'Australia/Brisbane': 'AEST',
  'Australia/Adelaide': [570, 'ACST', 'ACDT'],
  'Australia/Perth': 'AWST',
  'Pacific/Auckland': [720, 'NZST', 'NZDT'],
  'America/New_York': [-300, 'EST', 'EDT'],
  'America/Toronto': [-300, 'EST', 'EDT'],
  'America/Detroit': [-300, 'EST', 'EDT'],
  'America/Chicago': [-360, 'CST', 'CDT'],
  'America/Winnipeg': [-360, 'CST', 'CDT'],
  'America/Denver': [-420, 'MST', 'MDT'],
  'America/Edmonton': [-420, 'MST', 'MDT'],
  'America/Los_Angeles': [-480, 'PST', 'PDT'],
  'America/Vancouver': [-480, 'PST', 'PDT'],
  'America/Anchorage': [-540, 'AKST', 'AKDT'],
  'America/Halifax': [-240, 'AST', 'ADT'],
  'America/St_Johns': [-210, 'NST', 'NDT'],
});

function resolveShortTzAbbrev(timeZone, tzOffsetMin, rawTzName, fallbackLabel) {
  if (rawTzName && !/^(?:GMT|UTC)[+-]/i.test(rawTzName)) {
    return rawTzName;
  }
  const entry = timeZone ? IANA_TZ_ABBREV[timeZone] : null;
  if (typeof entry === 'string') return entry;
  if (Array.isArray(entry)) {
    return tzOffsetMin === entry[0] ? entry[1] : entry[2];
  }
  if (fallbackLabel && /^[A-Z]{2,5}$/.test(fallbackLabel)) {
    return fallbackLabel;
  }
  return rawTzName || fallbackLabel || 'Local';
}

/**
 * Resolve exact local calendar date, time, weekday, and DST-aware UTC offset
 * for an observer using their IANA timeZone (with fixed-offset fallback).
 */
export function getObserverLocalTime(dateUtc, observer) {
  if (observer && observer.timeZone) {
    try {
      const fmt = new Intl.DateTimeFormat('en-US', {
        timeZone: observer.timeZone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        weekday: 'short',
        hourCycle: 'h23',
        timeZoneName: 'short',
      });
      const parts = {};
      for (const p of fmt.formatToParts(dateUtc)) {
        parts[p.type] = p.value;
      }
      const year = parseInt(parts.year, 10);
      const month = parseInt(parts.month, 10);
      const day = parseInt(parts.day, 10);
      const hour = parseInt(parts.hour, 10) % 24;
      const minute = parseInt(parts.minute, 10);
      const second = parseInt(parts.second, 10);
      const dow = WEEKDAY_MAP[parts.weekday] ?? dateUtc.getUTCDay();
      const asUtcMs = Date.UTC(year, month - 1, day, hour, minute, second);
      const tzOffsetMin = Math.round((asUtcMs - dateUtc.getTime()) / 60000);
      const tzName = resolveShortTzAbbrev(observer.timeZone, tzOffsetMin, parts.timeZoneName, observer.tzLabel);
      return { year, month, day, hour, minute, second, dow, tzOffsetMin, tzName };
    } catch {
      // Fallback to fixed offset below
    }
  }
  const offsetMin = observer?.tzOffsetMin ?? Math.round((observer?.lon ?? 0) / 15) * 60;
  const d = new Date(dateUtc.getTime() + offsetMin * 60000);
  const sign = offsetMin >= 0 ? '+' : '−';
  const hAbs = Math.floor(Math.abs(offsetMin) / 60);
  const mAbs = Math.abs(offsetMin) % 60;
  const tzName = observer?.tzLabel || `UTC${sign}${hAbs}${mAbs ? ':' + String(mAbs).padStart(2, '0') : ''}`;
  return {
    year: d.getUTCFullYear(),
    month: d.getUTCMonth() + 1,
    day: d.getUTCDate(),
    hour: d.getUTCHours(),
    minute: d.getUTCMinutes(),
    second: d.getUTCSeconds(),
    dow: d.getUTCDay(),
    tzOffsetMin: offsetMin,
    tzName,
  };
}

/**
 * Compute WGS-84 observer surface position vector (km) in True Ecliptic of Date.
 */
export function getObserverEclipticKm(dateUtc, et, observer, eop, pck = null) {
  const a = 6378.137;
  const f = 1 / 298.257223563;
  const e2 = 2 * f - f * f;
  const phi = observer.lat * DEG2RAD;
  const lam = observer.lon * DEG2RAD;
  const sinP = Math.sin(phi), cosP = Math.cos(phi);
  const N = a / Math.sqrt(1 - e2 * sinP * sinP);

  // ECEF / ITRF93 (km)
  const xE = N * cosP * Math.cos(lam);
  const yE = N * cosP * Math.sin(lam);
  const zE = N * (1 - e2) * sinP;

  // High-precision NAIF binary Earth PCK (ITRF93 -> True Ecliptic of Date via SPICE pxform)
  if (pck) {
    const R = pxform('ITRF93', 'TRUE_ECLIPTIC_OF_DATE', et, pck, eop);
    if (R) {
      return mxv(R, [xE, yE, zE]);
    }
  }

  // Fallback outside PCK coverage: analytical GAST -> True Equatorial -> True Ecliptic of Date
  const gastRad = getGASTDeg(dateUtc, et, eop) * DEG2RAD;
  const cg = Math.cos(gastRad), sg = Math.sin(gastRad);
  const xEq = xE * cg - yE * sg;
  const yEq = xE * sg + yE * cg;
  const zEq = zE;

  // Rotate by +epsTrue around +X -> True Ecliptic of Date
  const ce = Math.cos(eop.epsTrue), se = Math.sin(eop.epsTrue);
  return [
    xEq,
    yEq * ce + zEq * se,
    -yEq * se + zEq * ce,
  ];
}

export const ASTRONOMICAL_PRESETS = Object.freeze([
  {
    id: 'now',
    label: 'Now (Live)',
    sub: 'Current time',
    utcIso: null,
    mode: 'overview',
  },
  {
    id: 'eclipse-2024',
    label: 'Apr 8, 2024 Solar Eclipse',
    sub: 'amāvāsyā right at rāhuḥ ☊',
    utcIso: '2024-04-08T18:18:00Z',
    mode: 'nodes',
  },
  {
    id: 'eclipse-2027',
    label: 'Aug 2, 2027 Solar Eclipse',
    sub: 'Total eclipse right at ketuḥ ☋',
    utcIso: '2027-08-02T10:06:40Z',
    mode: 'nodes',
  },
  {
    id: 'lunar-eclipse-2025',
    label: 'Mar 14, 2025 Lunar Eclipse',
    sub: 'pūrṇimā opposite rāhuḥ (Blood Moon)',
    utcIso: '2025-03-14T06:58:00Z',
    mode: 'nodes',
  },
  {
    id: 'sankranti-2026',
    label: 'Jan 14, 2026 makarasaṅkrāntiḥ',
    sub: 'Sun enters Sidereal makaraḥ (270°)',
    utcIso: '2026-01-14T09:43:00Z',
    mode: 'nakshatra',
  },
  {
    id: 'equinox-2026',
    label: 'Mar 20, 2026 vasantaviṣuvam',
    sub: 'Vernal Equinox (0° sāyanam vs. ~335.8° nirayanam)',
    utcIso: '2026-03-20T14:46:00Z',
    mode: 'nakshatra',
  },
  {
    id: 'adhika-2026',
    label: 'May 25, 2026 adhika-jyeṣṭhaḥ',
    sub: 'Intercalary leap month (0 solar saṅkrāntiḥ)',
    utcIso: '2026-05-25T12:00:00Z',
    mode: 'overview',
  },
]);

// ---------------------------------------------------------------------------
// Yogatārāḥ Junction Stars, Ayanāṁśaḥ & Sidereal Time
// (J2000 <-> True Ecliptic / True Equator / ITRF93 frame math lives in spice-reader.js)
// ---------------------------------------------------------------------------

/**
 * Propagate a yogatārā star from its Hipparcos J2000.0 ICRS catalog entry
 * (raDeg, decDeg, pmRaMas = μα·cosδ, pmDecMas = μδ in mas/yr) to epoch ET,
 * then rotate via IAU 1976/1980 precession & nutation into True Ecliptic of Date.
 */
export function computeYogataraEcliptic(nak, et, eop = null) {
  const params = eop || getEarthOrientationParams(et);
  const dtYears = et / (365.25 * 86400);
  const decICRS = nak.decDeg + ((nak.pmDecMas || 0) * dtYears) / 3600000;
  const raICRS = mod360(
    nak.raDeg + ((nak.pmRaMas || 0) * dtYears) / (3600000 * Math.cos(nak.decDeg * DEG2RAD))
  );
  const ra = raICRS * DEG2RAD;
  const dec = decICRS * DEG2RAD;
  const uICRS = [
    Math.cos(dec) * Math.cos(ra),
    Math.cos(dec) * Math.sin(ra),
    Math.sin(dec),
  ];
  const frames = j2000ToFrames(uICRS, params);
  return {
    raICRS,
    decICRS,
    uICRS,
    ...frames,
  };
}

/**
 * Intersect a True Ecliptic of Date direction vector [ux, uy, uz] with a vertical
 * cylinder of radius `rimRadius` in Three.js coordinates (x, y, z) = (ux, uz, -uy) * (rimRadius / h).
 * Preserves the exact 3D geocentric direction ray while placing every vertical drop-line on `rimRadius`.
 */
export function projectEclipticToRim(uEcl, rimRadius) {
  const horiz = Math.hypot(uEcl[0], uEcl[1]) || 1;
  return [
    (uEcl[0] / horiz) * rimRadius,
    (uEcl[2] / horiz) * rimRadius,
    -(uEcl[1] / horiz) * rimRadius,
  ];
}

/**
 * Compute Ayanamsa in degrees at ET for the selected system.
 */
export function getAyanamsaDeg(et, systemId = 'lahiri', eop = null) {
  const sys = AYANAMSA_SYSTEMS[systemId] || AYANAMSA_SYSTEMS.lahiri;
  if (sys.isTropical) return 0;
  const params = eop || getEarthOrientationParams(et);
  let ay = sys.j2000Deg + params.pAArcsec / 3600;
  if (sys.useNutation) ay += params.dPsiArcsec / 3600;
  return ay;
}

/**
 * Greenwich Apparent Sidereal Time (GAST) in degrees for UTC Date & ET.
 * Uses high-precision NAIF binary Earth PCK (ITRF93) when loaded and covering ET;
 * falls back seamlessly to analytical IAU 1982 GMST + equation of the equinoxes.
 */
export function getGASTDeg(dateUtc, et, eop = null, pck = null) {
  const params = eop || getEarthOrientationParams(et);
  if (pck) {
    const R = pxform('J2000', 'ITRF93', et, pck, params);
    if (R) {
      // Row 0 of R_J2000->ITRF93 is the Greenwich Meridian (+X_ITRF93) expressed in J2000
      return j2000ToFrames(R[0], params).raDeg;
    }
  }
  const jdUtc = dateUtc.getTime() / 86400000 + 2440587.5;
  const dU = jdUtc - 2451545.0;
  const T = dU / 36525.0;
  // IAU 1982 GMST (degrees)
  let gmst = 280.46061837 + 360.98564736629 * dU + 0.000387933 * T * T - (T * T * T) / 38710000;
  // Equation of the equinoxes: dPsi * cos(epsTrue)
  const eqEqDeg = (params.dPsiArcsec / 3600) * Math.cos(params.epsTrue);
  return mod360(gmst + eqEqDeg);
}

// ---------------------------------------------------------------------------
// Core Jyotisha Snapshot & Panchanga Solver
// ---------------------------------------------------------------------------

export class JyotishaEngine {
  constructor(spk, lsk, pck = null) {
    this.spk = spk;
    this.lsk = lsk;
    this.pck = pck;
    this._eclipseDetailCache = new Map();
  }

  /**
   * Compute full physical + Jyotisha state at a given SPICE ET.
   */
  computeSnapshot(et, options = {}) {
    const ayanamsaId = options.ayanamsa || 'lahiri';
    const observer = options.observer || OBSERVER_PRESETS[0];
    const includeBoundaries = options.includeBoundaries !== false;
    const topocentric = Boolean(options.topocentric);

    const eop = getEarthOrientationParams(et);
    const ayanamsaDeg = getAyanamsaDeg(et, ayanamsaId, eop);
    const dateUtc = this.lsk.etToDate(et);

    // 1. Apparent (LT+S) geocentric positions of Sun & Moon
    const sunApp  = this.spk.spkezr('SUN',  et, 'LT+S', 'EARTH');
    const moonApp = this.spk.spkezr('MOON', et, 'LT+S', 'EARTH');

    const sunGeo  = j2000ToFrames(sunApp.state.slice(0, 3), eop);
    const moonGeo = j2000ToFrames(moonApp.state.slice(0, 3), eop);

    // WGS-84 Topocentric parallax from observer's surface position (up to ~1° for Moon!)
    const obsEcl = getObserverEclipticKm(dateUtc, et, observer, eop, this.pck);
    const sunTopoEcl = [sunGeo.ecl[0] - obsEcl[0], sunGeo.ecl[1] - obsEcl[1], sunGeo.ecl[2] - obsEcl[2]];
    const moonTopoEcl = [moonGeo.ecl[0] - obsEcl[0], moonGeo.ecl[1] - obsEcl[1], moonGeo.ecl[2] - obsEcl[2]];
    const sunTopoR = Math.hypot(...sunTopoEcl);
    const moonTopoR = Math.hypot(...moonTopoEcl);
    const sunTopoLonDeg = mod360(Math.atan2(sunTopoEcl[1], sunTopoEcl[0]) * RAD2DEG);
    const moonTopoLonDeg = mod360(Math.atan2(moonTopoEcl[1], moonTopoEcl[0]) * RAD2DEG);
    const moonTopoLatDeg = Math.asin(Math.max(-1, Math.min(1, moonTopoEcl[2] / moonTopoR))) * RAD2DEG;
    const uSunTopo = sunTopoEcl.map((c) => c / sunTopoR);
    const uMoonTopo = moonTopoEcl.map((c) => c / moonTopoR);
    const topoSep3dDeg = Math.acos(Math.max(-1, Math.min(1,
      uSunTopo[0] * uMoonTopo[0] + uSunTopo[1] * uMoonTopo[1] + uSunTopo[2] * uMoonTopo[2]
    ))) * RAD2DEG;
    const moonParallaxLonDeg = shortestAngleDeg(moonTopoLonDeg, moonGeo.lonDeg);

    // Active reference frame for Panchanga longitudes (Geocentric = classical Drik standard; Topocentric = local parallax)
    const sunF = topocentric
      ? { ...sunGeo, ecl: sunTopoEcl, lonDeg: sunTopoLonDeg, distKm: sunTopoR }
      : sunGeo;
    const moonF = topocentric
      ? { ...moonGeo, ecl: moonTopoEcl, lonDeg: moonTopoLonDeg, latDeg: moonTopoLatDeg, distKm: moonTopoR }
      : moonGeo;

    // Sidereal (Nirayana) longitudes
    const sunLonSid  = mod360(sunF.lonDeg - ayanamsaDeg);
    const moonLonSid = mod360(moonF.lonDeg - ayanamsaDeg);

    // 2. Geometric geocentric Moon position + velocity for True Osculating Nodes (Rahu & Ketu)
    const moonGeom = this.spk.spkezr('MOON', et, 'NONE', 'EARTH');
    const rMoonEcl = j2000ToFrames(moonGeom.state.slice(0, 3), eop).ecl;
    const vMoonEcl = j2000ToFrames(moonGeom.state.slice(3, 6), eop).ecl;

    // Specific angular momentum h = r x v in True Ecliptic of Date
    const hx = rMoonEcl[1] * vMoonEcl[2] - rMoonEcl[2] * vMoonEcl[1];
    const hy = rMoonEcl[2] * vMoonEcl[0] - rMoonEcl[0] * vMoonEcl[2];
    const hz = rMoonEcl[0] * vMoonEcl[1] - rMoonEcl[1] * vMoonEcl[0];
    const hNorm = Math.hypot(hx, hy, hz);
    const hHat = [hx / hNorm, hy / hNorm, hz / hNorm];

    // Ascending Node (True Rahu) = z_hat x h_hat = (-hy, hx, 0) / hypot(hx, hy)
    const nNorm = Math.hypot(hx, hy);
    const rahuUnitEcl = nNorm > 1e-12 ? [-hy / nNorm, hx / nNorm, 0] : [1, 0, 0];
    const ketuUnitEcl = [-rahuUnitEcl[0], -rahuUnitEcl[1], 0];

    const rahuTrueTropDeg = mod360(Math.atan2(rahuUnitEcl[1], rahuUnitEcl[0]) * RAD2DEG);
    const ketuTrueTropDeg = mod360(rahuTrueTropDeg + 180);
    const rahuTrueSidDeg  = mod360(rahuTrueTropDeg - ayanamsaDeg);
    const ketuTrueSidDeg  = mod360(ketuTrueTropDeg - ayanamsaDeg);

    const rahuMeanTropDeg = eop.meanNodeTropicalDeg;
    const rahuMeanSidDeg  = mod360(rahuMeanTropDeg - ayanamsaDeg);
    const ketuMeanSidDeg  = mod360(rahuMeanSidDeg + 180);

    const lunarInclinationDeg = Math.acos(Math.max(-1, Math.min(1, hHat[2]))) * RAD2DEG;

    // 3. Panchanga Elements
    // (a) Tithi: elongation (Moon - Sun) / 12°  [Invariant to Ayanamsa!]
    const elongationDeg = mod360(moonF.lonDeg - sunF.lonDeg);
    const tithiFloat = elongationDeg / 12.0;
    const tithiIdx = Math.min(29, Math.floor(tithiFloat));
    const tithiFrac = tithiFloat - tithiIdx;
    const tithiInfo = TITHIS[tithiIdx];

    // True 3D angular separation between Sun & Moon unit vectors
    const uSun = sunF.ecl.map((c) => c / sunF.distKm);
    const uMoon = moonF.ecl.map((c) => c / moonF.distKm);
    const dotSM = Math.max(-1, Math.min(1, uSun[0] * uMoon[0] + uSun[1] * uMoon[1] + uSun[2] * uMoon[2]));
    const sep3dDeg = Math.acos(dotSM) * RAD2DEG;
    const illuminationFrac = 0.5 * (1 - Math.cos(sep3dDeg * DEG2RAD));

    // (b) Karana: half-tithi (6° increments)
    const karanaFloat = elongationDeg / 6.0;
    const karanaIdx = Math.min(59, Math.floor(karanaFloat));
    const karanaFrac = karanaFloat - karanaIdx;
    let karanaInfo;
    if (karanaIdx === 0) karanaInfo = { name: 'kiṁstughnaḥ', deva: 'किंस्तुघ्नः', kind: 'sthiram (Fixed)', kindDeva: 'स्थिरम् (Fixed)' };
    else if (karanaIdx === 57) karanaInfo = { name: 'śakuniḥ', deva: 'शकुनिः', kind: 'sthiram (Fixed)', kindDeva: 'स्थिरम् (Fixed)' };
    else if (karanaIdx === 58) karanaInfo = { name: 'catuṣpadaḥ', deva: 'चतुष्पदः', kind: 'sthiram (Fixed)', kindDeva: 'स्थिरम् (Fixed)' };
    else if (karanaIdx === 59) karanaInfo = { name: 'nāgaḥ', deva: 'नागः', kind: 'sthiram (Fixed)', kindDeva: 'स्थिरम् (Fixed)' };
    else karanaInfo = CHARA_KARANAS[(karanaIdx - 1) % 7];

    // (c) Nakshatra: Sidereal Moon longitude / (360/27)
    const nakWidth = 360 / 27;
    const nakFloat = moonLonSid / nakWidth;
    const nakIdx = Math.min(26, Math.floor(nakFloat));
    const nakFrac = nakFloat - nakIdx;
    const pada = Math.min(4, Math.floor(nakFrac * 4) + 1);
    const nakInfo = NAKSHATRAS[nakIdx];

    // Sun's Nakshatra & Rashi, Moon's Rashi
    const sunNakIdx = Math.min(26, Math.floor(sunLonSid / nakWidth));
    const sunRashi = RASHIS[Math.min(11, Math.floor(sunLonSid / 30))];
    const moonRashi = RASHIS[Math.min(11, Math.floor(moonLonSid / 30))];
    const rahuRashi = RASHIS[Math.min(11, Math.floor(rahuTrueSidDeg / 30))];
    const ketuRashi = RASHIS[Math.min(11, Math.floor(ketuTrueSidDeg / 30))];
    const rahuNak = NAKSHATRAS[Math.min(26, Math.floor(rahuTrueSidDeg / nakWidth))];
    const ketuNak = NAKSHATRAS[Math.min(26, Math.floor(ketuTrueSidDeg / nakWidth))];

    // (d) Yoga: (Sidereal Sun + Sidereal Moon) / (360/27)
    const yogaSumDeg = mod360(sunLonSid + moonLonSid);
    const yogaFloat = yogaSumDeg / nakWidth;
    const yogaIdx = Math.min(26, Math.floor(yogaFloat));
    const yogaFrac = yogaFloat - yogaIdx;
    const yogaInfo = YOGAS[yogaIdx];

    // (e) Vasara (Sunrise-based Vedic weekday) & Solar Altitude
    const solarDay = this.computeLocalSolarDay(dateUtc, et, observer, eop, sunGeo, sunApp.state.slice(0, 3));
    const moonAltDeg = this._altFromBody(dateUtc, et, eop, moonGeo, observer.lat, observer.lon, moonApp.state.slice(0, 3));

    // Compute Udaya (Local Sunrise) Panchanga — the governing Tithi/Nakshatra at local Sūryodayaḥ!
    let udaya = null;
    if (solarDay.vedicSunriseDate) {
      const srEt = this.lsk.dateToEt(solarDay.vedicSunriseDate);
      if (this.spk.isCached(srEt)) {
        const srElong = this.evalElongation(srEt, topocentric ? observer : null);
        const srTithiIdx = Math.min(29, Math.floor(srElong / 12.0));
        const srMoonSid = this.evalMoonSidLon(srEt, ayanamsaId, topocentric ? observer : null);
        const srNakIdx = Math.min(26, Math.floor(srMoonSid / nakWidth));
        const srYogaSum = this.evalYogaSum(srEt, ayanamsaId, topocentric ? observer : null);
        const srYogaIdx = Math.min(26, Math.floor(srYogaSum / nakWidth));
        udaya = {
          sunriseDate: solarDay.vedicSunriseDate,
          tithi: TITHIS[srTithiIdx],
          nakshatra: NAKSHATRAS[srNakIdx],
          yoga: YOGAS[srYogaIdx],
          differsFromCurrentTithi: srTithiIdx !== tithiIdx,
          differsFromCurrentNak: srNakIdx !== nakIdx,
        };
      }
    }

    // 4. Eclipse Proximity Assessment (both Geocentric & Observer-Local Topocentric!)
    const sunDistToRahu = Math.abs(shortestAngleDeg(sunGeo.lonDeg, rahuTrueTropDeg));
    const sunDistToKetu = Math.abs(shortestAngleDeg(sunGeo.lonDeg, ketuTrueTropDeg));
    const nearestNodeName = sunDistToRahu <= sunDistToKetu ? 'rāhuḥ ☊' : 'ketuḥ ☋';
    const nearestNodeDeva = sunDistToRahu <= sunDistToKetu ? 'राहुः ☊' : 'केतुः ☋';
    const sunDistToNode = Math.min(sunDistToRahu, sunDistToKetu);
    const moonDistToNode = Math.min(
      Math.abs(shortestAngleDeg(moonGeo.lonDeg, rahuTrueTropDeg)),
      Math.abs(shortestAngleDeg(moonGeo.lonDeg, ketuTrueTropDeg))
    );

    const geoElong = mod360(moonGeo.lonDeg - sunGeo.lonDeg);
    let eclipseStatus = null;
    const nearNew = Math.abs(shortestAngleDeg(geoElong, 0)) < 2.6;
    const nearFull = Math.abs(shortestAngleDeg(geoElong, 180)) < 2.6;
    if (nearNew && sunDistToNode < 18.8) {
      const details = this._getCachedEclipseDetails('solar', et, observer);
      if (details) {
        const tLo = Math.min(details.globalMaxEt - 3.25 * 3600, details.contacts?.c1 ? details.contacts.c1.et - 600 : Infinity);
        const tHi = Math.max(details.globalMaxEt + 3.25 * 3600, details.contacts?.c4 ? details.contacts.c4.et + 600 : -Infinity);
        if (et >= tLo && et <= tHi) {
          const kind = (details.visibleHere && details.localKindInfo) ? details.localKindInfo : details.globalKindInfo;
          eclipseStatus = {
            type: 'solar',
            label: `sūryagrahaṇam — ${kind.en} (${kind.iast})`,
            labelDeva: `सूर्यग्रहणम् — ${kind.en} (${kind.deva})`,
            node: nearestNodeName,
            nodeDeva: nearestNodeDeva,
            sepDeg: sep3dDeg,
            topoSepDeg: topoSep3dDeg,
            visibleHere: details.visibleHere,
            localNote: details.localSummary,
            central: details.globalKind === 'total' || details.globalKind === 'annular',
            details,
          };
        }
      }
    } else if (nearFull && moonDistToNode < 13.5) {
      const details = this._getCachedEclipseDetails('lunar', et, observer);
      if (details) {
        const tLo = (details.contacts?.p1 ? details.contacts.p1.et - 600 : details.globalMaxEt - 3.25 * 3600);
        const tHi = (details.contacts?.p4 ? details.contacts.p4.et + 600 : details.globalMaxEt + 3.25 * 3600);
        if (et >= tLo && et <= tHi) {
          const kind = details.globalKindInfo;
          eclipseStatus = {
            type: 'lunar',
            label: `candragrahaṇam — ${kind.en} (${kind.iast})`,
            labelDeva: `चन्द्रग्रहणम् — ${kind.en} (${kind.deva})`,
            node: nearestNodeName,
            nodeDeva: nearestNodeDeva,
            sepDeg: Math.abs(180 - sep3dDeg),
            topoSepDeg: Math.abs(180 - topoSep3dDeg),
            visibleHere: details.visibleHere,
            localNote: details.localSummary,
            central: details.globalKind === 'total',
            details,
          };
        }
      }
    }

    // 5. Optional exact boundary times (start/end of current Tithi, Nakshatra, Yoga)
    let boundaries = null;
    if (includeBoundaries) {
      const obsForBounds = topocentric ? observer : null;
      boundaries = {
        tithi: this.findAngleBoundaries(et, (t) => this.evalElongation(t, obsForBounds), tithiIdx * 12, (tithiIdx + 1) * 12, 1.3 * SEC_PER_DAY),
        nakshatra: this.findAngleBoundaries(et, (t) => this.evalMoonSidLon(t, ayanamsaId, obsForBounds), nakIdx * nakWidth, (nakIdx + 1) * nakWidth, 1.3 * SEC_PER_DAY),
        yoga: this.findAngleBoundaries(et, (t) => this.evalYogaSum(t, ayanamsaId, obsForBounds), yogaIdx * nakWidth, (yogaIdx + 1) * nakWidth, 1.3 * SEC_PER_DAY),
      };
    }

    // 6. Optional 5 classical visible planets (pañcatārāgrahāḥ -> full navagrahāḥ) & Reference Frame
    const frameMode = options.frameMode === 'heliocentric'
      ? 'heliocentric'
      : (options.frameMode === 'horizon' ? 'horizon' : 'geocentric');
    let planets = null;
    let conjunctions = [];
    let heliocentric = null;
    if (options.includePlanets || frameMode === 'heliocentric' || frameMode === 'horizon') {
      const pRes = this.computePlanets(et, ayanamsaDeg, eop, sunGeo.lonDeg, moonGeo.lonDeg, frameMode === 'heliocentric');
      planets = pRes.planets;
      conjunctions = pRes.conjunctions;
    }
    if (frameMode === 'heliocentric') {
      const earthH = this.spk.spkezr('EARTH', et, 'NONE', 'SUN');
      const ef = j2000ToFrames(earthH.state.slice(0, 3), eop);
      heliocentric = {
        earth: {
          unitEcl: [ef.ecl[0] / ef.distKm, ef.ecl[1] / ef.distKm, ef.ecl[2] / ef.distKm],
          lonDeg: ef.lonDeg,
          latDeg: ef.latDeg,
          distAU: ef.distKm / AU_KM,
        },
      };
    }

    // 7. Lunar Month (cāndramāsaḥ), adhikamāsaḥ, ṛtuḥ, saṁvatsaraḥ & uttarāyaṇam/dakṣiṇāyanam
    const calendar = this.computeLunarCalendar(
      et, dateUtc, ayanamsaId, ayanamsaDeg, sunGeo.lonDeg, sunLonSid, tithiIdx, options.masaSystem || 'amanta'
    );

    // 8. Local Horizon (kṣitijamaṇḍalam) — J2000/Ecliptic -> ENU, Sun/Moon/Nodes Alt-Az, & rising lagnam
    const horizon = this.computeHorizon(
      et, dateUtc, eop, observer, ayanamsaDeg, uSun, uMoon, rahuUnitEcl, ketuUnitEcl, planets
    );

    return {
      et,
      dateUtc,
      frameMode,
      heliocentric,
      horizon,
      ayanamsaId,
      ayanamsaDeg,
      topocentric,
      moonParallaxLonDeg,
      topoSep3dDeg,
      moonAltDeg,
      eop,
      earthOrientationSource: (this.pck && this.pck.pxformJ2000ToITRF93(et)) ? 'pck' : 'iau',
      obliquityDeg: eop.epsTrue * RAD2DEG,
      gastDeg: getGASTDeg(dateUtc, et, eop, this.pck),
      localTime: solarDay.localTime,
      udaya,
      calendar,
      planets,
      conjunctions,
      sun: {
        ...sunF,
        unitEcl: uSun,
        lonSidDeg: sunLonSid,
        rashi: sunRashi,
        rashiDeg: sunLonSid % 30,
        nakshatra: NAKSHATRAS[sunNakIdx],
        distAU: sunF.distKm / AU_KM,
        ltSec: sunApp.lt,
      },
      moon: {
        ...moonF,
        unitEcl: uMoon,
        lonSidDeg: moonLonSid,
        rashi: moonRashi,
        rashiDeg: moonLonSid % 30,
        ltSec: moonApp.lt,
        illuminationFrac,
        sep3dDeg,
      },
      nodes: {
        rahuUnitEcl,
        ketuUnitEcl,
        orbitalNormalEcl: hHat,
        inclinationDeg: lunarInclinationDeg,
        rahuTrueTropDeg,
        ketuTrueTropDeg,
        rahuTrueSidDeg,
        ketuTrueSidDeg,
        rahuMeanTropDeg,
        rahuMeanSidDeg,
        ketuMeanSidDeg,
        trueMinusMeanDeg: shortestAngleDeg(rahuTrueTropDeg, rahuMeanTropDeg),
        rahuRashi,
        ketuRashi,
        rahuNak,
        ketuNak,
        sunDistToNode,
        moonDistToNode,
        nearestNodeName,
        nearestNodeDeva,
        eclipseStatus,
      },
      panchanga: {
        tithi: {
          ...tithiInfo,
          elongationDeg,
          progress: tithiFrac,
          startDate: boundaries ? boundaries.tithi.start : null,
          endDate: boundaries ? boundaries.tithi.end : null,
        },
        karana: {
          ...karanaInfo,
          index: karanaIdx,
          number: karanaIdx + 1,
          progress: karanaFrac,
        },
        nakshatra: {
          ...nakInfo,
          pada,
          progress: nakFrac,
          moonLonSidDeg: moonLonSid,
          startDate: boundaries ? boundaries.nakshatra.start : null,
          endDate: boundaries ? boundaries.nakshatra.end : null,
        },
        yoga: {
          ...yogaInfo,
          index: yogaIdx,
          number: yogaIdx + 1,
          sumDeg: yogaSumDeg,
          progress: yogaFrac,
          startDate: boundaries ? boundaries.yoga.start : null,
          endDate: boundaries ? boundaries.yoga.end : null,
        },
        vasara: solarDay,
      },
    };
  }

  /**
   * Compute cāndramāsaḥ (amāntaḥ / pūrṇimāntaḥ), adhikamāsaḥ (intercalary leap month
   * when two consecutive amāvāsyāḥ fall inside a single solar rāśiḥ), ṛtuḥ,
   * 60-year prabhavādi saṁvatsaraḥ (Śaka/Vikrama), and tropical vs. sidereal ayanam.
   */
  computeLunarCalendar(et, dateUtc, ayanamsaId, ayanamsaDeg, sunLonTropDeg, sunLonSidDeg, tithiIdx, masaSystem = 'amanta') {
    const isUttaraTrop = sunLonTropDeg >= 270 || sunLonTropDeg < 90;
    const isUttaraSid = sunLonSidDeg >= 270 || sunLonSidDeg < 90;
    const ayanaTropical = isUttaraTrop
      ? { name: 'uttarāyaṇam', deva: 'उत्तरायणम्', dir: 'Northward (Dec 21 → Jun 21)' }
      : { name: 'dakṣiṇāyanam', deva: 'दक्षिणायनम्', dir: 'Southward (Jun 21 → Dec 21)' };
    const ayanaSidereal = isUttaraSid
      ? { name: 'uttarāyaṇam', deva: 'उत्तरायणम्', dir: 'makara → mithunam' }
      : { name: 'dakṣiṇāyanam', deva: 'दक्षिणायनम्', dir: 'karkaṭa → dhanuḥ' };

    // Distance to next sidereal Makara (270°) or Karkata (90°) saṅkrāntiḥ
    const nextSidTarget = isUttaraSid ? 90 : 270;
    const degToNextSidSolstice = mod360(nextSidTarget - sunLonSidDeg);
    const ayanaDiffers = isUttaraTrop !== isUttaraSid;

    // Bracket active synodic month (previous amāvāsyā -> next amāvāsyā)
    const tPrevNew = this.findNextElongation(et, 0, -1);
    const tNextNew = this.findNextElongation(et, 0, +1);

    let amantaIdx = Math.floor(mod360(sunLonSidDeg + 30) / 30) % 12;
    let isAdhika = false;
    let isKshaya = false;
    let prevNewRashi = null;
    let nextNewRashi = null;

    if (tPrevNew !== null && tNextNew !== null) {
      const sunSidAt = (t) => {
        const e = getEarthOrientationParams(t);
        const s = j2000ToFrames(this.spk.spkezr('SUN', t, 'LT+S', 'EARTH').state.slice(0, 3), e);
        return mod360(s.lonDeg - getAyanamsaDeg(t, ayanamsaId, e));
      };
      const rStart = Math.min(11, Math.floor(sunSidAt(tPrevNew) / 30));
      const rEnd = Math.min(11, Math.floor(sunSidAt(tNextNew) / 30));
      prevNewRashi = RASHIS[rStart];
      nextNewRashi = RASHIS[rEnd];

      const crossed = (rEnd - rStart + 12) % 12;
      if (crossed === 0) {
        // Zero solar saṅkrāntiḥ between consecutive amāvāsyāḥ -> adhikamāsaḥ!
        isAdhika = true;
        amantaIdx = (rStart + 1) % 12;
      } else if (crossed === 2) {
        isKshaya = true;
        amantaIdx = (rStart + 1) % 12;
      } else {
        amantaIdx = rEnd;
      }
    }

    const isKrishna = tithiIdx >= 15;
    // In pūrṇimāntaḥ, kṛṣṇapakṣaḥ of a normal month belongs to the next lunar month;
    // an adhikamāsaḥ spans amāvāsyā -> amāvāsyā identically in both traditions.
    let activeIdx = amantaIdx;
    if (masaSystem === 'purnimanta' && isKrishna && !isAdhika) {
      activeIdx = (amantaIdx + 1) % 12;
    }

    const masa = MASAS[activeIdx];
    const amantaMasa = MASAS[amantaIdx];
    const ritu = RITUS[amantaMasa.rituIdx];

    // Śaka & Vikrama year + 60-year prabhavādi saṁvatsaraḥ (changes at caitra śukla pratipadā)
    const gregYear = dateUtc.getUTCFullYear();
    const gregMonth = dateUtc.getUTCMonth() + 1; // 1..12
    const beforeUgadi = gregMonth <= 4 && amantaIdx >= 8;
    const shakaYear = gregYear - (beforeUgadi ? 79 : 78);
    const vikramaYear = shakaYear + 135;
    const samvatsaraIdx = (((shakaYear - 1909) % 60) + 60) % 60;
    const samvatsara = SAMVATSARAS[samvatsaraIdx];

    return {
      masaSystem,
      masa,
      amantaMasa,
      isAdhika,
      isKshaya,
      prevNewDate: tPrevNew !== null ? this.lsk.etToDate(tPrevNew) : null,
      nextNewDate: tNextNew !== null ? this.lsk.etToDate(tNextNew) : null,
      prevNewRashi,
      nextNewRashi,
      ritu,
      shakaYear,
      vikramaYear,
      samvatsara,
      ayanaTropical,
      ayanaSidereal,
      ayanaDiffers,
      degToNextSidSolstice,
      ayanamsaDeg,
    };
  }

  /**
   * Compute observer-centered Local Horizon (kṣitijamaṇḍalam) coordinates via
   * SPICE J2000 -> ITRF93 (binary Earth PCK with GAST fallback) -> Local ENU,
   * real-time Sun/Moon/planet Altitude & Azimuth, and the rising sidereal lagnam.
   */
  computeHorizon(et, dateUtc, eop, observer, ayanamsaDeg, sunUnitEcl, moonUnitEcl, rahuUnitEcl, ketuUnitEcl, planets = null) {
    const phi = observer.lat * DEG2RAD;
    const lam = observer.lon * DEG2RAD;
    const sinP = Math.sin(phi), cosP = Math.cos(phi);
    const sinL = Math.sin(lam), cosL = Math.cos(lam);

    // ITRF93 -> Local ENU (East, North, Up)
    const R_itrfToEnu = [
      [-sinL, cosL, 0],
      [-sinP * cosL, -sinP * sinL, cosP],
      [cosP * cosL, cosP * sinL, sinP],
    ];

    // J2000 -> ITRF93 (prefer high-precision binary Earth PCK; fallback to True Equator + GAST)
    let R_j2000ToItrf = this.pck ? pxform('J2000', 'ITRF93', et, this.pck, eop) : null;
    if (!R_j2000ToItrf) {
      const R_j2000ToEq = pxform('J2000', 'TRUE_EQUATOR_OF_DATE', et, null, eop);
      const gRad = getGASTDeg(dateUtc, et, eop, null) * DEG2RAD;
      const cg = Math.cos(gRad), sg = Math.sin(gRad);
      const R_zGast = [
        [cg, sg, 0],
        [-sg, cg, 0],
        [0, 0, 1],
      ];
      R_j2000ToItrf = mul3x3(R_zGast, R_j2000ToEq);
    }

    const R_j2000ToEnu = mul3x3(R_itrfToEnu, R_j2000ToItrf);
    const R_j2000ToEcl = pxform('J2000', 'TRUE_ECLIPTIC_OF_DATE', et, null, eop);
    const R_eclToEnu = mul3x3T(R_j2000ToEnu, R_j2000ToEcl);

    const enuToAltAz = (enu) => {
      const altDeg = Math.asin(Math.max(-1, Math.min(1, enu[2]))) * RAD2DEG;
      const azDeg = mod360(Math.atan2(enu[0], enu[1]) * RAD2DEG);
      return { enu, altDeg, azDeg, compass: compassDirFromAz(azDeg) };
    };

    const sun = enuToAltAz(mxv(R_eclToEnu, sunUnitEcl));
    const moon = enuToAltAz(mxv(R_eclToEnu, moonUnitEcl));
    const rahu = enuToAltAz(mxv(R_eclToEnu, rahuUnitEcl));
    const ketu = enuToAltAz(mxv(R_eclToEnu, ketuUnitEcl));

    // Exact Ascendant (lagnam): eastern horizon intersection of True Ecliptic of Date (U = 0, E > 0)
    // For ecliptic point (cos λ, sin λ, 0): U(λ) = R[2][0] cos λ + R[2][1] sin λ = 0
    let lagnaRad = Math.atan2(-R_eclToEnu[2][0], R_eclToEnu[2][1]);
    const eastAtLagna = R_eclToEnu[0][0] * Math.cos(lagnaRad) + R_eclToEnu[0][1] * Math.sin(lagnaRad);
    if (eastAtLagna < 0) lagnaRad += Math.PI;
    const lagnaTropDeg = mod360(lagnaRad * RAD2DEG);
    const lagnaSidDeg = mod360(lagnaTropDeg - ayanamsaDeg);
    const lagnaRashi = RASHIS[Math.min(11, Math.floor(lagnaSidDeg / 30))];
    const nakWidth = 360 / 27;
    const lagnaNakFloat = lagnaSidDeg / nakWidth;
    const lagnaNakIdx = Math.min(26, Math.floor(lagnaNakFloat));
    const lagnaPada = Math.min(4, Math.floor((lagnaNakFloat - lagnaNakIdx) * 4) + 1);
    const lagnaEnu = mxv(R_eclToEnu, [Math.cos(lagnaRad), Math.sin(lagnaRad), 0]);
    const lagnaAzDeg = mod360(Math.atan2(lagnaEnu[0], lagnaEnu[1]) * RAD2DEG);

    const descTropDeg = mod360(lagnaTropDeg + 180);
    const descSidDeg = mod360(lagnaSidDeg + 180);
    const descRashi = RASHIS[Math.min(11, Math.floor(descSidDeg / 30))];
    const descEnu = [-lagnaEnu[0], -lagnaEnu[1], -lagnaEnu[2]];

    const planetHorizons = planets
      ? planets.map((p) => ({
          id: p.id,
          ...enuToAltAz(mxv(R_eclToEnu, p.unitEcl)),
        }))
      : null;

    return {
      R_j2000ToEnu,
      R_eclToEnu,
      sun,
      moon,
      rahu,
      ketu,
      lagnam: {
        lonTropDeg: lagnaTropDeg,
        lonSidDeg: lagnaSidDeg,
        rashi: lagnaRashi,
        rashiDeg: lagnaSidDeg % 30,
        nakshatra: NAKSHATRAS[lagnaNakIdx],
        pada: lagnaPada,
        enu: lagnaEnu,
        azDeg: lagnaAzDeg,
      },
      astamagnam: {
        lonTropDeg: descTropDeg,
        lonSidDeg: descSidDeg,
        rashi: descRashi,
        enu: descEnu,
        azDeg: mod360(lagnaAzDeg + 180),
      },
      planets: planetHorizons,
    };
  }

  /**
   * Compute apparent (LT+S) geocentric positions, retrograde motion (vakragatiḥ),
   * combustion (astamayaḥ), and close conjunctions (grahayutiḥ) for the 5 classical planets.
   */
  computePlanets(et, ayanamsaDeg, eop, sunLonTropDeg, moonLonTropDeg, includeHelio = false) {
    const [minEt, maxEt] = this.spk.getCoverage();
    const planetTargets = this.spk.getClassicalPlanetTargets();
    const nakWidth = 360 / 27;
    const dtVel = 6 * 3600; // ±6 hours central finite difference for apparent ecliptic speed
    const planets = [];

    if (!planetTargets.length || !this.spk.isCached(et, planetTargets)) {
      return { planets: [], conjunctions: [] };
    }

    const canDiff =
      et - dtVel > minEt + 60 && et + dtVel < maxEt - 60 &&
      this.spk.isCached(et - dtVel, planetTargets) &&
      this.spk.isCached(et + dtVel, planetTargets) &&
      this.spk.isCached(et - dtVel) &&
      this.spk.isCached(et + dtVel);
    const eopPrev = canDiff ? getEarthOrientationParams(et - dtVel) : null;
    const eopNext = canDiff ? getEarthOrientationParams(et + dtVel) : null;

    for (const p of CLASSICAL_PLANETS) {
      const app = this.spk.spkezr(p.target, et, 'LT+S', 'EARTH');
      const f = j2000ToFrames(app.state.slice(0, 3), eop);
      const uEcl = [f.ecl[0] / f.distKm, f.ecl[1] / f.distKm, f.ecl[2] / f.distKm];
      const lonSidDeg = mod360(f.lonDeg - ayanamsaDeg);
      const rashi = RASHIS[Math.min(11, Math.floor(lonSidDeg / 30))];
      const nakFloat = lonSidDeg / nakWidth;
      const nakIdx = Math.min(26, Math.floor(nakFloat));
      const pada = Math.min(4, Math.floor((nakFloat - nakIdx) * 4) + 1);

      let speedDegPerDay = 0;
      if (canDiff) {
        const fPrev = j2000ToFrames(this.spk.spkezr(p.target, et - dtVel, 'LT+S', 'EARTH').state.slice(0, 3), eopPrev);
        const fNext = j2000ToFrames(this.spk.spkezr(p.target, et + dtVel, 'LT+S', 'EARTH').state.slice(0, 3), eopNext);
        speedDegPerDay = shortestAngleDeg(fNext.lonDeg, fPrev.lonDeg) / ((2 * dtVel) / SEC_PER_DAY);
      }

      const isRetrograde = speedDegPerDay < 0;
      const elongFromSunDeg = Math.abs(shortestAngleDeg(f.lonDeg, sunLonTropDeg));
      const astaOrb = isRetrograde ? p.astaRetroDeg : p.astaDirectDeg;
      const isCombust = elongFromSunDeg <= astaOrb;

      // SPICE IAU_SATURN north pole rotated into True Ecliptic of Date (for accurate 3D ring orientation)
      let poleEcl = null;
      let ringTiltDeg = null;
      if (p.id === 'saturn') {
        const R_sat = pxform('IAU_SATURN', 'TRUE_ECLIPTIC_OF_DATE', et - app.lt, this.pck, eop);
        if (R_sat) {
          poleEcl = mxv(R_sat, [0, 0, 1]);
          const sinB = -(uEcl[0] * poleEcl[0] + uEcl[1] * poleEcl[1] + uEcl[2] * poleEcl[2]);
          ringTiltDeg = Math.asin(Math.max(-1, Math.min(1, sinB))) * RAD2DEG;
        }
      }

      // Optional Heliocentric SPICE position & osculating orbital normal (spkezr(target, et, 'NONE', 'SUN'))
      let helioUnitEcl = null;
      let helioNormalEcl = null;
      let helioLonDeg = null;
      let helioLatDeg = null;
      let helioDistAU = null;
      if (includeHelio) {
        const hState = this.spk.spkezr(p.target, et, 'NONE', 'SUN');
        const hf = j2000ToFrames(hState.state.slice(0, 3), eop);
        const hv = j2000ToFrames(hState.state.slice(3, 6), eop);
        helioUnitEcl = [hf.ecl[0] / hf.distKm, hf.ecl[1] / hf.distKm, hf.ecl[2] / hf.distKm];
        const hx = hf.ecl[1] * hv.ecl[2] - hf.ecl[2] * hv.ecl[1];
        const hy = hf.ecl[2] * hv.ecl[0] - hf.ecl[0] * hv.ecl[2];
        const hz = hf.ecl[0] * hv.ecl[1] - hf.ecl[1] * hv.ecl[0];
        const hNorm = Math.hypot(hx, hy, hz) || 1;
        helioNormalEcl = [hx / hNorm, hy / hNorm, hz / hNorm];
        helioLonDeg = hf.lonDeg;
        helioLatDeg = hf.latDeg;
        helioDistAU = hf.distKm / AU_KM;
      }

      planets.push({
        ...p,
        ...f,
        unitEcl: uEcl,
        helioUnitEcl,
        helioNormalEcl,
        helioLonDeg,
        helioLatDeg,
        helioDistAU,
        poleEcl,
        ringTiltDeg,
        lonSidDeg,
        distAU: f.distKm / AU_KM,
        ltSec: app.lt,
        rashi,
        rashiDeg: lonSidDeg % 30,
        nakshatra: NAKSHATRAS[nakIdx],
        pada,
        speedDegPerDay,
        isRetrograde,
        elongFromSunDeg,
        isCombust,
      });
    }

    // Detect close ecliptic conjunctions (grahayutiḥ, < 3° separation) among classical planets + Sun/Moon
    const bodies = [
      { name: 'sūryaḥ', deva: 'सूर्यः', en: 'Sun', lonDeg: sunLonTropDeg },
      { name: 'candraḥ', deva: 'चन्द्रः', en: 'Moon', lonDeg: moonLonTropDeg },
      ...planets.map((p) => ({ name: p.name, deva: p.deva, en: p.en, lonDeg: p.lonDeg })),
    ];
    const conjunctions = [];
    for (let i = 0; i < bodies.length; i++) {
      for (let j = i + 1; j < bodies.length; j++) {
        // Skip Sun-Moon (already tracked as amāvāsyā / eclipse)
        if (i === 0 && j === 1) continue;
        const sep = Math.abs(shortestAngleDeg(bodies[i].lonDeg, bodies[j].lonDeg));
        if (sep <= 3.0) {
          conjunctions.push({ a: bodies[i], b: bodies[j], sepDeg: sep });
        }
      }
    }
    conjunctions.sort((x, y) => x.sepDeg - y.sepDeg);

    return { planets, conjunctions };
  }

  /**
   * Sample a classical planet's apparent geocentric ecliptic path around `et`
   * (±halfSpanDays) for visualizing retrograde loops (vakragatiḥ) in 3D.
   */
  samplePlanetTrail(target, et, halfSpanDays = 45, samples = 44) {
    const [minEt, maxEt] = this.spk.getCoverage();
    const planetTargets = this.spk.getClassicalPlanetTargets();
    const eop = getEarthOrientationParams(et);
    const halfSec = halfSpanDays * SEC_PER_DAY;
    const pts = [];
    let prevLon = null;
    for (let i = 0; i <= samples; i++) {
      const frac = i / samples;
      const t = Math.max(minEt + 60, Math.min(maxEt - 60, et - halfSec + frac * 2 * halfSec));
      if (!this.spk.isCached(t) || !this.spk.isCached(t, planetTargets)) continue;
      const p = this.spk.spkezr(target, t, 'LT+S', 'EARTH');
      const f = j2000ToFrames(p.state.slice(0, 3), eop);
      const r = f.distKm;
      const isRetro = prevLon !== null ? shortestAngleDeg(f.lonDeg, prevLon) < 0 : false;
      prevLon = f.lonDeg;
      pts.push({
        unitEcl: [f.ecl[0] / r, f.ecl[1] / r, f.ecl[2] / r],
        distAU: r / AU_KM,
        isRetro,
      });
    }
    return pts;
  }

  /**
   * Sample the Moon's true SPICE geocentric ecliptic orbit path around `et` (±14 days)
   * for rendering the real tilted 3D lunar orbital track.
   */
  sampleLunarOrbit(et, samples = 96) {
    const halfPeriodSec = 13.7 * SEC_PER_DAY;
    const eop = getEarthOrientationParams(et);
    const [minEt, maxEt] = this.spk.getCoverage();
    const pts = [];
    for (let i = 0; i <= samples; i++) {
      const frac = i / samples;
      let t = et - halfPeriodSec + frac * 2 * halfPeriodSec;
      t = Math.max(minEt + 60, Math.min(maxEt - 60, t));
      if (!this.spk.isCached(t)) continue;
      const m = this.spk.spkezr('MOON', t, 'NONE', 'EARTH');
      const f = j2000ToFrames(m.state.slice(0, 3), eop);
      const r = f.distKm;
      pts.push([f.ecl[0] / r, f.ecl[1] / r, f.ecl[2] / r]);
    }
    return pts;
  }

  // -------------------------------------------------------------------------
  // Local Sunrise / Sunset & Vedic Vasara Computation (SPICE-driven)
  // -------------------------------------------------------------------------

  solarAltitudeDeg(dateUtc, et, latDeg, lonDeg) {
    const eop = getEarthOrientationParams(et);
    const sunApp = this.spk.spkezr('SUN', et, 'LT+S', 'EARTH');
    const sunJ2000 = sunApp.state.slice(0, 3);
    const sunF = j2000ToFrames(sunJ2000, eop);
    return this._altFromBody(dateUtc, et, eop, sunF, latDeg, lonDeg, sunJ2000);
  }

  _altFromBody(dateUtc, et, eop, bodyF, latDeg, lonDeg, bodyJ2000 = null) {
    // High-precision NAIF binary Earth PCK path: rotate J2000 body vector directly into ITRF93
    // (includes measured IERS UT1-UTC, polar motion, precession & nutation corrections)
    if (bodyJ2000 && this.pck) {
      const R = pxform('J2000', 'ITRF93', et, this.pck, eop);
      if (R) {
        const r = Math.hypot(bodyJ2000[0], bodyJ2000[1], bodyJ2000[2]);
        if (r > 0) {
          const [ix, iy, iz] = mxv(R, [bodyJ2000[0] / r, bodyJ2000[1] / r, bodyJ2000[2] / r]);
          const phi = latDeg * DEG2RAD;
          const lam = lonDeg * DEG2RAD;
          const sinAlt = Math.cos(phi) * Math.cos(lam) * ix + Math.cos(phi) * Math.sin(lam) * iy + Math.sin(phi) * iz;
          return Math.asin(Math.max(-1, Math.min(1, sinAlt))) * RAD2DEG;
        }
      }
    }
    const gast = getGASTDeg(dateUtc, et, eop);
    const lst = mod360(gast + lonDeg);
    const ha = (lst - bodyF.raDeg) * DEG2RAD;
    const phi = latDeg * DEG2RAD;
    const dec = bodyF.decDeg * DEG2RAD;
    const sinAlt = Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec) * Math.cos(ha);
    return Math.asin(Math.max(-1, Math.min(1, sinAlt))) * RAD2DEG;
  }

  _findSunriseSunsetInDay(localMidnightUtcMs, lat, lon) {
    const HORIZON = -0.8333;
    let sunriseDate = null;
    let sunsetDate = null;
    const [minEt, maxEt] = this.spk.getCoverage();

    let prevMs = localMidnightUtcMs;
    let prevEt = this.lsk.dateToEt(prevMs);
    if (prevEt > minEt + 100 && prevEt + SEC_PER_DAY < maxEt - 100 && this.spk.isCached(prevEt) && this.spk.isCached(prevEt + SEC_PER_DAY)) {
      let prevAlt = this.solarAltitudeDeg(new Date(prevMs), prevEt, lat, lon) - HORIZON;
      const stepMs = 30 * 60000;
      for (let i = 1; i <= 48; i++) {
        const curMs = localMidnightUtcMs + i * stepMs;
        const curEt = this.lsk.dateToEt(curMs);
        const curAlt = this.solarAltitudeDeg(new Date(curMs), curEt, lat, lon) - HORIZON;
        if (prevAlt < 0 && curAlt >= 0 && !sunriseDate) {
          sunriseDate = this._bisectHorizon(prevMs, curMs, lat, lon, HORIZON, true);
        } else if (prevAlt >= 0 && curAlt < 0 && !sunsetDate) {
          sunsetDate = this._bisectHorizon(prevMs, curMs, lat, lon, HORIZON, false);
        }
        prevMs = curMs;
        prevAlt = curAlt;
      }
    }
    return { sunriseDate, sunsetDate };
  }

  /**
   * Fast geometric sunrise (solar center altitude = 0.0°, rising) finder near `approxEt`
   * for Sky-mode Sunrise Time-Lapse (uttarāyaṇam / dakṣiṇāyanam visualization).
   */
  findGeometricSunriseEt(approxEt, observer) {
    const lat = observer.lat;
    const lon = observer.lon;
    const [minEt, maxEt] = this.spk.getCoverage();
    if (approxEt <= minEt + 7200 || approxEt >= maxEt - 7200 || !this.spk.isCached(approxEt)) {
      return approxEt;
    }

    const evalAlt = (t) => this.solarAltitudeDeg(this.lsk.etToDate(t), t, lat, lon);

    // Fast path: if approxEt is already within ±1.5 hr of a rising 0° crossing (day-to-day hop!)
    let lo = approxEt - 5400;
    let hi = approxEt + 5400;
    if (this.spk.isCached(lo) && this.spk.isCached(hi)) {
      const aLo = evalAlt(lo);
      const aHi = evalAlt(hi);
      if (aLo < 0 && aHi >= 0) {
        for (let b = 0; b < 15; b++) {
          const mid = 0.5 * (lo + hi);
          if (evalAlt(mid) < 0) lo = mid;
          else hi = mid;
        }
        return 0.5 * (lo + hi);
      }
    }

    // General path: scan observer's local day in 30-min steps for rising 0° crossing
    const dateUtc = this.lsk.etToDate(approxEt);
    const lt = getObserverLocalTime(dateUtc, observer);
    const localMidnightUtcMs = Date.UTC(lt.year, lt.month - 1, lt.day, 0, 0, 0) - lt.tzOffsetMin * 60000;
    const dayStartEt = this.lsk.dateToEt(localMidnightUtcMs);
    if (dayStartEt <= minEt + 120 || dayStartEt + SEC_PER_DAY >= maxEt - 120 || !this.spk.isCached(dayStartEt)) {
      return approxEt;
    }
    let prevT = dayStartEt;
    let prevA = evalAlt(prevT);
    const stepSec = 1800;
    for (let i = 1; i <= 48; i++) {
      const curT = dayStartEt + i * stepSec;
      const curA = evalAlt(curT);
      if (prevA < 0 && curA >= 0) {
        let bLo = prevT;
        let bHi = curT;
        for (let b = 0; b < 14; b++) {
          const mid = 0.5 * (bLo + bHi);
          if (evalAlt(mid) < 0) bLo = mid;
          else bHi = mid;
        }
        return 0.5 * (bLo + bHi);
      }
      prevT = curT;
      prevA = curA;
    }
    return approxEt;
  }

  computeLocalSolarDay(dateUtc, et, observer, eop, sunF, sunJ2000 = null) {
    const lat = observer.lat;
    const lon = observer.lon;
    const currentAltDeg = this._altFromBody(dateUtc, et, eop, sunF, lat, lon, sunJ2000);

    // Exact DST-aware local calendar date & midnight
    const localTime = getObserverLocalTime(dateUtc, observer);
    const civilDow = localTime.dow;
    const localMidnightUtcMs = Date.UTC(
      localTime.year,
      localTime.month - 1,
      localTime.day,
      0, 0, 0
    ) - localTime.tzOffsetMin * 60000;

    const HORIZON = -0.8333;
    const { sunriseDate, sunsetDate } = this._findSunriseSunsetInDay(localMidnightUtcMs, lat, lon);

    const isBeforeSunrise = sunriseDate ? dateUtc.getTime() < sunriseDate.getTime() : false;
    const vedicDow = isBeforeSunrise ? (civilDow + 6) % 7 : civilDow;
    const vasara = VASARAS[vedicDow];
    const civilVasara = VASARAS[civilDow];

    // Active Vedic day runs from vedicSunriseDate -> vedicEndSunriseDate
    let vedicSunriseDate = sunriseDate;
    let vedicSunsetDate = sunsetDate;
    let vedicEndSunriseDate = null;
    if (isBeforeSunrise) {
      const prevDay = this._findSunriseSunsetInDay(localMidnightUtcMs - 86400000, lat, lon);
      if (prevDay.sunriseDate) vedicSunriseDate = prevDay.sunriseDate;
      if (prevDay.sunsetDate) vedicSunsetDate = prevDay.sunsetDate;
      vedicEndSunriseDate = sunriseDate;
    } else if (sunriseDate) {
      const nextDay = this._findSunriseSunsetInDay(localMidnightUtcMs + 86400000, lat, lon);
      vedicEndSunriseDate = nextDay.sunriseDate || new Date(sunriseDate.getTime() + 86400000);
    }

    let progress = 0;
    let sunsetFrac = null;
    if (vedicSunriseDate && vedicEndSunriseDate && vedicEndSunriseDate > vedicSunriseDate) {
      const spanMs = vedicEndSunriseDate.getTime() - vedicSunriseDate.getTime();
      progress = Math.max(0, Math.min(1, (dateUtc.getTime() - vedicSunriseDate.getTime()) / spanMs));
      if (vedicSunsetDate && vedicSunsetDate > vedicSunriseDate && vedicSunsetDate < vedicEndSunriseDate) {
        sunsetFrac = (vedicSunsetDate.getTime() - vedicSunriseDate.getTime()) / spanMs;
      }
    }

    const dinamanaMin = (sunriseDate && sunsetDate && sunsetDate > sunriseDate)
      ? Math.round((sunsetDate.getTime() - sunriseDate.getTime()) / 60000)
      : null;

    return {
      ...vasara,
      civilDow,
      civilName: civilVasara.en,
      isBeforeSunrise,
      sunriseDate,
      sunsetDate,
      vedicSunriseDate,
      vedicSunsetDate,
      vedicEndSunriseDate,
      progress,
      sunsetFrac,
      dinamanaMin,
      solarAltitudeDeg: currentAltDeg,
      isDaytime: currentAltDeg >= HORIZON,
      localTime,
      observer,
    };
  }

  _bisectHorizon(t0Ms, t1Ms, lat, lon, targetAlt, rising) {
    let lo = t0Ms, hi = t1Ms;
    for (let i = 0; i < 16; i++) {
      const mid = 0.5 * (lo + hi);
      const midEt = this.lsk.dateToEt(mid);
      const val = this.solarAltitudeDeg(new Date(mid), midEt, lat, lon) - targetAlt;
      if ((rising && val < 0) || (!rising && val > 0)) lo = mid;
      else hi = mid;
    }
    return new Date(0.5 * (lo + hi));
  }

  // -------------------------------------------------------------------------
  // Exact Boundary / Event Root-Finders on SPICE
  // -------------------------------------------------------------------------

  _evalLons(et, topocentricObserver = null) {
    const eop = getEarthOrientationParams(et);
    const s = j2000ToFrames(this.spk.spkezr('SUN', et, 'LT+S', 'EARTH').state.slice(0, 3), eop);
    const m = j2000ToFrames(this.spk.spkezr('MOON', et, 'LT+S', 'EARTH').state.slice(0, 3), eop);
    if (!topocentricObserver) {
      return { eop, sunLon: s.lonDeg, moonLon: m.lonDeg };
    }
    const dateUtc = this.lsk.etToDate(et);
    const obs = getObserverEclipticKm(dateUtc, et, topocentricObserver, eop, this.pck);
    const sunLon = mod360(Math.atan2(s.ecl[1] - obs[1], s.ecl[0] - obs[0]) * RAD2DEG);
    const moonLon = mod360(Math.atan2(m.ecl[1] - obs[1], m.ecl[0] - obs[0]) * RAD2DEG);
    return { eop, sunLon, moonLon };
  }

  evalElongation(et, topocentricObserver = null) {
    const { sunLon, moonLon } = this._evalLons(et, topocentricObserver);
    return mod360(moonLon - sunLon);
  }

  evalMoonSidLon(et, ayanamsaId, topocentricObserver = null) {
    const { eop, moonLon } = this._evalLons(et, topocentricObserver);
    return mod360(moonLon - getAyanamsaDeg(et, ayanamsaId, eop));
  }

  evalYogaSum(et, ayanamsaId, topocentricObserver = null) {
    const { eop, sunLon, moonLon } = this._evalLons(et, topocentricObserver);
    const ay = getAyanamsaDeg(et, ayanamsaId, eop);
    return mod360((sunLon - ay) + (moonLon - ay));
  }

  /**
   * Find start & end UTC Date when a monotonically increasing angle (mod 360)
   * crossed lowerDeg (before et) and upperDeg (after et).
   */
  findAngleBoundaries(et, angleFn, lowerDeg, upperDeg, maxSearchSec) {
    const [minEt, maxEt] = this.spk.getCoverage();
    const targetLo = mod360(lowerDeg);
    const targetHi = mod360(upperDeg);

    const search = (dir, targetDeg) => {
      const step = dir * 3600 * 2; // 2-hour coarse steps
      let tPrev = et;
      let dPrev = shortestAngleDeg(angleFn(tPrev), targetDeg);
      const maxSteps = Math.ceil(maxSearchSec / Math.abs(step));

      for (let i = 1; i <= maxSteps; i++) {
        const tCur = et + i * step;
        if (tCur <= minEt + 60 || tCur >= maxEt - 60 || !this.spk.isCached(tCur)) return null;
        const dCur = shortestAngleDeg(angleFn(tCur), targetDeg);
        if ((dPrev >= 0 && dCur <= 0) || (dPrev <= 0 && dCur >= 0)) {
          // Avoid 180° wraparound false crossing
          if (Math.abs(dPrev - dCur) < 90) {
            let lo = dir > 0 ? tPrev : tCur;
            let hi = dir > 0 ? tCur : tPrev;
            let dLo = dir > 0 ? dPrev : dCur;
            for (let b = 0; b < 18; b++) {
              const mid = 0.5 * (lo + hi);
              const dMid = shortestAngleDeg(angleFn(mid), targetDeg);
              if ((dLo <= 0 && dMid <= 0) || (dLo >= 0 && dMid >= 0)) {
                lo = mid;
                dLo = dMid;
              } else {
                hi = mid;
              }
            }
            return this.lsk.etToDate(0.5 * (lo + hi));
          }
        }
        tPrev = tCur;
        dPrev = dCur;
      }
      return null;
    };

    return {
      start: search(-1, targetLo),
      end: search(+1, targetHi),
    };
  }

  /**
   * Find the next (or previous) exact instant when elongation reaches targetDeg (e.g. 0° Amavasya, 180° Purnima).
   */
  findNextElongation(et, targetDeg, dir = +1) {
    const [minEt, maxEt] = this.spk.getCoverage();
    const step = dir * 6 * 3600; // 6-hour steps over up to 31 days
    let tPrev = et + dir * 600; // nudge off exact current event
    if (tPrev <= minEt + 60 || tPrev >= maxEt - 60 || !this.spk.isCached(tPrev)) return null;
    let dPrev = shortestAngleDeg(this.evalElongation(tPrev), targetDeg);

    for (let i = 1; i <= 130; i++) {
      const tCur = tPrev + step;
      if (tCur <= minEt + 60 || tCur >= maxEt - 60 || !this.spk.isCached(tCur)) return null;
      const dCur = shortestAngleDeg(this.evalElongation(tCur), targetDeg);
      if (Math.abs(dPrev - dCur) < 90 && ((dPrev <= 0 && dCur >= 0) || (dPrev >= 0 && dCur <= 0))) {
        let lo = dir > 0 ? tPrev : tCur;
        let hi = dir > 0 ? tCur : tPrev;
        let dLo = dir > 0 ? dPrev : dCur;
        for (let b = 0; b < 22; b++) {
          const mid = 0.5 * (lo + hi);
          const dMid = shortestAngleDeg(this.evalElongation(mid), targetDeg);
          if ((dLo <= 0 && dMid <= 0) || (dLo >= 0 && dMid >= 0)) {
            lo = mid;
            dLo = dMid;
          } else {
            hi = mid;
          }
        }
        return 0.5 * (lo + hi);
      }
      tPrev = tCur;
      dPrev = dCur;
    }
    return null;
  }

  // -------------------------------------------------------------------------
  // Eclipse Finder (grahaṇam) & Exact Observer-Local Contact Times (SPICE)
  // -------------------------------------------------------------------------

  _circleOverlapFraction(d, rSun, rMoon) {
    if (d >= rSun + rMoon) return 0;
    if (d <= rMoon - rSun) return 1.0;
    if (d <= rSun - rMoon) return (rMoon * rMoon) / (rSun * rSun);
    const a1 = Math.acos(Math.max(-1, Math.min(1, (d * d + rSun * rSun - rMoon * rMoon) / (2 * d * rSun))));
    const a2 = Math.acos(Math.max(-1, Math.min(1, (d * d + rMoon * rMoon - rSun * rSun) / (2 * d * rMoon))));
    const term = Math.max(0, (-d + rSun + rMoon) * (d + rSun - rMoon) * (d - rSun + rMoon) * (d + rSun + rMoon));
    const area = rSun * rSun * a1 + rMoon * rMoon * a2 - 0.5 * Math.sqrt(term);
    return Math.max(0, Math.min(1, area / (Math.PI * rSun * rSun)));
  }

  _goldenMin(fn, a, b, iters = 18) {
    const phi = 0.6180339887498949;
    let x1 = b - phi * (b - a);
    let x2 = a + phi * (b - a);
    let f1 = fn(x1);
    let f2 = fn(x2);
    for (let i = 0; i < iters; i++) {
      if (f1 < f2) {
        b = x2; x2 = x1; f2 = f1;
        x1 = b - phi * (b - a);
        f1 = fn(x1);
      } else {
        a = x1; x1 = x2; f1 = f2;
        x2 = a + phi * (b - a);
        f2 = fn(x2);
      }
    }
    const t = 0.5 * (a + b);
    return { t, val: fn(t) };
  }

  _bisectZero(fn, lo, hi, iters = 16) {
    let fLo = fn(lo);
    for (let i = 0; i < iters; i++) {
      const mid = 0.5 * (lo + hi);
      const fMid = fn(mid);
      if ((fLo <= 0 && fMid <= 0) || (fLo >= 0 && fMid >= 0)) {
        lo = mid;
        fLo = fMid;
      } else {
        hi = mid;
      }
    }
    return 0.5 * (lo + hi);
  }

  _evalSolarGeom(et, observer = null) {
    const eop = getEarthOrientationParams(et);
    const sunJ2000 = this.spk.spkezr('SUN', et, 'LT+S', 'EARTH').state.slice(0, 3);
    const moonJ2000 = this.spk.spkezr('MOON', et, 'LT+S', 'EARTH').state.slice(0, 3);
    const sunF = j2000ToFrames(sunJ2000, eop);
    const moonF = j2000ToFrames(moonJ2000, eop);

    let sx = sunF.ecl[0], sy = sunF.ecl[1], sz = sunF.ecl[2];
    let mx = moonF.ecl[0], my = moonF.ecl[1], mz = moonF.ecl[2];
    let sunAltDeg = null;
    if (observer) {
      const dateUtc = this.lsk.etToDate(et);
      const obs = getObserverEclipticKm(dateUtc, et, observer, eop, this.pck);
      sx -= obs[0]; sy -= obs[1]; sz -= obs[2];
      mx -= obs[0]; my -= obs[1]; mz -= obs[2];
      sunAltDeg = this._altFromBody(dateUtc, et, eop, sunF, observer.lat, observer.lon, sunJ2000);
    }
    const rSun = Math.hypot(sx, sy, sz);
    const rMoon = Math.hypot(mx, my, mz);
    const dot = Math.max(-1, Math.min(1, (sx * mx + sy * my + sz * mz) / (rSun * rMoon)));
    const sepRad = Math.acos(dot);
    const sSun = Math.asin(Math.min(1, R_SUN_KM / rSun));
    const sMoon = Math.asin(Math.min(1, R_MOON_SOLAR_KM / rMoon));
    const piMoon = Math.asin(Math.min(1, R_EARTH_KM / rMoon));
    const piSun = Math.asin(Math.min(1, R_EARTH_KM / rSun));
    return { sepRad, sSun, sMoon, piMoon, piSun, sunAltDeg, sunF, moonF };
  }

  _evalLunarGeom(et, observer = null) {
    const eop = getEarthOrientationParams(et);
    const sunJ2000 = this.spk.spkezr('SUN', et, 'LT+S', 'EARTH').state.slice(0, 3);
    const moonJ2000 = this.spk.spkezr('MOON', et, 'LT+S', 'EARTH').state.slice(0, 3);
    const sunF = j2000ToFrames(sunJ2000, eop);
    const moonF = j2000ToFrames(moonJ2000, eop);
    const rSun = sunF.distKm;
    const rMoon = moonF.distKm;
    // Anti-solar axis = -r_sun
    const dotAnti = Math.max(-1, Math.min(1,
      -(sunF.ecl[0] * moonF.ecl[0] + sunF.ecl[1] * moonF.ecl[1] + sunF.ecl[2] * moonF.ecl[2]) / (rSun * rMoon)
    ));
    const sepRad = Math.acos(dotAnti);
    const sSun = Math.asin(Math.min(1, R_SUN_KM / rSun));
    const sMoon = Math.asin(Math.min(1, R_MOON_KM / rMoon));
    const piMoon = Math.asin(Math.min(1, R_EARTH_KM / rMoon));
    const piSun = Math.asin(Math.min(1, R_EARTH_KM / rSun));
    // Standard Danjon 1.02x atmospheric shadow cone enlargement
    const rUmbra = 1.02 * (piMoon + piSun - sSun);
    const rPenumbra = 1.02 * (piMoon + piSun + sSun);
    let moonAltDeg = null;
    if (observer) {
      const dateUtc = this.lsk.etToDate(et);
      moonAltDeg = this._altFromBody(dateUtc, et, eop, moonF, observer.lat, observer.lon, moonJ2000);
    }
    return { sepRad, sMoon, rUmbra, rPenumbra, moonAltDeg };
  }

  _refineSyzygyNear(approxEt, targetDeg) {
    const [minEt, maxEt] = this.spk.getCoverage();
    const evalDiff = (t) => shortestAngleDeg(this.evalElongation(t), targetDeg);
    const d0 = evalDiff(approxEt);
    const estShift = -(d0 / 12.19075) * SEC_PER_DAY;
    const center = Math.max(minEt + 7200, Math.min(maxEt - 7200, approxEt + estShift));
    let lo = center - 6 * 3600;
    let hi = center + 6 * 3600;
    if (!this.spk.isCached(lo) || !this.spk.isCached(hi)) return center;
    let fLo = evalDiff(lo);
    let fHi = evalDiff(hi);
    if (fLo > 0 && fHi > 0) { lo -= 12 * 3600; fLo = evalDiff(lo); }
    else if (fLo < 0 && fHi < 0) { hi += 12 * 3600; fHi = evalDiff(hi); }
    if ((fLo <= 0 && fHi >= 0) || (fLo >= 0 && fHi <= 0)) {
      return this._bisectZero(evalDiff, lo, hi, 20);
    }
    return center;
  }

  /**
   * Compute full global & observer-local Solar Eclipse (sūryagrahaṇam) details & contact times
   * around a geocentric New Moon (amāvāsyā) epoch `conjEt`.
   */
  computeSolarEclipseDetails(conjEt, observer) {
    const [minEt, maxEt] = this.spk.getCoverage();
    if (conjEt <= minEt + 20000 || conjEt >= maxEt - 20000 || !this.spk.isCached(conjEt - 18000) || !this.spk.isCached(conjEt + 18000)) {
      return null;
    }

    // 1. Global geocentric closest approach (determines whether any solar eclipse occurs on Earth)
    const geoMin = this._goldenMin((t) => this._evalSolarGeom(t, null).sepRad, conjEt - 2.5 * 3600, conjEt + 2.5 * 3600, 16);
    const geoAtMax = this._evalSolarGeom(geoMin.t, null);
    const globalLimit = geoAtMax.piMoon - geoAtMax.piSun + geoAtMax.sSun + geoAtMax.sMoon;
    if (geoAtMax.sepRad >= globalLimit) {
      return null;
    }
    const isGlobalCentral = geoAtMax.sepRad < (geoAtMax.piMoon - geoAtMax.piSun);
    const globalKind = !isGlobalCentral
      ? 'partial'
      : (geoAtMax.sMoon >= geoAtMax.sSun ? 'total' : 'annular');

    // 2. Observer-local topocentric closest approach (scan ±4.5 hr in 6-min steps, then golden-section refine)
    let bestT = geoMin.t;
    let bestSep = Infinity;
    for (let dt = -4.5 * 3600; dt <= 4.5 * 3600; dt += 360) {
      const t = conjEt + dt;
      const g = this._evalSolarGeom(t, observer);
      if (g.sepRad < bestSep) {
        bestSep = g.sepRad;
        bestT = t;
      }
    }
    const localMin = this._goldenMin((t) => this._evalSolarGeom(t, observer).sepRad, bestT - 720, bestT + 720, 18);
    const locMax = this._evalSolarGeom(localMin.t, observer);
    const localOverlap = locMax.sepRad < (locMax.sSun + locMax.sMoon);

    const HORIZON = -0.8333;
    let localKind = 'none';
    let magnitude = 0;
    let obscuration = 0;
    let c1Et = null, c2Et = null, c3Et = null, c4Et = null;
    let altC1 = null, altMax = locMax.sunAltDeg, altC4 = null;

    if (localOverlap) {
      magnitude = (locMax.sSun + locMax.sMoon - locMax.sepRad) / (2 * locMax.sSun);
      obscuration = this._circleOverlapFraction(locMax.sepRad, locMax.sSun, locMax.sMoon);
      if (locMax.sepRad <= locMax.sMoon - locMax.sSun) localKind = 'total';
      else if (locMax.sepRad <= locMax.sSun - locMax.sMoon) localKind = 'annular';
      else localKind = 'partial';

      const extFn = (t) => {
        const g = this._evalSolarGeom(t, observer);
        return g.sepRad - (g.sSun + g.sMoon);
      };
      for (let step = 600; step <= 3.5 * 3600; step += 600) {
        const tBefore = localMin.t - step;
        if (extFn(tBefore) >= 0) {
          c1Et = this._bisectZero(extFn, tBefore, tBefore + 600, 16);
          break;
        }
      }
      for (let step = 600; step <= 3.5 * 3600; step += 600) {
        const tAfter = localMin.t + step;
        if (extFn(tAfter) >= 0) {
          c4Et = this._bisectZero(extFn, tAfter - 600, tAfter, 16);
          break;
        }
      }

      if (localKind === 'total' || localKind === 'annular') {
        const intFn = (t) => {
          const g = this._evalSolarGeom(t, observer);
          return g.sepRad - Math.abs(g.sMoon - g.sSun);
        };
        if (c1Et !== null && intFn(c1Et) > 0 && intFn(localMin.t) <= 0) {
          c2Et = this._bisectZero(intFn, c1Et, localMin.t, 16);
        }
        if (c4Et !== null && intFn(c4Et) > 0 && intFn(localMin.t) <= 0) {
          c3Et = this._bisectZero(intFn, localMin.t, c4Et, 16);
        }
      }

      if (c1Et !== null) altC1 = this._evalSolarGeom(c1Et, observer).sunAltDeg;
      if (c4Et !== null) altC4 = this._evalSolarGeom(c4Et, observer).sunAltDeg;
    }

    const visibleHere = localOverlap && (
      (altMax !== null && altMax > HORIZON) ||
      (altC1 !== null && altC1 > HORIZON) ||
      (altC4 !== null && altC4 > HORIZON)
    );
    const fullVisible = visibleHere && (altC1 === null || altC1 > HORIZON) && (altC4 === null || altC4 > HORIZON);
    const obsLabel = observer.short || observer.name;

    const kindMap = {
      total:   { en: 'Total',   iast: 'khagrāsaḥ',    deva: 'खग्रासः' },
      annular: { en: 'Annular', iast: 'kaṅkaṇākṛtiḥ', deva: 'कङ्कणाकृतिः' },
      partial: { en: 'Partial', iast: 'khaṇḍagrāsaḥ', deva: 'खण्डग्रासः' },
    };
    const gInfo = kindMap[globalKind] || kindMap.partial;
    const lInfo = kindMap[localKind] || null;

    let localSummary;
    if (visibleHere && lInfo) {
      const pct = (obscuration * 100).toFixed(1);
      localSummary = `${lInfo.en} (${lInfo.iast}) visible from ${obsLabel} — mag ${magnitude.toFixed(3)}, ${pct}% obscured${fullVisible ? '' : ' (partial horizon visibility)'}`;
    } else if (!localOverlap) {
      localSummary = `Global ${gInfo.en} sūryagrahaṇam — shadow misses ${obsLabel} (min sep ${(locMax.sepRad * RAD2DEG).toFixed(2)}°)`;
    } else {
      localSummary = `Global ${gInfo.en} sūryagrahaṇam — Sun below horizon at ${obsLabel} (${altMax.toFixed(1)}°)`;
    }

    const mkSolContact = (t, altOverride = null) => {
      if (t === null) return null;
      const alt = altOverride !== null ? altOverride : this._evalSolarGeom(t, observer).sunAltDeg;
      return { et: t, date: this.lsk.etToDate(t), altDeg: alt, aboveHorizon: alt > HORIZON };
    };
    return {
      type: 'solar',
      globalKind,
      globalKindInfo: gInfo,
      localKind,
      localKindInfo: lInfo,
      globalMaxEt: geoMin.t,
      globalMaxDate: this.lsk.etToDate(geoMin.t),
      maxEt: visibleHere ? localMin.t : geoMin.t,
      localMaxEt: localMin.t,
      localMaxDate: this.lsk.etToDate(localMin.t),
      magnitude,
      obscuration,
      visibleHere,
      fullVisible,
      localSummary,
      altMaxDeg: altMax,
      contacts: visibleHere ? {
        c1: mkSolContact(c1Et, altC1),
        c2: mkSolContact(c2Et),
        max: mkSolContact(localMin.t, altMax),
        c3: mkSolContact(c3Et),
        c4: mkSolContact(c4Et, altC4),
      } : null,
    };
  }

  /**
   * Compute full global & observer-local Lunar Eclipse (candragrahaṇam) details & contact times
   * around a geocentric Full Moon (pūrṇimā) epoch `oppEt`.
   */
  computeLunarEclipseDetails(oppEt, observer) {
    const [minEt, maxEt] = this.spk.getCoverage();
    if (oppEt <= minEt + 20000 || oppEt >= maxEt - 20000 || !this.spk.isCached(oppEt - 18000) || !this.spk.isCached(oppEt + 18000)) {
      return null;
    }

    const gMin = this._goldenMin((t) => this._evalLunarGeom(t, null).sepRad, oppEt - 2.5 * 3600, oppEt + 2.5 * 3600, 18);
    const atMax = this._evalLunarGeom(gMin.t, observer);
    const penLimit = atMax.rPenumbra + atMax.sMoon;
    if (atMax.sepRad >= penLimit) {
      return null;
    }

    const umbralMag = (atMax.rUmbra + atMax.sMoon - atMax.sepRad) / (2 * atMax.sMoon);
    const penumbralMag = (atMax.rPenumbra + atMax.sMoon - atMax.sepRad) / (2 * atMax.sMoon);
    let globalKind = 'penumbral';
    if (atMax.sepRad <= atMax.rUmbra - atMax.sMoon) globalKind = 'total';
    else if (atMax.sepRad < atMax.rUmbra + atMax.sMoon) globalKind = 'partial';

    const findContactPair = (fn) => {
      let tStart = null, tEnd = null;
      for (let step = 600; step <= 4.5 * 3600; step += 600) {
        const t = gMin.t - step;
        if (fn(t) >= 0) {
          tStart = this._bisectZero(fn, t, t + 600, 16);
          break;
        }
      }
      for (let step = 600; step <= 4.5 * 3600; step += 600) {
        const t = gMin.t + step;
        if (fn(t) >= 0) {
          tEnd = this._bisectZero(fn, t - 600, t, 16);
          break;
        }
      }
      return [tStart, tEnd];
    };

    const [p1Et, p4Et] = findContactPair((t) => {
      const g = this._evalLunarGeom(t, null);
      return g.sepRad - (g.rPenumbra + g.sMoon);
    });
    let u1Et = null, u2Et = null, u3Et = null, u4Et = null;
    if (globalKind === 'partial' || globalKind === 'total') {
      [u1Et, u4Et] = findContactPair((t) => {
        const g = this._evalLunarGeom(t, null);
        return g.sepRad - (g.rUmbra + g.sMoon);
      });
    }
    if (globalKind === 'total') {
      [u2Et, u3Et] = findContactPair((t) => {
        const g = this._evalLunarGeom(t, null);
        return g.sepRad - (g.rUmbra - g.sMoon);
      });
    }

    const HORIZON = -0.5;
    const mkContact = (t) => {
      if (t === null) return null;
      const alt = this._evalLunarGeom(t, observer).moonAltDeg;
      return { et: t, date: this.lsk.etToDate(t), altDeg: alt, aboveHorizon: alt > HORIZON };
    };
    const cP1 = mkContact(p1Et);
    const cU1 = mkContact(u1Et);
    const cU2 = mkContact(u2Et);
    const cMax = mkContact(gMin.t);
    const cU3 = mkContact(u3Et);
    const cU4 = mkContact(u4Et);
    const cP4 = mkContact(p4Et);

    const keyStart = cU1 || cP1;
    const keyEnd = cU4 || cP4;
    const visibleHere = Boolean(
      (cMax && cMax.aboveHorizon) ||
      (keyStart && keyStart.aboveHorizon) ||
      (keyEnd && keyEnd.aboveHorizon)
    );
    const fullVisible = Boolean(
      visibleHere &&
      (!keyStart || keyStart.aboveHorizon) &&
      (!keyEnd || keyEnd.aboveHorizon)
    );

    const kindMap = {
      total:     { en: 'Total',     iast: 'khagrāsaḥ',         deva: 'खग्रासः' },
      partial:   { en: 'Partial',   iast: 'khaṇḍagrāsaḥ',      deva: 'खण्डग्रासः' },
      penumbral: { en: 'Penumbral', iast: 'upacchāyāgrahaṇam', deva: 'उपच्छायाग्रहणम्' },
    };
    const gInfo = kindMap[globalKind];
    const obsLabel = observer.short || observer.name;
    const magStr = globalKind === 'penumbral'
      ? `penumbral mag ${penumbralMag.toFixed(3)}`
      : `umbral mag ${umbralMag.toFixed(3)}`;
    const localSummary = visibleHere
      ? `${gInfo.en} (${gInfo.iast}) visible from ${obsLabel} — ${magStr}${fullVisible ? '' : ' (moonrise/moonset during eclipse)'}`
      : `${gInfo.en} (${gInfo.iast}) candragrahaṇam — Moon below horizon at ${obsLabel} (${cMax.altDeg.toFixed(1)}°)`;

    return {
      type: 'lunar',
      globalKind,
      globalKindInfo: gInfo,
      localKind: visibleHere ? globalKind : 'none',
      localKindInfo: visibleHere ? gInfo : null,
      globalMaxEt: gMin.t,
      globalMaxDate: this.lsk.etToDate(gMin.t),
      maxEt: gMin.t,
      localMaxEt: gMin.t,
      localMaxDate: this.lsk.etToDate(gMin.t),
      magnitude: globalKind === 'penumbral' ? penumbralMag : umbralMag,
      umbralMag,
      penumbralMag,
      obscuration: null,
      visibleHere,
      fullVisible,
      localSummary,
      altMaxDeg: cMax.altDeg,
      contacts: {
        p1: cP1,
        u1: cU1,
        u2: cU2,
        max: cMax,
        u3: cU3,
        u4: cU4,
        p4: cP4,
      },
    };
  }

  _getCachedEclipseDetails(type, et, observer) {
    const dayBucket = Math.round(et / (3 * SEC_PER_DAY));
    const key = `${type}:${dayBucket}:${observer.lat.toFixed(3)}:${observer.lon.toFixed(3)}`;
    if (this._eclipseDetailCache.has(key)) {
      return this._eclipseDetailCache.get(key);
    }
    const targetDeg = type === 'solar' ? 0 : 180;
    const syzEt = this._refineSyzygyNear(et, targetDeg);
    const details = type === 'solar'
      ? this.computeSolarEclipseDetails(syzEt, observer)
      : this.computeLunarEclipseDetails(syzEt, observer);
    if (this._eclipseDetailCache.size > 32) this._eclipseDetailCache.clear();
    this._eclipseDetailCache.set(key, details);
    return details;
  }

  /**
   * Scan SPICE synodic months forward (+1) or backward (-1) from `startEt` to find the next
   * Solar ('solar') or Lunar ('lunar') eclipse, optionally filtered to eclipses visible from `observer`.
   */
  async findNextEclipse(startEt, type = 'solar', dir = +1, options = {}) {
    const observer = options.observer || OBSERVER_PRESETS[0];
    const visibleOnly = Boolean(options.visibleOnly);
    const includePenumbral = Boolean(options.includePenumbral);
    const maxMonths = Math.min(240, Math.round((options.maxYears || (visibleOnly ? 12 : 3)) * 12.37));
    const [minEt, maxEt] = this.spk.getCoverage();
    const targetDeg = type === 'lunar' ? 180 : 0;

    // Nudge 2 days away from startEt so clicking Next while sitting on an eclipse finds the NEXT one
    let probeEt = startEt + dir * 2.0 * SEC_PER_DAY;
    if (probeEt <= minEt + 10 * SEC_PER_DAY || probeEt >= maxEt - 10 * SEC_PER_DAY) return null;

    await this.spk.ensureWindow(Math.max(minEt, probeEt - 35 * SEC_PER_DAY), Math.min(maxEt, probeEt + 35 * SEC_PER_DAY), [3, 10, 301, 399]);
    let syzEt = this.findNextElongation(probeEt, targetDeg, dir);
    if (syzEt === null) return null;

    const chunkSec = 1.5 * 365.25 * SEC_PER_DAY;
    for (let m = 0; m < maxMonths; m++) {
      if (syzEt <= minEt + 3 * SEC_PER_DAY || syzEt >= maxEt - 3 * SEC_PER_DAY) return null;

      if (!this.spk.isCached(syzEt - 2 * SEC_PER_DAY) || !this.spk.isCached(syzEt + 2 * SEC_PER_DAY)) {
        const w0 = Math.max(minEt, dir > 0 ? syzEt - 10 * SEC_PER_DAY : syzEt - chunkSec);
        const w1 = Math.min(maxEt, dir > 0 ? syzEt + chunkSec : syzEt + 10 * SEC_PER_DAY);
        await this.spk.ensureWindow(w0, w1, [3, 10, 301, 399]);
      }

      syzEt = this._refineSyzygyNear(syzEt, targetDeg);

      const eop = getEarthOrientationParams(syzEt);
      const moonGeo = j2000ToFrames(this.spk.spkezr('MOON', syzEt, 'LT+S', 'EARTH').state.slice(0, 3), eop);
      const absLat = Math.abs(moonGeo.latDeg);

      if (absLat < (type === 'solar' ? 1.70 : 1.75)) {
        if (this.pck && this.pck.covers(syzEt) && !this.pck.isCached(syzEt)) {
          await this.pck.ensureWindow(Math.max(minEt, syzEt - 5 * SEC_PER_DAY), Math.min(maxEt, syzEt + 5 * SEC_PER_DAY));
        }
        const details = type === 'solar'
          ? this.computeSolarEclipseDetails(syzEt, observer)
          : this.computeLunarEclipseDetails(syzEt, observer);

        if (details) {
          const passesType = type === 'solar' || includePenumbral || details.globalKind !== 'penumbral';
          const passesVis = !visibleOnly || details.visibleHere;
          if (passesType && passesVis) {
            return details;
          }
        }
      }

      syzEt += dir * SYNODIC_MONTH_SEC;
    }
    return null;
  }
}
