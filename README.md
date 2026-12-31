# खगोलः • khagolaḥ

**Planetarium for *jyotiṣa-siddhāntaḥ*** — an interactive, lightweight 3D Indian Astronomy planetarium web app powered directly by **NASA SPICE Ephemeris** in the browser.

**Live App:** [khagola.siddarthkaki.com](https://khagola.siddarthkaki.com/)

## Quick Start (Web Planetarium)

The web app is **100% browser-local, zero-build, and static**. It reads NASA SPICE ephemeris kernels directly in pure JavaScript (with on-demand streaming on desktop and mobile).

```bash
python3 server.py
```

Then open **http://127.0.0.1:8090** in your browser (desktop or mobile).

## Verification Suites

Three automated browser verification suites validate the SPICE kernel math, end-to-end Pañcāṅgam output, and Hipparcos *yogatārāḥ* star astrometry (start `python3 server.py` first):

1. **SPICE Ephemeris Reader vs. Official NASA CSPICE N0067**
   - Open **http://127.0.0.1:8090/tests/verify-spice.html**
   - Compares `js/spice-reader.js` and `js/jyotisha-engine.js` against ground-truth vectors (Sun, Moon, and all 5 classical planets), `pxform_c("J2000", "ITRF93")` matrices, dynamic IAU 1976/1980 frames, and Ujjain solar altitudes in `tests/cspice_reference.json` generated from official NASA `cspice.a` (`tests/gen_cspice_ref.c` + `tests/dynamic_frames.tf`) across 7 epochs (1975–2027):
     - `|ΔET| ≤ 3.1 × 10⁻¹¹ s`, geometric position error `< 10⁻⁷ km`, apparent direction error `< 0.005″` (Sun, Moon, & 5 classical planets), `J2000 → ITRF93` PCK matrix error `≤ 2.8 × 10⁻¹⁵`, and True Equator of Date precession/nutation error `≤ 0.030″` (`7/7 SPK + 7/7 PCK/Frame + 7/7 Navagraha PASS`).
2. **End-to-End Pañcāṅgam, Cāndramāsaḥ, Saṅkrāntiḥ, & Sunrise vs. Published Drik Panchang / TimeAndDate**
   - Open **http://127.0.0.1:8090/tests/verify-panchanga.html**
   - Validates 39 benchmarks across multiple dates and cities (2024-04-08 solar eclipse & Ujjain horizon/*lagnam*, 2025-03-14 lunar eclipse, 2026-01-14 Makarasaṅkrāntiḥ, 2026-05-25 *adhika-jyeṣṭhaḥ*, 2026-12-30 solstice vs. *makarasaṅkrāntiḥ* gap; New Delhi, Ujjain, Austin):
     - **Exact matches** on all Vāsaraḥ, Tithiḥ, Nakṣatram, Yogaḥ, Karaṇam, Rāśiḥ, *cāndramāsaḥ* (*amāntaḥ* & *pūrṇimāntaḥ*), *adhikamāsaḥ*, *ṛtuḥ*, *saṁvatsaraḥ*, *ayanam*, and local horizon / *lagnam* checks; sunrise/sunset within `< 1.2 min` (Delhi within `12 s`), Makarasaṅkrāntiḥ within `1 s` (`-0.02 min`), and all Pañcāṅgam boundary times within `~0.4–1.6 min` (`39/39 PASS`).
3. **Hipparcos *yogatārāḥ* Astrometry, Proper Motion, Background Starfield, & 3D Rim Projection**
   - Open **http://127.0.0.1:8090/tests/verify-stars.html**
   - Validates all 27 Hipparcos *yogatārāḥ*, 27 classical *nakṣatram* star groups (97 stars), and the 5,041-star Hipparcos background sky (`24/24 PASS`): catalog & asterism integrity, Spica (*citrā*) Lahiri `180°00′` anchor across 1956–2026, J2000 ecliptic benchmarks (`< 0.25″`), 100-year proper-motion propagation (`< 0.01″`), 50-year precession vs. sidereal stability, exact 3D cylindrical rim projection (`< 10⁻¹²`), and `pxform('J2000', 'TRUE_ECLIPTIC_OF_DATE')` starfield alignment (`< 1′`) + `B−V` chromaticity.

See **[SIDDHANTA.md](SIDDHANTA.md#7-independent-verification-suites)** for the full benchmark tables and verification details.

## Features

- **NASA SPICE Ephemeris, Binary Earth PCK, & Frame Subsystem in Pure JS (`js/spice-reader.js`)**
  - Streams NASA SPICE planetary ephemeris (`.bsp`) and high-precision binary Earth Orientation PCKs (`earth_latest_high_prec.bpc` for `2000–2027` + lazy-loaded `earth_620120_260806.bpc` for `1962–1999`, `J2000 ↔ ITRF93` with measured IERS `UT1 − UTC` and polar motion) via HTTP Byte-Range requests, and provides a unified SPICE-compatible `pxform()` frame subsystem (`J2000`, `ECLIPJ2000`, `MEAN/TRUE_EQUATOR_OF_DATE`, `MEAN/TRUE_ECLIPTIC_OF_DATE`, `ITRF93`) with drag-and-drop support for custom `.bsp` / `.bpc` kernels.
- **Full Five-Limb Pañcāṅgam (`js/jyotisha-engine.js`)**
  - **Tithiḥ (तिथिः):** 12° Moon–Sun ecliptic elongation with phase SVG, progress bar, and exact SPICE-bisected start/end times (invariant to Ayanāṁśaḥ).
  - **Vāsaraḥ (वासरः):** Traditional sunrise-to-sunrise Vedic weekday with SPICE-computed local sunrise/sunset, and solar altitude at user-specified location.
  - **Nakṣatram (नक्षत्रम्):** 27 sidereal lunar mansions (`13°20′`) with Pādaḥ (1–4), Yogatārā star, and exact start/end times.
  - **Yogaḥ (योगः):** Combined sidereal longitude `(λ☉ + λ☽) mod 360°` visualized as a geometric sum vector.
  - **Karaṇam (करणम्):** 6° half-Tithi cycle (4 Sthira + 7 repeating Cara Karaṇāni).
- **Rāhuḥ ☊ & Ketuḥ ☋ as True/Mean Lunar Orbital Nodes**
  - Computes instantaneous osculating nodes directly from SPICE geocentric state vectors (`ĥ_ecl × ĥ_moon`), displaying true lunar inclination (~5.14° with adjustable visual exaggeration), eclipse alignment detection (*Sūryagrahaṇam / Candragrahaṇam*), and 18.61-year retrograde nodal regression.
- **Lunar Month (*cāndramāsaḥ*), *adhikamāsaḥ*, *ṛtuḥ*, *saṁvatsaraḥ*, & *ayanam***
  - Supports both *amāntaḥ* and *pūrṇimāntaḥ* lunar-month traditions, automatically detects intercalary leap months (*adhikamāsaḥ*) when two consecutive *amāvāsye* fall inside a single solar *rāśiḥ* (0 solar *saṅkrāntiḥ*, with a 1-click preset for **May 25, 2026 *adhika-jyeṣṭhaḥ***), displays the active *ṛtuḥ* and 60-year *prabhavādi saṁvatsaraḥ* (Śaka / Vikrama), and contrasts tropical *sāyanam* vs. sidereal *nirayanam* *uttarāyaṇam* / *dakṣiṇāyanam* across the `~24.2°` *ayanāṁśaḥ* gap.
- **27 Nakṣatrāṇi, 12 Rāśayaḥ, Real Yogatārāḥ Stars, Persistent Feature Toggles, & Ayanāṁśaḥ Comparison**
  - Interactive 3D celestial sphere ring with independent, `localStorage`-persisted (and URL-query-overridable) visibility toggles for **3D labels**, **12 *rāśayaḥ***, **27 *nakṣatrāṇi***, ***nakṣatram* star groups**, ***navagrahāḥ* (all 9)**, ***rāhuketū* (nodes)**, and **background stars** (with 1-click Reset), plus live Ayanāṁśaḥ switching (**Lahiri / Citrapakṣaḥ** vs. **Tropical Sāyanam 0°**) showing the ~24.2° precession arc against the Vernal Equinox.
  - Plots all **27 real *yogatārāḥ* junction stars**, their **classical Vedic *nakṣatram* star groups** (97 stars), and a **5,041-star naked-eye background starfield ($V \le 6.0$)** sourced from the **ESA Hipparcos Catalogue** (`I/311/hip2` & `I/239/hip_main`) with real `B−V` colors, magnitude-scaled rendering, and `pxform('J2000', 'TRUE_ECLIPTIC_OF_DATE')` precession/nutation alignment.
- **Optional *navagrahāḥ* Toggle & Heliocentric Frame (*sūryakendrikam*)**
  - In the default Geocentric (*bhūkendrikam*) frame, toggling **`navagrahāḥ`** ON streams all five visible planets on demand from `de432s.bsp`, rendering 3D positions (with SPICE `IAU_SATURN` tilted rings and ecliptic drop-lines), live geocentric retrograde loops (*vakragatiḥ*), classical *sūryasiddhāntaḥ* combustion (*astamayaḥ*), and close conjunctions (*grahayutiḥ*).
  - Switch between **`Geo` (*bhūkendrikam*)**, **`Helio` (*sūryakendrikam*)**, and **`Sky` (*kṣitijamaṇḍalam*)** in the topbar: **Helio** places the Sun at the center (`spkezr(..., 'SUN')`) with tilted SPICE planet orbits and dashed crimson Earth→*vakrī* lines; **Sky** renders an observer-centered local horizon dome (`J2000 → ITRF93 → ENU`) with N/E/S/W cardinals, zenith (*khamadhyam*), the moving ecliptic arc (*krāntivṛttam*), Hipparcos *nakṣatram* star groups, Sun/Moon altitude & azimuth, and the rising sidereal ***lagnam***.
- **Desktop & Mobile Responsive**
  - Interactive Three.js WebGL planetarium (orbit/pinch-zoom, top-down/3D/edge-on camera presets) with a collapsible desktop inspector, expandable mobile bottom sheet, DST-aware IANA timezones, sunrise-anchored *Udaya-Tithiḥ*, WGS-84 topocentric parallax, manual or auto-polled location, and 1-click **shareable permalink URLs** (`?t=...&loc=...&mode=...&ay=...`).

## Classical Sources & Mathematical Documentation

See **[SIDDHANTA.md](SIDDHANTA.md)** for complete documentation of:
- **Classical *Jyotiṣa* texts** (*Sūrya-Siddhāntaḥ*, *Taittirīya-Saṁhitā*, *Vedāṅga-Jyotiṣam*, *Siddhānta-Śiromaṇiḥ*, *Dṛggaṇitam*, *Tantrasaṅgrahaḥ*, *Nirṇayasindhuḥ*) and the **Dṛk-Gaṇita** (*dṛk-sāmya*) standard.
- **Full mathematical formulations**: IAU 1976/1980 precession & nutation, Lahiri (*Citrapakṣaḥ*) Ayanāṁśaḥ, all 5 Pañcāṅgam equations, Hipparcos *yogatārāḥ* proper motion & 3D cylindrical rim projection, sunrise/Vāsaraḥ/Udaya-Tithiḥ, True & Mean Rāhuḥ/Ketuḥ nodal cross-products, and WGS-84 topocentric parallax (*lambana* & *nati*).
- **Verification benchmarks** against official NASA CSPICE N0067 (`< 0.005″` direction accuracy, `< 10⁻⁷ km` geometric position accuracy) and published Pañcāṅgam tables.

## License & Credits

Licensed under the **Apache License, Version 2.0** — see [LICENSE](LICENSE), [NOTICE](NOTICE), and [CREDITS.md](CREDITS.md) for full third-party attributions (Three.js r170 under MIT, Google Noto & JetBrains Mono fonts under SIL OFL 1.1, NASA SPICE ephemeris kernels, and the ESA Hipparcos Catalogue).
