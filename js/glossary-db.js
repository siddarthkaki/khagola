// Copyright 2026 Siddarth Kaki
// SPDX-License-Identifier: Apache-2.0

/**
 * Searchable Glossary of jyotiṣa-siddhāntaḥ & Astronomical Terms
 *
 * All Sanskrit headwords (Devanagari & lowercase IAST) follow Pāṇinian Prathamā Vibhakti.
 * Modeled after Viracitam's searchable glossary with diacritic-tolerant &
 * casual phonetic matching, category filters, and optional 3D camera focus links.
 */

export const GLOSSARY_CATEGORIES = Object.freeze([
  { id: 'all',       label: 'All',                deva: 'All' },
  { id: 'panchanga', label: 'pañcāṅgam',          deva: 'पञ्चाङ्गम्' },
  { id: 'nodes',     label: 'navagrahāḥ',         deva: 'नवग्रहाः' },
  { id: 'sky',       label: 'ayanāṁśaḥ & rāśayaḥ', deva: 'अयनांशः • राशयः' },
  { id: 'siddhanta', label: 'siddhāntaḥ',         deva: 'सिद्धान्तः' },
]);

export const GLOSSARY_TERMS = Object.freeze([
  // --- pañcāṅgam ---
  {
    term: 'pañcāṅgam',
    deva: 'पञ्चाङ्गम्',
    cat: 'panchanga',
    keywords: 'panchanga panchang five limbs calendar almanac',
    def: 'Literally "five limbs" (pañca + aṅgam) — the classical Indian astronomical almanac tracking tithiḥ, vāsaraḥ, nakṣatram, yogaḥ, and karaṇam.',
  },
  {
    term: 'tithiḥ',
    deva: 'तिथिः',
    cat: 'panchanga',
    focus: 'tithi',
    keywords: 'tithi lunar day elongation phase 12 degrees synodic',
    def: 'One lunar day defined by each 12° increment of Moon–Sun ecliptic elongation, (λ☽ − λ☉) mod 360°. Thirty tithayaḥ span one synodic month (~29.53 days). Because it is a relative angle, tithiḥ is completely independent of ayanāṁśaḥ.',
  },
  {
    term: 'pakṣaḥ (śuklapakṣaḥ / kṛṣṇapakṣaḥ)',
    deva: 'पक्षः (शुक्लपक्षः • कृष्णपक्षः)',
    cat: 'panchanga',
    focus: 'tithi',
    keywords: 'paksha shukla krishna waxing waning fortnight bright dark',
    def: 'One lunar fortnight of 15 tithayaḥ. śuklapakṣaḥ (bright/waxing, 0°–180° elongation) runs from pratipadā to pūrṇimā; kṛṣṇapakṣaḥ (dark/waning, 180°–360°) runs from pratipadā to amāvāsyā.',
  },
  {
    term: 'pūrṇimā',
    deva: 'पूर्णिमा',
    cat: 'panchanga',
    focus: 'tithi',
    keywords: 'purnima full moon 180 opposition',
    def: 'The 15th tithiḥ of śuklapakṣaḥ (168°–180° Moon–Sun elongation), culminating at exact geocentric opposition (180°, Full Moon).',
  },
  {
    term: 'amāvāsyā',
    deva: 'अमावास्या',
    cat: 'panchanga',
    focus: 'tithi',
    keywords: 'amavasya new moon conjunction 0 360',
    def: 'The 30th tithiḥ concluding kṛṣṇapakṣaḥ (348°–360° elongation), culminating at exact geocentric conjunction (0°, New Moon).',
  },
  {
    term: 'udaya-tithiḥ',
    deva: 'उदयतिथिः',
    cat: 'panchanga',
    focus: 'vasara',
    keywords: 'udaya tithi sunrise governing festival day nirnayasindhu',
    def: 'The tithiḥ prevailing at local sunrise (sūryodayaḥ). Per nirṇayasindhuḥ and dharmasindhuḥ, udaya-tithiḥ governs the traditional civil and festival day for an observer’s location.',
  },
  {
    term: 'vāsaraḥ',
    deva: 'वासरः',
    cat: 'panchanga',
    focus: 'vasara',
    keywords: 'vasara vara weekday day ravivasara somavasara savana sunrise',
    def: 'The Vedic solar weekday (ravivāsaraḥ through śanivāsaraḥ), measured strictly from local sunrise to the next local sunrise (sāvana day), not midnight-to-midnight.',
  },
  {
    term: 'sūryodayaḥ & sūryāstaḥ',
    deva: 'सूर्योदयः • सूर्यास्तः',
    cat: 'panchanga',
    focus: 'vasara',
    keywords: 'suryodaya suryasta sunrise sunset horizon refraction',
    def: 'Local sunrise and sunset, solved from SPICE apparent solar altitude crossing −0.8333° (accounting for solar semi-diameter 16′ and standard atmospheric refraction 34′).',
  },
  {
    term: 'dinamānam',
    deva: 'दिनमानम्',
    cat: 'panchanga',
    focus: 'vasara',
    keywords: 'dinamana daylight duration length of day ratrimana',
    def: 'The total duration of daytime from local sūryodayaḥ (sunrise) to sūryāstaḥ (sunset) at the observer’s latitude and date.',
  },
  {
    term: 'nakṣatram',
    deva: 'नक्षत्रम्',
    cat: 'panchanga',
    focus: 'nakshatra',
    keywords: 'nakshatra lunar mansion 27 stars 13 20 ashwini rohini chitra',
    def: 'One of 27 equal sidereal divisions of the 360° ecliptic (13°20′ each), tracking the Moon’s nightly progression against the fixed stars from aśvinī (0°) to revatī (360°).',
  },
  {
    term: 'pādaḥ',
    deva: 'पादः',
    cat: 'panchanga',
    focus: 'nakshatra',
    keywords: 'pada quarter charana 3 20 navamsa',
    def: 'One quarter of a nakṣatram (3°20′ of sidereal longitude; 108 pādāḥ across the 360° ecliptic). Each rāśiḥ (30°) spans exactly 9 pādāḥ (2.25 nakṣatrāṇi).',
  },
  {
    term: 'yogatārā',
    deva: 'योगतारा',
    cat: 'panchanga',
    focus: 'nakshatra',
    keywords: 'yogatara junction star spica aldebaran regulus antares',
    def: 'The principal identifying ("junction") star of a nakṣatram cataloged in the sūrya-siddhāntaḥ — e.g., citrā (Spica, α Virginis at 180°), rohiṇī (Aldebaran), maghā (Regulus), jyeṣṭhā (Antares).',
  },
  {
    term: 'yogaḥ',
    deva: 'योगः',
    cat: 'panchanga',
    focus: 'yoga',
    keywords: 'yoga sum longitude 27 vishkambha priti vaidhriti',
    def: 'The combined sidereal longitude (λ☉ + λ☽) mod 360° divided into 27 arcs of 13°20′ (viṣkambhaḥ through vaidhṛtiḥ), advancing ~14.2° per day.',
  },
  {
    term: 'karaṇam (caram / sthiram)',
    deva: 'करणम् (चरम् • स्थिरम्)',
    cat: 'panchanga',
    focus: 'tithi',
    keywords: 'karana half tithi 6 degrees bava balava vishti bhadra naga shakuni',
    def: 'Half of a tithiḥ (6° of Moon–Sun elongation; 60 per synodic month). Consists of 4 fixed (sthiram) karaṇāni around amāvāsyā and 7 movable (caram) karaṇāni cycling 8 times.',
  },
  {
    term: 'cāndramāsaḥ',
    deva: 'चान्द्रमासः',
    cat: 'panchanga',
    focus: 'overview',
    keywords: 'chandramasa masa lunar month chaitra vaishakha jyeshtha margashirsha pausha phalguna',
    def: 'A luni-solar month (caitraḥ through phālgunaḥ), named after the solar rāśiḥ entered by the Sun during the synodic month from one amāvāsyā to the next.',
  },
  {
    term: 'amāntaḥ & pūrṇimāntaḥ',
    deva: 'अमान्तः • पूर्णिमान्तः',
    cat: 'panchanga',
    focus: 'overview',
    keywords: 'amanta purnimanta lunar month tradition north south india krishna paksha',
    def: 'The two classical lunar-month conventions. In amāntaḥ (South & West India), each month ends on amāvāsyā. In pūrṇimāntaḥ (North India), each month ends on pūrṇimā, so kṛṣṇapakṣaḥ carries the next month’s name.',
  },
  {
    term: 'adhikamāsaḥ',
    deva: 'अधिकमासः',
    cat: 'panchanga',
    focus: 'overview',
    keywords: 'adhikamasa adhika masa leap month purushottama malamasa intercalary sankranti',
    def: 'An intercalary leap lunar month occurring roughly every 32.5 months whenever two consecutive amāvāsye fall inside the same solar rāśiḥ (zero solar saṅkrāntiḥ crossings), keeping the lunar calendar aligned with the solar year.',
  },
  {
    term: 'ṛtuḥ',
    deva: 'ऋतुः',
    cat: 'panchanga',
    focus: 'overview',
    keywords: 'ritu season vasanta grishma varsha sharat hemanta shishira six seasons',
    def: 'One of the six classical two-month Vedic seasons — vasantaḥ (Spring), grīṣmaḥ (Summer), varṣā (Monsoon), śarat (Autumn), hemantaḥ (Pre-winter), and śiśiraḥ (Winter).',
  },
  {
    term: 'saṁvatsaraḥ',
    deva: 'संवत्सरः',
    cat: 'panchanga',
    focus: 'overview',
    keywords: 'samvatsara 60 year cycle prabhava parabhava shaka vikrama ugadi',
    def: 'A year in the traditional 60-year prabhavādi cycle (prabhavaḥ through akṣayaḥ), advancing at caitra śukla pratipadā alongside the Śaka and Vikrama calendar eras.',
  },

  // --- Nodes & Eclipses ---
  {
    term: 'rāhuḥ (☊)',
    deva: 'राहुः',
    cat: 'nodes',
    focus: 'nodes',
    keywords: 'rahu ascending north lunar node eclipse intersection',
    def: 'The Lunar Ascending Node — the exact geometric point where the Moon’s ~5.14°-tilted orbital plane pierces the Ecliptic moving south-to-north. Computed as n̂ = (ẑ_ecl × ĥ_moon) / |ẑ_ecl × ĥ_moon|.',
  },
  {
    term: 'ketuḥ (☋)',
    deva: 'केतुः',
    cat: 'nodes',
    focus: 'nodes',
    keywords: 'ketu descending south lunar node 180 opposite',
    def: 'The Lunar Descending Node, always exactly 180° opposite rāhuḥ, where the Moon crosses the Ecliptic plane moving north-to-south.',
  },
  {
    term: 'pātaḥ',
    deva: 'पातः',
    cat: 'nodes',
    focus: 'nodes',
    keywords: 'pata node intersection retrograde 18.6 years nodal regression',
    def: 'Classical siddhāntaḥ term for an orbital node (intersection of two orbital planes). Due to solar gravitational torque, the Moon’s nodal line regresses clockwise (retrograde) around the ecliptic once every 18.61 years.',
  },
  {
    term: 'sphuṭaḥ vs. madhyamaḥ',
    deva: 'स्फुटः • मध्यमः',
    cat: 'nodes',
    focus: 'nodes',
    keywords: 'sphuta madhyama true mean osculating node equation of center',
    def: 'sphuṭaḥ denotes the true instantaneous position (e.g., True rāhuḥ from SPICE r × v), whereas madhyamaḥ denotes the smooth uniform-rate mean motion (Mean rāhuḥ, differing from True by up to ~1.7°).',
  },
  {
    term: 'sūryagrahaṇam',
    deva: 'सूर्यग्रहणम्',
    cat: 'nodes',
    focus: 'nodes',
    keywords: 'surya grahana solar eclipse amavasya totality',
    def: 'A Solar Eclipse — occurs only when amāvāsyā (New Moon) falls within ~18.5° of rāhuḥ or ketuḥ so the Moon’s shadow strikes Earth. Local visibility depends strongly on observer parallax.',
  },
  {
    term: 'candragrahaṇam',
    deva: 'चन्द्रग्रहणम्',
    cat: 'nodes',
    focus: 'nodes',
    keywords: 'chandra grahana lunar eclipse purnima blood moon shadow',
    def: 'A Lunar Eclipse — occurs when pūrṇimā (Full Moon) falls within ~12.2° of rāhuḥ or ketuḥ so the Moon passes into Earth’s umbral shadow. Visible anywhere the Moon is above the horizon.',
  },
  {
    term: 'sparśaḥ, madhyam, & mokṣaḥ',
    deva: 'स्पर्शः • मध्यम् • मोक्षः',
    cat: 'nodes',
    focus: 'nodes',
    keywords: 'sparsha madhya moksha contact times eclipse first fourth greatest c1 c4 u1 u4',
    def: 'Outer and peak eclipse contact instants — sparśaḥ ("touch", C1/U1) is first contact when the eclipse begins, madhyam is greatest eclipse (maximum obscuration), and mokṣaḥ ("liberation", C4/U4) is fourth contact when the eclipsed disk clears completely. Total and annular eclipses also have inner contacts (sammīlanam and unmīlanam).',
  },
  {
    term: 'sammīlanam & unmīlanam',
    deva: 'सम्मीलनम् • उन्मीलनम्',
    cat: 'nodes',
    focus: 'nodes',
    keywords: 'sammilana unmilana second third contact c2 c3 u2 u3 totality annularity eclipse immersion emersion',
    def: 'Inner eclipse contact instants in total and annular eclipses — sammīlanam ("closing of the eyes", C2/U2) marks the instant totality or annularity begins as the eclipsed disk is fully immersed, and unmīlanam ("opening of the eyes", C3/U3) marks the instant totality ends and light first re-emerges.',
  },
  {
    term: 'khagrāsaḥ',
    deva: 'खग्रासः',
    cat: 'nodes',
    focus: 'nodes',
    keywords: 'khagrasa sarvagrasa total eclipse totality solar lunar obscuration 100%',
    def: 'Total eclipse (from kha + grāsaḥ, complete obscuration; also sarvagrāsaḥ) — in a solar eclipse, the Moon’s apparent disk completely covers the Sun’s photosphere (100% obscuration); in a lunar eclipse, the entire Moon enters Earth’s dark umbra (umbral magnitude ≥ 1.0).',
  },
  {
    term: 'kaṅkaṇākṛtiḥ',
    deva: 'कङ्कणाकृतिः',
    cat: 'nodes',
    focus: 'nodes',
    keywords: 'kankanakriti kankanakara valaya annular solar eclipse ring of fire apogee',
    def: 'Annular solar eclipse (literally "bangle-shaped", from kaṅkaṇam + ākṛtiḥ) — occurs when the Moon passes centrally across the Sun near lunar apogee so its apparent disk is smaller than the Sun’s, leaving a bright ring around the Moon.',
  },
  {
    term: 'khaṇḍagrāsaḥ',
    deva: 'खण्डग्रासः',
    cat: 'nodes',
    focus: 'nodes',
    keywords: 'khandagrasa partial eclipse solar lunar umbra penumbra',
    def: 'Partial eclipse (from khaṇḍaḥ "part" + grāsaḥ "obscuration") — in a solar eclipse, the Moon covers only a portion of the Sun from the observer’s location; in a lunar eclipse, only part of the Moon enters Earth’s dark umbra.',
  },
  {
    term: 'upacchāyāgrahaṇam',
    deva: 'उपच्छायाग्रहणम्',
    cat: 'nodes',
    focus: 'nodes',
    keywords: 'upachhaya upacchaya chhaya penumbral lunar eclipse shadow faint dimming p1 p4',
    def: 'Penumbral lunar eclipse (from upa + chāyā "secondary shadow" + grahaṇam) — occurs when the Moon passes only through Earth’s faint outer penumbra without touching the dark umbra, producing subtle shading across the Full Moon.',
  },
  {
    term: 'śaraḥ / vikṣepaḥ (β)',
    deva: 'शरः • विक्षेपः',
    cat: 'nodes',
    focus: 'nodes',
    keywords: 'shara vikshepa celestial ecliptic latitude beta inclination 5.14',
    def: 'Celestial (ecliptic) latitude β — a body’s angular distance north (uttaraḥ, +) or south (dakṣiṇaḥ, −) of the Ecliptic plane. The Moon reaches up to ±5.14°; β = 0° right at rāhuḥ and ketuḥ.',
  },
  {
    term: 'lambanam & natiḥ',
    deva: 'लम्बनम् • नतिः',
    cat: 'nodes',
    focus: 'nodes',
    keywords: 'lambana nati parallax topocentric wgs84 eclipse visibility',
    def: 'Classical siddhāntaḥ terms for observer parallax in ecliptic longitude (lambanam) and latitude (natiḥ). Because the Moon is only ~60 Earth radii away, surface position shifts its apparent sky direction by up to ~1°.',
  },
  {
    term: 'navagrahāḥ (pañcatārāgrahāḥ)',
    deva: 'नवग्रहाः (पञ्चताराग्रहाः)',
    cat: 'nodes',
    focus: 'overview',
    keywords: 'navagraha graha nine planets budha shukra mangala brihaspati shani mercury venus mars jupiter saturn',
    def: 'The nine classical celestial bodies of jyotiṣam — sūryaḥ (Sun), candraḥ (Moon), the five visible star-planets (pañcatārāgrahāḥ — budhaḥ, śukraḥ, maṅgalaḥ, bṛhaspatiḥ, śaniḥ), and the two lunar nodes (rāhuḥ ☊ and ketuḥ ☋).',
  },
  {
    term: 'vakrī (vakragatiḥ)',
    deva: 'वक्री • वक्रगतिः',
    cat: 'nodes',
    focus: 'helio-vakri',
    keywords: 'vakri vakragati retrograde backward motion relative velocity inferior conjunction opposition sighra epicycle loop',
    def: 'Apparent retrograde (westward) motion of a planet against the background stars (negative geocentric longitude rate). Because Earth and each planet orbit the Sun at different radii and speeds, the projection of their relative orbital velocity reverses the Earth-to-planet line of sight near inferior conjunction for inner planets (budhaḥ, śukraḥ) and near opposition for outer planets (maṅgalaḥ, bṛhaspatiḥ, śaniḥ) — modeled in sūrya-siddhāntaḥ via the śīghra epicycle.',
  },
  {
    term: 'astaḥ (astamayaḥ)',
    deva: 'अस्तः • अस्तमयः',
    cat: 'nodes',
    focus: 'overview',
    keywords: 'asta astamaya astamita combust combustion glare heliacal setting maudhya',
    def: 'Planetary combustion (heliacal setting) — when a planet passes close enough to the Sun to disappear in solar glare. Evaluated using sūrya-siddhāntaḥ Chapter 9 (udayāstādhikāraḥ) angular thresholds (8°–17° depending on planet and direct vs. vakrī motion).',
  },
  {
    term: 'grahayutiḥ',
    deva: 'ग्रहयुतिः',
    cat: 'nodes',
    focus: 'overview',
    keywords: 'grahayuti yuti conjunction close approach planets alignment',
    def: 'A close planetary conjunction in which two grahau share nearly the same ecliptic longitude (flagged in khagolaḥ when within 3° separation).',
  },

  // --- Sky, rāśicakram & ayanāṁśaḥ ---
  {
    term: 'krāntivṛttam',
    deva: 'क्रान्तिवृत्तम्',
    cat: 'sky',
    focus: 'overview',
    keywords: 'krantivritta ecliptic plane sun apparent path',
    def: 'The Ecliptic — the apparent annual path of the Sun on the celestial sphere (equivalently, Earth’s orbital plane around the Sun), inclined ~23.44° to the celestial equator.',
  },
  {
    term: 'rāśiḥ',
    deva: 'राशिः',
    cat: 'sky',
    focus: 'nakshatra',
    keywords: 'rashi rashichakra sector 12 30 degrees mesha vrishabha makara meena',
    def: 'One of 12 equal 30° sidereal sectors along the Ecliptic (meṣaḥ through mīnaḥ, together forming the rāśicakram). The Sun spends ~1 month per rāśiḥ; the Moon spends ~2.25 days per rāśiḥ.',
  },
  {
    term: 'ayanāṁśaḥ',
    deva: 'अयनांशः',
    cat: 'sky',
    focus: 'nakshatra',
    keywords: 'ayanamsa ayanamsha precession equinox 24 degrees lahiri',
    def: 'The accumulated angular offset (~24.2° today, increasing ~50.29″/yr) between the moving Tropical Vernal Equinox (0° sāyanam) and the star-fixed Sidereal zero-point (0° meṣaḥ / aśvinī) caused by Earth’s 25,772-year axial precession.',
  },
  {
    term: 'nirayanam (Sidereal)',
    deva: 'निरयनम् (Sidereal)',
    cat: 'sky',
    focus: 'nakshatra',
    keywords: 'nirayana sidereal fixed stars ecliptic',
    def: 'Star-based longitude ("sidereal" means measured relative to the distant fixed stars; Sanskrit nir + ayanam, "without precession drift"). Computed as λ_nir = (λ_say − ayanāṁśaḥ) mod 360° so nakṣatrāṇi, rāśayaḥ, yogaḥ, and saṅkrāntiḥ remain anchored to the fixed stars.',
  },
  {
    term: 'sāyanam (Tropical)',
    deva: 'सायनम् (Tropical)',
    cat: 'sky',
    focus: 'nakshatra',
    keywords: 'sayana tropical vernal equinox seasons',
    def: 'Season-based longitude ("tropical" comes from the solstices/turnings of the Sun; Sanskrit sa + ayanam, "with precession"). Measured from Earth’s moving Vernal Equinox (0° sāyanam) so equinoxes and solstices stay locked to Earth’s seasons while drifting ~50.29″/yr westward against the stars.',
  },
  {
    term: 'citrapakṣaḥ (Lahiri)',
    deva: 'चित्रपक्षः (लाहिरी)',
    cat: 'sky',
    focus: 'nakshatra',
    keywords: 'chitrapaksha lahiri spica 180 official indian calendar reform committee',
    def: 'The official Indian Astronomical Ephemeris / rāṣṭrīya-pañcāṅgam ayanāṁśaḥ system (1955 Calendar Reform Committee), anchoring citrā (Spica) at 180°00′ sidereal (23°15′00″ on 1956-03-21 → 23°51′40″ Mean at J2000).',
  },
  {
    term: 'saṅkrāntiḥ',
    deva: 'सङ्क्रान्तिः',
    cat: 'sky',
    focus: 'nakshatra',
    keywords: 'sankranti makara transit ingress solar month',
    def: 'The exact instant the Sun crosses a 30° sidereal rāśiḥ boundary (e.g., makarasaṅkrāntiḥ when λ☉_nir = 270°, marking the solar ingress into makaraḥ).',
  },
  {
    term: 'viṣuvam (vasantasampātaḥ)',
    deva: 'विषुवम् (वसन्तसम्पातः)',
    cat: 'sky',
    focus: 'nakshatra',
    keywords: 'vishuva equinox vernal autumnal equal day night',
    def: 'An Equinox — when the Sun crosses the celestial equator (0° or 180° sāyanam), yielding nearly equal day and night worldwide. vasantasampātaḥ is the March Vernal Equinox.',
  },
  {
    term: 'ayanam (uttarāyaṇam / dakṣiṇāyanam)',
    deva: 'अयनम् (उत्तरायणम् • दक्षिणायनम्)',
    cat: 'sky',
    focus: 'overview',
    keywords: 'ayana uttarayana dakshinayana solstice winter summer northward southward',
    def: 'The half-yearly northward (uttarāyaṇam, from Winter Solstice 270° sāyanam) and southward (dakṣiṇāyanam, from Summer Solstice 90° sāyanam) courses of the Sun in declination.',
  },
  {
    term: 'madhyarekhā (avantī / ujjayinī)',
    deva: 'मध्यरेखा (उज्जयिनी)',
    cat: 'sky',
    focus: 'vasara',
    keywords: 'madhyarekha ujjain avanti prime meridian zero longitude',
    def: 'The classical Indian prime meridian passing through Ujjain (avantī, 23.18°N, 75.79°E), used as the reference longitude in sūrya-siddhāntaḥ and classical Indian astronomy.',
  },
  {
    term: 'kṣitijamaṇḍalam',
    deva: 'क्षितिजमण्डलम्',
    cat: 'sky',
    focus: 'sky-overview',
    keywords: 'kshitijamandala horizon local sky dome zenith khamadhya azimuth altitude enu',
    def: 'The observer’s local horizon circle and overhead sky dome (with cardinal points N/E/S/W and local zenith, khamadhyam). Computed from SPICE J2000 → ITRF93 Earth orientation transformed to local East-North-Up coordinates.',
  },
  {
    term: 'lagnam',
    deva: 'लग्नम्',
    cat: 'sky',
    focus: 'sky-lagnam',
    keywords: 'lagna ascendant rising sign eastern horizon ecliptic intersection',
    def: 'The Ascendant — the exact sidereal rāśiḥ and degree of the ecliptic (krāntivṛttam) rising on the observer’s eastern horizon at a given instant, cycling through all 12 rāśayaḥ once every sidereal day (~23h 56m).',
  },
  {
    term: 'dhruvaḥ & nāḍīvṛttam',
    deva: 'ध्रुवः • नाडीवृत्तम्',
    cat: 'sky',
    focus: 'sky-dhruva',
    keywords: 'dhruva polaris celestial pole equator nadivritta vishuvadvritta diurnal axis latitude',
    def: 'The Celestial Pole (dhruvaḥ — fixed at an altitude equal to the observer’s latitude φ) and Celestial Equator (nāḍīvṛttam — great circle perpendicular to the polar axis, meeting due East and due West). Every star and planet appears to revolve daily around dhruvaḥ parallel to nāḍīvṛttam.',
  },

  // --- Bodies, siddhāntaḥ & SPICE ---
  {
    term: 'khagolaḥ',
    deva: 'खगोलः',
    cat: 'siddhanta',
    focus: 'overview',
    keywords: 'khagola celestial sphere sky dome planetarium astronomy goladhyaya',
    def: 'Literally "sky-sphere" (kha + golaḥ) — the classical Sanskrit term for the celestial sphere and mathematical spherical astronomy (as in the golādhyāyaḥ of classical siddhāntaḥ treatises).',
  },
  {
    term: 'sūryaḥ, candraḥ, & bhūmiḥ',
    deva: 'सूर्यः • चन्द्रः • भूमिः',
    cat: 'siddhanta',
    focus: 'overview',
    keywords: 'surya chandra bhumi sun moon earth geocentric heliocentric',
    def: 'The Sun (sūryaḥ), Moon (candraḥ), and Earth (bhūmiḥ). By default khagolaḥ uses the geocentric frame (bhūkendrikam) so longitudes, tithayaḥ, and lunar nodes match an Earth observer; switch to Helio (sūryakendrikam) to place the Sun at the center.',
  },
  {
    term: 'bhūkendrikam & sūryakendrikam',
    deva: 'भूकेन्द्रिकम् • सूर्यकेन्द्रिकम्',
    cat: 'siddhanta',
    focus: 'overview',
    keywords: 'bhukendrika suryakendrika geocentric heliocentric reference frame geo helio orbits',
    def: 'Earth-centered (bhūkendrikam, Geo) vs. Sun-centered (sūryakendrikam, Helio) ecliptic reference frames. Geo mode displays Earth-observed pañcāṅgam geometry, rāśayaḥ, and nakṣatrāṇi; Helio mode places the Sun at the center to show tilted planetary orbits and how relative motion produces vakragatiḥ.',
  },
  {
    term: 'jyotiṣam & siddhāntaḥ',
    deva: 'ज्योतिषम् • सिद्धान्तः',
    cat: 'siddhanta',
    keywords: 'jyotisha siddhanta vedanga astronomy mathematical treatise',
    def: 'jyotiṣam ("science of celestial lights") is one of the six vedāṅgāni; siddhāntaḥ refers to its mathematical, computational astronomy branch (as opposed to predictive astrology).',
  },
  {
    term: 'dṛk-gaṇitam (dṛk-sāmyam)',
    deva: 'दृग्गणितम् (दृक्साम्यम्)',
    cat: 'siddhanta',
    keywords: 'drik ganita drigganita samya observational accuracy paramesvara bhaskara',
    def: 'The classical principle (championed by Bhāskarācārya II and Parameśvara’s dṛggaṇitam) that astronomical computations must agree with direct observation of the sky — realized here via NASA SPICE Ephemeris.',
  },
  {
    term: 'sūrya-siddhāntaḥ',
    deva: 'सूर्यसिद्धान्तः',
    cat: 'siddhanta',
    keywords: 'surya siddhanta classical treatise epicycle',
    def: 'One of the earliest and most influential Sanskrit astronomical treatises, formalizing pañcāṅgam definitions, eclipse geometry, yogatārā coordinates, and spherical astronomy.',
  },
  {
    term: 'NASA SPICE Ephemeris',
    deva: 'NASA SPICE Ephemeris',
    cat: 'siddhanta',
    keywords: 'spice naif nasa de432s bsp bpc pck ephemeris kernel',
    def: 'NASA’s Spacecraft, Planet, Instrument, C-matrix, Events (SPICE) ephemeris system. Positions of the Sun, Moon, Earth, and five classical planets — along with Earth orientation (ITRF93) and Saturn ring tilt (IAU_SATURN) — are computed directly from NASA SPICE kernels in the browser.',
  },
  {
    term: 'ESA Hipparcos Catalogue',
    deva: 'ESA Hipparcos Catalogue',
    cat: 'siddhanta',
    focus: 'nakshatra',
    keywords: 'hipparcos star catalog stars yogatara asterism proper motion bv color magnitude',
    def: 'Space-astrometry star catalog from the European Space Agency supplying real star positions, proper motions, magnitudes, and colors for all 27 yogatārāḥ, 27 classical nakṣatram star groups (97 stars), and the 5,041-star naked-eye background sky.',
  },
  {
    term: 'LT+S (Light-Time & Aberration)',
    deva: 'LT+S (Light-Time & Aberration)',
    cat: 'siddhanta',
    keywords: 'lt+s light time stellar aberration stelab apparent position',
    def: 'SPICE aberration correction combining finite light travel time (LT — ~8.3 min from the Sun, ~1.3 s from the Moon) and stellar aberration (+S — ~20.5″ shift from Earth’s orbital velocity) to produce true apparent sky positions.',
  },
]);

/**
 * Normalize text for diacritic-insensitive & casual phonetic search
 * (e.g. "surya", "suryah", "ayanamsha", "panchanga", "kranti", "drik").
 */
export function normalizeGlossaryQuery(str) {
  return String(str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '') // strip IAST diacritics
    .replace(/sh/g, 's')
    .replace(/ch/g, 'c')
    .replace(/ri/g, 'r')
    .replace(/aa/g, 'a')
    .replace(/ee/g, 'i')
    .replace(/oo/g, 'u')
    .replace(/[ḥh]\b/g, '')          // allow matching "surya" <-> "suryah"
    .replace(/[^a-z0-9\u0900-\u097f]+/g, ' ')
    .trim();
}
