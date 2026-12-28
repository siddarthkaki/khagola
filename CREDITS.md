# Credits & Third-Party Attributions

All original application source code, SPICE DAF/SPK browser reader, *jyotiṣa-siddhāntaḥ* calculation engine, procedural 3D textures, UI, and documentation in **khagolaḥ** are original works licensed under the [Apache License, Version 2.0](LICENSE) (Copyright © 2026 Siddarth Kaki; see also [NOTICE](NOTICE)).

**khagolaḥ** bundles and relies on the following permissively licensed third-party libraries, fonts, and public scientific ephemeris data:

## 1. Three.js (r170)
- **Files:** `vendor/three.module.min.js`, `vendor/OrbitControls.js`
- **Copyright:** Copyright © 2010–2024 three.js authors
- **License:** MIT License — full text included in [`vendor/THREE-LICENSE.txt`](vendor/THREE-LICENSE.txt)
- **Source:** https://threejs.org/

## 2. NASA JPL / NAIF SPICE Ephemeris Kernels
- **Files:** `kernels/de432s.bsp` (JPL Planetary Ephemeris DE432s, 1949–2050), `kernels/latest_leapseconds.tls` (NAIF Leapseconds Kernel)
- **Attribution:** National Aeronautics and Space Administration (NASA) / Jet Propulsion Laboratory (JPL), California Institute of Technology — Navigation and Ancillary Information Facility (NAIF)
- **Source:** https://naif.jpl.nasa.gov/naif/data.html
- **Notes:** Public scientific ephemeris data distributed by NASA/JPL NAIF. The verification harness (`tests/gen_cspice_ref.c`, `tests/cspice_reference.json`) validates against official NAIF CSPICE N0067.

## 3. Self-Hosted Fonts (SIL Open Font License 1.1)
- **Files:** `fonts/*.woff2`, `fonts/fonts.css`, `fonts/OFL-1.1.txt`
- **Google Noto Fonts** (`Noto Sans`, `Noto Serif`, `Noto Serif Devanagari`): Copyright © Google LLC — SIL Open Font License 1.1
- **JetBrains Mono**: Copyright © JetBrains s.r.o. — SIL Open Font License 1.1
- **License:** Full license text included in [`fonts/OFL-1.1.txt`](fonts/OFL-1.1.txt)

## 4. Public Astronomical & Textual Standards
- **Astronomical Formulations:** Moyer (1981/1985) `DELTET` time transformation, IAU 1976 Precession (Lieske et al.), IAU 1980 Nutation, IAU 1982 GMST, WGS-84 Reference Ellipsoid, and the Government of India Calendar Reform Committee Report (1955) for *citrapakṣaḥ* (Lahiri) *ayanāṁśaḥ*.
- **Classical *Jyotiṣa* Definitions:** *Sūrya-Siddhāntaḥ*, *Taittirīya-Saṁhitā*, *Vedāṅga-Jyotiṣam*, *Siddhānta-Śiromaṇiḥ*, *Dṛggaṇitam*, *Tantrasaṅgrahaḥ*, and *Nirṇayasindhuḥ*.
